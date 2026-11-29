import { pinned } from './fly-pins.js';
import { CADENCE_TRUTH } from './fly-constants.js';

export const cadenceTruth = () => pinned(CADENCE_TRUTH, '__flyCadenceTruthOverride');

export function cadenceTruthOn() {
  return cadenceTruth().enabled === true;
}
