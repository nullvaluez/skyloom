import { KEEP } from '../homes/build.js';
import { KINDS } from './kinds.js';

/**
 * Rock your wings over a town, and somebody answers: a mirror flashes in a yard, twice, by night a lamp at a door; a second house has
 * seen it too, then a third. Homes are the real ones of the picture (runtime.homes), those one looks at and whose front looks back.
 * Nothing says so anywhere. One finds it.
 */
const SPAN = (2 * Math.PI * 6378137) / 2 ** 14, N = 2 ** 14;
export const ROCKS = 0.2, WITHIN = 3.6; // rad to either side, and the s both must come in: as an aircraft beside us reads it (aircraft/near/company.js)
const MOST = 3, HIGH = 1700, AGAIN = 8;

/** The homes that answer: [x, z, ahead (m)] of the front yards, the best first. Pure. c: { x, z, k, heading, agl, speed }, tiles: of the homes engine. */
export function whoSees(c, tiles, dice = Math.random) {
  const s = Math.sin(c.heading), q = Math.cos(c.heading), best = [], want = Math.max(260, c.speed * 3.2 + c.agl * 1.1);
  for (const t of tiles) {
    if (t.state !== 'live' || !t.kept) continue; const wx = (t.tx - N / 2) * SPAN, wz = (t.ty - N / 2) * SPAN;
    if (Math.hypot(wx + SPAN / 2 - c.x, wz + SPAN / 2 - c.z) / c.k > want * 1.9 + 2000) continue;
    for (let i = 0; i < t.n; i++) {
      const o = i * KEEP, fx = t.kept[o + 5], fz = t.kept[o + 6], out = (t.kept[o + 3] + 1.6) * c.k, x = wx + t.kept[o] * SPAN + fx * out, z = wz + t.kept[o + 1] * SPAN + fz * out, dx = (x - c.x) / c.k, dz = (z - c.z) / c.k, ahead = dx * s - dz * q, side = dx * q + dz * s;
      if (ahead < want * 0.45 || ahead > want * 1.8 || Math.abs(side) > 0.5 * ahead) continue; const flat = Math.hypot(dx, dz); if (-(fx * dx + fz * dz) < 0.3 * flat) continue;
      const score = Math.abs(ahead - want) / want + 2.4 * Math.abs(Math.abs(side) / ahead - 0.27) + 0.4 * dice(); /* to either side of the nose: straight ahead one's own aircraft stands before them */ if (best.length < MOST || score < best[best.length - 1][3]) { best.push([x, z, ahead, score]); best.sort((a, b) => a[3] - b[3]); best.length = Math.min(best.length, MOST); }
    }
  }
  return best;
}

export class Answer {
  constructor() { this.left = this.right = this.done = -1e9; this.lit = []; this.count = 0; }
  /** True in the frame in which both wings have been down and the aircraft is level again. */
  waved(bank, t) {
    if (bank < -ROCKS) this.left = t; if (bank > ROCKS) this.right = t;
    return Math.abs(this.left - this.right) < WITHIN && Math.min(this.left, this.right) > t - WITHIN && Math.abs(bank) < ROCKS;
  }
  update(director, c, runtime) {
    const { t } = c, yes = this.waved(runtime.flightState?.bank ?? 0, t);
    if (this.lit.length && t - this.done > 9) { for (const g of this.lit) director.end(g, t); this.lit = []; }
    if (!yes || t - this.done < AGAIN || c.curtain || c.agl > HIGH) return; this.done = t; this.left = this.right = -1e9;
    const seen = whoSees(c, runtime.homes?.tiles?.values?.() ?? []);
    if (!seen.length) { // no town: one in the fields, or nobody
      const d = Math.max(300, c.speed * 3 + c.agl), x = c.x + Math.sin(c.heading + 0.12) * d * c.k, z = c.z - Math.cos(c.heading + 0.12) * d * c.k, land = c.landAt(x, z); if (land <= 0 || [8, 9, 11, 6].includes(land)) return; seen.push([x, z, d]);
    }
    seen.forEach(([x, z], i) => { const elev = c.groundAt(x, z); if (!Number.isFinite(elev)) return; const g = director.fix(KINDS.signal, 77 + 13 * this.count + i, x, z, 1, { elev, p: [0.9 + 1.15 * i, 1 + 0.12 * ((i * 7 + this.count) % 3), 0, 0] }, c); if (g) this.lit.push(g); });
    this.count++;
    const [x, z, d] = seen[0], pan = Math.sin(Math.atan2(x - c.x, -(z - c.z)) - c.heading); if (c.agl < 420) runtime.audio?.say?.('honk-2', { far: Math.hypot(d, c.agl), pan, level: 1.3, wait: 1 }); // and one leans on his horn
  }
}
