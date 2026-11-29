import { pinned } from './fly-pins.js';
import { COCKPIT_CRAFT } from './fly-constants.js';

export const cockpitCraft = () => pinned(COCKPIT_CRAFT, '__flyCockpitCraftOverride');

export function cockpitCraftOn() {
  return cockpitCraft().enabled === true;
}
