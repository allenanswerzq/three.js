import {
	ACESFilmicToneMapping,
	AgXToneMapping,
	CineonToneMapping,
	LinearToneMapping,
	NeutralToneMapping,
	NoToneMapping,
	PCFShadowMap,
	ReinhardToneMapping,
	SRGBColorSpace
} from '../../constants.js';
import { Color } from '../../math/Color.js';
import { DEG2RAD } from '../../math/MathUtils.js';
import { Matrix4 } from '../../math/Matrix4.js';
import { Quaternion } from '../../math/Quaternion.js';
import { Vector3 } from '../../math/Vector3.js';
import { Vector4 } from '../../math/Vector4.js';
import { error, warnOnce } from '../../utils.js';
import {
	addAnimationLoop,
	addFrameEndCallback,
	removeAnimationLoop,
	removeFrameEndCallback,
	setPointerTarget
} from './BevyDOM.js';
import { BevyResources, allocateHandle } from './BevyResources.js';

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
	const key = `${ count } ${ instanceMatrix.version } ${ instanceColor !== null ? instanceColor.version : - 1 }`;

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

export { BevyRenderer };
