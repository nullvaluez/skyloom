/** EFFECTS: when vapour, threads and the belt at Mach 1 show, on numbers alone. node scripts/finish/verify-effects.mjs */
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import assert from 'node:assert/strict';

register('../_node-resolve.mjs', import.meta.url);
const { condense, contrailForms, createAir, dryness, setAir } = await import('../../lib/fly/finish/effects/air.js');
const { AERO_IDS, aeroOf, MODEL_ROWS } = await import('../../lib/fly/finish/effects/airframe.js');
const { createLevels, updateLevels } = await import('../../lib/fly/finish/effects/levels.js');
const { AIRFRAMES } = await import('../../lib/fly/finish/flight/airframes.js');
const { FlightCore, atmosphere } = await import('../../lib/fly/finish/flight/core.js');

let n = 0;
const check = (name, ok, note = '') => { n++; assert.ok(ok, `${name} ${note}`); console.log(`ok ${name}`); };

/** Fly a type for `sec` with a stick and return the levels at the end; steps of dt. */
function fly(id, { v, y = 500, rh, tempC = 22, stick, sec = 2, dt = 1 / 60, each }) {
  const core = new FlightCore(AIRFRAMES[id]);
  core.set(v, 0, 0, y);
  core.agl = y;
  const air = createAir();
  const L = createLevels();
  for (let t = 0; t < sec; t += dt) {
    core.step(dt / 2, stick); core.step(dt / 2, stick);
    const at = atmosphere(core.pos.y);
    const tas = core.speed;
    setAir(air, core.pos.y, tempC - 0.0065 * core.pos.y, rh);
    updateLevels(L, { mode: 'free', agl: core.pos.y, tas, n: core.n, alpha: core.alpha, mach: tas / at.a, rho: at.rho, qbar: 0.5 * at.rho * tas * tas }, aeroOf(id), air, dt);
    each?.(L, core);
  }
  return L;
}
const pull = { turn: 1, pitch: 0.6, preset: 'cruise' };
const cruise = { preset: 'cruise' };
const grows = (L) => L.wing > 0.3 && L.need < 1;
/** Held at n g in air of this humidity for two seconds. */
function held(id, n, rh, v = 175) {
  const { m, S } = AIRFRAMES[id];
  const at = atmosphere(600);
  const qbar = 0.5 * at.rho * v * v;
  const air = setAir(createAir(), 600, 18, rh);
  const L = createLevels();
  for (let i = 0; i < 120; i++) updateLevels(L, { mode: 'free', agl: 600, tas: v, n, alpha: 0.03 + (n * m * 9.81) / (qbar * S * 3.9), mach: v / at.a, rho: at.rho, qbar }, aeroOf(id), air, 1 / 60);
  return L;
}

check('every aircraft has a row', AERO_IDS.length === 13 && Object.keys(AIRFRAMES).every((id) => AERO_IDS.includes(id)));
for (const id of AERO_IDS) {
  const { wing, tip, span } = aeroOf(id);
  assert.ok(wing[0][0] < wing[1][0] && wing[1][0] < wing[2][0] && wing.every(([, le, te]) => te > le) && Math.abs(span - 2 * tip[0]) < 1e-6, id);
}
const { default: facts } = await import('../../lib/fly/finish/aircraft/facts.js');
for (const [slug, { wing, tip, jet }] of Object.entries(MODEL_ROWS)) {
  const f = facts[slug];
  assert.ok(wing[0][0] < wing[1][0] && wing[1][0] < wing[2][0] && wing.every(([, le, te]) => te > le), slug);
  if (f) assert.ok(Math.abs(tip[0] - f.tips[1][0]) < 0.5 && Math.abs(jet - (f.engines[0]?.radius ?? 0)) < 0.02, `${slug} no longer fits its model`);
}
check('wings run from root to tip, leading edge ahead of trailing edge, on old models and new', true);
for (const id of AERO_IDS) {
  const v = AIRFRAMES[id].ias.cruise;
  const L = fly(id, { v, rh: 0.6, stick: cruise });
  assert.ok(L.wing < 0.02 && L.core < 0.02 && L.belt < 0.01 && L.tip < 0.3, `${id} ${JSON.stringify(L)}`);
}
check('straight and level in ordinary air: nothing over any wing', true);
const beside = fly('fighter', { v: 190, rh: 1, stick: cruise });
check('nor beside a cloud, where the air is full', beside.wing < 0.02 && beside.tip < 0.02, JSON.stringify(beside));

