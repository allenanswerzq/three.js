/**
 * @license
 * Copyright 2010-2026 Three.js Authors
 * SPDX-License-Identifier: MIT
 */
import { WebGLRenderTarget, CubeTexture, Vector3, LinearFilter, RGBAFormat, FloatType, EquirectangularReflectionMapping, DataTexture, Matrix4, Color, Matrix3, Box3, FrontSide, BackSide, DoubleSide, warnOnce, HalfFloatType, SRGBColorSpace, NormalBlending, UnsignedByteType, NearestFilter, MirroredRepeatWrapping, RepeatWrapping, NoBlending, AdditiveBlending, CustomBlending, SubtractiveBlending, MultiplyBlending, RedFormat, RGFormat, RGBFormat, OneMinusConstantAlphaFactor, ConstantAlphaFactor, OneMinusConstantColorFactor, ConstantColorFactor, SrcAlphaSaturateFactor, OneMinusDstAlphaFactor, DstAlphaFactor, OneMinusDstColorFactor, DstColorFactor, OneMinusSrcAlphaFactor, SrcAlphaFactor, OneMinusSrcColorFactor, SrcColorFactor, OneFactor, ZeroFactor, MaxEquation, MinEquation, ReverseSubtractEquation, SubtractEquation, AddEquation, DataUtils, LinearMipmapLinearFilter, LinearMipmapNearestFilter, NearestMipmapLinearFilter, NearestMipmapNearestFilter, MathUtils, WebGLCoordinateSystem, NoToneMapping, PCFShadowMap, Vector4, error, AlwaysStencilFunc, Quaternion, CubeReflectionMapping, CubeRefractionMapping, EquirectangularRefractionMapping, VSMShadowMap, PCFSoftShadowMap, BasicShadowMap, NeutralToneMapping, AgXToneMapping, ACESFilmicToneMapping, CineonToneMapping, ReinhardToneMapping, LinearToneMapping, warn, ColorManagement } from './three.core.js';
export * from './three.core.js';

const BAKE_WIDTH = 128;
const BAKE_HEIGHT = 64;

const _origin = /*@__PURE__*/ new Vector3();
const _color$1 = /*@__PURE__*/ new Color();
const _pos = /*@__PURE__*/ new Vector3();
const _target$1 = /*@__PURE__*/ new Vector3();
const _box = /*@__PURE__*/ new Box3();
const _worldMat = /*@__PURE__*/ new Matrix4();
const _invMat = /*@__PURE__*/ new Matrix4();
const _normalMat = /*@__PURE__*/ new Matrix3();

/**
 * Cube render target compatible with `WebGLCubeRenderTarget` and `CubeCamera`.
 */
class BevyCubeRenderTarget extends WebGLRenderTarget {

	constructor( size = 1, options = {} ) {

		super( size, size, options );

		this.isWebGLCubeRenderTarget = true;

		const image = { width: size, height: size, depth: 1 };
		this.texture = new CubeTexture( [ image, image, image, image, image, image ] );
		this._setTextureOptions( options );
		this.texture.isRenderTargetTexture = true;

	}

	fromEquirectangularTexture( renderer, texture ) {

		this.texture.type = texture.type;
		this.texture.colorSpace = texture.colorSpace;
		this.texture.generateMipmaps = texture.generateMipmaps;
		this.texture.minFilter = texture.minFilter;
		this.texture.magFilter = texture.magFilter;
		this.texture._bevySource = texture;
		this.texture.needsUpdate = true;

		return this;

	}

	clear() {}

}

/**
 * Generates HDR environment maps for Bevy's GPU image-based lighting pipeline.
 *
 * Equirectangular and cubemap inputs are forwarded directly to Bevy's GPU
 * `GeneratedEnvironmentMapLight` filter, while `fromScene()` ray-bakes
 * procedural studio scenes such as `RoomEnvironment` into an HDR equirectangular
 * float texture synchronously so scripts can dispose the temporary scene right away.
 */
class BevyPMREMGenerator {

	constructor( renderer ) {

		this._renderer = renderer;

	}

	fromScene( scene, sigma = 0, near = 0.1, far = 100 ) {

		const baked = bakeSceneEnvironment( scene, _origin.set( 0, 0, 0 ), near, far, sigma );

		return createPMREMTarget( baked );

	}

	fromEquirectangular( equirectangular ) {

		return createPMREMTarget( equirectangular );

	}

	fromCubemap( cubemap ) {

		return createPMREMTarget( cubemap );

	}

	compileCubemapShader() {}

	compileEquirectangularShader() {}

	dispose() {}

}

function createPMREMTarget( source ) {

	const target = new WebGLRenderTarget( BAKE_WIDTH, BAKE_HEIGHT, {
		type: FloatType,
		format: RGBAFormat,
		magFilter: LinearFilter,
		minFilter: LinearFilter
	} );

	target.texture.name = 'PMREM';
	target.texture.isPMREMTexture = true;
	target.texture.mapping = source?.mapping ?? EquirectangularReflectionMapping;
	target.texture._bevySource = source;
	target.texture.needsUpdate = true;

	return target;

}

/**
 * Ray-bakes `scene` from `origin` into an HDR equirectangular `DataTexture`.
 */
function bakeSceneEnvironment( scene, origin, near = 0.1, far = 100, sigma = 0 ) {

	scene.updateMatrixWorld( true );

	const items = [];
	const lights = [];
	const ambient = [ 0, 0, 0 ];
	const bg = scene.isScene === true && scene.background !== null && scene.background.isColor === true
		? [ scene.background.r, scene.background.g, scene.background.b ]
		: null;
	const triCache = new WeakMap();

	collectScene( scene, items, lights, ambient, triCache );

	const ox = origin.x, oy = origin.y, oz = origin.z;
	const data = new Float32Array( BAKE_WIDTH * BAKE_HEIGHT * 4 );
	const out = [ 0, 0, 0 ];

	for ( let y = 0; y < BAKE_HEIGHT; y ++ ) {

		const v = ( y + 0.5 ) / BAKE_HEIGHT;
		const lat = ( v - 0.5 ) * Math.PI;
		const cosLat = Math.cos( lat );
		const sinLat = Math.sin( lat );

		for ( let x = 0; x < BAKE_WIDTH; x ++ ) {

			const u = ( x + 0.5 ) / BAKE_WIDTH;
			const lon = ( u - 0.5 ) * Math.PI * 2;
			const dx = cosLat * Math.cos( lon );
			const dy = sinLat;
			const dz = cosLat * Math.sin( lon );

			traceRay( ox, oy, oz, dx, dy, dz, near, far, items, lights, ambient, bg, out );

			const offset = ( y * BAKE_WIDTH + x ) * 4;
			data[ offset ] = out[ 0 ];
			data[ offset + 1 ] = out[ 1 ];
			data[ offset + 2 ] = out[ 2 ];
			data[ offset + 3 ] = 1;

		}

	}

	if ( sigma > 0 ) blurEquirectangular( data, BAKE_WIDTH, BAKE_HEIGHT, sigma );

	const texture = new DataTexture( data, BAKE_WIDTH, BAKE_HEIGHT, RGBAFormat, FloatType );
	texture.mapping = EquirectangularReflectionMapping;
	texture.magFilter = LinearFilter;
	texture.minFilter = LinearFilter;
	texture.needsUpdate = true;

	return texture;

}

function collectScene( object, items, lights, ambient, triCache ) {

	if ( object.visible === false ) return;

	if ( object.isLight === true ) {

		if ( object.isAmbientLight === true ) {

			ambient[ 0 ] += object.color.r * object.intensity;
			ambient[ 1 ] += object.color.g * object.intensity;
			ambient[ 2 ] += object.color.b * object.intensity;

		} else if ( object.isHemisphereLight === true ) {

			lights.push( {
				kind: 0,
				sr: object.color.r * object.intensity,
				sg: object.color.g * object.intensity,
				sb: object.color.b * object.intensity,
				gr: object.groundColor.r * object.intensity,
				gg: object.groundColor.g * object.intensity,
				gb: object.groundColor.b * object.intensity
			} );

		} else if ( object.isDirectionalLight === true ) {

			_pos.setFromMatrixPosition( object.matrixWorld );
			if ( object.target !== undefined ) {

				_target$1.setFromMatrixPosition( object.target.matrixWorld );
				_pos.sub( _target$1 );

			}

			_pos.normalize();
			lights.push( {
				kind: 1,
				dx: _pos.x, dy: _pos.y, dz: _pos.z,
				r: object.color.r * object.intensity,
				g: object.color.g * object.intensity,
				b: object.color.b * object.intensity
			} );

		} else if ( object.isPointLight === true || object.isSpotLight === true ) {

			_pos.setFromMatrixPosition( object.matrixWorld );
			lights.push( {
				kind: 2,
				px: _pos.x, py: _pos.y, pz: _pos.z,
				r: object.color.r * object.intensity,
				g: object.color.g * object.intensity,
				b: object.color.b * object.intensity,
				distance: object.distance ?? 0,
				decay: object.decay ?? 2
			} );

		}

	} else if ( object.isMesh === true && object.geometry !== undefined && object.geometry.attributes.position !== undefined ) {

		const geometry = object.geometry;

		if ( geometry.boundingBox === null ) geometry.computeBoundingBox();

		const material = Array.isArray( object.material ) ? object.material[ 0 ] : object.material;

		if ( material !== undefined && material.visible !== false && geometry.boundingBox !== null ) {

			if ( object.isInstancedMesh === true ) {

				for ( let i = 0; i < object.count; i ++ ) {

					object.getMatrixAt( i, _worldMat );
					_worldMat.premultiply( object.matrixWorld );
					const tint = object.instanceColor !== null ? _color$1.fromBufferAttribute( object.instanceColor, i ) : null;
					pushItem( items, geometry, material, _worldMat, tint, triCache );

				}

			} else {

				pushItem( items, geometry, material, object.matrixWorld, null, triCache );

			}

		}

	}

	const children = object.children;

	for ( let i = 0, l = children.length; i < l; i ++ ) {

		collectScene( children[ i ], items, lights, ambient, triCache );

	}

}

