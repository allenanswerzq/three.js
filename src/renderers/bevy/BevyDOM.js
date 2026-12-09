/**
 * The browser objects three.js scripts expect, for scripts that run inside
 * Bevy, where there is no DOM.
 *
 * The window is `globalThis`. Its document has a body, elements keep their
 * children, attributes, and listeners, `canvas.getContext( '2d' )` draws into
 * an RGBA8 pixel buffer for `CanvasTexture`, `Image` decodes `data:`, `blob:`,
 * and `http:`/`https:` sources, and each frame Bevy calls `__bevyFrame()`
 * with the window size and input.
 */

( function () {

	const _listeners = new WeakMap();
	const _frameCallbacks = new Map();
	const _animationLoops = new Set();
	const _frameEndCallbacks = new Set();
	const _blobUrls = new Map();

	let _frameId = 0;
	let _blobId = 0;
	let _pointerTarget = null;
		let _loaded = false;

	const _pointer = { x: 0, y: 0, buttons: 0 };
	const _downPos = { x: 0, y: 0, active: false };
	const _modifiers = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };

	const BUTTON_BITS = [ 1, 4, 2, 8, 16 ];

	const KEY_CODES = {
		Backspace: 8, Tab: 9, Enter: 13, ShiftLeft: 16, ShiftRight: 16, ControlLeft: 17, ControlRight: 17,
		AltLeft: 18, AltRight: 18, Escape: 27, Space: 32, PageUp: 33, PageDown: 34, End: 35, Home: 36,
		ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46, MetaLeft: 91, MetaRight: 92
	};

	const NAMED_COLORS = {
		transparent: [ 0, 0, 0, 0 ],
		black: [ 0, 0, 0, 255 ],
		white: [ 255, 255, 255, 255 ],
		red: [ 255, 0, 0, 255 ],
		green: [ 0, 128, 0, 255 ],
		lime: [ 0, 255, 0, 255 ],
		blue: [ 0, 0, 255, 255 ],
		yellow: [ 255, 255, 0, 255 ],
		cyan: [ 0, 255, 255, 255 ],
		aqua: [ 0, 255, 255, 255 ],
		magenta: [ 255, 0, 255, 255 ],
		fuchsia: [ 255, 0, 255, 255 ],
		gray: [ 128, 128, 128, 255 ],
		grey: [ 128, 128, 128, 255 ],
		darkgray: [ 169, 169, 169, 255 ],
		darkgrey: [ 169, 169, 169, 255 ],
		lightgray: [ 211, 211, 211, 255 ],
		lightgrey: [ 211, 211, 211, 255 ],
		silver: [ 192, 192, 192, 255 ],
		orange: [ 255, 165, 0, 255 ],
		gold: [ 255, 215, 0, 255 ],
		purple: [ 128, 0, 128, 255 ],
		pink: [ 255, 192, 203, 255 ],
		brown: [ 165, 42, 42, 255 ],
		navy: [ 0, 0, 128, 255 ],
		teal: [ 0, 128, 128, 255 ],
		olive: [ 128, 128, 0, 255 ],
		maroon: [ 128, 0, 0, 255 ],
		coral: [ 255, 127, 80, 255 ],
		crimson: [ 220, 20, 60, 255 ],
		indigo: [ 75, 0, 130, 255 ],
		violet: [ 238, 130, 238, 255 ],
		skyblue: [ 135, 206, 235, 255 ],
		steelblue: [ 70, 130, 180, 255 ],
		slategray: [ 112, 128, 144, 255 ]
	};

	// 5x7 bitmap font for ASCII 32..126, 7 rows of 5-bit masks (MSB left).
	const FONT_5X7 = {
		' ': [ 0, 0, 0, 0, 0, 0, 0 ],
		'!': [ 4, 4, 4, 4, 4, 0, 4 ],
		'"': [ 10, 10, 10, 0, 0, 0, 0 ],
		'#': [ 10, 10, 31, 10, 31, 10, 10 ],
		'$': [ 4, 15, 20, 14, 5, 30, 4 ],
		'%': [ 24, 25, 2, 4, 8, 19, 3 ],
		'&': [ 12, 18, 20, 8, 21, 18, 13 ],
		"'": [ 4, 4, 8, 0, 0, 0, 0 ],
		'(': [ 2, 4, 8, 8, 8, 4, 2 ],
		')': [ 8, 4, 2, 2, 2, 4, 8 ],
		'*': [ 0, 4, 21, 14, 21, 4, 0 ],
		'+': [ 0, 4, 4, 31, 4, 4, 0 ],
		',': [ 0, 0, 0, 0, 4, 4, 8 ],
		'-': [ 0, 0, 0, 31, 0, 0, 0 ],
		'.': [ 0, 0, 0, 0, 0, 12, 12 ],
		'/': [ 1, 1, 2, 4, 8, 16, 16 ],
		'0': [ 14, 17, 19, 21, 25, 17, 14 ],
		'1': [ 4, 12, 4, 4, 4, 4, 14 ],
		'2': [ 14, 17, 1, 6, 8, 16, 31 ],
		'3': [ 31, 2, 4, 2, 1, 17, 14 ],
		'4': [ 2, 6, 10, 18, 31, 2, 2 ],
		'5': [ 31, 16, 30, 1, 1, 17, 14 ],
		'6': [ 6, 8, 16, 30, 17, 17, 14 ],
		'7': [ 31, 1, 2, 4, 8, 8, 8 ],
		'8': [ 14, 17, 17, 14, 17, 17, 14 ],
		'9': [ 14, 17, 17, 15, 1, 2, 12 ],
		':': [ 0, 12, 12, 0, 12, 12, 0 ],
		';': [ 0, 12, 12, 0, 12, 4, 8 ],
		'<': [ 2, 4, 8, 16, 8, 4, 2 ],
		'=': [ 0, 0, 31, 0, 31, 0, 0 ],
		'>': [ 8, 4, 2, 1, 2, 4, 8 ],
		'?': [ 14, 17, 1, 2, 4, 0, 4 ],
		'@': [ 14, 17, 23, 21, 23, 16, 14 ],
		'A': [ 14, 17, 17, 31, 17, 17, 17 ],
		'B': [ 30, 17, 17, 30, 17, 17, 30 ],
		'C': [ 14, 17, 16, 16, 16, 17, 14 ],
		'D': [ 28, 18, 17, 17, 17, 18, 28 ],
		'E': [ 31, 16, 16, 30, 16, 16, 31 ],
		'F': [ 31, 16, 16, 30, 16, 16, 16 ],
		'G': [ 14, 17, 16, 23, 17, 17, 15 ],
		'H': [ 17, 17, 17, 31, 17, 17, 17 ],
		'I': [ 14, 4, 4, 4, 4, 4, 14 ],
		'J': [ 7, 2, 2, 2, 2, 18, 12 ],
		'K': [ 17, 18, 20, 24, 20, 18, 17 ],
		'L': [ 16, 16, 16, 16, 16, 16, 31 ],
		'M': [ 17, 27, 21, 21, 17, 17, 17 ],
		'N': [ 17, 25, 21, 19, 17, 17, 17 ],
		'O': [ 14, 17, 17, 17, 17, 17, 14 ],
		'P': [ 30, 17, 17, 30, 16, 16, 16 ],
		'Q': [ 14, 17, 17, 17, 21, 18, 13 ],
		'R': [ 30, 17, 17, 30, 20, 18, 17 ],
		'S': [ 15, 16, 16, 14, 1, 1, 30 ],
		'T': [ 31, 4, 4, 4, 4, 4, 4 ],
		'U': [ 17, 17, 17, 17, 17, 17, 14 ],
		'V': [ 17, 17, 17, 17, 17, 10, 4 ],
		'W': [ 17, 17, 17, 21, 21, 27, 17 ],
		'X': [ 17, 17, 10, 4, 10, 17, 17 ],
		'Y': [ 17, 17, 10, 4, 4, 4, 4 ],
		'Z': [ 31, 1, 2, 4, 8, 16, 31 ],
		'[': [ 14, 8, 8, 8, 8, 8, 14 ],
		'\\': [ 16, 16, 8, 4, 2, 1, 1 ],
		']': [ 14, 2, 2, 2, 2, 2, 14 ],
		'^': [ 4, 10, 17, 0, 0, 0, 0 ],
		'_': [ 0, 0, 0, 0, 0, 0, 31 ],
		'`': [ 8, 4, 2, 0, 0, 0, 0 ],
		'a': [ 0, 0, 14, 1, 15, 17, 15 ],
		'b': [ 16, 16, 22, 25, 17, 17, 30 ],
		'c': [ 0, 0, 14, 16, 16, 17, 14 ],
		'd': [ 1, 1, 13, 19, 17, 17, 15 ],
		'e': [ 0, 0, 14, 17, 31, 16, 14 ],
		'f': [ 6, 9, 8, 28, 8, 8, 8 ],
		'g': [ 0, 15, 17, 17, 15, 1, 14 ],
		'h': [ 16, 16, 22, 25, 17, 17, 17 ],
		'i': [ 4, 0, 12, 4, 4, 4, 14 ],
		'j': [ 2, 0, 6, 2, 2, 18, 12 ],
		'k': [ 16, 16, 18, 20, 24, 20, 18 ],
		'l': [ 12, 4, 4, 4, 4, 4, 14 ],
		'm': [ 0, 0, 26, 21, 21, 17, 17 ],
		'n': [ 0, 0, 22, 25, 17, 17, 17 ],
		'o': [ 0, 0, 14, 17, 17, 17, 14 ],
		'p': [ 0, 0, 30, 17, 30, 16, 16 ],
		'q': [ 0, 0, 13, 19, 15, 1, 1 ],
		'r': [ 0, 0, 22, 25, 16, 16, 16 ],
		's': [ 0, 0, 14, 16, 14, 1, 30 ],
		't': [ 8, 8, 28, 8, 8, 9, 6 ],
		'u': [ 0, 0, 17, 17, 17, 19, 13 ],
		'v': [ 0, 0, 17, 17, 17, 10, 4 ],
		'w': [ 0, 0, 17, 17, 21, 21, 10 ],
		'x': [ 0, 0, 17, 10, 4, 10, 17 ],
		'y': [ 0, 0, 17, 17, 15, 1, 14 ],
		'z': [ 0, 0, 31, 2, 4, 8, 31 ],
		'{': [ 2, 4, 4, 8, 4, 4, 2 ],
		'|': [ 4, 4, 4, 4, 4, 4, 4 ],
		'}': [ 8, 4, 4, 2, 4, 4, 8 ],
		'~': [ 0, 0, 8, 21, 2, 0, 0 ]
	};

	class BevyBlob {

		constructor( parts = [], options = {} ) {

			const chunks = [];
			let total = 0;

			for ( const part of parts ) {

				let bytes;

				if ( part instanceof BevyBlob ) {

					bytes = part._bytes;

				} else if ( part instanceof ArrayBuffer ) {

					bytes = new Uint8Array( part );

				} else if ( ArrayBuffer.isView( part ) ) {

					bytes = new Uint8Array( part.buffer, part.byteOffset, part.byteLength );

				} else {

					bytes = encodeUtf8( String( part ) );

				}

				chunks.push( bytes );
				total += bytes.byteLength;

			}

			const out = new Uint8Array( total );
			let offset = 0;

			for ( const chunk of chunks ) {

				out.set( chunk, offset );
				offset += chunk.byteLength;

			}

			this._bytes = out;
			this.size = total;
			this.type = options.type !== undefined ? String( options.type ).toLowerCase() : '';

		}

		arrayBuffer() {

			return Promise.resolve( this._bytes.slice().buffer );

		}

		bytes() {

			return Promise.resolve( this._bytes.slice() );

		}

		text() {

			return Promise.resolve( new TextDecoder().decode( this._bytes ) );

		}

		slice( start = 0, end = this.size, contentType = '' ) {

			return new BevyBlob( [ this._bytes.subarray( start, end ) ], { type: contentType } );

		}

	}

		class BevyImageBitmap {

			constructor( width, height, pixels ) {

				this.width = width;
				this.height = height;
				this._pixels = pixels;
				this._isImageBitmap = true;

			}

			close() {

				this.width = 0;
				this.height = 0;
				this._pixels = null;

			}

		}

		async function createImageBitmap( source, ...args ) {

			let sx = null, sy = null, sw = null, sh = null, options = {};

			if ( args.length >= 4 && typeof args[ 0 ] === 'number' ) {

				sx = args[ 0 ];
				sy = args[ 1 ];
				sw = args[ 2 ];
				sh = args[ 3 ];
				if ( args[ 4 ] && typeof args[ 4 ] === 'object' ) options = args[ 4 ];

			} else if ( args[ 0 ] && typeof args[ 0 ] === 'object' ) {

				options = args[ 0 ];

			}

			let width = 0;
			let height = 0;
			let pixels = null;

			if ( source?._isImageBitmap === true ) {

				if ( source._pixels instanceof Uint8ClampedArray && source.width > 0 && source.height > 0 ) {

					width = source.width;
					height = source.height;
					pixels = new Uint8ClampedArray( source._pixels );

				}

			} else if ( source instanceof BevyCanvas || ( source?._pixels instanceof Uint8ClampedArray && ! ( source?._encodedBytes instanceof Uint8Array ) ) ) {

				source._ensurePixels?.();
				if ( source._pixels instanceof Uint8ClampedArray && source.width > 0 && source.height > 0 ) {

					width = source.width;
					height = source.height;
					pixels = new Uint8ClampedArray( source._pixels );

				}

			} else if ( source instanceof BevyImage || source?._encodedBytes instanceof Uint8Array ) {

				if ( source._pixels instanceof Uint8ClampedArray && source.width > 0 && source.height > 0 ) {

					width = source.width;
					height = source.height;
					pixels = new Uint8ClampedArray( source._pixels );

				} else if ( source._encodedBytes instanceof Uint8Array ) {

					const decoded = globalThis.__bevy?.decodeImage?.( source._encodedBytes );
					if ( decoded ) {

						width = decoded.width;
						height = decoded.height;
						pixels = new Uint8ClampedArray( decoded.data );

					}

				}

			} else if ( source instanceof BevyBlob || typeof source?.bytes === 'function' || typeof source?.arrayBuffer === 'function' ) {

				const bytes = source._bytes instanceof Uint8Array
					? source._bytes
					: ( typeof source.bytes === 'function' ? await source.bytes() : new Uint8Array( await source.arrayBuffer() ) );
				const decoded = globalThis.__bevy?.decodeImage?.( bytes );
				if ( decoded ) {

					width = decoded.width;
					height = decoded.height;
					pixels = new Uint8ClampedArray( decoded.data );

				}

			}

			if ( pixels === null || width <= 0 || height <= 0 ) {

				throw new Error( 'createImageBitmap: unsupported or invalid image source' );

			}

			if ( sw !== null && sh !== null ) {

				const outW = Math.abs( Math.trunc( sw ) );
				const outH = Math.abs( Math.trunc( sh ) );
				if ( outW <= 0 || outH <= 0 ) throw new RangeError( 'createImageBitmap: crop dimensions must be non-zero' );
				const x0 = Math.trunc( sw < 0 ? sx + sw : sx );
				const y0 = Math.trunc( sh < 0 ? sy + sh : sy );
				const cropped = new Uint8ClampedArray( outW * outH * 4 );
				for ( let y = 0; y < outH; y ++ ) {

					const srcY = y0 + y;
					if ( srcY < 0 || srcY >= height ) continue;
					for ( let x = 0; x < outW; x ++ ) {

						const srcX = x0 + x;
						if ( srcX < 0 || srcX >= width ) continue;
						const s = ( srcY * width + srcX ) * 4;
						const d = ( y * outW + x ) * 4;
						cropped[ d ] = pixels[ s ];
						cropped[ d + 1 ] = pixels[ s + 1 ];
						cropped[ d + 2 ] = pixels[ s + 2 ];
						cropped[ d + 3 ] = pixels[ s + 3 ];

					}

				}
				width = outW;
				height = outH;
				pixels = cropped;

			}

			if ( options?.imageOrientation === 'flipY' ) {

				const rowBytes = width * 4;
				const flipped = new Uint8ClampedArray( pixels.length );
				for ( let y = 0; y < height; y ++ ) {

					const srcOff = ( height - 1 - y ) * rowBytes;
					flipped.set( pixels.subarray( srcOff, srcOff + rowBytes ), y * rowBytes );

				}
				pixels = flipped;

			}

			return new BevyImageBitmap( width, height, pixels );

		}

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
				this.style = createStyle( ownerDocument );
			this.dataset = {};
				this.classList = new BevyClassList( [], ownerDocument );
				this._id = '';
				this._textContent = '';
			this.innerHTML = '';
			this.tabIndex = - 1;
			this.clientLeft = 0;
			this.clientTop = 0;
			this.scrollLeft = 0;
			this.scrollTop = 0;

			this._attributes = new Map();

		}

			get id() {

				return this._id;

			}

			set id( value ) {

				const next = String( value ?? '' );
				if ( next !== this._id ) {

					this._id = next;
					markLayoutDirty( this.ownerDocument );

				}

			}

			get textContent() {

				return this._textContent;

			}

			set textContent( value ) {

				const next = String( value ?? '' );
				if ( next !== this._textContent ) {

					this._textContent = next;
					markLayoutDirty( this.ownerDocument );

				}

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

				this.classList = new BevyClassList( String( value ).split( /\s+/ ).filter( Boolean ), this.ownerDocument );
				markLayoutDirty( this.ownerDocument );

		}

		get innerText() {

			return this.textContent;

		}

		set innerText( value ) {

			this.textContent = String( value );

		}

		get clientWidth() {

				return rectOf( this ).clientWidth;

		}

		get clientHeight() {

				return rectOf( this ).clientHeight;

		}

		get offsetWidth() {

				return rectOf( this ).width;

		}

		get offsetHeight() {

				return rectOf( this ).height;

		}

		getBoundingClientRect() {

				const r = rectOf( this );
				return { x: r.x, y: r.y, left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };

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
			if ( child.tagName === 'STYLE' && child.textContent && this.ownerDocument?._addStyleSheet ) {

				this.ownerDocument._addStyleSheet( child.textContent );

			}

				markLayoutDirty( this.ownerDocument );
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
					markLayoutDirty( this.ownerDocument );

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
				else if ( name === 'style' ) this.style.cssText = value;
			else this._attributes.set( name, value );

		}

		getAttribute( name ) {

			if ( name === 'id' ) return this.id || null;
			if ( name === 'class' ) return this.className || null;
				if ( name === 'style' ) return this.style.cssText || null;

			return this._attributes.get( name ) ?? null;

		}

		hasAttribute( name ) {

			return this.getAttribute( name ) !== null;

		}

		removeAttribute( name ) {

			if ( name === 'id' ) this.id = '';
			else if ( name === 'class' ) this.className = '';
				else if ( name === 'style' ) this.style.cssText = '';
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

		cloneNode( deep = false ) {

			const copy = this.ownerDocument.createElement( this.tagName.toLowerCase() );
			copy.id = this.id;
			copy.className = this.className;
			copy.textContent = this.textContent;
			copy.innerHTML = this.innerHTML;
			Object.assign( copy.style, this.style );
			Object.assign( copy.dataset, this.dataset );
			for ( const [ k, v ] of this._attributes ) copy._attributes.set( k, v );
			if ( deep ) {

				for ( const child of this.childNodes ) {

					if ( child.nodeType === 3 ) copy.appendChild( this.ownerDocument.createTextNode( child.textContent ) );
					else if ( typeof child.cloneNode === 'function' ) copy.appendChild( child.cloneNode( true ) );

				}

			}

			return copy;

		}

	}

	class CanvasGradient {

		constructor( kind, params ) {

			this._kind = kind;
			this._params = params;
			this._stops = [];
				this._lut = null;
				this._lut32 = null;
				this._opaque = false;

		}

		addColorStop( offset, color ) {

			const clamped = Math.max( 0, Math.min( 1, Number( offset ) || 0 ) );
			this._stops.push( { offset: clamped, color: parseCssColor( color ) } );
			this._stops.sort( ( a, b ) => a.offset - b.offset );
				this._lut = null;
				this._lut32 = null;

		}

			_ensureLut() {

				if ( this._lut !== null ) return this._lut;

				const lut = new Uint8ClampedArray( 256 * 4 );
			const stops = this._stops;
				let opaque = stops.length > 0;

				if ( stops.length > 0 ) {

					for ( let i = 0; i < 256; i ++ ) {

						const t = i / 255;
						let r, g, b, a;

						if ( stops.length === 1 || t <= stops[ 0 ].offset ) {

							[ r, g, b, a ] = stops[ 0 ].color;

						} else if ( t >= stops[ stops.length - 1 ].offset ) {

							[ r, g, b, a ] = stops[ stops.length - 1 ].color;

						} else {

							let prev = stops[ 0 ];
							let next = stops[ stops.length - 1 ];

							for ( let s = 1; s < stops.length; s ++ ) {

								if ( t <= stops[ s ].offset ) {

									prev = stops[ s - 1 ];
									next = stops[ s ];
									break;

								}

							}

							const span = next.offset - prev.offset;
							const f = span > 1e-8 ? ( t - prev.offset ) / span : 0;
							r = Math.round( prev.color[ 0 ] + ( next.color[ 0 ] - prev.color[ 0 ] ) * f );
							g = Math.round( prev.color[ 1 ] + ( next.color[ 1 ] - prev.color[ 1 ] ) * f );
							b = Math.round( prev.color[ 2 ] + ( next.color[ 2 ] - prev.color[ 2 ] ) * f );
							a = Math.round( prev.color[ 3 ] + ( next.color[ 3 ] - prev.color[ 3 ] ) * f );

						}

						if ( a < 255 ) opaque = false;
						const o = i * 4;
						lut[ o ] = r;
						lut[ o + 1 ] = g;
						lut[ o + 2 ] = b;
						lut[ o + 3 ] = a;

					}

				}

				this._lut = lut;
				this._lut32 = new Uint32Array( lut.buffer );
				this._opaque = opaque;
				return lut;

			}

			_paramAt( x, y ) {

			if ( this._kind === 'linear' ) {

					const p = this._params;
					const dx = p[ 2 ] - p[ 0 ];
					const dy = p[ 3 ] - p[ 1 ];
				const lenSq = dx * dx + dy * dy;
					return lenSq > 1e-8 ? ( ( x - p[ 0 ] ) * dx + ( y - p[ 1 ] ) * dy ) / lenSq : 0;

				}

				const p = this._params;
				const x0 = p[ 0 ], y0 = p[ 1 ], r0 = p[ 2 ], x1 = p[ 3 ], y1 = p[ 4 ], r1 = p[ 5 ];
				const dx = x - x1;
				const dy = y - y1;
				const span = r1 - r0;

				if ( Math.abs( x0 - x1 ) < 1e-6 && Math.abs( y0 - y1 ) < 1e-6 ) {

					return Math.abs( span ) > 1e-8 ? ( Math.hypot( dx, dy ) - r0 ) / span : 1;

				}

				const fx = x0 - x1, fy = y0 - y1;
				const px = x - x0, py = y - y0;
				const a = fx * fx + fy * fy - span * span;
				const b = 2 * ( px * fx + py * fy - r0 * span );
				const c = px * px + py * py - r0 * r0;

				if ( Math.abs( a ) < 1e-8 ) return Math.abs( b ) > 1e-8 ? - c / b : 0;

				const disc = Math.max( 0, b * b - 4 * a * c );
				return ( - b + Math.sqrt( disc ) ) / ( 2 * a );

			}

			sampleInto( x, y, out ) {

				const lut = this._ensureLut();
				const t = this._paramAt( x, y );
				const k = ( t <= 0 ? 0 : t >= 1 ? 255 : ( t * 255 + 0.5 ) | 0 ) << 2;
				out[ 0 ] = lut[ k ];
				out[ 1 ] = lut[ k + 1 ];
				out[ 2 ] = lut[ k + 2 ];
				out[ 3 ] = lut[ k + 3 ];
				return out;

		}

	}

	class BevyCanvas2D {

		constructor( canvas ) {

			this.canvas = canvas;
			this._stack = [];
			this._subpaths = [];
			this._current = null;
			this._resetState();

		}

		_resetState() {

			this.fillStyle = '#000000';
			this.strokeStyle = '#000000';
			this.lineWidth = 1;
			this.lineCap = 'butt';
			this.lineJoin = 'miter';
			this.miterLimit = 10;
			this.globalAlpha = 1;
			this.globalCompositeOperation = 'source-over';
			this.font = '10px sans-serif';
			this.textAlign = 'start';
			this.textBaseline = 'alphabetic';
			this._m = [ 1, 0, 0, 1, 0, 0 ];

		}

		save() {

			this._stack.push( {
				fillStyle: this.fillStyle,
				strokeStyle: this.strokeStyle,
				lineWidth: this.lineWidth,
				lineCap: this.lineCap,
				lineJoin: this.lineJoin,
				miterLimit: this.miterLimit,
				globalAlpha: this.globalAlpha,
				globalCompositeOperation: this.globalCompositeOperation,
				font: this.font,
				textAlign: this.textAlign,
				textBaseline: this.textBaseline,
				m: this._m.slice()
			} );

		}

		restore() {

			const state = this._stack.pop();
			if ( state === undefined ) return;

			this.fillStyle = state.fillStyle;
			this.strokeStyle = state.strokeStyle;
			this.lineWidth = state.lineWidth;
			this.lineCap = state.lineCap;
			this.lineJoin = state.lineJoin;
			this.miterLimit = state.miterLimit;
			this.globalAlpha = state.globalAlpha;
			this.globalCompositeOperation = state.globalCompositeOperation;
			this.font = state.font;
			this.textAlign = state.textAlign;
			this.textBaseline = state.textBaseline;
			this._m = state.m;

		}

		getTransform() {

			const [ a, b, c, d, e, f ] = this._m;
			return { a, b, c, d, e, f };

		}

		setTransform( a, b, c, d, e, f ) {

			if ( typeof a === 'object' && a !== null ) {

				this._m = [ a.a ?? 1, a.b ?? 0, a.c ?? 0, a.d ?? 1, a.e ?? 0, a.f ?? 0 ];

			} else {

				this._m = [ a, b, c, d, e, f ];

			}

		}

		resetTransform() {

			this._m = [ 1, 0, 0, 1, 0, 0 ];

		}

		transform( a, b, c, d, e, f ) {

			const [ ma, mb, mc, md, me, mf ] = this._m;
			this._m = [
				ma * a + mc * b,
				mb * a + md * b,
				ma * c + mc * d,
				mb * c + md * d,
				ma * e + mc * f + me,
				mb * e + md * f + mf
			];

		}

		translate( x, y ) {

			this.transform( 1, 0, 0, 1, x, y );

		}

		scale( sx, sy ) {

			this.transform( sx, 0, 0, sy, 0, 0 );

		}

		rotate( angle ) {

			const cos = Math.cos( angle );
			const sin = Math.sin( angle );
			this.transform( cos, sin, - sin, cos, 0, 0 );

		}

		createLinearGradient( x0, y0, x1, y1 ) {

			return new CanvasGradient( 'linear', [ x0, y0, x1, y1 ] );

		}

		createRadialGradient( x0, y0, r0, x1, y1, r1 ) {

			return new CanvasGradient( 'radial', [ x0, y0, r0, x1, y1, r1 ] );

		}

		createImageData( width, height ) {

			if ( typeof width === 'object' && width !== null ) {

				height = width.height;
				width = width.width;

			}

			width = Math.max( 1, Math.trunc( width ) );
			height = Math.max( 1, Math.trunc( height ) );

			return { width, height, data: new Uint8ClampedArray( width * height * 4 ) };

		}

		getImageData( sx, sy, sw, sh ) {

			const cw = this.canvas.width;
			const ch = this.canvas.height;
			const pixels = this.canvas._ensurePixels();
			sx = Math.trunc( sx );
			sy = Math.trunc( sy );
			sw = Math.max( 1, Math.trunc( sw ) );
			sh = Math.max( 1, Math.trunc( sh ) );
			const data = new Uint8ClampedArray( sw * sh * 4 );

			for ( let y = 0; y < sh; y ++ ) {

				const srcY = sy + y;
				if ( srcY < 0 || srcY >= ch ) continue;

				for ( let x = 0; x < sw; x ++ ) {

					const srcX = sx + x;
					if ( srcX < 0 || srcX >= cw ) continue;
					const src = ( srcY * cw + srcX ) * 4;
					const dst = ( y * sw + x ) * 4;
					data[ dst ] = pixels[ src ];
					data[ dst + 1 ] = pixels[ src + 1 ];
					data[ dst + 2 ] = pixels[ src + 2 ];
					data[ dst + 3 ] = pixels[ src + 3 ];

				}

			}

			return { width: sw, height: sh, data };

		}

		putImageData( imageData, dx, dy ) {

			const cw = this.canvas.width;
			const ch = this.canvas.height;
			const pixels = this.canvas._ensurePixels();
			dx = Math.trunc( dx );
			dy = Math.trunc( dy );
			const sw = imageData.width;
			const sh = imageData.height;
			const srcData = imageData.data;

			for ( let y = 0; y < sh; y ++ ) {

				const dstY = dy + y;
				if ( dstY < 0 || dstY >= ch ) continue;

				for ( let x = 0; x < sw; x ++ ) {

					const dstX = dx + x;
					if ( dstX < 0 || dstX >= cw ) continue;
					const src = ( y * sw + x ) * 4;
					const dst = ( dstY * cw + dstX ) * 4;
					pixels[ dst ] = srcData[ src ];
					pixels[ dst + 1 ] = srcData[ src + 1 ];
					pixels[ dst + 2 ] = srcData[ src + 2 ];
					pixels[ dst + 3 ] = srcData[ src + 3 ];

				}

			}

			this.canvas._canvasVersion ++;

		}

		drawImage( image, ...args ) {

				image?._ensurePixels?.();
			if ( ! image || ! ( image._pixels instanceof Uint8ClampedArray ) ) return;

				const iw = image.naturalWidth || image.width;
				const ih = image.naturalHeight || image.height;
			if ( iw <= 0 || ih <= 0 ) return;

			let sx = 0, sy = 0, sw = iw, sh = ih;
				let dx = 0, dy = 0, dw = image.width || iw, dh = image.height || ih;

			if ( args.length === 2 ) {

				[ dx, dy ] = args;

			} else if ( args.length === 4 ) {

				[ dx, dy, dw, dh ] = args;

			} else if ( args.length >= 8 ) {

				[ sx, sy, sw, sh, dx, dy, dw, dh ] = args;

			}

			if ( dw === 0 || dh === 0 || sw === 0 || sh === 0 ) return;

			const cw = this.canvas.width;
			const ch = this.canvas.height;
			const pixels = this.canvas._ensurePixels();
			const srcPixels = image._pixels;
			const alpha = Math.max( 0, Math.min( 1, this.globalAlpha ) );

				if (
					isIdentity( this._m ) && alpha >= 1 &&
					sw === dw && sh === dh && sw > 0 && sh > 0 &&
					Number.isInteger( sx ) && Number.isInteger( sy ) &&
					Number.isInteger( sw ) && Number.isInteger( sh ) &&
					Number.isInteger( dx ) && Number.isInteger( dy )
				) {

					const clipLeft = Math.max( 0, - dx, - sx );
					const clipTop = Math.max( 0, - dy, - sy );
					const copyW = Math.min( sw, cw - dx, iw - sx ) - clipLeft;
					const copyH = Math.min( sh, ch - dy, ih - sy ) - clipTop;

					if ( copyW > 0 && copyH > 0 ) {

						const srcX0 = sx + clipLeft;
						const srcY0 = sy + clipTop;
						const dstX0 = dx + clipLeft;
						const dstY0 = dy + clipTop;

						if ( image._opaque === true ) {

							const rowBytes = copyW * 4;
							for ( let row = 0; row < copyH; row ++ ) {

								const srcOff = ( ( srcY0 + row ) * iw + srcX0 ) * 4;
								const dstOff = ( ( dstY0 + row ) * cw + dstX0 ) * 4;
								pixels.set( srcPixels.subarray( srcOff, srcOff + rowBytes ), dstOff );

							}

						} else {

							for ( let row = 0; row < copyH; row ++ ) {

								let si = ( ( srcY0 + row ) * iw + srcX0 ) * 4;
								let di = ( ( dstY0 + row ) * cw + dstX0 ) * 4;
								const end = si + copyW * 4;

								while ( si < end ) {

									const a = srcPixels[ si + 3 ];
									if ( a === 255 ) {

										pixels[ di ] = srcPixels[ si ];
										pixels[ di + 1 ] = srcPixels[ si + 1 ];
										pixels[ di + 2 ] = srcPixels[ si + 2 ];
										pixels[ di + 3 ] = 255;

									} else if ( a > 0 ) {

										blendPixel( pixels, di, srcPixels[ si ], srcPixels[ si + 1 ], srcPixels[ si + 2 ], a );

									}

									si += 4;
									di += 4;

								}

							}

						}

					}

					this.canvas._canvasVersion ++;
					return;

				}

			const inv = invertAffine( this._m );
			if ( inv === null ) return;

			const corners = [
				this._pt( dx, dy ),
				this._pt( dx + dw, dy ),
				this._pt( dx + dw, dy + dh ),
				this._pt( dx, dy + dh )
			];
			const x0 = Math.max( 0, Math.floor( Math.min( corners[ 0 ][ 0 ], corners[ 1 ][ 0 ], corners[ 2 ][ 0 ], corners[ 3 ][ 0 ] ) ) );
			const y0 = Math.max( 0, Math.floor( Math.min( corners[ 0 ][ 1 ], corners[ 1 ][ 1 ], corners[ 2 ][ 1 ], corners[ 3 ][ 1 ] ) ) );
			const x1 = Math.min( cw - 1, Math.ceil( Math.max( corners[ 0 ][ 0 ], corners[ 1 ][ 0 ], corners[ 2 ][ 0 ], corners[ 3 ][ 0 ] ) ) );
			const y1 = Math.min( ch - 1, Math.ceil( Math.max( corners[ 0 ][ 1 ], corners[ 1 ][ 1 ], corners[ 2 ][ 1 ], corners[ 3 ][ 1 ] ) ) );

			for ( let py = y0; py <= y1; py ++ ) {

				for ( let px = x0; px <= x1; px ++ ) {

					const lx = inv[ 0 ] * ( px + 0.5 ) + inv[ 2 ] * ( py + 0.5 ) + inv[ 4 ];
					const ly = inv[ 1 ] * ( px + 0.5 ) + inv[ 3 ] * ( py + 0.5 ) + inv[ 5 ];
					const u = ( lx - dx ) / dw;
					const v = ( ly - dy ) / dh;
					if ( u < 0 || u >= 1 || v < 0 || v >= 1 ) continue;

					const ix = Math.min( iw - 1, Math.max( 0, Math.floor( sx + u * sw ) ) );
					const iy = Math.min( ih - 1, Math.max( 0, Math.floor( sy + v * sh ) ) );
					const si = ( iy * iw + ix ) * 4;
					blendPixel( pixels, ( py * cw + px ) * 4, srcPixels[ si ], srcPixels[ si + 1 ], srcPixels[ si + 2 ], srcPixels[ si + 3 ] * alpha );

				}

			}

			this.canvas._canvasVersion ++;

		}

		clearRect( x, y, w, h ) {

			const cw = this.canvas.width;
			const ch = this.canvas.height;
			const pixels = this.canvas._ensurePixels();

			if ( isIdentity( this._m ) ) {

				const x0 = Math.max( 0, Math.floor( Math.min( x, x + w ) ) );
				const y0 = Math.max( 0, Math.floor( Math.min( y, y + h ) ) );
				const x1 = Math.min( cw, Math.ceil( Math.max( x, x + w ) ) );
				const y1 = Math.min( ch, Math.ceil( Math.max( y, y + h ) ) );

				for ( let py = y0; py < y1; py ++ ) {

					pixels.fill( 0, ( py * cw + x0 ) * 4, ( py * cw + x1 ) * 4 );

				}

			} else {

				const quad = [
					this._pt( x, y ),
					this._pt( x + w, y ),
					this._pt( x + w, y + h ),
					this._pt( x, y + h )
				];
				this._rasterPolygon( [ quad ], null, true );

			}

			this.canvas._canvasVersion ++;

		}

		fillRect( x, y, w, h ) {

			if ( w === 0 || h === 0 ) return;

				if ( isIdentity( this._m ) ) {

				const cw = this.canvas.width;
				const ch = this.canvas.height;
				const pixels = this.canvas._ensurePixels();
				const x0 = Math.max( 0, Math.floor( Math.min( x, x + w ) ) );
				const y0 = Math.max( 0, Math.floor( Math.min( y, y + h ) ) );
				const x1 = Math.min( cw, Math.ceil( Math.max( x, x + w ) ) );
				const y1 = Math.min( ch, Math.ceil( Math.max( y, y + h ) ) );
					if ( x0 >= x1 || y0 >= y1 ) return;

					const alpha = Math.max( 0, Math.min( 1, this.globalAlpha ) );
					if ( alpha <= 0 ) return;

					if ( typeof this.fillStyle === 'string' ) {

						const [ r, g, b, a ] = parseCssColor( this.fillStyle );
						const sa = a * alpha;
						if ( sa <= 0 ) return;

						if ( sa >= 254.5 ) {

							const pixels32 = new Uint32Array( pixels.buffer, pixels.byteOffset, pixels.byteLength >> 2 );
							const packed = packRgba32( r, g, b, 255 );

							if ( x0 === 0 && x1 === cw ) {

								pixels32.fill( packed, y0 * cw, y1 * cw );

							} else {

								for ( let py = y0; py < y1; py ++ ) pixels32.fill( packed, py * cw + x0, py * cw + x1 );

							}

						} else {

							const srcA = sa / 255;
							const invA = 1 - srcA;
							const rA = r * srcA;
							const gA = g * srcA;
							const bA = b * srcA;

							for ( let py = y0; py < y1; py ++ ) {

								let idx = ( py * cw + x0 ) * 4;
								const end = ( py * cw + x1 ) * 4;

								for ( ; idx < end; idx += 4 ) {

									const da = pixels[ idx + 3 ];

									if ( da === 255 ) {

										pixels[ idx ] = rA + pixels[ idx ] * invA;
										pixels[ idx + 1 ] = gA + pixels[ idx + 1 ] * invA;
										pixels[ idx + 2 ] = bA + pixels[ idx + 2 ] * invA;

									} else if ( da === 0 ) {

										pixels[ idx ] = r;
										pixels[ idx + 1 ] = g;
										pixels[ idx + 2 ] = b;
										pixels[ idx + 3 ] = sa;

									} else {

										const k = ( da / 255 ) * invA;
										const outA = srcA + k;
										const invOut = 1 / outA;
										pixels[ idx ] = ( rA + pixels[ idx ] * k ) * invOut;
										pixels[ idx + 1 ] = ( gA + pixels[ idx + 1 ] * k ) * invOut;
										pixels[ idx + 2 ] = ( bA + pixels[ idx + 2 ] * k ) * invOut;
										pixels[ idx + 3 ] = outA * 255;

									}

								}

							}

						}

						this.canvas._canvasVersion ++;
						return;

					}

					if ( this.fillStyle instanceof CanvasGradient ) {

						const grad = this.fillStyle;
						const lut = grad._ensureLut();
						const opaque = grad._opaque && alpha >= 0.998;
						const pixels32 = opaque ? new Uint32Array( pixels.buffer, pixels.byteOffset, pixels.byteLength >> 2 ) : null;
						const lut32 = grad._lut32;

						if ( grad._kind === 'linear' ) {

							const p = grad._params;
							const dx = p[ 2 ] - p[ 0 ];
							const dy = p[ 3 ] - p[ 1 ];
							const lenSq = dx * dx + dy * dy;
							const invLenSq = lenSq > 1e-8 ? 1 / lenSq : 0;
							const dtDx = dx * invLenSq;
							const dtDy = dy * invLenSq;
							let tRow = ( ( x0 + 0.5 - p[ 0 ] ) * dx + ( y0 + 0.5 - p[ 1 ] ) * dy ) * invLenSq;

							for ( let py = y0; py < y1; py ++, tRow += dtDy ) {

								let t = tRow;
								const row = py * cw;

								if ( opaque ) {

									for ( let px = x0; px < x1; px ++, t += dtDx ) {

										const k = t <= 0 ? 0 : t >= 1 ? 255 : ( t * 255 + 0.5 ) | 0;
										pixels32[ row + px ] = lut32[ k ];

									}

								} else {

									for ( let px = x0; px < x1; px ++, t += dtDx ) {

										const o = ( t <= 0 ? 0 : t >= 1 ? 255 : ( t * 255 + 0.5 ) | 0 ) << 2;
										blendPixel( pixels, ( row + px ) * 4, lut[ o ], lut[ o + 1 ], lut[ o + 2 ], lut[ o + 3 ] * alpha );

									}

								}

							}

						} else {

							for ( let py = y0; py < y1; py ++ ) {

								const sy = py + 0.5;
								const row = py * cw;

								if ( opaque ) {

									for ( let px = x0; px < x1; px ++ ) {

										const t = grad._paramAt( px + 0.5, sy );
										const k = t <= 0 ? 0 : t >= 1 ? 255 : ( t * 255 + 0.5 ) | 0;
										pixels32[ row + px ] = lut32[ k ];

									}

								} else {

									for ( let px = x0; px < x1; px ++ ) {

										const t = grad._paramAt( px + 0.5, sy );
										const o = ( t <= 0 ? 0 : t >= 1 ? 255 : ( t * 255 + 0.5 ) | 0 ) << 2;
										blendPixel( pixels, ( row + px ) * 4, lut[ o ], lut[ o + 1 ], lut[ o + 2 ], lut[ o + 3 ] * alpha );

									}

								}

							}

						}

						this.canvas._canvasVersion ++;
						return;

				}

			}

			const quad = [
				this._pt( x, y ),
				this._pt( x + w, y ),
				this._pt( x + w, y + h ),
				this._pt( x, y + h )
			];
			this._rasterPolygon( [ quad ], this.fillStyle, false );
			this.canvas._canvasVersion ++;

		}

		strokeRect( x, y, w, h ) {

			const pts = [
				this._pt( x, y ),
				this._pt( x + w, y ),
				this._pt( x + w, y + h ),
				this._pt( x, y + h )
			];
			this._strokePolyline( pts, true );
			this.canvas._canvasVersion ++;

		}

		beginPath() {

			this._subpaths = [];
			this._current = null;

		}

		closePath() {

			if ( this._current !== null && this._current.points.length > 0 ) {

				this._current.closed = true;

			}

		}

		moveTo( x, y ) {

			this._current = { points: [ this._pt( x, y ) ], closed: false };
			this._subpaths.push( this._current );

		}

		lineTo( x, y ) {

			if ( this._current === null ) this.moveTo( x, y );
			else this._current.points.push( this._pt( x, y ) );

		}

		rect( x, y, w, h ) {

			this.moveTo( x, y );
			this.lineTo( x + w, y );
			this.lineTo( x + w, y + h );
			this.lineTo( x, y + h );
			this.closePath();

		}

		roundRect( x, y, w, h, radii = 0 ) {

			const r = Math.min( Math.abs( w ) / 2, Math.abs( h ) / 2, Math.max( 0, Array.isArray( radii ) ? radii[ 0 ] : radii ) );
			this.moveTo( x + r, y );
			this.lineTo( x + w - r, y );
			this.quadraticCurveTo( x + w, y, x + w, y + r );
			this.lineTo( x + w, y + h - r );
			this.quadraticCurveTo( x + w, y + h, x + w - r, y + h );
			this.lineTo( x + r, y + h );
			this.quadraticCurveTo( x, y + h, x, y + h - r );
			this.lineTo( x, y + r );
			this.quadraticCurveTo( x, y, x + r, y );
			this.closePath();

		}

		arc( x, y, radius, startAngle, endAngle, counterclockwise = false ) {

			this.ellipse( x, y, radius, radius, 0, startAngle, endAngle, counterclockwise );

		}

		ellipse( x, y, rx, ry, rotation, startAngle, endAngle, counterclockwise = false ) {

			let delta = endAngle - startAngle;
			if ( counterclockwise ) {

				if ( delta >= 0 ) delta = ( delta % ( Math.PI * 2 ) ) - Math.PI * 2;
				if ( delta === 0 && startAngle !== endAngle ) delta = - Math.PI * 2;

			} else {

				if ( delta <= 0 ) delta = ( delta % ( Math.PI * 2 ) ) + Math.PI * 2;
				if ( delta === 0 && startAngle !== endAngle ) delta = Math.PI * 2;

			}

			const steps = Math.max( 8, Math.ceil( Math.abs( delta ) * Math.max( rx, ry, 8 ) / 3 ) );
			const cosR = Math.cos( rotation );
			const sinR = Math.sin( rotation );

			for ( let i = 0; i <= steps; i ++ ) {

				const a = startAngle + ( delta * i ) / steps;
				const ex = rx * Math.cos( a );
				const ey = ry * Math.sin( a );
				const px = x + ex * cosR - ey * sinR;
				const py = y + ex * sinR + ey * cosR;
				if ( i === 0 && this._current === null ) this.moveTo( px, py );
				else this.lineTo( px, py );

			}

		}

		quadraticCurveTo( cpx, cpy, x, y ) {

			const p0 = this._lastLocal() ?? [ cpx, cpy ];
			const steps = 16;

			for ( let i = 1; i <= steps; i ++ ) {

				const t = i / steps;
				const u = 1 - t;
				this.lineTo(
					u * u * p0[ 0 ] + 2 * u * t * cpx + t * t * x,
					u * u * p0[ 1 ] + 2 * u * t * cpy + t * t * y
				);

			}

		}

		bezierCurveTo( cp1x, cp1y, cp2x, cp2y, x, y ) {

			const p0 = this._lastLocal() ?? [ cp1x, cp1y ];
			const steps = 20;

			for ( let i = 1; i <= steps; i ++ ) {

				const t = i / steps;
				const u = 1 - t;
				this.lineTo(
					u * u * u * p0[ 0 ] + 3 * u * u * t * cp1x + 3 * u * t * t * cp2x + t * t * t * x,
					u * u * u * p0[ 1 ] + 3 * u * u * t * cp1y + 3 * u * t * t * cp2y + t * t * t * y
				);

			}

		}

		fill() {

			const polys = this._subpaths.filter( ( sp ) => sp.points.length >= 3 ).map( ( sp ) => sp.points );
			if ( polys.length === 0 ) return;
			this._rasterPolygon( polys, this.fillStyle, false );
			this.canvas._canvasVersion ++;

		}

		stroke() {

			for ( const sp of this._subpaths ) {

				if ( sp.points.length >= 2 ) this._strokePolyline( sp.points, sp.closed );

			}

			this.canvas._canvasVersion ++;

		}

		measureText( text ) {

			const size = parseFontSize( this.font );
			const str = String( text );
			const measure = globalThis.__bevy?.measureText;
			if ( typeof measure === 'function' ) {

				const m = measure( str, size );
				return {
					width: m[ 0 ],
					actualBoundingBoxAscent: m[ 1 ],
					actualBoundingBoxDescent: m[ 2 ]
				};

			}

			const advance = size * 0.65;
			return { width: str.length * advance };

		}

		fillText( text, x, y ) {

			this._drawText( String( text ), x, y, this.fillStyle, false );

		}

		strokeText( text, x, y ) {

			this._drawText( String( text ), x, y, this.strokeStyle, true );

		}

		_drawText( text, x, y, style, stroke = false ) {

			const size = parseFontSize( this.font );
			const raster = globalThis.__bevy?.rasterText;
			if ( typeof raster === 'function' ) {

				const bold = /\b(?:bold|bolder|[6-9]00)\b/i.test( String( this.font ) );
				const strokeWidth = stroke ? Math.max( 1, this.lineWidth ) : 0;
				const mask = raster( text, size, bold, strokeWidth );
				if ( mask.width > 0 && mask.height > 0 ) {

					let startX = x;
					if ( this.textAlign === 'center' ) startX -= mask.advance * 0.5;
					else if ( this.textAlign === 'right' || this.textAlign === 'end' ) startX -= mask.advance;

					let baselineY = y;
					if ( this.textBaseline === 'top' || this.textBaseline === 'hanging' ) baselineY += mask.ascent;
					else if ( this.textBaseline === 'middle' ) baselineY += ( mask.ascent - mask.descent ) * 0.5;
					else if ( this.textBaseline === 'bottom' || this.textBaseline === 'ideographic' ) baselineY -= mask.descent;

					this._blitAlphaMask( mask, startX + mask.offsetX, baselineY + mask.offsetY, style );
					this.canvas._canvasVersion ++;

				}

				return;

			}

			const cellW = size / 7;
			const cellH = size / 7;
			const advance = cellW * 6;
			const totalW = text.length * advance;
			let startX = x;

			if ( this.textAlign === 'center' ) startX -= totalW / 2;
			else if ( this.textAlign === 'right' || this.textAlign === 'end' ) startX -= totalW;

			let startY = y;
			if ( this.textBaseline === 'middle' ) startY -= size * 0.5;
			else if ( this.textBaseline === 'bottom' || this.textBaseline === 'ideographic' ) startY -= size;
			else if ( this.textBaseline === 'alphabetic' ) startY -= size * 0.8;

			const prevFill = this.fillStyle;
			this.fillStyle = style;

			for ( let i = 0; i < text.length; i ++ ) {

				const glyph = FONT_5X7[ text[ i ] ] ?? FONT_5X7[ text[ i ].toUpperCase() ] ?? FONT_5X7[ ' ' ];
				const gx = startX + i * advance;

				for ( let row = 0; row < 7; row ++ ) {

					const bits = glyph[ row ];
					if ( bits === 0 ) continue;

					for ( let col = 0; col < 5; col ++ ) {

						if ( ( bits & ( 16 >> col ) ) !== 0 ) {

							this.fillRect( gx + col * cellW, startY + row * cellH, Math.max( 1, cellW ), Math.max( 1, cellH ) );

						}

					}

				}

			}

			this.fillStyle = prevFill;

		}

		_blitAlphaMask( mask, localX, localY, style ) {

			const cw = this.canvas.width;
			const ch = this.canvas.height;
			const pixels = this.canvas._ensurePixels();
			const alpha = Math.max( 0, Math.min( 1, this.globalAlpha ) );
			if ( alpha <= 0 ) return;

			const mw = mask.width;
			const mh = mask.height;
			const data = mask.data;
			const isGrad = style instanceof CanvasGradient;
			const solid = isGrad ? null : parseCssColor( style );
			const m = this._m;
			const rgba = [ 0, 0, 0, 255 ];

			if ( m[ 0 ] === 1 && m[ 1 ] === 0 && m[ 2 ] === 0 && m[ 3 ] === 1 ) {

				const ox = Math.round( localX + m[ 4 ] );
				const oy = Math.round( localY + m[ 5 ] );
				const rxStart = Math.max( 0, - ox );
				const ryStart = Math.max( 0, - oy );
				const rxEnd = Math.min( mw, cw - ox );
				const ryEnd = Math.min( mh, ch - oy );
				const inv = isGrad ? invertAffine( m ) : null;

				for ( let ry = ryStart; ry < ryEnd; ry ++ ) {

					const py = oy + ry;
					const mRow = ry * mw;
					const pRow = py * cw;

					for ( let rx = rxStart; rx < rxEnd; rx ++ ) {

						const cov = data[ mRow + rx ];
						if ( cov === 0 ) continue;
						const px = ox + rx;
						const c = solid ?? this._sampleStyle( style, px + 0.5, py + 0.5, inv, rgba );
						blendPixel( pixels, ( pRow + px ) * 4, c[ 0 ], c[ 1 ], c[ 2 ], c[ 3 ] * alpha * ( cov / 255 ) );

					}

				}

				return;

			}

			const inv = invertAffine( m );
			if ( inv === null ) return;

			const c0 = this._pt( localX, localY );
			const c1 = this._pt( localX + mw, localY );
			const c2 = this._pt( localX + mw, localY + mh );
			const c3 = this._pt( localX, localY + mh );
			const xStart = Math.max( 0, Math.floor( Math.min( c0[ 0 ], c1[ 0 ], c2[ 0 ], c3[ 0 ] ) ) );
			const xEnd = Math.min( cw - 1, Math.ceil( Math.max( c0[ 0 ], c1[ 0 ], c2[ 0 ], c3[ 0 ] ) ) );
			const yStart = Math.max( 0, Math.floor( Math.min( c0[ 1 ], c1[ 1 ], c2[ 1 ], c3[ 1 ] ) ) );
			const yEnd = Math.min( ch - 1, Math.ceil( Math.max( c0[ 1 ], c1[ 1 ], c2[ 1 ], c3[ 1 ] ) ) );

			for ( let py = yStart; py <= yEnd; py ++ ) {

				const pRow = py * cw;

				for ( let px = xStart; px <= xEnd; px ++ ) {

					const sx = px + 0.5;
					const sy = py + 0.5;
					const lx = inv[ 0 ] * sx + inv[ 2 ] * sy + inv[ 4 ];
					const ly = inv[ 1 ] * sx + inv[ 3 ] * sy + inv[ 5 ];
					const mx = Math.floor( lx - localX );
					const my = Math.floor( ly - localY );
					if ( mx < 0 || my < 0 || mx >= mw || my >= mh ) continue;
					const cov = data[ my * mw + mx ];
					if ( cov === 0 ) continue;
					const c = solid ?? this._sampleStyle( style, sx, sy, inv, rgba );
					blendPixel( pixels, ( pRow + px ) * 4, c[ 0 ], c[ 1 ], c[ 2 ], c[ 3 ] * alpha * ( cov / 255 ) );

				}

			}

		}

		_pt( x, y ) {

			const [ a, b, c, d, e, f ] = this._m;
			return [ a * x + c * y + e, b * x + d * y + f ];

		}

		_lastLocal() {

			if ( this._current === null || this._current.points.length === 0 ) return null;
			const pt = this._current.points[ this._current.points.length - 1 ];
			const inv = invertAffine( this._m );
			if ( inv === null ) return pt;
			return [ inv[ 0 ] * pt[ 0 ] + inv[ 2 ] * pt[ 1 ] + inv[ 4 ], inv[ 1 ] * pt[ 0 ] + inv[ 3 ] * pt[ 1 ] + inv[ 5 ] ];

		}

			_sampleStyle( style, px, py, inv, out ) {

			if ( style instanceof CanvasGradient ) {

				const lx = inv !== null ? inv[ 0 ] * px + inv[ 2 ] * py + inv[ 4 ] : px;
				const ly = inv !== null ? inv[ 1 ] * px + inv[ 3 ] * py + inv[ 5 ] : py;
					return style.sampleInto( lx, ly, out );

			}

			return parseCssColor( style );

		}

		_rasterPolygon( polygons, style, clear ) {

			const cw = this.canvas.width;
			const ch = this.canvas.height;
			const pixels = this.canvas._ensurePixels();
			const alpha = Math.max( 0, Math.min( 1, this.globalAlpha ) );
			if ( ! clear && alpha <= 0 ) return;

			let minY = ch, maxY = - 1;
			const edges = [];

			for ( const poly of polygons ) {

				for ( let i = 0; i < poly.length; i ++ ) {

					const p0 = poly[ i ];
					const p1 = poly[ ( i + 1 ) % poly.length ];
					if ( p0[ 1 ] === p1[ 1 ] ) continue;
					const y0 = Math.min( p0[ 1 ], p1[ 1 ] );
					const y1 = Math.max( p0[ 1 ], p1[ 1 ] );
					if ( y0 < minY ) minY = y0;
					if ( y1 > maxY ) maxY = y1;
					edges.push( [ p0[ 0 ], p0[ 1 ], p1[ 0 ], p1[ 1 ] ] );

				}

			}

			if ( edges.length === 0 ) return;

			const yStart = Math.max( 0, Math.floor( minY ) );
			const yEnd = Math.min( ch - 1, Math.ceil( maxY ) );
			const isGrad = style instanceof CanvasGradient;
			const solid = clear || isGrad ? null : parseCssColor( style );
			const inv = isGrad ? invertAffine( this._m ) : null;
			const xs = [];
				const rgba = [ 0, 0, 0, 255 ];

			for ( let py = yStart; py <= yEnd; py ++ ) {

				const scanY = py + 0.5;
				xs.length = 0;

				for ( let i = 0; i < edges.length; i ++ ) {

					const [ x0, y0, x1, y1 ] = edges[ i ];
					if ( ( y0 <= scanY && y1 > scanY ) || ( y1 <= scanY && y0 > scanY ) ) {

						xs.push( x0 + ( ( scanY - y0 ) * ( x1 - x0 ) ) / ( y1 - y0 ) );

					}

				}

				if ( xs.length < 2 ) continue;
				xs.sort( ( a, b ) => a - b );

				for ( let i = 0; i + 1 < xs.length; i += 2 ) {

					const xStart = Math.max( 0, Math.ceil( xs[ i ] - 0.5 ) );
					const xEnd = Math.min( cw - 1, Math.floor( xs[ i + 1 ] - 0.5 ) );

					for ( let px = xStart; px <= xEnd; px ++ ) {

						const idx = ( py * cw + px ) * 4;

						if ( clear ) {

							pixels[ idx ] = 0; pixels[ idx + 1 ] = 0; pixels[ idx + 2 ] = 0; pixels[ idx + 3 ] = 0;

						} else {

								const c = solid ?? this._sampleStyle( style, px + 0.5, scanY, inv, rgba );
								blendPixel( pixels, idx, c[ 0 ], c[ 1 ], c[ 2 ], c[ 3 ] * alpha );

						}

					}

				}

			}

		}

		_strokePolyline( points, closed ) {

			const cw = this.canvas.width;
			const ch = this.canvas.height;
			const pixels = this.canvas._ensurePixels();
			const alpha = Math.max( 0, Math.min( 1, this.globalAlpha ) );
			if ( alpha <= 0 ) return;

			const scale = Math.hypot( this._m[ 0 ], this._m[ 1 ] );
			const radius = Math.max( 0.5, ( this.lineWidth * ( scale > 0 ? scale : 1 ) ) * 0.5 );
			const rSq = radius * radius;
			const isGrad = this.strokeStyle instanceof CanvasGradient;
			const solid = isGrad ? null : parseCssColor( this.strokeStyle );
			const inv = isGrad ? invertAffine( this._m ) : null;
			const count = closed ? points.length : points.length - 1;
				const rgba = [ 0, 0, 0, 255 ];

			for ( let i = 0; i < count; i ++ ) {

				const p0 = points[ i ];
				const p1 = points[ ( i + 1 ) % points.length ];
				const dx = p1[ 0 ] - p0[ 0 ];
				const dy = p1[ 1 ] - p0[ 1 ];
				const lenSq = dx * dx + dy * dy;

				const x0 = Math.max( 0, Math.floor( Math.min( p0[ 0 ], p1[ 0 ] ) - radius - 1 ) );
				const y0 = Math.max( 0, Math.floor( Math.min( p0[ 1 ], p1[ 1 ] ) - radius - 1 ) );
				const x1 = Math.min( cw - 1, Math.ceil( Math.max( p0[ 0 ], p1[ 0 ] ) + radius + 1 ) );
				const y1 = Math.min( ch - 1, Math.ceil( Math.max( p0[ 1 ], p1[ 1 ] ) + radius + 1 ) );

				for ( let py = y0; py <= y1; py ++ ) {

					const sy = py + 0.5;

					for ( let px = x0; px <= x1; px ++ ) {

						const sx = px + 0.5;
						const t = lenSq > 1e-8 ? Math.max( 0, Math.min( 1, ( ( sx - p0[ 0 ] ) * dx + ( sy - p0[ 1 ] ) * dy ) / lenSq ) ) : 0;
						const cx = p0[ 0 ] + t * dx - sx;
						const cy = p0[ 1 ] + t * dy - sy;
						if ( cx * cx + cy * cy > rSq ) continue;

							const c = solid ?? this._sampleStyle( this.strokeStyle, sx, sy, inv, rgba );
							blendPixel( pixels, ( py * cw + px ) * 4, c[ 0 ], c[ 1 ], c[ 2 ], c[ 3 ] * alpha );

					}

				}

			}

		}

	}

	class BevyCanvas extends BevyElement {

		constructor( ownerDocument ) {

			super( 'canvas', ownerDocument );

			this._width = 300;
			this._height = 150;
			this._pixels = null;
			this._ctx2d = null;
			this._canvasVersion = 0;

		}

		get width() {

			return this._width;

		}

		set width( value ) {

			const w = Math.max( 0, Math.trunc( Number( value ) || 0 ) );
			if ( w !== this._width ) {

				this._width = w;
					markLayoutDirty( this.ownerDocument );
				if ( this._pixels !== null ) {

					this._pixels = new Uint8ClampedArray( this._width * this._height * 4 );
					this._canvasVersion ++;

				}

			}

		}

		get height() {

			return this._height;

		}

		set height( value ) {

			const h = Math.max( 0, Math.trunc( Number( value ) || 0 ) );
			if ( h !== this._height ) {

				this._height = h;
					markLayoutDirty( this.ownerDocument );
				if ( this._pixels !== null ) {

					this._pixels = new Uint8ClampedArray( this._width * this._height * 4 );
					this._canvasVersion ++;

				}

			}

		}

		_ensurePixels() {

			const needed = this._width * this._height * 4;
			if ( this._pixels === null || this._pixels.length !== needed ) {

				this._pixels = new Uint8ClampedArray( needed );

			}

			return this._pixels;

		}

		getContext( type ) {

			if ( type === '2d' ) {

				this._ensurePixels();
				return this._ctx2d ??= new BevyCanvas2D( this );

			}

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
			this._encodedBytes = null;
			this._mimeType = null;
				this._pixels = null;
				this._opaque = false;
			this._loadPromise = null;
			this._loadSeq = 0;

		}

		get src() {

			return this._src;

		}

		set src( value ) {

			const url = String( value ?? '' );
			this._src = url;
			this.complete = false;
			this._encodedBytes = null;
			this._mimeType = null;
				this._pixels = null;
				this._opaque = false;
			this.width = 0;
			this.height = 0;
			this.naturalWidth = 0;
			this.naturalHeight = 0;

			const seq = ++ this._loadSeq;

			const finish = ( bytes, mimeHint ) => {

				if ( seq !== this._loadSeq ) return;

				const info = sniffImage( bytes, mimeHint );
				this._encodedBytes = bytes;
				this._mimeType = info.mime;
				this.naturalWidth = info.width;
				this.naturalHeight = info.height;
				this.width = info.width;
				this.height = info.height;
				this.complete = true;
				this.dispatchEvent( new BevyEvent( 'load' ) );

			};

			const fail = ( message ) => {

				if ( seq !== this._loadSeq ) return;
				this.complete = true;
				this.dispatchEvent( new BevyEvent( 'error', { message } ) );

			};

			this._loadPromise = new Promise( ( resolve, reject ) => {

				if ( url.startsWith( 'data:' ) ) {

					queueMicrotask( () => {

						const decoded = decodeDataUrl( url );
						if ( decoded === null ) {

							fail( 'invalid data URL' );
							reject( new Error( 'invalid data URL' ) );

						} else {

							finish( decoded.bytes, decoded.mime );
							resolve();

						}

					} );

				} else if ( url.startsWith( 'blob:' ) ) {

					const entry = _blobUrls.get( url );
					queueMicrotask( () => {

						if ( entry === undefined ) {

							fail( 'unknown blob URL' );
							reject( new Error( 'unknown blob URL' ) );

						} else if ( entry.bytes !== null ) {

							finish( entry.bytes, entry.type || null );
							resolve();

						} else {

							entry.blob.arrayBuffer().then( ( buf ) => {

								finish( new Uint8Array( buf ), entry.type || null );
								resolve();

							} ).catch( ( err ) => {

								fail( String( err ) );
								reject( err );

							} );

						}

					} );

				} else {

					let resolved = url;
					if ( ! resolved.startsWith( 'http://' ) && ! resolved.startsWith( 'https://' ) ) {

						const base = globalThis.location?.href;
						if ( typeof base === 'string' && ( base.startsWith( 'http://' ) || base.startsWith( 'https://' ) ) && typeof globalThis.URL === 'function' ) {

							try {

								resolved = new globalThis.URL( resolved, base ).href;

							} catch {}

						}

					}

					if ( ( resolved.startsWith( 'http://' ) || resolved.startsWith( 'https://' ) ) && typeof globalThis.fetch === 'function' ) {

						globalThis.fetch( resolved ).then( async ( response ) => {

							if ( ! response.ok ) throw new Error( 'HTTP ' + response.status );
							const buf = await response.arrayBuffer();
							const mime = response.headers?.get( 'content-type' )?.split( ';' )[ 0 ]?.trim() || null;
							finish( new Uint8Array( buf ), mime );
							resolve();

						} ).catch( ( err ) => {

							fail( String( err ) );
							reject( err );

						} );

					} else {

						queueMicrotask( () => {

							fail( 'unsupported image URL' );
							reject( new Error( 'unsupported image URL' ) );

						} );

					}

				}

			} );

			// Avoid unhandled rejections when callers use onload/onerror instead of decode().
			this._loadPromise.catch( () => {} );

		}

		decode() {

			if ( this._loadPromise !== null ) return this._loadPromise;
			if ( this.complete && this._encodedBytes !== null ) return Promise.resolve();
			return Promise.reject( new Error( 'image has no source' ) );

		}

			_ensurePixels() {

				if ( this._pixels !== null ) return this._pixels;
				if ( ! ( this._encodedBytes instanceof Uint8Array ) || this._encodedBytes.length === 0 ) return null;

				const decoded = globalThis.__bevy?.decodeImage?.( this._encodedBytes );
				if ( ! decoded || ! ( decoded.data instanceof Uint8Array ) ) return null;

				this._pixels = new Uint8ClampedArray( decoded.data.buffer, decoded.data.byteOffset, decoded.data.byteLength );
				this._opaque = decoded.opaque === true;

				if ( decoded.width > 0 && decoded.height > 0 ) {

					if ( this.naturalWidth === 0 ) this.naturalWidth = decoded.width;
					if ( this.naturalHeight === 0 ) this.naturalHeight = decoded.height;
					if ( this.width === 0 ) this.width = decoded.width;
					if ( this.height === 0 ) this.height = decoded.height;

				}

				return this._pixels;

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
				this.scripts = [];
			this._cssRules = [];
				this._layoutDirty = true;
				this._layoutWidth = - 1;
				this._layoutHeight = - 1;
				this._rects = new WeakMap();

		}

		/**
		 * Adds the rules of `cssText`. `origin` is `ORIGIN_AUTHOR` for the page's
		 * own `<style>` elements, or `ORIGIN_USER_AGENT` for the host's defaults,
		 * which any author rule or inline style overrides.
		 */
		_addStyleSheet( cssText, origin = ORIGIN_AUTHOR ) {

			if ( typeof cssText !== 'string' ) return;
			const stripped = cssText.replace( /\/\*[\s\S]*?\*\//g, '' );
				const len = stripped.length;
				let i = 0;
				while ( i < len ) {

					while ( i < len && /\s/.test( stripped[ i ] ) ) i ++;
					if ( i >= len ) break;

					const start = i;
					while ( i < len && stripped[ i ] !== '{' && stripped[ i ] !== ';' ) i ++;
					if ( i >= len ) break;
					if ( stripped[ i ] === ';' ) {

						i ++;
						continue;

					}

					const prelude = stripped.slice( start, i ).trim();
					i ++; // skip '{'
					const bodyStart = i;
					let depth = 1;
					while ( i < len && depth > 0 ) {

						if ( stripped[ i ] === '{' ) depth ++;
						else if ( stripped[ i ] === '}' ) depth --;
						i ++;

					}

					const body = stripped.slice( bodyStart, Math.max( bodyStart, i - 1 ) );
					if ( ! prelude || prelude.startsWith( '@' ) ) continue;

					const decls = parseCssDeclarations( body );
					if ( Object.keys( decls ).length === 0 ) continue;

					for ( const rawSel of prelude.split( ',' ) ) {

						const selector = rawSel.trim();
						if ( ! selector ) continue;
						const parsed = parseSelector( selector );
						if ( parsed === null ) continue;
						this._cssRules.push( {
							selector,
							parsed,
							origin,
							specificity: parsed.specificity,
							order: this._cssRules.length,
							decls
						} );

					}

				}

				markLayoutDirty( this );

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

			constructor( names = [], ownerDocument = null ) {

			this._names = new Set( names );
				this._ownerDocument = ownerDocument;

		}

		get length() {

			return this._names.size;

		}

		add( ...names ) {

			for ( const name of names ) this._names.add( name );
				markLayoutDirty( this._ownerDocument );

		}

		remove( ...names ) {

			for ( const name of names ) this._names.delete( name );
				markLayoutDirty( this._ownerDocument );

		}

		toggle( name, force = ! this._names.has( name ) ) {

			if ( force ) this._names.add( name );
			else this._names.delete( name );
				markLayoutDirty( this._ownerDocument );

			return force;

		}

		contains( name ) {

			return this._names.has( name );

		}

		[ Symbol.iterator ]() {

			return this._names.values();

		}

	}

	function requestAnimationFrame( callback ) {

		_frameCallbacks.set( ++ _frameId, callback );

		return _frameId;

	}

	function cancelAnimationFrame( id ) {

		_frameCallbacks.delete( id );

	}

	function addAnimationLoop( callback ) {

		_animationLoops.add( callback );

	}

	function removeAnimationLoop( callback ) {

		_animationLoops.delete( callback );

	}

	function addFrameEndCallback( callback ) {

		_frameEndCallbacks.add( callback );

	}

	function removeFrameEndCallback( callback ) {

		_frameEndCallbacks.delete( callback );

	}

	function setPointerTarget( element ) {

		if ( _pointerTarget === null || _pointerTarget === element || ( element !== null && element.parentNode !== null && _pointerTarget.parentNode === null ) ) {

			_pointerTarget = element;

		}

	}

	function frame( json ) {

		const { width, height, scale, events } = JSON.parse( json );

		resize( width, height, scale );

			if ( ! _loaded ) {

				_loaded = true;
				dispatch( globalThis, new BevyEvent( 'load' ) );

			}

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
		window.screen.width = width;
		window.screen.height = height;
		window.screen.availWidth = width;
		window.screen.availHeight = height;
			markLayoutDirty( window.document );

		dispatch( window, new BevyEvent( 'resize' ) );

	}

	function input( type, details ) {

		const document = globalThis.document;
		const target = resolvePointerTarget( document );

		switch ( type ) {

			case 'pointermove':
				pointer( target, details, 'pointermove', 'mousemove' );
				break;

			case 'pointerdown':
				_pointer.buttons |= BUTTON_BITS[ details.button ] ?? 0;
				if ( details.button === 0 ) {

					_downPos.x = details.x;
					_downPos.y = details.y;
					_downPos.active = true;

				}

				pointer( target, details, 'pointerdown', 'mousedown' );
				if ( details.button === 2 ) pointer( target, details, 'contextmenu' );
				break;

			case 'pointerup':
				_pointer.buttons &= ~ ( BUTTON_BITS[ details.button ] ?? 0 );
				pointer( target, details, 'pointerup', 'mouseup' );
				if ( details.button === 0 ) {

					const dragged = Math.hypot( details.x - _downPos.x, details.y - _downPos.y ) > 5;
					const wasDown = _downPos.active;
					_downPos.active = false;
					if ( wasDown && ! dragged ) pointer( target, details, 'click' );

				}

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

		const handler = node[ 'on' + event.type ];

		if ( phase !== 'capture' && typeof handler === 'function' ) handler.call( node, event );

	}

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

	function matcher( selector ) {

			const parsedList = selector.split( ',' ).map( ( s ) => parseSelector( s.trim() ) ).filter( Boolean );
			if ( parsedList.length === 0 ) return () => false;
			return ( element ) => parsedList.some( ( p ) => matchesParsedSelector( element, p ) );

	}

	function toNode( node, document ) {

		return typeof node === 'string' ? document.createTextNode( node ) : node;

	}

		function camelCssProp( name ) {

			return String( name ).trim().toLowerCase().replace( /-([a-z])/g, ( _, ch ) => ch.toUpperCase() );

		}

		function kebabCssProp( name ) {

			return String( name ).replace( /[A-Z]/g, ( ch ) => '-' + ch.toLowerCase() );

		}

		function parseCssDeclarations( text ) {

			const decls = {};
			if ( typeof text !== 'string' ) return decls;
			for ( const part of text.split( ';' ) ) {

				const colon = part.indexOf( ':' );
				if ( colon === - 1 ) continue;
				const rawProp = part.slice( 0, colon ).trim().toLowerCase();
				const val = part.slice( colon + 1 ).replace( /!important/gi, '' ).trim();
				if ( ! rawProp || ! val ) continue;
				decls[ camelCssProp( rawProp ) ] = val;

			}

			return decls;

		}

		function markLayoutDirty( doc ) {

			if ( doc ) doc._layoutDirty = true;

		}

		function createStyle( ownerDocument = null ) {

			const target = {};

			Object.defineProperties( target, {
				setProperty: {
					value( name, value ) {

						target[ camelCssProp( name ) ] = String( value );
						markLayoutDirty( ownerDocument );

					}
				},
				getPropertyValue: {
					value( name ) {

						return target[ camelCssProp( name ) ] ?? '';

					}
				},
				removeProperty: {
					value( name ) {

						const prop = camelCssProp( name );
						const value = target[ prop ] ?? '';
						delete target[ prop ];
						markLayoutDirty( ownerDocument );
						return value;

					}
				},
				cssText: {
					get() {

						const parts = [];
						for ( const k of Object.keys( target ) ) {

							const v = target[ k ];
							if ( v !== undefined && v !== '' ) parts.push( kebabCssProp( k ) + ': ' + v );

						}

						return parts.join( '; ' );

					},
					set( value ) {

						for ( const k of Object.keys( target ) ) delete target[ k ];
						Object.assign( target, parseCssDeclarations( String( value ?? '' ) ) );
						markLayoutDirty( ownerDocument );

					}
				}
		} );

			return new Proxy( target, {
				set( obj, prop, value ) {

					if ( prop === 'cssText' ) {

						obj.cssText = value;
						return true;

					}

					if ( typeof prop === 'string' && prop.includes( '-' ) ) prop = camelCssProp( prop );
					obj[ prop ] = value;
					markLayoutDirty( ownerDocument );
					return true;

				},
				deleteProperty( obj, prop ) {

					const ok = delete obj[ prop ];
					markLayoutDirty( ownerDocument );
					return ok;

				}
			} );

	}

	function encodeUtf8( text ) {

		if ( typeof TextEncoder !== 'undefined' ) return new TextEncoder().encode( text );

		const out = new Uint8Array( text.length );
		for ( let i = 0; i < text.length; i ++ ) out[ i ] = text.charCodeAt( i ) & 0xff;
		return out;

	}

	function decodeBase64( input ) {

		const clean = input.replace( /\s+/g, '' );
		if ( typeof globalThis.atob === 'function' ) {

			const bin = globalThis.atob( clean );
			const out = new Uint8Array( bin.length );
			for ( let i = 0; i < bin.length; i ++ ) out[ i ] = bin.charCodeAt( i );
			return out;

		}

		const table = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
		const out = [];
		let acc = 0, bits = 0;

		for ( let i = 0; i < clean.length; i ++ ) {

			const ch = clean[ i ];
			if ( ch === '=' ) break;
			const val = table.indexOf( ch );
			if ( val === - 1 ) continue;
			acc = ( acc << 6 ) | val;
			bits += 6;
			if ( bits >= 8 ) {

				bits -= 8;
				out.push( ( acc >> bits ) & 0xff );

			}

		}

		return new Uint8Array( out );

	}

	function decodeDataUrl( url ) {

		const comma = url.indexOf( ',' );
		if ( comma === - 1 ) return null;

		const header = url.slice( 5, comma );
		const payload = url.slice( comma + 1 );
		const parts = header.split( ';' );
		const base64 = parts.includes( 'base64' );
		const mime = parts[ 0 ] && parts[ 0 ].includes( '/' ) ? parts[ 0 ].trim().toLowerCase() : null;

		try {

			if ( base64 ) return { mime, bytes: decodeBase64( payload ) };
			return { mime, bytes: encodeUtf8( decodeURIComponent( payload ) ) };

		} catch {

			return null;

		}

	}

	function sniffImage( bytes, mimeHint ) {

		let mime = mimeHint;
		let width = 0;
		let height = 0;

		if ( bytes.length >= 24 && bytes[ 0 ] === 0x89 && bytes[ 1 ] === 0x50 && bytes[ 2 ] === 0x4e && bytes[ 3 ] === 0x47 ) {

			mime = 'image/png';
			width = ( bytes[ 16 ] << 24 ) | ( bytes[ 17 ] << 16 ) | ( bytes[ 18 ] << 8 ) | bytes[ 19 ];
			height = ( bytes[ 20 ] << 24 ) | ( bytes[ 21 ] << 16 ) | ( bytes[ 22 ] << 8 ) | bytes[ 23 ];

		} else if ( bytes.length >= 4 && bytes[ 0 ] === 0xff && bytes[ 1 ] === 0xd8 ) {

			mime = 'image/jpeg';
			let pos = 2;

			while ( pos + 8 < bytes.length ) {

				if ( bytes[ pos ] !== 0xff ) break;
				const marker = bytes[ pos + 1 ];
				pos += 2;
				if ( marker === 0xd8 || marker === 0x01 || ( marker >= 0xd0 && marker <= 0xd7 ) ) continue;
				if ( marker === 0xd9 || marker === 0xda ) break;
				const len = ( bytes[ pos ] << 8 ) | bytes[ pos + 1 ];
				if ( marker === 0xc0 || marker === 0xc1 || marker === 0xc2 ) {

					height = ( bytes[ pos + 3 ] << 8 ) | bytes[ pos + 4 ];
					width = ( bytes[ pos + 5 ] << 8 ) | bytes[ pos + 6 ];
					break;

				}

				if ( len < 2 ) break;
				pos += len;

			}

		} else if ( bytes.length >= 30 && bytes[ 0 ] === 0x52 && bytes[ 1 ] === 0x49 && bytes[ 2 ] === 0x46 && bytes[ 3 ] === 0x46 &&
			bytes[ 8 ] === 0x57 && bytes[ 9 ] === 0x45 && bytes[ 10 ] === 0x42 && bytes[ 11 ] === 0x50 ) {

			mime = 'image/webp';
			const tag = String.fromCharCode( bytes[ 12 ], bytes[ 13 ], bytes[ 14 ], bytes[ 15 ] );

			if ( tag === 'VP8 ' && bytes.length >= 30 ) {

				width = ( bytes[ 26 ] | ( bytes[ 27 ] << 8 ) ) & 0x3fff;
				height = ( bytes[ 28 ] | ( bytes[ 29 ] << 8 ) ) & 0x3fff;

			} else if ( tag === 'VP8L' && bytes.length >= 25 ) {

				const b0 = bytes[ 21 ], b1 = bytes[ 22 ], b2 = bytes[ 23 ], b3 = bytes[ 24 ];
				width = 1 + ( ( ( b1 & 0x3f ) << 8 ) | b0 );
				height = 1 + ( ( ( b3 & 0x0f ) << 10 ) | ( b2 << 2 ) | ( ( b1 & 0xc0 ) >> 6 ) );

			} else if ( tag === 'VP8X' && bytes.length >= 30 ) {

				width = 1 + ( bytes[ 24 ] | ( bytes[ 25 ] << 8 ) | ( bytes[ 26 ] << 16 ) );
				height = 1 + ( bytes[ 27 ] | ( bytes[ 28 ] << 8 ) | ( bytes[ 29 ] << 16 ) );

			}

		} else if ( bytes.length >= 10 && bytes[ 0 ] === 0x47 && bytes[ 1 ] === 0x49 && bytes[ 2 ] === 0x46 ) {

			mime = 'image/gif';
			width = bytes[ 6 ] | ( bytes[ 7 ] << 8 );
			height = bytes[ 8 ] | ( bytes[ 9 ] << 8 );

		} else if ( bytes.length >= 11 && bytes[ 0 ] === 0x23 && bytes[ 1 ] === 0x3f ) {

			mime = 'image/vnd.radiance';
			const limit = Math.min( bytes.length, 512 );
			let header = '';
			for ( let i = 0; i < limit; i ++ ) header += String.fromCharCode( bytes[ i ] );
			const match = header.match( /-Y\s+(\d+)\s+\+X\s+(\d+)/ );
			if ( match !== null ) {

				height = Number( match[ 1 ] );
				width = Number( match[ 2 ] );

			}

		}

		return { mime, width: width >>> 0, height: height >>> 0 };

	}

	function parseCssColor( value ) {

		if ( typeof value !== 'string' ) return [ 0, 0, 0, 255 ];
		const str = value.trim().toLowerCase();
		if ( NAMED_COLORS[ str ] !== undefined ) return NAMED_COLORS[ str ];

		if ( str.startsWith( '#' ) ) {

			const hex = str.slice( 1 );
			if ( hex.length === 3 || hex.length === 4 ) {

				const r = parseInt( hex[ 0 ] + hex[ 0 ], 16 );
				const g = parseInt( hex[ 1 ] + hex[ 1 ], 16 );
				const b = parseInt( hex[ 2 ] + hex[ 2 ], 16 );
				const a = hex.length === 4 ? parseInt( hex[ 3 ] + hex[ 3 ], 16 ) : 255;
				return [ r, g, b, a ];

			}

			if ( hex.length === 6 || hex.length === 8 ) {

				const r = parseInt( hex.slice( 0, 2 ), 16 );
				const g = parseInt( hex.slice( 2, 4 ), 16 );
				const b = parseInt( hex.slice( 4, 6 ), 16 );
				const a = hex.length === 8 ? parseInt( hex.slice( 6, 8 ), 16 ) : 255;
				return [ r, g, b, a ];

			}

		}

		let m = str.match( /^rgba?\(\s*([^\s,/]+)[\s,]+([^\s,/]+)[\s,]+([^\s,/]+)(?:[\s,/]+([^\s)]+))?\s*\)$/ );
		if ( m !== null ) {

			const ch = ( v ) => v.endsWith( '%' ) ? Math.round( parseFloat( v ) * 2.55 ) : Math.round( parseFloat( v ) );
			const a = m[ 4 ] === undefined ? 255 : ( m[ 4 ].endsWith( '%' ) ? Math.round( parseFloat( m[ 4 ] ) * 2.55 ) : Math.round( parseFloat( m[ 4 ] ) * 255 ) );
			return [ clampByte( ch( m[ 1 ] ) ), clampByte( ch( m[ 2 ] ) ), clampByte( ch( m[ 3 ] ) ), clampByte( a ) ];

		}

		m = str.match( /^hsla?\(\s*([^\s,/]+)[\s,]+([^\s,/]+)%[\s,]+([^\s,/]+)%(?:[\s,/]+([^\s)]+))?\s*\)$/ );
		if ( m !== null ) {

			const h = ( ( parseFloat( m[ 1 ] ) % 360 ) + 360 ) % 360 / 360;
			const s = Math.max( 0, Math.min( 1, parseFloat( m[ 2 ] ) / 100 ) );
			const l = Math.max( 0, Math.min( 1, parseFloat( m[ 3 ] ) / 100 ) );
			const a = m[ 4 ] === undefined ? 255 : Math.round( parseFloat( m[ 4 ] ) * 255 );
			const [ r, g, b ] = hslToRgb( h, s, l );
			return [ r, g, b, clampByte( a ) ];

		}

		return [ 0, 0, 0, 255 ];

	}

	function hslToRgb( h, s, l ) {

		if ( s === 0 ) {

			const v = Math.round( l * 255 );
			return [ v, v, v ];

		}

		const q = l < 0.5 ? l * ( 1 + s ) : l + s - l * s;
		const p = 2 * l - q;
		const hue = ( t ) => {

			if ( t < 0 ) t += 1;
			if ( t > 1 ) t -= 1;
			if ( t < 1 / 6 ) return p + ( q - p ) * 6 * t;
			if ( t < 1 / 2 ) return q;
			if ( t < 2 / 3 ) return p + ( q - p ) * ( 2 / 3 - t ) * 6;
			return p;

		};

		return [ Math.round( hue( h + 1 / 3 ) * 255 ), Math.round( hue( h ) * 255 ), Math.round( hue( h - 1 / 3 ) * 255 ) ];

	}

	function clampByte( v ) {

		return Math.max( 0, Math.min( 255, Number.isFinite( v ) ? v : 0 ) );

	}

	function parseFontSize( font ) {

		const m = String( font ).match( /(\d+(?:\.\d+)?)(px|pt|rem|em|pc|in|cm|mm|%)/i );
		if ( m === null ) return 10;
		const n = parseFloat( m[ 1 ] );
		if ( ! Number.isFinite( n ) ) return 10;
		let px = n;
		switch ( m[ 2 ].toLowerCase() ) {

			case 'pt': px = n * ( 4 / 3 ); break;
			case 'rem':
			case 'em':
			case 'pc': px = n * 16; break;
			case 'in': px = n * 96; break;
			case 'cm': px = n * ( 96 / 2.54 ); break;
			case 'mm': px = n * ( 96 / 25.4 ); break;
			case '%': px = n * 0.16; break;

		}

		return Math.max( 4, px );

	}

	function isIdentity( m ) {

		return m[ 0 ] === 1 && m[ 1 ] === 0 && m[ 2 ] === 0 && m[ 3 ] === 1 && m[ 4 ] === 0 && m[ 5 ] === 0;

	}

	function invertAffine( m ) {

		const det = m[ 0 ] * m[ 3 ] - m[ 1 ] * m[ 2 ];
		if ( Math.abs( det ) < 1e-10 ) return null;
		const inv = 1 / det;
		return [
			m[ 3 ] * inv,
			- m[ 1 ] * inv,
			- m[ 2 ] * inv,
			m[ 0 ] * inv,
			( m[ 2 ] * m[ 5 ] - m[ 3 ] * m[ 4 ] ) * inv,
			( m[ 1 ] * m[ 4 ] - m[ 0 ] * m[ 5 ] ) * inv
		];

	}

		const IS_LITTLE_ENDIAN = new Uint8Array( new Uint32Array( [ 1 ] ).buffer )[ 0 ] === 1;

		function packRgba32( r, g, b, a ) {

			return IS_LITTLE_ENDIAN
				? ( ( a << 24 ) | ( b << 16 ) | ( g << 8 ) | r ) >>> 0
				: ( ( r << 24 ) | ( g << 16 ) | ( b << 8 ) | a ) >>> 0;

		}

	function blendPixel( pixels, idx, r, g, b, sa ) {

		if ( sa <= 0 ) return;

		if ( sa >= 254.5 ) {

			pixels[ idx ] = r;
			pixels[ idx + 1 ] = g;
			pixels[ idx + 2 ] = b;
			pixels[ idx + 3 ] = 255;
			return;

		}

		const srcA = sa / 255;
		const dstA = pixels[ idx + 3 ] / 255;
		const outA = srcA + dstA * ( 1 - srcA );

		if ( outA <= 1e-6 ) {

			pixels[ idx ] = 0; pixels[ idx + 1 ] = 0; pixels[ idx + 2 ] = 0; pixels[ idx + 3 ] = 0;
			return;

		}

		const invOut = 1 / outA;
		pixels[ idx ] = Math.round( ( r * srcA + pixels[ idx ] * dstA * ( 1 - srcA ) ) * invOut );
		pixels[ idx + 1 ] = Math.round( ( g * srcA + pixels[ idx + 1 ] * dstA * ( 1 - srcA ) ) * invOut );
		pixels[ idx + 2 ] = Math.round( ( b * srcA + pixels[ idx + 2 ] * dstA * ( 1 - srcA ) ) * invOut );
		pixels[ idx + 3 ] = Math.round( outA * 255 );

	}

	function resolvePointerTarget( document ) {

		const children = document.body?.childNodes ?? [];
		for ( let i = children.length - 1; i >= 0; i -- ) {

			const child = children[ i ];
			if ( child.nodeType !== 1 ) continue;
			if ( child.style?.pointerEvents === 'none' ) continue;
			const map = _listeners.get( child );
			if ( map && ( map.get( 'pointerdown' )?.length > 0 || map.get( 'mousedown' )?.length > 0 || map.get( 'wheel' )?.length > 0 ) ) {

				return child;

			}

		}

		return _pointerTarget ?? document.body;

	}

	const INHERITED_CSS = new Set( [ 'color', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'textAlign', 'visibility', 'whiteSpace' ] );

	// Cascade origins: user-agent rules lose to author rules regardless of specificity.
	const ORIGIN_USER_AGENT = 0;
	const ORIGIN_AUTHOR = 1;

		function parseCompoundSelector( raw ) {

			const comp = { tag: null, ids: [], classes: [], pseudos: [], attrs: [] };
			let ids = 0, classes = 0, tags = 0;
			let i = 0;
			const len = raw.length;

			if ( i < len && raw[ i ] === '*' ) {

				comp.tag = '*';
				i ++;

			} else if ( i < len && /[a-zA-Z]/.test( raw[ i ] ) ) {

				const start = i;
				while ( i < len && /[a-zA-Z0-9_-]/.test( raw[ i ] ) ) i ++;
				comp.tag = raw.slice( start, i ).toUpperCase();
				tags ++;

			}

			while ( i < len ) {

				const ch = raw[ i ];
				if ( ch === '#' ) {

					i ++;
					const start = i;
					while ( i < len && /[a-zA-Z0-9_-]/.test( raw[ i ] ) ) i ++;
					if ( i === start ) return null;
					comp.ids.push( raw.slice( start, i ) );
					ids ++;

				} else if ( ch === '.' ) {

					i ++;
					const start = i;
					while ( i < len && /[a-zA-Z0-9_-]/.test( raw[ i ] ) ) i ++;
					if ( i === start ) return null;
					comp.classes.push( raw.slice( start, i ) );
					classes ++;

				} else if ( ch === ':' ) {

					i ++;
					const isPseudoEl = raw[ i ] === ':';
					if ( isPseudoEl ) i ++;
					const start = i;
					while ( i < len && /[a-zA-Z0-9_-]/.test( raw[ i ] ) ) i ++;
					if ( i === start ) return null;
					const name = raw.slice( start, i ).toLowerCase();
					let arg = '';
					if ( i < len && raw[ i ] === '(' ) {

						const close = raw.indexOf( ')', i + 1 );
						if ( close === - 1 ) return null;
						arg = raw.slice( i + 1, close ).trim();
						i = close + 1;

					}

					comp.pseudos.push( { name, arg, isPseudoEl } );
					if ( isPseudoEl ) tags ++;
					else classes ++;

				} else if ( ch === '[' ) {

					const close = raw.indexOf( ']', i + 1 );
					if ( close === - 1 ) return null;
					const inner = raw.slice( i + 1, close ).trim();
					const eq = inner.indexOf( '=' );
					if ( eq === - 1 ) comp.attrs.push( { name: inner, value: null } );
					else comp.attrs.push( { name: inner.slice( 0, eq ).trim(), value: inner.slice( eq + 1 ).trim().replace( /^['"]|['"]$/g, '' ) } );
					classes ++;
					i = close + 1;

				} else {

					return null;

				}

			}

			if ( comp.tag === null && comp.ids.length === 0 && comp.classes.length === 0 && comp.pseudos.length === 0 && comp.attrs.length === 0 ) return null;
			return { comp, specificity: [ ids, classes, tags ] };

		}

		function parseSelector( selector ) {

			const trimmed = String( selector ?? '' ).trim();
			if ( ! trimmed ) return null;

			// Tokenize into compound selectors and combinators (' ', '>', '+', '~'), preserving parentheses/brackets.
			const parts = [];
			let buf = '';
			let pendingSpace = false;
			let paren = 0;
			let bracket = 0;

			for ( let i = 0; i < trimmed.length; i ++ ) {

				const ch = trimmed[ i ];
				if ( ch === '(' ) paren ++;
				else if ( ch === ')' ) paren = Math.max( 0, paren - 1 );
				else if ( ch === '[' ) bracket ++;
				else if ( ch === ']' ) bracket = Math.max( 0, bracket - 1 );

				if ( paren === 0 && bracket === 0 ) {

					if ( /\s/.test( ch ) ) {

						if ( buf.length > 0 ) pendingSpace = true;
						continue;

					}

					if ( ch === '>' || ch === '+' || ch === '~' ) {

						if ( buf.length > 0 ) {

							parts.push( buf );
							buf = '';

						}

						if ( parts.length === 0 || typeof parts[ parts.length - 1 ] !== 'string' ) return null;
						parts.push( ch );
						pendingSpace = false;
						continue;

					}

					if ( pendingSpace ) {

						parts.push( buf );
						parts.push( ' ' );
						buf = '';
						pendingSpace = false;

					}

				}

				buf += ch;

			}

			if ( buf.length > 0 ) parts.push( buf );
			if ( parts.length === 0 || parts.length % 2 === 0 ) return null;

			const parsedParts = [];
			let ids = 0, classes = 0, tags = 0;
			for ( let i = 0; i < parts.length; i ++ ) {

				if ( i % 2 === 1 ) {

					parsedParts.push( parts[ i ] );

				} else {

					const p = parseCompoundSelector( parts[ i ] );
					if ( p === null ) return null;
					parsedParts.push( p.comp );
					ids += p.specificity[ 0 ];
					classes += p.specificity[ 1 ];
					tags += p.specificity[ 2 ];

				}

			}

			return { parts: parsedParts, specificity: [ ids, classes, tags ] };

		}

		function matchNthExpression( index, expr ) {

			const s = expr.replace( /\s+/g, '' ).toLowerCase();
			if ( s === 'odd' ) return index % 2 === 1;
			if ( s === 'even' ) return index % 2 === 0;
			if ( /^\d+$/.test( s ) ) return index === parseInt( s, 10 );
			const m = s.match( /^([+-]?\d*)n([+-]\d+)?$/ );
			if ( ! m ) return false;
			const a = m[ 1 ] === '' || m[ 1 ] === '+' ? 1 : ( m[ 1 ] === '-' ? - 1 : parseInt( m[ 1 ], 10 ) );
			const b = m[ 2 ] ? parseInt( m[ 2 ], 10 ) : 0;
			if ( a === 0 ) return index === b;
			const diff = index - b;
			return diff % a === 0 && diff / a >= 0;

		}

		function matchesCompound( element, comp ) {

			if ( ! element || element.nodeType !== 1 ) return false;
			if ( comp.tag !== null && comp.tag !== '*' && element.tagName !== comp.tag ) return false;
			for ( const id of comp.ids ) if ( element.id !== id ) return false;
			for ( const cls of comp.classes ) if ( element.classList?.contains( cls ) !== true ) return false;
			for ( const attr of comp.attrs ) {

				const actual = element.getAttribute( attr.name );
				if ( actual === null ) return false;
				if ( attr.value !== null && actual !== attr.value ) return false;

			}

			for ( const p of comp.pseudos ) {

				if ( p.isPseudoEl ) return false;
				if ( p.name === 'nth-child' || p.name === 'first-child' || p.name === 'last-child' ) {

					const parent = element.parentNode;
					if ( ! parent || ! parent.childNodes ) return false;
					let idx = 0, total = 0;
					for ( const sib of parent.childNodes ) {

						if ( sib.nodeType !== 1 ) continue;
						total ++;
						if ( sib === element ) idx = total;

					}

					if ( idx === 0 ) return false;
					if ( p.name === 'first-child' && idx !== 1 ) return false;
					if ( p.name === 'last-child' && idx !== total ) return false;
					if ( p.name === 'nth-child' && ! matchNthExpression( idx, p.arg ) ) return false;

				} else if ( p.name === 'empty' ) {

					if ( element.childNodes.length > 0 || ( element._textContent && element._textContent.length > 0 ) ) return false;

				} else {

					return false;

				}

			}

			return true;

		}

		function matchesParsedSelector( element, parsed ) {

			const parts = parsed.parts;
			const matchAt = ( el, idx ) => {

				if ( ! matchesCompound( el, parts[ idx ] ) ) return false;
				if ( idx === 0 ) return true;
				const comb = parts[ idx - 1 ];
				if ( comb === '>' ) {

					const p = el.parentElement;
					return p !== null && matchAt( p, idx - 2 );

				}

				if ( comb === ' ' ) {

					for ( let p = el.parentElement; p !== null; p = p.parentElement ) {

						if ( matchAt( p, idx - 2 ) ) return true;

					}

					return false;

				}

				if ( comb === '+' || comb === '~' ) {

					const parent = el.parentNode;
					if ( ! parent || ! parent.childNodes ) return false;
					let pos = parent.childNodes.indexOf( el );
					for ( let i = pos - 1; i >= 0; i -- ) {

						const sib = parent.childNodes[ i ];
						if ( sib.nodeType !== 1 ) continue;
						if ( matchAt( sib, idx - 2 ) ) return true;
						if ( comb === '+' ) return false;

					}

					return false;

				}

				return false;

			};

			return matchAt( element, parts.length - 1 );

		}

		function compareSpecificity( a, b ) {

			if ( a.origin !== b.origin ) return a.origin - b.origin;
			const sa = a.specificity, sb = b.specificity;
			if ( sa[ 0 ] !== sb[ 0 ] ) return sa[ 0 ] - sb[ 0 ];
			if ( sa[ 1 ] !== sb[ 1 ] ) return sa[ 1 ] - sb[ 1 ];
			if ( sa[ 2 ] !== sb[ 2 ] ) return sa[ 2 ] - sb[ 2 ];
			return a.order - b.order;

		}

		function computeOwnStyle( element, parentStyle ) {

			const out = {};
			if ( parentStyle !== null ) {

				for ( const k in parentStyle ) {

					if ( INHERITED_CSS.has( k ) ) out[ k ] = parentStyle[ k ];

				}

			}

		const rules = element?.ownerDocument?._cssRules ?? [];
		if ( rules.length > 0 ) {

				const matched = [];
				for ( let i = 0; i < rules.length; i ++ ) {

					const rule = rules[ i ];
					if ( matchesParsedSelector( element, rule.parsed ) ) matched.push( rule );

				}

				if ( matched.length > 1 ) matched.sort( compareSpecificity );
				for ( let i = 0; i < matched.length; i ++ ) {

					Object.assign( out, matched[ i ].decls );

			}

		}

		if ( element?.style ) {

			for ( const k in element.style ) {

				if ( element.style[ k ] !== undefined && element.style[ k ] !== '' ) out[ k ] = element.style[ k ];

			}

		}

		return out;

	}

		function computeStyle( element ) {

			if ( ! element || element.nodeType !== 1 ) return {};
			const doc = element.ownerDocument;
			const chain = [];
			let hasBody = false;
			for ( let cur = element; cur && cur.nodeType === 1; cur = cur.parentElement ) {

				chain.push( cur );
				if ( cur === doc?.body ) hasBody = true;

			}

			let curStyle = null;
			// Keep body-inherited styles for detached elements (such as CSS2DObject labels).
			if ( ! hasBody && doc?.body && element !== doc.documentElement ) {

				curStyle = computeOwnStyle( doc.body, null );

			}

			for ( let i = chain.length - 1; i >= 0; i -- ) {

				curStyle = computeOwnStyle( chain[ i ], curStyle );

			}

			return curStyle ?? {};

		}

		const FONT_SIZE_KEYWORDS = {
			'xx-small': 9,
			'x-small': 10,
			small: 13,
			medium: 16,
			large: 18,
			'x-large': 24,
			'xx-large': 32
		};

		function resolveSingleLength( token, refSize, fontSize, vw, vh ) {

			if ( ! token ) return null;
			const s = token.trim().toLowerCase();
			if ( ! s || s === 'auto' || s === 'none' || s === 'initial' || s === 'inherit' ) return null;
			if ( s === '0' ) return 0;
				const m = s.match( /^([+-]?(?:\d+\.?\d*|\.\d+))(px|%|em|rem|vw|vh|in|cm|mm|pt|pc)?$/ );
			if ( ! m ) return null;
			const num = parseFloat( m[ 1 ] );
			if ( ! Number.isFinite( num ) ) return null;
			switch ( m[ 2 ] ?? '' ) {

				case '':
				case 'px': return num;
				case '%': return refSize !== null ? ( num / 100 ) * refSize : null;
				case 'em': return num * fontSize;
				case 'rem': return num * 16;
				case 'vw': return ( num / 100 ) * vw;
				case 'vh': return ( num / 100 ) * vh;
					case 'in': return num * 96;
					case 'cm': return num * 96 / 2.54;
					case 'mm': return num * 96 / 25.4;
					case 'pt': return num * 96 / 72;
					case 'pc': return num * 16;
				default: return null;

			}

		}

		function resolveLength( raw, refSize, fontSize, vw, vh ) {

			if ( raw === undefined || raw === null || raw === '' ) return null;
			if ( typeof raw === 'number' ) return Number.isFinite( raw ) ? raw : null;
			const s = String( raw ).trim();
			if ( ! s ) return null;
			if ( s.toLowerCase().startsWith( 'calc(' ) && s.endsWith( ')' ) ) {

				const inner = s.slice( 5, - 1 ).trim();
				const m = inner.match( /^(.+?)\s+([+-])\s+(.+)$/ );
				if ( m ) {

					const a = resolveSingleLength( m[ 1 ], refSize, fontSize, vw, vh );
					const b = resolveSingleLength( m[ 3 ], refSize, fontSize, vw, vh );
					if ( a !== null && b !== null ) return m[ 2 ] === '+' ? a + b : a - b;

				}

				return null;

			}

			return resolveSingleLength( s, refSize, fontSize, vw, vh );

		}

		function resolveFontSize( raw, parentFontSize, vw, vh ) {

			if ( ! raw ) return parentFontSize;
			const s = String( raw ).trim().toLowerCase();
			if ( FONT_SIZE_KEYWORDS[ s ] !== undefined ) return FONT_SIZE_KEYWORDS[ s ];
			if ( s === 'smaller' ) return parentFontSize * 0.833;
			if ( s === 'larger' ) return parentFontSize * 1.2;
			return resolveLength( s, parentFontSize, parentFontSize, vw, vh ) ?? parentFontSize;

		}

		function resolveLineHeight( raw, fontSize, vw, vh ) {

			if ( ! raw || raw === 'normal' ) return fontSize * 1.2;
			const s = String( raw ).trim();
			if ( /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test( s ) ) return parseFloat( s ) * fontSize;
			return resolveLength( s, fontSize, fontSize, vw, vh ) ?? fontSize * 1.2;

		}

		function resolveEdges( style, prefix, cbWidth, fontSize, vw, vh ) {

			let top = 0, right = 0, bottom = 0, left = 0;
			const short = style[ prefix ];
			if ( typeof short === 'string' && short.trim() !== '' ) {

				const toks = short.trim().split( /\s+/ );
				const vals = toks.map( ( t ) => resolveLength( t, cbWidth, fontSize, vw, vh ) ?? 0 );
				if ( vals.length === 1 ) top = right = bottom = left = vals[ 0 ];
				else if ( vals.length === 2 ) { top = bottom = vals[ 0 ]; right = left = vals[ 1 ]; }
				else if ( vals.length === 3 ) { top = vals[ 0 ]; right = left = vals[ 1 ]; bottom = vals[ 2 ]; }
				else if ( vals.length >= 4 ) { top = vals[ 0 ]; right = vals[ 1 ]; bottom = vals[ 2 ]; left = vals[ 3 ]; }

			}

			const t = resolveLength( style[ prefix + 'Top' ], cbWidth, fontSize, vw, vh );
			const r = resolveLength( style[ prefix + 'Right' ], cbWidth, fontSize, vw, vh );
			const b = resolveLength( style[ prefix + 'Bottom' ], cbWidth, fontSize, vw, vh );
			const l = resolveLength( style[ prefix + 'Left' ], cbWidth, fontSize, vw, vh );
			if ( t !== null ) top = t;
			if ( r !== null ) right = r;
			if ( b !== null ) bottom = b;
			if ( l !== null ) left = l;
			return [ top, right, bottom, left ];

		}

			function horizontalAutoMargins( style ) {

				let leftAuto = false;
				let rightAuto = false;
				const short = style.margin;
				if ( typeof short === 'string' && short.trim() !== '' ) {

					const toks = short.trim().toLowerCase().split( /\s+/ );
					if ( toks.length === 1 ) leftAuto = rightAuto = toks[ 0 ] === 'auto';
					else if ( toks.length === 2 || toks.length === 3 ) leftAuto = rightAuto = toks[ 1 ] === 'auto';
					else if ( toks.length >= 4 ) {

						rightAuto = toks[ 1 ] === 'auto';
						leftAuto = toks[ 3 ] === 'auto';

					}

				}

				if ( typeof style.marginLeft === 'string' && style.marginLeft.trim() !== '' ) {

					leftAuto = style.marginLeft.trim().toLowerCase() === 'auto';

				}

				if ( typeof style.marginRight === 'string' && style.marginRight.trim() !== '' ) {

					rightAuto = style.marginRight.trim().toLowerCase() === 'auto';

				}

				return { leftAuto, rightAuto };

			}

			function resolveBlockMargins( el, style, cbWidth, fontSize, vw, vh ) {

				const edges = resolveEdges( style, 'margin', cbWidth, fontSize, vw, vh );
				if ( el.tagName === 'P' ) {

					const hasShort = typeof style.margin === 'string' && style.margin.trim() !== '';
					if ( ! hasShort && ( style.marginTop === undefined || style.marginTop === '' ) ) edges[ 0 ] = fontSize;
					if ( ! hasShort && ( style.marginBottom === undefined || style.marginBottom === '' ) ) edges[ 2 ] = fontSize;

				}

				return edges;

			}

			const INLINE_TAGS = new Set( [
				'SPAN', 'A', 'B', 'I', 'EM', 'STRONG', 'LABEL', 'CODE', 'SMALL',
				'MI', 'MN', 'MO', 'MROW', 'MSUP', 'MSUB', 'MFRAC', 'MSQRT',
				'MTEXT', 'MSPACE', 'MFENCED', 'MTABLE', 'MTR', 'MTD', 'MSTYLE',
				'MPADDED', 'MOVER', 'MUNDER', 'MUNDEROVER', 'MSUBSUP', 'MROOT'
			] );
		const HIDDEN_TAGS = new Set( [ 'STYLE', 'SCRIPT', 'HEAD', 'META', 'LINK', 'TITLE' ] );

		function defaultDisplayOf( el ) {

			if ( HIDDEN_TAGS.has( el.tagName ) ) return 'none';
			if ( el.tagName === 'CANVAS' || el.tagName === 'IMG' ) return 'inline-block';
				if ( el.tagName === 'MATH' ) {

					return String( el.getAttribute?.( 'display' ) ?? '' ).trim().toLowerCase() === 'block' ? 'block' : 'inline';

				}
			if ( INLINE_TAGS.has( el.tagName ) ) return 'inline';
			return 'block';

		}

		function elementHasDirectText( el ) {

			if ( el._textContent && el._textContent.trim().length > 0 ) return true;
			for ( const child of el.childNodes ) {

				if ( child.nodeType === 3 && child.textContent && child.textContent.trim().length > 0 ) return true;

			}

			return false;

		}

			function collectInlineText( el ) {

				let out = el._textContent ? el._textContent.trim() : '';
				for ( const child of el.childNodes ) {

					if ( child.nodeType === 3 ) {

						const t = child.textContent ? child.textContent.trim() : '';
						if ( t ) out = out ? ( out + ' ' + t ) : t;

					} else if ( child.nodeType === 1 && defaultDisplayOf( child ) === 'inline' ) {

						const t = collectInlineText( child );
						if ( t ) out = out ? ( out + ' ' + t ) : t;

					}

				}

				return out;

			}

			function containsTag( el, tagName ) {

				for ( const child of el.childNodes ) {

					if ( child.nodeType === 1 && ( child.tagName === tagName || containsTag( child, tagName ) ) ) return true;

				}

				return false;

			}

		function intrinsicWidthOf( el ) {

			if ( el instanceof BevyCanvas ) return el._width;
			if ( el instanceof BevyImage ) return el.width || el.naturalWidth || 0;
			return null;

		}

		function intrinsicHeightOf( el ) {

			if ( el instanceof BevyCanvas ) return el._height;
			if ( el instanceof BevyImage ) return el.height || el.naturalHeight || 0;
			return null;

		}

		function layoutDocument( doc ) {

			const vw = globalThis.innerWidth;
			const vh = globalThis.innerHeight;
			if ( ! doc._layoutDirty && doc._layoutWidth === vw && doc._layoutHeight === vh ) return;

			const rects = new WeakMap();
			const styles = new Map();
			const fontSizes = new Map();

			const getStyle = ( el, parentEl ) => {

				let st = styles.get( el );
				if ( st !== undefined ) return st;
				const pStyle = parentEl ? getStyle( parentEl, parentEl.parentElement ) : null;
				const pFont = parentEl ? ( fontSizes.get( parentEl ) ?? 16 ) : 16;
				st = computeOwnStyle( el, pStyle );
				const fs = resolveFontSize( st.fontSize, pFont, vw, vh );
				styles.set( el, st );
				fontSizes.set( el, fs );
				return st;

			};

			const measureShrinkWidth = ( el, parentEl, cbW, cbH ) => {

				const st = getStyle( el, parentEl );
				const fs = fontSizes.get( el ) ?? 16;
				const [ , pr, , pl ] = resolveEdges( st, 'padding', cbW, fs, vw, vh );
				const borderBox = st.boxSizing === 'border-box';
				const wRaw = resolveLength( st.width, cbW, fs, vw, vh );
				if ( wRaw !== null ) return borderBox ? wRaw : wRaw + pl + pr;

				const intrW = intrinsicWidthOf( el );
				if ( intrW !== null ) return intrW + ( borderBox ? 0 : pl + pr );

				const display = ( st.display || defaultDisplayOf( el ) ).trim().toLowerCase();
				let maxW = 0;
				let runW = 0;
				for ( const child of el.childNodes ) {

					if ( child.nodeType !== 1 ) continue;
					const cst = getStyle( child, el );
					const cDisp = ( cst.display || defaultDisplayOf( child ) ).trim().toLowerCase();
					if ( cDisp === 'none' ) continue;
					const cPos = ( cst.position || 'static' ).trim().toLowerCase();
					if ( cPos === 'absolute' || cPos === 'fixed' ) continue;
					const cfs = fontSizes.get( child ) ?? fs;
					const [ , cmr, , cml ] = resolveEdges( cst, 'margin', cbW, cfs, vw, vh );
					const cw = measureShrinkWidth( child, el, cbW, cbH );
					const outer = cml + cw + cmr;
					if ( display === 'flex' || cDisp === 'inline-block' || cDisp === 'inline' ) {

						runW += outer;
						if ( runW > maxW ) maxW = runW;

					} else {

						runW = 0;
						if ( outer > maxW ) maxW = outer;

					}

				}

				return maxW + pl + pr;

			};

			const layoutBox = ( el, parentEl, x, y, width, height, padCbW, positionedCb ) => {

				const st = getStyle( el, parentEl );
				const fs = fontSizes.get( el ) ?? 16;
				const lh = resolveLineHeight( st.lineHeight, fs, vw, vh );
				const [ pt, pr, pb, pl ] = resolveEdges( st, 'padding', padCbW, fs, vw, vh );
				const cx = x + pl;
				const cy = y + pt;
				const cw = Math.max( 0, width - pl - pr );
				const ch = height !== null ? Math.max( 0, height - pt - pb ) : null;
				const display = ( st.display || defaultDisplayOf( el ) ).trim().toLowerCase();
				const pos = ( st.position || 'static' ).trim().toLowerCase();
				const isPositioned = pos === 'relative' || pos === 'absolute' || pos === 'fixed' || pos === 'sticky';
				const childCb = isPositioned ? { x, y, w: width, h: height ?? vh } : positionedCb;

				const flowChildren = [];
				const absChildren = [];
				for ( const child of el.childNodes ) {

					if ( child.nodeType !== 1 ) continue;
					const cst = getStyle( child, el );
					const cDisp = ( cst.display || defaultDisplayOf( child ) ).trim().toLowerCase();
					if ( cDisp === 'none' ) continue;
					const cPos = ( cst.position || 'static' ).trim().toLowerCase();
					if ( cPos === 'absolute' || cPos === 'fixed' ) absChildren.push( child );
					else flowChildren.push( child );

				}

				let contentH = 0;
				if ( display === 'flex' ) {

					let flexX = cx;
					let maxH = 0;
					for ( const child of flowChildren ) {

						const cst = getStyle( child, el );
						const cfs = fontSizes.get( child ) ?? fs;
						const [ cmt, cmr, cmb, cml ] = resolveEdges( cst, 'margin', cw, cfs, vw, vh );
						const [ cpt, cpr, cpb, cpl ] = resolveEdges( cst, 'padding', cw, cfs, vw, vh );
						const cBorderBox = cst.boxSizing === 'border-box';
						const wRaw = resolveLength( cst.width, cw, cfs, vw, vh );
						const hRaw = resolveLength( cst.height, ch, cfs, vw, vh );
						const intrH = intrinsicHeightOf( child );
						const childW = wRaw !== null ? ( cBorderBox ? wRaw : wRaw + cpl + cpr ) : measureShrinkWidth( child, el, cw, ch );
						const childH = hRaw !== null ? ( cBorderBox ? hRaw : hRaw + cpt + cpb ) : ( intrH !== null ? intrH + ( cBorderBox ? 0 : cpt + cpb ) : null );
						const r = layoutBox( child, el, flexX + cml, cy + cmt, childW, childH, cw, childCb );
						flexX += cml + r.width + cmr;
						if ( cmt + r.height + cmb > maxH ) maxH = cmt + r.height + cmb;

					}

					contentH = maxH;

				} else {

					let lineX = cx;
					let lineY = cy;
					let lineH = 0;
					let prevBlockMb = 0;
					let hasBlockChild = false;
					for ( const child of flowChildren ) {

						const cst = getStyle( child, el );
						const cDisp = ( cst.display || defaultDisplayOf( child ) ).trim().toLowerCase();
						const cfs = fontSizes.get( child ) ?? fs;
						const [ cmt, cmr, cmb, cml ] = resolveBlockMargins( child, cst, cw, cfs, vw, vh );
						const [ cpt, cpr, cpb, cpl ] = resolveEdges( cst, 'padding', cw, cfs, vw, vh );
						const cBorderBox = cst.boxSizing === 'border-box';
						const wRaw = resolveLength( cst.width, cw, cfs, vw, vh );
						const hRaw = resolveLength( cst.height, ch, cfs, vw, vh );
						const intrH = intrinsicHeightOf( child );
						const childH = hRaw !== null ? ( cBorderBox ? hRaw : hRaw + cpt + cpb ) : ( intrH !== null ? intrH + ( cBorderBox ? 0 : cpt + cpb ) : null );

						if ( cDisp === 'inline-block' || cDisp === 'inline' ) {

							if ( prevBlockMb > 0 ) {

								lineY += prevBlockMb;
								prevBlockMb = 0;

							}

							const childW = wRaw !== null ? ( cBorderBox ? wRaw : wRaw + cpl + cpr ) : measureShrinkWidth( child, el, cw, ch );
							const outerW = cml + childW + cmr;
							if ( lineX > cx && lineX + outerW > cx + cw + 0.5 ) {

								lineY += lineH;
								lineX = cx;
								lineH = 0;

							}

							const r = layoutBox( child, el, lineX + cml, lineY + cmt, childW, childH, cw, childCb );
							lineX += cml + r.width + cmr;
							if ( cmt + r.height + cmb > lineH ) lineH = cmt + r.height + cmb;

						} else {

							hasBlockChild = true;
							if ( lineX > cx || lineH > 0 ) {

								lineY += lineH;
								lineX = cx;
								lineH = 0;

							}

							let childW = wRaw !== null ? ( cBorderBox ? wRaw : wRaw + cpl + cpr ) : Math.max( 0, cw - cml - cmr );
							const maxWRaw = resolveLength( cst.maxWidth, cw, cfs, vw, vh );
							if ( maxWRaw !== null ) {

								const maxW = cBorderBox ? maxWRaw : maxWRaw + cpl + cpr;
								if ( childW > maxW ) childW = maxW;

							}

							const { leftAuto, rightAuto } = horizontalAutoMargins( cst );
							let childX = cx + cml;
							if ( leftAuto && rightAuto ) childX = cx + Math.max( 0, ( cw - childW ) * 0.5 );
							else if ( leftAuto ) childX = cx + Math.max( 0, cw - childW - cmr );

							const topGap = prevBlockMb > 0 ? Math.max( prevBlockMb, cmt ) : cmt;
							const r = layoutBox( child, el, childX, lineY + topGap, childW, childH, cw, childCb );
							lineY += topGap + r.height;
							prevBlockMb = cmb;

						}

					}

					contentH = ( lineY - cy ) + lineH + prevBlockMb;
					if ( ! hasBlockChild && el.tagName === 'MATH' && display === 'block' ) {

							contentH = Math.round( fs * ( containsTag( el, 'MFRAC' ) ? 2.0 : 1.15 ) );

					} else if ( ! hasBlockChild && elementHasDirectText( el ) ) {

						const inlineText = collectInlineText( el );
						const isMono = typeof st.fontFamily === 'string' && /mono/i.test( st.fontFamily );
						const charW = fs * ( isMono ? 0.6 : 0.55 );
						const lines = cw > 0 && inlineText.length > 0
							? Math.max( 1, Math.ceil( ( inlineText.length * charW ) / cw ) )
							: 1;
						contentH = Math.max( contentH, lines * lh );

					}

				}

				const finalH = height !== null ? height : ( contentH + pt + pb );
				if ( isPositioned && height === null ) childCb.h = finalH;

				const rect = {
					x,
					y,
					left: x,
					top: y,
					right: x + width,
					bottom: y + finalH,
					width,
					height: finalH,
					clientWidth: width,
					clientHeight: finalH
				};
				rects.set( el, rect );

				for ( const child of absChildren ) {

					const cst = getStyle( child, el );
					const cPos = ( cst.position || 'absolute' ).trim().toLowerCase();
					const cb = cPos === 'fixed' ? { x: 0, y: 0, w: vw, h: vh } : childCb;
					const cfs = fontSizes.get( child ) ?? fs;
					const [ cmt, cmr, cmb, cml ] = resolveEdges( cst, 'margin', cb.w, cfs, vw, vh );
					const [ cpt, cpr, cpb, cpl ] = resolveEdges( cst, 'padding', cb.w, cfs, vw, vh );
					const cBorderBox = cst.boxSizing === 'border-box';
					const wRaw = resolveLength( cst.width, cb.w, cfs, vw, vh );
					const hRaw = resolveLength( cst.height, cb.h, cfs, vw, vh );
					const intrH = intrinsicHeightOf( child );
					const leftVal = resolveLength( cst.left, cb.w, cfs, vw, vh );
					const rightVal = resolveLength( cst.right, cb.w, cfs, vw, vh );
					const topVal = resolveLength( cst.top, cb.h, cfs, vw, vh );
					const bottomVal = resolveLength( cst.bottom, cb.h, cfs, vw, vh );

					let childW;
					if ( wRaw !== null ) childW = cBorderBox ? wRaw : wRaw + cpl + cpr;
					else if ( leftVal !== null && rightVal !== null ) childW = Math.max( 0, cb.w - leftVal - rightVal - cml - cmr );
					else childW = measureShrinkWidth( child, el, cb.w, cb.h );

					let childH;
					if ( hRaw !== null ) childH = cBorderBox ? hRaw : hRaw + cpt + cpb;
					else if ( topVal !== null && bottomVal !== null ) childH = Math.max( 0, cb.h - topVal - bottomVal - cmt - cmb );
					else if ( intrH !== null ) childH = intrH + ( cBorderBox ? 0 : cpt + cpb );
					else childH = null;

					const absX = leftVal !== null ? cb.x + leftVal + cml : ( rightVal !== null ? cb.x + cb.w - rightVal - cmr - childW : cb.x + cml );
					const absY = topVal !== null ? cb.y + topVal + cmt : ( bottomVal !== null && childH !== null ? cb.y + cb.h - bottomVal - cmb - childH : cb.y + cmt );
					layoutBox( child, el, absX, absY, childW, childH, cb.w, cb );

				}

				return rect;

			};

			const vpCb = { x: 0, y: 0, w: vw, h: vh };
			if ( doc.documentElement ) {

				getStyle( doc.documentElement, null );
				rects.set( doc.documentElement, { x: 0, y: 0, left: 0, top: 0, right: vw, bottom: vh, width: vw, height: vh, clientWidth: vw, clientHeight: vh } );

			}

			if ( doc.body ) {

					const bst = getStyle( doc.body, doc.documentElement );
					const bfs = fontSizes.get( doc.body ) ?? 16;
					const [ bmt, bmr, , bml ] = resolveEdges( bst, 'margin', vw, bfs, vw, vh );
					const [ , bpr, , bpl ] = resolveEdges( bst, 'padding', vw, bfs, vw, vh );
					const bBorderBox = bst.boxSizing === 'border-box';
					const bwRaw = resolveLength( bst.width, vw, bfs, vw, vh );
					const bMaxRaw = resolveLength( bst.maxWidth, vw, bfs, vw, vh );
					let bodyW = bwRaw !== null ? ( bBorderBox ? bwRaw : bwRaw + bpl + bpr ) : Math.max( 0, vw - bml - bmr );
					if ( bMaxRaw !== null ) {

						const maxW = bBorderBox ? bMaxRaw : bMaxRaw + bpl + bpr;
						if ( bodyW > maxW ) bodyW = maxW;

					}

					const { leftAuto, rightAuto } = horizontalAutoMargins( bst );
					let bodyX = bml;
					if ( leftAuto && rightAuto ) bodyX = Math.max( 0, ( vw - bodyW ) * 0.5 );
					else if ( leftAuto ) bodyX = Math.max( 0, vw - bodyW - bmr );

					layoutBox( doc.body, doc.documentElement, bodyX, bmt, bodyW, vh, vw, vpCb );

			}

			doc._rects = rects;
			doc._layoutWidth = vw;
			doc._layoutHeight = vh;
			doc._layoutDirty = false;

		}

		function rectOf( element ) {

			const doc = element?.ownerDocument;
			if ( doc?.body && ( element === doc.body || element === doc.documentElement || doc.body.contains( element ) ) ) {

				layoutDocument( doc );
				const r = doc._rects.get( element );
				if ( r !== undefined ) return r;

			}

			const width = globalThis.innerWidth;
			const height = globalThis.innerHeight;
			return { x: 0, y: 0, left: 0, top: 0, right: width, bottom: height, width, height, clientWidth: width, clientHeight: height };

		}

	function parseCssColorStrict( value ) {

		if ( typeof value !== 'string' ) return null;
		const str = value.trim().toLowerCase();
		if ( ! str ) return null;
		if ( NAMED_COLORS[ str ] !== undefined ) return NAMED_COLORS[ str ];
		if ( str.startsWith( '#' ) || str.startsWith( 'rgb' ) || str.startsWith( 'hsl' ) ) return parseCssColor( str );
		return null;

	}

	const window = globalThis;
	const host = window.__bevy;

	if ( host !== undefined ) {

		host.addAnimationLoop = addAnimationLoop;
		host.removeAnimationLoop = removeAnimationLoop;
		host.addFrameEndCallback = addFrameEndCallback;
		host.removeFrameEndCallback = removeFrameEndCallback;
		host.setPointerTarget = setPointerTarget;
		host.parseCssColor = parseCssColorStrict;

	}

	if ( window.document instanceof BevyDocument ) return;

	const start = Date.now();
	const document = new BevyDocument();

	// The host's default styles, like a browser's user-agent stylesheet.
	if ( typeof host?.userAgentStyleSheet === 'string' ) document._addStyleSheet( host.userAgentStyleSheet, ORIGIN_USER_AGENT );

	window.performance ??= { timeOrigin: start, now: () => Date.now() - start };

	Object.assign( window, {
		window,
		self: window,
		document,
		innerWidth: host?.width ?? 1280,
		innerHeight: host?.height ?? 720,
		devicePixelRatio: host?.scale ?? 1,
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
		getComputedStyle: computeStyle,
		matchMedia: ( media ) => ( { media, matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } ),
		focus() {},
		blur() {},
		Node: BevyElement,
		Element: BevyElement,
		HTMLElement: BevyElement,
		HTMLCanvasElement: BevyCanvas,
		HTMLImageElement: BevyImage,
		Image: function Image( width, height ) {

			const img = document.createElement( 'img' );
			if ( width !== undefined ) img.width = width;
			if ( height !== undefined ) img.height = height;
			return img;

		},
		Blob: window.Blob ?? BevyBlob,
			Event: window.Event ?? BevyEvent,
			ImageBitmap: BevyImageBitmap,
			createImageBitmap,
		__bevyFrame: frame
	} );

	if ( typeof window.URL === 'function' || typeof window.URL === 'object' ) {

		window.URL.createObjectURL ??= ( blob ) => {

			const id = 'blob:bevy/' + ( ++ _blobId );
			const bytes = blob?._bytes instanceof Uint8Array ? blob._bytes : null;
			_blobUrls.set( id, { blob, bytes, type: blob?.type ?? '' } );
			return id;

		};

		window.URL.revokeObjectURL ??= ( url ) => {

			_blobUrls.delete( String( url ) );

		};

	}

		const _origFetch = globalThis.fetch;
		globalThis.fetch = function fetch( input, init ) {

			const raw = typeof input === 'string' ? input : ( input?.url ?? '' );
			if ( typeof raw === 'string' && raw.startsWith( 'blob:' ) ) {

				const entry = _blobUrls.get( raw );
				if ( entry === undefined ) {

					return Promise.reject( new TypeError( 'unknown blob URL: ' + raw ) );

				}

				const loadBytes = entry.bytes !== null
					? Promise.resolve( entry.bytes )
					: entry.blob.arrayBuffer().then( ( buf ) => new Uint8Array( buf ) );
				return loadBytes.then( ( bytes ) => {

					const headers = entry.type ? { 'content-type': entry.type } : {};
					if ( typeof globalThis.Response === 'function' ) {

						const res = new globalThis.Response( bytes, { status: 200, headers } );
						res.url = raw;
						return res;

					}

					return {
						ok: true,
						status: 200,
						url: raw,
						headers: { get: ( k ) => ( String( k ).toLowerCase() === 'content-type' ? ( entry.type || null ) : null ) },
						async bytes() { return bytes; },
						async arrayBuffer() { return bytes.buffer.slice( bytes.byteOffset, bytes.byteOffset + bytes.byteLength ); },
						async blob() { return new window.Blob( [ bytes ], { type: entry.type || '' } ); },
						async text() { return new TextDecoder().decode( bytes ); }
					};

				} );

			}

			if ( typeof raw === 'string' && raw.startsWith( 'data:' ) ) {

				const decoded = decodeDataUrl( raw );
				if ( decoded === null ) return Promise.reject( new TypeError( 'invalid data URL' ) );
				const headers = decoded.mime ? { 'content-type': decoded.mime } : {};
				if ( typeof globalThis.Response === 'function' ) {

					const res = new globalThis.Response( decoded.bytes, { status: 200, headers } );
					res.url = raw;
					return res;

				}

			}

			if ( typeof _origFetch === 'function' ) return _origFetch.call( this, input, init );
			return Promise.reject( new TypeError( 'fetch is not available' ) );

		};

	if ( typeof window.Response === 'function' && typeof window.Response.prototype.blob !== 'function' ) {

		window.Response.prototype.blob = async function blob() {

			return new window.Blob( [ await this.bytes() ], { type: this.headers.get( 'content-type' ) ?? '' } );

		};

	}

	window.navigator ??= { userAgent: 'bevy', language: 'en-US', languages: [ 'en-US' ], platform: '', hardwareConcurrency: 1, maxTouchPoints: 0 };
	window.screen ??= { width: window.innerWidth, height: window.innerHeight, availWidth: window.innerWidth, availHeight: window.innerHeight };

	for ( const name of [ 'UIEvent', 'MouseEvent', 'PointerEvent', 'WheelEvent', 'KeyboardEvent' ] ) {

		window[ name ] ??= class extends BevyEvent {};

	}

	window.ProgressEvent ??= class ProgressEvent extends BevyEvent {

		constructor( type, init = {} ) {

			super( type, init );
			this.lengthComputable = Boolean( init.lengthComputable );
			this.loaded = Number( init.loaded ) || 0;
			this.total = Number( init.total ) || 0;

		}

	};

	window.CustomEvent ??= class CustomEvent extends BevyEvent {

		constructor( type, init = {} ) {

			super( type, init );
			this.detail = init.detail ?? null;

		}

	};

} )();

