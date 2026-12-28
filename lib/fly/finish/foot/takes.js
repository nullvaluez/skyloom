import { DEG, clamp, mix, smooth, soft, turn, wrap } from './calc.js';

/**
 * The ways of the eye that are not physics: out over the side, up again, beside the aircraft on the ground. Each answers for its own time
 * { x, y, z, yaw, pitch, roll, fov }: true metres in the frame it says, radians, degrees. What moves (the aircraft) is handed in, so a take ends with its speed.
 */

/** Between two distances by their logarithm: what is near is approached slowly. c: m within which that no longer counts. */
export const logway = (from, to, s, c) => Math.exp(mix(Math.log(from + c), Math.log(to + c), s)) - c;
/** There at once, and slowly to rest: a key was pressed. It starts with its middle speed. */
export const prompt = (t) => { const x = clamp(t, 0, 1); return 1 - (1 + 2.8 * x) * (1 - x) ** 4; };
/** As even as a turn can be: no faster than it must, soft at both ends. ramp: share of the time each end takes. */
export const even = (t, ramp = 0.22) => { const x = clamp(t, 0, 1), v = 1 / (1 - ramp); return x < ramp ? (v * x * x) / (2 * ramp) : x > 1 - ramp ? 1 - (v * (1 - x) * (1 - x)) / (2 * ramp) : v * (x - ramp / 2); };

/**
 * From behind the aircraft (or from its seat) to the edge. In the aircraft's own axes, heading 0. from: { x, y, z, yaw, pitch, fov }; exit: a row of exits.js; fov: the lens at the edge.
 * One comes along the left side, never over the wing: first out to the side, then in.
 */
export const SILL = { rate: 2.9, near: 1.4, least: 1.05, most: 2.4, look: [-0.62, -0.72], fov: 50 };
export function sillTake(from, exit, fov = SILL.fov) {
  const [ex, ey, ez] = exit.at, d0 = Math.max(0.01, Math.hypot(from.x - ex, from.y - ey, from.z - ez));
  const sec = clamp((2.05 * Math.log((d0 + SILL.near) / SILL.near)) / SILL.rate, SILL.least, SILL.most);
  const ux = (from.x - ex) / d0, uy = (from.y - ey) / d0, uz = (from.z - ez) / d0;
  const aside = d0 > 6 ? 0.34 * d0 : 0, down = exit.kind === 'hatch' && d0 > 6 ? 0.2 * d0 : 0; // clear of wing and tail; a hatch is reached from below
  return { sec, at(t, out = {}) {
    const d = logway(d0, 0, prompt(t / sec), SILL.near), bow = Math.sin(Math.PI * clamp(d / d0, 0, 1));
    out.x = ex + ux * d - bow * aside; out.y = ey + uy * d - bow * down; out.z = ez + uz * d;
    // The eyes are there first: to the edge, then over it.
    out.yaw = turn(from.yaw, SILL.look[0], soft(t / (0.92 * sec))); out.pitch = mix(from.pitch, SILL.look[1], soft((t - 0.08 * sec) / (0.86 * sec))); out.roll = 0; out.fov = mix(from.fov, fov, prompt(t / sec));
    return out;
  } };
}

/**
 * Up from the pavement to the aircraft, which goes on flying. The speed belongs to the way behind one: the first 25 m like a lift that means it, 6 m/s2, then
 * faster with every metre, and in behind the aircraft as slowly as one comes up to anything near.
 */
export const RISE = { crouch: 0.3, dip: 0.035, push: 5.2, grow: 2.4, comes: 2.3, near: 0.9, end: 0.5, most: 800, up: 0.5 };
const HZ = 240, LEAVES = 0.35; // steps of the table a second; s until the feet have left the ground
/** jet(t) -> { x, y, z, heading } then; off: where the eye ends, in the axes of the aircraft's course: { right, up, back } m and { pitch, fov }. */
export function riseTake(from, jet, off) {
  const R = RISE, o = { x: 0, y: 0, z: 0, heading: 0 };
  const behind = (t) => { const j = jet(t), s = Math.sin(j.heading), c = Math.cos(j.heading); o.x = j.x + c * off.right - s * off.back; o.y = j.y + off.up; o.z = j.z + s * off.right + c * off.back; o.heading = j.heading; return o; };
  // How far one is after so many pictures: the way is as long as it is when one arrives, so it is asked twice.
  const table = [];
  let D = 0, H = 1, hop = 0;
  for (let again = 0; again < 2; again++) {
    behind(table.length ? table.length / HZ + R.crouch : 7);
    D = Math.max(20, Math.hypot(o.x - from.x, o.y - from.y, o.z - from.z)); H = clamp(o.y - from.y, 10, D); hop = Math.max(0, 0.3 * D - H); // to something that stands far off one goes in an arc, not through the town
    table.length = 0;
    for (let x = 0, n = 0; D - x > R.end && n < 14 * HZ; n++) {
      table.push(x);
      if (n < LEAVES * HZ) { x = (R.push * ((n + 1) / HZ) ** 3) / (6 * LEAVES); continue; }
      const a = Math.sqrt(2 * R.push * x - (R.push * LEAVES) ** 2 / 12) * (1 + (x / 50) ** 1.7), b = R.grow * (x + 9), c = R.comes * (D - x + R.near), e = Math.sqrt(2 * R.most * (Math.min(x, D - x) + 6));
      x += (a ** -3 + b ** -3 + c ** -3 + e ** -3) ** (-1 / 3) / HZ;
    }
    table.push(D - R.end);
  }
  const sec = R.crouch + (table.length - 1) / HZ, end = behind(sec).heading;
  return { sec, at(t, out = {}) {
    const q = clamp((t - R.crouch) * HZ, 0, table.length - 1.001), i = Math.floor(q), x = table[i] + (table[i + 1] - table[i]) * (q - i);
    behind(Math.min(t, sec));
    // Straight up first, out of the street; then over to the aircraft, and in behind it with its own speed.
    const s = clamp(x / (D - R.end), 0, 1), up = 1 - (1 - s) ** (D / H), over = s ** 1.6;
    out.x = mix(from.x, o.x, over); out.z = mix(from.z, o.z, over);
    out.y = mix(from.y, o.y, up) + 4 * hop * s * (1 - s) - R.dip * Math.sin(Math.PI * clamp(t / R.crouch, 0, 1)) ** 2;
    // The eyes go up before the feet leave the ground, and turn into its course the short way, evenly.
    out.yaw = turn(from.yaw, end, even(t / sec)); out.pitch = mix(mix(from.pitch, R.up, soft(t / 1.9)), off.pitch, soft((t - 0.45 * sec) / (0.55 * sec)));
    out.roll = 0; out.fov = mix(from.fov, off.fov, soft(t / sec));
    return out;
  } };
}

