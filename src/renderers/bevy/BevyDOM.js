/**
 * The browser objects three.js scripts expect, for scripts that run inside
 * Bevy, where there is no DOM.
 *
 * The window is `globalThis`. Its document has a body, and elements keep their
 * children, attributes, and listeners but draw nothing. Each frame, Bevy calls
 * `__bevyFrame()` with the window size and input, which this module turns into
 * DOM events before it runs the animation frame callbacks.
 */

const _listeners = new WeakMap();
const _frameCallbacks = new Map();
const _animationLoops = new Set();
const _frameEndCallbacks = new Set();

let _frameId = 0;
let _pointerTarget = null;

const _pointer = { x: 0, y: 0, buttons: 0 };
const _modifiers = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };

// The `buttons` bit of each `button`: left, middle, right, back, forward.
const BUTTON_BITS = [ 1, 4, 2, 8, 16 ];

// `keyCode` for the keys scripts still check it for.
const KEY_CODES = {
	Backspace: 8, Tab: 9, Enter: 13, ShiftLeft: 16, ShiftRight: 16, ControlLeft: 17, ControlRight: 17,
	AltLeft: 18, AltRight: 18, Escape: 27, Space: 32, PageUp: 33, PageDown: 34, End: 35, Home: 36,
	ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46, MetaLeft: 91, MetaRight: 92
};

class BevyEvent {

	constructor( type, init = {} ) {

		Object.assign( this, init );

		this.type = type;
		this.bubbles = init.bubbles === true;
		this.cancelable = init.cancelable === true;
		this.defaultPrevented = false;
		this.target = null;
		this.currentTarget = null;
		this.timeStamp = performance.now();

		this._stopped = false;
		this._stoppedImmediately = false;

	}

	preventDefault() {

		if ( this.cancelable ) this.defaultPrevented = true;

	}

	stopPropagation() {

		this._stopped = true;

	}

	stopImmediatePropagation() {

		this._stopped = true;
		this._stoppedImmediately = true;

	}

	composedPath() {

		return pathOf( this.target );

	}

	getModifierState( key ) {

		const modifier = { Alt: 'altKey', Control: 'ctrlKey', Meta: 'metaKey', Shift: 'shiftKey' }[ key ];

		return modifier !== undefined && this[ modifier ] === true;

	}

}

class BevyEventTarget {

	addEventListener( type, listener, options ) {

		addListener( this, type, listener, options );

	}

	removeEventListener( type, listener, options ) {

		removeListener( this, type, listener, options );

	}

	dispatchEvent( event ) {

		return dispatch( this, event );

	}

}

class BevyText {

	constructor( text ) {

		this.nodeType = 3;
		this.nodeName = '#text';
		this.parentNode = null;
		this.textContent = String( text );

	}

	get data() {

		return this.textContent;

	}

	remove() {

		if ( this.parentNode !== null ) this.parentNode.removeChild( this );

	}

}

class BevyElement extends BevyEventTarget {

	constructor( tagName, ownerDocument ) {

		super();

		this.nodeType = 1;
		this.tagName = tagName.toUpperCase();
		this.nodeName = this.tagName;
		this.ownerDocument = ownerDocument;
		this.parentNode = null;
		this.childNodes = [];
		this.style = createStyle();
		this.dataset = {};
		this.classList = new BevyClassList();
		this.id = '';
		this.textContent = '';
		this.innerHTML = '';
		this.tabIndex = - 1;

		this._attributes = new Map();

	}

	get children() {

		return this.childNodes.filter( ( node ) => node.nodeType === 1 );

	}

	get parentElement() {

		return this.parentNode instanceof BevyElement ? this.parentNode : null;

	}

	get firstChild() {

		return this.childNodes[ 0 ] ?? null;

	}

	get lastChild() {

		return this.childNodes[ this.childNodes.length - 1 ] ?? null;

	}

	get className() {

		return [ ...this.classList ].join( ' ' );

	}

	set className( value ) {

		this.classList = new BevyClassList( String( value ).split( /\s+/ ).filter( Boolean ) );

	}

	// Every element covers the window, like the full window canvas scripts make.

	get clientWidth() {

		return globalThis.innerWidth;

	}

	get clientHeight() {

		return globalThis.innerHeight;

	}

	get offsetWidth() {

		return globalThis.innerWidth;

	}

	get offsetHeight() {

		return globalThis.innerHeight;

	}

