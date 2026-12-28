import { DEG, clamp, smooth, wrap } from './calc.js';

/**
 * Down to a door without a hand on anything: in the fall the body slides towards the house, the parachute opens while there is height enough to get there, the wing flies the
 * pattern every jumper flies (away from the house, round, and in on one straight line) and he comes down on the lawn with the front before him. Whoever takes a key has it himself.
 * Pure: true metres in the axes of service.js, x east, z south; headings from north, clockwise.
 */
export const GUIDE = {
  glide: 10.8, sink: 4.15, flare: [10, 1.25, 8], // m/s of the wing with both hands up; m and s more that the flare gives it, and m more out of a dive on the front risers (canopy.js; verify-foot-guide.mjs holds them)
  sheer: 0.86, // of the wind up here, on the whole way down: it is weaker near the ground
  turn: 14.3 * DEG, pull: [0.9, 0.25], // rad/s of the turns it plans; brake for each rad it looks the wrong way, and at most: that brake makes that turn
  trims: { up: [10.8, 4.15], brake: [8.44, 2.72], front: [13.4, 8.45] }, // m/s on and down: hands up, both brakes a little, the front risers
  legs: 110, // m of the last straight line, at least
  opens: 250, loses: 112, slides: 0.8, // m over the lawn the parachute opens at the latest, and it takes until it stands; m a body gets forward for each m it falls, the way it does it by itself
  steady: 1.1, back: 1.02, // s of fall before anything opens; so far before the place it opens, of what the wing can fly from there: what the fall and the opening still carry him on is in it
  wind: 4.5, // m/s of wind he meets at most: nobody jumps to his own door in a storm
  lawn: 6.5, runs: 3.2, roof: 24, // m before the front wall he comes to stand, and m his feet run until then; m from which on a house is a tower: there he comes down on its roof
  helps: 2.6, // m/s he is carried to the place on the last line, so that a metre is a metre: no more than a gust would do
  tail: 2.2, cross: 4.5, // m/s of wind from behind and from the side that do no harm on the last line
  clear: 3, // m between his feet and what stands under the last line
};
const ahead = (h) => [Math.sin(h), -Math.cos(h)], right = (h) => [Math.cos(h), Math.sin(h)], round = (a) => { const v = a % (2 * Math.PI); return v < 0 ? v + 2 * Math.PI : v; };

/** The ways of a wing that turns with radius r and flies straight between two turns: from the origin with heading h0 to (x, z) with heading h1. Calls each(long m, first, last: -1 left, 1 right, by: rad of the first turn, to: heading of the straight part, turns: rad of both). */
const ROUND = 2 * Math.PI - 0.14;
export function ways(x, z, h0, h1, r, each) {
  const [ax, az] = right(h0), [bx, bz] = right(h1);
  for (const first of [1, -1]) for (const last of [1, -1]) {
    const dx = x + last * r * bx - first * r * ax, dz = z + last * r * bz - first * r * az, d = Math.hypot(dx, dz), same = first === last; if (!same && d < 2 * r) continue;
    const long = same ? d : Math.sqrt(d * d - 4 * r * r), to = Math.atan2(dx, -dz) + (same ? 0 : first * Math.atan2(2 * r, long));
    let by = round(first * (to - h0)), end = round(last * (h1 - to)); if (by > ROUND) by -= 2 * Math.PI; if (end > ROUND) end -= 2 * Math.PI; // a turn that is just over is over, and no whole circle more
    const turns = Math.abs(by) + Math.abs(end); each(long + r * turns, first, last, by, wrap(to), turns);
  }
}
/** The shortest of them, m. */
export function shortest(x, z, h0, h1, r) { let best = Infinity; ways(x, z, h0, h1, r, (long) => { if (long < best) best = long; }); return best; }

