import { ColorManagement, warn } from './Three.Core.js';

export * from './Three.Core.js';

export { BevyRenderer, BevyRenderer as WebGLRenderer, BevyRenderer as WebGPURenderer } from './renderers/bevy/BevyRenderer.js';
export {
	BevyPMREMGenerator,
	BevyPMREMGenerator as PMREMGenerator,
	BevyCubeRenderTarget,
	BevyCubeRenderTarget as WebGLCubeRenderTarget
} from './renderers/bevy/BevyPMREMGenerator.js';

export function cloneUniforms( src ) {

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

export function mergeUniforms( uniforms ) {

	const merged = {};

	for ( let u = 0; u < uniforms.length; u ++ ) {

		Object.assign( merged, cloneUniforms( uniforms[ u ] ) );

	}

	return merged;

}

export function cloneUniformsGroups( src ) {

	return src.map( ( group ) => group.clone() );

}

export function getUnlitUniformColorSpace( renderer ) {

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

export const UniformsUtils = { clone: cloneUniforms, merge: mergeUniforms };
