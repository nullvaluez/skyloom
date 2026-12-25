import { TURN } from './audio/score.js';
import { atmosphere, clamp, smooth } from './core.js';
import { figuresOf } from './figures.js';
import { createFlightState } from './state.js';

/**
 * The film that cuts itself: half a minute out of the last minutes of flight, laid out in twelve bars of the score, so
 * that every cut falls on the first beat of one. It opens wide, tightens, holds its breath for the slow pass, bursts
 * out of it and leaves the aircraft to the land. After a landing the slow moment is the wheels touching, on an aircraft
 * carrier the wire that stops it before the lens.
 *   { sec, parts: [{ from, sec, at, span, ids, pass, curve }], marks, end, opening, figures }   from, sec: s of the film; at, span: s of the flight
 *   opening: where (scene x, z) and when (wall clock) the first picture was flown; figures: what to tell of the flight (figures.js)
 */
export const BAR = 2.35; // s: four beats at the pace the band plays best
const TAIL = 3.5; // s the last chord rings under the dark
const STEP = 0.2;
const ROOM = 1.2; // s between two pieces of the same flight
const NEAR = 6000; // m from the best moment: land farther off is no longer in memory
const SLOWEST = 0.32; // of time, when the aircraft passes
/** What a piece shows, and its bars. */
const FLIGHT = [['open', 2], ['short', 1], ['short', 1], ['long', 2], ['hero', 2], ['short', 1], ['short', 1], ['end', 2]];
const LANDING = [['open', 2], ['short', 1], ['short', 1], ['long', 2], ['final', 2], ['hero', 2], ['end', 2]];
const TRAP = [['open', 2], ['short', 1], ['short', 1], ['long', 1], ['final', 2], ['hero', 3], ['end', 2]];
/** Home at the end: the last bar stands on the chord the first one opened with. */
const CHORDS = [0, 1, 2, 3, 4, 5, 6, 7, 5, 2, 3, 0];
const WIDE = ['ship', 'drone', 'tower'];
const LAST = ['away', 'ship', 'drone'];
const FINAL = ['ship', 'nose', 'tower', 'belly'];
/** The same aboard ship. */
const SHIP = { hero: ['wire', 'island'], final: ['fin', 'ship', 'island'], end: ['beam', 'drone'], open: ['bow', 'island'] };

/** The rate of time around the pass. x: s of flight since it. */
const pace = (x) => 1 - (1 - SLOWEST) * Math.exp(-(((x + 0.06) / 0.4) ** 2));
/** s of flight shown `v` s of film after (or before) the pass. */
function slowed(v) {
  const h = v / 480;
  let x = 0;
  for (let i = 0; i < 480; i++) x += h * pace(x);
  return x;
}

/** What a moment is worth to somebody who watches: low, fast, hard and burning. 0 to about 4, from 1 on it is a thrill. */
export const thrillOf = (m) => (m.grounded ? 0 : 1.2 * smooth(420, 40, Math.min(m.agl, 2.5 * m.near)) * smooth(40, 110, m.tas) + 0.5 * smooth(140, 300, m.tas) + 0.5 * m.reheat + 0.9 * smooth(2.5, 7, m.n) + 0.5 * smooth(1, 3, Math.abs(m.p)) + 0.6 * (m.inverted ? 1 : 0));

/** What there is to see in every fifth of a second. */
function look(recording) {
  const m = createFlightState();
  const out = [];
  for (let t = recording.t0; t <= recording.t1; t += STEP) {
    const wall = recording.read(t, m);
    out.push({
      t, wall, scene: { x: m.pos.x, z: m.pos.z }, x: m.pos.x / m.k, y: m.pos.y, z: m.pos.z / m.k,
      n: m.n, agl: m.agl, near: m.near, tas: m.tas, mach: m.tas / atmosphere(m.pos.y).a, reheat: m.reheat, ground: m.grounded, water: m.overWater,
      thrill: thrillOf(m),
    });
  }
  return out;
}
/** The cameras that show best what happens at a moment. */
const camerasFor = (a) => [
  ...(a.n > 3.5 ? ['wing', 'nose', 'drone'] : []), ...(a.agl < 160 || a.near < 90 ? ['flyby', 'fin', 'belly', 'high'] : []), ...(a.reheat > 0.4 ? ['belly', 'ship'] : []),
  ...(a.n > 1.4 ? ['tower'] : []), 'nose', 'ship', 'drone',
];

