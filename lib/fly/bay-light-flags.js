import { BAY_LIGHT, BAY_CLOUDS } from './fly-constants.js';
import { pinned } from './fly-pins.js';

export const BAY_LIGHT_ON = pinned(BAY_LIGHT, '__flyBayLightOverride').enabled === true;
export const BAY_CLOUDS_ON = pinned(BAY_CLOUDS, '__flyBayCloudsOverride').enabled === true;
