import {
	Matrix4,
	Object3D,
	Vector2,
	Vector3
} from 'three';

/**
 * A 3D scene-graph object that pins a 2D label element to a 3D point for
 * {@link CSS2DRenderer}, matching three.js's `CSS2DObject`.
 */
class CSS2DObject extends Object3D {

	constructor( element = document.createElement( 'div' ) ) {

		super();

		this.isCSS2DObject = true;
		this.element = element;
		this.element.style.position = 'absolute';
		this.element.style.userSelect = 'none';
		this.element.setAttribute?.( 'draggable', false );
		this.center = new Vector2( 0.5, 0.5 );
		this.rotation2D = 0;

		this.addEventListener( 'removed', function () {

			this.traverse( function ( object ) {

				const ElementCtor = object.element?.ownerDocument?.defaultView?.Element;
				if (
					object.element &&
					( ElementCtor === undefined || object.element instanceof ElementCtor ) &&
					object.element.parentNode !== null
				) {

					object.element.remove();

				}

			} );

		} );

	}

	copy( source, recursive ) {

		super.copy( source, recursive );

		this.element = source.element.cloneNode( true );
		this.center = source.center.clone();
		this.rotation2D = source.rotation2D;

		return this;

	}

}

const _vector = new Vector3();
const _viewMatrix = new Matrix4();
const _viewProjectionMatrix = new Matrix4();
const _a = new Vector3();
const _b = new Vector3();

let _labelRendererHandle = 0x80000000;

/**
 * Renders {@link CSS2DObject} labels over the 3D view through Bevy's UI layer.
 */
class CSS2DRenderer {

	constructor( parameters = {} ) {

		const _this = this;
		const host = globalThis.__bevy;
		const handle = ++ _labelRendererHandle;

		let _width = globalThis.innerWidth ?? 1280;
		let _height = globalThis.innerHeight ?? 720;
		let _widthHalf = _width / 2;
		let _heightHalf = _height / 2;
		let _lastPayload = '';

		const cache = {
			objects: new WeakMap()
		};

		const domElement = parameters.element !== undefined ? parameters.element : document.createElement( 'div' );
		domElement.style.overflow = 'hidden';

		this.domElement = domElement;
		this.sortObjects = true;

		this.getSize = function () {

			return { width: _width, height: _height };

		};

		this.setSize = function ( width, height ) {

			_width = width;
			_height = height;
			_widthHalf = _width / 2;
			_heightHalf = _height / 2;
			domElement.style.width = width + 'px';
			domElement.style.height = height + 'px';

		};

		this.dispose = function () {

			if ( host?.destroy !== undefined ) host.destroy( handle );
			_lastPayload = '';

		};

		this.render = function ( scene, camera ) {

			if ( scene.matrixWorldAutoUpdate === true ) scene.updateMatrixWorld();
			if ( camera.parent === null && camera.matrixWorldAutoUpdate === true ) camera.updateMatrixWorld();

			_viewMatrix.copy( camera.matrixWorldInverse );
			_viewProjectionMatrix.multiplyMatrices( camera.projectionMatrix, _viewMatrix );

			const visibleObjects = [];
			renderObject( scene, scene, camera, visibleObjects );

			if ( this.sortObjects ) {

				zOrder( scene );

			}

			if ( host?.labels !== undefined ) {

				const items = [];

				for ( let i = 0; i < visibleObjects.length; i ++ ) {

					const entry = visibleObjects[ i ];
					const label = describeLabel( entry.object, entry.tx, entry.ty, entry.angle );
					if ( label !== null ) items.push( label );

				}

				const payload = JSON.stringify( { width: _width, height: _height, items } );
				if ( payload !== _lastPayload ) {

					_lastPayload = payload;
					host.labels( handle, payload );

				}

			}

		};

		function hideObject( object ) {

			if ( object.isCSS2DObject ) object.element.style.display = 'none';

			for ( let i = 0, l = object.children.length; i < l; i ++ ) {

				hideObject( object.children[ i ] );

			}

		}

		function renderObject( object, scene, camera, visibleObjects ) {

			if ( object.visible === false ) {

				hideObject( object );
				return;

			}

			if ( object.isCSS2DObject ) {

				_vector.setFromMatrixPosition( object.matrixWorld );
				_vector.applyMatrix4( _viewProjectionMatrix );

				const visible = ( _vector.z >= - 1 && _vector.z <= 1 ) && ( object.layers.test( camera.layers ) === true );
				const element = object.element;
				element.style.display = visible === true ? '' : 'none';

				if ( visible === true ) {

					object.onBeforeRender( _this, scene, camera );

					const cx = 100 * object.center.x;
					const cy = 100 * object.center.y;
					element.style.transformOrigin = cx + '% ' + cy + '%';

					const angle = - object.rotation2D;
					const tx = _vector.x * _widthHalf + _widthHalf;
					const ty = - _vector.y * _heightHalf + _heightHalf;

					element.style.transform = 'translate(' + ( - cx ) + '%, ' + ( - cy ) + '%) translate(' + tx + 'px, ' + ty + 'px) rotate(' + angle + 'rad)';

					if ( element.parentNode !== domElement ) {

						domElement.appendChild( element );

					}

					object.onAfterRender( _this, scene, camera );
					visibleObjects.push( { object, tx, ty, angle } );

				}

				cache.objects.set( object, {
					distanceToCameraSquared: getDistanceToSquared( camera, object )
				} );

			}

			for ( let i = 0, l = object.children.length; i < l; i ++ ) {

				renderObject( object.children[ i ], scene, camera, visibleObjects );

			}

		}

		function getDistanceToSquared( object1, object2 ) {

			_a.setFromMatrixPosition( object1.matrixWorld );
			_b.setFromMatrixPosition( object2.matrixWorld );
			return _a.distanceToSquared( _b );

		}

		function filterAndFlatten( scene ) {

			const result = [];
			scene.traverseVisible( function ( object ) {

				if ( object.isCSS2DObject ) result.push( object );

			} );
			return result;

		}

		function zOrder( scene ) {

			const sorted = filterAndFlatten( scene ).sort( function ( a, b ) {

				if ( a.renderOrder !== b.renderOrder ) return b.renderOrder - a.renderOrder;

				const distanceA = cache.objects.get( a )?.distanceToCameraSquared ?? 0;
				const distanceB = cache.objects.get( b )?.distanceToCameraSquared ?? 0;
				return distanceA - distanceB;

			} );

			const zMax = sorted.length;
			for ( let i = 0, l = sorted.length; i < l; i ++ ) {

				sorted[ i ].element.style.zIndex = zMax - i;

			}

		}

	}

}

