import { CLOUD_ARRIVAL_ON } from './launch-pass.js';

// Boot and warp already own worldLoading. Derive the phase so an interrupted
// cover or a new warp cannot leave a second copy of that bit out of sync.
export function createArrival(rt) {
  let veil = 0;
  return {
    get phase() {
      return rt.worldLoading ? 'cover' : veil > 0 ? 'veil' : 'clear';
    },
    get veil() {
      return veil;
    },
    set veil(value) {
      veil = CLOUD_ARRIVAL_ON && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
    },
  };
}

export function arrivalCovered(rt) {
  return rt?.worldLoading === true || rt?.arrival?.veil > 0.02;
}
