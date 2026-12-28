import { clamp, smooth } from '../calc.js';

/**
 * How far somebody has come down into the world: 0 in the air, 1 on his feet, for everything that is another thing down there than in flight
 * (runtime.foot.down). Under the cloth it goes by the height that is left, on the hook by the height won, on the quick way up by the time; it never
 * steps, whatever happens to him. Pure.
 */
export const DOWN = { from: 150, whole: 9, most: 1.1, off: 1.8 }; // m over what is under him: where it begins and is all there; 1/s it changes at most; s it takes to be gone on the quick way up
const FEET = new Set(['touch', 'walk']);

/** Where it wants to be. foot: { on, mode, phase, since, agl }. */
export function downWanted({ on, mode, phase = null, since = 0, agl = 1e4 }) {
  if (!on || mode === 'seat' || mode === 'sill') return 0;
  if (FEET.has(mode) || (mode === 'rise' && phase === 'calls')) return 1;
  if (mode === 'out') return smooth(0.4, 3.2, since); // the eye climbs out of the parked aircraft and becomes the pilot's
  if (mode === 'in') return smooth(1.8, 0.2, since);
  const low = smooth(DOWN.from, DOWN.whole, agl);
  return mode === 'rise' && phase !== 'line' ? Math.min(low, smooth(DOWN.off, 0, since)) : low;
}

/** One picture on: `was` toward where it wants to be. */
export const stepDown = (was, foot, dt) => clamp(was + clamp(downWanted(foot) - was, -DOWN.most * dt, DOWN.most * dt), 0, 1);
