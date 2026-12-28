import { DEG, clamp, lag, mix, smooth, soft, turn, wrap } from '../foot/calc.js';

/**
 * What one sees of it, in one take: the eye falls out of the cloud with one, swings round to the front of the house and comes to rest over the street; one's own aircraft
 * roars over one's shoulder, past the house, and leans into its turn behind the roofs; the eye goes up over the street with both of them before it, and then over to the
 * aircraft, from beside which one looks down on the house for as long as it circles. Nobody has to wait for any of it: a key ends it where it is. Pure: true metres from the middle of the house, x east, z south, y over the sea; yaw from north, clockwise; radians, the lens in degrees.
 */
export const EYES = {
  far: 260, high: 190, swing: 70, falls: 5, // m from the house and over the land where the eye comes out of the cloud, degrees it goes round the house, and s until it rests
  rest: 46, over: 13, spare: 2.1, // m before the house and over the land where it rests; more before a large one: so many times half its size
  lens: [60, 47], // degrees out of the cloud and at rest
  tilts: [3.6, 5.6], // s in which it looks up for what comes over it
  rises: [6.8, 5.6], crane: [150, 84, 26], // s when it goes up over the street, and how long; m from the house and over the land there, degrees round the house
  leaves: 11.6, joins: 4, // s when it goes over to the aircraft, and how long that takes
  apart: [48, 68], top: 0.17, fill: 0.36, view: [30, 58, 42], across: 0.6, up: 0.6, lone: [92, 124], aside: 0.42, tail: 0.86, edge: 0.79, turns: 80, // beside it: degrees between aircraft and house in a picture of 16:9 and of 32:9; how much one sees of its top (the sine); share of the height its span fills; the lens from .. to, and with the aircraft alone; how far from the middle both may stand; degrees from the nose up to which the house belongs into the picture, and from which it does not; rad the aircraft alone stands beside the middle; of its size its tail stands behind its middle, and how far from the middle of the picture that may be; degrees a second the view turns at most on the way there
};
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const way = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
/** From one direction to another on the shorter arc. */
export function between(a, b, s) {
  const d = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1), w = Math.acos(d); if (w < 1e-4) return unit(a.map((v, i) => mix(v, b[i], s)));
  const p = Math.sin((1 - s) * w) / Math.sin(w), q = Math.sin(s * w) / Math.sin(w); return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
}

/** Which way the aircraft passes the house: along the look at its front, from over the street; without one so that the sun is behind whoever looks. sun: its azimuth, or null by night. Radians. */
export const passCourse = (front, sun) => wrap(front != null ? front + Math.PI : sun != null ? sun + Math.PI + 0.5 : 0);

/** The eye before the house, t s after the cloud has torn. house: { course: of the pass, ground, top: m over the land, half: m of its size }; craft: { x, y, z }. */
export function streetEye(t, house, craft, out) {
  const { course, ground, half } = house, k = 1 - (1 - clamp(t / EYES.falls, 0, 1)) ** 2.6, rests = Math.max(EYES.rest, EYES.spare * half + 24), up = soft((t - EYES.rises[0]) / EYES.rises[1]), [cf, ch, ca] = EYES.crane;
  const near = Math.exp(mix(Math.log(EYES.far + rests), Math.log(rests), k)), far = mix(near, Math.max(cf, 2.4 * rests), up) - 0.35 * Math.max(0, t - EYES.falls) * (1 - up), side = course + Math.PI + DEG * (EYES.swing * (1 - 0.94 * soft(clamp(t / (1.15 * EYES.falls), 0, 1))) - ca * up); // it never quite stands
  out.x = Math.sin(side) * far; out.z = -Math.cos(side) * far; out.y = ground + mix(EYES.over + (EYES.high - EYES.over) * (Math.max(0, near - rests) / EYES.far) ** 0.9, Math.max(ch, 1.6 * house.top + 40), up);
  // First the house, then what comes over it, with the house still at the foot of the picture; from above both.
  const at = unit([-out.x, ground + 0.62 * house.top - out.y, -out.z]), looks = smooth(EYES.tilts[0], EYES.tilts[1], t), jet = unit([craft.x - out.x, craft.y - out.y, craft.z - out.z]), ahead = smooth(-0.1, 0.5, at[0] * jet[0] + at[2] * jet[2]);
  const yaw = Math.atan2(at[0], -at[2]), pitch = Math.asin(at[1]), jy = Math.atan2(jet[0], -jet[2]), jp = Math.asin(jet[1]);
  out.fov = mix(EYES.lens[0], EYES.lens[1], smooth(0, EYES.falls, t));
  const room = 0.36 * out.fov * DEG; // so far from the middle the house may go
  out.yaw = yaw + looks * ahead * clamp(0.42 * wrap(jy - yaw), -1.5 * room, 1.5 * room); out.pitch = mix(pitch, Math.min(pitch + room, mix(pitch, jp, 0.55)), looks);
  return out;
}

/**
 * Behind and beside the aircraft, outside its turn: it stands to the right, the house to the left, and one sees the top of it. While the house lies too far behind the
 * wing for one picture, the aircraft has it alone. craft: { x, y, z, course, bank (right wing down is plus), size: m of its span or length }; aspect of the picture.
 */
