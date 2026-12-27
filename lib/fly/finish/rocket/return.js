import { EVENTS, ascent } from './ascent.js';

/** The way home of the first stage: it turns, flies back over its own smoke, falls engines first, burns once high up and once at the last moment, and stands. A function of the seconds since lift-off, like the way up. */
export const TOUCH = 236, BURNS = [[109, 148], [186, 197], [220.4, 236.3]], LEGS = [228.5, 231.5], LOUD = 212; // it falls through the speed of sound
const SIZE = { deck: 1.9 }; // m from the engines' plane to the soles
const V3 = () => ({ x: 0, y: 0, z: 0 });
/** knots: [t, x, y, z, vx, vy, vz]; a Hermite between each two, so its speed never jumps. */
export function wayHome(home) {
  const a = ascent(EVENTS.apart, {}), h = Math.hypot(a.vx, a.vz), ux = a.vx / h, uz = a.vz / h, top = a.y + 7800, far = 17500;
  const back = Math.hypot(home.x - a.x - ux * far, home.z - a.z - uz * far), bx = (home.x - a.x - ux * far) / back, bz = (home.z - a.z - uz * far) / back, run = back / 57.5;
  const knots = [[EVENTS.apart, a.x, a.y, a.z, a.vx, a.vy, a.vz], [148, a.x + ux * far, top, a.z + uz * far, bx * run * 0.9, -45, bz * run * 0.9], [186, home.x - bx * 9200, 16350, home.z - bz * 9200, bx * run * 0.62, -560, bz * run * 0.62], [197, home.x - bx * 4300, 10800, home.z - bz * 4300, bx * 300, -440, bz * 300], [213, home.x - bx * 700, 4650, home.z - bz * 700, bx * 95, -330, bz * 95], [220.4, home.x - bx * 170, 4050 - 1690, home.z - bz * 170, bx * 40, -286, bz * 40], [231, home.x - bx * 12, 128 + SIZE.deck, home.z - bz * 12, bx * 6, -50, bz * 6], [TOUCH, home.x, SIZE.deck, home.z, 0, -1.2, 0]];
  const now = V3(), dir = V3();
  return {
    knots,
    /** out: x, y, z, vx, vy, vz of the engines' plane; nx, ny, nz: where its nose points; burn 0..1; legs 0..1. */
    at(t, out = {}) {
      const q = Math.min(TOUCH, Math.max(EVENTS.apart, t)); let i = 0; while (i < knots.length - 2 && knots[i + 1][0] < q) i++;
      const p = knots[i], n = knots[i + 1], T = n[0] - p[0], f = (q - p[0]) / T, f2 = f * f, f3 = f2 * f; for (const [j, k] of [[1, 'x'], [2, 'y'], [3, 'z']]) { const v0 = p[j + 3] * T, v1 = n[j + 3] * T; out[k] = p[j] * (2 * f3 - 3 * f2 + 1) + v0 * (f3 - 2 * f2 + f) + n[j] * (3 * f2 - 2 * f3) + v1 * (f3 - f2); now[k] = (p[j] * (6 * f2 - 6 * f) + v0 * (3 * f2 - 4 * f + 1) + n[j] * (6 * f - 6 * f2) + v1 * (3 * f2 - 2 * f)) / T; }
      out.y += (home.y || 0) * ease(150, 214, t); out.vx = now.x; out.vy = now.y; out.vz = now.z; if (t >= TOUCH) out.vx = out.vy = out.vz = 0;
      // Nose: along its way, then over on its back to push itself home, then up against the fall.
      const v = Math.hypot(now.x, now.y, now.z) || 1, k1 = ease(105.5, 112, t), k2 = ease(150, 166, t), k3 = ease(224, 233, t); dir.x = now.x / v; dir.y = now.y / v; dir.z = now.z / v;
      const px = bx * 0.96, py = 0.28, pz = bz * 0.96; let nx = dir.x + (px - dir.x) * k1, ny = dir.y + (py - dir.y) * k1 + 0.8 * Math.sin(Math.PI * k1), nz = dir.z + (pz - dir.z) * k1; nx += (-dir.x - nx) * k2; ny += (-dir.y - ny) * k2; nz += (-dir.z - nz) * k2; nx *= 1 - k3; nz *= 1 - k3; ny += (1 - ny) * k3;
      const l = Math.hypot(nx, ny, nz) || 1; out.nx = nx / l; out.ny = ny / l; out.nz = nz / l; out.legs = ease(LEGS[0], LEGS[1], t); out.burn = 0; for (const [a0, b0] of BURNS) out.burn = Math.max(out.burn, ease(a0, a0 + 0.8, t) * (1 - ease(b0 - 0.5, b0, t))); return out;
    },
  };
}
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