/** null while there is not enough flight to choose from. */
export function cutReel(recording) {
  const sights = look(recording);
  const { t0, t1, marks } = recording;
  if (t1 - t0 < 38) return null;
  const at = (t) => sights[clamp(Math.round((t - t0) / STEP), 0, sights.length - 1)];
  const down = marks.findLast((e) => e.t - t0 > 25 && (e.type === 'trap' ? t1 - e.t > 5 : e.type === 'touchdown' && at(e.t + 1).ground && t1 - e.t > 2.5));
  const trap = down?.type === 'trap' && down;
  const form = trap ? TRAP : down ? LANDING : FLIGHT;
  const taken = [];
  const free = (a, b) => a >= t0 && b <= t1 && taken.every(([c, d]) => b < c - ROOM || a > d + ROOM);
  const take = (a, b) => { taken.push([a, b]); return a; };

  const before = -slowed(-BAR);
  const after = slowed((form.find(([k]) => k === 'hero')[1] - 1) * BAR);
  const passes = sights.filter((a) => !a.ground && a.t > t0 + before + 0.5 && a.t < t1 - after - 0.5 && a.tas > 30);
  const pass = trap ? trap.t - 0.05 : down ? down.t + 0.04 : (passes.reduce((m, a) => (a.thrill > (m?.thrill ?? -1) ? a : m), null)?.t ?? (t0 + t1) / 2);
  take(pass - before, pass + after);
  const home = at(pass);
  const worth = (a) => a.thrill - 1.5 * smooth(NEAR, 3 * NEAR, Math.hypot(a.x - home.x, a.z - home.z));

  /** The piece of `sec` that has most of what `value` asks for, somewhere in the flight. lead: where in it the best moment lies. */
  const best = (sec, value, lead = 0.45) => {
    let found = null;
    for (const a of sights) {
      const from = a.t - lead * sec;
      const v = value(a);
      if ((!found || v > found.v) && free(from, from + sec)) found = { v, from, a };
    }
    if (!found) return null;
    take(found.from, found.from + sec);
    return found;
  };
  const calm = (a) => (a.ground ? -9 : -a.thrill + 0.6 * smooth(60, 250, a.agl) - 0.4 * smooth(1500, 5000, a.agl)) - 1.5 * smooth(NEAR, 3 * NEAR, Math.hypot(a.x - home.x, a.z - home.z));
  // First the pieces that have the least choice, then the others by what they need most.
  const pieces = new Map();
  const secOf = (kind, bars) => bars * BAR + (kind === 'end' ? TAIL : 0);
  const pick = (kind, value, lead) => form.forEach(([k, bars], i) => { if (k === kind) pieces.set(i, best(secOf(k, bars), value, lead)); });
  const last = secOf('end', 2);
  if (down) {
    pick('final', (a) => (a.t < pass ? a.t : -1e9), 0.99);
    // On the ship the last picture goes on where the slow one ends, or begins a little before when that is all there is.
    if (trap) pieces.set(form.length - 1, { from: Math.min(pass + after, t1 - last), a: at(pass + after) });
    else pick('end', (a) => (a.t > pass ? -Math.abs(a.t - pass - after - ROOM - 0.1) : -1e9), 0);
  } else pick('end', (a) => (a.t > t1 - last - 12 ? 2 : 0) + calm(a), 0.4);
  // A flight that a catapult has begun opens with it.
  const shot = marks.findLast((e) => e.type === 'shot' && free(e.t - 1.2, e.t - 1.2 + secOf('open', 2)));
  if (shot) pieces.set(0, { from: take(shot.t - 1.2, shot.t - 1.2 + secOf('open', 2)), a: at(shot.t), ids: SHIP.open });
  else pick('open', (a) => calm(a) + (a.t < t0 + 0.35 * (t1 - t0) ? 0.8 : 0), 0.5);
  pick('long', (a) => worth(a) + 0.8 * smooth(2.5, 6, a.n), 0.35);
  pick('short', worth);
  // Within each half of the film the short ones keep the order of the flight.
  const hero = form.findIndex(([k]) => k === 'hero');
  for (const half of [(i) => i < hero, (i) => i > hero]) {
    const spots = [...pieces.keys()].filter((i) => form[i][0] === 'short' && half(i));
    const sorted = spots.map((i) => pieces.get(i)).sort((a, b) => (a?.from ?? 0) - (b?.from ?? 0));
    spots.sort((a, b) => a - b).forEach((i, j) => pieces.set(i, sorted[j]));
  }

  let clock = 0;
  const parts = form.map(([kind, bars], i) => {
    const sec = secOf(kind, bars);
    const from = clock;
    clock += sec;
    if (kind === 'hero') { // the pass lies on the first beat of its second bar
      const curve = Array.from({ length: Math.round(sec * 60) + 2 }, (_, j) => pass + slowed(j / 60 - BAR));
      return { from, sec, at: pass - before, span: before + after, ids: trap ? SHIP.hero : ['flyby'], pass, curve };
    }
    const p = pieces.get(i) ?? { from: clamp(pass - 12 + 3 * i, t0, t1 - sec), a: home }; // a short flight shows a moment twice
    const ids = kind === 'short' || kind === 'long' ? camerasFor(p.a).filter((id) => kind === 'short' || id !== 'flyby') : kind === 'final' ? FINAL : kind === 'end' ? LAST : WIDE;
    return { from, sec, at: p.from, span: sec, ids: p.ids ?? (trap && SHIP[kind] && kind !== 'open' ? SHIP[kind] : ids) };
  });
  const end = clock - TAIL;
  const { scene, wall } = at(parts[0].at);
  return {
    sec: clock, end, parts, opening: { ...scene, wall }, figures: figuresOf(sights, marks, STEP),
    marks: [...CHORDS.map((c, i) => ({ type: 'ring', t: i * BAR, i, chord: TURN[c] })), { type: 'run-finish', t: end }],
    /** The piece on the screen at a moment of the film, and the moment of the flight it shows. */
    part(t) { return parts.findLast((p) => p.from <= t + 1e-6) ?? parts[0]; },
    moment(t) {
      const p = this.part(t);
      const u = clamp(t - p.from, 0, p.sec);
      if (!p.curve) return p.at + u;
      const i = Math.min(p.curve.length - 2, Math.floor(u * 60));
      return p.curve[i] + (p.curve[i + 1] - p.curve[i]) * (u * 60 - i);
    },
  };
}
