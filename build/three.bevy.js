/**
 * @license
 * Copyright 2010-2026 Three.js Authors
 * SPDX-License-Identifier: MIT
 */
import { NearestFilter, SRGBColorSpace, warnOnce, SRGBToLinear, UnsignedByteType, FloatType, HalfFloatType, MirroredRepeatWrapping, RepeatWrapping, DoubleSide, BackSide, AdditiveBlending, MultiplyBlending, NoBlending, RedFormat, RGFormat, RGBAFormat, fromHalfFloat, Color, NoToneMapping, PCFShadowMap, Vector4, error, DEG2RAD, Vector3, Quaternion, Matrix4, NeutralToneMapping, AgXToneMapping, ACESFilmicToneMapping, CineonToneMapping, ReinhardToneMapping, LinearToneMapping, WebGLRenderTarget } from './three.core.js';
export { AddEquation, AddOperation, AdditiveAnimationBlendMode, AlphaFormat, AlwaysCompare, AlwaysDepth, AlwaysStencilFunc, AmbientLight, AnimationAction, AnimationClip, AnimationLoader, AnimationMixer, AnimationObjectGroup, AnimationUtils, ArcCurve, ArrayCamera, ArrowHelper, AttachedBindMode, Audio, AudioAnalyser, AudioContext, AudioListener, AudioLoader, AxesHelper, BasicDepthPacking, BasicShadowMap, BatchedMesh, BezierInterpolant, Bone, BooleanKeyframeTrack, Box2, Box3, Box3Helper, BoxGeometry, BoxHelper, BufferAttribute, BufferGeometry, BufferGeometryLoader, ByteType, Cache, Camera, CameraHelper, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, ClampToEdgeWrapping, Clock, ColorKeyframeTrack, ColorManagement, Compatibility, CompressedArrayTexture, CompressedCubeTexture, CompressedTexture, CompressedTextureLoader, ConeGeometry, ConstantAlphaFactor, ConstantColorFactor, Controls, CubeCamera, CubeDepthTexture, CubeReflectionMapping, CubeRefractionMapping, CubeTexture, CubeTextureLoader, CubicBezierCurve, CubicBezierCurve3, CubicInterpolant, CullFaceBack, CullFaceFront, CullFaceFrontBack, CullFaceNone, Curve, CurvePath, CustomBlending, CustomToneMapping, CylinderGeometry, Cylindrical, Data3DTexture, DataArrayTexture, DataTexture, DataTextureLoader, DataUtils, DecrementStencilOp, DecrementWrapStencilOp, DefaultLoadingManager, DepthFormat, DepthStencilFormat, DepthTexture, DetachedBindMode, DirectionalLight, DirectionalLightHelper, DiscreteInterpolant, DodecahedronGeometry, DstAlphaFactor, DstColorFactor, DynamicCopyUsage, DynamicDrawUsage, DynamicReadUsage, EdgesGeometry, EllipseCurve, EqualCompare, EqualDepth, EqualStencilFunc, EquirectangularReflectionMapping, EquirectangularRefractionMapping, Euler, EventDispatcher, ExternalTexture, ExtrudeGeometry, FileLoader, Float16BufferAttribute, Float32BufferAttribute, Fog, FogExp2, FramebufferTexture, FrontSide, Frustum, FrustumArray, GLBufferAttribute, GLSL1, GLSL3, GreaterCompare, GreaterDepth, GreaterEqualCompare, GreaterEqualDepth, GreaterEqualStencilFunc, GreaterStencilFunc, GridHelper, Group, HTMLTexture, HemisphereLight, HemisphereLightHelper, IcosahedronGeometry, ImageBitmapLoader, ImageLoader, ImageUtils, IncrementStencilOp, IncrementWrapStencilOp, InstancedBufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InstancedMesh, Int16BufferAttribute, Int32BufferAttribute, Int8BufferAttribute, IntType, InterleavedBuffer, InterleavedBufferAttribute, Interpolant, InterpolateBezier, InterpolateDiscrete, InterpolateLinear, InterpolateSmooth, InterpolationSamplingMode, InterpolationSamplingType, InvertStencilOp, KeepStencilOp, KeyframeTrack, LOD, LatheGeometry, Layers, LessCompare, LessDepth, LessEqualCompare, LessEqualDepth, LessEqualStencilFunc, LessStencilFunc, Light, LightProbe, LightShadow, Line, Line3, LineBasicMaterial, LineCurve, LineCurve3, LineDashedMaterial, LineLoop, LineSegments, LinearFilter, LinearInterpolant, LinearMipMapLinearFilter, LinearMipMapNearestFilter, LinearMipmapLinearFilter, LinearMipmapNearestFilter, LinearSRGBColorSpace, LinearTransfer, Loader, LoaderUtils, LoadingManager, LoopOnce, LoopPingPong, LoopRepeat, MOUSE, Material, MaterialBlending, MaterialLoader, MathUtils, Matrix2, Matrix3, MaxEquation, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshDistanceMaterial, MeshLambertMaterial, MeshMatcapMaterial, MeshNormalMaterial, MeshPhongMaterial, MeshPhysicalMaterial, MeshStandardMaterial, MeshToonMaterial, MinEquation, MixOperation, MultiplyOperation, NearestMipMapLinearFilter, NearestMipMapNearestFilter, NearestMipmapLinearFilter, NearestMipmapNearestFilter, NeverCompare, NeverDepth, NeverStencilFunc, NoColorSpace, NoNormalPacking, NormalAnimationBlendMode, NormalBlending, NormalGAPacking, NormalRGPacking, NotEqualCompare, NotEqualDepth, NotEqualStencilFunc, NumberKeyframeTrack, Object3D, ObjectLoader, ObjectSpaceNormalMap, OctahedronGeometry, OneFactor, OneMinusConstantAlphaFactor, OneMinusConstantColorFactor, OneMinusDstAlphaFactor, OneMinusDstColorFactor, OneMinusSrcAlphaFactor, OneMinusSrcColorFactor, OrthographicCamera, PCFSoftShadowMap, Path, PerspectiveCamera, Plane, PlaneGeometry, PlaneHelper, PointLight, PointLightHelper, Points, PointsMaterial, PolarGridHelper, PolyhedronGeometry, PositionalAudio, PropertyBinding, PropertyMixer, QuadraticBezierCurve, QuadraticBezierCurve3, QuaternionKeyframeTrack, QuaternionLinearInterpolant, R11_EAC_Format, RED_GREEN_RGTC2_Format, RED_RGTC1_Format, REVISION, RG11_EAC_Format, RGBADepthPacking, RGBAIntegerFormat, RGBA_ASTC_10x10_Format, RGBA_ASTC_10x5_Format, RGBA_ASTC_10x6_Format, RGBA_ASTC_10x8_Format, RGBA_ASTC_12x10_Format, RGBA_ASTC_12x12_Format, RGBA_ASTC_4x4_Format, RGBA_ASTC_5x4_Format, RGBA_ASTC_5x5_Format, RGBA_ASTC_6x5_Format, RGBA_ASTC_6x6_Format, RGBA_ASTC_8x5_Format, RGBA_ASTC_8x6_Format, RGBA_ASTC_8x8_Format, RGBA_BPTC_Format, RGBA_ETC2_EAC_Format, RGBA_PVRTC_2BPPV1_Format, RGBA_PVRTC_4BPPV1_Format, RGBA_S3TC_DXT1_Format, RGBA_S3TC_DXT3_Format, RGBA_S3TC_DXT5_Format, RGBDepthPacking, RGBFormat, RGBIntegerFormat, RGB_BPTC_SIGNED_Format, RGB_BPTC_UNSIGNED_Format, RGB_ETC1_Format, RGB_ETC2_Format, RGB_PVRTC_2BPPV1_Format, RGB_PVRTC_4BPPV1_Format, RGB_S3TC_DXT1_Format, RGDepthPacking, RGIntegerFormat, RawShaderMaterial, Ray, Raycaster, RectAreaLight, RedIntegerFormat, RenderObjectRefreshType, RenderTarget, RenderTarget3D, ReplaceStencilOp, ReverseSubtractEquation, RingGeometry, SIGNED_R11_EAC_Format, SIGNED_RED_GREEN_RGTC2_Format, SIGNED_RED_RGTC1_Format, SIGNED_RG11_EAC_Format, SRGBTransfer, Scene, ShaderMaterial, ShadowMaterial, Shape, ShapeGeometry, ShapePath, ShapeUtils, ShortType, Skeleton, SkeletonHelper, SkinnedMesh, Source, Sphere, SphereGeometry, Spherical, SphericalHarmonics3, SplineCurve, SpotLight, SpotLightHelper, Sprite, SpriteMaterial, SrcAlphaFactor, SrcAlphaSaturateFactor, SrcColorFactor, StaticCopyUsage, StaticDrawUsage, StaticReadUsage, StereoCamera, StreamCopyUsage, StreamDrawUsage, StreamReadUsage, StringKeyframeTrack, SubtractEquation, SubtractiveBlending, TOUCH, TangentSpaceNormalMap, TetrahedronGeometry, Texture, TextureLoader, TextureSource, TextureUtils, Timer, TimestampQuery, TorusGeometry, TorusKnotGeometry, Triangle, TriangleFanDrawMode, TriangleStripDrawMode, TrianglesDrawMode, TubeGeometry, UVMapping, Uint16BufferAttribute, Uint32BufferAttribute, Uint8BufferAttribute, Uint8ClampedBufferAttribute, Uniform, UniformsGroup, UniformsUtils, UnsignedInt101111Type, UnsignedInt248Type, UnsignedInt5999Type, UnsignedIntType, UnsignedShort4444Type, UnsignedShort5551Type, UnsignedShortType, VSMShadowMap, Vector2, VectorKeyframeTrack, VideoFrameTexture, VideoTexture, WebGL3DRenderTarget, WebGLArrayRenderTarget, WebGLCoordinateSystem, WebGPUCoordinateSystem, WebXRController, WireframeGeometry, WrapAroundEnding, ZeroCurvatureEnding, ZeroFactor, ZeroSlopeEnding, ZeroStencilOp, createCanvasElement, getConsoleFunction, log, setConsoleFunction, warn } from './three.core.js';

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
		this.tabIndex = -1;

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

		const index = reference === null ? -1 : this.childNodes.indexOf( reference );

		if ( index === -1 ) this.childNodes.push( child );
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

		if ( index !== -1 ) {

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

	if ( index !== -1 ) entries.splice( index, 1 );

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

const SIDES = { [ BackSide ]: 'back', [ DoubleSide ]: 'double' };
const WRAPS = { [ RepeatWrapping ]: 'repeat', [ MirroredRepeatWrapping ]: 'mirror' };
const CHANNELS = { [ RGBAFormat ]: 4, [ RGFormat ]: 2, [ RedFormat ]: 1 };
const TOPOLOGIES = { triangles: 'triangles', wireframe: 'lines', lines: 'lines', lineStrip: 'lineStrip', lineLoop: 'lineStrip', points: 'points' };
const IDENTITY_UV = [ 1, 0, 0, 1, 0, 0 ];
const WHITE = { r: 1, g: 1, b: 1 };

let _handle = 0;

/**
 * Returns a new handle, which names a Bevy entity in calls to the host.
 */
function allocateHandle() {

	return ++ _handle;

}

/**
 * Uploads geometries, materials, and textures to Bevy, again only when they
 * change, and frees them when they are disposed or garbage collected.
 *
 * A geometry is uploaded once for each way it is drawn: as triangles, lines,
 * wireframe, or points, with or without vertex colors, and for each group.
 */
class BevyResources {

	constructor( host ) {

		this._host = host;
		this._geometries = new WeakMap();
		this._materials = new WeakMap();
		this._textures = new WeakMap();
		this._live = new Set();
		this._stamp = 0;

		this._collected = new FinalizationRegistry( ( handles ) => this._free( handles ) );
		this._onDispose = ( event ) => this._release( event.target );

	}

	/**
	 * Starts a render. Materials are described at most once per render.
	 */
	begin() {

		this._stamp ++;

	}

	/**
	 * Returns the handle of `geometry` drawn by `object` with `material`, or
	 * `null` if there is nothing to draw.
	 */
	geometry( object, geometry, material, group, pointSize ) {

		const { attributes, index } = geometry;
		const position = attributes.position;

		if ( position === undefined || position.count === 0 ) return null;

		const mode = modeOf( object, material );
		const count = index !== null ? index.count : position.count;
		let start = Math.max( geometry.drawRange.start, 0 );
		let end = Math.min( count, geometry.drawRange.start + geometry.drawRange.count );

		if ( group !== null ) {

			start = Math.max( start, group.start );
			end = Math.min( end, group.start + group.count );

		}

		if ( end <= start ) return null;

		const normal = mode === 'points' ? undefined : matching( attributes.normal, position );
		const uv = TOPOLOGIES[ mode ] === 'triangles' ? matching( attributes.uv, position ) : undefined;
		const color = material.vertexColors === true ? matching( attributes.color, position ) : undefined;
		const normalColors = material.isMeshNormalMaterial === true && normal !== undefined;
		const flat = material.flatShading === true && mode === 'triangles';
		const key = [ mode, color !== undefined, normalColors, flat, group?.start, group?.count ].join( ' ' );

		const record = this._record( this._geometries, geometry );
		const parts = record.parts ??= new Map();
		let part = parts.get( key );

		if ( part === undefined ) {

			part = { handle: this._allocate( record ), state: [] };
			parts.set( key, part );

		}

		const state = [
			index, versionOf( index ), position, versionOf( position ), normal, versionOf( normal ),
			uv, versionOf( uv ), color, versionOf( color ), start, end, pointSize
		];

		if ( sameState( state, part.state ) === false ) {

			part.state = state;

			const description = { topology: TOPOLOGIES[ mode ], flat, pointSize };
			const normals = normal !== undefined ? floats( normal, 3 ) : null;
			const colors = color !== undefined ? floats( color, 4 ) : normalColors ? colorsOf( normals ) : null;

			this._host.geometry(
				part.handle,
				JSON.stringify( description ),
				floats( position, 3 ),
				normals,
				uv !== undefined ? floats( uv, 2 ) : null,
				colors,
				indicesOf( geometry, mode, start, end )
			);

		}

		return part.handle;

	}

	/**
	 * Returns the handle of `material`, uploading it if it changed.
	 */
	material( material ) {

		const record = this._record( this._materials, material );

		record.handle ??= this._allocate( record );

		if ( record.stamp !== this._stamp ) {

			record.stamp = this._stamp;

			const map = this.texture( material.map );
			const json = JSON.stringify( describeMaterial( material ) );

			if ( json !== record.json || map !== record.map ) {

				record.json = json;
				record.map = map;

				this._host.material( record.handle, json, map );

			}

		}

		return record.handle;

	}

	/**
	 * Returns the handle of `texture`, uploading it if its version changed, or
	 * `null` if it cannot be drawn.
	 */
	texture( texture ) {

		if ( texture === null || texture === undefined ) return null;

		const record = this._record( this._textures, texture );

		record.handle ??= this._allocate( record );

		if ( record.version !== texture.version ) {

			record.version = texture.version;

			const pixels = pixelsOf( texture );

			record.ready = pixels !== null;

			if ( record.ready ) {

				const description = {
					width: texture.image.width,
					height: texture.image.height,
					srgb: texture.colorSpace === SRGBColorSpace,
					flipY: texture.flipY,
					wrapS: WRAPS[ texture.wrapS ] ?? 'clamp',
					wrapT: WRAPS[ texture.wrapT ] ?? 'clamp',
					nearest: texture.magFilter === NearestFilter
				};

				this._host.texture( record.handle, JSON.stringify( description ), pixels );

			} else {

				warnOnce( 'THREE.BevyRenderer: Only data textures can be drawn so far. Other textures are ignored.' );

			}

		}

		return record.ready ? record.handle : null;

	}

	/**
	 * Frees everything uploaded.
	 */
	dispose() {

		this._free( this._live );

		this._geometries = new WeakMap();
		this._materials = new WeakMap();
		this._textures = new WeakMap();

	}

	_record( records, target ) {

		let record = records.get( target );

		if ( record === undefined ) {

			record = { handles: [] };
			records.set( target, record );

			target.addEventListener( 'dispose', this._onDispose );
			this._collected.register( target, record.handles, record );

		}

		return record;

	}

	_allocate( record ) {

		const handle = allocateHandle();

		record.handles.push( handle );
		this._live.add( handle );

		return handle;

	}

	_release( target ) {

		target.removeEventListener( 'dispose', this._onDispose );

		for ( const records of [ this._geometries, this._materials, this._textures ] ) {

			const record = records.get( target );

			if ( record === undefined ) continue;

			records.delete( target );
			this._collected.unregister( record );
			this._free( record.handles );

		}

	}

	_free( handles ) {

		for ( const handle of [ ...handles ] ) {

			if ( this._live.delete( handle ) ) this._host.destroy( handle );

		}

	}

}

function modeOf( object, material ) {

	if ( object.isPoints === true ) return 'points';
	if ( object.isLineSegments === true ) return 'lines';
	if ( object.isLineLoop === true ) return 'lineLoop';
	if ( object.isLine === true ) return 'lineStrip';
	if ( material.wireframe === true ) return 'wireframe';

	return 'triangles';

}

// The attribute, if it has a value for every vertex.
function matching( attribute, position ) {

	return attribute !== undefined && attribute.count === position.count ? attribute : undefined;

}

function versionOf( attribute ) {

	if ( attribute === undefined || attribute === null ) return -1;

	return attribute.isInterleavedBufferAttribute === true ? attribute.data.version : attribute.version;

}

function sameState( a, b ) {

	if ( a.length !== b.length ) return false;

	for ( let i = 0; i < a.length; i ++ ) {

		if ( a[ i ] !== b[ i ] ) return false;

	}

	return true;

}

// The values of `attribute` as `size` floats per vertex. Missing components
// are 0, and a missing alpha is 1.
function floats( attribute, size ) {

	const { array, count, itemSize } = attribute;

	if ( attribute.isInterleavedBufferAttribute !== true && attribute.normalized !== true && itemSize === size && array instanceof Float32Array ) {

		return array.subarray( 0, count * size );

	}

	const values = new Float32Array( count * size );

	for ( let i = 0, j = 0; i < count; i ++ ) {

		for ( let c = 0; c < size; c ++, j ++ ) {

			values[ j ] = c < itemSize ? attribute.getComponent( i, c ) : ( c === 3 ? 1 : 0 );

		}

	}

	return values;

}

// MeshNormalMaterial's colors: normals packed into sRGB, as linear RGBA.
function colorsOf( normals ) {

	const count = normals.length / 3;
	const colors = new Float32Array( count * 4 );

	for ( let i = 0; i < count; i ++ ) {

		for ( let c = 0; c < 3; c ++ ) colors[ i * 4 + c ] = SRGBToLinear( normals[ i * 3 + c ] * 0.5 + 0.5 );

		colors[ i * 4 + 3 ] = 1;

	}

	return colors;

}

// The vertices drawn, or `null` for all of them in order. Wireframes become
// the edges of each triangle, and line loops end where they started.
function indicesOf( geometry, mode, start, end ) {

	const index = geometry.index;

	if ( index === null && mode !== 'wireframe' && mode !== 'lineLoop' && start === 0 && end === geometry.attributes.position.count ) return null;

	const at = index !== null ? ( i ) => index.getX( i ) : ( i ) => i;

	if ( mode === 'wireframe' ) {

		end = start + Math.floor( ( end - start ) / 3 ) * 3;

		const edges = new Uint32Array( ( end - start ) * 2 );

		for ( let i = start, j = 0; i < end; i += 3 ) {

			const a = at( i ), b = at( i + 1 ), c = at( i + 2 );

			edges[ j ++ ] = a; edges[ j ++ ] = b;
			edges[ j ++ ] = b; edges[ j ++ ] = c;
			edges[ j ++ ] = c; edges[ j ++ ] = a;

		}

		return edges;

	}

	const loop = mode === 'lineLoop' ? 1 : 0;
	const indices = new Uint32Array( end - start + loop );

	if ( index !== null ) indices.set( index.array.subarray( start, end ) );
	else for ( let i = start; i < end; i ++ ) indices[ i - start ] = i;

	if ( loop === 1 ) indices[ end - start ] = indices[ 0 ];

	return indices;

}

function describeMaterial( material ) {

	const physical = material.isMeshPhysicalMaterial === true;
	const color = material.color ?? uniformColor( material ) ?? WHITE;
	const emissive = material.emissive;
	const intensity = material.emissiveIntensity ?? 1;
	const [ unlit, roughness, metalness ] = surfaceOf( material );

	return {
		unlit,
		color: [ color.r, color.g, color.b, material.opacity ],
		emissive: emissive !== undefined ? [ emissive.r * intensity, emissive.g * intensity, emissive.b * intensity ] : [ 0, 0, 0 ],
		roughness,
		metalness,
		side: SIDES[ material.side ] ?? 'front',
		alpha: alphaOf( material ),
		fog: material.fog === true,
		depthBias: material.polygonOffset === true ? - ( material.polygonOffsetFactor + material.polygonOffsetUnits ) : 0,
		clearcoat: physical ? material.clearcoat : 0,
		clearcoatRoughness: physical ? material.clearcoatRoughness : 0,
		transmission: physical ? material.transmission : 0,
		thickness: physical ? material.thickness : 0,
		ior: physical ? material.ior : 1.5,
		uvTransform: uvTransformOf( material.map )
	};

}

// Whether the material is unlit, and its roughness and metalness, from the
// lit materials' parameters.
function surfaceOf( material ) {

	if ( material.isMeshStandardMaterial === true ) return [ false, material.roughness, material.metalness ];

	// The GGX roughness with the highlight of Blinn-Phong's shininess.
	if ( material.isMeshPhongMaterial === true ) return [ false, Math.pow( 2 / ( material.shininess + 2 ), 0.25 ), 0 ];
	if ( material.isMeshLambertMaterial === true || material.isMeshToonMaterial === true ) return [ false, 1, 0 ];

	if ( material.isShaderMaterial === true ) {

		warnOnce( 'THREE.BevyRenderer: Shader materials are drawn in their color uniform, without their shaders.' );

	}

	return [ true, 1, 0 ];

}

// The first color uniform of a shader material.
function uniformColor( material ) {

	for ( const name in material.uniforms ) {

		const value = material.uniforms[ name ].value;

		if ( value !== null && value !== undefined && value.isColor === true ) return value;

	}

	return null;

}

function alphaOf( material ) {

	if ( material.blending === AdditiveBlending ) return 'add';
	if ( material.blending === MultiplyBlending ) return 'multiply';
	if ( material.transparent === true && material.blending !== NoBlending ) return 'blend';
	if ( material.alphaTest > 0 ) return { mask: material.alphaTest };

	return 'opaque';

}

function uvTransformOf( map ) {

	if ( map === null || map === undefined ) return IDENTITY_UV;

	if ( map.matrixAutoUpdate === true ) map.updateMatrix();

	const e = map.matrix.elements;

	return [ e[ 0 ], e[ 1 ], e[ 3 ], e[ 4 ], e[ 6 ], e[ 7 ] ];

}

// The texture's pixels as RGBA bytes, or `null` if it has none bee can read.
function pixelsOf( texture ) {

	const image = texture.image;

	if ( image === null || image === undefined || ArrayBuffer.isView( image.data ) === false ) return null;
	if ( image.depth > 1 || texture.isCompressedTexture === true ) return null;

	const { data, width, height } = image;
	const channels = CHANNELS[ texture.format ];
	const count = width * height;

	if ( channels === undefined || data.length < count * channels ) return null;

	if ( texture.type === UnsignedByteType && channels === 4 ) return data.subarray( 0, count * 4 );

	let read;

	if ( texture.type === UnsignedByteType ) read = ( value ) => value;
	else if ( texture.type === FloatType ) read = ( value ) => value * 255;
	else if ( texture.type === HalfFloatType ) read = ( value ) => fromHalfFloat( value ) * 255;
	else return null;

	const pixels = new Uint8ClampedArray( count * 4 );

	for ( let i = 0; i < count; i ++ ) {

		for ( let c = 0; c < 4; c ++ ) {

			pixels[ i * 4 + c ] = c < channels ? read( data[ i * channels + c ] ) : ( c === 3 ? 255 : 0 );

		}

	}

	return pixels;

}

const TONE_MAPPINGS = {
	[ NoToneMapping ]: 'none',
	[ LinearToneMapping ]: 'linear',
	[ ReinhardToneMapping ]: 'reinhard',
	[ CineonToneMapping ]: 'cineon',
	[ ACESFilmicToneMapping ]: 'aces',
	[ AgXToneMapping ]: 'agx',
	[ NeutralToneMapping ]: 'neutral'
};

const _color = new Color();
const _matrix = new Matrix4();
const _offset = new Matrix4();
const _position = new Vector3();
const _target = new Vector3();
const _scale = new Vector3();
const _quaternion = new Quaternion();
const _spin = new Quaternion();
const _zAxis = /*@__PURE__*/ new Vector3( 0, 0, 1 );

/**
 * A renderer with the API of `WebGLRenderer` that draws with Bevy, for
 * three.js scripts that run in bee.
 *
 * Each `render()` sends Bevy only what changed since the scene was last
 * rendered: geometries, materials, and textures when their versions change,
 * and objects, lights, and world matrices when they are added, change, or are
 * removed. Bevy keeps drawing the last state, like a canvas keeps its last
 * image, so scripts can also render on demand.
 *
 * Each scene and camera pair is a view: a Bevy camera that draws the scene on
 * its own render layer. When a frame renders, the views it did not render are
 * removed.
 */
class BevyRenderer {

	constructor( parameters = {} ) {

		const host = globalThis.__bevy;

		if ( host === undefined ) throw new Error( 'THREE.BevyRenderer: Bevy is not available. Run this script in bee.' );

		const { canvas = document.createElement( 'canvas' ), alpha = false } = parameters;

		this.isBevyRenderer = true;
		this.domElement = canvas;

		this.autoClear = true;
		this.autoClearColor = true;
		this.autoClearDepth = true;
		this.autoClearStencil = true;
		this.sortObjects = true;
		this.clippingPlanes = [];
		this.localClippingEnabled = false;
		this.toneMapping = NoToneMapping;
		this.toneMappingExposure = 1.0;
		this.outputColorSpace = SRGBColorSpace;
		this.transmissionResolutionScale = 1.0;

		this.shadowMap = { enabled: false, autoUpdate: true, needsUpdate: false, type: PCFShadowMap };
		this.debug = { checkShaderErrors: false, onShaderError: null };
		this.extensions = { get: () => null, has: () => false, init() {} };
		this.xr = { enabled: false, isPresenting: false, addEventListener() {}, removeEventListener() {}, getSession: () => null };

		this.capabilities = {
			isWebGL2: true,
			precision: 'highp',
			logarithmicDepthBuffer: false,
			reversedDepthBuffer: false,
			maxTextures: 16,
			maxVertexTextures: 16,
			maxTextureSize: 8192,
			maxCubemapSize: 8192,
			maxSamples: 4,
			getMaxAnisotropy: () => 16,
			getMaxPrecision: () => 'highp'
		};

		this.info = {
			autoReset: true,
			memory: { geometries: 0, textures: 0 },
			render: { frame: 0, calls: 0, triangles: 0, points: 0, lines: 0 },
			programs: null,
			reset() {}
		};

		this._host = host;
		this._resources = new BevyResources( host );
		this._width = canvas.width;
		this._height = canvas.height;
		this._pixelRatio = 1;
		this._viewport = new Vector4( 0, 0, this._width, this._height );
		this._scissor = new Vector4( 0, 0, this._width, this._height );
		this._scissorTest = false;
		this._clearColor = new Color( 0x000000 );
		this._clearAlpha = alpha === true ? 0 : 1;
		this._clearNext = false;
		this._renderTarget = null;
		this._animationLoop = null;

		this._views = new Map();
		this._rendered = new Set();
		this._update = new ViewUpdate();
		this._endFrame = () => this._removeUnrenderedViews();

		addFrameEndCallback( this._endFrame );
		setPointerTarget( canvas );

	}

	init() {

		return Promise.resolve( this );

	}

	getContext() {

		return null;

	}

	getPixelRatio() {

		return this._pixelRatio;

	}

	setPixelRatio( value ) {

		if ( value === undefined ) return;

		this._pixelRatio = value;
		this.setSize( this._width, this._height, false );

	}

	getSize( target ) {

		return target.set( this._width, this._height );

	}

	setSize( width, height, updateStyle = true ) {

		this._width = width;
		this._height = height;

		this.domElement.width = Math.floor( width * this._pixelRatio );
		this.domElement.height = Math.floor( height * this._pixelRatio );

		if ( updateStyle === true ) {

			this.domElement.style.width = width + 'px';
			this.domElement.style.height = height + 'px';

		}

		this.setViewport( 0, 0, width, height );

	}

	getDrawingBufferSize( target ) {

		return target.set( this._width * this._pixelRatio, this._height * this._pixelRatio ).floor();

	}

	setDrawingBufferSize( width, height, pixelRatio ) {

		this._pixelRatio = pixelRatio;
		this.setSize( width, height, false );

	}

	getCurrentViewport( target ) {

		return target.copy( this._viewport ).multiplyScalar( this._pixelRatio ).floor();

	}

	getViewport( target ) {

		return target.copy( this._viewport );

	}

	setViewport( x, y, width, height ) {

		if ( x.isVector4 === true ) this._viewport.copy( x );
		else this._viewport.set( x, y, width, height );

	}

	getScissor( target ) {

		return target.copy( this._scissor );

	}

	setScissor( x, y, width, height ) {

		if ( x.isVector4 === true ) this._scissor.copy( x );
		else this._scissor.set( x, y, width, height );

	}

	getScissorTest() {

		return this._scissorTest;

	}

	setScissorTest( boolean ) {

		this._scissorTest = boolean;

	}

	getClearColor( target ) {

		return target.copy( this._clearColor );

	}

	setClearColor( color, alpha = 1 ) {

		this._clearColor.set( color );
		this._clearAlpha = alpha;

	}

	getClearAlpha() {

		return this._clearAlpha;

	}

	setClearAlpha( alpha ) {

		this._clearAlpha = alpha;

	}

	clear( color = true ) {

		if ( color === true ) this._clearNext = true;

	}

	clearColor() {

		this.clear( true );

	}

	clearDepth() {}

	clearStencil() {}

	getRenderTarget() {

		return this._renderTarget;

	}

	setRenderTarget( renderTarget ) {

		this._renderTarget = renderTarget;

	}

	getActiveCubeFace() {

		return 0;

	}

	getActiveMipmapLevel() {

		return 0;

	}

	setAnimationLoop( callback ) {

		if ( this._animationLoop !== null ) removeAnimationLoop( this._animationLoop );

		this._animationLoop = callback;

		if ( callback !== null ) addAnimationLoop( callback );

	}

	compile() {

		return new Set();

	}

	compileAsync() {

		return Promise.resolve();

	}

	initTexture() {}

	resetState() {}

	readRenderTargetPixels() {}

	copyFramebufferToTexture() {}

	/**
	 * Sends Bevy the changes to the view of `scene` through `camera`.
	 */
	render( scene, camera ) {

		if ( camera === undefined || camera.isCamera !== true ) {

			error( 'THREE.BevyRenderer.render: camera is not an instance of THREE.Camera.' );
			return;

		}

		if ( this._renderTarget !== null ) {

			warnOnce( 'THREE.BevyRenderer: Rendering into render targets is not supported yet, so it draws nothing.' );
			return;

		}

		if ( scene.matrixWorldAutoUpdate === true ) scene.updateMatrixWorld();
		if ( camera.parent === null && camera.matrixWorldAutoUpdate === true ) camera.updateMatrixWorld();

		if ( scene.isScene === true ) scene.onBeforeRender( this, scene, camera, null );

		const view = this._viewOf( scene, camera );
		const update = this._update.reset();

		this._resources.begin();
		view.stamp ++;
		view.ambient.setRGB( 0, 0, 0 );

		if ( scene.isScene === true && scene.environment !== null ) {

			// A uniform white environment, which lights like an ambient light of π.
			view.ambient.setScalar( Math.PI * scene.environmentIntensity );

		}

		this._project( scene, scene, camera, view, update );
		this._removeUnseen( view, update );
		this._describeView( scene, camera, view, update );

		if ( update.isEmpty() === false ) this._host.frame( view.handle, JSON.stringify( update ), update.floats() );

		this._clearNext = false;
		this.info.render.frame ++;

		if ( scene.isScene === true ) scene.onAfterRender( this, scene, camera );

	}

	/**
	 * Removes everything this renderer sent Bevy.
	 */
	dispose() {

		removeFrameEndCallback( this._endFrame );
		this.setAnimationLoop( null );

		for ( const cameras of this._views.values() ) {

			for ( const view of cameras.values() ) this._destroyView( view );

		}

		this._views.clear();
		this._rendered.clear();
		this._resources.dispose();

	}

	_viewOf( scene, camera ) {

		let cameras = this._views.get( scene );

		if ( cameras === undefined ) this._views.set( scene, cameras = new Map() );

		let view = cameras.get( camera );

		if ( view === undefined ) {

			view = createNode();
			view.objects = new Map();
			view.stamp = 0;
			view.order = 0;
			view.ambient = new Color();

			cameras.set( camera, view );

		}

		if ( this._rendered.has( view ) === false ) {

			view.order = this._rendered.size;
			this._rendered.add( view );

		}

		return view;

	}

	_project( object, scene, camera, view, update ) {

		if ( object.visible === false ) return;

		if ( object.layers.test( camera.layers ) ) {

			if ( object.isLOD === true && object.autoUpdate === true ) object.update( camera );

			if ( object.isLight === true ) {

				this._light( object, view, update );

			} else if ( object.isMesh === true || object.isLine === true || object.isPoints === true || object.isSprite === true ) {

				this._draw( object, scene, camera, view, update );

			}

		}

		const children = object.children;

		for ( let i = 0, l = children.length; i < l; i ++ ) {

			this._project( children[ i ], scene, camera, view, update );

		}

	}

	// The nodes that draw `object` in `view`, marked as seen.
	_nodesOf( view, object ) {

		let entry = view.objects.get( object );

		if ( entry === undefined ) view.objects.set( object, entry = { stamp: 0, nodes: [] } );

		entry.stamp = view.stamp;

		return entry.nodes;

	}

	_draw( object, scene, camera, view, update ) {

		if ( object.isBatchedMesh === true ) {

			warnOnce( 'THREE.BevyRenderer: BatchedMesh is not supported yet.' );
			return;

		}

		if ( object.isSkinnedMesh === true ) warnOnce( 'THREE.BevyRenderer: Skinned meshes are drawn in their bind pose.' );
		if ( object.morphTargetInfluences !== undefined ) warnOnce( 'THREE.BevyRenderer: Morph targets are ignored.' );

		const { geometry, material } = object;
		const nodes = this._nodesOf( view, object );
		let drawn = 0;

		if ( Array.isArray( material ) ) {

			for ( const group of geometry.groups ) {

				const groupMaterial = material[ group.materialIndex ];

				if ( groupMaterial !== undefined && groupMaterial.visible === true && this._part( nodes, drawn, object, groupMaterial, group, scene, camera, update ) ) drawn ++;

			}

		} else if ( material.visible === true && this._part( nodes, drawn, object, material, null, scene, camera, update ) ) {

			drawn ++;

		}

		while ( nodes.length > drawn ) update.removed.push( nodes.pop().handle );

	}

	// Draws `object`'s geometry, or one group of it, with `material`. Returns
	// whether there was anything to draw.
	_part( nodes, index, object, material, group, scene, camera, update ) {

		// Shadow catchers would hide what is behind them without their shader.
		if ( material.isShadowMaterial === true ) return false;

		const geometry = object.geometry;

		object.onBeforeRender( this, scene, camera, geometry, material, group );

		const size = object.isPoints === true ? pointSize( material, camera, this._height ) : 0;
		const geometryHandle = this._resources.geometry( object, geometry, material, group, size );

		if ( geometryHandle !== null ) {

			const node = nodes[ index ] ??= createNode();
			const materialHandle = this._resources.material( material );
			const state = [ geometryHandle, materialHandle, object.castShadow, object.receiveShadow ];
			const key = state.join( ' ' );

			if ( node.state !== key ) {

				node.state = key;
				update.meshes.push( [ node.handle, ...state ] );

			}

			sendMatrix( update, node, object.isSprite === true ? spriteMatrix( object, camera ) : object.matrixWorld );

			if ( object.isInstancedMesh === true ) sendInstances( update, node, object );

		}

		object.onAfterRender( this, scene, camera, geometry, material, group );

		return geometryHandle !== null;

	}

	_light( light, view, update ) {

		if ( light.isAmbientLight === true ) {

			view.ambient.add( _color.copy( light.color ).multiplyScalar( light.intensity ) );
			return;

		}

		if ( light.isHemisphereLight === true ) {

			// The average of the sky and the ground.
			view.ambient.add( _color.copy( light.color ).add( light.groundColor ).multiplyScalar( light.intensity / 2 ) );
			return;

		}

		const description = describeLight( light, this.shadowMap.enabled );

		if ( description === null ) {

			warnOnce( `THREE.BevyRenderer: ${ light.type } is not supported yet.` );
			return;

		}

		const nodes = this._nodesOf( view, light );
		const node = nodes[ 0 ] ??= createNode();
		const key = JSON.stringify( description );

		if ( node.state !== key ) {

			node.state = key;
			update.lights.push( [ node.handle, description ] );

		}

		sendMatrix( update, node, lightMatrix( light ) );

	}

	_removeUnseen( view, update ) {

		for ( const [ object, entry ] of view.objects ) {

			if ( entry.stamp === view.stamp ) continue;

			for ( const node of entry.nodes ) update.removed.push( node.handle );

			view.objects.delete( object );

		}

	}

	_describeView( scene, camera, view, update ) {

		const viewport = this._viewport;
		const left = viewport.x;
		const top = this._height - viewport.y - viewport.w;
		const partial = left > 0 || top > 0 || viewport.z < globalThis.innerWidth || viewport.w < globalThis.innerHeight;
		const background = scene.isScene === true ? scene.background : null;

		// The first view clears the window, like a canvas starts each frame
		// cleared. Bevy clears whole windows, so later views that cover part of
		// it draw over what is there.
		let clear = null;

		if ( background !== null && background.isColor === true ) {

			clear = [ background.r, background.g, background.b, 1 ];

		} else if ( view.order === 0 || this._clearNext === true || ( this.autoClear === true && this.autoClearColor === true ) ) {

			clear = [ this._clearColor.r, this._clearColor.g, this._clearColor.b, this._clearAlpha ];

		}

		if ( view.order > 0 && partial ) clear = null;

		const description = {
			order: view.order,
			viewport: [ left, top, viewport.z, viewport.w ],
			clear,
			projection: projectionOf( camera ),
			toneMapping: TONE_MAPPINGS[ this.toneMapping ] ?? 'none',
			exposure: this.toneMappingExposure,
			ambient: [ view.ambient.r, view.ambient.g, view.ambient.b ],
			fog: scene.isScene === true ? fogOf( scene.fog ) : null
		};

		const key = JSON.stringify( description );

		if ( view.state !== key ) {

			view.state = key;
			update.view = description;

		}

		sendMatrix( update, view, camera.matrixWorld );

	}

	_removeUnrenderedViews() {

		if ( this._rendered.size === 0 ) return;

		for ( const [ scene, cameras ] of this._views ) {

			for ( const [ camera, view ] of cameras ) {

				if ( this._rendered.has( view ) ) continue;

				this._destroyView( view );
				cameras.delete( camera );

			}

			if ( cameras.size === 0 ) this._views.delete( scene );

		}

		this._rendered.clear();

	}

	_destroyView( view ) {

		for ( const entry of view.objects.values() ) {

			for ( const node of entry.nodes ) this._host.destroy( node.handle );

		}

		this._host.destroy( view.handle );

	}

}

/**
 * The changes to one view, sent to Bevy as JSON and an array of floats: the
 * matrices, 16 each, in the order listed, then for each instanced mesh, the
 * matrices of its instances and their colors, 3 each, if it has them.
 */
class ViewUpdate {

	constructor() {

		this._floats = new Float32Array( 1024 );
		this.reset();

	}

	reset() {

		this.view = null;
		this.meshes = [];
		this.lights = [];
		this.matrices = [];
		this.instances = [];
		this.removed = [];
		this._length = 0;
		this._instanceArrays = [];

		return this;

	}

	isEmpty() {

		return this.view === null && this.meshes.length === 0 && this.lights.length === 0 &&
			this.matrices.length === 0 && this.instances.length === 0 && this.removed.length === 0;

	}

	push( values ) {

		const length = this._length + values.length;

		if ( length > this._floats.length ) {

			const floats = new Float32Array( Math.max( length, this._floats.length * 2 ) );

			floats.set( this._floats.subarray( 0, this._length ) );
			this._floats = floats;

		}

		this._floats.set( values, this._length );
		this._length = length;

	}

	// Adds an array of instance matrices or colors, which go after every matrix.
	pushInstances( array ) {

		this._instanceArrays.push( array );

	}

	// Returns the floats to send: the matrices, then the instances.
	floats() {

		for ( const array of this._instanceArrays ) this.push( array );
		this._instanceArrays.length = 0;

		return this._floats.subarray( 0, this._length );

	}

	toJSON() {

		const { view, meshes, lights, matrices, instances, removed } = this;

		return { view, meshes, lights, matrices, instances, removed };

	}

}

// Something drawn in a view, and what was last sent for it.
function createNode() {

	return { handle: allocateHandle(), matrix: new Float32Array( 16 ).fill( NaN ), state: '', instances: '' };

}

// Sends `matrix` for `node` if it changed.
function sendMatrix( update, node, matrix ) {

	const elements = matrix.elements;
	const last = node.matrix;
	let changed = false;

	for ( let i = 0; i < 16; i ++ ) {

		const value = Math.fround( elements[ i ] );

		if ( value !== last[ i ] ) {

			last[ i ] = value;
			changed = true;

		}

	}

	if ( changed ) {

		update.matrices.push( node.handle );
		update.push( last );

	}

}

function sendInstances( update, node, mesh ) {

	const { count, instanceMatrix, instanceColor } = mesh;
	const key = `${ count } ${ instanceMatrix.version } ${ instanceColor !== null ? instanceColor.version : -1 }`;

	if ( node.instances === key ) return;

	node.instances = key;
	update.instances.push( [ node.handle, count, instanceColor !== null ] );
	update.pushInstances( instanceMatrix.array.subarray( 0, count * 16 ) );

	if ( instanceColor !== null ) update.pushInstances( instanceColor.array.subarray( 0, count * 3 ) );

}

// A sprite's quad, turned to face the camera.
function spriteMatrix( sprite, camera ) {

	const material = sprite.material;

	_position.setFromMatrixPosition( sprite.matrixWorld );
	_scale.setFromMatrixScale( sprite.matrixWorld );
	_scale.z = 1;

	if ( material.sizeAttenuation === false && camera.isPerspectiveCamera === true ) {

		const depth = - _target.copy( _position ).applyMatrix4( camera.matrixWorldInverse ).z;

		_scale.x *= depth;
		_scale.y *= depth;

	}

	_quaternion.setFromRotationMatrix( _matrix.extractRotation( camera.matrixWorld ) );
	_quaternion.multiply( _spin.setFromAxisAngle( _zAxis, material.rotation ) );
	_offset.makeTranslation( 0.5 - sprite.center.x, 0.5 - sprite.center.y, 0 );

	return _matrix.compose( _position, _quaternion, _scale ).multiply( _offset );

}

// The size of points in world units, so they cover as many pixels as in
// WebGL, or 0 for single pixels.
function pointSize( material, camera, height ) {

	if ( material.isPointsMaterial !== true || material.sizeAttenuation === false ) return 0;

	if ( camera.isPerspectiveCamera === true ) return material.size * Math.tan( camera.fov * DEG2RAD / 2 ) / camera.zoom;
	if ( camera.isOrthographicCamera === true ) return material.size * ( camera.top - camera.bottom ) / ( camera.zoom * height );

	return 0;

}

function describeLight( light, shadows ) {

	const color = [ light.color.r, light.color.g, light.color.b ];
	const intensity = light.intensity;
	const shadow = shadows === true && light.castShadow === true;

	if ( light.isDirectionalLight === true ) return { directional: { color, intensity, shadow } };
	if ( light.isPointLight === true ) return { point: { color, intensity, distance: light.distance, shadow } };
	if ( light.isSpotLight === true ) return { spot: { color, intensity, distance: light.distance, angle: light.angle, penumbra: light.penumbra, shadow } };
	if ( light.isRectAreaLight === true ) return { rect: { color, intensity, width: light.width, height: light.height } };

	return null;

}

// The light's world position, turned so -Z points at its target.
function lightMatrix( light ) {

	if ( light.isRectAreaLight === true ) return light.matrixWorld;

	_position.setFromMatrixPosition( light.matrixWorld );
	_matrix.identity();

	if ( light.target !== undefined ) {

		// A target outside the scene is not updated by it.
		if ( light.target.parent === null ) light.target.updateMatrixWorld();

		_target.setFromMatrixPosition( light.target.matrixWorld );
		_matrix.lookAt( _position, _target, light.up );

	}

	return _matrix.setPosition( _position );

}

function projectionOf( camera ) {

	const { near, far, zoom } = camera;

	if ( camera.isOrthographicCamera === true ) {

		const dx = ( camera.right - camera.left ) / ( 2 * zoom );
		const dy = ( camera.top - camera.bottom ) / ( 2 * zoom );
		const cx = ( camera.right + camera.left ) / 2;
		const cy = ( camera.top + camera.bottom ) / 2;

		return { orthographic: { left: cx - dx, right: cx + dx, top: cy + dy, bottom: cy - dy, near, far } };

	}

	if ( camera.isPerspectiveCamera === true ) {

		return { perspective: { fov: 2 * Math.atan( Math.tan( camera.fov * DEG2RAD / 2 ) / zoom ), near, far } };

	}

	warnOnce( 'THREE.BevyRenderer: Only perspective and orthographic cameras are supported. Others are drawn as a 50° perspective camera.' );

	return { perspective: { fov: 50 * DEG2RAD, near: 0.1, far: 2000 } };

}

function fogOf( fog ) {

	if ( fog === null ) return null;

	const color = [ fog.color.r, fog.color.g, fog.color.b ];

	if ( fog.isFogExp2 === true ) return { exponential: { color, density: fog.density } };

	return { linear: { color, near: fog.near, far: fog.far } };

}

/**
 * Stands in for `PMREMGenerator`. Bevy cannot use the environment maps it
 * would make yet, so it returns empty render targets, and a scene with an
 * environment is lit as if by a uniform white one.
 */
class BevyPMREMGenerator {

	constructor( renderer ) {

		this._renderer = renderer;

	}

	fromScene() {

		return createTarget();

	}

	fromEquirectangular() {

		return createTarget();

	}

	fromCubemap() {

		return createTarget();

	}

	compileCubemapShader() {}

	compileEquirectangularShader() {}

	dispose() {}

}

function createTarget() {

	const target = new WebGLRenderTarget( 1, 1 );

	target.texture.name = 'PMREM.cubeUv';

	return target;

}

// Scripts create elements and listen to the window as soon as they run.
installBevyGlobals();

export { ACESFilmicToneMapping, AdditiveBlending, AgXToneMapping, BackSide, BevyPMREMGenerator, BevyRenderer, CineonToneMapping, Color, DoubleSide, FloatType, HalfFloatType, LinearToneMapping, Matrix4, MirroredRepeatWrapping, MultiplyBlending, NearestFilter, NeutralToneMapping, NoBlending, NoToneMapping, PCFShadowMap, BevyPMREMGenerator as PMREMGenerator, Quaternion, RGBAFormat, RGFormat, RedFormat, ReinhardToneMapping, RepeatWrapping, SRGBColorSpace, UnsignedByteType, Vector3, Vector4, WebGLRenderTarget, BevyRenderer as WebGLRenderer, BevyRenderer as WebGPURenderer, error, installBevyGlobals, warnOnce };