/** s and m through the air a wing has left from there, and where the wind will have put it by then. */
export function leftFrom(over, air, out = {}) {
  const { glide, sink, flare, sheer } = GUIDE, late = smooth(0, 5, over), down = Math.max(0, over) / Math.max(1.5, sink - (air.y ?? 0));
  out.sec = Math.max(0.2, down + flare[1] * late); out.path = Math.max(1, glide * down + flare[0] * late); out.x = sheer * air.x * out.sec; out.z = sheer * air.z * out.sec; return out;
}
const left = {}, ONCE = [0];
const LINE = { from: [0.6, 1.1], low: 34, holds: 15, off: 45, turns: 1.07, sticks: [60, 40], uses: 0.93, early: 0.6, helps: 95, every: 0.1, legs: [14, 230, 12], wide: [1, 0.75, 1.35, 1.8, 2.4], hard: 30, from_: [0, 0.26, -0.26, 0.52, -0.52], askew: 130, worth: 200, steep: [0.92, 0.39, 0.85], runs: [0, 22, 44, 70, 100, 140], opening: 1.4 }; // it goes onto the last line when the height fits the way like that, or so low in any case; still lower it only holds its course; so far beside it it has lost it; a turn costs so much more height; m another plan has to be better by that begins, or ends, with a turn to the other side; so much of the height it plans with, and so much earlier than it must it uses up the rest; m from which on he is carried; s from one plan to the next, and what it looks through: m of the last straight line (from, to, step), how much wider than need be he turns, or tighter where he is late, and what that is worth, rad from which he comes beside the best way in, and m each of those must be worth; m for each 1 that speaks against a way in (against()); with more height than the way takes he goes down on the front risers first: from that share on, so much shorter they make his path, so far he pulls them; m he first flies straight on; s its height still goes at the speed of the fall while it opens

/**
 * The hands of the wing. c: canopy.js; over: m of the feet over the place; aim: { x, z, course: heading of the last line }; air: { x, y, z }. Into out: { side -1..1 (brake), w (front risers), s (both brakes a little) 0..1, last: it is on the line,
 * course: of that line, x, z: m/s he is carried along beside that }. The same out every time: it remembers what was planned.
 */
