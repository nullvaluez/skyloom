import { DEG, G, clamp, smooth, wrap } from '../foot/calc.js';

/**
 * What the aircraft does by itself over a house while its pilot looks at it, gets ready and jumps: a low pass beside it, a climbing turn, and then round it for as long
 * as he likes. Pure: true metres from the middle of the house, x east, z south, y over the sea; headings from north, clockwise. The house lies on the left.
 */
export const ORBIT = {
  bank: [52, 46], wide: 25, least: 110, // degrees in the circle, light and heavy; from so many metres of span an aircraft is heavy; m of the smallest circle: a sailplane could turn over the chimney
  flap: 0.6, spare: 1.13, // of its flaps, as before a landing; and times the speed at which its wings would just carry it in that bank
  early: 5.2, // s before it is beside the house: there one comes out of the cloud
  aside: [45, 1.2, 0.4], low: [38, 1.4], // m beside and over the house in the pass: so much, and so many spans more; and for a heavy one, which turns wide, so much of its circle
  clear: 42, // m over the highest thing on the way of the pass
  high: [210, 330, 400], room: 130, // m over the house in the circle: propellers, jets, heavy ones; and over the highest thing below it
  climb: 0.2, dive: 0.3, // tangents of the steepest way up and down
  comes: 1.9, // how eagerly it goes to its circle
  ahead: 0.5, slows: 3, calm: 2.2, // rad the house may lie off the nose of one that flies there fast; m/s2 it slows down with, and so many radii off it is as slow as in the circle
  hard: 1.12, opens: 2.6, // times its bank where it has to hurry; and rad it turns like that right after the pass
};

/** row: { stall m/s with so much flap (physics/gear.js stallSpeed), spanM, eng, roll deg/s }. */
export function orbitOf({ stall, spanM, eng, roll = 60 }) {
  const heavy = spanM > ORBIT.wide, kind = heavy ? 2 : eng === 'prop' || eng === 'none' ? 0 : 1, most = ORBIT.bank[heavy ? 1 : 0] * DEG, v = ORBIT.spare * stall * Math.sqrt(1 / Math.cos(most)), bank = Math.min(most, Math.atan((v * v) / (G * ORBIT.least))), radius = (v * v) / (G * Math.tan(bank));
  return { kind, v, bank, radius, high: ORBIT.high[kind], aside: Math.max(ORBIT.aside[0] + ORBIT.aside[1] * spanM, heavy ? ORBIT.aside[2] * radius : 0), low: ORBIT.low[0] + ORBIT.low[1] * spanM, rolls: clamp(0.5 * roll, 12, 60) * DEG, turns: heavy ? 0.4 : 0.7 };
}
/** In thin air it has to be faster, and its circle is wider. thin: density over that at sea level. */
export function inThinAir(O, thin) { const v = O.v / Math.sqrt(thin); return { ...O, v, radius: (v * v) / (G * Math.tan(O.bank)) }; }

/** Where it comes out of the cloud: on its way past the house, which lies on its left. course: the heading of the pass; ground, top: m over the sea of the land there and of the highest thing on the way. */
export function comeOut(O, { course, ground, top = ground }) {
  const s = Math.sin(course), c = Math.cos(course), back = ORBIT.early * O.v;
  return { x: -s * back + c * O.aside, z: c * back + s * O.aside, y: Math.max(ground + O.low, top + ORBIT.clear), heading: course };
}

/** How fast it flies there: far out as on a journey, once the house lies ahead; slow in time, for at that speed its turn would be wider than its circle. off: m to the house, askew: rad it lies off the nose, cruise: m/s. */
export const paceOf = (O, off, askew, cruise) => (Math.abs(askew) < ORBIT.ahead ? clamp(Math.sqrt(O.v * O.v + 2 * ORBIT.slows * Math.max(0, off - ORBIT.calm * O.radius)), O.v, Math.max(O.v, cruise)) : O.v);
/** Of its flaps: without them it could not lean over like that at the speed of its circle. pace: m/s it is asked for, speed: m/s it has. */
export const flapOf = (O, pace, speed) => (pace <= O.v && speed < 1.5 * O.v ? ORBIT.flap : 0);

