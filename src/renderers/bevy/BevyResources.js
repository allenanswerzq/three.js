import {
	AdditiveBlending,
	BackSide,
	DataUtils,
	DoubleSide,
	FloatType,
	HalfFloatType,
	MirroredRepeatWrapping,
	MultiplyBlending,
	NearestFilter,
	NoBlending,
	RGBFormat,
	RGBAFormat,
	RGFormat,
	RedFormat,
	RepeatWrapping,
	SRGBColorSpace,
	UnsignedByteType,
	warnOnce
} from '../../Three.Core.js';

const SIDES = { [ BackSide ]: 'back', [ DoubleSide ]: 'double' };
const WRAPS = { [ RepeatWrapping ]: 'repeat', [ MirroredRepeatWrapping ]: 'mirror' };
const CHANNELS = { [ RGBAFormat ]: 4, [ RGBFormat ]: 3, [ RGFormat ]: 2, [ RedFormat ]: 1 };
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
		this._renderTargets = new WeakMap();
		this._derived = new WeakMap();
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
	geometry( object, geometry, material, group, pointSize, drawRangeOverride = null ) {

		const { attributes, index } = geometry;
		const position = attributes.position;

		if ( position === undefined || position.count === 0 ) return null;

		const mode = modeOf( object, material );
		const count = index !== null ? index.count : position.count;
		let start = drawRangeOverride !== null ? drawRangeOverride.start : Math.max( geometry.drawRange.start, 0 );
		let end = drawRangeOverride !== null
			? Math.min( count, drawRangeOverride.start + drawRangeOverride.count )
			: Math.min( count, geometry.drawRange.start + geometry.drawRange.count );

		if ( group !== null ) {

			start = Math.max( start, group.start );
			end = Math.min( end, group.start + group.count );

		}

		if ( end <= start ) return null;

		const normal = mode === 'points' ? undefined : matching( attributes.normal, position );
		const uv = TOPOLOGIES[ mode ] === 'triangles' ? matching( attributes.uv, position ) : undefined;
		const uv1 = TOPOLOGIES[ mode ] === 'triangles' ? matching( attributes.uv1 ?? attributes.uv2, position ) : undefined;
		const tangent = TOPOLOGIES[ mode ] === 'triangles' ? matching( attributes.tangent, position ) : undefined;
		const color = material.vertexColors === true ? matching( attributes.color, position ) : undefined;
		const skinned = object.isSkinnedMesh === true && matching( attributes.skinIndex, position ) !== undefined && matching( attributes.skinWeight, position ) !== undefined;
		const skinIndex = skinned ? attributes.skinIndex : undefined;
		const skinWeight = skinned ? attributes.skinWeight : undefined;
		const morphPos = TOPOLOGIES[ mode ] === 'triangles' ? geometry.morphAttributes?.position : undefined;
		const morphCount = Array.isArray( morphPos ) ? morphPos.length : 0;
		const normalColors = material.isMeshNormalMaterial === true && mode !== 'points';
		const flat = material.flatShading === true && mode === 'triangles';
		const key = [
			mode, color !== undefined, normalColors, flat, skinned, morphCount,
			start, end, pointSize
		].join( ' ' );

		const record = this._record( this._geometries, geometry );
		const parts = record.parts ??= new Map();
		let part = parts.get( key );

		if ( part === undefined ) {

			part = { handle: this._allocate( record ), state: [] };
			parts.set( key, part );

		}

		const state = [
			index, versionOf( index ), position, versionOf( position ), normal, versionOf( normal ),
			uv, versionOf( uv ), uv1, versionOf( uv1 ), tangent, versionOf( tangent ),
			color, versionOf( color ), skinIndex, versionOf( skinIndex ), skinWeight, versionOf( skinWeight ),
			morphCount, morphCount > 0 ? versionOf( morphPos[ 0 ] ) : - 1, start, end, pointSize
		];

		if ( sameState( state, part.state ) === false ) {

			part.state = state;

			let posFloats = floats( position, 3 );
			let normFloats = normal !== undefined ? floats( normal, 3 ) : null;
			let uvFloats = uv !== undefined ? floats( uv, 2 ) : null;
			let uv1Floats = uv1 !== undefined ? floats( uv1, 2 ) : null;
			let tangentFloats = tangent !== undefined ? floats( tangent, 4 ) : null;
			let indices = indicesOf( geometry, mode, start, end );
			let colorFloats = color !== undefined ? floats( color, 4 ) : null;
			const jointInts = skinIndex !== undefined ? jointsOf( skinIndex ) : null;
			const weightFloats = skinWeight !== undefined ? weightsOf( skinWeight ) : null;
			const morphFloats = morphCount > 0 && ! flat
				? morphsOf( geometry, posFloats, normFloats )
				: null;

			if ( normalColors && colorFloats === null ) {

				if ( flat ) {

					const expanded = expandFlatNormals( posFloats, uvFloats, uv1Floats, indices );
					posFloats = expanded.positions;
					normFloats = expanded.normals;
					uvFloats = expanded.uvs;
					uv1Floats = expanded.uv1s;
					tangentFloats = null;
					indices = null;

				} else if ( normFloats === null ) {

					normFloats = computeSmoothNormals( posFloats, indices );

				}

				colorFloats = colorsOf( normFloats );

			}

			const description = {
				topology: TOPOLOGIES[ mode ],
				flat: flat && ! normalColors,
				pointSize,
				morphTargets: morphFloats !== null ? morphCount : 0
			};

			this._host.geometry(
				part.handle,
				JSON.stringify( description ),
				posFloats,
				normFloats,
				uvFloats,
				uv1Floats,
				tangentFloats,
				colorFloats,
				jointInts,
				weightFloats,
				morphFloats,
				indices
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

			const maps = this._materialMaps( material );
			const json = JSON.stringify( describeMaterial( material ) );
			const mapsKey = maps.join( ',' );

			if ( json !== record.json || mapsKey !== record.mapsKey ) {

				record.json = json;
				record.mapsKey = mapsKey;

				this._host.material( record.handle, json, maps );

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
		if ( texture._bevySource !== undefined ) return this.texture( texture._bevySource );
		if ( texture._bevyRenderTarget !== undefined ) return this.renderTarget( texture._bevyRenderTarget );

		const record = this._record( this._textures, texture );

		record.handle ??= this._allocate( record );

		const canvasVersion = texture.image?._canvasVersion ?? 0;
		const versionKey = `${ texture.version }:${ canvasVersion }`;

		if ( record.version !== versionKey ) {

			record.version = versionKey;

			const payload = extractTexture( texture );

			record.ready = payload !== null;

			if ( payload !== null ) {

				this._host.texture( record.handle, JSON.stringify( payload.description ), payload.bytes );

			} else {

				warnOnce( 'THREE.BevyRenderer: Unsupported texture image source skipped.' );

			}

		}

		return record.ready ? record.handle : null;

	}

	/**
	 * Allocates or updates a 2D offscreen `WebGLRenderTarget` texture in Bevy.
	 */
	renderTarget( target ) {

		if ( target === null || target === undefined ) return null;

		target.texture._bevyRenderTarget = target;

		const record = this._record( this._renderTargets, target );
		record.handle ??= this._allocate( record );

		const hdr = target.texture.type === FloatType || target.texture.type === HalfFloatType;
		const key = `${ target.width }x${ target.height }:${ hdr }:${ target.texture.magFilter === NearestFilter }`;

		if ( record.key !== key ) {

			record.key = key;
			const description = {
				kind: 'renderTarget',
				format: hdr ? 'rgba32f' : 'rgba8',
				mime: null,
				width: Math.max( 1, target.width ),
				height: Math.max( 1, target.height ),
				srgb: ! hdr && target.texture.colorSpace === SRGBColorSpace,
				flipY: false,
				wrapS: WRAPS[ target.texture.wrapS ] ?? 'clamp',
				wrapT: WRAPS[ target.texture.wrapT ] ?? 'clamp',
				nearest: target.texture.magFilter === NearestFilter
			};
			this._host.texture( record.handle, JSON.stringify( description ), null );

		}

		return record.handle;

	}

	_materialMaps( material ) {

		const physical = material.isMeshPhysicalMaterial === true;

		return [
			this._baseColorMap( material.map, material.alphaMap ),
			this.texture( material.emissiveMap ),
			this._metallicRoughnessMap( material.roughnessMap, material.metalnessMap ),
			this._normalMap( material.normalMap, material.normalScale ),
			this.texture( material.aoMap ),
			physical ? this.texture( material.clearcoatMap ) : null,
			physical ? this.texture( material.clearcoatRoughnessMap ) : null,
			physical ? this.texture( material.clearcoatNormalMap ) : null,
			physical ? this.texture( material.transmissionMap ) : null,
			physical ? this.texture( material.thicknessMap ) : null,
			physical ? this.texture( material.specularIntensityMap ) : null,
			physical ? this.texture( material.specularColorMap ) : null,
			physical ? this.texture( material.anisotropyMap ) : null,
			this.texture( material.displacementMap ?? material.bumpMap )
		];

	}

	_baseColorMap( map, alphaMap ) {

		if ( alphaMap === null || alphaMap === undefined ) return this.texture( map );

		const alphaPixels = cpuRgba8( alphaMap );
		if ( alphaPixels === null ) return this.texture( map );

		const owner = map ?? alphaMap;
		const mapPixels = map !== null && map !== undefined ? cpuRgba8( map ) : null;
		if ( map !== null && map !== undefined && mapPixels === null ) return this.texture( map );

		const width = mapPixels !== null ? mapPixels.width : alphaPixels.width;
		const height = mapPixels !== null ? mapPixels.height : alphaPixels.height;
		const key = `alpha:${ map?.id ?? - 1 }@${ map?.version ?? - 1 }:${ alphaMap.id }@${ alphaMap.version }`;

		return this._derivedTexture( owner, key, () => {

			const out = new Uint8Array( width * height * 4 );

			for ( let y = 0; y < height; y ++ ) {

				for ( let x = 0; x < width; x ++ ) {

					const u = ( x + 0.5 ) / width;
					const v = ( y + 0.5 ) / height;
					const aSample = sampleRgba8( alphaPixels, u, v );
					const idx = ( y * width + x ) * 4;

					if ( mapPixels !== null ) {

						const cSample = sampleRgba8( mapPixels, u, v );
						out[ idx ] = cSample[ 0 ];
						out[ idx + 1 ] = cSample[ 1 ];
						out[ idx + 2 ] = cSample[ 2 ];
						out[ idx + 3 ] = Math.round( ( cSample[ 3 ] * aSample[ 1 ] ) / 255 );

					} else {

						out[ idx ] = 255;
						out[ idx + 1 ] = 255;
						out[ idx + 2 ] = 255;
						out[ idx + 3 ] = aSample[ 1 ];

					}

				}

			}

			const ref = map ?? alphaMap;
			return {
				description: {
					kind: 'raw',
					format: 'rgba8',
					mime: null,
					width,
					height,
					srgb: map !== null && map !== undefined ? map.colorSpace === SRGBColorSpace : false,
					flipY: false,
					wrapS: WRAPS[ ref.wrapS ] ?? 'clamp',
					wrapT: WRAPS[ ref.wrapT ] ?? 'clamp',
					nearest: ref.magFilter === NearestFilter
				},
				bytes: out
			};

		} );

	}

	_metallicRoughnessMap( roughnessMap, metalnessMap ) {

		const hasRough = roughnessMap !== null && roughnessMap !== undefined;
		const hasMetal = metalnessMap !== null && metalnessMap !== undefined;

		if ( ! hasRough && ! hasMetal ) return null;
		if ( hasRough && hasMetal && roughnessMap === metalnessMap ) return this.texture( roughnessMap );

		const rPixels = hasRough ? cpuRgba8( roughnessMap ) : null;
		const mPixels = hasMetal ? cpuRgba8( metalnessMap ) : null;

		if ( ( hasRough && rPixels === null ) || ( hasMetal && mPixels === null ) ) {

			return this.texture( roughnessMap ?? metalnessMap );

		}

		const owner = roughnessMap ?? metalnessMap;
		const width = Math.max( rPixels?.width ?? 1, mPixels?.width ?? 1 );
		const height = Math.max( rPixels?.height ?? 1, mPixels?.height ?? 1 );
		const key = `mr:${ roughnessMap?.id ?? - 1 }@${ roughnessMap?.version ?? - 1 }:${ metalnessMap?.id ?? - 1 }@${ metalnessMap?.version ?? - 1 }`;

		return this._derivedTexture( owner, key, () => {

			const out = new Uint8Array( width * height * 4 );

			for ( let y = 0; y < height; y ++ ) {

				for ( let x = 0; x < width; x ++ ) {

					const u = ( x + 0.5 ) / width;
					const v = ( y + 0.5 ) / height;
					const roughG = rPixels !== null ? sampleRgba8( rPixels, u, v )[ 1 ] : 255;
					const metalB = mPixels !== null ? sampleRgba8( mPixels, u, v )[ 2 ] : 255;
					const idx = ( y * width + x ) * 4;
					out[ idx ] = 255;
					out[ idx + 1 ] = roughG;
					out[ idx + 2 ] = metalB;
					out[ idx + 3 ] = 255;

				}

			}

			return {
				description: {
					kind: 'raw',
					format: 'rgba8',
					mime: null,
					width,
					height,
					srgb: false,
					flipY: false,
					wrapS: WRAPS[ owner.wrapS ] ?? 'clamp',
					wrapT: WRAPS[ owner.wrapT ] ?? 'clamp',
					nearest: owner.magFilter === NearestFilter
				},
				bytes: out
			};

		} );

	}

	_normalMap( normalMap, normalScale ) {

		if ( normalMap === null || normalMap === undefined ) return null;

		const sx = normalScale?.x ?? 1;
		const sy = Math.abs( normalScale?.y ?? 1 );

		if ( Math.abs( sx - 1 ) <= 1e-4 && Math.abs( sy - 1 ) <= 1e-4 ) {

			return this.texture( normalMap );

		}

		const pixels = cpuRgba8( normalMap );
		if ( pixels === null ) return this.texture( normalMap );

		const key = `nm:${ normalMap.id }@${ normalMap.version }:${ sx.toFixed( 4 ) }:${ sy.toFixed( 4 ) }`;

		return this._derivedTexture( normalMap, key, () => {

			const { width, height, data } = pixels;
			const out = new Uint8Array( data.length );

			for ( let i = 0; i < data.length; i += 4 ) {

				let nx = ( data[ i ] / 255 * 2 - 1 ) * sx;
				let ny = ( data[ i + 1 ] / 255 * 2 - 1 ) * sy;
				let nz = data[ i + 2 ] / 255 * 2 - 1;
				const len = Math.hypot( nx, ny, nz ) || 1;
				nx /= len; ny /= len; nz /= len;
				out[ i ] = Math.round( ( nx * 0.5 + 0.5 ) * 255 );
				out[ i + 1 ] = Math.round( ( ny * 0.5 + 0.5 ) * 255 );
				out[ i + 2 ] = Math.round( ( nz * 0.5 + 0.5 ) * 255 );
				out[ i + 3 ] = 255;

			}

			return {
				description: {
					kind: 'raw',
					format: 'rgba8',
					mime: null,
					width,
					height,
					srgb: false,
					flipY: false,
					wrapS: WRAPS[ normalMap.wrapS ] ?? 'clamp',
					wrapT: WRAPS[ normalMap.wrapT ] ?? 'clamp',
					nearest: normalMap.magFilter === NearestFilter
				},
				bytes: out
			};

		} );

	}

	_derivedTexture( owner, key, build ) {

		const record = this._record( this._derived, owner );
		const map = record.derived ??= new Map();
		let entry = map.get( key );

		if ( entry === undefined ) {

			const handle = this._allocate( record );
			const { description, bytes } = build();
			this._host.texture( handle, JSON.stringify( description ), bytes );
			entry = handle;
			map.set( key, entry );

		}

		return entry;

	}

	/**
	 * Frees everything uploaded.
	 */
	dispose() {

		this._free( this._live );

		this._geometries = new WeakMap();
		this._materials = new WeakMap();
		this._textures = new WeakMap();
		this._renderTargets = new WeakMap();
		this._derived = new WeakMap();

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

		for ( const records of [ this._geometries, this._materials, this._textures, this._renderTargets, this._derived ] ) {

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

function jointsOf( attribute ) {

	const count = attribute.count;
	const values = new Uint32Array( count * 4 );

	for ( let i = 0; i < count; i ++ ) {

		for ( let c = 0; c < 4; c ++ ) {

			values[ i * 4 + c ] = c < attribute.itemSize ? Math.max( 0, Math.trunc( attribute.getComponent( i, c ) ) ) : 0;

		}

	}

	return values;

}

function weightsOf( attribute ) {

	const count = attribute.count;
	const values = new Float32Array( count * 4 );

	for ( let i = 0; i < count; i ++ ) {

		let w0 = attribute.itemSize > 0 ? attribute.getComponent( i, 0 ) : 0;
		let w1 = attribute.itemSize > 1 ? attribute.getComponent( i, 1 ) : 0;
		let w2 = attribute.itemSize > 2 ? attribute.getComponent( i, 2 ) : 0;
		let w3 = attribute.itemSize > 3 ? attribute.getComponent( i, 3 ) : 0;
		const sum = w0 + w1 + w2 + w3;
		if ( sum > 0 ) {

			w0 /= sum; w1 /= sum; w2 /= sum; w3 /= sum;

		} else {

			w0 = 1;

		}

		values[ i * 4 ] = w0;
		values[ i * 4 + 1 ] = w1;
		values[ i * 4 + 2 ] = w2;
		values[ i * 4 + 3 ] = w3;

	}

	return values;

}

// Target-major morph displacements: [dx, dy, dz, nx, ny, nz] per vertex per target.
function morphsOf( geometry, basePositions, baseNormals ) {

	const posTargets = geometry.morphAttributes.position;
	const normTargets = geometry.morphAttributes.normal;
	const relative = geometry.morphTargetsRelative === true;
	const vertexCount = basePositions.length / 3;
	const targetCount = posTargets.length;
	const out = new Float32Array( targetCount * vertexCount * 6 );

	for ( let t = 0; t < targetCount; t ++ ) {

		const pAttr = posTargets[ t ];
		const nAttr = Array.isArray( normTargets ) ? normTargets[ t ] : undefined;
		const targetOffset = t * vertexCount * 6;

		for ( let v = 0; v < vertexCount; v ++ ) {

			const dst = targetOffset + v * 6;
			const src = v * 3;

			if ( pAttr !== undefined && v < pAttr.count ) {

				const px = pAttr.getX( v ), py = pAttr.getY( v ), pz = pAttr.getZ( v );
				out[ dst ] = relative ? px : px - basePositions[ src ];
				out[ dst + 1 ] = relative ? py : py - basePositions[ src + 1 ];
				out[ dst + 2 ] = relative ? pz : pz - basePositions[ src + 2 ];

			}

			if ( nAttr !== undefined && v < nAttr.count ) {

				const nx = nAttr.getX( v ), ny = nAttr.getY( v ), nz = nAttr.getZ( v );
				out[ dst + 3 ] = relative || baseNormals === null ? nx : nx - baseNormals[ src ];
				out[ dst + 4 ] = relative || baseNormals === null ? ny : ny - baseNormals[ src + 1 ];
				out[ dst + 5 ] = relative || baseNormals === null ? nz : nz - baseNormals[ src + 2 ];

			}

		}

	}

	return out;

}

function srgbToLinear( c ) {

	return c <= 0.04045 ? c * 0.0773993808 : Math.pow( c * 0.9478672986 + 0.0521327014, 2.4 );

}

// MeshNormalMaterial's colors: normals packed into sRGB, as linear RGBA.
function colorsOf( normals ) {

	const count = normals.length / 3;
	const colors = new Float32Array( count * 4 );

	for ( let i = 0; i < count; i ++ ) {

		for ( let c = 0; c < 3; c ++ ) colors[ i * 4 + c ] = srgbToLinear( normals[ i * 3 + c ] * 0.5 + 0.5 );

		colors[ i * 4 + 3 ] = 1;

	}

	return colors;

}

function computeSmoothNormals( positions, indices ) {

	const normals = new Float32Array( positions.length );
	const triCount = indices !== null ? Math.floor( indices.length / 3 ) : Math.floor( positions.length / 9 );

	for ( let t = 0; t < triCount; t ++ ) {

		const ia = ( indices !== null ? indices[ t * 3 ] : t * 3 ) * 3;
		const ib = ( indices !== null ? indices[ t * 3 + 1 ] : t * 3 + 1 ) * 3;
		const ic = ( indices !== null ? indices[ t * 3 + 2 ] : t * 3 + 2 ) * 3;

		const abx = positions[ ib ] - positions[ ia ];
		const aby = positions[ ib + 1 ] - positions[ ia + 1 ];
		const abz = positions[ ib + 2 ] - positions[ ia + 2 ];
		const acx = positions[ ic ] - positions[ ia ];
		const acy = positions[ ic + 1 ] - positions[ ia + 1 ];
		const acz = positions[ ic + 2 ] - positions[ ia + 2 ];

		const nx = aby * acz - abz * acy;
		const ny = abz * acx - abx * acz;
		const nz = abx * acy - aby * acx;

		normals[ ia ] += nx; normals[ ia + 1 ] += ny; normals[ ia + 2 ] += nz;
		normals[ ib ] += nx; normals[ ib + 1 ] += ny; normals[ ib + 2 ] += nz;
		normals[ ic ] += nx; normals[ ic + 1 ] += ny; normals[ ic + 2 ] += nz;

	}

	for ( let i = 0; i < normals.length; i += 3 ) {

		const len = Math.hypot( normals[ i ], normals[ i + 1 ], normals[ i + 2 ] ) || 1;
		normals[ i ] /= len;
		normals[ i + 1 ] /= len;
		normals[ i + 2 ] /= len;

	}

	return normals;

}

function expandFlatNormals( positions, uvs, uv1s, indices ) {

	const triCount = indices !== null ? Math.floor( indices.length / 3 ) : Math.floor( positions.length / 9 );
	const vertCount = triCount * 3;
	const outPos = new Float32Array( vertCount * 3 );
	const outNorm = new Float32Array( vertCount * 3 );
	const outUv = uvs !== null ? new Float32Array( vertCount * 2 ) : null;
	const outUv1 = uv1s !== null ? new Float32Array( vertCount * 2 ) : null;

	for ( let t = 0; t < triCount; t ++ ) {

		const i0 = indices !== null ? indices[ t * 3 ] : t * 3;
		const i1 = indices !== null ? indices[ t * 3 + 1 ] : t * 3 + 1;
		const i2 = indices !== null ? indices[ t * 3 + 2 ] : t * 3 + 2;
		const verts = [ i0, i1, i2 ];

		const ax = positions[ i0 * 3 ], ay = positions[ i0 * 3 + 1 ], az = positions[ i0 * 3 + 2 ];
		const bx = positions[ i1 * 3 ], by = positions[ i1 * 3 + 1 ], bz = positions[ i1 * 3 + 2 ];
		const cx = positions[ i2 * 3 ], cy = positions[ i2 * 3 + 1 ], cz = positions[ i2 * 3 + 2 ];

		const abx = bx - ax, aby = by - ay, abz = bz - az;
		const acx = cx - ax, acy = cy - ay, acz = cz - az;
		let nx = aby * acz - abz * acy;
		let ny = abz * acx - abx * acz;
		let nz = abx * acy - aby * acx;
		const len = Math.hypot( nx, ny, nz ) || 1;
		nx /= len; ny /= len; nz /= len;

		for ( let k = 0; k < 3; k ++ ) {

			const src = verts[ k ];
			const dst = t * 3 + k;
			outPos[ dst * 3 ] = positions[ src * 3 ];
			outPos[ dst * 3 + 1 ] = positions[ src * 3 + 1 ];
			outPos[ dst * 3 + 2 ] = positions[ src * 3 + 2 ];
			outNorm[ dst * 3 ] = nx;
			outNorm[ dst * 3 + 1 ] = ny;
			outNorm[ dst * 3 + 2 ] = nz;

			if ( outUv !== null ) {

				outUv[ dst * 2 ] = uvs[ src * 2 ];
				outUv[ dst * 2 + 1 ] = uvs[ src * 2 + 1 ];

			}

			if ( outUv1 !== null ) {

				outUv1[ dst * 2 ] = uv1s[ src * 2 ];
				outUv1[ dst * 2 + 1 ] = uv1s[ src * 2 + 1 ];

			}

		}

	}

	return { positions: outPos, normals: outNorm, uvs: outUv, uv1s: outUv1 };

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

	if ( index !== null ) {

		if ( index.isInterleavedBufferAttribute === true ) {

			for ( let i = start; i < end; i ++ ) indices[ i - start ] = index.getX( i );

		} else {

			indices.set( index.array.subarray( start, end ) );

		}

	} else {

		for ( let i = start; i < end; i ++ ) indices[ i - start ] = i;

	}

	if ( loop === 1 ) indices[ end - start ] = indices[ 0 ];

	return indices;

}

function describeMaterial( material ) {

	const physical = material.isMeshPhysicalMaterial === true;
	const color = material.color ?? uniformColor( material ) ?? WHITE;
	const emissive = material.emissive;
	const intensity = material.emissiveIntensity ?? 1;
	const [ unlit, roughness, metalness ] = surfaceOf( material );
	const specularColor = physical && material.specularColor !== undefined ? material.specularColor : WHITE;
	const attenuationColor = physical && material.attenuationColor !== undefined ? material.attenuationColor : WHITE;
	const attenuationDistance = physical && Number.isFinite( material.attenuationDistance ) && material.attenuationDistance > 0
		? material.attenuationDistance
		: null;
	const parallaxDepthScale = material.displacementMap !== null && material.displacementMap !== undefined
		? Math.abs( material.displacementScale ?? 0.1 ) * 0.1
		: ( material.bumpMap !== null && material.bumpMap !== undefined ? Math.abs( material.bumpScale ?? 1 ) * 0.02 : 0 );
	const primaryTex = material.map ?? material.normalMap ?? material.roughnessMap ?? material.metalnessMap ?? material.emissiveMap ?? material.aoMap ?? material.alphaMap ?? material.bumpMap;
	const textures = [
		material.map ?? material.alphaMap,
		material.emissiveMap,
		material.roughnessMap ?? material.metalnessMap,
		material.normalMap,
		material.aoMap,
		physical ? material.clearcoatMap : null,
		physical ? material.clearcoatRoughnessMap : null,
		physical ? material.clearcoatNormalMap : null,
		physical ? material.transmissionMap : null,
		physical ? material.thicknessMap : null,
		physical ? material.specularIntensityMap : null,
		physical ? material.specularColorMap : null,
		physical ? material.anisotropyMap : null,
		material.displacementMap ?? material.bumpMap
	];

	return {
		unlit,
		color: [ color.r, color.g, color.b, material.opacity ],
		emissive: emissive !== undefined ? [ emissive.r * intensity, emissive.g * intensity, emissive.b * intensity ] : [ 0, 0, 0 ],
		roughness,
		metalness,
		reflectance: physical ? ( material.specularIntensity ?? 1 ) * 0.5 : 0.5,
		specularTint: [ specularColor.r, specularColor.g, specularColor.b ],
		side: SIDES[ material.side ] ?? 'front',
		alpha: alphaOf( material ),
		fog: material.fog === true,
		depthBias: material.polygonOffset === true ? - ( material.polygonOffsetFactor + material.polygonOffsetUnits ) : 0,
		flipNormalMapY: ( material.normalScale?.y ?? 1 ) < 0,
		clearcoat: physical ? material.clearcoat : 0,
		clearcoatRoughness: physical ? material.clearcoatRoughness : 0,
		transmission: physical ? material.transmission : 0,
		thickness: physical ? material.thickness : 0,
		ior: physical ? material.ior : 1.5,
		dispersion: physical ? ( material.dispersion ?? 0 ) : 0,
		attenuationDistance,
		attenuationColor: [ attenuationColor.r, attenuationColor.g, attenuationColor.b ],
		anisotropyStrength: physical ? ( material.anisotropy ?? 0 ) : 0,
		anisotropyRotation: physical ? ( material.anisotropyRotation ?? 0 ) : 0,
		parallaxDepthScale,
		uvTransform: uvTransformOf( primaryTex ),
		channels: textures.map( ( tex ) => tex?.channel === 1 ? 1 : 0 )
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

		const value = material.uniforms[ name ]?.value;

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

function extractTexture( texture ) {

	if ( texture.isCompressedTexture === true ) return null;

	const srgb = texture.colorSpace === SRGBColorSpace;
	const wrapS = WRAPS[ texture.wrapS ] ?? 'clamp';
	const wrapT = WRAPS[ texture.wrapT ] ?? 'clamp';
	const nearest = texture.magFilter === NearestFilter;

	if ( texture.isCubeTexture === true || ( Array.isArray( texture.image ) && texture.image.length === 6 ) ) {

		return extractCubemap( texture, srgb, wrapS, wrapT, nearest );

	}

	const image = texture.image;
	if ( image === null || image === undefined ) return null;

	// Encoded image bytes loaded by BevyImage (PNG, JPEG, WebP, HDR).
	if ( image._encodedBytes instanceof Uint8Array && image._encodedBytes.length > 0 ) {

		return {
			description: {
				kind: 'encoded',
				format: 'rgba8',
				mime: image._mimeType ?? null,
				width: Math.max( 1, image.naturalWidth || image.width || 1 ),
				height: Math.max( 1, image.naturalHeight || image.height || 1 ),
				srgb,
				flipY: texture.flipY,
				wrapS,
				wrapT,
				nearest
			},
			bytes: image._encodedBytes
		};

	}

	// 2D canvas pixels from BevyCanvas.
	if ( image._pixels instanceof Uint8ClampedArray && image.width > 0 && image.height > 0 ) {

		return {
			description: {
				kind: 'raw',
				format: 'rgba8',
				mime: null,
				width: image.width,
				height: image.height,
				srgb,
				flipY: texture.flipY,
				wrapS,
				wrapT,
				nearest
			},
			bytes: new Uint8Array( image._pixels.buffer, image._pixels.byteOffset, image.width * image.height * 4 )
		};

	}

	if ( ArrayBuffer.isView( image.data ) === false || image.depth > 1 ) return null;

	const { data, width, height } = image;
	const channels = CHANNELS[ texture.format ];
	const count = width * height;

	if ( channels === undefined || width <= 0 || height <= 0 || data.length < count * channels ) return null;

	if ( texture.type === FloatType || texture.type === HalfFloatType ) {

		const floatsOut = readRgbaFloats( data, count, channels, texture.type );
		if ( floatsOut === null ) return null;

		return {
			description: {
				kind: 'raw',
				format: 'rgba32f',
				mime: null,
				width,
				height,
				srgb: false,
				flipY: texture.flipY,
				wrapS,
				wrapT,
				nearest
			},
			bytes: new Uint8Array( floatsOut.buffer, floatsOut.byteOffset, floatsOut.byteLength )
		};

	}

	if ( texture.type !== UnsignedByteType ) return null;

	const bytes = channels === 4
		? new Uint8Array( data.buffer, data.byteOffset, count * 4 )
		: expandRgba8( data, count, channels );

	return {
		description: {
			kind: 'raw',
			format: 'rgba8',
			mime: null,
			width,
			height,
			srgb,
			flipY: texture.flipY,
			wrapS,
			wrapT,
			nearest
		},
		bytes
	};

}

function extractCubemap( texture, srgb, wrapS, wrapT, nearest ) {

	const faces = texture.image;
	if ( ! Array.isArray( faces ) || faces.length !== 6 ) return null;

	const first = faces[ 0 ];
	if ( first === null || first === undefined ) return null;
	const size = first.width || first.naturalWidth || 0;
	if ( size <= 0 || ( first.height || first.naturalHeight || 0 ) !== size ) return null;

	const isFloat = texture.type === FloatType || texture.type === HalfFloatType;
	const facePixels = size * size;

	if ( isFloat ) {

		const channels = CHANNELS[ texture.format ];
		if ( channels === undefined ) return null;
		const out = new Float32Array( facePixels * 6 * 4 );

		for ( let f = 0; f < 6; f ++ ) {

			const face = faces[ f ];
			if ( ! face || ! ArrayBuffer.isView( face.data ) || face.width !== size || face.height !== size ) return null;
			const rgba = readRgbaFloats( face.data, facePixels, channels, texture.type );
			if ( rgba === null ) return null;
			out.set( rgba, f * facePixels * 4 );

		}

		return {
			description: {
				kind: 'cubemap',
				format: 'rgba32f',
				mime: null,
				width: size,
				height: size,
				srgb: false,
				flipY: false,
				wrapS,
				wrapT,
				nearest
			},
			bytes: new Uint8Array( out.buffer )
		};

	}

	const out = new Uint8Array( facePixels * 6 * 4 );

	for ( let f = 0; f < 6; f ++ ) {

		const face = faces[ f ];
		if ( ! face ) return null;

		if ( face._pixels instanceof Uint8ClampedArray && face.width === size && face.height === size ) {

			out.set( face._pixels.subarray( 0, facePixels * 4 ), f * facePixels * 4 );

		} else if ( ArrayBuffer.isView( face.data ) && face.width === size && face.height === size ) {

			const channels = CHANNELS[ texture.format ] ?? 4;
			const bytes = channels === 4 ? face.data.subarray( 0, facePixels * 4 ) : expandRgba8( face.data, facePixels, channels );
			out.set( bytes, f * facePixels * 4 );

		} else {

			return null;

		}

	}

	return {
		description: {
			kind: 'cubemap',
			format: 'rgba8',
			mime: null,
			width: size,
			height: size,
			srgb,
			flipY: false,
			wrapS,
			wrapT,
			nearest
		},
		bytes: out
	};

}

function expandRgba8( data, count, channels ) {

	const out = new Uint8Array( count * 4 );

	for ( let i = 0; i < count; i ++ ) {

		for ( let c = 0; c < 4; c ++ ) {

			out[ i * 4 + c ] = c < channels ? data[ i * channels + c ] : ( c === 3 ? 255 : 0 );

		}

	}

	return out;

}

function readRgbaFloats( data, count, channels, type ) {

	if ( type === FloatType && channels === 4 && data instanceof Float32Array ) {

		return data.subarray( 0, count * 4 );

	}

	const read = type === HalfFloatType ? ( v ) => DataUtils.fromHalfFloat( v ) : ( v ) => v;
	const out = new Float32Array( count * 4 );

	for ( let i = 0; i < count; i ++ ) {

		for ( let c = 0; c < 4; c ++ ) {

			out[ i * 4 + c ] = c < channels ? read( data[ i * channels + c ] ) : ( c === 3 ? 1 : 0 );

		}

	}

	return out;

}

// Reads a 2D texture's pixels in bottom-up (flipY-applied) RGBA8 order for channel packing.
function cpuRgba8( texture ) {

	if ( texture === null || texture === undefined ) return null;
	const image = texture.image;
	if ( image === null || image === undefined ) return null;

	let raw = null;
	const width = image.width ?? 0;
	const height = image.height ?? 0;
	if ( width <= 0 || height <= 0 ) return null;
	const count = width * height;

	if ( image._pixels instanceof Uint8ClampedArray ) {

		raw = new Uint8Array( image._pixels.buffer, image._pixels.byteOffset, count * 4 );

	} else if ( ArrayBuffer.isView( image.data ) ) {

		const channels = CHANNELS[ texture.format ];
		if ( channels === undefined || image.data.length < count * channels ) return null;

		if ( texture.type === UnsignedByteType ) {

			raw = channels === 4
				? new Uint8Array( image.data.buffer, image.data.byteOffset, count * 4 )
				: expandRgba8( image.data, count, channels );

		} else if ( texture.type === FloatType || texture.type === HalfFloatType ) {

			const floatsData = readRgbaFloats( image.data, count, channels, texture.type );
			if ( floatsData === null ) return null;
			raw = new Uint8Array( count * 4 );
			for ( let i = 0; i < floatsData.length; i ++ ) {

				raw[ i ] = Math.max( 0, Math.min( 255, Math.round( floatsData[ i ] * 255 ) ) );

			}

		}

	}

	if ( raw === null ) return null;

	if ( ! texture.flipY ) return { width, height, data: raw };

	const flipped = new Uint8Array( raw.length );
	const rowBytes = width * 4;

	for ( let y = 0; y < height; y ++ ) {

		const src = ( height - 1 - y ) * rowBytes;
		flipped.set( raw.subarray( src, src + rowBytes ), y * rowBytes );

	}

	return { width, height, data: flipped };

}

function sampleRgba8( { width, height, data }, u, v ) {

	const x = Math.min( width - 1, Math.max( 0, Math.floor( u * width ) ) );
	const y = Math.min( height - 1, Math.max( 0, Math.floor( v * height ) ) );
	const i = ( y * width + x ) * 4;

	return [ data[ i ], data[ i + 1 ], data[ i + 2 ], data[ i + 3 ] ];

}

export { BevyResources, allocateHandle };