	getBoundingClientRect() {

		const width = globalThis.innerWidth;
		const height = globalThis.innerHeight;

		return { x: 0, y: 0, left: 0, top: 0, right: width, bottom: height, width, height };

	}

	appendChild( child ) {

		return this.insertBefore( child, null );

	}

	insertBefore( child, reference ) {

		if ( child.parentNode !== null ) child.parentNode.removeChild( child );

		const index = reference === null ? - 1 : this.childNodes.indexOf( reference );

		if ( index === - 1 ) this.childNodes.push( child );
		else this.childNodes.splice( index, 0, child );

		child.parentNode = this;

		return child;

	}

	append( ...nodes ) {

		for ( const node of nodes ) this.appendChild( toNode( node, this.ownerDocument ) );

	}

	prepend( ...nodes ) {

		const first = this.firstChild;

		for ( const node of nodes ) this.insertBefore( toNode( node, this.ownerDocument ), first );

	}

	removeChild( child ) {

		const index = this.childNodes.indexOf( child );

		if ( index !== - 1 ) {

			this.childNodes.splice( index, 1 );
			child.parentNode = null;

		}

		return child;

	}

	replaceChildren( ...nodes ) {

		for ( const child of [ ...this.childNodes ] ) this.removeChild( child );

		this.append( ...nodes );

	}

	remove() {

		if ( this.parentNode !== null ) this.parentNode.removeChild( this );

	}

	contains( node ) {

		for ( let parent = node; parent; parent = parent.parentNode ) {

			if ( parent === this ) return true;

		}

		return false;

	}

	getRootNode() {

		return this.ownerDocument;

	}

	setAttribute( name, value ) {

		value = String( value );

		if ( name === 'id' ) this.id = value;
		else if ( name === 'class' ) this.className = value;
		else this._attributes.set( name, value );

	}

	getAttribute( name ) {

		if ( name === 'id' ) return this.id || null;
		if ( name === 'class' ) return this.className || null;

		return this._attributes.get( name ) ?? null;

	}

	hasAttribute( name ) {

		return this.getAttribute( name ) !== null;

	}

	removeAttribute( name ) {

		if ( name === 'id' ) this.id = '';
		else if ( name === 'class' ) this.className = '';
		else this._attributes.delete( name );

	}

	querySelector( selector ) {

		return find( this, selector, true )[ 0 ] ?? null;

	}

	querySelectorAll( selector ) {

		return find( this, selector, false );

	}

	getElementsByTagName( name ) {

		return find( this, name, false );

	}

	getElementsByClassName( name ) {

		return find( this, '.' + name, false );

	}

	click() {

		this.dispatchEvent( new BevyEvent( 'click', { bubbles: true, cancelable: true } ) );

	}

	focus() {}

	blur() {}

	setPointerCapture() {}

	releasePointerCapture() {}

	hasPointerCapture() {

		return false;

	}

	requestPointerLock() {}

	requestFullscreen() {

		return Promise.resolve();

	}

}

class BevyCanvas extends BevyElement {

	constructor( ownerDocument ) {

		super( 'canvas', ownerDocument );

		this.width = 300;
		this.height = 150;

	}

	getContext() {

		return null;

	}

	toDataURL() {

		return 'data:,';

	}

	toBlob( callback ) {

		callback( null );

	}

}

class BevyImage extends BevyElement {

	constructor( ownerDocument ) {

		super( 'img', ownerDocument );

		this.width = 0;
		this.height = 0;
		this.naturalWidth = 0;
		this.naturalHeight = 0;
		this.complete = false;
		this.crossOrigin = null;

		this._src = '';

	}

	get src() {

		return this._src;

	}

	// Bee cannot load images yet, so fail the way a missing image does, after the
	// script has added its listeners.
	set src( value ) {

		this._src = String( value );

		queueMicrotask( () => this.dispatchEvent( new BevyEvent( 'error' ) ) );

	}

	decode() {

		return Promise.reject( new Error( 'bee cannot load images yet' ) );

	}

}

class BevyDocument extends BevyEventTarget {

	constructor() {

		super();

		this.nodeType = 9;
		this.nodeName = '#document';
		this.hidden = false;
		this.visibilityState = 'visible';
		this.readyState = 'complete';
		this.pointerLockElement = null;
		this.fullscreenElement = null;

		this.documentElement = this.createElement( 'html' );
		this.documentElement.parentNode = this;
		this.head = this.documentElement.appendChild( this.createElement( 'head' ) );
		this.body = this.documentElement.appendChild( this.createElement( 'body' ) );

	}

