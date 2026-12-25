import { FINISH_CITY_ON } from './finish-line.js';
import { ONE_REVEAL_ACTIVE } from './one-reveal.js';
import { CLOUD_ARRIVAL_ACTIVE as policy, CLOUD_ARRIVAL_ON } from './launch-pass.js';

export const arrivalDisplay = { veil: 0, earth: false }; // earth: FINISH_SCREENS' curtain hides what the veil would
export const VEIL_THRESHOLD = 0.02;

// Boot and warp own the simulation hold. The colour veil has a separate
// lifetime, scoped to the current arrival so a late callback cannot revive it.
export function createArrival(rt) {
  let veil = 0;
  return {
    get phase() {
      return rt.worldLoading ? 'cover' : veil > 0 ? 'veil' : 'clear';
    },
    get veil() { return veil; },
    set veil(value) {
      veil = CLOUD_ARRIVAL_ON && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
      if (rt.arrival === this) arrivalDisplay.veil = veil;
    },
  };
}

export function arrivalCovered(rt) {
  return rt?.worldLoading === true || rt?.arrival?.veil > VEIL_THRESHOLD;
}

export function geometryReady(content, terms) {
  return !!(content?.ready && terms?.terrain.ready && terms.births.ready);
}

// FINISH_CITY's far groups have their colours when they come, and come softly: while the last of them stream nobody waits before a finished picture.
export function colourFraction({ roofs, colorRef, farPhotos }) {
  const parts = FINISH_CITY_ON ? [roofs, colorRef] : [roofs, colorRef, farPhotos], sum = (k) => parts.reduce((n, p) => n + p[k], 0);
  return sum('total') ? sum('done') / sum('total') : 1;
}

export function beginCloudBreak(rt, { now, phone, terms, readTerms, onClear }) {
  const a = rt.arrival;
  const min = phone ? policy.minUnderFrac.phone : policy.minUnderFrac.desktop;
  a.startedAt = now;
  a.nextCheck = now;
  a.fraction = colourFraction(terms);
  a.veil = 1;
  a.capped = false;
  a.clearedAt = null;
  a.fadeAt = null;
  a.advance = time => {
    if (rt.arrival !== a || rt.worldLoading) return;
    if (a.fadeAt === null) {
      if (time < a.nextCheck) return;
      a.nextCheck = time + 150;
      a.fraction = colourFraction(readTerms(time));
      const elapsed = time - now;
      // Retain the existing absolute warp ceiling if a phone loses its feed.
      const ceiling = ONE_REVEAL_ACTIVE.revealHold.ceilingMs.warp;
      if (a.fraction < 1 && elapsed < ceiling && (elapsed < policy.veilMaxMs || a.fraction < min)) return;
      a.capped = a.fraction < 1;
      a.fadeAt = time;
    }
    const t = Math.min(1, (time - a.fadeAt) / policy.veilClearMs);
    a.veil = 1 - t * t * (3 - 2 * t);
    if (!a.clearedAt && a.veil <= VEIL_THRESHOLD) {
      a.clearedAt = time;
      onClear(a);
    }
    if (t >= 1) a.advance = null;
  };
}