/** One for each outing. Without a course it goes straight to its circle. */
export const createOrbit = (course = null) => ({ phase: course === null ? 'round' : 'past', course: course ?? 0, sec: 0, bank: 0, turned: course === null ? ORBIT.opens : 0 });

/**
 * What it asks of its wings this moment, into `out` { right, up } in g (cmd.fly of flight/core.js): a bank, never more than its own, and as much lift as that takes. An
 * autopilot that points an airliner at a direction at this speed turns it on its back. o: createOrbit(); a: { x, y, z, speed, heading: of its path, gamma: rad its path
 * climbs }; ground: m over the sea of the land at the house; floor: of the highest thing under its way.
 */
export function orbitWay(o, dt, O, a, { ground, floor = ground }, out = { right: 0, up: 1 }) {
  o.sec += dt;
  const d = Math.hypot(a.x, a.z) || 1, R = O.radius; let rate, height;
  if (o.phase === 'past') {
    const s = Math.sin(o.course), c = Math.cos(o.course), along = a.x * s - a.z * c, off = a.x * c + a.z * s - O.aside; // m past the house, and m to the right of its line
    rate = 0.9 * wrap(o.course - Math.atan(off / (3 * a.speed)) - a.heading); height = Math.max(ground + O.low, floor + ORBIT.clear);
    if (along > -0.4 * a.speed) o.phase = 'round';
  }
  if (o.phase === 'round') {
    const from = Math.atan2(a.x, -a.z); let e = wrap(from - Math.PI / 2 - Math.atan((ORBIT.comes * (d - R)) / R) - a.heading); if (e > 2.5) e -= 2 * Math.PI; // straight away from it: it comes round to the left, and does not waver
    const near = smooth(0.7, 0.15, Math.abs(d - R) / R) * smooth(1, 0.3, Math.abs(e));
    rate = O.turns * e - (near * a.speed) / R;
    if (o.turned < ORBIT.opens) { o.turned += Math.max(0, wrap(o.was - a.heading)) || 0; o.was = a.heading; rate = -9; } // past the house it leans over at once and stays so: out to its circle first and back would be a turn away from what one looks at
    height = Math.max(ground + O.high, floor + ORBIT.room);
  }
  const most = O.bank * ORBIT.hard, want = clamp(Math.atan((a.speed * rate) / G), -most, most); o.bank += clamp(want - o.bank, -O.rolls * dt, O.rolls * dt);
  const climbs = clamp((height - a.y) / (3.2 * a.speed), -ORBIT.dive, ORBIT.climb), up = clamp(Math.cos(a.gamma) + ((climbs - a.gamma) * a.speed) / (2.4 * G), 0.6, 1.35);
  out.right = up * Math.tan(o.bank); out.up = up;
  return out;
}
const STICK = { rests: 0.3, breaks: 0.55, sec: 0.35 }; // so far a hand has to move from where it lay; so far out, and so long, is a pilot who wants to fly
/**
 * Does somebody want the stick? A cursor lies somewhere when one comes, on the map's own key or where the eyes went on foot: only a hand that moves from there is a pilot's.
 * h: { at: null, pulls: 0 }; x, y: the stick, -1..1; takesHold: the cursor is only just becoming a stick (flight/stick.js) and comes from the middle to where it lies.
 */
export function wantsIt(h, dt, x, y, takesHold = false) {
  if (takesHold) { h.at = null; h.pulls = 0; return false; }
  h.at ??= [x, y]; if (h.at !== true && Math.hypot(x - h.at[0], y - h.at[1]) >= STICK.rests) h.at = true;
  h.pulls = h.at === true && Math.max(Math.abs(x), Math.abs(y)) > STICK.breaks ? h.pulls + dt : 0; return h.pulls > STICK.sec;
}
/** How far it is round, for whoever waits: m off its circle, and degrees off its course. */
export const offCircle = (O, a) => ({ m: Math.hypot(a.x, a.z) - O.radius, course: wrap(a.heading - (Math.atan2(a.x, -a.z) - Math.PI / 2)) / DEG });
