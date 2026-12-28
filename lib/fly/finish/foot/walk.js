import { DEG, G, clamp, lag, mix, slew, smooth, soft, wrap } from './calc.js';

/**
 * Whoever stands on his own feet: from the touch of the ground on, and swimming. Pure; positions in absolute scene points, k map units a true metre.
 * What is under him and in his way he asks surface.js.
 */
export const WALK = {
  eye: 1.65, slow: 1.6, fast: 3.9, back: 0.75, // m; m/s; share of it backwards
  starts: 9, stops: 13, // 1/s
  radius: 0.3, step: 0.55, tread: 0.12, steep: [24 * DEG, 40 * DEG], // m; a slope uphill slows from the first angle on and ends at the second
  stride: [0.78, 1.5], dip: [0.016, 0.042], // m a step, m the eye gives with it, walking and running
  kerb: { high: 0.3, on: 0.4 }, // m a step in the land itself may be high, m beyond it that must be as easy to stand on
  edge: 0.7, // m down that is a step no more: he drops
  rope: 45, down: 4.2, // m: from higher up the parachute opens again, from lower down he is let down, m/s
  swim: { eye: 0.3, slow: 0.9, fast: 1.7 },
  climb: { pushes: 0.22, along: 0.7, again: 0.5, sec: [0.55, 0.38], over: 0.95, most: 0.15 }, // s against a fence until he climbs it; whoever keeps more than this share of his way walks along it; s until he tries once more; s it takes, and for each metre of it; m the eye is over the feet on top; m the feet pass below its highest point
};
/** The touch: decel m/s2 while the feet run it out, and on the seat of the trousers; eye m then; s to get up again; m/s of sinking from which on nobody stays on his feet. */
export const TOUCH = { runs: 6.5, slides: 4.6, seat: 0.78, up: 1.15, most: 3.1, legs: 9.5 };

export const createBody = () => ({
  x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, yaw: 0, // the feet; m/s true
  eye: WALK.eye, eyeV: 0, dip: 0, // m of the eye over the feet; m it gives this moment
  lift: 0, // m the drawn feet still have to go to the ground, after the land below was loaded finer
  way: 0, foot: 1, speed: 0, long: WALK.stride[0], // m since the last step; which foot; m/s; m this step is long
  how: 'stands', since: 0, // 'stands' 'runs' (out of the touch) 'sits' (sliding) 'rises' 'drops' 'swims' 'climbs'
  met: 0, kept: 1, push: 0, climb: null, // s a wall still counts as touched; share of his way he gets; s he has pushed against what stopped him; the way over it
  from: 0, // m/s the touch began with, or m the eye rises from
  on: { y: 0, kind: 'grass', roof: false, over: false, column: null },
});

/** The feet have the ground. good: he keeps his feet. */
export function touchDown(b, { x, y, z, vx, vy, vz, yaw }, good, surface, k, now) {
  Object.assign(b, { x, y, z, vx, vz, vy: 0, yaw, way: 0, since: 0, lift: 0, dip: 0, met: 0, kept: 1, push: 0, eye: WALK.eye, speed: Math.hypot(vx, vz), from: Math.hypot(vx, vz) });
  surface.under(x, y + 1, z, k, now, b.on);
  b.y = b.on.y;
  b.how = b.on.kind === 'water' ? 'swims' : good ? 'runs' : 'sits';
  b.eyeV = clamp(vy, -9, 0) * (b.how === 'swims' ? 1.2 : 1); // the knees take what is left of the sinking
  return b;
}

const go = { x: 0, z: 0, blocked: false };
const behind = { x: 0, z: 0, high: 0, y: 0, kind: 'grass', roof: false, over: false, column: null };
const next = { y: 0, kind: 'grass', roof: false, over: false, column: null }, there = { y: 0, kind: 'grass', roof: false, over: false, column: null };

/**
 * One step of time. hand: { ahead, side -1..1, fast bool, yaw: where he looks }; events: gets { type: 'step', side, kind, run } and { type: 'edge', high } where the ground ends.
 */
