import { LOBES } from './smoke-glsl.js';

/** The pad's fire goes into a trench and comes out at both of its ends, with the water that is thrown at it: puffs that roll over the marsh, stand up, and go with the wind. Metres from the pad. */
export const TRENCH = -0.09; // the trench lies nearly north and south, radians
const BORN = [-2.2];
/** out: LOBES vec4 (x, y, z, radius), box: two vec4 round them all, the first .w how many. fade: how thick they still are. */
export function trenchAt(t, wx, wz, out, box, home) {
  const n = puffs(t, wx, wz, out, box, home); if (!n) for (const b of box) b.set(0, -9e4, 0, 0); // nothing to hold: under the ground, and no larger than a point
  return n;
}
function puffs(t, wx, wz, out, box, home) {
  const lo = box[0], hi = box[1]; let n = 0; lo.set(1e6, 1e6, 1e6, 0); hi.set(-1e6, -1e6, -1e6, 0);
  if (t > 222) { // the first stage comes down on its fire: dust in a ring, that stands for a while round its feet
    const a = t - 226; if (a > 0 && a < 40) for (let i = 0; i < LOBES; i++) { const w = (i / LOBES) * 2 * Math.PI + 0.4, run = (12 + 9 * (i % 3)) + (52 + 16 * (i % 2)) * (1 - Math.exp(-a / 5)), r = (3 + 15 * (1 - Math.exp(-a / 5)) + 0.35 * a) * Math.min(1, a / 2) * Math.max(0.01, 1 - Math.max(0, a - 16) / 24), x = home.x + Math.sin(w) * run + wx * 0.5 * Math.max(0, a - 6), z = home.z + Math.cos(w) * run + wz * 0.5 * Math.max(0, a - 6), y = 0.42 * r + (home.y || 0) + (home.sunk || 0); out[i].set(x, y, z, r); n++; lo.x = Math.min(lo.x, x - r); lo.y = Math.min(lo.y, y - r); lo.z = Math.min(lo.z, z - r); hi.x = Math.max(hi.x, x + r); hi.y = Math.max(hi.y, y + r); hi.z = Math.max(hi.z, z + r); } else for (const o of out) o.set(0, 0, 0, 0);
    lo.w = n; hi.w = Math.max(0, a) * 2; return n;
  }
  // A chain from either mouth to its front, which runs, slows down and stands up; two round the feet of the vehicle.
  for (let i = 0; i < LOBES; i++) {
    const mid = i >= 10, side = i & 1 ? 1 : -1, f = mid ? 0 : ((i >> 1) + 0.6) / 5, age = t - (mid ? -1.6 + (i - 10) * 1.4 : BORN[0] + 0.3 + 4.6 * f * f), o = out[i]; if (age <= 0 || t > 170) { o.set(0, 0, 0, 0); continue; }
    const run = mid ? side * 8 : side * (34 + 350 * f * (1 - Math.exp(-(t - BORN[0]) / (2 + 2.8 * f)))), grown = 1 - Math.exp(-age / 6.5), open = Math.min(1, age / 1.3), r = open * (15 + (mid ? 78 : 66 + 70 * f) * grown + 0.9 * age), late = Math.max(0, t - 7);
    const x = Math.sin(TRENCH) * run + (mid ? 0 : Math.sin(i * 2.4 + 1) * 0.42 * r) + wx * 0.85 * late, y = 0.30 * r + (30 + 34 * f) * (1 - Math.exp(-late / 26)) + (mid ? 6 : 0), z = Math.cos(TRENCH) * run + (mid ? Math.sin(i) * 6 : 0) + wz * 0.85 * late;
    o.set(x, y, z, r); n++; lo.x = Math.min(lo.x, x - r); lo.y = Math.min(lo.y, y - r); lo.z = Math.min(lo.z, z - r); hi.x = Math.max(hi.x, x + r); hi.y = Math.max(hi.y, y + r); hi.z = Math.max(hi.z, z + r);
  }
  lo.w = n; hi.w = 9 * Math.max(0, t + 3) ** 0.82; return n; // the second .w: how far its heads have risen through it: that is how it boils
}
