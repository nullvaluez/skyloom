import { FINISH_NEWYEAR_CFG } from '../../finish-line.js';
import { GREAT_CITIES, cityShow } from './great-cities.js';
import { MIDDLE as NEW_YORK, newyork } from './newyork.js';
import { MIDDLE as SYDNEY, sydney } from './sydney.js';

/** The great shows: where each stands, and who wrote it down. Nothing in them is thrown. */
const SITES = [{ id: 'sydney', at: SYDNEY, write: sydney, sea: 0, wide: 1300 }, { id: 'newyork', at: NEW_YORK, write: newyork, sea: 0, wide: 2100 },
  ...(FINISH_NEWYEAR_CFG.cities ? GREAT_CITIES : []).map((c) => ({ id: c.id, at: c.at, write: () => cityShow(c), sea: c.sea, wide: 1300 }))]; // sea: height of the water that mirrors it; wide: metres its smoke stands round the middle
const SEEN_M = 32000, EARTH_R = 6378137;

export class Shows {
  /** near: a ring for shells with tails, far: one for those that are only dots. */
  constructor(near, far, nearM = 14000) { Object.assign(this, { near, far, nearM }); this.sea = this.over = null; this.sites = SITES.map((s) => ({ ...s, x: (s.at[1] * Math.PI * EARTH_R) / 180, z: -EARTH_R * Math.asinh(Math.tan((s.at[0] * Math.PI) / 180)), k: 1 / Math.cos((s.at[0] * Math.PI) / 180), cues: null, next: 0 })); }
  /** The clock was set anew, or the rows were cleared. */
  forget() { for (const s of this.sites) s.next = 0; }
  /** The smoke of a show, 0..1: it stands after the first minute, and the wind takes it when all is over. */
  smoke(since) { const s = this.over, end = s?.cues?.at(-1).until ?? 0; return s ? Math.min(1, Math.max(0, since / 75)) * Math.min(1, Math.max(0, 1 - (since - end) / 500)) : 0; }
  /** pos: the player on the map; origin: what the rows count from; since: seconds after midnight there. sent(numbers, x, y, z, in): for the ear. */
  update(pos, origin, since, sent) {
    this.sea = this.over = null;
    for (const s of this.sites) {
      const d = Math.hypot(s.x - pos.x, s.z - pos.z) / s.k;
      if (d > SEEN_M) { s.cues = null; s.next = 0; continue; }
      s.cues ??= s.write(); this.sea = s.sea ?? null; this.over = s;
      for (; s.next < s.cues.length && s.cues[s.next].from <= since + 0.03; s.next++) {
        const { n, until } = s.cues[s.next]; if (until < since) continue; // whoever comes late finds it in full swing
        const ring = Math.hypot(s.x + n[0] * s.k - pos.x, s.z + n[2] * s.k - pos.z) / s.k < this.nearM ? this.near : this.far; // a city's show has places far apart
        ring.add(n, s.x - origin.x + n[0] * s.k, n[1], s.z - origin.z + n[2] * s.k, n[3], until); sent(n, s, since);
      }
    }
  }
}
