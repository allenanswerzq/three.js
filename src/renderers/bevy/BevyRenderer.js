import {
	ACESFilmicToneMapping,
	AgXToneMapping,
	BasicShadowMap,
	CineonToneMapping,
	Color,
	LinearToneMapping,
	MathUtils,
	Matrix4,
	NeutralToneMapping,
	NoToneMapping,
	PCFShadowMap,
	PCFSoftShadowMap,
	Quaternion,
	ReinhardToneMapping,
	SRGBColorSpace,
	VSMShadowMap,
	Vector3,
	Vector4,
	WebGLCoordinateSystem,
	error,
	warnOnce
} from '../../Three.Core.js';
import { bakeSceneEnvironment } from './BevyPMREMGenerator.js';
import { BevyResources, allocateHandle } from './BevyResources.js';

const { DEG2RAD } = MathUtils;

const TONE_MAPPINGS = {
	[ NoToneMapping ]: 'none',
	[ LinearToneMapping ]: 'linear',
	[ ReinhardToneMapping ]: 'reinhard',
	[ CineonToneMapping ]: 'cineon',
	[ ACESFilmicToneMapping ]: 'aces',
	[ AgXToneMapping ]: 'agx',
	[ NeutralToneMapping ]: 'neutral'
};

const SHADOW_FILTERS = {
	[ BasicShadowMap ]: 'hardware2x2',
	[ PCFShadowMap ]: 'gaussian',
	[ PCFSoftShadowMap ]: 'gaussian',
	[ VSMShadowMap ]: 'gaussian'
};

const _color = /*@__PURE__*/ new Color();
const _matrix = /*@__PURE__*/ new Matrix4();
const _offset = /*@__PURE__*/ new Matrix4();
const _boneMatrix = /*@__PURE__*/ new Matrix4();
const _invBind = /*@__PURE__*/ new Matrix4();
const _position = /*@__PURE__*/ new Vector3();
const _target = /*@__PURE__*/ new Vector3();
const _scale = /*@__PURE__*/ new Vector3();
const _quaternion = /*@__PURE__*/ new Quaternion();
const _spin = /*@__PURE__*/ new Quaternion();
const _zAxis = /*@__PURE__*/ new Vector3( 0, 0, 1 );
const _range = {};

/**
 * A renderer with the API of `WebGLRenderer` that draws with Bevy, for
 * three.js scripts that run in bee.
 *
 * Each `render()` sends Bevy only what changed since the scene was last
 * rendered: geometries, materials, and textures when their versions change,
 * and objects, lights, skins, morphs, and world matrices when they are added,
 * change, or are removed. Bevy keeps drawing the last state, like a canvas
 * keeps its last image, so scripts can also render on demand.
 */
class BevyRenderer {