const wet = fly('fighter', { v: 190, rh: 0.75, stick: pull });
const middling = fly('fighter', { v: 190, rh: 0.5, stick: pull });
const desert = fly('fighter', { v: 190, rh: 0.18, tempC: 30, stick: pull });
check('a hard turn in wet air whitens the back', grows(wet) && wet.need < 0.75, JSON.stringify(wet));
check('drier air shows less of it', middling.need >= wet.need && desert.need > middling.need && desert.wing < wet.wing);
// The pilot must see his aircraft at all times: in rain the load decides, and three g draw a veil (cover of the hull measured in the lab: 3 % at 3 g, 11 at 6, 28 at 9).
const veil = held('fighter', 3, 1);
const limit = held('fighter', 9, 1);
check('in full air three g draw a veil at the leading edge, and nine leave the wings free', veil.need > 1.05 && veil.wing < 1 && veil.core < 2.4 && limit.need > 0.25 && limit.need < 0.55 && limit.wing > 1.8 && limit.wing < 2.6, JSON.stringify({ veil, limit }));
check('over the desert only the vortices draw threads', !grows(desert) && desert.tip > 0.3 && desert.core > 0.3, JSON.stringify(desert));
check('a sailplane leaves at most a whisper', fly('glider', { v: 34, rh: 0.75, stick: pull }).wing < 0.05);

const belt = (mach, rh) => fly('fighter', { v: mach * 338, y: 300, rh, stick: { speed: { to: mach * 338, accel: 80 } } }).belt;
check('the belt lives between Mach .90 and 1.05', belt(0.86, 0.75) < 0.02 && belt(0.97, 0.75) > 0.3 && belt(1.09, 0.75) < 0.02);
check('and needs humid air', belt(0.97, 0.2) < 0.02);

let step = 0;
for (const dt of [1 / 120, 1 / 60, 1 / 24]) {
  let last = null;
  fly('fighter', { v: 190, rh: 0.75, stick: pull, dt, each: (L) => { if (last) step = Math.max(step, Math.abs(L.wing - last.wing) / Math.max(1, dt * 60)); last = { wing: L.wing }; } });
}
check('no level jumps at any frame rate', step < 1.1, step.toFixed(2));
// A pull that is snatched whitens more than the same pull held.
{
  let most = 0; let least = 9;
  const end = fly('fighter', { v: 200, rh: 0.75, stick: { pitch: 1, preset: 'cruise' }, sec: 0.8, each: (L) => { most = Math.max(most, L.wing); least = Math.min(least, L.need); } });
  const kept = held('fighter', 8, 0.75);
  check('a snatch at the stick shows more than the same load held', most > kept.wing || least < kept.need, JSON.stringify({ most, least, end, kept }));
}
// The patterns on wing and belt run aft with the air, whose metres are counted round and round: no seam may show when the count begins again.
{
  const text = (f) => readFileSync(new URL(`../../lib/fly/finish/effects/${f}`, import.meta.url), 'utf8');
  const RUNS = Number(text('vapor.js').match(/RUNS = (\d+)/)[1]);
  const sheet = text('sheet.js'); const belt = text('vapor.js');
  const all = (s, r) => [...s.matchAll(r)].map((m) => Number(m[1]));
  const scales = [...all(sheet, /q \* vec3\([^,]+, [^,]+, ([.\d]+)\)/g), ...all(sheet, /q\.z \* ([.\d]+)/g), ...all(sheet, /uSheet\.z \* ([.\d]+)/g), ...all(belt, /uSheet\.z \* ([.\d]+)\)/g)];
  check('no seam in the vapour when the metres are counted anew', scales.length >= 7 && scales.every((q) => Math.abs(q * RUNS - Math.round(q * RUNS)) < 1e-6), scales.join(' '));
}

const at = (y, rh) => contrailForms(setAir(createAir(), y, Math.max(-56.5, 15 - 0.0065 * y), rh));
check('ice trails form high up and never low', at(1000, 0.9) === 0 && at(6000, 0.6) < 0.01 && at(10600, 0.4) > 0.9);
check('deserts are dry, cities on the sea are not', dryness(25.2, 8.6) < 0.45 && dryness(36.1, -112.1) < 0.5 && dryness(40.7, -74) > 0.95 && dryness(-22.9, -43.1) > 0.95);
const warm = setAir(createAir(), 0, 26, 0.75);
check('more expansion, more water', condense(warm, 0.8) > condense(warm, 0.9) && condense(warm, 1) === 0);

// --- Mach 1: the belt ends with the event, and what is left of it lives half a second
{
  const core = new FlightCore(AIRFRAMES.fighter);
  const air = createAir();
  const L = createLevels();
  core.set(330, 0, 0, 200);
  let was = false; let peak = 0; let at = null; let after = 0;
  for (let t = 0; t < 4; t += 1 / 60) {
    core.step(1 / 60, { speed: { to: 352, accel: 12 } });
    const a = atmosphere(core.pos.y); const mach = core.speed / a.a;
    setAir(air, core.pos.y, 24, 0.76);
    updateLevels(L, { mode: 'free', agl: 200, tas: core.speed, n: core.n, alpha: core.alpha, mach, rho: a.rho, qbar: 0.5 * a.rho * core.speed ** 2 }, aeroOf('fighter'), air, 1 / 60, !was && mach >= 1);
    if (!was && mach >= 1) at = t;
    was ||= mach >= 1;
    if (at === null) peak = L.belt; else after = Math.max(after, L.belt);
  }
  check('the belt stands before Mach 1 and is gone with it', peak > 0.5 && after === 0 && L.tornSigma > 0.5 && at !== null, `${peak} ${after}`);
}

