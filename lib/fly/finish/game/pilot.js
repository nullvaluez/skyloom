import { G, atmosphere, aeroAt, clamp } from '../flight/core.js';

/**
 * The hand that flies a line: the bot that sets the medals, the help a new pilot gets, and the aircraft while its
 * closing shot is filmed. It asks the flight core for g, like the autopilot does, and never moves anything itself.
 */

/** The fastest speed (m/s) an airframe can carry past each point of a line, braking in time. `push` = share of its limits it uses. A generator: a long line is a slice of work a frame. */
export function* planSpeeds(line, F, push = 0.86) {
  const n = line.count;
  const plan = new Float32Array(n);
  const k = {};
  const p = {};
  const t = {};
  for (let i = 0; i < n; i++) {
    const s = i * line.step;
    line.bend(s, k);
    line.at(s, p);
    line.dir(s, t);
    const at = atmosphere(p.y);
    const top = F.ne / Math.sqrt(at.rho / 1.225);
    // Gravity's share across the path, and how the bend adds to it: the load is |k v2/g + up|.
    const upY = 1 - t.y * t.y;
    const up2 = upY; // |up across the path|^2
    const kk = k.x * k.x + k.y * k.y + k.z * k.z;
    const ku = k.y; // the bend is across the path already
    let v = top;
    for (let j = 0; j < 4; j++) {
      // What the wing gives at this speed, and what the airframe allows.
      const lift = (0.5 * at.rho * v * v * F.S * aeroAt(F, v / at.a).clmax * F.lim) / (F.m * G);
      const N = push * Math.min(F.nmax, Math.max(1.15, lift));
      const w = kk > 1e-12 ? (-ku + Math.sqrt(Math.max(0, ku * ku - kk * (up2 - N * N)))) / kk : Infinity;
      v = 0.5 * v + 0.5 * Math.min(top, Math.sqrt(w * G));
    }
    plan[i] = Math.min(top, v);
    if (i % 50 === 49) yield;
  }
  const slow = 0.6 * clamp(F.nmax / 7, 0.3, 1.3) * G;
  for (let i = n - 2; i >= 0; i--) plan[i] = Math.min(plan[i], Math.sqrt(plan[i + 1] ** 2 + 2 * slow * line.step));
  return plan;
}
export function speedPlan(...args) {
  const it = planSpeeds(...args);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
export function planAt(line, plan, s) {
  const u = clamp(s / line.step, 0, line.count - 1.001);
  const i = Math.floor(u);
  return plan[i] + (plan[i + 1] - plan[i]) * (u - i);
}

// An answer is late by sec, 1 / (how fast the type rolls) and .5 / (how fast it pulls); hold: how tightly it keeps the
// line, up to most, with no more than fix of its best load; ahead: s of roll the pull counts on. Found by flying every
// line in every aircraft (tools: 5.9 m off at most on average, 11 m at worst).
const HAND = { sec: 0.16, roll: 1.1, pull: 0.5, hold: 0.2, most: 1.25, fix: 0.6, ahead: 0.18 };
const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const c = {};
const t = {};
const k = {};
const p1 = {};
const v1 = {};
/**
 * The stick for this moment. p: position in course metres, core: the flight core that flies (velocity and path rate; x east,
 * y up, z south). An aircraft answers late, so everything is judged where it will be by then: the bend that waits there and
 * how far off the line it will be. That way a correction never works against the bend that is about to begin.
 * out: { fly: { right, up, load }, preset, brake, s }. grip: how hard it holds the line, 1 is a racer.
 */
export function follow(line, plan, F, p, core, s, out, { top = Infinity, grip = 1 } = {}) {
  const v = core.vel;
  const r = core.pathRate;
  const V = Math.max(20, Math.hypot(v.x, v.y, v.z));
  const at = line.nearest(p, s, 80, 0.25 * V + 200);
  out.s = at;
  // The turn it is in, carried on for as long as an answer takes.
  const late = HAND.sec + HAND.roll / F.wp + HAND.pull / F.ka;
  const ax = r.y * v.z - r.z * v.y;
  const ay = r.z * v.x - r.x * v.z;
  const az = r.x * v.y - r.y * v.x;
  v1.x = v.x + ax * late; v1.y = v.y + ay * late; v1.z = v.z + az * late;
  p1.x = p.x + 0.5 * (v.x + v1.x) * late; p1.y = p.y + 0.5 * (v.y + v1.y) * late; p1.z = p.z + 0.5 * (v.z + v1.z) * late;
  let then = at + V * late;
  line.at(then, c);
  line.dir(then, t);
  then += (p1.x - c.x) * t.x + (p1.y - c.y) * t.y + (p1.z - c.z) * t.z;
  line.at(then, c);
  line.dir(then, t);
  line.bend(then, k);
  const w = clamp(HAND.hold * F.wp, 0.28, HAND.most) * grip;
  const vt = v1.x * t.x + v1.y * t.y + v1.z * t.z;
  // Off the line and across it, answered within limits.
  let x = w * w * (c.x - p1.x) - 2 * 0.85 * w * (v1.x - vt * t.x);
  let y = w * w * (c.y - p1.y) - 2 * 0.85 * w * (v1.y - vt * t.y);
  let z = w * w * (c.z - p1.z) - 2 * 0.85 * w * (v1.z - vt * t.z);
  const fix = Math.min(1, (HAND.fix * F.nmax * G) / Math.max(1e-6, Math.hypot(x, y, z)));
  x = x * fix + k.x * V * V;
  y = y * fix + k.y * V * V + G;
  z = z * fix + k.z * V * V;
  const vx = v.x / V;
  const vy = v.y / V;
  const vz = v.z / V;
  const h = Math.max(0.05, Math.hypot(vx, vz));
  const right = (x * -vz + z * vx) / h / G;
  const up = (y * h - ((x * vx + z * vz) / h) * vy) / G;
  // The wings go where the load is wanted. Down is a push with the wings near level as long as one can push that hard, and
  // on one's back where the line falls away faster; whichever is nearer. Where the line runs straight, a metre to the side
  // is not worth standing on a wing. And the pull waits for the wings: only what now points the right way counts.
  const now = core.bank + HAND.ahead * core.p;
  const much = Math.hypot(right, up);
  const bends = (V * V * Math.abs(k.z * vx - k.x * vz)) / h / G;
  let bank = Math.atan2(right, up);
  if (much < 1.6 && bends < 0.5) bank = clamp(2 * up, -1, 1) * Math.atan2(right, Math.max(Math.abs(up), 0.9)); // with a push the wings steer the other way
  else if (up < 0 && much < -0.75 * F.nmin && off(bank + Math.PI, now) < off(bank, now) + 0.3) bank = Math.atan2(-right, -up);
  out.fly ??= {};
  out.fly.right = Math.sin(bank);
  out.fly.up = Math.cos(bank);
  out.fly.load = Math.max(0.75 * F.nmin, right * Math.sin(now) + up * Math.cos(now));
  const want = Math.min(top, plan ? planAt(line, plan, at + V * 0.25) : top);
  out.preset = V < want - 3 ? 'boost' : 'cruise';
  out.brake = clamp((V - want - 4) / 18, 0, 1);
  out.want = want;
  return out;
}

/** How far beside the line, m, an aircraft at p will be in `sec`, if it goes on turning as it does. s: where it is along the line. */
export function drift(line, p, core, s, sec) {
  const v = core.vel;
  const r = core.pathRate;
  const half = 0.5 * sec * sec;
  p1.x = p.x + v.x * sec + (r.y * v.z - r.z * v.y) * half;
  p1.y = p.y + v.y * sec + (r.z * v.x - r.x * v.z) * half;
  p1.z = p.z + v.z * sec + (r.x * v.y - r.y * v.x) * half;
  let then = s + Math.hypot(v.x, v.y, v.z) * sec;
  for (let i = 0; i < 2; i++) {
    line.at(then, c);
    line.dir(then, t);
    then += (p1.x - c.x) * t.x + (p1.y - c.y) * t.y + (p1.z - c.z) * t.z;
  }
  line.at(then, c);
  return Math.hypot(p1.x - c.x, p1.y - c.y, p1.z - c.z);
}
