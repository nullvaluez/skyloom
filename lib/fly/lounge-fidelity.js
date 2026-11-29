import { pinned } from './fly-pins.js';
import { LOUNGE_FIDELITY } from './fly-constants.js';

export const loungeFidelity = () => pinned(LOUNGE_FIDELITY, '__flyLoungeFidelityOverride');

export function loungeFidelityOn() {
  return loungeFidelity().enabled === true;
}