export function wingHand(c, over, aim, air, out) {
  const { glide, turn, pull, legs, trims, sheer, flare } = GUIDE, { path } = leftFrom(over - LINE.opening * Math.max(0, c.sink - 9), air, left), course = out.course ??= aim.course;
  const x = aim.x - c.x - left.x, z = aim.z - c.z - left.z, [ux, uz] = ahead(course), along = x * ux + z * uz, off = z * ux - x * uz, askew = wrap(course - c.yaw), fits = along / path; // as the air sees it, which takes the wing along; off: the line lies so far to the right
  const dived = out.w ?? 0; out.w = out.s = out.x = out.z = 0;
  if (out.last && over < LINE.holds) { out.side = clamp(pull[0] * wrap(course + clamp(off / 40, -0.12, 0.12) - c.yaw), -pull[1], pull[1]); help(course, x, z, path, path, over, out); return out; }
  const near = Math.abs(off) < 14 + 0.12 * Math.max(0, along) && Math.abs(askew) < 0.7 && along > 0;
  if (out.last ? Math.abs(off) < LINE.off : near && (over < LINE.low || (fits > LINE.from[0] && fits < LINE.from[1]))) { // along the line, steeper or flatter as it needs
    out.last = true; out.side = clamp(pull[0] * wrap(course + clamp(Math.atan(off / 26), -0.5, 0.5) - c.yaw), -pull[1], pull[1]);
    const t = sheer * (air.x * ux + air.z * uz), on = (k) => (trims[k][0] + t) / Math.max(1, trims[k][1] - (air.y ?? 0)), to = (aim.x - c.x) * ux + (aim.z - c.z) * uz - flare[0] - flare[2] * dived - flare[1] * t, bar = aim.look?.(course).bar, far = to - (bar?.s ?? 0) + flare[0], needs = Math.max(to / Math.max(4, over), bar && far > 0 && over > bar.y ? Math.min(9, far / Math.max(1, over - bar.y)) : 0), up = on('up'), brake = on('brake') - up, front = on('front') - up, more = needs - up; // m over the ground for each m down
    if (more > 0.03) { if (brake > 0.05) out.s = clamp(more / brake, 0, 1); else if (front > 0.05) out.w = clamp(more / front, 0, 1); } else if (more < -0.03) { if (front < -0.05) out.w = clamp(more / front, 0, 1); else if (brake < -0.05) out.s = clamp(more / brake, 0, 1); }
    help(course, x, z, 0.68 * path, 1.08 * path, over, out); return out;
  }
  out.last = false;
  // Before that the way onto it that uses up the height there is. Where he turns in, how wide he turns and, a little, from which side he comes are free, so there is one of nearly any length; what was begun is gone on with, unless another fits much better.
  const spare = 1.8 * left.sec, want = LINE.uses * path, plan = out.plan ??= { all: 0, at: -1 }; // spare: m he can be carried
  if (!(c.film - plan.at < LINE.every)) {
    const { first: f0, last: l0, leg: g0, r: r0, run: n0, by: b0, course: c0 } = plan, best = { cost: Infinity }, tight = glide / turn, [hx, hz] = ahead(c.yaw);
    const seek = (askew_) => {
      const to_ = wrap(aim.course + askew_), [vx, vz] = ahead(to_), side_ = LINE.askew * Math.abs(askew_) + (f0 ? 0.6 * LINE.askew * Math.abs(wrap(to_ - c0)) : 0) + (askew_ && aim.look ? LINE.worth * Math.max(0, aim.look(to_).cost - aim.look(aim.course).cost) : 0);
      for (const wide of LINE.wide) for (let r = tight * wide, leg = LINE.legs[0]; leg <= LINE.legs[1]; leg += LINE.legs[2]) {
        if (leg > LINE.legs[0] && leg > 0.75 * path) break;
        for (const run of r > 1.4 * tight ? ONCE : LINE.runs) ways(x - vx * leg - hx * run, z - vz * leg - hz * run, c.yaw, to_, r, (long, first, last, by, to, turns) => {
          const all = run + long + leg + (LINE.turns - 1) * r * turns, over_ = all - want, cost = (over_ > 0 ? 2.2 * over_ : -over_) + side_ + 0.35 * Math.max(0, legs - leg) + (r < tight ? LINE.hard : 0.06 * (r - tight)) + 0.08 * run + (f0 ? (first !== f0 && by > 0.15 && b0 > 0.15 ? LINE.sticks[0] : 0) + (last !== l0 ? LINE.sticks[1] : 0) + 0.25 * Math.abs(leg - g0) + 0.3 * Math.abs(r - r0) + 0.2 * Math.abs(run - n0) : 0);
          if (cost < best.cost) Object.assign(best, { cost, all, first, last, by, to, leg, r, run, course: to_ });
        });
      }
    };
    for (const by of LINE.from_) seek(by);
    if (best.all > path + spare) for (let i = 1; i < 16; i++) { seek(((i + 1) >> 1) * (i % 2 ? 1 : -1) * (Math.PI / 8)); if (best.all < path + 0.5 * spare) break; } // too low for all of them: whichever way in he can still fly
    Object.assign(plan, best, { at: c.film }); out.course = best.course;
  }
  const short = plan.all / want, w = clamp((LINE.steep[0] - short) / LINE.steep[1], 0, LINE.steep[2]), k = short / (1 - LINE.steep[1] * w), bow = k < 0.86 ? Math.acos(clamp(k - LINE.early * (1 - k), 0.15, 1)) : 0; if (!bow) out.bows = 0; else if (!out.bows) out.bows = off > 0 ? 1 : -1; // still too high for the longest of them: over the line and back to it
  let by = round(plan.first * (plan.to - c.yaw)); by = bow ? wrap(plan.to + bow * out.bows - c.yaw) : plan.run > 9 ? 0 : by > ROUND || by < 0.02 ? wrap(plan.to - c.yaw) : plan.first * Math.min(by, 2);
  const most = pull[1] * (bow ? 1 : glide / turn / plan.r); out.side = clamp(pull[0] * by, -most, most); out.s = clamp(((plan.all - spare) / path - 1) * 4, 0, 1); out.w = w;
  const lacks = plan.all - 0.95 * path; if (lacks > 0) { const v = Math.min(GUIDE.helps, lacks / left.sec), [tx, tz] = ahead(plan.to); out.x = tx * v; out.z = tz * v; }
  return out;
}