	get defaultView() {

		return globalThis;

	}

	get activeElement() {

		return this.body;

	}

	createElement( tagName ) {

		switch ( tagName.toLowerCase() ) {

			case 'canvas': return new BevyCanvas( this );
			case 'img': return new BevyImage( this );
			default: return new BevyElement( tagName, this );

		}

	}

	createElementNS( namespace, tagName ) {

		return this.createElement( tagName );

	}

	createTextNode( text ) {

		return new BevyText( text );

	}

	getElementById( id ) {

		return this.documentElement.querySelector( '#' + id );

	}

	querySelector( selector ) {

		return this.documentElement.querySelector( selector );

	}

	querySelectorAll( selector ) {

		return this.documentElement.querySelectorAll( selector );

	}

	getElementsByTagName( name ) {

		return this.documentElement.getElementsByTagName( name );

	}

	hasFocus() {

		return true;

	}

	exitPointerLock() {}

	exitFullscreen() {

		return Promise.resolve();

	}

}

class BevyClassList {

	constructor( names = [] ) {

		this._names = new Set( names );

	}

	get length() {

		return this._names.size;

	}

	add( ...names ) {

		for ( const name of names ) this._names.add( name );

	}

	remove( ...names ) {

		for ( const name of names ) this._names.delete( name );

	}

	toggle( name, force = ! this._names.has( name ) ) {

		if ( force ) this._names.add( name );
		else this._names.delete( name );

		return force;

	}

	contains( name ) {

		return this._names.has( name );

	}

	[ Symbol.iterator ]() {

		return this._names.values();

	}

}

/**
 * Makes `globalThis` the window, with a document and the Bevy frame hook. Later
 * calls do nothing.
 */
function installBevyGlobals() {

	if ( globalThis.document instanceof BevyDocument ) return;

	const window = globalThis;
	const host = window.__bevy ?? {};
	const start = Date.now();

	window.performance ??= { timeOrigin: start, now: () => Date.now() - start };

	Object.assign( window, {
		window,
		self: window,
		document: new BevyDocument(),
		innerWidth: host.width ?? 1280,
		innerHeight: host.height ?? 720,
		devicePixelRatio: host.scale ?? 1,
		scrollX: 0,
		scrollY: 0,
		pageXOffset: 0,
		pageYOffset: 0,
		location: { href: 'about:blank', origin: 'null', protocol: 'about:', host: '', hostname: '', pathname: 'blank', search: '', hash: '' },
		addEventListener: ( type, listener, options ) => addListener( window, type, listener, options ),
		removeEventListener: ( type, listener, options ) => removeListener( window, type, listener, options ),
		dispatchEvent: ( event ) => dispatch( window, event ),
		requestAnimationFrame,
		cancelAnimationFrame,
		getComputedStyle: ( element ) => element.style,
		matchMedia: ( media ) => ( { media, matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } ),
		focus() {},
		blur() {},
		HTMLElement: BevyElement,
		HTMLCanvasElement: BevyCanvas,
		HTMLImageElement: BevyImage,
		__bevyFrame: frame
	} );

	window.navigator ??= { userAgent: 'bee', language: 'en-US', languages: [ 'en-US' ], platform: '', hardwareConcurrency: 1, maxTouchPoints: 0 };
	window.screen ??= { width: window.innerWidth, height: window.innerHeight, availWidth: window.innerWidth, availHeight: window.innerHeight };

	for ( const name of [ 'UIEvent', 'MouseEvent', 'PointerEvent', 'WheelEvent', 'KeyboardEvent' ] ) {

		window[ name ] ??= class extends BevyEvent {};

	}

}

function requestAnimationFrame( callback ) {

	_frameCallbacks.set( ++ _frameId, callback );

	return _frameId;

}

function cancelAnimationFrame( id ) {

	_frameCallbacks.delete( id );

}

/**
 * Runs `callback( time )` every frame, after the animation frame callbacks.
 */
function addAnimationLoop( callback ) {

	_animationLoops.add( callback );

}

function removeAnimationLoop( callback ) {

	_animationLoops.delete( callback );

}

/**
 * Runs `callback()` at the end of every frame, after the animation loops.
 */
