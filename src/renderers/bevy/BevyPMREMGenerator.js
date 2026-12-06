import {
	BackSide,
	Box3,
	Color,
	CubeTexture,
	DataTexture,
	DoubleSide,
	EquirectangularReflectionMapping,
	FloatType,
	FrontSide,
	LinearFilter,
	Matrix3,
	Matrix4,
	RGBAFormat,
	Vector3,
	WebGLRenderTarget
} from '../../Three.Core.js';

const BAKE_WIDTH = 128;
const BAKE_HEIGHT = 64;

const _origin = /*@__PURE__*/ new Vector3();
const _color = /*@__PURE__*/ new Color();
const _pos = /*@__PURE__*/ new Vector3();
const _target = /*@__PURE__*/ new Vector3();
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

				_target.setFromMatrixPosition( object.target.matrixWorld );
				_pos.sub( _target );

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
					const tint = object.instanceColor !== null ? _color.fromBufferAttribute( object.instanceColor, i ) : null;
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
			let sx = - 1;
			if ( t0x > t1x ) { const tmp = t0x; t0x = t1x; t1x = tmp; sx = 1; }

			let t0y = ( - hy - loy ) * iy;
			let t1y = ( hy - loy ) * iy;
			let sy = - 1;
			if ( t0y > t1y ) { const tmp = t0y; t0y = t1y; t1y = tmp; sy = 1; }

			let t0z = ( - hz - loz ) * iz;
			let t1z = ( hz - loz ) * iz;
			let sz = - 1;
			if ( t0z > t1z ) { const tmp = t0z; t0z = t1z; t1z = tmp; sz = 1; }

			let tNear = t0x, nearAxis = 0;
			if ( t0y > tNear ) { tNear = t0y; nearAxis = 1; }
			if ( t0z > tNear ) { tNear = t0z; nearAxis = 2; }

			let tFar = t1x, farAxis = 0;
			if ( t1y < tFar ) { tFar = t1y; farAxis = 1; }
			if ( t1z < tFar ) { tFar = t1z; farAxis = 2; }

			if ( tNear > tFar ) continue;

			let t = - 1, axis = 0, exit = false;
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
				if ( side === BackSide && det >= - 1e-9 ) continue;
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

export { BevyPMREMGenerator, BevyCubeRenderTarget, bakeSceneEnvironment };