/** What is left over once the hands have done what they can, spread over the time there is: x, z: the place as the air sees it; least, most: m through the air the wing may still fly. */
function help(course, x, z, least, most, over, out) {
  const [ux, uz] = ahead(course), on = clamp(x * ux + z * uz, least, most), dx = x - ux * on, dz = z - uz * on, far = Math.hypot(dx, dz); if (over > LINE.helps || far < 0.2) return;
  const k = Math.min(GUIDE.helps, far / Math.max(1, left.sec)) / far; out.x = dx * k; out.z = dz * k;
}
/** m through the air from a place to the shortest pattern's end: x, z: of the aim from there, yaw: the way he looks. */
function needs(x, z, yaw, course, leg = GUIDE.legs) { const { glide, turn } = GUIDE, [ux, uz] = ahead(course); return shortest(x - ux * leg, z - uz * leg, yaw, course, glide / turn) + leg; }

/** Where a body in the air will be when it has fallen to the height the parachute opens at, if it does nothing, and how much air path the wing has from there. */
function fallen(b, over, air) {
  const { opens, loses } = GUIDE, falls = Math.max(0, over - opens), t = falls / clamp((-b.vy + 50) / 2, 20, 55), slows = 2.1 * (1 - Math.exp(-t / 2.1)), { path, x, z } = leftFrom(Math.max(0, Math.min(over, opens) - loses), air, left);
  return { falls, x: b.x + (b.vx - air.x) * slows + air.x * t, z: b.z + (b.vz - air.z) * slows + air.z * t, path, wx: x + 3 * air.x, wz: z + 3 * air.z };
}
/** The body meanwhile: { w, s, side, yaw, pitch } as stepFall wants it, and opens: it is time. */
export function fallHand(b, over, aim, air, out) {
  const { loses, steady } = GUIDE, p = fallen(b, over, air), [ux, uz] = ahead(aim.course), back = GUIDE.back * p.path;
  const x = aim.x - ux * back - p.wx - p.x, z = aim.z - uz * back - p.wz - p.z, far = Math.hypot(x, z), can = Math.max(25, GUIDE.slides * p.falls); // to where the straight way in begins
  out.s = out.side = 0; out.w = far < 14 ? 0 : clamp(far / can, 0.25, 1); out.yaw = far < 14 ? b.yaw : Math.atan2(x, -z); out.pitch = -0.2;
  const vx = b.vx - air.x, vz = b.vz - air.z; if (out.w && vx * x + vz * z < 0 && Math.hypot(vx, vz) > 32) { out.w = 0; out.s = 1; } // still carried the other way by the speed of the aircraft: spread wide until that is gone
  if (p.falls < 105 + 45 * (1 - (b.vx * ux + b.vz * uz) / Math.max(6, Math.hypot(b.vx, b.vz)))) { out.yaw = aim.course; out.w = 0.4; out.s = 0; } // he falls the way the last line runs, and so it opens that way
  const { path, x: wx, z: wz } = leftFrom(Math.max(0, over - loses), air, left); // from here, if it opened now
  out.opens = b.t > steady && needs(aim.x - b.x - wx - 3 * air.x, aim.z - b.z - wz - 3 * air.z, b.yaw, aim.course) > 0.9 * path;
  return out;
}