function packTriangles( geometry, triCache ) {

	let packed = triCache.get( geometry );
	if ( packed !== undefined ) return packed;

	const pos = geometry.attributes.position;
	const index = geometry.index;
	const count = index !== null ? index.count : pos.count;
	const tris = Math.floor( count / 3 );
	packed = new Float32Array( tris * 12 );

	for ( let t = 0; t < tris; t ++ ) {

		const ia = index !== null ? index.getX( t * 3 ) : t * 3;
		const ib = index !== null ? index.getX( t * 3 + 1 ) : t * 3 + 1;
		const ic = index !== null ? index.getX( t * 3 + 2 ) : t * 3 + 2;

		const ax = pos.getX( ia ), ay = pos.getY( ia ), az = pos.getZ( ia );
		const e1x = pos.getX( ib ) - ax, e1y = pos.getY( ib ) - ay, e1z = pos.getZ( ib ) - az;
		const e2x = pos.getX( ic ) - ax, e2y = pos.getY( ic ) - ay, e2z = pos.getZ( ic ) - az;

		let nx = e1y * e2z - e1z * e2y;
		let ny = e1z * e2x - e1x * e2z;
		let nz = e1x * e2y - e1y * e2x;
		const len = Math.hypot( nx, ny, nz ) || 1;
		nx /= len; ny /= len; nz /= len;

		const o = t * 12;
		packed[ o ] = ax; packed[ o + 1 ] = ay; packed[ o + 2 ] = az;
		packed[ o + 3 ] = e1x; packed[ o + 4 ] = e1y; packed[ o + 5 ] = e1z;
		packed[ o + 6 ] = e2x; packed[ o + 7 ] = e2y; packed[ o + 8 ] = e2z;
		packed[ o + 9 ] = nx; packed[ o + 10 ] = ny; packed[ o + 11 ] = nz;

	}

	triCache.set( geometry, packed );
	return packed;

}

function pushItem( items, geometry, material, worldMatrix, tint, triCache ) {

	if ( Math.abs( worldMatrix.determinant() ) < 1e-12 ) return;

	const inv = _invMat.copy( worldMatrix ).invert().elements;
	const n = _normalMat.getNormalMatrix( worldMatrix ).elements;
	_box.copy( geometry.boundingBox ).applyMatrix4( worldMatrix );

	const baseR = ( material.color !== undefined ? material.color.r : 1 ) * ( tint !== null ? tint.r : 1 );
	const baseG = ( material.color !== undefined ? material.color.g : 1 ) * ( tint !== null ? tint.g : 1 );
	const baseB = ( material.color !== undefined ? material.color.b : 1 ) * ( tint !== null ? tint.b : 1 );
	const ei = material.emissiveIntensity ?? 1;
	const emR = material.emissive !== undefined ? material.emissive.r * ei : 0;
	const emG = material.emissive !== undefined ? material.emissive.g * ei : 0;
	const emB = material.emissive !== undefined ? material.emissive.b * ei : 0;
	const isBox = geometry.type === 'BoxGeometry';
	const p = isBox ? geometry.parameters : null;

	items.push( {
		isBox,
		hx: isBox ? ( p?.width ?? 1 ) * 0.5 : 0,
		hy: isBox ? ( p?.height ?? 1 ) * 0.5 : 0,
		hz: isBox ? ( p?.depth ?? 1 ) * 0.5 : 0,
		tris: isBox ? null : packTriangles( geometry, triCache ),
		side: material.side ?? FrontSide,
		unlit: material.isMeshBasicMaterial === true,
		baseR, baseG, baseB,
		emR, emG, emB,
		minX: _box.min.x, minY: _box.min.y, minZ: _box.min.z,
		maxX: _box.max.x, maxY: _box.max.y, maxZ: _box.max.z,
		// Column-major inverse world matrix elements (3x4 affine).
		m0: inv[ 0 ], m1: inv[ 1 ], m2: inv[ 2 ],
		m4: inv[ 4 ], m5: inv[ 5 ], m6: inv[ 6 ],
		m8: inv[ 8 ], m9: inv[ 9 ], m10: inv[ 10 ],
		m12: inv[ 12 ], m13: inv[ 13 ], m14: inv[ 14 ],
		// Column-major 3x3 normal matrix elements.
		n0: n[ 0 ], n1: n[ 1 ], n2: n[ 2 ],
		n3: n[ 3 ], n4: n[ 4 ], n5: n[ 5 ],
		n6: n[ 6 ], n7: n[ 7 ], n8: n[ 8 ]
	} );

}

function rayHitsAabb( ox, oy, oz, invDx, invDy, invDz, minX, minY, minZ, maxX, maxY, maxZ, maxDist ) {

	let t1 = ( minX - ox ) * invDx;
	let t2 = ( maxX - ox ) * invDx;
	let tmin = t1 < t2 ? t1 : t2;
	let tmax = t1 > t2 ? t1 : t2;

	t1 = ( minY - oy ) * invDy;
	t2 = ( maxY - oy ) * invDy;
	const tymin = t1 < t2 ? t1 : t2;
	const tymax = t1 > t2 ? t1 : t2;
	if ( tymin > tmin ) tmin = tymin;
	if ( tymax < tmax ) tmax = tymax;

	t1 = ( minZ - oz ) * invDz;
	t2 = ( maxZ - oz ) * invDz;
	const tzmin = t1 < t2 ? t1 : t2;
	const tzmax = t1 > t2 ? t1 : t2;
	if ( tzmin > tmin ) tmin = tzmin;
	if ( tzmax < tmax ) tmax = tzmax;

	return tmax >= 0 && tmin <= tmax && tmin < maxDist;

}

