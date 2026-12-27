/** One key lands: somebody flies toward a runway at cruise speed and holds Space, nothing else. The same without the landing (the game before): it never comes down. What it foretells must come true. */
import { COURSE, D, RUNWAY, TYPES, check, imp, world } from './_physics-world.mjs';

const { airportPoint, airportFrame } = await imp('operations-airports.js');
const { createLanding } = await imp('finish/landing/service.js');
const KT = 1.9438;
const LONG = airportFrame(RUNWAY).length - (RUNWAY.thresholdA || 0) - (RUNWAY.thresholdB || 0);

/** keys(t, landing) -> the command of a player. */
export function land(type, { out = 6500, high = 380, side = 0, off = 0, fast = 1, on = true, keys = (t) => ({ brake: +(t > 1) }), sec = 260, watch, wind, sky } = {}) {
  const s = world(type, { wind, sky });
  const { flight: f, runtime } = s;
  runtime.input = { speedPreset: 'cruise' };
  if (on) runtime.landing = createLanding({ runtime: Object.assign(runtime, { operations: undefined }) }); // as the scene does it: the areas are mounted first
  runtime.operations = s.operations;
  const p = airportPoint(RUNWAY, (RUNWAY.thresholdA || 0) - out, side);
  f.pos.set(p.x, RUNWAY.a.elevation + high, p.z);
  Object.assign(f, { heading: COURSE + off / D, pitch: 0, bank: 0, speed: f.cfg.speeds.cruise * fast });
  const r = { type, events: [], down: null, stopped: false, lowest: Infinity, foretold: [] };
  for (let q = 0; q < sec * 60; q++) {
    s.frame({ speedPreset: runtime.input.speedPreset, ...keys(s.t, runtime.landing, s) });
    const L = runtime.landing;
    if (L) for (const e of L.events) r.events.push({ ...e, t: s.t, along: L.along });
    watch?.(s, L, r);
    r.lowest = Math.min(r.lowest, f.speed);
    if (!r.down) {
      const e = s.events.find((x) => x.type === 'touchdown');
      if (e) r.down = { ...e, t: s.t, speed: f.speed, along: L?.along, cross: L?.cross };
      else if (L?.phase === 'approach' && q % 60 === 0) r.foretold.push({ t: s.t, touch: L.touch.along, stop: L.stop.along, fast: L.fast, verdict: L.verdict });
    }
    if (r.down && f.speed < 0.5 && (r.still = (r.still ?? 0) + 1) > 60) { r.stopped = true; r.end = { t: s.t, along: L?.along, spare: L?.left, result: L?.result && { ...L.result } }; break; }
    if (!r.down && L?.along > LONG + 2500) break;
  }
  r.sim = s;
  return r;
}
if (process.argv[2] === 'none') { // only land() is wanted
} else if (process.argv[2] === 'table') {
  for (const type of TYPES) {
    const r = land(type);
    const slow = r.sim;
    console.log(type.padEnd(13), r.down ? `down ${r.down.kind} after ${r.down.t.toFixed(0)} s at ${(r.down.speed * KT).toFixed(0)} kt, sink ${r.down.sink.toFixed(1)}, ${r.down.along?.toFixed(0)} m along, ${r.down.cross?.toFixed(1)} m aside` : `never down, slowest ${(r.lowest * KT).toFixed(0)} kt`, r.stopped ? `| stands after ${(r.end.t - r.down.t).toFixed(0)} s, ${r.end.spare?.toFixed(0)} m left` : '| does not stand', '|', r.events.map((e) => e.type === 'call' ? e.ft : e.type).join(' '));
    void slow;
  }
} else {
  const jets = ['fighter', 'military', 'f35', 'shrike', 'warbird-jet'];
  const before = jets.map((t) => land(t, { on: false, sec: 90 }));
  check('the game before: with Space alone a fighter hangs above the runway, far too fast to land', before.every((r) => !r.down && r.lowest * KT > 170), before.map((r) => r.type + ' ' + (r.lowest * KT).toFixed(0) + ' kt').join(', '));
  const all = TYPES.map((t) => land(t, t === 'glider' ? { out: 3000, high: 300 } : {}));
  const wrong = all.filter((r) => !(r.stopped && r.down.kind === 'runway' && r.down.sink < 1.6 && Math.abs(r.down.cross) < 8 && r.end.spare > 30));
  check('Space held, nothing else: every type comes down on the runway and stands on it', !wrong.length, wrong.length ? wrong.map((r) => `${r.type} ${r.down ? `${r.down.kind} sink ${r.down.sink.toFixed(1)} left ${r.end?.spare?.toFixed(0)}` : 'never down'}`).join('; ') : `${all.length} types`);
  const three = ['fighter', 'prop', 'b777'].map((t) => all.find((r) => r.type === t));
  // One long brake: the time from the key to the wheels, how long it hangs at landing speed, how hard and how suddenly it slows down, and the levers.
  const rhythm = (type, how) => {
    const m = { type, hang: 0, most: 0, jerk: 0, answer: 0, both: 0, was: 0, flap: 0, gear: 0 };
    m.r = land(type, { ...how, watch: (s, L, r) => {
      const { core, crew } = s.flight.dynamics;
      const pull = -core.ax;
      const flaps = Math.abs(core.flap - m.flap) > 1e-6;
      const wheels = Math.abs(core.gear - m.gear) > 1e-6;
      [m.flap, m.gear] = [core.flap, core.gear];
      if (r.down) return;
      if (flaps && wheels) m.both++;
      if (core.eas < 1.05 * crew.gear.approach) m.hang += 1 / 60;
      if (L.phase === 'approach' && L.since < 0.5) m.answer = pull;
      m.most = Math.max(m.most, pull);
      if (s.t > 1) m.jerk = Math.max(m.jerk, Math.abs(pull - m.was) * 60);
      m.was = pull;
    } });
    m.sec = (m.r.down?.t ?? Infinity) - m.r.events[0]?.t;
    return m;
  };
  const say = (m) => `${m.type} ${m.sec.toFixed(0)} s, ${m.hang.toFixed(0)} s slow, ${m.most.toFixed(2)} g`;
  const heavy = ['airliner', 'cargo', 'a320', 'b777', 'c17'];
  const held = [...jets, ...heavy].map((t) => rhythm(t));
  check('one long brake from 6.5 km: a fighter is down in 70 s, a heavy one in 80, and nobody hangs at landing speed for more than 24', held.every((m) => m.r.stopped && m.sec < (jets.includes(m.type) ? 70 : 80) && m.hang < 24), held.map(say).join('; '));
  check('it is felt and never jerks: .12 g within half a second, never over half a g, no step', held.every((m) => m.answer > 0.12 && m.most < 0.5 && m.jerk < 7), held.map((m) => `${m.type} ${m.answer.toFixed(2)} g, jerk ${m.jerk.toFixed(1)} g/s`).join('; '));
  check('flaps and wheels come one after the other', held.every((m) => !m.both), held.map((m) => `${m.type} ${m.both}`).join(', '));
  const go = [...jets, ...heavy].map((t) => rhythm(t, { keys: (t) => ({ brake: +(t > 1 && t < 2.2) }) }));
  check('let go after a second it lands all the same, and a little sooner', go.every((m, i) => m.r.stopped && m.r.down.kind === 'runway' && m.sec < held[i].sec && m.hang < 24), go.map(say).join('; '));
  const late = ['fighter', 'f35', 'airliner', 'b777'].map((t) => rhythm(t, { out: 2300, high: 130 }));
  check('taken 2 km out at cruise speed everything it has brings it down', late.every((m) => m.r.stopped && m.r.down.kind === 'runway' && m.r.down.sink < 1.8), late.map(say).join('; '));
  let gap = 0;
  let told = null;
  land('fighter', { high: 600, watch: (s, L, r) => {
    if (r.down || L.phase !== 'approach') return;
    if (told != null) gap = Math.max(gap, Math.abs(L.along - told));
    told = L.along;
  } });
  check('it knows where it is from the first moment on, high up too: no step in the distance on the way down', gap < 12 && told != null, `${gap.toFixed(1)} m between two frames`);
  check('it knows that it has landed: the touch and the standstill are told, with what they were', three.every((r) => ['touch', 'stopped'].every((e) => r.events.some((x) => x.type === e)) && r.end.result?.spare > 0), three.map((r) => r.type + ' ' + r.events.map((e) => e.ft ?? e.type).join(' ')).join('; '));
}