// --- The clock of the flight: a rewind, a film, and home again
const { SceneFx } = await import('../../lib/fly/finish/effects/scene-fx.js');
const { PLAYER_ROWS } = await import('../../lib/fly/finish/effects/player-fx.js');
const { Recording } = await import('../../lib/fly/finish/flight/recording.js');
const { createFlightState } = await import('../../lib/fly/finish/flight/state.js');
const { Matrix4, Vector3 } = await import('three');
{
  const s = createFlightState();
  const recording = new Recording(s);
  const core = new FlightCore(AIRFRAMES.fighter);
  core.set(190, 0, 0, 500);
  const black = [0, 0, 0];
  const light = { sunDir: [0, 1, 0], sun: [5, 5, 5], moonDir: [0, 1, 0], moon: black, sky: [1, 1, 1], ground: black, zenith: [0.1, 0.2, 0.4], horizon: black };
  const runtime = { finishFlight: { recording }, weather: { wx: { found: true } }, geo: { x: 0, y: 40 }, traffic: { items: [] }, sky: { air: { inCloud: 0, humid: 0.75, tempC: 22, sunEye: 1 }, light } };
  const fx = new SceneFx();
  fx.board('fighter', [[-1, 0, 9], [1, 0, 9]]);
  const one = new Vector3(1, 1, 1);
  const show = () => fx.update({ s, runtime, matrix: new Matrix4().compose(s.pos, s.q, one), eye: s.pos, wall: 0, gain: 1, px: 700 });
  const fly = (dt) => {
    core.step(dt, { turn: 1, pitch: 0.7, preset: 'cruise' });
    const a = atmosphere(core.pos.y);
    s.t += dt; s.dt = dt; s.pos.copy(core.pos); s.q.copy(core.q); s.vel.copy(core.vel); s.airVel.copy(core.vel); s.tas = core.speed; s.n = core.n; s.alpha = core.alpha; s.agl = 500;
    s.mach = s.tas / a.a; s.rho = a.rho; s.qbar = 0.5 * a.rho * s.tas ** 2;
    recording.keep(s.t);
    show();
  };
  for (let i = 0; i < 600; i++) fly(1 / 60);
  const { ropes } = fx;
  /** What a row holds: births, and the longest piece without a gap before it. */
  const row = (r) => {
    const q = ropes.slots[r]; const out = [];
    for (let i = 0; i < q.size; i++) { const o = (q.at + i) * 14; if (ropes.data[o + 3] > -1e5) out.push(Array.from(ropes.data.slice(o, o + 8))); }
    out.sort((a, b) => a[3] - b[3]);
    let long = 0;
    out.forEach((p, i) => { if (i && p[7] > 0) long = Math.max(long, Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1], p[2] - out[i - 1][2])); });
    return { n: out.length, first: out[0]?.[3], last: out.at(-1)?.[3], long };
  };
  const live = row(0);
  check('a turn leaves threads', live.n > 100 && live.long < 40, JSON.stringify(live));

  // A film from four seconds ago, then wound on by two and back by three.
  const home = { t: s.t, pos: s.pos.clone(), q: s.q.clone(), vel: s.vel.clone(), n: s.n, alpha: s.alpha };
  s.mode = 'replay';
  for (const t of [home.t - 4, home.t - 2, home.t - 5]) {
    recording.read(t); s.airVel.copy(s.vel); show();
    const film = row(4);
    check(`a film at ${(t - home.t).toFixed(0)} s has the threads of that moment and no line across the sky`, film.last <= ropes.time + 1e-4 && ropes.time - film.last < 0.1 && film.n > 20 && film.long < 40, JSON.stringify(film));
  }
  check('the pilot\'s own threads wait untouched', row(0).n === live.n && row(0).last === live.last && ropes.u.uHide.value.x === 0 && ropes.u.uHide.value.y === 4 * 257);
  s.mode = 'free'; s.t = home.t; s.pos.copy(home.pos); s.q.copy(home.q); s.vel.copy(home.vel); s.airVel.copy(home.vel); s.n = home.n; s.alpha = home.alpha;
  show(); fly(1 / 60);
  check('and go on when the film is over', row(0).last >= live.last && row(0).long < 40 && ropes.u.uHide.value.x === 4 * 257);

  // Five seconds back within one, as after an impact, and on from there.
  s.mode = 'rewind';
  for (let u = 0; u <= 1; u += 1 / 78) { recording.read(home.t - 5 * u); s.airVel.copy(s.vel); s.dt = 0; show(); }
  check('a rewind writes nothing', row(0).last > ropes.time + 4.5 && ropes.u.uTime.value === ropes.time);
  s.mode = 'free';
  core.pos.copy(s.pos); core.vel.copy(s.vel); core.q.copy(s.q);
  recording.cut(s.t);
  for (let i = 0; i < 30; i++) fly(1 / 60);
  const on = row(0);
  check('the flight goes on from there and forgets what came after', on.last <= ropes.time + 1e-4 && on.long < 40 && on.n > 60, JSON.stringify(on));

  // The smoke of a show: a loop is one unbroken ring that lies for a minute, a rewind takes it back, and whoever flies through it tears it.
  {
    const SMOKE = PLAYER_ROWS.length - 1;
    const smoke = (runtime.smoke = { on: true });
    const from = ropes.time;
    const turn = core.step;
    core.step = (dt) => turn.call(core, dt, { pitch: 1, preset: 'cruise' });
    for (let i = 0; i < 26 * 60; i++) fly(1 / 60);
    const ring = row(SMOKE);
    check('a loop with smoke leaves one unbroken ring', ring.n > 100 && ring.long < 40 && ring.first - from < 0.1 && ropes.time - ring.last < 0.2, JSON.stringify(ring));
    const strengths = () => { const q = ropes.slots[SMOKE]; return Array.from({ length: q.size }, (_, i) => Math.abs(ropes.data[(q.at + i) * 14 + 7])).filter((v) => v > 0); };
    const whole = strengths().filter((v) => v > 0.9).length;
    const old = ropes.slots[SMOKE].at * 14; // its first point, 26 s old
    for (let i = 0; i < 6; i++) { ropes.begin(s.t + i / 60); ropes.tear(SMOKE, ropes.data[old] + ropes.origin.x, ropes.data[old + 1], ropes.data[old + 2] + ropes.origin.z, 0, 0, -200, 1, 11, ropes.time - 4); }
    ropes.begin(s.t);
    const torn = strengths().filter((v) => v < 0.5).length;
    check('whoever flies through it tears a hole of a few metres and leaves the rest', torn > 0 && torn < 12 && strengths().filter((v) => v > 0.9).length > whole - 14, `${torn} of ${whole}`);
    smoke.on = false;
    for (let i = 0; i < 30; i++) fly(1 / 60);
    const off = row(SMOKE);
    for (let i = 0; i < 30; i++) fly(1 / 60);
    check('switched off it writes nothing more', row(SMOKE).n === off.n && off.n - ring.n <= 2, `${ring.n} ${off.n} ${row(SMOKE).n}`);
    for (const v of [90, 200, 420]) check(`its row holds a minute at ${v} m/s`, PLAYER_ROWS[SMOKE] * Math.max(6, (v * 70) / 860) / v > 60);
    core.step = turn;
  }

  // --- Traffic: straight trails that cost nothing while nobody is near
  const jet = { hex: 'abc123', meta: { t: 'B77W' }, archetype: 0, rx: s.pos.x + 40000, ryd: 11000, rz: s.pos.z, yaw: 1, distM: 40000, flags: 0, stale: 0, fix0: null, fix1: { vE: 205, vN: 130, vUp: 0, latRad: 0, t: 0 } };
  const cessna = { ...jet, hex: 'c172', meta: { t: 'C172' }, archetype: 2, ryd: 1200 };
  runtime.traffic.items = [jet, cessna];
  let writes = 0;
  const { lay } = ropes;
  ropes.lay = function (...a) { writes++; return lay.apply(this, a); };
  for (let i = 0; i < 1200; i++) {
    const wall = i / 60;
    jet.rx = s.pos.x + 40000 + 205 * wall; jet.rz = s.pos.z - 130 * wall; jet.yaw = Math.atan2(205, 130);
    if (i === 60) writes = 0;
    fx.update({ s, runtime, matrix: null, eye: s.pos, wall, gain: 1, px: 700 });
  }
  const ice = row(PLAYER_ROWS.length);
  check('a jet in cruise has a trail from the first moment, a light aircraft none', ice.n === 104 && fx.traffic.byHex.size === 1, JSON.stringify(ice));
  check('it is written once a second and not once a frame', writes < 25, String(writes));
  check('it is straight', ice.long < 1.3 * 243 * 1.25);
  fx.dispose();
}
// --- Touching the ground, on PHYSICS' own wheels and hull: what flies up where, when, and on which side
{
  const { Matrix4, Vector3 } = await import('three');
  const { Undercarriage } = await import('../../lib/fly/finish/physics/wheels.js');
  const { Hull } = await import('../../lib/fly/finish/physics/hull.js');
  const { gearOf } = await import('../../lib/fly/finish/physics/gear.js');
  const { GROUNDS } = await import('../../lib/fly/finish/physics/ground.js');
  const { createFlightState } = await import('../../lib/fly/finish/flight/state.js');
  const { Touch } = await import('../../lib/fly/finish/effects/touch.js');
  const { GROUND } = await import('../../lib/fly/finish/effects/spray.js');
  const { BIT } = await import('../../lib/fly/finish/effects/bits.js');
  const one = new Vector3(1, 1, 1);

  /** Set down on this kind of ground; everything that was thrown up, t counted from the first contact. */
  function land(id, kind, { v = gearOf(id).approach, sink = 1.6, bank = 0, gear = 1, wet = 0, dry = 1, brake = 0, film = false, sec = 2.5, deck = {} } = {}) {
    const core = new FlightCore(AIRFRAMES[id]);
    core.wheels = new Undercarriage(core.F, gearOf(id));
    core.hull = new Hull(id, core.F, core.wheels);
    core.wheels.ground = { known: true, runway: null, h: 0, sx: 0, sz: 0, raw: 0, x: 0, z: 0, eased: 0, vx: 0, vy: 0, vz: 0, ...GROUNDS[kind], kind };
    core.gear = core.gearTo = gear;
    core.set(v, 0, -sink / v, core.wheels.clearance + 0.6, bank);
    const s = createFlightState();
    Object.assign(s.deck, deck);
    const out = { puffs: [], bits: [], marks: [] };
    const touch = new Touch(aeroOf(id), [[0, 0, 8]], {
      spray: { puff: (x, y, z, t, vx, vy, vz, life, size, growth, what, strength) => out.puffs.push({ x, t, what, strength }) },
      bits: { add: (what, x, y, z, t) => out.bits.push({ x, t, what }) },
      marks: { draw: (key, x, y, z, k, t, strength) => { if (strength > 0.1) out.marks.push({ key, z, t }); } },
    });
    const matrix = new Matrix4();
    let first = null;
    for (let t = 0; first === null ? t < 6 : t < first + sec; t += 1 / 60) {
      core.wheels.brake = first === null ? 0 : brake;
      for (let i = 0; i < 2; i++) { core.agl = core.pos.y; core.wheels.ground.x = core.pos.x; core.wheels.ground.z = core.pos.z; core.step(1 / 120, { lever: 0, pitch: first === null ? 0 : -0.4 }); }
      Object.assign(s, { k: 1, t, surface: kind, agl: core.pos.y, ground: 0, spool: 0, reheat: 0, tas: core.speed });
      s.pos.copy(core.pos); s.q.copy(core.q); s.vel.copy(core.vel);
      core.wheels.legs.forEach((g, i) => Object.assign(s.wheels[i], { body: { x: g.x, y: g.y, z: g.z }, load: g.load, travel: g.travel - g.rest, skid: g.skid, spin: g.spin }));
      const { worst } = core.hull;
      s.events = worst.part ? [{ type: 'touch', kind, part: worst.part, x: worst.x, y: worst.y, z: worst.z, speed: worst.into, along: worst.along, force: 0.5 }] : [];
      if (first === null && (core.wheels.touching || worst.part)) first = t;
      worst.part = null; worst.along = worst.force = worst.into = 0;
      touch.step(s, matrix.compose(core.pos, core.q, one), t, { dry, wet, film });
    }
    for (const list of Object.values(out)) for (const o of list) o.t -= first;
    return out;
  }
  const of = (list, what) => list.filter((o) => o.what === what);
  const span = (list) => (list.length ? Math.max(...list.map((o) => o.t)) - Math.min(...list.map((o) => o.t)) : 0);

  const jet = land('fighter', 'runway', { brake: 1 });
  const smoke = of(jet.puffs, GROUND.smoke);
  const early = smoke.filter((o) => o.t < 0.6);
  check('a tyre smokes the moment it meets the runway and for less than a second', smoke.length > 30 && Math.min(...smoke.map((o) => o.t)) > -0.02 && early[0].t < 0.08 && span(early) < 0.6 && smoke.length < 400, `${smoke.length} ${span(early)}`);
  const rubber = jet.marks.filter((o) => o.key === 0 && o.t < 0.7).map((o) => o.z);
  check('it leaves eight to forty-five metres of rubber', Math.max(...rubber) - Math.min(...rubber) > 8 && Math.max(...rubber) - Math.min(...rubber) < 45, String(Math.max(...rubber) - Math.min(...rubber)));
  check('brakes at work do not smoke', !land('fighter', 'runway', { brake: 1, sec: 5 }).puffs.some((o) => o.t > 3 && o.what === GROUND.smoke && o.strength > 0.5));
  const tilted = of(land('fighter', 'runway', { bank: 0.09, sec: 1 }).puffs, GROUND.smoke);
  check('the lower wheel smokes first', tilted.slice(0, 5).every((o) => o.x > 0) && tilted.some((o) => o.x < 0));
  const heavy = land('airliner', 'runway', { sec: 1 });
  const born = heavy.puffs.map((o) => o.t).sort((a, b) => a - b);
  check('the axles of a truck smoke one after the other', new Set(heavy.puffs.map((o) => Math.round(o.x * 2))).size >= 4 && born[Math.floor(born.length / 2)] - born[0] > 0.1);

  const kinds = Object.fromEntries(['grass', 'soil', 'snow', 'sand', 'shallows', 'ice'].map((kind) => [kind, land('prop', kind, { sec: 1.2 })]));
  check('a meadow gives dust, clods and blades, never tyre smoke', of(kinds.grass.puffs, GROUND.dust).length > 10 && of(kinds.grass.bits, BIT.blade).length > 5 && of(kinds.grass.bits, BIT.clod).length > 5 && !of(kinds.grass.puffs, GROUND.smoke).length);
  check('snow flies as powder, sand as sand, shallows as water', of(kinds.snow.puffs, GROUND.snow).length > 10 && of(kinds.sand.puffs, GROUND.sand).length > 10 && of(kinds.shallows.puffs, GROUND.water).length > 20 && !of(kinds.snow.puffs, GROUND.dust).length);
  check('ice gives nothing but flakes', !kinds.ice.puffs.length && kinds.ice.bits.every((o) => o.what === BIT.flake));
  check('wet earth does not dust', !of(land('prop', 'soil', { wet: 1, sec: 1 }).puffs, GROUND.dust).length);
  const wet = land('fighter', 'runway', { wet: 1, sec: 1 });
  check('a wet runway gives water, and hardly any smoke or rubber', of(wet.puffs, GROUND.water).length > 40 && of(wet.puffs, GROUND.smoke).every((o) => o.strength < 0.8));

  const belly = land('fighter', 'runway', { gear: 0, sec: 1 });
  check('bare metal on the runway throws sparks, in the wet far fewer', of(belly.bits, BIT.spark).length > 60 && of(land('fighter', 'runway', { gear: 0, wet: 1, sec: 1 }).bits, BIT.spark).length < 0.2 * of(belly.bits, BIT.spark).length);
  const trap = land('fighter', 'deck', { deck: { hook: 1 } });
  const shot = land('fighter', 'deck', { deck: { shot: 40 }, v: 60 });
  const sparks = of(trap.bits, BIT.spark);
  check('on the deck of a ship no earth flies and nothing is left lying', !of(trap.bits, BIT.clod).length && !trap.marks.length && !shot.bits.length && !shot.puffs.length && !shot.marks.length, JSON.stringify([trap.marks.length, shot.bits.length, shot.puffs.length]));
  check('the hook throws one short shower', sparks.length > 30 && Math.max(...sparks.map((o) => o.t)) < 0.35, `${sparks.length}`);
  const ditch = land('fighter', 'water', { gear: 0, sink: 2.5, sec: 1 });
  const sides = [ditch.puffs.filter((o) => o.x > 0).length, ditch.puffs.filter((o) => o.x < 0).length];
  check('water is thrown up on both sides alike', ditch.puffs.length > 90 && Math.abs(sides[0] - sides[1]) < 0.15 * ditch.puffs.length, sides.join('/'));
  const again = land('fighter', 'runway', { film: true, sec: 1 });
  check('a film throws it up again and draws no second line', !again.marks.length);
}
// --- Two faults nobody noticed for hours: hot air drawn over the flame, and water torn off in one piece seen from its back
{
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  check('three draws the largest order first where depth is reversed', /if \( reversedDepth \) \{[^}]*transparent\.reverse\(\)/.test(read('../../node_modules/three/build/three.module.js')));
  check('so the hot air, which holds the picture without the flame, comes first', /haze\.renderOrder = renderer\.capabilities\.reversedDepthBuffer \? 99 : -99/.test(read('../../lib/fly/finish/effects/fire.js')));
  {
    // Photo mode, close behind a nozzle that leaves the picture on the right and at the top: hot air reads what was copied of THIS picture, and nothing beyond.
    const { Matrix4, PerspectiveCamera } = await import('three'), { Fire } = await import('../../lib/fly/finish/effects/fire.js'), { PICTURE } = await import('../../lib/fly/finish/effects/grab.js');
    const screen = { width: 5120, height: 1440 }, camera = new PerspectiveCamera(40, 5120 / 1440, 0.1, 1e5), fire = new Fire([{ pos: [0, 0, 6], radius: 0.5 }], true), held = [];
    const renderer = { capabilities: { reversedDepthBuffer: true }, getRenderTarget: () => screen, setRenderTarget() {}, initRenderTarget() {}, compileAsync: () => new Promise(() => {}), copyFramebufferToTexture() {} };
    camera.position.set(-9, -3, 22); camera.lookAt(-15, -7, 6); camera.updateMatrixWorld(true); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    for (const x of [-4, 0, 0.7]) { fire.haze.matrixWorld.copy(new Matrix4().makeTranslation(x, x * 0.4, 0)); fire.haze.visible = true; fire.rect.fill(-1); fire.before(renderer, camera); if (fire.rect[2] > 0) held.push([...fire.h.uHeld.value.toArray(), ...PICTURE.uPictureAt.value.toArray(), ...fire.rect]); }
    const inside = held.every(([x0, y0, x1, y1, ax, ay, rx, ry, rw, rh]) => x0 === ax + 0.5 && y0 === ay + 0.5 && x1 === rx + rw - 0.5 && y1 === ry + rh - 0.5 && x1 <= screen.width - 0.5 && y1 <= screen.height - 0.5);
    const { fragmentShader } = fire.haze.material, reads = [...fragmentShader.matchAll(/(?:texelFetch\(uDepth, ivec2\(to\)|textureLod\(uPicture, \(to)/g)];
    check('hot air at the edge of the picture reads nothing from beyond it', held.length === 3 && inside && held.some((h) => h[2] === 5119.5) && held.some((h) => h[3] === 1439.5) && reads.length === 2 && fragmentShader.match(/uPicture,/g).length === 2 && /vec2 to = clamp\(gl_FragCoord\.xy \+ push .*, uHeld\.xy, uHeld\.zw\);/.test(fragmentShader), JSON.stringify(held));
  }
  const { hotMetal } = await import('../../lib/fly/finish/effects/light.js');
  const c = { setRGB(r, g, b) { Object.assign(this, { r, g, b }); } };
  const after = (s) => { hotMetal(c, Math.exp(-s / 1.3)); return c.r; };
  check('a nozzle glows red half a second after the burner and no longer after three', after(0) > 2 && after(0.5) > 0.3 && c.r > 5 * c.g && after(3) < 0.002, `${c.r}`);
  // The same quad as the soft puffs: right x up looks at the eye, and so must across x draw.
  const eye = new Vector3(0.3, -0.2, -1).normalize();
  const draw = new Vector3(0.4, 0.9, 0.1).addScaledVector(eye, -eye.dot(new Vector3(0.4, 0.9, 0.1))).normalize();
  const front = (x, y) => new Vector3().crossVectors(x, y).dot(eye) < 0;
  const right = new Vector3().crossVectors(eye, new Vector3(0, 1, 0)).normalize();
  check('a sheet of water shows its face', front(right, new Vector3().crossVectors(right, eye)) && front(new Vector3().crossVectors(eye, draw), draw) && /normalize\(cross\(f, draw\)\) \* c\.x/.test(read('../../lib/fly/finish/effects/spray.js')));
}

// --- Flocks, rags of cloud, ice, light in the murk, the front on the water, live landings
{
  const { Matrix4, PerspectiveCamera, Vector3 } = await import('three');
  const { createFlightState } = await import('../../lib/fly/finish/flight/state.js');
  const { Birds } = await import('../../lib/fly/finish/effects/birds.js');
  const { Tatters } = await import('../../lib/fly/finish/effects/tatters.js');
  const { Rime } = await import('../../lib/fly/finish/effects/rime.js');
  const { Murk } = await import('../../lib/fly/finish/effects/murk.js');
  const { Front } = await import('../../lib/fly/finish/effects/front.js');
  const { Landings } = await import('../../lib/fly/finish/effects/landings.js');
  const { LAMP_AIR } = await import('../../lib/fly/finish/effects/lamps.js');
  const { GROUND } = await import('../../lib/fly/finish/effects/spray.js');
  const s = createFlightState();
  const north = (v, agl) => { Object.assign(s, { k: 1, agl, tas: v, ground: 0, grounded: false, dt: 1 / 60 }); s.pos.set(0, agl, 0); s.vel.set(0, 0, -v); s.airVel.copy(s.vel); };
  const place = new Matrix4();
  const fly = (sec, each, dt = 1 / 60) => { for (let t = dt; t < sec; t += dt) { s.t = t; s.pos.addScaledVector(s.vel, dt); each(t, place.setPosition(s.pos), dt); } };

  const birds = new Birds();
  const farm = { landAt: () => 3, waterAt: () => false, engine: null };
  let rose = 0;
  const away = []; // m aside each bird sits, and how it flees: the same sign, away from the way that is flown
  const { rise } = birds;
  birds.rise = function (...a) { rose++; const from = birds.used; rise.apply(this, a); for (let i = from; i < birds.used; i++) { const o = i * birds.lanes; away.push([birds.data[o] + birds.origin.x, birds.data[o + 4]]); } };
  north(180, 40);
  fly(60, (t) => birds.watch(s, farm, t, 0));
  check('flocks rise now and then over fields, not everywhere', rose > 2 && rose < 14, String(rose));
  check('and break away from the way one flies', away.every(([x, dx]) => Math.sign(x) === Math.sign(dx) || Math.abs(x) < 26) && Math.min(...away.map(([x]) => Math.abs(x))) > 3, String(Math.min(...away.map(([x]) => Math.abs(x)))));
  birds.clear(); rose = 0; north(180, 300); fly(20, (t) => birds.watch(s, farm, t, 0));
  check('none for somebody who flies high, none at night', rose === 0 && (north(180, 40), fly(20, (t) => birds.watch(s, farm, t, 1)), rose === 0));

  const rags = [];
  const tatters = new Tatters(aeroOf('fighter'), { puff: (x, y, z) => rags.push(z) });
  const sky = { cloudBaseM: 1300, cloudTopM: 3000, cloudAt: (x, y, z) => (z > -400 && z < -100 ? 1 : 0) };
  north(200, 1600); fly(6, (t, m) => tatters.step(s, m, t, sky));
  check('rags of cloud trail behind whoever leaves one, for a second and no longer', rags.length > 40 && Math.max(...rags) < -60 && Math.min(...rags) > -400 - 1.6 * 200, `${rags.length} ${Math.min(...rags)}`);
  const n = rags.length;
  sky.cloudAt = () => 1; north(200, 1600); fly(3, (t, m) => tatters.step(s, m, t + 10, sky));
  check('in the thick of it nobody sees any', rags.length === n);

  const cold = { tempC: -6, inCloud: 1 };
  const flakes = [];
  const iced = (v) => { const r = new Rime(aeroOf('prop'), { add: (...a) => flakes.push(a) }); north(v, 1500); fly(40, (t, m, dt) => r.step(s, cold, m, t, dt)); return r; };
  const slow = iced(60);
  check('ice grows on a slow aircraft in cold cloud, a fast one is too warm for it', slow.level > 0.9 && iced(220).level === 0 && !flakes.length);
  cold.tempC = 6; cold.inCloud = 0; fly(12, (t, m, dt) => slow.step(s, cold, m, t + 40, dt));
  check('in warm air it breaks off', slow.level === 0 && flakes.length > 60, String(flakes.length));

  const murk = new Murk();
  LAMP_AIR.uMist.value = 0.02;
  murk.update(place, [0, 8], 1, null, 1, 1);
  check('the burner lights a cloud at night', murk.mesh.visible && murk.u.uReach.value > 30);
  murk.update(place, [0, 8], 1, null, 0, 1);
  const byDay = murk.mesh.visible;
  LAMP_AIR.uMist.value = 2e-5; murk.update(place, [0, 8], 1, null, 1, 1);
  check('not by day and not in clear air', !byDay && !murk.mesh.visible);
  LAMP_AIR.uMist.value = 0.02; murk.update(place, [0, 8], 1, null, 1, 1); murk.mesh.updateMatrixWorld(true);
  const camera = new PerspectiveCamera(); camera.position.copy(s.pos).add(new Vector3(0, 0, 40)); camera.updateMatrixWorld(true); murk.before(camera);
  check('its lamps stand where the nozzles are', Math.abs(murk.u.uLamp.value[0].z + 40 - 9.5) < 0.1, JSON.stringify(murk.u.uLamp.value[0]));

  const front = new Front();
  const light = { uSunDir: { value: new Vector3(0, 1, 0) }, uSunLight: { value: new Vector3(1, 1, 1) }, uSkyLight: { value: new Vector3(1, 1, 1) } };
  const seen = (mach, agl, kind) => { north(mach * 340, agl); s.mach = mach; front.update(s, kind, 10, light); return front.mesh.visible; };
  check('the front of the shock shows on water above Mach 1 and low down only', seen(1.1, 30, GROUND.water) && !seen(0.98, 30, GROUND.water) && !seen(1.1, 200, GROUND.water) && !seen(1.1, 30, null));

  const smoke = [];
  const landings = new Landings({ puff: (...a) => smoke.push(a) });
  const liner = { hex: 'a1', meta: { t: 'B738' }, archetype: 0, rx: 500, ryd: 60, rz: 0, yaw: 0, distM: 500, flags: 0, fix1: { vE: 0, vN: 70, latRad: 0 } };
  const parked = { ...liner, hex: 'a2', flags: 1 };
  for (let t = 0; t < 4; t += 0.1) { if (t > 2) liner.flags = 1; landings.update([liner, parked], t, t, 0); }
  check('a jet that lands smokes once, one that stands there never', smoke.length === 56, String(smoke.length));
}
console.log(`${n} checks`);