function addFrameEndCallback( callback ) {

	_frameEndCallbacks.add( callback );

}

function removeFrameEndCallback( callback ) {

	_frameEndCallbacks.delete( callback );

}

/**
 * Makes `element` receive pointer events, as the canvas that fills the window.
 */
function setPointerTarget( element ) {

	_pointerTarget = element;

}

/**
 * Bevy's frame hook. `json` has the window's size in CSS pixels, its scale, and
 * the input since the last frame, as `{ type: details }` objects with positions
 * and wheel deltas in CSS pixels.
 */
function frame( json ) {

	const { width, height, scale, events } = JSON.parse( json );

	resize( width, height, scale );

	for ( const event of events ) {

		for ( const type in event ) input( type, event[ type ] );

	}

	const time = performance.now();
	const callbacks = [ ..._frameCallbacks.values() ];

	_frameCallbacks.clear();

	for ( const callback of callbacks ) callback( time );
	for ( const callback of _animationLoops ) callback( time );
	for ( const callback of _frameEndCallbacks ) callback();

}

function resize( width, height, scale ) {

	const window = globalThis;

	if ( width === window.innerWidth && height === window.innerHeight && scale === window.devicePixelRatio ) return;

	window.innerWidth = width;
	window.innerHeight = height;
	window.devicePixelRatio = scale;

	dispatch( window, new BevyEvent( 'resize' ) );

}

function input( type, details ) {

	const document = globalThis.document;
	const target = _pointerTarget ?? document.body;

	switch ( type ) {

		case 'pointermove':
			pointer( target, details, 'pointermove', 'mousemove' );
			break;

		case 'pointerdown':
			_pointer.buttons |= BUTTON_BITS[ details.button ] ?? 0;
			pointer( target, details, 'pointerdown', 'mousedown' );
			if ( details.button === 2 ) pointer( target, details, 'contextmenu' );
			break;

		case 'pointerup':
			_pointer.buttons &= ~ ( BUTTON_BITS[ details.button ] ?? 0 );
			pointer( target, details, 'pointerup', 'mouseup' );
			if ( details.button === 0 ) pointer( target, details, 'click' );
			break;

		case 'wheel':
			pointer( target, { x: _pointer.x, y: _pointer.y, button: 0 }, 'wheel', null, {
				deltaX: details.dx,
				deltaY: details.dy,
				deltaZ: 0,
				deltaMode: 0
			} );
			break;

		case 'keydown':
		case 'keyup':
			key( document.activeElement, type, details );
			break;

	}

}

function pointer( target, { x, y, button = 0 }, type, mouseType = null, extra = {} ) {

	const init = {
		bubbles: true,
		cancelable: true,
		clientX: x,
		clientY: y,
		pageX: x,
		pageY: y,
		offsetX: x,
		offsetY: y,
		screenX: x,
		screenY: y,
		x,
		y,
		movementX: x - _pointer.x,
		movementY: y - _pointer.y,
		button,
		buttons: _pointer.buttons,
		pointerId: 1,
		pointerType: 'mouse',
		isPrimary: true,
		pressure: _pointer.buttons === 0 ? 0 : 0.5,
		..._modifiers,
		...extra
	};

	_pointer.x = x;
	_pointer.y = y;

	dispatch( target, new BevyEvent( type, init ) );

	if ( mouseType !== null ) dispatch( target, new BevyEvent( mouseType, init ) );

}

function key( target, type, { key, code, repeat } ) {

	const down = type === 'keydown';

	if ( key === 'Alt' ) _modifiers.altKey = down;
	if ( key === 'Control' ) _modifiers.ctrlKey = down;
	if ( key === 'Meta' || key === 'Super' ) _modifiers.metaKey = down;
	if ( key === 'Shift' ) _modifiers.shiftKey = down;

	const keyCode = KEY_CODES[ code ] ?? keyCodeOf( code );

	dispatch( target, new BevyEvent( type, {
		bubbles: true,
		cancelable: true,
		key,
		code,
		repeat,
		keyCode,
		which: keyCode,
		location: 0,
		..._modifiers
	} ) );

}

function keyCodeOf( code ) {

	if ( /^Key[A-Z]$/.test( code ) ) return code.charCodeAt( 3 );
	if ( /^Digit\d$/.test( code ) ) return code.charCodeAt( 5 );
	if ( /^F\d+$/.test( code ) ) return 111 + Number( code.slice( 1 ) );

	return 0;

}