/**
 * Beside the aircraft on the ground: from the eye that has walked round it to the place one steps down to. In the axes of the aircraft, heading 0, y over the ground:
 * { x, y, z, yaw, pitch, fov }. First round it, wide enough for wings and tail (clear: m from its middle), then in.
 */
export const STAND = { round: 30, least: 1.9, most: 3.6 };
export function groundTake(from, to, clear = 0) {
  const a0 = Math.atan2(from.x, -from.z), a1 = Math.atan2(to.x, -to.z), r0 = Math.max(0.1, Math.hypot(from.x, from.z)), r1 = Math.hypot(to.x, to.z), by = Math.abs(wrap(a1 - a0));
  const sec = clamp(0.9 + 0.55 * Math.log(1 + r0) * 0.55 + by * 0.75, STAND.least, STAND.most), wide = smooth(0.4, 1.5, by) * Math.max(0, clear - Math.max(r0, r1));
  return { sec, at(t, out = {}) {
    const u = clamp(t / sec, 0, 1), s = soft(u / 0.74), v = soft((u - 0.16) / 0.84), a = turn(a0, a1, s), r = logway(r0, r1, v, 2) + wide * Math.sin(Math.PI * soft(u)) ** 2;
    out.x = Math.sin(a) * r; out.z = -Math.cos(a) * r; out.y = mix(from.y, to.y, soft((u - 0.06) / 0.62)); // down before it comes near: one goes in under a wing, not through it
    out.yaw = turn(from.yaw, to.yaw, soft(u)); out.pitch = mix(from.pitch, to.pitch, soft(u)); out.roll = 0; out.fov = mix(from.fov, to.fov, v);
    return out;
  } };
}
/** Up beside the cockpit and in: from the foot of the ladder straight up, then over the edge. The same axes. */
export function climbTake(from, to) {
  const sec = 1.35 + 0.09 * Math.abs(to.y - from.y);
  return { sec, at(t, out = {}) {
    const u = clamp(t / sec, 0, 1), over = soft((u - 0.35) / 0.65), up = soft(u / 0.85);
    out.x = mix(from.x, to.x, over) + (Math.sign(from.x) || -1) * Math.sin(Math.PI * u); out.z = mix(from.z, to.z, over); out.y = mix(from.y, to.y, up); // a step aside: the Shrike has a small wing there
    out.yaw = turn(from.yaw, to.yaw, soft(u)); out.pitch = mix(from.pitch, to.pitch, soft(u)); out.roll = 0; out.fov = mix(from.fov, to.fov, soft(u));
    return out;
  } };
}
/** Where the camera of the flight stands behind an aircraft (chase-rig.js), near enough: { x, y, z: body axes, m, yaw, pitch, fov }. aspect: of the picture. */
export function chaseSpot({ lengthM, spanM }, aspect, fov = 55) {
  const wide = clamp((aspect - 16 / 9) / (16 / 9), 0, 1), half = Math.tan((fov / 2) * DEG) * mix(1, 0.815, wide), span = lengthM > 40 ? mix(0.56, 0.78, wide) : mix(0.5, 0.7, wide);
  const far = Math.max(spanM / (2 * half * span), 1.06 * lengthM), el = 10 * DEG, psi = mix(9, 14, wide) * DEG;
  return { x: -Math.sin(psi) * Math.cos(el) * far, y: Math.sin(el) * far, z: Math.cos(psi) * Math.cos(el) * far, yaw: 0, pitch: -0.07, fov: (2 * Math.atan(half)) / DEG };
}
