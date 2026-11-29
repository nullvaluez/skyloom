import { pinned } from './fly-pins.js';
import { SKY_DEPTH } from './fly-constants.js';

export const skyDepth = () => pinned(SKY_DEPTH, '__flySkyDepthOverride');

export function skyDepthOn() {
  return skyDepth().enabled === true;
}