	constructor( parameters = {} ) {

		const host = globalThis.__bevy;

		if ( host === undefined ) throw new Error( 'THREE.BevyRenderer: Bevy is not available. Run this script in bee.' );

		const { canvas = document.createElement( 'canvas' ), alpha = false, antialias = false } = parameters;

		this.isBevyRenderer = true;
		this.domElement = canvas;
		this.coordinateSystem = WebGLCoordinateSystem;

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
		this._antialias = antialias === true;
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
		this._activeCubeFace = 0;
		this._activeMipmapLevel = 0;
		this._animationLoop = null;

		this._views = new Map();
		this._rendered = new Set();
		this._offscreenCount = 0;
		this._windowCount = 0;
		this._update = new ViewUpdate();
		this._endFrame = () => this._removeUnrenderedViews();

		this._host.addFrameEndCallback?.( this._endFrame );
		this._host.setPointerTarget?.( canvas );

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

	setRenderTarget( renderTarget, activeCubeFace = 0, activeMipmapLevel = 0 ) {

		this._renderTarget = renderTarget;
		this._activeCubeFace = activeCubeFace;
		this._activeMipmapLevel = activeMipmapLevel;

	}

	getActiveCubeFace() {

		return this._activeCubeFace;

	}

	getActiveMipmapLevel() {

		return this._activeMipmapLevel;

	}

	setAnimationLoop( callback ) {

		if ( this._animationLoop !== null ) this._host.removeAnimationLoop?.( this._animationLoop );

		this._animationLoop = callback;

		if ( callback !== null ) this._host.addAnimationLoop?.( callback );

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

		if ( camera.isArrayCamera === true ) {

			const saved = this._viewport.clone();

			for ( const subCamera of camera.cameras ) {

				if ( subCamera.viewport !== undefined ) {

					this._viewport.copy( subCamera.viewport ).divideScalar( this._pixelRatio );

				}

				this.render( scene, subCamera );

			}

			this._viewport.copy( saved );
			return;

		}

		if ( this._renderTarget !== null && this._renderTarget.isWebGLCubeRenderTarget === true ) {

			// CubeCamera.update() renders faces 0..5 sequentially; bake once on the final face.
			if ( this._activeCubeFace === 5 ) {

				if ( camera.parent === null && camera.matrixWorldAutoUpdate === true ) camera.updateMatrixWorld();
				_position.setFromMatrixPosition( camera.matrixWorld );
				this._renderTarget.texture._bevySource = bakeSceneEnvironment( scene, _position, camera.near, camera.far, 0 );
				this._renderTarget.texture.needsUpdate = true;

			}

			return;

		}

		const targetHandle = this._renderTarget !== null ? this._resources.renderTarget( this._renderTarget ) : null;

		if ( scene.matrixWorldAutoUpdate === true ) scene.updateMatrixWorld();
		if ( camera.parent === null && camera.matrixWorldAutoUpdate === true ) camera.updateMatrixWorld();

		if ( scene.isScene === true ) scene.onBeforeRender( this, scene, camera, this._renderTarget );

		const view = this._viewOf( scene, camera, targetHandle );
		const update = this._update.reset();

		this._resources.begin();
		view.stamp ++;
		view.ambient.setRGB( 0, 0, 0 );
		view.hemiSky.setRGB( 0, 0, 0 );
		view.hemiGround.setRGB( 0, 0, 0 );
		view.hemiUp.set( 0, 0, 0 );
		view.hemiWeight = 0;

		this._project( scene, scene, camera, view, update );
		this._removeUnseen( view, update );
		this._describeView( scene, camera, view, update, targetHandle );

		if ( update.isEmpty() === false ) this._host.frame( view.handle, JSON.stringify( update ), update.floats() );

		this._clearNext = false;
		this.info.render.frame ++;

		if ( scene.isScene === true ) scene.onAfterRender( this, scene, camera );

	}

	/**
	 * Removes everything this renderer sent Bevy.
	 */
	dispose() {

		this._host.removeFrameEndCallback?.( this._endFrame );
		this.setAnimationLoop( null );

		for ( const cameras of this._views.values() ) {

			for ( const targets of cameras.values() ) {

				for ( const view of targets.values() ) this._destroyView( view );

			}

		}

		this._views.clear();
		this._rendered.clear();
		this._offscreenCount = 0;
		this._windowCount = 0;
		this._resources.dispose();

	}

	_viewOf( scene, camera, targetHandle ) {

		let cameras = this._views.get( scene );
		if ( cameras === undefined ) this._views.set( scene, cameras = new Map() );

		let targets = cameras.get( camera );
		if ( targets === undefined ) cameras.set( camera, targets = new Map() );

		let view = targets.get( targetHandle );

		if ( view === undefined ) {

			view = createNode();
			view.objects = new Map();
			view.stamp = 0;
			view.order = 0;
			view.ambient = new Color();
			view.hemiSky = new Color();
			view.hemiGround = new Color();
			view.hemiUp = new Vector3();
			view.hemiWeight = 0;

			targets.set( targetHandle, view );

		}

		if ( this._rendered.has( view ) === false ) {

			if ( targetHandle !== null ) {

				view.order = - 1000 + this._offscreenCount ++;

			} else {

				view.order = this._windowCount ++;

			}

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

			this._drawBatched( object, scene, camera, view, update );
			return;

		}

		const { geometry, material } = object;
		const nodes = this._nodesOf( view, object );
		let drawn = 0;

		if ( Array.isArray( material ) ) {

			for ( const group of geometry.groups ) {

				const groupMaterial = material[ group.materialIndex ];

				if ( groupMaterial !== undefined && groupMaterial.visible === true && this._part( nodes, drawn, object, groupMaterial, group, scene, camera, view, update ) ) drawn ++;

			}

		} else if ( material.visible === true && this._part( nodes, drawn, object, material, null, scene, camera, view, update ) ) {

			drawn ++;

		}

		while ( nodes.length > drawn ) update.removed.push( nodes.pop().handle );

	}

	_drawBatched( object, scene, camera, view, update ) {

		const material = object.material;
		const nodes = this._nodesOf( view, object );

		if ( material === undefined || material.visible !== true || material.isShadowMaterial === true ) {

			while ( nodes.length > 0 ) update.removed.push( nodes.pop().handle );
			return;

		}

		const groups = new Map();
		const info = object._instanceInfo ?? [];
		const hasColors = object._colorsTexture !== null && object._colorsTexture !== undefined;

		for ( let i = 0; i < info.length; i ++ ) {

			if ( ! info[ i ]?.active || ! info[ i ].visible ) continue;

			const geoId = object.getGeometryIdAt( i );
			let bucket = groups.get( geoId );
			if ( bucket === undefined ) groups.set( geoId, bucket = { matrices: [], colors: [] } );

			object.getMatrixAt( i, _matrix );
			for ( let k = 0; k < 16; k ++ ) bucket.matrices.push( _matrix.elements[ k ] );

			if ( hasColors ) {

				object.getColorAt( i, _color );
				bucket.colors.push( _color.r, _color.g, _color.b );

			}

		}

		const materialHandle = this._resources.material( material );
		let drawn = 0;

		for ( const [ geoId, bucket ] of groups ) {

			object.getGeometryRangeAt( geoId, _range );
			const geometryHandle = this._resources.geometry( object, object.geometry, material, null, 0, _range );
			if ( geometryHandle === null ) continue;

			const node = nodes[ drawn ++ ] ??= createNode();
			const state = [ geometryHandle, materialHandle, object.castShadow, object.receiveShadow ];
			const key = state.join( ' ' );

			if ( node.state !== key ) {

				node.state = key;
				update.meshes.push( [ node.handle, ...state ] );

			}

			sendMatrix( update, node, object.matrixWorld );

			const count = bucket.matrices.length / 16;
			const matricesArr = new Float32Array( bucket.matrices );
			const colorsArr = hasColors ? new Float32Array( bucket.colors ) : null;
			update.instances.push( [ node.handle, count, true, hasColors ? 1 : 2 ] );
			update.pushInstances( matricesArr );
			if ( colorsArr !== null ) update.pushInstances( colorsArr );

		}

		while ( nodes.length > drawn ) update.removed.push( nodes.pop().handle );

	}

	// Draws `object`'s geometry, or one group of it, with `material`. Returns
	// whether there was anything to draw.
	_part( nodes, index, object, material, group, scene, camera, view, update ) {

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
			if ( object.isSkinnedMesh === true && object.skeleton !== null ) this._skin( object, node, view, update );
			if ( Array.isArray( object.morphTargetInfluences ) && object.morphTargetInfluences.length > 0 ) sendMorphs( update, node, object.morphTargetInfluences );

		}

		object.onAfterRender( this, scene, camera, geometry, material, group );

		return geometryHandle !== null;

	}

