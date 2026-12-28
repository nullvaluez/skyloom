import { DEG, G, clamp, lag, smooth, wrap } from './calc.js';

/**
 * The own aircraft while its pilot is out: a true, coordinated flight on a few rules, level at first, then round him or over him.
 * It is no simulation: speed, turn and climb stay inside what the type can do, and the bank is the one such a turn needs.
 */
export const HOLD = {
  speed: 1.35, over: 1.2, // times its approach speed: round him, and over him with the hook out
  bank: [45, 40], most: [62, 57], // degrees in the circle, light and heavy; and where it has to hurry
  height: [190, 380, 440], above: 150, hook: [105, 110, 130], // m over the ground: propellers and sailplanes, jets, heavy ones; and over the highest thing below the circle; and at which it passes over him
  climb: [7, 14, 9], falls: [14, 24, 21], // m/s
  gains: [2.2, 5, 1.8], slows: [2.5, 6, 2.2], // m/s2
  room: 90, zoom: 30, // m over the ground it leaves its pilot at, at least; m/s it may go up by to get there
};
/** What a type may do here; below: m over the sea of what is right under it, told by whoever knows. row: { approach m/s, roll deg/s, spanM, eng } */
export function holdOf({ approach, roll, spanM, eng }) {
  const kind = spanM > 25 ? 2 : eng === 'prop' || eng === 'none' ? 0 : 1, heavy = kind === 2 ? 1 : 0, v = HOLD.speed * approach;
  return { kind, v, low: v, below: -Infinity, bank: HOLD.bank[heavy] * DEG, most: HOLD.most[heavy] * DEG, radius: (v * v) / (G * Math.tan(HOLD.bank[heavy] * DEG)), height: HOLD.height[kind], roll: clamp(0.45 * roll, 12, 70) * DEG, climb: HOLD.climb[kind], falls: HOLD.falls[kind], gains: HOLD.gains[kind], slows: HOLD.slows[kind], hook: HOLD.over * approach, line: HOLD.hook[kind] };
}
/** In thin air it has to be faster to be carried, and its circle is wider. thin: density over that at sea level. */
export function inAir(H, thin) { H.v = H.low / Math.sqrt(thin); H.radius = (H.v * H.v) / (G * Math.tan(H.bank)); return H; }
const PULL = 220; // m/s2 at most, where something tall comes up before a dive: more than any airframe, but the pilot is as good as out
export const createJet = () => ({ x: 0, y: 0, z: 0, heading: 0, bank: 0, bankV: 0, pitch: 0, speed: 0, vy: 0, ay: 0, turn: 0, push: 0 });