export function besideEye(house, craft, aspect, out) {
  const wide = clamp((aspect - 16 / 9) / (16 / 9), 0, 1), apart = mix(EYES.apart[0], EYES.apart[1], wide) * DEG, lean = clamp(-craft.bank, 0, 1.2);
  const to = Math.atan2(-craft.x, craft.z), left = clamp(wrap(craft.course - to), -0.4, 3), both = smooth(EYES.lone[1] * DEG, EYES.lone[0] * DEG, left); // of its nose the house lies so far to the left
  const psi = 0.26 + 0.16 * Math.tanh((left - apart - 0.26) / 0.16), a = Math.sin(psi) * Math.sin(lean), b = Math.cos(lean), e = clamp(Math.atan2(a, b) + Math.asin(Math.min(0.9, EYES.top / Math.hypot(a, b))), 0.24, 0.98);
  const { lens } = out, fov = clamp(lens ?? 42, EYES.view[0], EYES.view[1]), far = craft.size / (EYES.fill * 2 * Math.tan((fov / 2) * DEG)), look = craft.course - psi, flat = Math.cos(e) * far;
  out.x = craft.x - Math.sin(look) * flat; out.y = craft.y + Math.sin(e) * far; out.z = craft.z + Math.cos(look) * flat;
  const jet = unit([craft.x - out.x, craft.y - out.y, craft.z - out.z]), home = unit([-out.x, house.ground + 0.5 * house.top - out.y, -out.z]), alone = way(look - EYES.aside * mix(0.55, 1, wide), -e + 0.12), mid = between(alone, unit([jet[0] + home[0], jet[1] + home[1], jet[2] + home[2]]), both);
  out.yaw = Math.atan2(mid[0], -mid[2]); out.pitch = Math.asin(clamp(mid[1], -1, 1));
  // The lens that holds both.
  const r = [Math.cos(out.yaw), 0, Math.sin(out.yaw)], u = [r[2] * mid[1], r[0] * mid[2] - r[2] * mid[0], -r[0] * mid[1]];
  const back = EYES.tail * craft.size, tail = unit([craft.x - Math.sin(craft.course) * back - out.x, craft.y - out.y, craft.z + Math.cos(craft.course) * back - out.z]);
  const need = (v, w, h) => { const deep = Math.max(0.2, dot(v, mid)); return Math.max(Math.abs(dot(v, r)) / deep / (w * aspect), Math.abs(dot(v, u)) / deep / h); }, wide_ = (n) => clamp((2 * Math.atan(n)) / DEG, EYES.view[0], EYES.view[1]), own = need(tail, EYES.edge, EYES.edge);
  out.fov = Math.max(wide_(own), mix(EYES.view[2], wide_(Math.max(own, need(jet, EYES.across, EYES.up), need(home, EYES.across, EYES.up))), both)); out.lens = lens === undefined ? out.fov : lens + (out.fov - lens) * 0.08; // its place hangs on the lens and the lens on its place: they come together over some pictures
  return out;
}

/** The whole take, t s after the cloud has torn, into out { x, y, z, yaw, pitch, fov }. own: what belongs to this take and is kept from picture to picture ({}). True once one is beside the aircraft for good. */
export function arrivalEye(t, dt, house, craft, aspect, out, own) {
  const s = own.street ??= {}, b = own.beside ??= {}; besideEye(house, craft, aspect, b);
  own.psi = b.yaw;
  /** The head turns no faster than one can bear: what it lacks it makes up for later. */
  const calm = () => { const to = way(out.yaw, out.pitch), was = own.looks, by = was ? Math.acos(clamp(dot(was, to), -1, 1)) : 0, most = EYES.turns * DEG * dt; own.looks = by > most ? unit(between(was, to, most / by)) : to; out.yaw = Math.atan2(own.looks[0], -own.looks[2]); out.pitch = Math.asin(clamp(own.looks[1], -1, 1)); return by <= most; };
  if (t >= EYES.leaves + EYES.joins) { Object.assign(out, b); if (!own.there) own.there = calm(); return true; }
  streetEye(Math.min(t, EYES.leaves + EYES.joins), house, craft, s);
  if (t <= EYES.leaves) { Object.assign(out, s); own.looks = way(s.yaw, s.pitch); return false; }
  // It goes after the aircraft: seen from that, a straight way that is as quick as it is far.
  const q = (t - EYES.leaves) / EYES.joins, u = soft(q), r0 = [s.x - craft.x, s.y - craft.y, s.z - craft.z], r1 = [b.x - craft.x, b.y - craft.y, b.z - craft.z], l0 = Math.hypot(...r0), l1 = Math.hypot(...r1);
  const d = Math.exp(mix(Math.log(l0), Math.log(l1), u)), v = between(unit(r0), unit(r1), u); out.x = craft.x + v[0] * d; out.y = Math.max(craft.y + v[1] * d, house.ground + EYES.over); out.z = craft.z + v[2] * d;
  const look = between(way(s.yaw, s.pitch), between(unit([craft.x - out.x, craft.y - out.y, craft.z - out.z]), way(b.yaw, b.pitch), smooth(0.45, 1, q)), soft(clamp(1.5 * q, 0, 1)));
  out.yaw = Math.atan2(look[0], -look[2]); out.pitch = Math.asin(clamp(look[1], -1, 1)); out.fov = mix(s.fov, b.fov, u); calm();
  return false;
}
/** How hard the air shakes whoever stands there while it goes over him: degrees. far: m from the eye. */
export const roars = (far, size) => clamp((2.4 * size) / Math.max(20, far) - 0.05, 0, 1.4);
export { lag, turn };