export function stepBody(b, dt, hand, surface, k, now, events) {
  const W = WALK;
  b.since += dt;
  const swims = b.how === 'swims', runs = b.how === 'runs', sits = b.how === 'sits', free = b.how === 'stands' || swims;
  if (b.how === 'rises' && b.since > TOUCH.up) { b.how = 'stands'; b.since = 0; }

  // ---- where he wants to go, and what is left of the touch ----
  let ahead = clamp(hand.ahead, -1, 1), side = clamp(hand.side, -1, 1);
  const n = Math.hypot(ahead, side);
  if (n > 1) { ahead /= n; side /= n; }
  const top = swims ? (hand.fast ? W.swim.fast : W.swim.slow) : hand.fast && ahead > 0 ? W.fast : W.slow;
  const s = Math.sin(hand.yaw), c = Math.cos(hand.yaw);
  let wx = (s * ahead + c * side) * top * (ahead < 0 ? W.back : 1), wz = (-c * ahead + s * side) * top * (ahead < 0 ? W.back : 1);
  if (runs || sits) {
    const v = Math.hypot(b.vx, b.vz), to = Math.max(0, v - (runs ? TOUCH.runs : TOUCH.slides) * dt), keep = v > 1e-6 ? to / v : 0;
    b.vx *= keep; b.vz *= keep;
    if (runs && (to < W.slow || (n > 0.1 && to < top))) { b.how = 'stands'; b.since = 0; }
    if (sits && to < 0.3) { b.how = 'rises'; b.since = 0; b.vx = b.vz = 0; }
  } else {
    if (!free) wx = wz = 0;
    const rate = wx || wz ? W.starts : W.stops;
    b.vx = lag(b.vx, wx, swims ? 2 : rate, dt);
    b.vz = lag(b.vz, wz, swims ? 2 : rate, dt);
    if (!wx && !wz && Math.hypot(b.vx, b.vz) < 0.02) { b.vx = b.vz = 0; b.way = 0.45 * W.stride[0]; } // at rest the picture stands, and the first step will be half a one
  }
  b.speed = Math.hypot(b.vx, b.vz);
  if (b.speed > 0.5) b.yaw = wrap(b.yaw + wrap(hand.yaw - b.yaw) * (1 - Math.exp(-8 * dt)));

  // ---- the way there: walls, then the ground ----
  if (b.how === 'climbs') {
    const { climb: q } = b, t = Math.min(1, b.since / q.sec), up = smooth(0, 0.55, t), over = smooth(0.32, 0.8, t), down = smooth(0.62, 1, t), x = mix(q.x, q.to.x, over), z = mix(q.z, q.to.z, over);
    b.vx = (x - b.x) / (dt * k); b.vz = (z - b.z) / (dt * k); b.x = x; b.z = z; b.y = mix(q.y + (q.to.high - W.climb.most) * up, q.to.y, down);
    if (t === 1) { surface.under(b.x, b.y, b.z, k, now, b.on); b.y = b.on.y; b.how = 'stands'; b.since = 0; b.vx = b.vz = 0; b.eyeV = -1.2; events?.push({ type: 'step', side: b.foot, kind: b.on.kind, run: 0.7 }); }
  } else if (b.how === 'drops') {
    b.vy = Math.max(-W.down, b.vy - G * dt);
    surface.under(b.x, b.y, b.z, k, now, b.on);
    b.y += b.vy * dt;
    if (b.y <= b.on.y) { if (b.on.y - b.y > 0.06) b.lift -= b.on.y - b.y; b.y = b.on.y; b.eyeV = 0.5 * b.vy; b.vy = 0; b.how = b.on.kind === 'water' ? 'swims' : 'stands'; b.since = 0; events?.push({ type: 'step', side: b.foot, kind: b.on.kind, run: 1 }); }
  } else if (b.speed > 0) {
    const mx = b.vx * dt * k, mz = b.vz * dt * k;
    surface.move(b.x, b.y, b.z, mx, mz, W.radius, k, now, b.on.over, go);
    surface.under(go.x, b.y, go.z, k, now, next);
    const x0 = b.x, z0 = b.z;
    const flat = Math.hypot(go.x - b.x, go.z - b.z) / k, rise = next.y - b.y;
    const steep = flat > 1e-5 ? Math.atan2(rise, flat) : 0;
    let wall = !swims && rise > 0 && steep > W.steep[1] && !(rise < W.step && (next.column !== b.on.column || (next.column && rise > W.tread))); // a stair may be all one model: its treads are upright, a steep roof is not
    if (wall && flat > 1e-5) { // a kerb: steep, and a foot farther on it is over
      const on = W.kerb.on / flat; surface.under(b.x + (go.x - b.x) * on, b.y, b.z + (go.z - b.z) * on, k, now, there); wall = there.y - b.y > W.kerb.high;
    }
    if (wall) { // too steep to climb: along it, if that is possible
      b.vx *= 0.5; b.vz *= 0.5;
      carry(b, surface, k, now); // or it is not steep at all, and the land came up below him
    } else {
      const slows = swims || (steep > W.steep[1] && rise < W.kerb.high) ? 1 : 1 - 0.55 * smooth(...W.steep, steep);
      if (slows < 1) { go.x = mix(b.x, go.x, slows); go.z = mix(b.z, go.z, slows); surface.under(go.x, b.y, go.z, k, now, next); }
      if (b.y - next.y > W.kerb.high && flat > 1e-5) { // a crack between two boards: a foot is longer than that, and stands on the next one
        const on = W.kerb.on / flat; surface.under(b.x + (go.x - b.x) * on, b.y, b.z + (go.z - b.z) * on, k, now, there); if (there.y > b.y - 0.1) Object.assign(next, b.on, { y: b.y });
      }
      if (b.y - next.y > W.edge + flat * 1.2) {
        const high = b.y - next.y;
        b.x = go.x; b.z = go.z; Object.assign(b.on, next);
        b.how = 'drops'; b.vy = 0; b.since = 0;
        events?.push({ type: 'edge', high });
      } else {
        if (go.blocked) { b.vx = (go.x - b.x) / (dt * k); b.vz = (go.z - b.z) / (dt * k); }
        const leap = next.y - b.y, easy = 0.5 * flat; b.lift -= leap - clamp(leap, -easy, easy); // a step or a kerb: the eye goes over it, it does not jump
        b.x = go.x; b.z = go.z; b.y = next.y; Object.assign(b.on, next);
        if (!swims && !sits) stride(b, flat, events);
      }
    }
    const l = Math.hypot(wx, wz); // whoever slides along a wall touches it now and then only: so both are looked at over some steps
    b.met = go.blocked || wall ? 0.2 : Math.max(0, b.met - dt); b.kept = lag(b.kept, l ? ((b.x - x0) * wx + (b.z - z0) * wz) / (l * l * dt * k) : 1, 14, dt);
    b.push = b.met && b.kept < W.climb.along && b.how === 'stands' && n > 0.3 ? b.push + dt : Math.min(0, b.push + dt);
    if (b.push > W.climb.pushes) {
      b.push = -W.climb.again;
      if (surface.climb(b.x, b.y, b.z, wx / l, wz / l, k, now, behind)) { b.climb = { x: b.x, y: b.y, z: b.z, to: { ...behind }, sec: W.climb.sec[0] + W.climb.sec[1] * behind.high }; b.how = 'climbs'; b.since = 0; b.dip = 0; events?.push({ type: 'climb', high: behind.high, sec: b.climb.sec }); }
    }
  } else {
    carry(b, surface, k, now);
  }
  if (b.how === 'swims' && b.on.kind !== 'water') { b.how = 'stands'; b.since = 0; } else if (b.how === 'stands' && b.on.kind === 'water') { b.how = 'swims'; b.since = 0; }
  b.lift = slew(b.lift, 0, clamp(8 * Math.abs(b.lift), 0.35, 4) * dt); // a kerb in a quarter of a second

  // ---- the eye over the feet: knees like a spring, and a short dip with every step ----
  const to = b.how === 'swims' ? W.swim.eye : b.how === 'sits' ? TOUCH.seat : b.how === 'rises' ? mix(TOUCH.seat, W.eye, soft(b.since / TOUCH.up)) : b.how === 'climbs' ? mix(W.eye, W.climb.over, smooth(0.1, 0.45, b.since / b.climb.sec) * smooth(1, 0.7, b.since / b.climb.sec)) : W.eye;
  b.eyeV += (TOUCH.legs ** 2 * (to - b.eye) - 2 * TOUCH.legs * b.eyeV) * dt;
  b.eye += b.eyeV * dt;
  return b;
}

/** The ground moves and he does not: finer land has come in below him, or a lawn has come up. He is carried there, not thrown. */
function carry(b, surface, k, now) {
  surface.under(b.x, b.y + 2, b.z, k, now, b.on);
  if (Math.abs(b.on.y - b.y) > 1e-4) { b.lift += b.y - b.on.y; b.y = b.on.y; }
}

function stride(b, flat, events) {
  const run = smooth(WALK.slow, WALK.fast, b.speed), long = b.long = mix(...WALK.stride, run);
  b.way += flat;
  if (b.way >= long) { b.way -= long; b.foot = -b.foot; events?.push({ type: 'step', side: b.foot, kind: b.on.kind, run }); }
  b.dip = b.speed > 0.05 ? mix(...WALK.dip, run) * Math.sin(Math.PI * clamp(b.way / long, 0, 1)) ** 2 * smooth(0.2, 1.2, b.speed) : 0;
}
