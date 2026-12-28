import { steady } from './steady.js';

/**
 * Work that belongs into no particular picture, asked for inside one: it is done when that picture has gone to the card, in the time that is left until
 * the next (after.js, with its rules: behind the curtain, in the picture in which the origin moves and after three pictures without time it is done at
 * once). Without FINISH_STEADY.later, at once as ever. The same name asked for again before its turn is one piece of work: the newest.
 */
let after = null; const entries = new Map();
export const laterBy = (a) => { after = a; entries.clear(); };
export function later(name, work, dt = 0) {
  if (!after || !after.on || !steady.later) { work(dt); return; }
  let e = entries.get(name); if (!e) entries.set(name, (e = after.entry(name))); after.turn(e, (_, all) => work(all), null, dt);
}