function traceRay( ox, oy, oz, dx, dy, dz, near, far, items, lights, ambient, bg, out ) {

	const invDx = dx !== 0 ? 1 / dx : 1e30;
	const invDy = dy !== 0 ? 1 / dy : 1e30;
	const invDz = dz !== 0 ? 1 / dz : 1e30;

	let bestDist = far;
	let bestItem = null;
	let bestNx = 0, bestNy = 1, bestNz = 0;

	for ( let i = 0, l = items.length; i < l; i ++ ) {

		const item = items[ i ];

		if ( ! rayHitsAabb( ox, oy, oz, invDx, invDy, invDz, item.minX, item.minY, item.minZ, item.maxX, item.maxY, item.maxZ, bestDist ) ) continue;

		// Transform ray to item's local space. Since world ray has unit direction,
		// local ray parameter t equals world distance directly.
		const lox = item.m0 * ox + item.m4 * oy + item.m8 * oz + item.m12;
		const loy = item.m1 * ox + item.m5 * oy + item.m9 * oz + item.m13;
		const loz = item.m2 * ox + item.m6 * oy + item.m10 * oz + item.m14;
		const ldx = item.m0 * dx + item.m4 * dy + item.m8 * dz;
		const ldy = item.m1 * dx + item.m5 * dy + item.m9 * dz;
		const ldz = item.m2 * dx + item.m6 * dy + item.m10 * dz;

		if ( item.isBox ) {

			const hx = item.hx, hy = item.hy, hz = item.hz;
			const ix = ldx !== 0 ? 1 / ldx : 1e30;
			const iy = ldy !== 0 ? 1 / ldy : 1e30;
			const iz = ldz !== 0 ? 1 / ldz : 1e30;

			let t0x = ( - hx - lox ) * ix;
			let t1x = ( hx - lox ) * ix;
			let sx = -1;
			if ( t0x > t1x ) { const tmp = t0x; t0x = t1x; t1x = tmp; sx = 1; }

			let t0y = ( - hy - loy ) * iy;
			let t1y = ( hy - loy ) * iy;
			let sy = -1;
			if ( t0y > t1y ) { const tmp = t0y; t0y = t1y; t1y = tmp; sy = 1; }

			let t0z = ( - hz - loz ) * iz;
			let t1z = ( hz - loz ) * iz;
			let sz = -1;
			if ( t0z > t1z ) { const tmp = t0z; t0z = t1z; t1z = tmp; sz = 1; }

			let tNear = t0x, nearAxis = 0;
			if ( t0y > tNear ) { tNear = t0y; nearAxis = 1; }
			if ( t0z > tNear ) { tNear = t0z; nearAxis = 2; }

			let tFar = t1x, farAxis = 0;
			if ( t1y < tFar ) { tFar = t1y; farAxis = 1; }
			if ( t1z < tFar ) { tFar = t1z; farAxis = 2; }

			if ( tNear > tFar ) continue;

			let t = -1, axis = 0, exit = false;
			if ( item.side === BackSide ) {

				t = tFar; axis = farAxis; exit = true;

			} else if ( item.side === FrontSide ) {

				t = tNear; axis = nearAxis;

			} else if ( tNear >= near ) {

				t = tNear; axis = nearAxis;

			} else {

				t = tFar; axis = farAxis; exit = true;

			}

			if ( t >= near && t < bestDist ) {

				let lnx = 0, lny = 0, lnz = 0;
				if ( axis === 0 ) lnx = exit ? - sx : sx;
				else if ( axis === 1 ) lny = exit ? - sy : sy;
				else lnz = exit ? - sz : sz;

				let wnx = item.n0 * lnx + item.n3 * lny + item.n6 * lnz;
				let wny = item.n1 * lnx + item.n4 * lny + item.n7 * lnz;
				let wnz = item.n2 * lnx + item.n5 * lny + item.n8 * lnz;
				const len = Math.hypot( wnx, wny, wnz ) || 1;
				wnx /= len; wny /= len; wnz /= len;
				if ( wnx * dx + wny * dy + wnz * dz > 0 ) { wnx = - wnx; wny = - wny; wnz = - wnz; }

				bestDist = t;
				bestItem = item;
				bestNx = wnx; bestNy = wny; bestNz = wnz;

			}

		} else {

			const tris = item.tris;
			const side = item.side;

			for ( let o = 0, len = tris.length; o < len; o += 12 ) {

				const ax = tris[ o ], ay = tris[ o + 1 ], az = tris[ o + 2 ];
				const e1x = tris[ o + 3 ], e1y = tris[ o + 4 ], e1z = tris[ o + 5 ];
				const e2x = tris[ o + 6 ], e2y = tris[ o + 7 ], e2z = tris[ o + 8 ];

				const px = ldy * e2z - ldz * e2y;
				const py = ldz * e2x - ldx * e2z;
				const pz = ldx * e2y - ldy * e2x;
				const det = e1x * px + e1y * py + e1z * pz;

				if ( side === FrontSide && det <= 1e-9 ) continue;
				if ( side === BackSide && det >= -1e-9 ) continue;
				if ( side === DoubleSide && Math.abs( det ) <= 1e-9 ) continue;

				const invDet = 1 / det;
				const tx = lox - ax, ty = loy - ay, tz = loz - az;
				const u = ( tx * px + ty * py + tz * pz ) * invDet;
				if ( u < 0 || u > 1 ) continue;

				const qx = ty * e1z - tz * e1y;
				const qy = tz * e1x - tx * e1z;
				const qz = tx * e1y - ty * e1x;
				const v = ( ldx * qx + ldy * qy + ldz * qz ) * invDet;
				if ( v < 0 || u + v > 1 ) continue;

				const t = ( e2x * qx + e2y * qy + e2z * qz ) * invDet;
				if ( t >= near && t < bestDist ) {

					const lnx = tris[ o + 9 ], lny = tris[ o + 10 ], lnz = tris[ o + 11 ];
					let wnx = item.n0 * lnx + item.n3 * lny + item.n6 * lnz;
					let wny = item.n1 * lnx + item.n4 * lny + item.n7 * lnz;
					let wnz = item.n2 * lnx + item.n5 * lny + item.n8 * lnz;
					const nLen = Math.hypot( wnx, wny, wnz ) || 1;
					wnx /= nLen; wny /= nLen; wnz /= nLen;
					if ( wnx * dx + wny * dy + wnz * dz > 0 ) { wnx = - wnx; wny = - wny; wnz = - wnz; }

					bestDist = t;
					bestItem = item;
					bestNx = wnx; bestNy = wny; bestNz = wnz;

				}

			}

		}

	}

	if ( bestItem === null ) {

		if ( bg !== null ) { out[ 0 ] = bg[ 0 ]; out[ 1 ] = bg[ 1 ]; out[ 2 ] = bg[ 2 ]; }
		else { out[ 0 ] = 0; out[ 1 ] = 0; out[ 2 ] = 0; }
		return;

	}

	if ( bestItem.unlit ) {

		out[ 0 ] = bestItem.baseR;
		out[ 1 ] = bestItem.baseG;
		out[ 2 ] = bestItem.baseB;
		return;

	}

	const hx = ox + dx * bestDist;
	const hy = oy + dy * bestDist;
	const hz = oz + dz * bestDist;
	let ir = ambient[ 0 ], ig = ambient[ 1 ], ib = ambient[ 2 ];

	for ( let i = 0, l = lights.length; i < l; i ++ ) {

		const light = lights[ i ];

		if ( light.kind === 0 ) {

			const w = 0.5 * bestNy + 0.5;
			ir += light.gr + ( light.sr - light.gr ) * w;
			ig += light.gg + ( light.sg - light.gg ) * w;
			ib += light.gb + ( light.sb - light.gb ) * w;

		} else if ( light.kind === 1 ) {

			const ndotl = bestNx * light.dx + bestNy * light.dy + bestNz * light.dz;
			if ( ndotl > 0 ) {

				ir += light.r * ndotl;
				ig += light.g * ndotl;
				ib += light.b * ndotl;

			}

		} else {

			const lx = light.px - hx, ly = light.py - hy, lz = light.pz - hz;
			const distSq = Math.max( 1e-4, lx * lx + ly * ly + lz * lz );
			const dist = Math.sqrt( distSq );
			const ndotl = ( bestNx * lx + bestNy * ly + bestNz * lz ) / dist;

			if ( ndotl > 0 ) {

				let atten = light.decay === 2 ? 1 / distSq : 1 / Math.pow( dist, light.decay );
				if ( light.distance > 0 ) {

					const r = dist / light.distance;
					const r4 = r * r * r * r;
					const ratio = r4 < 1 ? r4 : 1;
					const factor = 1 - ratio;
					atten *= factor * factor;

				}

				const scale = ndotl * atten;
				ir += light.r * scale;
				ig += light.g * scale;
				ib += light.b * scale;

			}

		}

	}

	const invPi = 1 / Math.PI;
	out[ 0 ] = bestItem.emR + bestItem.baseR * ir * invPi;
	out[ 1 ] = bestItem.emG + bestItem.baseG * ig * invPi;
	out[ 2 ] = bestItem.emB + bestItem.baseB * ib * invPi;

}

function blurEquirectangular( data, width, height, sigma ) {

	const radius = Math.min( 3, Math.max( 1, Math.round( sigma * width * 0.25 ) ) );
	const copy = new Float32Array( data );

	for ( let y = 0; y < height; y ++ ) {

		for ( let x = 0; x < width; x ++ ) {

			let r = 0, g = 0, b = 0, wSum = 0;

			for ( let dy = - radius; dy <= radius; dy ++ ) {

				const ny = Math.min( height - 1, Math.max( 0, y + dy ) );

				for ( let dx = - radius; dx <= radius; dx ++ ) {

					const nx = ( x + dx + width ) % width;
					const w = 1 / ( 1 + dx * dx + dy * dy );
					const idx = ( ny * width + nx ) * 4;
					r += copy[ idx ] * w;
					g += copy[ idx + 1 ] * w;
					b += copy[ idx + 2 ] * w;
					wSum += w;

				}

			}

			const out = ( y * width + x ) * 4;
			data[ out ] = r / wSum;
			data[ out + 1 ] = g / wSum;
			data[ out + 2 ] = b / wSum;

		}

	}

}

