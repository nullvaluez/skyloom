import { DEG, G, clamp, lag, mix, smooth, wrap } from './calc.js';

/**
 * The fall: a body in the air. One rule steers it: W goes where one looks, as far as a body can. Nobody has to learn a posture.
 *
 *   no key   lies flat, 50 m/s
 *   W        looking at the horizon: head low, arms back, .95 m forward for each metre down; looking down: head first, 80 m/s
 *   S        spread wide, 44 m/s, and what is left of the speed over the ground goes
 *   A D      slides to that side, 11 m/s
 */
export const FALL = {
  flat: 50, head: 80, wide: 44, track: 0.6, // m/s at sea level; share of the flat body's drag area a tracking one has
  glide: 0.95, slide: 0.24, // m forward for each m down; m aside for each m down
  posture: 2.6, turn: 1.9, turnMax: 1.75, // 1/s arms and legs take; 1/s and rad/s the body turns after the eyes
  steep: [38, 72], // degrees below the horizon the eyes look: from track to head first
  brake: 3.2, lee: [0.35, 1.25], // g the air takes at most: out of a jet at 240 m/s it would be 23; s after the jump the aircraft's own lee ends, or the wing would strike whoever leaves before it
  hurry: { from: 1000, most: 5, after: [3, 8] }, // m over the ground: higher up the way down runs faster than true, so that the ground always comes at the same rate; so many times at most; s after the jump it begins, or one's own aircraft would leap away
};

export const createFall = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, dive: 0, track: 0, wide: 0, side: 0, speed: 0, t: 0 });

/** How much faster than true the way down runs, so high over the ground, t seconds after the jump. */
export const hurryAt = (over, t = Infinity) => 1 + (clamp(over / FALL.hurry.from, 1, FALL.hurry.most) - 1) * smooth(...FALL.hurry.after, t);
/** Drag area over mass for a falling speed: half rho v^2 c = g. */
const dragOf = (v) => (2 * G) / (1.225 * v * v);
export const FLAT = dragOf(FALL.flat);

/** One step. hand: { w, s 0..1, side -1..1, yaw, pitch: where the eyes look, rad, up positive }; air: { rho, x, y, z: the wind, m/s }. Speeds stay true, only the way is `hurry` times longer. */
export function stepFall(b, dt, hand, air, hurry = 1) {
  const F = FALL;
  b.t += dt;
  const down = smooth(...F.steep, -hand.pitch / DEG);
  const go = clamp(hand.w - hand.s, 0, 1);
  b.dive = lag(b.dive, go * down, F.posture, dt);
  b.track = lag(b.track, go * (1 - down), F.posture, dt);
  b.wide = lag(b.wide, clamp(hand.s, 0, 1), F.posture, dt);
  b.side = lag(b.side, hand.side, F.posture, dt);
  b.yaw = wrap(b.yaw + clamp(wrap(hand.yaw - b.yaw) * F.turn * (0.35 + 0.65 * go), -F.turnMax, F.turnMax) * dt);
  const drag = mix(mix(mix(FLAT, dragOf(F.wide), b.wide), F.track * FLAT, b.track), dragOf(F.head), b.dive);
  const ux = b.vx - air.x, uy = b.vy - air.y, uz = b.vz - air.z;
  const u = Math.hypot(ux, uy, uz) || 1e-6;
  const a = Math.min(0.5 * air.rho * u * u * drag, F.brake * G) * smooth(...F.lee, b.t);
  b.speed = u;
  // What the body makes of the air besides stopping it: it pushes at right angles to the way through it, forward and aside.
  const ahead = b.track * (1 - b.dive) * F.glide, aside = b.side * (1 - b.dive) * F.slide;
  const sin = Math.sin(b.yaw), cos = Math.cos(b.yaw);
  let lx = sin * ahead + cos * aside, ly = 0, lz = -cos * ahead + sin * aside;
  const l = Math.hypot(lx, lz);
  if (l > 1e-5) {
    const along = (lx * ux + lz * uz) / u;
    lx -= (along * ux) / u; ly -= (along * uy) / u; lz -= (along * uz) / u;
    const k = (a * l) / (Math.hypot(lx, ly, lz) || 1);
    lx *= k; ly *= k; lz *= k;
  }
  b.vx += (lx - (a * ux) / u) * dt;
  b.vy += (ly - (a * uy) / u - G) * dt;
  b.vz += (lz - (a * uz) / u) * dt;
  b.x += b.vx * dt * hurry;
  b.y += b.vy * dt * hurry;
  b.z += b.vz * dt * hurry;
}