/** May he leave now, so that he gets there by himself? jet: { x, z, speed, heading }; over: m of the aircraft over the place; thrown: s its speed carries him on. The answer is how much of what he can do that takes: up to 1 he gets there. */
export function reachOf(jet, over, aim, air, thrown = 4.1) {
  const { opens, loses, slides } = GUIDE, falls = Math.max(0, over - opens), t = falls / 42 + 3, { path, x, z } = leftFrom(Math.max(1, Math.min(over, opens) - loses), air, left), [hx, hz] = ahead(jet.heading), [ux, uz] = ahead(aim.course), back = GUIDE.back * path;
  const px = aim.x - x - jet.x - hx * thrown * jet.speed - air.x * t, pz = aim.z - z - jet.z - hz * thrown * jet.speed - air.z * t; // the place, as seen from where he would open doing nothing
  const gx = px - ux * back, gz = pz - uz * back, far = Math.hypot(gx, gz), can = Math.min(1, (0.7 * slides * Math.max(0, falls - 60)) / Math.max(1, far)); // he slides towards the beginning of the straight way in
  return needs(px - gx * can, pz - gz * can, far * (1 - can) < 30 ? aim.course : Math.atan2(px, -pz), aim.course) / (0.95 * path);
}

/** What a last line with heading h is over the ground, where the wind takes it along: [m on for each m down, its direction x, z]. */
const overGround = (h, air) => { const [ux, uz] = ahead(h), x = GUIDE.glide * ux + air.x, z = GUIDE.glide * uz + air.z, v = Math.max(1, Math.hypot(x, z)); return [Math.max(0.5, v / GUIDE.sink), x / v, z / v]; };
/** Its feet over the place, s m before it, with nothing in the hands: the flare gives the last m. */
const highAt = (s, slope) => Math.max(0, s - GUIDE.flare[0]) / slope;
const STEPS = { from: 6, to: 96, by: 6, wide: 4 }; // m before the place at which it is asked what stands there, and to both sides
const stands = (high, aim, x, z, s) => Math.max(high(aim.x - x * s, aim.z - z * s), high(aim.x - x * s - z * STEPS.wide, aim.z - z * s + x * STEPS.wide), high(aim.x - x * s + z * STEPS.wide, aim.z - z * s - x * STEPS.wide));
/** What stands highest into the last line: { s: m before the place, y: m over it his feet have to be there }, or null if he is above everything by himself. */
export function barOf(aim, course, air, high) {
  const [slope, x, z] = overGround(course, air); let bar = null, worst = 0;
  for (let s = STEPS.from; s <= STEPS.to; s += STEPS.by) { const y = stands(high, aim, x, z, s) + GUIDE.clear, lacks = y - highAt(s, slope); if (y > GUIDE.clear + 1 && lacks > worst) { worst = lacks; bar = { s, y }; } }
  return bar;
}
/** What speaks against coming in with heading h: not towards the front, wind from behind or from the side, something that stands in the way. least: more than that is not asked for. */
function against(h, aim, face, air, high, from, least = Infinity) {
  const { tail, cross, clear } = GUIDE, [ux, uz] = ahead(h), t = air.x * ux + air.z * uz, c = Math.abs(air.x * uz - air.z * ux), [slope, x, z] = overGround(h, air);
  let cost = (face == null ? 0 : 0.55 * (1 - Math.cos(h - face))) + (from == null ? 0 : (face == null ? 0.2 : 0.04) * (1 - Math.cos(h - from))) + 0.14 * Math.max(0, t - tail) ** 2 + 0.07 * Math.max(0, c - cross) ** 2;
  for (let { from: s, to, by } = STEPS; s <= to && cost < least; s += by) { const y = stands(high, aim, x, z, s); if (y > 1) cost += 0.15 * clamp(y + clear - highAt(s, slope), 0, 6); }
  return cost;
}
/** Which way the last line runs: towards the front, unless the wind stands against it or something stands in the way. face: heading from the lawn to the door, or null; high(x, z): m over the place of what stands there; aim: the place. */
export function lineTo(aim, face, air, high, from = null) {
  let best = face ?? 0, least = Infinity;
  for (let i = 0; i < 24; i++) { const h = (face ?? 0) + (i * Math.PI) / 12, cost = against(h, aim, face, air, high, from, least); if (cost < least - 1e-9) { least = cost; best = h; } }
  return wrap(best);
}

