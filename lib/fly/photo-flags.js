import { PHOTO_LIGHT, PHOTO_SURFACES, PHOTO_CLOUDS } from './fly-constants.js';
import { pinned } from './fly-pins.js';

export const PHOTO_LIGHT_ON = pinned(PHOTO_LIGHT, '__flyPhotoLightOverride').enabled === true;
export const PHOTO_SURFACES_ON = pinned(PHOTO_SURFACES, '__flyPhotoSurfacesOverride').enabled === true;
export const PHOTO_CLOUDS_ON = pinned(PHOTO_CLOUDS, '__flyPhotoCloudsOverride').enabled === true;
