import { installBevyGlobals } from './renderers/bevy/BevyDOM.js';

export * from './Three.Core.js';

export { UniformsUtils } from './renderers/shaders/UniformsUtils.js';
export { BevyRenderer, BevyRenderer as WebGLRenderer, BevyRenderer as WebGPURenderer } from './renderers/bevy/BevyRenderer.js';
export { BevyPMREMGenerator, BevyPMREMGenerator as PMREMGenerator } from './renderers/bevy/BevyPMREMGenerator.js';
export { installBevyGlobals };

// Scripts create elements and listen to the window as soon as they run.
installBevyGlobals();
