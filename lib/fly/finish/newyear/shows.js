import { MIDDLE as SYDNEY, sydney } from './sydney.js';

/** The great shows: where each stands, and who wrote it down. Every one is composed for its own city; nothing in them is thrown. */
const SITES = [{ id: 'sydney', at: SYDNEY, write: sydney, sea: 0 }]; // sea: height of the water that mirrors it
const SEEN_M = 32000, EARTH_R = 6378137;

export class Shows {
  /** near: a ring for shells with tails, far: one for those that are only dots. */
  constructor(near, far, nearM = 14000) { Object.assign(this, { near, far, nearM }); this.sea = null; this.sites = SITES.map((s) => ({ ...s, x: (s.at[1] * Math.PI * EARTH_R) / 180, z: -EARTH_R * Math.asinh(Math.tan((s.at[0] * Math.PI) / 180)), k: 1 / Math.cos((s.at[0] * Math.PI) / 180), cues: null, next: 0 })); }
  /** The clock was set anew, or the rows were cleared. */
  forget() { for (const s of this.sites) s.next = 0; }
  /** pos: the player on the map; origin: what the rows count from; since: seconds after midnight there. sent(numbers, x, y, z, in): for the ear. */
  update(pos, origin, since, sent) {
    this.sea = null;
    for (const s of this.sites) {
      const d = Math.hypot(s.x - pos.x, s.z - pos.z) / s.k;
      if (d > SEEN_M) { s.cues = null; s.next = 0; continue; }
      s.cues ??= s.write(); this.sea = s.sea ?? null;
      const ring = d < this.nearM ? this.near : this.far;
      for (; s.next < s.cues.length && s.cues[s.next].from <= since + 0.03; s.next++) {
        const { n, until } = s.cues[s.next]; if (until < since) continue; // whoever comes late finds it in full swing
        ring.add(n, s.x - origin.x + n[0] * s.k, n[1], s.z - origin.z + n[2] * s.k, n[3], until); sent(n, s, since);
      }
    }
  }
}