function extractElementText( element ) {

	if ( element === null || element === undefined ) return '';
	if ( typeof element.textContent === 'string' && element.textContent.length > 0 ) return element.textContent;
	if ( typeof element.innerText === 'string' && element.innerText.length > 0 ) return element.innerText;
	if ( Array.isArray( element.childNodes ) && element.childNodes.length > 0 ) {

		let out = '';
		for ( const child of element.childNodes ) {

			if ( child.nodeType === 3 ) out += child.textContent ?? '';
			else if ( child.tagName === 'BR' ) out += '\n';
			else out += extractElementText( child );

		}

		if ( out.length > 0 ) return out;

	}

	if ( typeof element.innerHTML === 'string' && element.innerHTML.length > 0 ) {

		return element.innerHTML
			.replace( /<br\s*\/?>/gi, '\n' )
			.replace( /<[^>]+>/g, '' )
			.replace( /&nbsp;/g, ' ' )
			.replace( /&lt;/g, '<' )
			.replace( /&gt;/g, '>' )
			.replace( /&quot;/g, '"' )
			.replace( /&#39;/g, "'" )
			.replace( /&amp;/g, '&' );

	}

	return '';

}

function parsePx( value, base ) {

	if ( typeof value === 'number' ) return Number.isFinite( value ) ? value : 0;
	if ( typeof value !== 'string' ) return 0;
	const s = value.trim().toLowerCase();
	if ( ! s ) return 0;
	const n = parseFloat( s );
	if ( ! Number.isFinite( n ) ) return 0;
	if ( s.endsWith( 'rem' ) ) return n * 16;
	if ( s.endsWith( 'em' ) ) return n * base;
	if ( s.endsWith( 'pt' ) ) return n * ( 4 / 3 );
	return n;

}

function parsePadding( style, fontSize ) {

	let top = 0, right = 0, bottom = 0, left = 0;
	if ( typeof style.padding === 'string' && style.padding.trim() !== '' ) {

		const parts = style.padding.trim().split( /\s+/ ).map( ( p ) => parsePx( p, fontSize ) );
		if ( parts.length === 1 ) top = right = bottom = left = parts[ 0 ];
		else if ( parts.length === 2 ) { top = bottom = parts[ 0 ]; right = left = parts[ 1 ]; }
		else if ( parts.length === 3 ) { top = parts[ 0 ]; right = left = parts[ 1 ]; bottom = parts[ 2 ]; }
		else if ( parts.length >= 4 ) { [ top, right, bottom, left ] = parts; }

	}

	if ( style.paddingTop !== undefined && style.paddingTop !== '' ) top = parsePx( style.paddingTop, fontSize );
	if ( style.paddingRight !== undefined && style.paddingRight !== '' ) right = parsePx( style.paddingRight, fontSize );
	if ( style.paddingBottom !== undefined && style.paddingBottom !== '' ) bottom = parsePx( style.paddingBottom, fontSize );
	if ( style.paddingLeft !== undefined && style.paddingLeft !== '' ) left = parsePx( style.paddingLeft, fontSize );
	return [ top, right, bottom, left ];

}

function parseColorToUnit( value, fallback ) {

	if ( typeof value !== 'string' || value.trim() === '' ) return fallback;
	const parse = globalThis.__bevy?.parseCssColor;
	if ( typeof parse !== 'function' ) return fallback;
	const c = parse( value );
	if ( c === null ) return fallback;
	return [ c[ 0 ] / 255, c[ 1 ] / 255, c[ 2 ] / 255, c[ 3 ] / 255 ];

}

function describeLabel( object, tx, ty, angle ) {

	const el = object.element;
	if ( el === null || el === undefined ) return null;

	const text = extractElementText( el );
	const inline = el.style ?? {};
	const computed = typeof globalThis.getComputedStyle === 'function' ? globalThis.getComputedStyle( el ) : inline;

	if ( inline.visibility === 'hidden' || computed.visibility === 'hidden' ) return null;

	const opacityRaw = inline.opacity !== undefined && inline.opacity !== '' ? inline.opacity : computed.opacity;
	const opacity = opacityRaw !== undefined && opacityRaw !== '' ? Math.max( 0, Math.min( 1, parseFloat( opacityRaw ) ) ) : 1;
	if ( ! Number.isFinite( opacity ) || opacity <= 0 ) return null;

	const fontSizeRaw = inline.fontSize || computed.fontSize || '';
	const fontSize = fontSizeRaw ? Math.max( 6, parsePx( fontSizeRaw, 14 ) ) : 14;
	const fontFamily = String( inline.fontFamily || computed.fontFamily || 'sans-serif' );

	const weightStr = String( inline.fontWeight || computed.fontWeight || '' ).trim().toLowerCase();
	const weightNum = parseInt( weightStr, 10 );
	const bold = weightStr === 'bold' || weightStr === 'bolder' || ( Number.isFinite( weightNum ) && weightNum >= 600 );

	const styleStr = String( inline.fontStyle || computed.fontStyle || '' ).trim().toLowerCase();
	const italic = styleStr === 'italic' || styleStr === 'oblique';

	const color = parseColorToUnit( inline.color || computed.color, [ 1, 1, 1, 1 ] ).slice();
	color[ 3 ] *= opacity;

	const bgRaw = inline.backgroundColor || inline.background || computed.backgroundColor || computed.background || '';
	const background = parseColorToUnit( bgRaw, [ 0, 0, 0, 0 ] ).slice();
	background[ 3 ] *= opacity;

	if ( text.length === 0 && background[ 3 ] <= 0 ) return null;

	const padding = parsePadding( computed, fontSize );
	const borderRadius = parsePx( inline.borderRadius || computed.borderRadius || 0, fontSize );

	let borderWidth = parsePx( inline.borderWidth || computed.borderWidth || 0, fontSize );
	let borderColor = parseColorToUnit( inline.borderColor || computed.borderColor, [ 0, 0, 0, 0 ] ).slice();
	const borderShorthand = inline.border || computed.border || '';
	if ( borderWidth === 0 && typeof borderShorthand === 'string' && borderShorthand.trim() !== '' && borderShorthand.trim() !== 'none' ) {

		const tokens = borderShorthand.match( /rgba?\([^)]+\)|hsla?\([^)]+\)|\S+/gi ) ?? [];
		for ( const tok of tokens ) {

			if ( /^\d/.test( tok ) ) borderWidth = parsePx( tok, fontSize );
			else if ( tok !== 'solid' && tok !== 'dashed' && tok !== 'dotted' ) {

				borderColor = parseColorToUnit( tok, borderColor ).slice();

			}

		}

	}

	borderColor[ 3 ] *= opacity;

	const marginLeft = parsePx( inline.marginLeft || computed.marginLeft || 0, fontSize );
	const marginTop = parsePx( inline.marginTop || computed.marginTop || 0, fontSize );
	const zRaw = parseInt( inline.zIndex ?? computed.zIndex ?? 0, 10 );
	const zIndex = Number.isFinite( zRaw ) ? zRaw : 0;

	return {
		text,
		x: Math.round( ( tx + marginLeft ) * 100 ) / 100,
		y: Math.round( ( ty + marginTop ) * 100 ) / 100,
		center: [ object.center.x, object.center.y ],
		rotation: Math.round( angle * 10000 ) / 10000,
		zIndex,
		fontSize,
		fontFamily,
		bold,
		italic,
		color,
		background,
		padding,
		borderRadius,
		borderColor,
		borderWidth
	};

}

export { CSS2DObject, CSS2DRenderer };
