import { pinned } from './fly-pins.js';
import { LOUNGE_SMOOTH } from './fly-constants.js';

export const loungeSmooth = () => pinned(LOUNGE_SMOOTH, '__flyLoungeSmoothOverride');

export function loungeSmoothOn() {
  return loungeSmooth().enabled === true;
}
