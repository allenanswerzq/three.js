import { WebGLRenderTarget } from '../WebGLRenderTarget.js';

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

export { BevyPMREMGenerator };