const SIDES = { [ BackSide ]: 'back', [ DoubleSide ]: 'double' };
const WRAPS = { [ RepeatWrapping ]: 'repeat', [ MirroredRepeatWrapping ]: 'mirror' };
const CHANNELS = { [ RGBAFormat ]: 4, [ RGBFormat ]: 3, [ RGFormat ]: 2, [ RedFormat ]: 1 };
const TOPOLOGIES = { triangles: 'triangles', wireframe: 'lines', lines: 'lines', lineStrip: 'lineStrip', lineLoop: 'lineStrip', points: 'points' };
const BLEND_FACTORS = {
	[ ZeroFactor ]: 'zero',
	[ OneFactor ]: 'one',
	[ SrcColorFactor ]: 'src',
	[ OneMinusSrcColorFactor ]: 'oneMinusSrc',
	[ SrcAlphaFactor ]: 'srcAlpha',
	[ OneMinusSrcAlphaFactor ]: 'oneMinusSrcAlpha',
	[ DstColorFactor ]: 'dst',
	[ OneMinusDstColorFactor ]: 'oneMinusDst',
	[ DstAlphaFactor ]: 'dstAlpha',
	[ OneMinusDstAlphaFactor ]: 'oneMinusDstAlpha',
	[ SrcAlphaSaturateFactor ]: 'srcAlphaSaturated',
	[ ConstantColorFactor ]: 'constant',
	[ OneMinusConstantColorFactor ]: 'oneMinusConstant',
	[ ConstantAlphaFactor ]: 'constant',
	[ OneMinusConstantAlphaFactor ]: 'oneMinusConstant'
};
const BLEND_OPS = {
	[ AddEquation ]: 'add',
	[ SubtractEquation ]: 'subtract',
	[ ReverseSubtractEquation ]: 'reverseSubtract',
	[ MinEquation ]: 'min',
	[ MaxEquation ]: 'max'
};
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
	geometry( object, geometry, material, group, pointSize, pointSizeAttenuation = true, drawRangeOverride = null ) {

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
		const flat = material.flatShading === true && mode === 'triangles';
			const needsTangents = Boolean(
				material.normalMap ||
				material.clearcoatNormalMap ||
				material.anisotropyMap ||
				material.displacementMap ||
				material.bumpMap
			);
		const key = [
				mode, color !== undefined, flat, needsTangents, skinned, morphCount,
			start, end, pointSize, pointSizeAttenuation
		].join( ' ' );

		const record = this._record( this._geometries, geometry );
		const parts = record.parts ??= new Map();
		let part = parts.get( key );

		if ( part !== undefined && part.stamp === this._stamp ) return part.handle;

		if ( part === undefined ) {

			part = { handle: this._allocate( record ), state: [], stamp: -1 };
			parts.set( key, part );

		}

		part.stamp = this._stamp;

		const state = [
			index, versionOf( index ), position, versionOf( position ), normal, versionOf( normal ),
			uv, versionOf( uv ), uv1, versionOf( uv1 ), tangent, versionOf( tangent ),
			color, versionOf( color ), skinIndex, versionOf( skinIndex ), skinWeight, versionOf( skinWeight ),
			morphCount, morphCount > 0 ? versionOf( morphPos[ 0 ] ) : -1, start, end, pointSize, pointSizeAttenuation
		];

		if ( sameState( state, part.state ) === false ) {

			part.state = state;

				const posFloats = floats( position, 3 );
				const normFloats = normal !== undefined ? floats( normal, 3 ) : null;
				const uvFloats = uv !== undefined ? floats( uv, 2 ) : null;
				const uv1Floats = uv1 !== undefined ? floats( uv1, 2 ) : null;
				const tangentFloats = tangent !== undefined ? floats( tangent, 4 ) : null;
				const indices = indicesOf( geometry, mode, start, end );
				const colorFloats = color !== undefined ? floats( color, 4 ) : null;
			const jointInts = skinIndex !== undefined ? jointsOf( skinIndex ) : null;
			const weightFloats = skinWeight !== undefined ? weightsOf( skinWeight ) : null;
			const morphFloats = morphCount > 0 && ! flat
				? morphsOf( geometry, posFloats, normFloats )
				: null;

			const description = {
				topology: TOPOLOGIES[ mode ],
					flat,
					needsTangents,
				pointSize,
				pointSizeAttenuation,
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
	material( material, globalClippingPlanes = null, localClippingEnabled = false ) {

		const record = this._record( this._materials, material );

		record.handle ??= this._allocate( record );

		if ( record.stamp !== this._stamp ) {

			record.stamp = this._stamp;

			if ( isWgslShaderMaterial( material ) ) {

				const textures = this._shaderTextures( material.uniforms );
				const json = JSON.stringify( describeShaderMaterial( material ) );
				const mapsKey = textures.join( ',' );

				if ( record.isWgsl !== true || json !== record.json || mapsKey !== record.mapsKey ) {

					record.isWgsl = true;
					record.json = json;
					record.mapsKey = mapsKey;

					this._host.shaderMaterial( record.handle, json, textures );

				}

			} else {

				const maps = this._materialMaps( material );
				const json = JSON.stringify( describeMaterial( material, globalClippingPlanes, localClippingEnabled ) );
				const mapsKey = maps.join( ',' );

				if ( record.isWgsl === true || json !== record.json || mapsKey !== record.mapsKey ) {

					record.isWgsl = false;
					record.json = json;
					record.mapsKey = mapsKey;

					this._host.material( record.handle, json, maps );

				}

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

		const canvasId = texture.image?._beeCanvasId ?? 0;
		const canvasKey = canvasId > 0
			? `c:${ canvasId }:${ texture.image.width }x${ texture.image.height }:${ texture.flipY }:${ texture.colorSpace }`
			: `v:${ texture.image?._canvasVersion ?? 0 }`;
		const mipCount = Array.isArray( texture.mipmaps ) ? texture.mipmaps.length : 0;
		const versionKey = `${ texture.version }:${ canvasKey }:${ texture.magFilter }:${ texture.minFilter }:${ texture.anisotropy }:${ texture.generateMipmaps }:${ texture.wrapS }:${ texture.wrapT }:${ mipCount }`;

		if ( record.version !== versionKey ) {

			record.version = versionKey;

			const payload = extractTexture( texture );

			record.ready = payload !== null;

			if ( payload !== null ) {

				this._host.texture( record.handle, JSON.stringify( payload.description ), payload.bytes );
					if ( typeof texture.onUpdate === 'function' ) texture.onUpdate( texture );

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
		const filters = filterProps( target.texture );
		const key = `${ target.width }x${ target.height }:${ hdr }:${ filters.nearest }:${ filters.minNearest }:${ filters.mipmapFilter }:${ target.texture.wrapS }:${ target.texture.wrapT }`;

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
				...filters,
				anisotropy: 1,
				mipLevels: 0,
				generateMipmaps: false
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

	_shaderTextures( uniforms ) {

		const slots = [ null, null, null, null ];
		if ( uniforms === null || uniforms === undefined ) return slots;

		const used = new Set();
		for ( let i = 0; i < 4; i ++ ) {

			const name = `tex${ i }`;
			const value = uniforms[ name ]?.value;
			if ( value !== null && value !== undefined && value.isTexture === true ) {

				slots[ i ] = this.texture( value );
				used.add( name );

			}

		}

		for ( const name in uniforms ) {

			if ( used.has( name ) ) continue;
			const value = uniforms[ name ]?.value;
			if ( value === null || value === undefined || value.isTexture !== true ) continue;
			const slot = slots.indexOf( null );
			if ( slot === -1 ) break;
			slots[ slot ] = this.texture( value );

		}

		return slots;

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
		const key = `alpha:${ map?.id ?? -1 }@${ map?.version ?? -1 }:${ alphaMap.id }@${ alphaMap.version }`;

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
					...filterProps( ref ),
					mipLevels: 0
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
		const key = `mr:${ roughnessMap?.id ?? -1 }@${ roughnessMap?.version ?? -1 }:${ metalnessMap?.id ?? -1 }@${ metalnessMap?.version ?? -1 }`;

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
					...filterProps( owner ),
					mipLevels: 0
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
					...filterProps( normalMap ),
					mipLevels: 0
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

function describeMaterial( material, globalClippingPlanes = null, localClippingEnabled = false ) {

	const physical = material.isMeshPhysicalMaterial === true;
	const color = material.color ?? uniformColor( material ) ?? WHITE;
	const emissive = material.emissive;
	const intensity = material.emissiveIntensity ?? 1;
	const [ unlit, roughness, metalness ] = surfaceOf( material );

	let reflectance = 0.5;
	let specularTint = [ 1, 1, 1 ];

	if ( material.isMeshLambertMaterial === true || material.isMeshToonMaterial === true ) {

		reflectance = 0;

	} else if ( material.isMeshPhongMaterial === true && material.specular !== undefined ) {

		const { r, g, b } = material.specular;
		const maxSpec = Math.max( r, g, b );
		reflectance = Math.min( 1, Math.sqrt( Math.max( 0, maxSpec ) / 0.16 ) );
		if ( maxSpec > 1e-6 ) {

			specularTint = [ r / maxSpec, g / maxSpec, b / maxSpec ];

		}

	} else if ( physical ) {

		reflectance = ( material.specularIntensity ?? 1 ) * 0.5;
		if ( material.specularColor !== undefined ) {

			specularTint = [ material.specularColor.r, material.specularColor.g, material.specularColor.b ];

		}

	}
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
		const uv0Tex = textures.find( ( tex ) => tex !== null && tex !== undefined && tex.channel !== 1 ) ?? primaryTex;
		const uv1Tex = textures.find( ( tex ) => tex !== null && tex !== undefined && tex.channel === 1 ) ?? null;
		const uvTransform = uvTransformOf( uv0Tex );
		const uv1Transform = uv1Tex !== null ? uvTransformOf( uv1Tex ) : uvTransform;
		const alpha = alphaOf( material );
	const clipping = clippingOf( material, globalClippingPlanes, localClippingEnabled );

	return {
		unlit,
		lambert: material.isMeshLambertMaterial === true,
			normalMaterial: material.isMeshNormalMaterial === true,
			premultipliedAlpha: material.premultipliedAlpha === true,
			keepAlpha: material.transparent === true || material.blending !== NormalBlending,
		color: [ color.r, color.g, color.b, material.opacity ],
		emissive: emissive !== undefined ? [ emissive.r * intensity, emissive.g * intensity, emissive.b * intensity ] : [ 0, 0, 0 ],
		roughness,
		metalness,
		reflectance,
		specularTint,
		side: SIDES[ material.side ] ?? 'front',
			alpha,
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
			sheen: physical ? ( material.sheen ?? 0 ) : 0,
			sheenRoughness: physical ? ( material.sheenRoughness ?? 1 ) : 0,
			sheenColor: physical && material.sheenColor !== undefined ? [ material.sheenColor.r, material.sheenColor.g, material.sheenColor.b ] : [ 0, 0, 0 ],
			uvTransform,
			uv1Transform,
		channels: textures.map( ( tex ) => tex?.channel === 1 ? 1 : 0 ),
			blend: blendOf( material, alpha ),
		clippingPlanes: clipping.clippingPlanes,
		clipUnionCount: clipping.clipUnionCount,
		clipGlobalCount: clipping.clipGlobalCount,
		clipShadows: clipping.clipShadows
	};

}

// Whether the material is unlit, and its roughness and metalness, from the
// lit materials' parameters.
function surfaceOf( material ) {

	if ( material.isMeshStandardMaterial === true ) return [ false, material.roughness, material.metalness ];

	if ( material.isMeshBasicMaterial === true && material.envMap !== null && material.envMap !== undefined ) {

		return [ false, 0, material.reflectivity ?? 1 ];

	}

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

function isWgslShaderMaterial( material ) {

	if ( material.isShaderMaterial !== true ) return false;
	if ( material.userData?.wgsl === true ) return true;
	return typeof material.fragmentShader === 'string' && /\bfn\s+fragment\s*\(/.test( material.fragmentShader );

}

function vertexWgslOf( material ) {

	if ( typeof material.userData?.vertexWgsl === 'string' && material.userData.vertexWgsl.trim().length > 0 ) {

		return material.userData.vertexWgsl;

	}

	if ( typeof material.vertexShader !== 'string' || material.vertexShader.trim().length === 0 ) return null;
	if ( /\bfn\s+vertex\s*\(/.test( material.vertexShader ) ) return material.vertexShader;
	if ( ! ( /\bvoid\s+main\s*\(/.test( material.vertexShader ) && /\bgl_Position\b/.test( material.vertexShader ) ) ) {

		return material.vertexShader;

	}

	return null;

}

function finiteNum( value ) {

	return typeof value === 'number' && Number.isFinite( value ) ? value : 0;

}

function toShaderVec4( value ) {

	if ( typeof value === 'number' ) return [ finiteNum( value ), 0, 0, 0 ];
	if ( typeof value === 'boolean' ) return [ value ? 1 : 0, 0, 0, 0 ];
	if ( value === null || value === undefined ) return null;
	if ( value.isColor === true ) return [ finiteNum( value.r ), finiteNum( value.g ), finiteNum( value.b ), 1 ];
	if ( value.isVector4 === true || value.isQuaternion === true ) return [ finiteNum( value.x ), finiteNum( value.y ), finiteNum( value.z ), finiteNum( value.w ) ];
	if ( value.isVector3 === true ) return [ finiteNum( value.x ), finiteNum( value.y ), finiteNum( value.z ), 0 ];
	if ( value.isVector2 === true ) return [ finiteNum( value.x ), finiteNum( value.y ), 0, 0 ];
	if ( Array.isArray( value ) || ArrayBuffer.isView( value ) ) {

		return [
			finiteNum( value[ 0 ] ),
			finiteNum( value[ 1 ] ),
			finiteNum( value[ 2 ] ),
			finiteNum( value[ 3 ] )
		];

	}

	return null;

}

function pushShaderArrayParams( out, list ) {

	if ( list.length === 0 || out.length >= 16 ) return;
	const isFlatNumbers = ArrayBuffer.isView( list ) || ( Array.isArray( list ) && list.every( ( item ) => typeof item === 'number' ) );
	if ( isFlatNumbers ) {

		for ( let i = 0; i < list.length && out.length < 16; i += 4 ) {

			out.push( [
				finiteNum( list[ i ] ),
				finiteNum( list[ i + 1 ] ),
				finiteNum( list[ i + 2 ] ),
				finiteNum( list[ i + 3 ] )
			] );

		}

	} else {

		for ( let i = 0; i < list.length && out.length < 16; i ++ ) {

			const vec = toShaderVec4( list[ i ] );
			if ( vec !== null ) out.push( vec );

		}

	}

}

function shaderParamsOf( uniforms ) {

	if ( uniforms === null || uniforms === undefined ) return [];

	const out = [];
	const explicit = uniforms.params?.value ?? uniforms.uParams?.value;
	if ( Array.isArray( explicit ) || ArrayBuffer.isView( explicit ) ) {

		pushShaderArrayParams( out, explicit );
		return out;

	}

	for ( const name in uniforms ) {

		if ( out.length >= 16 ) break;
		const value = uniforms[ name ]?.value;
		if ( value === null || value === undefined || value.isTexture === true ) continue;
		if ( Array.isArray( value ) || ArrayBuffer.isView( value ) ) {

			pushShaderArrayParams( out, value );

		} else {

			const vec = toShaderVec4( value );
			if ( vec !== null ) out.push( vec );

		}

	}

	return out;

}

function shaderAlphaOf( material ) {

	const premul = material.premultipliedAlpha === true;
	if ( material.blending === NoBlending ) {

		return material.alphaTest > 0
			? { alpha: { mask: material.alphaTest }, blend: null }
			: { alpha: 'opaque', blend: null };

	}

	if ( material.blending === AdditiveBlending ) {

		return premul
			? { alpha: 'blend', blend: blendOf( material, 'blend' ) }
			: { alpha: 'add', blend: null };

	}

	if (
		material.blending === CustomBlending ||
		material.blending === SubtractiveBlending ||
		material.blending === MultiplyBlending
	) {

		return { alpha: 'blend', blend: blendOf( material, 'blend' ) };

	}

	if ( material.alphaTest > 0 && material.transparent !== true ) {

		return { alpha: { mask: material.alphaTest }, blend: null };

	}

	if ( material.transparent === true ) {

		return premul
			? { alpha: 'premultiplied', blend: null }
			: { alpha: 'blend', blend: null };

	}

	return { alpha: 'opaque', blend: null };

}

function describeShaderMaterial( material ) {

	const { alpha, blend } = shaderAlphaOf( material );
	return {
		fragmentWgsl: typeof material.fragmentShader === 'string' ? material.fragmentShader : '',
		vertexWgsl: vertexWgslOf( material ),
		params: shaderParamsOf( material.uniforms ),
		side: SIDES[ material.side ] ?? 'front',
		alpha,
		blend,
		depthWrite: material.depthWrite !== false
	};

}

function alphaOf( material ) {

	if ( material.blending === NoBlending ) return material.alphaTest > 0 ? { mask: material.alphaTest } : 'opaque';
	if (
		material.blending === CustomBlending ||
		material.blending === AdditiveBlending ||
		material.blending === SubtractiveBlending ||
		material.blending === MultiplyBlending
	) return 'blend';
	if ( material.alphaTest > 0 && ( material.isPointsMaterial === true || material.opacity >= 1 ) ) return { mask: material.alphaTest };
	if ( material.transparent === true ) return 'blend';
	if ( material.alphaTest > 0 ) return { mask: material.alphaTest };

	return 'opaque';

}

function blendOf( material, alpha ) {

	if ( alpha !== 'blend' ) return null;

	const premul = material.premultipliedAlpha === true;

	if ( material.blending === CustomBlending ) {

		const colorSrc = BLEND_FACTORS[ material.blendSrc ] ?? 'srcAlpha';
		const colorDst = BLEND_FACTORS[ material.blendDst ] ?? 'oneMinusSrcAlpha';
		const colorOp = BLEND_OPS[ material.blendEquation ] ?? 'add';
		const alphaSrc = BLEND_FACTORS[ material.blendSrcAlpha ?? material.blendSrc ] ?? colorSrc;
		const alphaDst = BLEND_FACTORS[ material.blendDstAlpha ?? material.blendDst ] ?? colorDst;
		const alphaOp = BLEND_OPS[ material.blendEquationAlpha ?? material.blendEquation ] ?? colorOp;
		return { colorSrc, colorDst, colorOp, alphaSrc, alphaDst, alphaOp };

	}

	if ( material.blending === AdditiveBlending ) {

		return {
			colorSrc: premul ? 'one' : 'srcAlpha',
			colorDst: 'one',
			colorOp: 'add',
			alphaSrc: 'one',
			alphaDst: 'one',
			alphaOp: 'add'
		};

	}

	if ( material.blending === SubtractiveBlending ) {

		return {
			colorSrc: 'zero',
			colorDst: 'oneMinusSrc',
			colorOp: 'add',
			alphaSrc: 'zero',
			alphaDst: 'one',
			alphaOp: 'add'
		};

	}

	if ( material.blending === MultiplyBlending ) {

		return {
			colorSrc: 'dst',
			colorDst: 'oneMinusSrcAlpha',
			colorOp: 'add',
			alphaSrc: 'zero',
			alphaDst: 'one',
			alphaOp: 'add'
		};

	}

	if ( premul ) {

		return {
			colorSrc: 'one',
			colorDst: 'oneMinusSrcAlpha',
			colorOp: 'add',
			alphaSrc: 'one',
			alphaDst: 'oneMinusSrcAlpha',
			alphaOp: 'add'
		};

	}

	return null;

}

function clippingOf( material, globalPlanes, localEnabled ) {

	const clippingPlanes = [];
	let clipUnionCount = 0;
	let clipGlobalCount = 0;

	const pushPlane = ( plane, isUnion ) => {

		if ( clippingPlanes.length >= 16 || plane === null || plane === undefined || plane.normal === undefined ) return;
		clippingPlanes.push( [ plane.normal.x, plane.normal.y, plane.normal.z, plane.constant ] );
		if ( isUnion ) clipUnionCount ++;

	};

	if ( Array.isArray( globalPlanes ) && globalPlanes.length > 0 ) {

		for ( let i = 0; i < globalPlanes.length; i ++ ) {

			pushPlane( globalPlanes[ i ], true );

		}

		clipGlobalCount = clippingPlanes.length;

	}

	if ( localEnabled === true && Array.isArray( material.clippingPlanes ) && material.clippingPlanes.length > 0 ) {

		const isUnion = material.clipIntersection !== true;
		for ( let i = 0; i < material.clippingPlanes.length; i ++ ) {

			pushPlane( material.clippingPlanes[ i ], isUnion );

		}

	}

	return {
		clippingPlanes,
		clipUnionCount,
		clipGlobalCount,
		clipShadows: material.clipShadows === true
	};

}

function uvTransformOf( map ) {

	if ( map === null || map === undefined ) return IDENTITY_UV;

	if ( map.matrixAutoUpdate === true ) map.updateMatrix();

	const e = map.matrix.elements;

	return [ e[ 0 ], e[ 1 ], e[ 3 ], e[ 4 ], e[ 6 ], e[ 7 ] ];

}

function filterProps( texture ) {

	const nearest = texture.magFilter === NearestFilter;
	let minNearest = nearest;
	let mipmapFilter = 'none';

	switch ( texture.minFilter ) {

		case NearestFilter:
			minNearest = true;
			mipmapFilter = 'none';
			break;
		case LinearFilter:
			minNearest = false;
			mipmapFilter = 'none';
			break;
		case NearestMipmapNearestFilter:
			minNearest = true;
			mipmapFilter = 'nearest';
			break;
		case NearestMipmapLinearFilter:
			minNearest = true;
			mipmapFilter = 'linear';
			break;
		case LinearMipmapNearestFilter:
			minNearest = false;
			mipmapFilter = 'nearest';
			break;
		case LinearMipmapLinearFilter:
			minNearest = false;
			mipmapFilter = 'linear';
			break;

	}

	const anisotropy = Math.max( 1, Math.min( 16, Math.round( texture.anisotropy || 1 ) ) );
	const generateMipmaps = texture.generateMipmaps !== false;

	return { nearest, minNearest, mipmapFilter, anisotropy, generateMipmaps };

}

function extractManualMipmaps( texture, srgb, wrapS, wrapT, filters ) {

	const mips = texture.mipmaps;
	if ( ! Array.isArray( mips ) || mips.length <= 1 ) return null;

	const mip0 = mips[ 0 ];
	if ( mip0 === null || mip0 === undefined ) return null;
	mip0._ensurePixels?.();

	const width = mip0.width || mip0.naturalWidth || 0;
	const height = mip0.height || mip0.naturalHeight || 0;
	if ( width <= 0 || height <= 0 ) return null;

	const levels = [];
	let totalBytes = 0;

	for ( let lvl = 0; lvl < mips.length; lvl ++ ) {

		const mip = mips[ lvl ];
		if ( mip === null || mip === undefined ) return null;
		mip._ensurePixels?.();

		const lw = Math.max( 1, width >> lvl );
		const lh = Math.max( 1, height >> lvl );
		const mw = mip.width || mip.naturalWidth || 0;
		const mh = mip.height || mip.naturalHeight || 0;
		if ( mw !== lw || mh !== lh ) return null;

		const expected = lw * lh * 4;
		let bytes = null;

		if ( mip._pixels instanceof Uint8ClampedArray && mip._pixels.byteLength >= expected ) {

			bytes = new Uint8Array( mip._pixels.buffer, mip._pixels.byteOffset, expected );

		} else if ( ArrayBuffer.isView( mip.data ) && texture.type === UnsignedByteType ) {

			const channels = CHANNELS[ texture.format ];
			if ( channels === undefined || mip.data.length < lw * lh * channels ) return null;
			bytes = channels === 4
				? new Uint8Array( mip.data.buffer, mip.data.byteOffset, expected )
				: expandRgba8( mip.data, lw * lh, channels );

		}

		if ( bytes === null ) return null;
		levels.push( bytes );
		totalBytes += expected;

	}

	const packed = new Uint8Array( totalBytes );
	let offset = 0;
	for ( const level of levels ) {

		packed.set( level, offset );
		offset += level.byteLength;

	}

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
			...filters,
			mipLevels: levels.length,
			generateMipmaps: false
		},
		bytes: packed
	};

}

function extractTexture( texture ) {

	if ( texture.isCompressedTexture === true ) return null;

	const srgb = texture.colorSpace === SRGBColorSpace;
	const wrapS = WRAPS[ texture.wrapS ] ?? 'clamp';
	const wrapT = WRAPS[ texture.wrapT ] ?? 'clamp';
	const filters = filterProps( texture );

	if ( texture.isCubeTexture === true || ( Array.isArray( texture.image ) && texture.image.length === 6 ) ) {

		return extractCubemap( texture, srgb, wrapS, wrapT, filters );

	}

	const manualMips = extractManualMipmaps( texture, srgb, wrapS, wrapT, filters );
	if ( manualMips !== null ) return manualMips;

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
				...filters,
				mipLevels: 0
			},
			bytes: image._encodedBytes
		};

	}

	// Host-rasterized 2D canvas from bee_canvas2d (zero WASM readback).
	if ( image._beeCanvasId > 0 && image.width > 0 && image.height > 0 ) {

		return {
			description: {
				kind: 'canvas',
				canvasId: image._beeCanvasId,
				format: 'rgba8',
				mime: null,
				width: image.width,
				height: image.height,
				srgb,
				flipY: texture.flipY,
				wrapS,
				wrapT,
				...filters,
				mipLevels: 0
			},
			bytes: null
		};

	}

		// ImageBitmap decoded via createImageBitmap() (orientation already applied).
		if ( image._isImageBitmap === true && image._pixels instanceof Uint8ClampedArray && image.width > 0 && image.height > 0 ) {

			return {
				description: {
					kind: 'raw',
					format: 'rgba8',
					mime: null,
					width: image.width,
					height: image.height,
					srgb,
					flipY: false,
					wrapS,
					wrapT,
					...filters,
					mipLevels: 0
				},
				bytes: new Uint8Array( image._pixels.buffer, image._pixels.byteOffset, image.width * image.height * 4 )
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
				...filters,
				mipLevels: 0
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
				...filters,
				mipLevels: 0,
				generateMipmaps: false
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
			...filters,
			mipLevels: 0
		},
		bytes
	};

}

function extractCubemap( texture, srgb, wrapS, wrapT, filters ) {

	const faces = texture.image;
	if ( ! Array.isArray( faces ) || faces.length !== 6 ) return null;

	const first = faces[ 0 ];
	if ( first === null || first === undefined ) return null;
	const isFloat = texture.type === FloatType || texture.type === HalfFloatType;

	if ( ! isFloat ) {

		let allEncoded = true;
		let totalBytes = 24;
		for ( let f = 0; f < 6; f ++ ) {

			const face = faces[ f ];
			if ( ! face || ! ( face._encodedBytes instanceof Uint8Array ) || face._encodedBytes.length === 0 ) {

				allEncoded = false;
				break;

			}

			totalBytes += face._encodedBytes.length;

		}

		if ( allEncoded ) {

			const out = new Uint8Array( totalBytes );
			const header = new DataView( out.buffer );
			let offset = 24;
			for ( let f = 0; f < 6; f ++ ) {

				const bytes = faces[ f ]._encodedBytes;
				header.setUint32( f * 4, bytes.length, true );
				out.set( bytes, offset );
				offset += bytes.length;

			}

			const size = Math.max( 1, first.naturalWidth || first.width || 1 );
			return {
				description: {
					kind: 'encodedCubemap',
					format: 'rgba8',
					mime: first._mimeType ?? null,
					width: size,
					height: size,
					srgb,
					flipY: false,
					wrapS,
					wrapT,
					...filters,
					mipLevels: 0,
					generateMipmaps: false
				},
				bytes: out
			};

		}

	}

	first._ensurePixels?.();
	const size = first.width || first.naturalWidth || 0;
	if ( size <= 0 || ( first.height || first.naturalHeight || 0 ) !== size ) return null;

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
				...filters,
				mipLevels: 0,
				generateMipmaps: false
			},
			bytes: new Uint8Array( out.buffer )
		};

	}

	const out = new Uint8Array( facePixels * 6 * 4 );

	for ( let f = 0; f < 6; f ++ ) {

		const face = faces[ f ];
		if ( ! face ) return null;
		face._ensurePixels?.();
		const fw = face.width || face.naturalWidth || 0;
		const fh = face.height || face.naturalHeight || 0;

		if ( face._pixels instanceof Uint8ClampedArray && fw === size && fh === size ) {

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
			...filters,
			mipLevels: 0,
			generateMipmaps: false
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
	image._ensurePixels?.();

	let raw = null;
	const width = image.width || image.naturalWidth || 0;
	const height = image.height || image.naturalHeight || 0;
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

// Frame-wide window view ordering and clear tracking shared across multiple BevyRenderer instances.
let _frameWindowCount = 0;
let _frameWindowClear = null;
const _frameWindowViewports = [];

function colorsEqual( a, b ) {

	return a !== null && b !== null &&
		Math.abs( a[ 0 ] - b[ 0 ] ) < 1e-4 &&
		Math.abs( a[ 1 ] - b[ 1 ] ) < 1e-4 &&
		Math.abs( a[ 2 ] - b[ 2 ] ) < 1e-4 &&
		Math.abs( a[ 3 ] - b[ 3 ] ) < 1e-4;

}

function overlapsAny( rect, others ) {

	const [ ax, ay, aw, ah ] = rect;
	for ( let i = 0; i < others.length; i ++ ) {

		const [ bx, by, bw, bh ] = others[ i ];
		const ox = Math.min( ax + aw, bx + bw ) - Math.max( ax, bx );
		const oy = Math.min( ay + ah, by + bh ) - Math.max( ay, by );
		if ( ox > 2 && oy > 2 ) return true;

	}

	return false;

}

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
		this._frameFullClear = null;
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

	/**
	 * Returns where the canvas is laid out in the window, in CSS pixels, and the
	 * CSS pixels per renderer unit, or `null` if the canvas is not in a document.
	 *
	 * A browser shows a canvas's drawing buffer stretched over the canvas's CSS
	 * box, so the viewport, in renderer units (drawing buffer pixels over the
	 * pixel ratio), maps into that box. Bee renders the view natively at the
	 * box's size, so the stretch costs no resolution.
	 */
	_canvasBox() {

		const canvas = this.domElement;
		if ( canvas?.parentNode == null || typeof canvas.getBoundingClientRect !== 'function' ) return null;

		const rect = canvas.getBoundingClientRect();
		const { left, top, width, height } = rect;
		if ( ! [ left, top, width, height ].every( Number.isFinite ) ) return null;

		const bufferWidth = canvas.width;
		const bufferHeight = canvas.height;
		const scaleX = bufferWidth > 0 ? width * this._pixelRatio / bufferWidth : 1;
		const scaleY = bufferHeight > 0 ? height * this._pixelRatio / bufferHeight : 1;

		return { left, top, scaleX, scaleY };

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

		if ( color === true ) {

			this._clearNext = true;
			if ( this._renderTarget === null && this._scissorTest !== true ) {

				this._frameFullClear = [ this._clearColor.r, this._clearColor.g, this._clearColor.b, this._clearAlpha ];

			}

		}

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

				if ( camera.parent === null && camera.matrixWorldAutoUpdate === true ) camera.updateMatrixWorld();

			const saved = this._viewport.clone();
				const cameras = camera.cameras;
				const share = canShareArrayViews( scene, cameras );
				let sharedView = null;

				for ( let i = 0; i < cameras.length; i ++ ) {

					const subCamera = cameras[ i ];

				if ( subCamera.viewport !== undefined ) {

					this._viewport.copy( subCamera.viewport ).divideScalar( this._pixelRatio );

				}

					const view = this._renderSingle( scene, subCamera, i > 0 && share ? sharedView : null );
					if ( i === 0 && share && view !== null ) sharedView = view;

			}

			this._viewport.copy( saved );
			return;

		}

			this._renderSingle( scene, camera, null );

		}

		_renderSingle( scene, camera, sharedView ) {

		if ( this._renderTarget !== null && this._renderTarget.isWebGLCubeRenderTarget === true ) {

			// CubeCamera.update() renders faces 0..5 sequentially; bake once on the final face.
			if ( this._activeCubeFace === 5 ) {

				if ( camera.parent === null && camera.matrixWorldAutoUpdate === true ) camera.updateMatrixWorld();
				_position.setFromMatrixPosition( camera.matrixWorld );
				this._renderTarget.texture._bevySource = bakeSceneEnvironment( scene, _position, camera.near, camera.far, 0 );
				this._renderTarget.texture.needsUpdate = true;

			}

				return null;

		}

		const targetHandle = this._renderTarget !== null ? this._resources.renderTarget( this._renderTarget ) : null;

			if ( sharedView === null && scene.matrixWorldAutoUpdate === true ) scene.updateMatrixWorld();
		if ( camera.parent === null && camera.matrixWorldAutoUpdate === true ) camera.updateMatrixWorld();

		if ( scene.isScene === true ) scene.onBeforeRender( this, scene, camera, this._renderTarget );

		const view = this._viewOf( scene, camera, targetHandle );
		const update = this._update.reset();

		this._resources.begin();
		view.stamp ++;

			if ( sharedView !== null ) {

				view.ambient.copy( sharedView.ambient );
				view.hemiSky.copy( sharedView.hemiSky );
				view.hemiGround.copy( sharedView.hemiGround );
				view.hemiUp.copy( sharedView.hemiUp );
				view.hemiWeight = sharedView.hemiWeight;
				view.materialEnv = sharedView.materialEnv;

				if ( view.objects.size > 0 ) this._removeUnseen( view, update );

			} else {

				view.ambient.setRGB( 0, 0, 0 );
				view.hemiSky.setRGB( 0, 0, 0 );
				view.hemiGround.setRGB( 0, 0, 0 );
				view.hemiUp.set( 0, 0, 0 );
				view.hemiWeight = 0;
				view.materialEnv = null;

				this._project( scene, scene, camera, view, update );

				this._removeUnseen( view, update );

			}

			this._describeView( scene, camera, view, update, targetHandle, sharedView );

		if ( update.isEmpty() === false ) this._host.frame( view.handle, JSON.stringify( update ), update.floats() );

		this._clearNext = false;
		this.info.render.frame ++;

		if ( scene.isScene === true ) scene.onAfterRender( this, scene, camera );

			return view;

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
		this._frameFullClear = null;
		_frameWindowCount = 0;
		_frameWindowClear = null;
		_frameWindowViewports.length = 0;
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
				view.materialEnv = null;

			targets.set( targetHandle, view );

		}

		if ( this._rendered.has( view ) === false ) {

			if ( targetHandle !== null ) {

				view.order = -1e3 + this._offscreenCount ++;

			} else {

				view.order = _frameWindowCount ++;
				this._windowCount = _frameWindowCount;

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

		if ( material === undefined || material.visible !== true || material.isShadowMaterial === true || material.colorWrite === false || ( material.stencilWrite === true && material.stencilFunc !== AlwaysStencilFunc ) ) {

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

		const materialHandle = this._resources.material( material, this.clippingPlanes, this.localClippingEnabled );
			if ( scene.environment === null && view.materialEnv === null && material.envMap !== null && material.envMap !== undefined ) {

				view.materialEnv = material.envMap;

			}
		let drawn = 0;

		for ( const [ geoId, bucket ] of groups ) {

			object.getGeometryRangeAt( geoId, _range );
				const geometryHandle = this._resources.geometry( object, object.geometry, material, null, 0, true, _range );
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
		if ( material.isShadowMaterial === true || material.colorWrite === false || ( material.stencilWrite === true && material.stencilFunc !== AlwaysStencilFunc ) ) return false;

		const geometry = object.geometry;

		object.onBeforeRender( this, scene, camera, geometry, material, group );

			const pt = object.isPoints === true
				? pointSizeInfo( material, camera, this._renderTarget !== null ? this._renderTarget.height : this._height )
				: { size: 0, attenuation: true };
			const geometryHandle = this._resources.geometry( object, geometry, material, group, pt.size, pt.attenuation );

		if ( geometryHandle !== null ) {

			const node = nodes[ index ] ??= createNode();
			const materialHandle = this._resources.material( material, this.clippingPlanes, this.localClippingEnabled );
				if ( scene.environment === null && view.materialEnv === null && material.envMap !== null && material.envMap !== undefined ) {

					view.materialEnv = material.envMap;

				}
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

		_describeView( scene, camera, view, update, targetHandle, sharedView ) {

		const offscreen = targetHandle !== null;
		const totalWidth = offscreen ? this._renderTarget.width : this._width;
		const totalHeight = offscreen ? this._renderTarget.height : this._height;

			const origVx = offscreen ? 0 : this._viewport.x;
			const origVy = offscreen ? 0 : this._viewport.y;
			const origVw = offscreen ? totalWidth : this._viewport.z;
			const origVh = offscreen ? totalHeight : this._viewport.w;

			let vx = origVx;
			let vy = origVy;
			let vw = origVw;
			let vh = origVh;
			let scissorClip = null;

		if ( ! offscreen && this._scissorTest === true ) {

			const x0 = Math.max( vx, this._scissor.x );
			const y0 = Math.max( vy, this._scissor.y );
			const x1 = Math.min( vx + vw, this._scissor.x + this._scissor.z );
			const y1 = Math.min( vy + vh, this._scissor.y + this._scissor.w );
			vx = x0; vy = y0;
			vw = Math.max( 0, x1 - x0 );
			vh = Math.max( 0, y1 - y0 );

		}

		if ( ! offscreen ) {

			const cx0 = Math.max( vx, 0 );
			const cy0 = Math.max( vy, 0 );
			const cx1 = Math.min( vx + vw, totalWidth );
			const cy1 = Math.min( vy + vh, totalHeight );
			vx = cx0; vy = cy0;
			vw = Math.max( 0, cx1 - cx0 );
			vh = Math.max( 0, cy1 - cy0 );

			if ( origVw > 0 && origVh > 0 && vw > 0 && vh > 0 && ( vx !== origVx || vy !== origVy || vw !== origVw || vh !== origVh ) ) {

				const fx0 = ( vx - origVx ) / origVw;
				const fx1 = ( vx + vw - origVx ) / origVw;
				const relY = ( origVy + origVh ) - ( vy + vh );
				const fy0 = relY / origVh;
				const fy1 = ( relY + vh ) / origVh;
				scissorClip = { fx0, fx1, fy0, fy1, origVw, origVh };

			}

		}

		let left = vx;
		let top = totalHeight - vy - vh;
		const coversCanvas = vx <= 0 && vy <= 0 && vw >= totalWidth && vh >= totalHeight;
		const box = offscreen ? null : this._canvasBox();
		if ( box !== null ) {

			left = box.left + left * box.scaleX;
			top = box.top + top * box.scaleY;
			vw *= box.scaleX;
			vh *= box.scaleY;

		}
		const partial = ! offscreen && ( ! coversCanvas || left > 0 || top > 0 || left + vw < globalThis.innerWidth || top + vh < globalThis.innerHeight );
		const background = scene.isScene === true ? scene.background : null;
			const hasSceneEnv = scene.isScene === true && scene.environment !== null;
			const envSource = hasSceneEnv ? scene.environment : view.materialEnv;
			const envTexture = envSource !== null && envSource !== undefined
				? this._resources.texture( envSource )
			: null;
			const bgIsTex = background !== null && background.isTexture === true;
			const bgIsEnv = bgIsTex && isEnvMapping( background );
			const skyTexture = bgIsEnv ? this._resources.texture( background ) : null;
			const backdropTexture = bgIsTex && ! bgIsEnv ? this._resources.texture( background ) : null;

		let clear = null;
			let backdrop = null;

			if ( backdropTexture !== null ) {

				const bi = scene.backgroundIntensity ?? 1;
				backdrop = {
					color: [ bi, bi, bi, 1 ],
					texture: backdropTexture,
					uvTransform: uvTransformOf( background )
				};

			} else if ( background !== null && background.isColor === true ) {

			clear = [ background.r, background.g, background.b, 1 ];

		} else if ( offscreen || view.order === 0 || this._clearNext === true || ( this.autoClear === true && this.autoClearColor === true ) ) {

			clear = [ this._clearColor.r, this._clearColor.g, this._clearColor.b, this._clearAlpha ];

		}

			if ( backdrop === null && partial && ! offscreen && clear !== null ) {

				const baseClear = this._frameFullClear ?? [ 0, 0, 0, 1 ];
				const rect = [ left, top, vw, vh ];
				if ( view.order === 0 && colorsEqual( clear, baseClear ) ) {

					_frameWindowClear = clear;
					_frameWindowViewports.push( rect );

				} else if ( view.order > 0 && _frameWindowClear !== null && colorsEqual( clear, _frameWindowClear ) && ! overlapsAny( rect, _frameWindowViewports ) ) {

					clear = null;
					_frameWindowViewports.push( rect );

				} else {

					backdrop = {
						color: clear,
						texture: null,
						uvTransform: [ 1, 0, 0, 1, 0, 0 ]
					};
					if ( view.order === 0 ) {

						clear = baseClear;
						_frameWindowClear = baseClear;

					} else {

						clear = null;

					}
					_frameWindowViewports.push( rect );

				}

			} else if ( ! offscreen && view.order === 0 && clear !== null ) {

				_frameWindowClear = clear;
				_frameWindowViewports.push( [ left, top, vw, vh ] );

			}

		const environment = envTexture !== null ? {
			texture: envTexture,
				intensity: hasSceneEnv ? ( scene.environmentIntensity ?? 1 ) : 1,
				rotation: hasSceneEnv ? eulerToQuat( scene.environmentRotation ) : [ 0, 0, 0, 1 ]
		} : null;

		const skybox = skyTexture !== null ? {
			texture: skyTexture,
			intensity: scene.backgroundIntensity ?? 1,
			rotation: eulerToQuat( scene.backgroundRotation ),
			blurriness: scene.backgroundBlurriness ?? 0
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
				projection: projectionOf( camera, scissorClip ),
			toneMapping: TONE_MAPPINGS[ this.toneMapping ] ?? 'none',
			exposure: this.toneMappingExposure,
			ambient: [ view.ambient.r, view.ambient.g, view.ambient.b ],
			fog: scene.isScene === true ? fogOf( scene.fog ) : null,
			antialias: this._antialias,
			shadowFiltering: SHADOW_FILTERS[ this.shadowMap.type ] ?? 'gaussian',
			target: targetHandle,
			environment,
			skybox,
				hemisphere,
				backdrop,
				layerGroup: sharedView !== null ? sharedView.handle : null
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
		this._frameFullClear = null;
		_frameWindowCount = 0;
		_frameWindowClear = null;
		_frameWindowViewports.length = 0;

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
		instanceCount: -1,
		instanceMatrixVersion: -1,
		instanceColorVersion: -1,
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
	node.instanceColorVersion = hasColor ? instanceColor.version : -1;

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

function pointSizeInfo( material, camera, height ) {

	if ( material.isPointsMaterial !== true ) return { size: 0, attenuation: true };

	const safeHeight = Math.max( 1, height );

	if ( camera.isPerspectiveCamera === true ) {

		if ( material.sizeAttenuation === false ) {

			return {
				size: 2 * material.size * Math.tan( camera.fov * DEG2RAD / 2 ) / ( camera.zoom * safeHeight ),
				attenuation: false
			};

		}

		return {
			size: material.size * Math.tan( camera.fov * DEG2RAD / 2 ) / camera.zoom,
			attenuation: true
		};

	}

	if ( camera.isOrthographicCamera === true ) {

		return {
			size: material.size * ( camera.top - camera.bottom ) / ( camera.zoom * safeHeight ),
			attenuation: true
		};

	}

	return { size: 0, attenuation: true };

}

function describeLight( light, shadows ) {

	const color = [ light.color.r, light.color.g, light.color.b ];
	const intensity = light.intensity;
	const shadow = shadows === true && light.castShadow === true;
	const bias = light.shadow?.bias ?? 0;
	const normalBias = light.shadow?.normalBias ?? 0;

	if ( light.isDirectionalLight === true ) return { directional: { color, intensity, shadow, bias, normalBias } };
	if ( light.isPointLight === true || light.isSpotLight === true ) {

		const decay = light.decay ?? 2;
		if ( light.isPointLight === true ) return { point: { color, intensity, distance: light.distance, decay, shadow, bias, normalBias } };
		return { spot: { color, intensity, distance: light.distance, decay, angle: light.angle, penumbra: light.penumbra, shadow, bias, normalBias } };

	}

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

function projectionOf( camera, scissorClip = null ) {

	const { near, far, zoom } = camera;
	let subView = subViewOf( camera );

	if ( camera.isOrthographicCamera === true ) {

		const dx = ( camera.right - camera.left ) / ( 2 * zoom );
		const dy = ( camera.top - camera.bottom ) / ( 2 * zoom );
		const cx = ( camera.right + camera.left ) / 2;
		const cy = ( camera.top + camera.bottom ) / 2;
		let left = cx - dx;
		let right = cx + dx;
		let top = cy + dy;
		let bottom = cy - dy;

		if ( scissorClip !== null ) {

			if ( subView !== null ) {

				const sw = ( right - left ) / subView.fullWidth;
				const sh = ( top - bottom ) / subView.fullHeight;
				left += subView.offsetX * sw;
				right = left + subView.width * sw;
				top -= subView.offsetY * sh;
				bottom = top - subView.height * sh;
				subView = null;

			}

			const w = right - left;
			const h = top - bottom;
			const newLeft = left + scissorClip.fx0 * w;
			const newRight = left + scissorClip.fx1 * w;
			const newTop = top - scissorClip.fy0 * h;
			const newBottom = top - scissorClip.fy1 * h;
			left = newLeft;
			right = newRight;
			top = newTop;
			bottom = newBottom;

		}

		return { orthographic: { left, right, top, bottom, near, far, subView } };

	}

	if ( camera.isPerspectiveCamera === true ) {

		const aspect = Number.isFinite( camera.aspect ) && camera.aspect > 0 ? camera.aspect : null;

		if ( scissorClip !== null ) {

			const vFH = subView !== null ? subView.fullHeight : scissorClip.origVh * 4;
			const vFW = subView !== null ? subView.fullWidth : ( aspect !== null ? vFH * aspect : scissorClip.origVw * 4 );
			const vOX = subView !== null ? subView.offsetX : 0;
			const vOY = subView !== null ? subView.offsetY : 0;
			const vW = subView !== null ? subView.width : vFW;
			const vH = subView !== null ? subView.height : vFH;

			subView = {
				fullWidth: Math.max( 1, Math.round( vFW ) ),
				fullHeight: Math.max( 1, Math.round( vFH ) ),
				offsetX: vOX + scissorClip.fx0 * vW,
				offsetY: vOY + scissorClip.fy0 * vH,
				width: Math.max( 1, Math.round( ( scissorClip.fx1 - scissorClip.fx0 ) * vW ) ),
				height: Math.max( 1, Math.round( ( scissorClip.fy1 - scissorClip.fy0 ) * vH ) )
			};

		}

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

function isEnvMapping( texture ) {

	return texture.isCubeTexture === true ||
		( Array.isArray( texture.image ) && texture.image.length === 6 ) ||
		texture.mapping === CubeReflectionMapping ||
		texture.mapping === CubeRefractionMapping ||
		texture.mapping === EquirectangularReflectionMapping ||
		texture.mapping === EquirectangularRefractionMapping;

}

function canShareArrayViews( scene, cameras ) {

	if ( ! Array.isArray( cameras ) || cameras.length <= 1 ) return false;

	const mask = cameras[ 0 ].layers.mask;

	for ( let i = 0; i < cameras.length; i ++ ) {

		if ( cameras[ i ].isArrayCamera === true || cameras[ i ].layers.mask !== mask ) return false;

	}

	let hasViewDependent = false;
	scene.traverse( ( obj ) => {

		if ( obj.isLOD === true || obj.isSprite === true || obj.isPoints === true ) {

			hasViewDependent = true;

		}

	} );

	return ! hasViewDependent;

}

function cloneUniforms( src ) {

	const dst = {};

	for ( const u in src ) {

		dst[ u ] = {};

		for ( const p in src[ u ] ) {

			const property = src[ u ][ p ];

			if ( isThreeObject( property ) ) {

				if ( property.isRenderTargetTexture ) {

					warn( 'UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms().' );
					dst[ u ][ p ] = null;

				} else {

					dst[ u ][ p ] = property.clone();

				}

			} else if ( Array.isArray( property ) ) {

				dst[ u ][ p ] = isThreeObject( property[ 0 ] )
					? property.map( ( item ) => item.clone() )
					: property.slice();

			} else {

				dst[ u ][ p ] = property;

			}

		}

	}

	return dst;

}

function mergeUniforms( uniforms ) {

	const merged = {};

	for ( let u = 0; u < uniforms.length; u ++ ) {

		Object.assign( merged, cloneUniforms( uniforms[ u ] ) );

	}

	return merged;

}

function cloneUniformsGroups( src ) {

	return src.map( ( group ) => group.clone() );

}

function getUnlitUniformColorSpace( renderer ) {

	const currentRenderTarget = renderer.getRenderTarget();

	if ( currentRenderTarget === null ) return renderer.outputColorSpace;
	if ( currentRenderTarget.isXRRenderTarget === true ) return currentRenderTarget.texture.colorSpace;

	return ColorManagement.workingColorSpace;

}

function isThreeObject( property ) {

	return Boolean( property && (
		property.isColor || property.isMatrix3 || property.isMatrix4 ||
		property.isVector2 || property.isVector3 || property.isVector4 ||
		property.isTexture || property.isQuaternion
	) );

}

const UniformsUtils = { clone: cloneUniforms, merge: mergeUniforms };

export { BevyCubeRenderTarget, BevyPMREMGenerator, BevyRenderer, BevyPMREMGenerator as PMREMGenerator, UniformsUtils, BevyCubeRenderTarget as WebGLCubeRenderTarget, BevyRenderer as WebGLRenderer, BevyRenderer as WebGPURenderer, cloneUniforms, cloneUniformsGroups, getUnlitUniformColorSpace, mergeUniforms };