	_skin( mesh, node, view, update ) {

		const { bones, boneInverses } = mesh.skeleton;
		const attached = mesh.bindMode === 'attached';
		const boneHandles = [];

		if ( attached ) _offset.multiplyMatrices( mesh.matrixWorld, mesh.bindMatrixInverse );

		for ( let i = 0; i < bones.length; i ++ ) {

			const bone = bones[ i ];
			if ( bone.parent === null && bone.matrixWorldAutoUpdate === true ) bone.updateMatrixWorld();

			const boneNodes = this._nodesOf( view, bone );
			const boneNode = boneNodes[ 0 ] ??= createNode();
			boneHandles.push( boneNode.handle );

			if ( attached ) _boneMatrix.multiplyMatrices( _offset, bone.matrixWorld );
			else _boneMatrix.copy( bone.matrixWorld );

			sendMatrix( update, boneNode, _boneMatrix );

		}

		const invBinds = new Float32Array( bones.length * 16 );
		let hash = boneHandles.join( ',' ) + ':';

		for ( let i = 0; i < bones.length; i ++ ) {

			_invBind.multiplyMatrices( boneInverses[ i ], mesh.bindMatrix );
			for ( let k = 0; k < 16; k ++ ) {

				const v = Math.fround( _invBind.elements[ k ] );
				invBinds[ i * 16 + k ] = v;
				hash += v + ',';

			}

		}

		if ( node.skinKey !== hash ) {

			node.skinKey = hash;
			update.skins.push( [ node.handle, boneHandles ] );
			update.pushSkin( invBinds );

		}

	}

