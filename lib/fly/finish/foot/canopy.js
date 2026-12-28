import { DEG, G, clamp, lag, mix, slew, smooth, wrap } from './calc.js';
import { FLAT } from './fall.js';

/**
 * The parachute: a wing of cloth, 23 m2, one hangs seven metres under. Lift and drag are all there is: that it swings forward when it
 * opens, dives in a hard turn and holds one up for a second when the brakes come down close to the ground, follows.
 */
export const CANOPY = {
  mass: 95, area: 23,
  cl: [0.47, 0.8, 1.14], cd: [0.18, 0.258, 0.88], best: 0.45, // lift and drag at no brake, at the best one and with both all the way down
  front: { cl: 0.225, cd: 0.142 }, // the front risers pulled: steep and fast
  brake: 0.28, risers: 0.4, // s the hands need for the whole way
  bank: 70, swing: 4.4, damp: 0.8, // degrees of one brake all the way down; rad/s and damping of the body under the cloth
  most: 4.6, // g it pulls at most: cloth and slider give
  sway: { w: 2.6, damp: 0.17, kick: 0.75, bank: 0.9, ends: 0.5 }, // the blow of the opening throws one forward under the wing: rad/s, damping, rad/s of the push; to the side; and of each end cell
  flare: { from: 7, rest: 0.45, per: 0.62, firm: 1.1 }, // m over the ground Space brings the brakes down as they are needed; m/s it settles with, 1/s more for each metre left; brake for each m/s too much
};
/**
 * The opening, in seconds of the film that is seen (kit/): one clock for the eye and for the body. The bag leaves the back, the lines come taut, the middle
 * cells catch the air, all stand, the film ends; between `slows` the falling speed goes, from `flies` on it is a wing.
 */
export const OPENS = { start: 0.3, taut: 0.86, catches: 1.12, full: 3.1, ends: [3.38, 3.64], long: 4.4, slows: [1.15, 2.7], flies: [1.9, 3.1], from: 50, to: 13 };
/** The share of the falling speed that is left. */
export const fast = (film) => 1 - smooth(...OPENS.slows, film);
/** Drag area over mass of what hangs over one, m2/kg: as much as brings a flat fall from 50 to 13 m/s just as the film shows it. */
function bluff(film) {
  const [a, b] = OPENS.slows, u = clamp((film - a) / (b - a), 0, 1), drop = OPENS.from - OPENS.to;
  const v = OPENS.to + drop * fast(film), slows = (drop * 6 * u * (1 - u)) / (b - a);
  return Math.max(FLAT, (G + slows) / (0.5 * 1.225 * v * v));
}

export const createCanopy = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, film: 0, rate: 1, open: 0, bank: 0, bankV: 0, left: 0, right: 0, front: 0, load: 1, nod: 0, lean: 0, hang: 0, sway: 0, swayV: 0, side: 1, way: 0, collapse: 0, sink: 0, forward: 0, speed: 0 });
/** Out of the fall: the same place, the same way. rate 1..2: how much faster than the film was made it opens, where there is little height. */
export function openCanopy(c, { x, y, z, vx, vy, vz, yaw }, rate = 1, side = 1) {
  return Object.assign(c, createCanopy(), { x, y, z, vx, vy, vz, yaw, rate, side, sink: -vy, forward: Math.hypot(vx, vz), speed: Math.hypot(vx, vy, vz) });
}
/** So high it opens by itself, sinking at `sink` m/s: that what stands still has 130 m under it. */
export const opensAt = (sink) => 130 + 2.35 * Math.max(0, sink);
/** And how fast then, or whenever somebody asks for it: over m of height. */
export const rateAt = (over, sink) => 1 + smooth(130, 55, over - 2.35 * Math.max(0, sink));

/** Through three points: at no brake, at the best one, at both all the way. */
const curve = ([a, b, c], at, x) => (x < at ? mix(a, b, Math.sin((Math.PI / 2) * (x / at))) : mix(b, c, ((x - at) / (1 - at)) ** 1.5));

/** Space close to the ground: how far the brakes come down now. over: m of the feet over what is under them. */
export function flareHand(c, over) {
  const { from, rest, per, firm } = CANOPY.flare;
  if (over > from) return 0; // not yet: it comes down when it helps
  return clamp((c.sink - (rest + per * Math.max(0, over))) * firm, 0, 1);
}

