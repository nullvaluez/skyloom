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

check('every aircraft has a row', AERO_IDS.length === 27 /* fifteen and the twelve airliners of 26 December */ && Object.keys(AIRFRAMES).every((id) => AERO_IDS.includes(id)));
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

// The line of 26 December: whoever is before the nose is locked, and the altitude line of the old night style was drawn behind him: orange
// at 10,000 ft, as wide far off as near, with a corner at every report of his place, across the whole picture.
{
  const { default: taken } = await import('../../lib/fly/finish/effects/replaces.js');
  check('no line of the old night style behind a locked aircraft', taken.includes('TrafficTracers'), taken.join(' '));
  const scene = readFileSync(new URL('../../components/fly/FlyScene.jsx', import.meta.url), 'utf8');
  check('and none is mounted past that list', scene.split('<TrafficTracers').length === 2 && scene.includes("{keep('TrafficTracers') && <TrafficTracers"));
}
const at = (y, rh) => contrailForms(setAir(createAir(), y, Math.max(-56.5, 15 - 0.0065 * y), rh));
check('ice trails form high up and never low', at(1000, 0.9) === 0 && at(6000, 0.6) < 0.01 && at(10600, 0.4) > 0.9);
{
  // The player flies low under a clear winter sky: what he sees of an airliner is its trail. With lives of five to nine seconds the sky was full of chalk marks.
  const { highCloud, lies } = await import('../../lib/fly/finish/effects/trails.js');
  const now = Date.now; const lives = []; highCloud(0);
  for (let h = 0; h < 40; h++) { Date.now = () => 1.79e12 + h * 3600000; for (let i = 0; i < 30; i++) lives.push(lies(((i * 37) % 30) * 5300 - 80000, 9400 + ((i * 11) % 30) * 100, ((i * 17) % 30) * 5300 - 80000)); }
  Date.now = now; highCloud(null); lives.sort((a, b) => a - b); const at = (q) => lives[Math.floor(q * (lives.length - 1))], long = lives.filter((v) => v > 200).length / lives.length;
  check('under a clear report half of all trails last longer than half a minute, none is a stub, one in ten or more lies for minutes, most are gone soon', at(0.5) > 30 && lives[0] > 14 && long > 0.08 && long < 0.35, JSON.stringify([lives[0], at(0.5), long].map((v) => +v.toFixed(2))));
}
{
  // Where the ribbon of a trail stands, in the cross-section with the eye in the middle: a port of the vertex shader of ice.js. It stood at the line of flight, the ice sinks away below it, and whoever flew between the two saw nothing.
  const { iceVertex } = await import('../../lib/fly/finish/effects/ice.js');
  const ss = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, mix = (a, b, t) => a + (b - a) * t, turnTo = (a, b) => Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]), life = 1000;
  const form = (span, age, early, engines = 0.3) => { const b = 0.785 * span, tau = age / (3 + 0.3 * span), sink = 4 * b * (1 - Math.exp(-0.25 * tau)), G = Math.exp(Math.min(4, -3.1 + 1.05 * tau * (0.35 + 1.3 * early)));
    return { span, engines, b, tau, age, sink, G, r: b * (0.035 + 0.15 * Math.sqrt(tau) + 0.042 * Math.min(tau, 9)) + 1.1 * (1 - Math.exp(-6 * age)), left: 1 - ss(0.7, 3.2, G), rope: ss(0.4, 2.2, G) * (1 - ss(16, 40, tau)) * (1 - ss(170, 460, age)), Rc: b * (0.7 + 0.05 * Math.min(tau, 30)),
      wide: 0.4 * b + 0.3 * Math.max(0, age - 1.5 * age / tau), high: 0.55 * sink + 0.25 * b, z: -0.5 * sink, there: ss(0.25, 2.2, tau) * (0.4 + 1.05 * ss(5, 20, tau)) * (1 - ss(0.45, 1, age / life)) }; };
  const spread = (m, c, ax, lean) => { const u = [(c[0] - lean * c[1]) / ax[0], c[1] / ax[1]], away = Math.hypot(...u), turn = mix(3.1, Math.asin(Math.min(1, 1 / away)), ss(0.5, 1.3, away)), C = Math.cos(turn);
    return [-1, 1].map((s) => { const Z = s * Math.sin(turn), y = (Z * u[0] + C * u[1]) * ax[1]; return turnTo(m, c) + turnTo(c, [(C * u[0] - Z * u[1]) * ax[0] + lean * y, y]); }); };
  const ribbon = (f, x, y, lean) => {
    const px = 0.02, grown = Math.min(1, f.G), veil = [-x, f.z - y], pair = [-x, -f.sink - y], m = veil.map((v, i) => mix(v, pair[i], ss(0, 0.5, Math.max(f.left, f.rope))) + 1e-4), off = Math.hypot(...m), half = mix(0.5 * f.span * f.engines, 0.5 * f.b, ss(0.02, 0.35, f.tau));
    const body = [1.16 * half * (1 + 0.8 * grown), 0.55 * f.b * grown].map((v, i) => 1.2 * Math.max(f.left > 0 ? v + 1.5 * f.r : 0, f.rope > 0 ? 1.7 * f.Rc + 0.3 * f.b * i : 0)), both = body[0] > 0 && f.there > 0.003;
    let ends = body[0] > 0 ? spread(m, pair, body, 0) : [9, -9];
    if (both || !(body[0] > 0)) { const q = Math.sqrt(Math.min(4.4, Math.max(0.01, Math.log(f.there * 400 + 1e-9)))), o = spread(m, veil, [f.wide * q, f.high * q], lean); ends = [Math.min(ends[0], o[0]), Math.max(ends[1], o[1])]; }
    const mid = 0.5 * (ends[0] + ends[1]) * (1 - (both ? ss(2, 3, Math.abs(turnTo(m, veil))) : 0)); let wide = Math.max(ends[1] - mid, mid - ends[0]) + 1.6 * px / Math.max(off, half); wide = Math.min(wide + ss(2.8, 3.05, wide), 3.14159);
    return [-1, -0.5, 0, 0.5, 1].map((side) => { const turn = mid + side * wide, a = Math.atan2(m[1], m[0]) + turn, R = Math.max(off / Math.max(Math.cos(turn), 0.6), half); return { x: R * Math.cos(a), y: R * Math.sin(a), edge: side * mix(1, 0.8, ss(1, 2, wide)) }; });
  };
  const shown = (P, dx, dy) => { for (let i = 0; i < 4; i++) { const a = P[i], ux = P[i + 1].x - a.x, uy = P[i + 1].y - a.y, det = dx * uy - dy * ux, t = (a.x * uy - a.y * ux) / det, s = (a.x * dy - a.y * dx) / det; if (t > 0 && s >= 0 && s <= 1) return 1 - ss(0.86, 1, Math.abs(a.edge + (P[i + 1].edge - a.edge) * s)); } return 0; };
  // The ice before the eye along a ray, as the fragment adds it up, in air of the middling kind; W: where in its waves the pair is.
  const ice = (f, ex, ey, dx, dy, lean, W) => {
    let sum = 0; const grown = f.G / (1 + f.G ** 4) ** 0.25, g = (1 + grown * W) / (1 + grown), fades = 1 - ss(0.55, 1, f.age / life);
    const disc = (x, y, R, depth) => { const t = (x - ex) * dx + (y - ey) * dy, miss = (x - ex) * dy - (y - ey) * dx; sum += depth * fades * 0.62 * Math.exp(-2 * miss * miss / R / R) * ss(0.4 * R, 1.6 * R + 2, t); };
    if (f.left > 0) for (const s of [-1, 1]) disc(s * 0.5 * f.b * (1 + 0.8 * grown) * g ** mix(1, 0.4, ss(0.7, 1.8, f.G)), 0.42 * f.b * grown * W - f.sink, f.r, 3.2 * f.left * Math.sqrt(0.1 * f.b / (f.r + 0.05 * f.b)));
    if (f.rope > 0) disc(0, f.b * (0.1 + 0.1 * W) - f.sink, f.Rc, 1.55 * f.rope * Math.sqrt(f.b / f.Rc));
    const oy = ey - f.z, p = [(ex - lean * oy) / f.wide, oy / f.high], v = [(dx - lean * dy) / f.wide, dy / f.high], vv = v[0] ** 2 + v[1] ** 2, t = -(p[0] * v[0] + p[1] * v[1]) / vv, up = (oy + dy * t) / f.high;
    sum += f.there * Math.exp(-((p[0] + v[0] * t) ** 2) - (p[1] + v[1] * t) ** 2) * Math.min(1 / Math.sqrt(vv) / f.high, 7) / Math.sqrt(1 + 0.3 * (f.wide ** 2 + (lean * f.high) ** 2) / f.b ** 2) * mix(1, 1 - ss(0.4, 1.3, up), 0.85) * mix(1, ss(-1.75, -0.1, up), ss(4, 18, f.tau)) * ss(-1.3, 1.3, t * Math.sqrt(vv));
    return 1 - Math.exp(-sum);
  };
  let worst = [1];
  for (const span of [29, 36, 65]) for (const age of [5, 10, 20, 40, 60, 90, 150, 300, 600]) for (const early of [0.35, 0.65]) for (const y of [-60, -45, -30, -15, -5, -2, 2, 5, 15, 30, 60]) for (const x of [0.5, 20, -20]) for (const W of [-0.8, 0.8]) {
    const f = form(span, age, early), lean = 0.0038 * age, P = ribbon(f, x, y, lean); let all = 0, there = 0;
    for (let i = 0; i < 180; i++) { const a = (i + 0.5) / 90 * Math.PI, c = ice(f, x, y, Math.cos(a), Math.sin(a), lean, W); if (c > 0.004) { all += c; there += c * shown(P, Math.cos(a), Math.sin(a)); } }
    if (all && there / all < worst[0]) worst = [there / all, span, age, x, y];
  }
  // From behind our own aircraft one looks along the trail: a ribbon that stands farther off than the ice is met only beyond the nozzle, where there is none.
  let far = 0, close = 9; for (const age of [0.02, 0.05, 0.1]) for (const y of [1, 2, 4]) for (const x of [0, 1, 3]) for (const s of [-1, 1]) { const f = form(12.3, age, 0.5, 0.16), P = ribbon(f, x, y, 0), dx = s * 1 - x, dy = -f.sink - y; for (let i = 0; i < 4; i++) { const a = P[i], ux = P[i + 1].x - a.x, uy = P[i + 1].y - a.y, det = dx * uy - dy * ux, t = (a.x * uy - a.y * ux) / det, at_ = (a.x * dy - a.y * dx) / det; if (t > 0 && at_ >= 0 && at_ <= 1) { far = Math.max(far, t); close = Math.min(close, t); } } }
  check('close behind an aircraft the ribbon stands where the two streams are', far < 2.2 && close > 0.45, `${close.toFixed(2)}..${far.toFixed(2)} of the way to them`);
  const text = iceVertex(1, 1, 1), ported = ['smoothstep(.5, 1.3, away)', 'spread(m, pair, body, 0.)', 'at = max(off / max(cos(turn), .6), half_)', 'smoothstep(2.8, 3.05, wide), 3.14159)', 'vec3 p = S * at.x + U * at.y + T * ahead'];
  check('from 60 m under a trail to 60 m over it its ribbon covers the ice in it', worst[0] > 0.97 && ported.every((s) => text.includes(s)), JSON.stringify([worst, ported.filter((s) => !text.includes(s))]));
}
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
const { PLAYER_ROWS, SHOW } = await import('../../lib/fly/finish/effects/player-fx.js');
const { LANES } = await import('../../lib/fly/finish/effects/ropes.js');
const { RINGS } = await import('../../lib/fly/finish/effects/trails.js');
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
    for (let i = 0; i < q.size; i++) { const o = (q.at + i) * LANES; if (ropes.data[o + 3] > -1e5) out.push(Array.from(ropes.data.slice(o, o + 8))); }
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
    const SMOKE = SHOW;
    const smoke = (runtime.smoke = { on: true });
    const from = ropes.time;
    const turn = core.step;
    core.step = (dt) => turn.call(core, dt, { pitch: 1, preset: 'cruise' });
    for (let i = 0; i < 26 * 60; i++) fly(1 / 60);
    const ring = row(SMOKE);
    check('a loop with smoke leaves one unbroken ring', ring.n > 100 && ring.long < 40 && ring.first - from < 0.1 && ropes.time - ring.last < 0.2, JSON.stringify(ring));
    const strengths = () => { const q = ropes.slots[SMOKE]; return Array.from({ length: q.size }, (_, i) => Math.abs(ropes.data[(q.at + i) * LANES + 7])).filter((v) => v > 0); };
    const whole = strengths().filter((v) => v > 0.9).length;
    const old = ropes.slots[SMOKE].at * LANES; // its first point, 26 s old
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
  check('a jet in cruise has a trail from the first moment, a light aircraft none', ice.n === RINGS[0] && fx.traffic.byHex.size === 1, JSON.stringify(ice));
  check('it is written once a second and not once a frame', writes < 25, String(writes));
  check('it is straight', ice.long < 1.3 * 243 * 2.4); // a point every 2.4 s since the waves are computed for each pixel

  // Two reports that put him 150 m aside, one after the other: the trail follows in a long bend. It used to be put right within eight seconds, and a kink of five degrees stayed in the sky.
  {
    const q = ropes.slots[PLAYER_ROWS.length];
    let aside = 0;
    for (let i = 1200; i < 3000; i++) {
      const wall = i / 60;
      if (wall > 22 && wall < 24.5) aside += 150 / 150;
      if (wall > 34 && wall < 36.5) aside -= 150 / 150;
      jet.rx = s.pos.x + 40000 + 205 * wall + 0.535 * aside; jet.rz = s.pos.z - 130 * wall + 0.845 * aside;
      fx.update({ s, runtime, matrix: null, eye: s.pos, wall, gain: 1, px: 700 });
    }
    const p = Array.from({ length: q.size }, (_, i) => Array.from(ropes.data.slice((q.at + i) * LANES, (q.at + i) * LANES + 8))).filter((v) => v[3] > -1e5).sort((a, b) => a[3] - b[3]);
    const course = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);
    const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * 57.3;
    const bends = p.slice(1, -1).map((v, i) => turn(course(p[i], v), course(v, p[i + 2])));
    const off = p.slice(1, -1).map((v, i) => turn(Math.atan2(v[4], v[6]), course(p[i], p[i + 2])));
    check('two reports that put him 150 m aside leave no kink in his trail', Math.max(...bends) < 0.5 && Math.max(...off) < 0.3, `${Math.max(...bends).toFixed(2)} ${Math.max(...off).toFixed(2)} degrees`);
  }
  fx.dispose();
}
{
  // The bookkeeping of the trails, on the rings themselves. drawn: the ages the shader shows of a pair of rings, laid together; holes: what is missing between them.
  const { FRESH, KIND, Ropes } = await import('../../lib/fly/finish/effects/ropes.js');
  const { ICE } = await import('../../lib/fly/finish/effects/player-fx.js');
  const { POINT, FAR_POINT, TrafficTrails } = await import('../../lib/fly/finish/effects/trails.js');
  const AT = PLAYER_ROWS.length, sky = () => { const ropes = new Ropes([...PLAYER_ROWS, ...RINGS, ...RINGS, ...RINGS], 8, ICE); return { ropes, tr: new TrafficTrails(ropes, AT, 3) }; };
  const plane = (more) => ({ hex: 'abc123', meta: { t: 'A320' }, archetype: 0, rx: 0, ryd: 10700, rz: 0, yaw: 0, bank: 0, distM: 12000, flags: 0, stale: 0, fix0: null, fix1: { vE: 0, vN: 240, vUp: 0, latRad: 0, t: 0 }, ...more });
  const drawn = (ropes, s, now) => { const q = ropes.slots[s], d = ropes.data, e = ropes.ends, k = 2 * s * LANES, old = (s - ICE) % 2, out = [];
    const add = (from, to, life) => { const lo = Math.max(now - to, old ? FRESH : 0), hi = Math.min(now - from, life, old ? 1e9 : FRESH); if (hi > lo) out.push([lo, hi]); };
    for (let i = 0; i < q.size; i++) { const a = (q.at + i) * LANES, b = a + LANES; if (d[a + 10] > 0 && d[b + 3] >= d[a + 3] && d[b + 7] >= 0) add(d[a + 3], d[b + 3], Math.max(d[a + 10], d[b + 10])); }
    if (e[k + 10] > 0) add(e[k + 3], now, e[k + 10]); return out; };
  const holes = (ropes, s, now) => { let to = 0; const out = []; for (const [a, b] of [...drawn(ropes, s, now), ...drawn(ropes, s + 1, now)].sort((a, b) => a[0] - b[0])) { if (a > to + 0.3) out.push(`${to.toFixed(0)}..${a.toFixed(0)} s`); to = Math.max(to, b); } return out; };
  const own = { kind: 0, seed: 0.6, life: 900, span: 12.3, wx: 0, wz: 0, spacing: 0, bank: 0 };
  const fly = (ropes, x, z, h, v, strength = 1) => { for (let r = 0; r < 2; r++) { own.kind = r ? KIND.old : KIND.ice; own.spacing = v * (r ? FAR_POINT : POINT); ropes.feed(ICE + r, x, 10000, z, Math.sin(h), 0, -Math.cos(h), strength, 1, own); } };
  {
    const { ropes, tr } = sky(), ice = ropes.parts.filter((p) => p.from === ICE);
    for (let i = 0; i < 412 * 20; i++) { const t = i / 20; ropes.begin(t, t); own.life = t < 360 ? 1000 : 16; fly(ropes, 0, -240 * t, 0, 240, t < 380 ? 1 : 0); ropes.end(1000); }
    own.life = 900;
    const seen = ice.every((p) => p.mesh.visible);
    // Each trail of the traffic is laid through moist and dry air: its row is free when the last of its points is gone, not before and not long after.
    const off = [];
    for (let i = 0; i < 12; i++) { ropes.begin(500 + 2000 * i, 500 + 2000 * i); tr.clear(); tr.update({ traffic: { items: [plane({ rx: 43000 * i })] } }, 1);
      const q = ropes.slots[tr.rows.find((r) => r.t).at + 1]; let last = 0; for (let n = 0; n < q.size; n++) { const a = (q.at + n) * LANES; last = Math.max(last, ropes.data[a + 3] + ropes.data[a + 10]); } off.push(q.until - last); }
    check('a trail stays for as long as any of its points lives, whatever the air is where it ends', seen && Math.max(...off.map(Math.abs)) < 20, `${seen} ${off.map((v) => v.toFixed(0))}`);
  }
  {
    // Turning for longer than the young ring lasts: airliners in a hold, a fighter, the player at 1.5 and at 3 g. Degrees a second, m/s.
    const found = {}; let worst = 0;
    for (const [who, rate, v] of [['airliner', 1.4, 190], ['fighter', 4, 230], ['own', 2.3, 270], ['own', 5.9, 270]]) {
      const { ropes, tr } = sky(), jet = plane({ distM: 5000 }); let x = 0, z = 0; tr.lasts = 900; own.life = 900;
      for (let i = 0; i < 390 * 20; i++) { const t = i / 20, h = Math.max(0, t - 200) * rate / 57.3; x += Math.sin(h) * v / 20; z -= Math.cos(h) * v / 20; ropes.begin(t, t);
        if (who === 'own') fly(ropes, x, z, h, v); else { Object.assign(jet, { rx: x, rz: z, yaw: h }); Object.assign(jet.fix1, { vE: Math.sin(h) * v, vN: Math.cos(h) * v }); tr.update({ traffic: { items: [jet] } }, 1); }
        if (t > 230 && i % 600 === 0) for (const hole of holes(ropes, who === 'own' ? ICE : AT, t)) found[`${who} ${rate}`] = hole; }
      // Between two points lies a curve: how far its middle is from the circle the aircraft flew, as a share of the way.
      const q = ropes.slots[who === 'own' ? ICE + 1 : AT + 1], d = ropes.data, R = v / rate * 57.3, a = (q.at + (q.head + q.size - 3) % q.size) * LANES, b = (q.at + (q.head + q.size - 2) % q.size) * LANES, seg = Math.hypot(d[b] - d[a], d[b + 2] - d[a + 2]);
      const mid = [0, 2].map((n) => (d[a + n] + d[b + n]) / 2 + (d[a + 4 + n] - d[b + 4 + n]) * seg / 8 + ropes.origin[n ? 'z' : 'x']); worst = Math.max(worst, Math.abs(Math.hypot(mid[0] - R, mid[1] + 200 * v) - R) / seg);
    }
    check('whoever turns for minutes has a trail without a hole, and it stays round', !Object.keys(found).length && worst < 0.02, `${JSON.stringify(found)} ${worst.toFixed(3)}`);
  }
  {
    // The wind that is reported turns round while a jet flies dead straight: so does no trail that lies, nor the bands of all of them at once.
    const { ropes, tr } = sky(), jet = plane(), wx = { windX: 5, windZ: 0, tempC: 15 }, to = { windX: -5, windZ: 4 }, u = ropes.u.uShear.value; tr.lasts = 900; let was;
    for (let i = 0; i < 480 * 20; i++) { const t = i / 20; jet.rz = -240 * t; if (t > 60) for (const k in to) wx[k] += (to[k] - wx[k]) / 20 / 12; if (i === 1200) was = u.clone(); ropes.begin(t, t); tr.update({ traffic: { items: [jet] }, weather: { wx } }, 1); ropes.end(1000); if (i === 1800) was.sub(u); }
    const d = ropes.data, q = ropes.slots[AT + 1], p = Array.from({ length: q.size }, (_, i) => (q.at + i) * LANES).filter((a) => d[a + 10] > 0).sort((a, b) => d[b + 3] - d[a + 3]).map((a) => { const age = 480 - d[a + 3]; return [d[a] + d[a + 12] * age, d[a + 2] + d[a + 13] * age]; });
    const course = p.slice(1).map((v, i) => Math.atan2(v[0] - p[i][0], v[1] - p[i][1]) * 57.3), bent = Math.max(...course) - Math.min(...course);
    check('a straight trail stays straight when the reported wind changes', bent < 0.5, `${bent.toFixed(1)} degrees`);
    const turned = u.x; tr.clear(); ropes.clear(); ropes.begin(0, 0); tr.update({ traffic: { items: [] }, weather: { wx } }, 1);
    check('the bands lean over in minutes, not within half a minute, and at once where no trail lies', was.length() < 0.0015 && Math.abs(u.x - turned) > 1e-5 && Math.abs(u.length() - 0.0055) < 1e-4, `${was.length()} ${turned} ${u.x}`);
  }
  {
    // Our own, through gusts and somebody's wake: every point of it drifts with the same slow wind.
    const s = createFlightState(), runtime = { finishFlight: {}, weather: { wx: { found: true } }, geo: { x: 0, y: 40 }, traffic: { items: [] }, sky: { air: { inCloud: 0, humid: 0.75, tempC: -40, sunEye: 1 }, light: { sunDir: [0, 1, 0], sun: [5, 5, 5], moonDir: [0, 1, 0], moon: [0, 0, 0], sky: [1, 1, 1], ground: [0, 0, 0], zenith: [0.1, 0.2, 0.4], horizon: [0, 0, 0] } } };
    const fx = new SceneFx(), one = new Vector3(1, 1, 1); fx.board('fighter', [[-1, 0, 9], [1, 0, 9]]); s.spool = 1; s.tas = 250; s.n = 1; s.agl = 10000; s.k = 1; s.rho = 0.41; s.mach = 0.83; s.qbar = 0.5 * 0.41 * 250 ** 2;
    for (let i = 0; i < 1800; i++) { s.t += 1 / 30; s.dt = 1 / 30; s.pos.set(0, 10000, -250 * s.t); s.vel.set(0, 0, -250); s.wind.set(8 + 3 * Math.sin(i / 9), 0, i % 300 > 250 ? 25 : 2); s.airVel.subVectors(s.vel, s.wind); fx.update({ s, runtime, matrix: new Matrix4().compose(s.pos, s.q, one), eye: s.pos, wall: 0, gain: 1, px: 700 }); }
    const { ropes } = fx, q = ropes.slots[ICE], w = Array.from({ length: q.size }, (_, i) => (q.at + i) * LANES).filter((a) => ropes.data[a + 10] > 0).map((a) => [ropes.data[a + 12], ropes.data[a + 13]]), spread_ = [0, 1].map((n) => Math.max(...w.map((v) => v[n])) - Math.min(...w.map((v) => v[n])));
    check('a gust or a wake we fly through bends nothing in our own trail', w.length > 30 && Math.max(...spread_) < 0.01 && Math.abs(w[0][0] - 8) < 4, `${w.length} ${spread_} ${w[0]}`);
    fx.dispose();
  }
  {
    // Nobody looked for a while (a film, another tab), and the jets flew on. One that is somewhere else than its speed says begins anew.
    const away = (sec, aside) => { const { ropes, tr } = sky(), jet = plane(); let t = 0; tr.lasts = 900; for (let i = 0; i < 800; i++) { t = i / 20 + (i > 400 ? sec : 0); jet.rz = -240 * t; jet.rx = i > 400 ? aside : 0; ropes.begin(t, t); tr.update({ traffic: { items: [jet] } }, 1); } return holes(ropes, AT, t); };
    const left = [10, 30, 60, 100].map((sec) => away(sec, 0)).flat();
    check('no hole in a trail after a film or another tab', !left.length && away(60, 30000).length === 1, JSON.stringify([left, away(60, 30000)]));
    // The feed loses one aircraft and finds it again: its trail goes on, it does not get a second one.
    const { ropes, tr } = sky(), jet = plane(); let t = 0; tr.lasts = 900;
    for (let i = 0; i < 130 * 20; i++) { t = i / 20; jet.rz = -240 * t; jet.stale = t > 60 && t < 100 ? 2 : 0; ropes.begin(t, t); tr.update({ traffic: { items: [jet] } }, 1); }
    const rows = tr.rows.filter((r) => tr.until(r) > t && r.hex === jet.hex);
    check('an aircraft that was not heard of for a while has one trail and not two', rows.length === 1 && rows[0].t === jet && !holes(ropes, rows[0].at, t).length, `${rows.length} ${holes(ropes, rows[0].at, t)}`);
  }
  {
    // Far off a trail is looked after four times a second and its end flies on by itself in between, through every new point too.
    const { ropes, tr } = sky(), jet = plane({ distM: 20000 }), e = ropes.ends, k = 2 * AT * LANES; let most = 0;
    for (let i = 0; i < 1200; i++) { const t = i / 60; jet.rz = -240 * t; jet.ryd = 10700 + 5 * t; jet.fix1.vUp = 5; ropes.begin(t, t); tr.update({ traffic: { items: [jet] } }, 1); if (i > 60) most = Math.max(most, Math.abs(e[k + 2] + ropes.origin.z + e[k + LANES + 2] * (t - e[k + 3]) - jet.rz), Math.abs(e[k + 1] + e[k + LANES + 1] * (t - e[k + 3]) - jet.ryd)); }
    check('the end of a far trail does not wait and jump after its jet', most < 2, `${most.toFixed(1)} m behind`);
  }
  {
    // Fed sixty times a second for sixty aircraft: nothing is left for the collector to clear away.
    const { lies } = await import('../../lib/fly/finish/effects/trails.js'), { ropes } = sky(), q = ropes.slots[ICE]; let least = Infinity;
    for (let i = 0; i < 30; i++) { ropes.begin(i, i); fly(ropes, 0, -300 * i, 0, 240); }
    for (let run = 0; run < 40; run++) { const was = process.memoryUsage().heapUsed; for (let i = 0; i < 2000; i++) { lies(i * 900, 10000, run * 5000); ropes.ease(q, 3 + i % 20); } const took = process.memoryUsage().heapUsed - was; if (took >= 0) least = Math.min(least, took); }
    ropes.buffer.clearUpdateRanges(); check('the bookkeeping of the trails makes next to no garbage', least / 2000 < 400, `${(least / 2000).toFixed(0)} bytes a point`);
  }
  // (end of the rings)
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
// Saint Elmo's fire: with a storm reported far off, the other cells stand about ungrown, and nobody sees them. A fair-weather cloud there is no thundercloud.
{
  const { Matrix4 } = await import('three'), { Static } = await import('../../lib/fly/finish/effects/static.js'), { Storms } = await import('../../lib/fly/finish/sky/storm.js'), storms = new Storms(), real = [{ x: 0, z: -80000, force: 1 }];
  for (let t = 0; t < 600; t++) storms.update({ eye: [0, 0], heading: 0, amount: 0, jump: false, dt: 1, real, covered: t < 3 }, () => {});
  const charge = (c) => { const fire = new Static({ tip: [8, 1, 0], body: [3, 3, 12] }, { add() {} }); for (let i = 0; i < 600; i++) fire.step({ pos: { x: c.x, z: c.z }, vel: { x: 0, y: 0, z: 0 } }, { field: { airOf: (x, z) => [x, z], layer: { storms: storms.cells } }, air: { inCloud: 1 } }, new Matrix4(), i / 60, 1 / 60); return fire.charge; };
  const [ungrown, tower] = [storms.cells.find((c) => c.grown === 0), storms.cells.find((c) => c.grown === 1)].map(charge);
  check('violet brushes stand in a thundercloud, not in a fair cloud where a storm might have grown', tower > 0.8 && ungrown === 0, `${tower} ${ungrown}`);
}
// A fast roll in the desert (27 December): the air under the wings tore sand off the runway, its shoulder and its mown strip.
{
  const { GROUND, Spray } = await import('../../lib/fly/finish/effects/spray.js');
  const torn = (bare, kind = GROUND.sand) => {
    const spray = new Spray(), puffs = [], s = { pos: { x: 0, y: 4, z: 0 }, k: 1.2, agl: 4, tas: 70, reheat: 0, ground: 0 };
    spray.puff = (x, y, z) => { puffs.push([x, z]); spray.count++; };
    for (let i = 0; i < 180; i++) { s.pos.x += (70 / 60) * s.k; spray.tear(s, aeroOf('a320'), i / 60, kind, bare); }
    return puffs;
  };
  const everywhere = torn(null), paved = torn(() => false), oneSide = torn((x, z) => z > 0);
  check('sand flies where sand lies: none off a runway', everywhere.length > 100 && paved.length === 0, `${everywhere.length} ${paved.length}`);
  check('beside a runway only the side that is bare smokes, as thick as ever', oneSide.length > 0.4 * everywhere.length && oneSide.every(([, z]) => z > 0), `${oneSide.length} of ${everywhere.length}`);
  check('powder snow and spray do not ask', torn(() => false, GROUND.snow).length > 100 && torn(() => false, GROUND.water).length > 100);
}
console.log(`${n} checks`);
