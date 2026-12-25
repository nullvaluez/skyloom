import { smooth } from '../flight/core.js';
import { insideCloud } from '../sky/field.js';

/**
 * The air under, in and round the clouds that are drawn (../sky/field.js: the shapes the shader draws). A cumulus is the
 * top of rising air: strongest under its middle, stronger still inside, gone at its top, with sinking air round its foot.
 * A pilot who reads the sky finds it: fly to the dark base, not to the blue. All positions are air positions, true metres.
 */
const LOW = 200; // m above the base: where every cloud already has its walls
const DRIFT = 1.6; // the air below leans as the rain does, over the lean of the cloud

/** Metres inside the cloud that stands `p` over the bases at this point, or, below them, over the air that is on its way there. h: height over the bases. */
function inside(field, x, z, h, p) {
  const { map, layer } = field;
  if (h > p) return insideCloud(map, layer, x, h, z);
  const way = p - Math.max(h, 0) - Math.min(h, 0) * DRIFT; // m downwind for each metre of lean, until it is there
  return insideCloud(map, layer, x + way * layer.leanX, p, z + way * layer.leanZ);
}
/** How deep (m, negative outside) this point lies in or under a cloud. */
export const cloudOver = (field, x, z, h) => (field.map ? inside(field, x, z, h, Math.min(LOW, 0.2 * field.layer.tall)) : -1000);

/**
 * Rise of the air for a convective speed of 1 m/s. x, z: air position; s: height over the ground as a share of the bases';
 * h: over the bases, m. A flat heap lifts a little, one that towers twice as much.
 */
export function cloudLift(field, x, z, s, h) {
  const { tall } = field.layer;
  const deep = cloudOver(field, x, z, h);
  if (deep < -520) return -0.14 * smooth(0, 0.2, s) * (h < 0 ? 1 : 1 - smooth(0, tall, h));
  const great = h > 0.45 * tall ? 1 : smooth(-60, 320, inside(field, x, z, h, 0.45 * tall));
  const middle = smooth(-80, 150, deep) * (0.8 + 0.8 * great);
  const foot = smooth(-520, -200, deep) * (1 - smooth(-140, -20, deep));
  const up = h < 0 ? smooth(0, 0.3, s) : (1 + 0.8 * smooth(0, 0.4 * tall, h)) * (1 - smooth(0.7 * tall, 1.05 * tall, h));
  return 1.9 * middle * up - (0.34 * foot + 0.14) * smooth(0, 0.2, s) * (h < 0 ? 1 : 1 - smooth(0, tall, h));
}

/**
 * A thunderstorm: the tower lifts, the rain under it falls and takes the air along, and where that air meets the ground
 * it runs out on all sides behind a front of gusts. Adds to out { lift, x, z m/s, sigma m/s }.
 */
export function stormAir(field, x, z, h, agl, out) {
  const cells = field.layer.storms;
  if (!cells) return out;
  for (const c of cells) {
    if (!(c.grown > 0.05)) continue;
    const dx = x - c.x - Math.max(h, 0) * field.layer.leanX;
    const dz = z - c.z - Math.max(h, 0) * field.layer.leanZ;
    const r = Math.hypot(dx, dz);
    const d = r / c.radius;
    if (d > 4) continue;
    const g = c.grown;
    const high = h / Math.max(1500, c.top);
    const tower = Math.exp(-((d / 0.6) ** 2)) * smooth(-500, 600, h) * (1 - smooth(0.75, 1.05, high));
    const shaft = Math.exp(-((d / 0.55) ** 2)) * (1 - smooth(-300, 500, h));
    const front = Math.exp(-(((d - 1.95) / 0.13) ** 2));
    const low = Math.exp(-Math.max(0, agl) / 650);
    out.lift += g * (17 * tower - 9 * shaft * smooth(0, 350, agl) + 5.5 * front * Math.exp(-(((agl - 380) / 420) ** 2)));
    const away = (g * 15 * low * Math.exp(-(((d - 1.3) / 0.5) ** 2))) / Math.max(1, r);
    out.x += dx * away;
    out.z += dz * away;
    out.sigma = Math.max(out.sigma, g * Math.max(5 * tower, 3.2 * shaft, 3.4 * front * low, 1.8 * low * smooth(2.1, 1.4, d)));
  }
  return out;
}
