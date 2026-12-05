import {
	AdditiveBlending,
	BackSide,
	DoubleSide,
	FloatType,
	HalfFloatType,
	MirroredRepeatWrapping,
	MultiplyBlending,
	NearestFilter,
	NoBlending,
	RGBAFormat,
	RGFormat,
	RedFormat,
	RepeatWrapping,
	SRGBColorSpace,
	UnsignedByteType
} from '../../constants.js';
import { fromHalfFloat } from '../../extras/DataUtils.js';
import { SRGBToLinear } from '../../math/ColorManagement.js';
import { warnOnce } from '../../utils.js';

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

	if ( attribute === undefined || attribute === null ) return - 1;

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

export { BevyResources, allocateHandle };