/** One step: turns at `rate` rad/s (+ right), goes to height y and speed v. floor: m above the sea it must not go below. haste: how much harder than usual it uses its engines. */
function fly(j, dt, H, rate, y, v, most, floor = -Infinity, haste = 1) {
  const a = clamp(v - j.speed, -haste * H.slows, haste * H.gains) * smooth(0, 3, Math.abs(v - j.speed) + 0.5);
  j.push = a;
  j.speed += a * dt;
  const to = clamp(Math.atan((j.speed * rate) / G), -most, most);
  // The wings go over with the type's own roll, softly at both ends; whoever is on his back rolls out first.
  const over = Math.abs(j.bank) > 1.2 ? 2.4 : 1, w = clamp(2.2 * wrap(to - j.bank), -over * H.roll, over * H.roll);
  j.bankV = lag(j.bankV, w, 5, dt);
  j.bank = wrap(j.bank + j.bankV * dt);
  j.turn = Math.cos(j.bank) > 0 ? (G * Math.tan(clamp(j.bank, -1.2, 1.2))) / j.speed : 0;
  j.heading = wrap(j.heading + j.turn * dt);
  // Rising land pulls it up as hard as it takes: nobody is in it.
  const under = floor + HOLD.room * 0.6 - j.y, lift = under > 0 ? Math.min(HOLD.zoom, 0.9 * under) : -Infinity;
  const hard = Math.max(1.4 - 0.7 * smooth(20, 120, Math.abs(j.vy)), -j.vy / Math.max(20, 0.62 * (j.y - floor - 25))); // out of a dive before the ground comes
  const falls = H.falls + clamp((j.y - y - 700) / 7, 0, 170); // from cruise height it comes down like a stone: nobody sees it up there
  j.ay = lag(j.ay, clamp((Math.max(lift, clamp((y - j.y) * 0.5, -falls, H.climb)) - j.vy) * hard, -PULL, PULL), 9, dt);
  j.vy += j.ay * dt;
  j.pitch = Math.asin(clamp(j.vy / j.speed, -0.98, 0.98));
  const flat = j.speed * Math.cos(j.pitch);
  j.x += Math.sin(j.heading) * flat * dt;
  j.z -= Math.cos(j.heading) * flat * dt;
  j.y += j.vy * dt;
  if (j.y < H.below + 9) { j.y += (H.below + 9 - j.y) * Math.min(1, 5 * dt); j.vy = Math.max(0, j.vy); } // whoever pressed the key a yard over the grass
}
/** Straight on, level, slower: the pilot leans out. y: m it holds; it goes up to where one can leave it. */
export function stepLevel(j, dt, H, { y, floor }) {
  const low = floor + HOLD.room - j.y, { climb } = H;
  if (low > 0) H.climb = Math.min(HOLD.zoom, climb + 0.6 * low); // a pull up out of a low pass, as long as it takes
  fly(j, dt, H, 0, Math.max(y, floor + HOLD.room + 5), H.v, H.most, floor);
  H.climb = climb;
}
/** Along a line that has (x, z) on its left, `aside` m off, at height y; whoever is turned the other way comes round to the left. Into line.along: m it is past the place. */
export function stepRun(j, dt, H, line, floor) {
  const s = Math.sin(line.course), c = Math.cos(line.course), dx = j.x - line.x, dz = j.z - line.z, off = dx * c + dz * s - line.aside; let e = wrap(line.course - Math.atan(off / (3 * j.speed)) - j.heading);
  if (e > 2.5) e -= 2 * Math.PI;
  fly(j, dt, H, 0.9 * e, line.y, H.v, H.most, floor); line.along = dx * s - dz * c;
}
/** Round (x, z) at height y. side: 1 turns right, -1 left. */
export function stepHolding(j, dt, H, { x, z, y, side = -1, floor }) {
  const dx = j.x - x, dz = j.z - z, d = Math.hypot(dx, dz) || 1, R = H.radius;
  const from = Math.atan2(dx, -dz); // bearing of the aircraft from the middle
  const course = from + side * (Math.PI / 2 + Math.atan(1.9 * (d - R) / R));
  const e = wrap(course - j.heading);
  const near = smooth(0.6, 0.15, Math.abs(d - R) / R) * smooth(0.9, 0.3, Math.abs(e));
  const late = clamp((d - 2.2 * R) / 14, 0, 170); // whoever fell for a minute has gone far: it comes after him
  fly(j, dt, H, 0.75 * e + (side * near * j.speed) / R, y, H.v + late, H.most, floor, late || j.speed > H.v + 12 ? 7 : 1);
}
/** Straight over (x, z) at height y, by the shortest way, at `speed`. Returns m still to go. */
export function stepPass(j, dt, H, { x, z, y, speed = H.hook, floor }) {
  const dx = x - j.x, dz = z - j.z, d = Math.hypot(dx, dz);
  const e = wrap(Math.atan2(dx, -dz) - j.heading);
  // Heavy wings take seconds to come level, and it goes on turning meanwhile: begin that much earlier.
  const lead = 0.62 * j.turn * (Math.abs(j.bank) / H.roll + 0.2);
  // Down on a slope that ends three seconds before him; whoever is above it comes down as fast as he may.
  const steep = (0.85 * H.falls) / j.speed, way = Math.max(0, d * (1 + 0.35 * Math.abs(e)) - 2.6 * j.speed);
  const close = smooth(0.6, 1.6, d / j.speed); // right before him it holds its way
  fly(j, dt, H, 1.6 * (e - lead) * close, Math.min(y + way * steep, Math.max(j.y, y)), speed, H.most, floor);
  return Math.abs(e) > 1.3 && d > 40 ? d : d * Math.cos(e);
}
/** Away with whoever hangs on the line: straight on and up, with all it has, so that it flies when he sits in it again. */
export function stepAway(j, dt, H, { y, floor }) { fly(j, dt, H, 0, y, 1.08 * H.v, H.most, floor, 9 / H.gains); }

/**
 * When could it be over him, and is the way free? The flight is tried ahead of time from where it is now and from the places it will come to
 * on its circle, one try a turn of the generator. low(x, z): m above the sea it has to stay over. The answer: { wait: s it goes on circling, sec: s
 * from the start to the hook, x, y, z: where it takes the line (the balloon drifts there), heading } or null.
 */
export function* seekPass(j, H, { x, z, y }, low = null, circle = null) {
  const o = createJet(), from = Object.assign(createJet(), j), every = 3.5, to = { x, z, y };
  for (let wait = 0; wait < 26; wait += every) {
    Object.assign(o, from);
    let t = 0, went = Infinity, ok = true;
    for (let n = 1; t < 30 && went > 0; t += 0.05, n++) {
      went = stepPass(o, 0.05, H, to);
      if (low && went > 0 && n % 6 === 0 && o.y - 6 < low(o.x, o.z)) { ok = false; break; }
    }
    if (ok && t < 30 && Math.hypot(o.x - x, o.z - z) < 22 && Math.abs(o.y - y) < 15) {
      const at = { x: o.x, z: o.z, y: o.y, heading: o.heading, bank: o.bank, speed: o.speed };
      // and away again: ten seconds straight on, climbing
      for (let q = 0; low && ok && q < 10; q += 0.4) { o.x += Math.sin(o.heading) * o.speed * 0.4; o.z -= Math.cos(o.heading) * o.speed * 0.4; o.y += 0.7 * H.climb * 0.4; if (o.y - 6 < low(o.x, o.z)) ok = false; }
      if (ok) return { wait, sec: wait + t, ...at };
    }
    if (!circle) return null;
    for (let q = 0; q < every; q += 0.05) stepHolding(from, 0.05, H, circle);
    yield wait;
  }
  return null;
}
/** The same in one go, for checks. */
export function planPass(...args) { const g = seekPass(...args); for (;;) { const { done, value } = g.next(); if (done) return value; } }