/** hand: { left, right: 0..1 of each brake, front 0..1 }; air: { rho, x, y, z }. */
export function stepCanopy(c, dt, hand, air) {
  const C = CANOPY, O = OPENS, before = c.film;
  c.film += dt * (before < O.long ? c.rate : 1);
  const t = c.film, f = (c.open = smooth(...O.flies, t));
  const works = t > O.slows[1] ? 1 : 0; // the hands reach the loops when it stands
  c.left = slew(c.left, works * hand.left, dt / C.brake);
  c.right = slew(c.right, works * hand.right, dt / C.brake);
  c.front = slew(c.front, works * hand.front, dt / C.risers);
  const both = Math.min(c.left, c.right), more = c.right - c.left;
  const ux = c.vx - air.x, uy = c.vy - air.y, uz = c.vz - air.z;
  const u = Math.hypot(ux, uy, uz) || 1e-6, q = 0.5 * air.rho * u * u;
  c.speed = u;
  c.way += u * dt;

  const w = c.front * (1 - both), area = C.area / C.mass, shut = smooth(O.full + 0.3, O.slows[1] - 0.2, t); // shut: still more of a bag than of a wing
  const cl = mix(curve(C.cl, C.best, both), C.front.cl, w), cd = mix(curve(C.cd, C.best, both), C.front.cd, w) + 0.05 * Math.abs(more);
  // Fast out of a jet the young wing would throw one up like a kite.
  let lift = q * area * cl * f * (1 - 0.85 * smooth(0.6, 5, c.vy - air.y)), drag = q * mix(area * cd, bluff(t), shut);
  const k = Math.min(1, (C.most * G) / Math.max(1e-6, Math.hypot(lift, drag)));
  lift *= k;
  drag = drag * k + G * (1.3 * Math.exp(-(((t - O.taut) / 0.045) ** 2)) + 1.3 * Math.exp(-(((t - O.catches - 0.08) / 0.07) ** 2))); // the lines come taut, the first cells catch: two knocks before the long pull

  // ---- it leans when a brake comes down, and one swings after it ----
  const now = (at) => before < at && t >= at, { sway } = C;
  if (now(O.catches + 0.05)) { c.swayV -= sway.kick; c.bankV += c.side * sway.bank; }
  O.ends.forEach((at, i) => { if (now(at)) c.bankV += (i ? 1 : -1) * c.side * sway.ends; });
  c.swayV -= (sway.w ** 2 * c.sway + 2 * sway.damp * sway.w * c.swayV) * dt;
  c.sway += c.swayV * dt;
  const to = C.bank * DEG * more;
  c.bankV += (C.swing ** 2 * (to - c.bank) - 2 * C.damp * C.swing * c.bankV) * dt;
  c.bank += c.bankV * dt;

  // ---- the lift stands at right angles to the way through the air, turned by the bank ----
  // Straight down it has no way of its own: it opens to where one looked.
  if (f > 0) c.yaw = wrap(c.yaw + wrap(Math.atan2(ux, -uz) - c.yaw) * smooth(1.5, 5, Math.hypot(ux, uz)) * (1 - Math.exp(-6 * dt)));
  const wx = ux / u, wy = uy / u, wz = uz / u;
  let sx = Math.cos(c.yaw), sy = 0, sz = Math.sin(c.yaw); // to the right
  const d = sx * wx + sz * wz;
  sx -= d * wx; sy -= d * wy; sz -= d * wz;
  const n = Math.hypot(sx, sy, sz) || 1;
  sx /= n; sy /= n; sz /= n;
  const nx = sy * wz - sz * wy, ny = sz * wx - sx * wz, nz = sx * wy - sy * wx;
  const cb = Math.cos(c.bank), sb = Math.sin(c.bank);
  const ax = lift * (nx * cb + sx * sb) - drag * wx, ay = lift * (ny * cb + sy * sb) - drag * wy, az = lift * (nz * cb + sz * sb) - drag * wz;
  c.load = Math.hypot(ax, ay, az) / G;
  // The body hangs along the pull, a quarter second late: nod back (+) and lean to the right.
  const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw), up = Math.max(0.35 * G, ay), hangs = smooth(O.taut, O.flies[0], t);
  c.hang = lag(c.hang, hangs * Math.atan2(ax * fx + az * fz, up), 4, dt);
  c.nod = c.hang + c.sway;
  c.lean = lag(c.lean, hangs * Math.atan2(-ax * fz + az * fx, up), 5, dt);
  c.vx += ax * dt; c.vy += (ay - G) * dt; c.vz += az * dt;
  c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
  c.sink = -c.vy;
  c.forward = Math.hypot(c.vx, c.vz);
}