/** How far the front wall stands before the middle of a house: its foremost corner, seen that way. ring: m from its middle, or null; half: m of its size. */
export const wallOf = ({ ring, half = 9 }, front) => { const [fx, fz] = ahead(front); return ring?.length > 2 ? Math.max(3, ...ring.map(([x, z]) => x * fx + z * fz)) : 0.72 * half; };
/**
 * Where he comes down at a house, and which way in. house: { x, z, front: the heading it looks at or null, ring, half, top: m }; ask: { land(x, z), tops(x, z): m over the sea of the land and of the highest thing there, trees(x, z): m of the crowns there over the land, water(x, z) }; wind: { x, z }; from: the way he comes.
 * Answers { x, z, y: where his feet touch, course: of the last line, stands: { x, z } where he comes to stand, door: { x, z } or null, roof, look(heading): { cost: what speaks against that way in, bar: what stands in it } }.
 */
export function aimAt(house, ask, wind, from) {
  const { lawn, runs, roof } = GUIDE, trees = (x, z) => ask.trees?.(x, z) ?? 0, touch = (x, z, y, face, more) => { const high = (a, b) => { const t = trees(a, b); return Math.max(ask.tops(a, b), t ? ask.land(a, b) + t : -1e4) - y; }, course = lineTo({ x, z }, face, wind, high, from), [ux, uz] = ahead(course), on = runs * clamp(1 + (wind.x * ux + wind.z * uz) / 6.6, 0.1, 2), at = { x: x - ux * on, z: z - uz * on, y, course, stands: { x, z }, ...more }, known = new Map(); at.look = (h) => { const key = Math.round(wrap(h) * 100); let v = known.get(key); if (!v) known.set(key, (v = { cost: against(h, { x, z }, face, wind, high, from), bar: barOf(at, h, wind, high) })); return v; }; return at; };
  if (house.top > roof) for (const [r, n] of [[0, 1], [7, 8], [13, 10], [21, 12]]) { // the nearest place to its middle that is flat: masts and gables stand in the middle
    let best = null; for (let i = 0; i < n; i++) { const w = (i / n) * 2 * Math.PI, x = house.x + Math.sin(w) * r, z = house.z - Math.cos(w) * r, y = ask.tops(x, z); if (y - ask.land(x, z) > roof / 2 && (!best || y > best.y + 1) && [[4, 0], [-4, 0], [0, 4], [0, -4]].every(([a, b]) => Math.abs(ask.tops(x + a, z + b) - y) < 0.7)) best = { x, z, y }; }
    if (best) return touch(best.x, best.z, best.y, null, { door: null, roof: true });
  }
  const free = (x, z) => !ask.water?.(x, z) && !trees(x, z) && [[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].every(([a, b]) => ask.tops(x + a, z + b) - ask.land(x + a, z + b) < 1.1);
  const sides = house.front != null ? [house.front] : Array.from({ length: 12 }, (_, i) => from + Math.PI + ((i + 1) >> 1) * (i % 2 ? 1 : -1) * (Math.PI / 6)); // the side he sees first
  let spot = null; for (const more of [0, 5, 11, 18]) { for (const side of sides) { const [fx, fz] = ahead(side), wall = wallOf(house, side), x = house.x + fx * (wall + lawn + more), z = house.z + fz * (wall + lawn + more), at = { x, z, side, door: { x: house.x + fx * wall, z: house.z + fz * wall } }; spot ??= at; if (free(x, z)) { spot = at; spot.free = true; break; } } if (spot.free) break; }
  return touch(spot.x, spot.z, ask.land(spot.x, spot.z), spot.side + Math.PI, { door: spot.door, roof: false });
}

/** Has the wing the hand of its pilot? It gives it back after a while of rest, but not close to the ground: whoever has steered there lands where he wants. */
export const RESTS = 2.6, LOWEST = 45;
export function guides(g, dt, touched, over) {
  if (touched) { g.rests = 0; g.own = true; } else if (g.own && (g.rests += dt) > RESTS && over > LOWEST) g.own = false;
  return !g.own;
}