	_light( light, view, update ) {

		if ( light.isAmbientLight === true ) {

			view.ambient.add( _color.copy( light.color ).multiplyScalar( light.intensity ) );
			return;

		}

		if ( light.isHemisphereLight === true ) {

			view.hemiSky.add( _color.copy( light.color ).multiplyScalar( light.intensity ) );
			view.hemiGround.add( _color.copy( light.groundColor ).multiplyScalar( light.intensity ) );
			_position.setFromMatrixPosition( light.matrixWorld );
			if ( _position.lengthSq() > 1e-6 ) _position.normalize();
			else _position.set( 0, 1, 0 );
			view.hemiUp.addScaledVector( _position, light.intensity );
			view.hemiWeight += light.intensity;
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

	_describeView( scene, camera, view, update, targetHandle ) {

		const offscreen = targetHandle !== null;
		const totalWidth = offscreen ? this._renderTarget.width : this._width;
		const totalHeight = offscreen ? this._renderTarget.height : this._height;

		let vx = offscreen ? 0 : this._viewport.x;
		let vy = offscreen ? 0 : this._viewport.y;
		let vw = offscreen ? totalWidth : this._viewport.z;
		let vh = offscreen ? totalHeight : this._viewport.w;

		if ( ! offscreen && this._scissorTest === true ) {

			const x0 = Math.max( vx, this._scissor.x );
			const y0 = Math.max( vy, this._scissor.y );
			const x1 = Math.min( vx + vw, this._scissor.x + this._scissor.z );
			const y1 = Math.min( vy + vh, this._scissor.y + this._scissor.w );
			vx = x0; vy = y0;
			vw = Math.max( 0, x1 - x0 );
			vh = Math.max( 0, y1 - y0 );

		}

		const left = vx;
		const top = totalHeight - vy - vh;
		const partial = ! offscreen && ( left > 0 || top > 0 || vw < globalThis.innerWidth || vh < globalThis.innerHeight );
		const background = scene.isScene === true ? scene.background : null;
		const envTexture = scene.isScene === true && scene.environment !== null
			? this._resources.texture( scene.environment )
			: null;
		const skyTexture = background !== null && background.isTexture === true
			? this._resources.texture( background )
			: null;

		let clear = null;

		if ( background !== null && background.isColor === true ) {

			clear = [ background.r, background.g, background.b, 1 ];

		} else if ( offscreen || view.order === 0 || this._clearNext === true || ( this.autoClear === true && this.autoClearColor === true ) ) {

			clear = [ this._clearColor.r, this._clearColor.g, this._clearColor.b, this._clearAlpha ];

		}

		if ( ! offscreen && view.order > 0 && partial ) clear = null;

		const environment = envTexture !== null ? {
			texture: envTexture,
			intensity: scene.environmentIntensity ?? 1,
			rotation: eulerToQuat( scene.environmentRotation )
		} : null;

		const skybox = skyTexture !== null ? {
			texture: skyTexture,
			intensity: scene.backgroundIntensity ?? 1,
			rotation: eulerToQuat( scene.backgroundRotation )
		} : null;

		let hemisphere = null;
		if ( view.hemiWeight > 0 ) {

			if ( environment === null ) {

				const up = view.hemiUp.lengthSq() > 1e-6 ? view.hemiUp.normalize() : view.hemiUp.set( 0, 1, 0 );
				hemisphere = {
					sky: [ view.hemiSky.r, view.hemiSky.g, view.hemiSky.b ],
					ground: [ view.hemiGround.r, view.hemiGround.g, view.hemiGround.b ],
					up: [ up.x, up.y, up.z ]
				};

			} else {

				// Fold hemisphere average into ambient when a dedicated environment map occupies the camera IBL slot.
				view.ambient.add( _color.copy( view.hemiSky ).add( view.hemiGround ).multiplyScalar( 0.5 ) );

			}

		}

		const description = {
			order: view.order,
			viewport: [ left, top, vw, vh ],
			clear,
			projection: projectionOf( camera ),
			toneMapping: TONE_MAPPINGS[ this.toneMapping ] ?? 'none',
			exposure: this.toneMappingExposure,
			ambient: [ view.ambient.r, view.ambient.g, view.ambient.b ],
			fog: scene.isScene === true ? fogOf( scene.fog ) : null,
			antialias: this._antialias,
			shadowFiltering: SHADOW_FILTERS[ this.shadowMap.type ] ?? 'gaussian',
			target: targetHandle,
			environment,
			skybox,
			hemisphere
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

			for ( const [ camera, targets ] of cameras ) {

				for ( const [ target, view ] of targets ) {

					if ( this._rendered.has( view ) ) continue;

					this._destroyView( view );
					targets.delete( target );

				}

				if ( targets.size === 0 ) cameras.delete( camera );

			}

			if ( cameras.size === 0 ) this._views.delete( scene );

		}

		this._rendered.clear();
		this._offscreenCount = 0;
		this._windowCount = 0;

	}

	_destroyView( view ) {

		for ( const entry of view.objects.values() ) {

			for ( const node of entry.nodes ) this._host.destroy( node.handle );

		}

		this._host.destroy( view.handle );

	}

}

/**
 * The changes to one view, sent to Bevy as JSON and an array of floats:
 * matrices (16 each), then instanced matrices/colors, then skin inverse bindposes.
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
		this.skins = [];
		this.morphs = [];
		this.removed = [];
		this._length = 0;
		this._instanceArrays = [];
		this._skinArrays = [];

		return this;

	}

	isEmpty() {

		return this.view === null && this.meshes.length === 0 && this.lights.length === 0 &&
			this.matrices.length === 0 && this.instances.length === 0 && this.skins.length === 0 &&
			this.morphs.length === 0 && this.removed.length === 0;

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

	pushInstances( array ) {

		this._instanceArrays.push( array );

	}

	pushSkin( array ) {

		this._skinArrays.push( array );

	}

	floats() {

		for ( const array of this._instanceArrays ) this.push( array );
		for ( const array of this._skinArrays ) this.push( array );
		this._instanceArrays.length = 0;
		this._skinArrays.length = 0;

		return this._floats.subarray( 0, this._length );

	}

	toJSON() {

		const { view, meshes, lights, matrices, instances, skins, morphs, removed } = this;

		return { view, meshes, lights, matrices, instances, skins, morphs, removed };

	}

}

function createNode() {

	return {
		handle: allocateHandle(),
		matrix: new Float32Array( 16 ).fill( NaN ),
		state: '',
		instanceCount: - 1,
		instanceMatrixVersion: - 1,
		instanceColorVersion: - 1,
		hasInstanceColor: false,
		skinKey: '',
		morphKey: ''
	};

}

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
	const countChanged = node.instanceCount !== count;
	const sendMatrices = countChanged || node.instanceMatrixVersion !== instanceMatrix.version;
	const hasColor = instanceColor !== null;
	let colorMode = 0;

	if ( hasColor ) {

		if ( countChanged || ! node.hasInstanceColor || node.instanceColorVersion !== instanceColor.version ) {

			colorMode = 1;

		}

	} else if ( node.hasInstanceColor ) {

		colorMode = 2;

	}

	if ( ! sendMatrices && colorMode === 0 ) return;

	node.instanceCount = count;
	node.instanceMatrixVersion = instanceMatrix.version;
	node.hasInstanceColor = hasColor;
	node.instanceColorVersion = hasColor ? instanceColor.version : - 1;

	update.instances.push( [ node.handle, count, sendMatrices, colorMode ] );
	if ( sendMatrices ) update.pushInstances( instanceMatrix.array.subarray( 0, count * 16 ) );
	if ( colorMode === 1 ) update.pushInstances( instanceColor.array.subarray( 0, count * 3 ) );

}

function sendMorphs( update, node, influences ) {

	const key = influences.join( ',' );
	if ( node.morphKey === key ) return;
	node.morphKey = key;
	update.morphs.push( [ node.handle, influences.map( Number ) ] );

}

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
	const bias = light.shadow?.bias ?? 0;
	const normalBias = light.shadow?.normalBias ?? 0;

	if ( light.isDirectionalLight === true ) return { directional: { color, intensity, shadow, bias, normalBias } };
	if ( light.isPointLight === true ) return { point: { color, intensity, distance: light.distance, shadow, bias, normalBias } };
	if ( light.isSpotLight === true ) return { spot: { color, intensity, distance: light.distance, angle: light.angle, penumbra: light.penumbra, shadow, bias, normalBias } };
	if ( light.isRectAreaLight === true ) return { rect: { color, intensity, width: light.width, height: light.height } };

	return null;

}

function lightMatrix( light ) {

	if ( light.isRectAreaLight === true ) return light.matrixWorld;

	_position.setFromMatrixPosition( light.matrixWorld );
	_matrix.identity();

	if ( light.target !== undefined ) {

		if ( light.target.parent === null ) light.target.updateMatrixWorld();

		_target.setFromMatrixPosition( light.target.matrixWorld );
		_matrix.lookAt( _position, _target, light.up );

	}

	return _matrix.setPosition( _position );

}

function subViewOf( camera ) {

	const view = camera.view;
	if ( view === null || view === undefined || view.enabled !== true ) return null;

	return {
		fullWidth: Math.max( 1, Math.round( view.fullWidth ) ),
		fullHeight: Math.max( 1, Math.round( view.fullHeight ) ),
		offsetX: view.offsetX,
		offsetY: view.offsetY,
		width: Math.max( 1, Math.round( view.width ) ),
		height: Math.max( 1, Math.round( view.height ) )
	};

}

function projectionOf( camera ) {

	const { near, far, zoom } = camera;
	const subView = subViewOf( camera );

	if ( camera.isOrthographicCamera === true ) {

		const dx = ( camera.right - camera.left ) / ( 2 * zoom );
		const dy = ( camera.top - camera.bottom ) / ( 2 * zoom );
		const cx = ( camera.right + camera.left ) / 2;
		const cy = ( camera.top + camera.bottom ) / 2;

		return { orthographic: { left: cx - dx, right: cx + dx, top: cy + dy, bottom: cy - dy, near, far, subView } };

	}

	if ( camera.isPerspectiveCamera === true ) {

		const aspect = Number.isFinite( camera.aspect ) && camera.aspect > 0 ? camera.aspect : null;
		return { perspective: { fov: 2 * Math.atan( Math.tan( camera.fov * DEG2RAD / 2 ) / zoom ), near, far, aspect, subView } };

	}

	warnOnce( 'THREE.BevyRenderer: Only perspective and orthographic cameras are supported. Others are drawn as a 50° perspective camera.' );

	return { perspective: { fov: 50 * DEG2RAD, near: 0.1, far: 2000, aspect: null, subView: null } };

}

function fogOf( fog ) {

	if ( fog === null ) return null;

	const color = [ fog.color.r, fog.color.g, fog.color.b ];

	if ( fog.isFogExp2 === true ) return { exponential: { color, density: fog.density } };

	return { linear: { color, near: fog.near, far: fog.far } };

}

function eulerToQuat( euler ) {

	if ( euler === null || euler === undefined ) return [ 0, 0, 0, 1 ];

	_quaternion.setFromEuler( euler );
	return [ _quaternion.x, _quaternion.y, _quaternion.z, _quaternion.w ];

}

export { BevyRenderer };