function addListener( target, type, listener, options = {} ) {

	if ( listener === null || listener === undefined ) return;

	const { capture = false, once = false } = typeof options === 'boolean' ? { capture: options } : options;

	let types = _listeners.get( target );

	if ( types === undefined ) _listeners.set( target, types = new Map() );

	let entries = types.get( type );

	if ( entries === undefined ) types.set( type, entries = [] );

	if ( entries.some( ( entry ) => entry.listener === listener && entry.capture === capture ) ) return;

	entries.push( { listener, capture, once } );

}

function removeListener( target, type, listener, options = {} ) {

	const capture = typeof options === 'boolean' ? options : options.capture === true;
	const entries = _listeners.get( target )?.get( type );

	if ( entries === undefined ) return;

	const index = entries.findIndex( ( entry ) => entry.listener === listener && entry.capture === capture );

	if ( index !== - 1 ) entries.splice( index, 1 );

}

/**
 * Dispatches `event` to `target`, through the capture, target, and bubble phases.
 */
function dispatch( target, event ) {

	if ( ! ( event instanceof BevyEvent ) ) event = new BevyEvent( event.type, event );

	const path = pathOf( target );

	event.target = target;

	for ( let i = path.length - 1; i > 0 && ! event._stopped; i -- ) invoke( path[ i ], event, 'capture' );

	if ( ! event._stopped ) invoke( target, event, 'target' );

	for ( let i = 1; i < path.length && event.bubbles && ! event._stopped; i ++ ) invoke( path[ i ], event, 'bubble' );

	event.currentTarget = null;

	return ! event.defaultPrevented;

}

function invoke( node, event, phase ) {

	event.currentTarget = node;

	const entries = _listeners.get( node )?.get( event.type ) ?? [];

	for ( const entry of [ ...entries ] ) {

		if ( phase === 'capture' && ! entry.capture ) continue;
		if ( phase === 'bubble' && entry.capture ) continue;

		if ( entry.once ) removeListener( node, event.type, entry.listener, entry );

		if ( typeof entry.listener === 'function' ) entry.listener.call( node, event );
		else entry.listener.handleEvent( event );

		if ( event._stoppedImmediately ) return;

	}

	// Handlers set as properties, such as `window.onresize`.
	const handler = node[ 'on' + event.type ];

	if ( phase !== 'capture' && typeof handler === 'function' ) handler.call( node, event );

}

// The target and its ancestors, ending with the window.
function pathOf( target ) {

	const path = [];

	for ( let node = target; node; ) {

		path.push( node );

		if ( node === globalThis ) break;

		node = node.nodeType === 9 ? globalThis : node.parentNode;

	}

	return path;

}

function find( root, selector, first ) {

	const found = [];
	const matches = matcher( selector.trim() );

	const visit = ( element ) => {

		for ( const child of element.childNodes ) {

			if ( child.nodeType !== 1 ) continue;

			if ( matches( child ) ) {

				found.push( child );

				if ( first ) return true;

			}

			if ( visit( child ) ) return true;

		}

		return false;

	};

	visit( root );

	return found;

}

// Matches `#id`, `.class`, `tag`, or `*`. Other selectors match nothing.
function matcher( selector ) {

	if ( selector === '*' ) return () => true;
	if ( /^#[\w-]+$/.test( selector ) ) return ( element ) => element.id === selector.slice( 1 );
	if ( /^\.[\w-]+$/.test( selector ) ) return ( element ) => element.classList.contains( selector.slice( 1 ) );
	if ( /^[a-z][\w-]*$/i.test( selector ) ) return ( element ) => element.tagName === selector.toUpperCase();

	return () => false;

}

function toNode( node, document ) {

	return typeof node === 'string' ? document.createTextNode( node ) : node;

}

function createStyle() {

	const style = {};

	Object.defineProperties( style, {
		setProperty: { value( name, value ) { this[ name ] = String( value ); } },
		getPropertyValue: { value( name ) { return this[ name ] ?? ''; } },
		removeProperty: { value( name ) { delete this[ name ]; } }
	} );

	return style;

}

export {
	BevyCanvas,
	BevyDocument,
	BevyElement,
	BevyEvent,
	BevyImage,
	addAnimationLoop,
	addFrameEndCallback,
	installBevyGlobals,
	removeAnimationLoop,
	removeFrameEndCallback,
	setPointerTarget
};
