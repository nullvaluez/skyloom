/**
 * The flight round a house and the picture of it, for every aircraft (lib/fly/finish/address/orbit.js, eye.js), flown by the real flight model 60 times a second as
 * service.js flies it: no stall, far enough from the house, soon on its circle and then on it; and an eye that does not jump and keeps house and aircraft in view.
 *   node verify-address-orbit.mjs [--tell] [--one=a320]
 */
import { TYPES, check, imp } from './_physics-world.mjs';

const { FlightModel } = await imp('flight-model.js'), { resolveAircraft } = await imp('player-aircraft.js'), { mercatorScale } = await imp('coords.js'), { renderView } = await imp('render-view.js');
const { AIRFRAMES } = await imp('finish/flight/airframes.js'), { stallSpeed } = await imp('finish/physics/gear.js'), { aircraftFacts } = await imp('finish/aircraft/manifest.js'), { atmosphere } = await imp('finish/flight/core.js');
const { DEG, wrap } = await imp('finish/foot/calc.js');
const { ORBIT, comeOut, createOrbit, flapOf, inThinAir, offCircle, orbitOf, orbitWay, paceOf, wantsIt } = await imp('finish/address/orbit.js');
const { EYES, arrivalEye, between, passCourse, roars } = await imp('finish/address/eye.js');

const args = Object.fromEntries(process.argv.slice(2).map((x) => { const [k, v] = x.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const LAT = 40, K = mercatorScale(LAT), X = 8e6, Z = -5e6, HZ = 60, HOUSE = { top: 7.5, half: 8 }, ASPECTS = { wide: 16 / 9, ultra: 32 / 9 };
const TOOK = EYES.leaves + EYES.joins; // s after which one is beside the aircraft

// ---- the picture ----
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const axes = (e) => { const s = Math.sin(e.yaw), c = Math.cos(e.yaw), sp = Math.sin(e.pitch), cp = Math.cos(e.pitch); return { f: [s * cp, sp, -c * cp], r: [c, 0, s], u: [-s * sp, cp, c * sp] }; };
/** How far from the middle a point stands, 1 at the edge of the frame; 9 behind the eye. */
function out(e, aspect, [x, y, z]) {
  const { f, r, u } = axes(e), d = [x - e.x, y - e.y, z - e.z], deep = dot(d, f), tan = Math.tan((e.fov / 2) * DEG);
  return deep < 0.5 ? 9 : Math.min(9, Math.max(Math.abs(dot(d, r)) / (deep * tan * aspect), Math.abs(dot(d, u)) / (deep * tan)));
}
/** Wing tips, nose and tail. bank: right wing down is plus. */
function ends(c, span, length) {
  const s = Math.sin(c.heading), k = Math.cos(c.heading), sp = Math.sin(c.pitch), cp = Math.cos(c.pitch), f = [s * cp, sp, -k * cp], r0 = [k, 0, s], u0 = [-s * sp, cp, k * sp];
  const r = r0.map((v, i) => v * Math.cos(c.bank) - u0[i] * Math.sin(c.bank)), at = (a, b) => [c.x + r[0] * a + f[0] * b, c.y + r[1] * a + f[1] * b, c.z + r[2] * a + f[2] * b];
  return [at(span / 2, 0), at(-span / 2, 0), at(0, length / 2), at(0, -length / 2)];
}

/** One eye and what is asked of it, picture by picture. round: s of one whole circle. */
function watcher(aspect, ground, round, size, facts) {
  const e = {}, own = {}, m = { under: Infinity, house: Infinity, jump: 0, corner: 0, turns: 0, lens: 0, early: 0, ten: 9, pictures: 0, both: 0, span: 0, whole: 0, cut: 0, broken: 0 };
  let was = null;
  const steps = []; // its last four: a jump is one step unlike both its neighbours, a corner a speed that changes at once
  return {
    m,
    see(i, c) {
      const t = i / HZ, house = this.house;
      arrivalEye(t, i ? 1 / HZ : 0, house, { x: c.x, y: c.y, z: c.z, course: c.course, bank: c.bank, size }, aspect, e, own);
      if (![e.x, e.y, e.z, e.yaw, e.pitch, e.fov].every(Number.isFinite)) m.broken++;
      const now = { x: e.x, y: e.y, z: e.z, f: axes(e).f, fov: e.fov };
      if (was) {
        steps.push([now.x - was.x, now.y - was.y, now.z - was.z]); if (steps.length > 4) steps.shift();
        const [o, p, q, r] = steps, off = Math.max(20, Math.hypot(c.x - e.x, c.y - e.y, c.z - e.z));
        if (r) {
          m.jump = Math.max(m.jump, Math.hypot(...q.map((v, j) => v - (p[j] + r[j]) / 2)));
          m.corner = Math.max(m.corner, (Math.hypot(...q.map((v, j) => v - 2 * p[j] + o[j])) * HZ) / off / DEG); // degrees a second, seen from the aircraft
        }
        m.turns = Math.max(m.turns, (Math.acos(Math.min(1, dot(now.f, was.f))) / DEG) * HZ); m.lens = Math.max(m.lens, Math.abs(now.fov - was.fov) * HZ);
      }
      was = now;
      m.under = Math.min(m.under, e.y - ground);
      m.house = Math.min(m.house, Math.hypot(Math.max(0, Math.hypot(e.x, e.z) - house.half), Math.max(0, e.y - ground - house.top, ground - e.y)));
      if (i % (HZ / 10)) return;
      const home = out(e, aspect, [0, ground + 0.5 * house.top, 0]), jet = out(e, aspect, [c.x, c.y, c.z]);
      if (t >= 1 && t <= EYES.tilts[1]) m.early = Math.max(m.early, home);
      if (i === 10 * HZ) m.ten = home;
      if (t >= TOOK && t <= TOOK + round) { m.pictures++; if (home <= 1 && jet <= 1) m.both++; }
      if (t < TOOK) return;
      const [left, right, ...long] = ends(c, facts.spanM, facts.lengthM).map((p) => out(e, aspect, p)), all = Math.max(left, right, ...long);
      m.span = Math.max(m.span, left, right); m.whole = Math.max(m.whole, all); if (all > 1) m.cut += 0.1;
    },
  };
}

// ---- the flight ----
/**
 * One outing: from comeOut() on, or from 2 km off with no pass, its heading so much off "straight away". by: s in which it has to be on its circle; it is flown 65 s more.
 */
function fly(id, { ground, front = 0.4, far = null, watch = false, by = 60 }) {
  const f = new FlightModel(resolveAircraft(id).cfg), F = AIRFRAMES[f.cfg.aircraftId] ?? AIRFRAMES.fighter, facts = aircraftFacts(id), size = Math.max(facts.spanM, 0.8 * facts.lengthM);
  const O = inThinAir(orbitOf({ stall: stallSpeed(F, F.flapCl ? ORBIT.flap : 0), spanM: facts.spanM, eng: F.eng, roll: F.roll }), atmosphere(ground + 300, {}).rho / 1.225);
  const top = ground + HOUSE.top, course = passCourse(front, null), p = comeOut(O, { course, ground, top }), away = 2.2;
  const from = far === null ? { ...p, speed: O.v } : { x: 2000 * Math.sin(away), y: ground + 300, z: -2000 * Math.cos(away), heading: away + far, speed: f.cfg.speeds.cruise };
  const way = createOrbit(far === null ? course : null), dir = { right: 0, up: 1 }, round = (2 * Math.PI * O.radius) / O.v;
  f.latDeg = LAT; f.groundElev = ground; f.setKinematic({ pos: f.pos.clone().set(X + from.x * K, from.y, Z + from.z * K), heading: from.heading, pitch: 0, bank: 0, speed: from.speed });
  const eyes = watch ? Object.entries(ASPECTS).map(([name, aspect]) => Object.assign(watcher(aspect, ground, round, size, facts), { name, house: { course, ground, top: HOUSE.top, half: HOUSE.half } })) : [];
  const craft = () => { const view = renderView(f); return { x: (view.pos.x - X) / K, y: view.pos.y, z: (view.pos.z - Z) / K, course: f.track ?? view.heading, heading: view.heading, pitch: view.pitch, bank: view.bank }; };
  const r = { id, v: O.v, R: O.radius, round, low: Infinity, near: Infinity, bank: 0, g: 0, stall: 0, settles: 0, off: 0, broken: 0 };
  for (const e of eyes) e.see(0, craft());
  for (let i = 1; i <= (by + 65) * HZ; i++) {
    const t = i / HZ, x = (f.pos.x - X) / K, z = (f.pos.z - Z) / K;
    const a = { x, y: f.pos.y, z, speed: Math.max(20, f.speed), heading: f.track ?? f.heading, gamma: f.dynamics.core.gamma ?? 0 };
    orbitWay(way, 1 / HZ, O, a, { ground, floor: top }, dir);
    const pace = paceOf(O, Math.hypot(x, z), wrap(Math.atan2(-x, z) - a.heading), f.cfg.speeds.cruise); f.dynamics.core.flapTo = flapOf(O, pace, a.speed);
    f.step(1 / HZ, { turn: 0, pitch: 0, boost: false, fly: dir, speedOverride: pace, speedPreset: 'cruise' }, true);
    const b = { x: (f.pos.x - X) / K, y: f.pos.y, z: (f.pos.z - Z) / K, heading: f.track ?? f.heading }, c = f.dynamics.core, e = offCircle(O, b);
    if (![b.x, b.y, b.z, b.heading, f.bank].every(Number.isFinite)) r.broken++;
    r.low = Math.min(r.low, b.y - ground); r.near = Math.min(r.near, Math.hypot(b.x, b.y - ground - HOUSE.top / 2, b.z));
    r.bank = Math.max(r.bank, Math.abs(f.bank) / DEG); r.g = Math.max(r.g, Math.abs(c.n)); r.stall = Math.max(r.stall, c.stall);
    if (!(Math.abs(e.m) <= 0.07 * O.radius && Math.abs(e.course) <= 8)) r.settles = t;
    if (t > by) r.off = Math.max(r.off, Math.abs(e.m));
    if (eyes.length) { const now = craft(); for (const eye of eyes) eye.see(i, now); }
  }
  for (const { name, m } of eyes) r[name] = m;
  r.never = r.settles > by + 64;
  return r;
}

const types = args.one ? [args.one] : TYPES;
// From 2 km off a sailplane needs 70 s for the way alone, and at cruise speed a jet that heads away runs far out before it is round: 100 s there.
const RUNS = [['from the cloud, land 230 m up', { ground: 230, watch: true }], ['from the cloud, land 1600 m up', { ground: 1600, front: -0.02, by: 66 }], // thin air: a Concorde circles 1,100 m wide there and needs 62 s
  ['from 2 km off, no pass, heading away', { ground: 230, far: 0, by: 100 }], ['from 2 km off, no pass, the house abeam', { ground: 230, far: Math.PI / 2, by: 100 }]];
const flown = RUNS.map(([name, how]) => ({ name, by: how.by ?? 60, rows: types.map((id) => fly(id, how)) }));

// ---- what is asked ----
const n = (v, d = 0) => (Number.isFinite(v) ? v.toFixed(d) : v === Infinity ? 'never' : String(v));
/** Passes when no type misses; names the worst, and all that miss with by how much. */
function every(name, rows, of, ok, d = 0, high = true) {
  const worst = rows.reduce((a, b) => ((high ? of(b) > of(a) : of(b) < of(a)) ? b : a)), miss = rows.filter((r) => !ok(of(r)));
  check(name, !miss.length, miss.length ? `${miss.length} miss: ${miss.map((r) => `${r.id} ${n(of(r), d)}`).join(', ')}` : `worst ${n(of(worst), d)}, ${worst.id}`);
}
if (args.tell) for (const { name, rows } of flown) {
  console.log(`\n${name}`);
  console.table(Object.fromEntries(rows.map((r) => [r.id, { v: +n(r.v), R: +n(r.R), round: +n(r.round), low: +n(r.low), near: +n(r.near), bank: +n(r.bank, 1), g: +n(r.g, 2), stall: +n(r.stall, 3), 'on circle s': r.never ? 'never' : +n(r.settles, 1), 'off m': +n(r.off, 1) }])));
}
if (args.tell) for (const aspect of Object.keys(ASPECTS)) {
  console.log(`\nthe eye, ${aspect}: under/house/jump m, corner, turns and lens deg/s, how far from the middle (1 is the edge), both in the picture %, s cut`);
  console.table(Object.fromEntries(flown[0].rows.map((r) => { const m = r[aspect]; return [r.id, { under: +n(m.under, 1), house: +n(m.house, 1), jump: +n(m.jump, 2), corner: +n(m.corner, 1), turns: +n(m.turns, 1), lens: +n(m.lens, 1), 'house 1..tilt': +n(m.early, 2), 'house 10 s': +n(m.ten, 2), both: +n((100 * m.both) / m.pictures), span: +n(m.span, 2), whole: +n(m.whole, 2), 'cut s': +n(m.cut, 1) }]; })));
}

check('every aircraft of the game is flown', types.length === (args.one ? 1 : TYPES.length) && TYPES.length >= 27, `${types.length}`);
for (const { name, by, rows } of flown) {
  console.log(`-- ${name}`);
  every('every number is a number', rows, (r) => r.broken, (v) => v === 0);
  every('no stall', rows, (r) => r.stall, (v) => v === 0, 3);
  every('never lower than 40 m over the land of the house', rows, (r) => r.low, (v) => v >= 40, 0, false);
  every('never nearer than 60 m to the house', rows, (r) => r.near, (v) => v >= 60, 0, false);
  every('bank never over 65 degrees', rows, (r) => r.bank, (v) => v <= 65, 1);
  every('load never over 4 g', rows, (r) => r.g, (v) => v <= 4, 2);
  every(`on its circle (7 % of the radius, 8 degrees) after at most ${by} s, for good (s)`, rows, (r) => (r.never ? Infinity : r.settles), (v) => v <= by, 1);
  every(`then never more than 25 m off, to ${by + 65} s`, rows, (r) => r.off, (v) => v <= 25, 1);
}
for (const aspect of Object.keys(ASPECTS)) {
  const rows = flown[0].rows.map((r) => ({ id: r.id, ...r[aspect] }));
  console.log(`-- the eye, ${aspect}, the first 125 s`);
  every('every number of the eye is a number', rows, (r) => r.broken, (v) => v === 0);
  every('the eye is never under the ground (m over it)', rows, (r) => r.under, (v) => v >= 2, 1, false);
  every('nor nearer than 6 m to the house', rows, (r) => r.house, (v) => v >= 6, 1, false);
  every('its place never jumps (m of one step beyond the steps before and after)', rows, (r) => r.jump, (v) => v <= 0.5, 2);
  every('its way has no sharp corner (deg/s at once, seen from the aircraft)', rows, (r) => r.corner, (v) => v <= 10, 1);
  every('its view turns no faster than 95 degrees a second', rows, (r) => r.turns, (v) => v <= 95, 1);
  every('its lens changes no faster than 40 degrees a second', rows, (r) => r.lens, (v) => v <= 40, 1);
  every(`the house is in the picture from 1 s to ${EYES.tilts[1]} s (1 is the edge)`, rows, (r) => r.early, (v) => v <= 1, 2);
  every('and again at 10 s', rows, (r) => r.ten, (v) => v <= 1, 2);
  every('house and aircraft are both in the picture 70 % of one whole circle', rows, (r) => (100 * r.both) / r.pictures, (v) => v >= 70, 0, false);
  every('after the take both wing tips are in the picture (1 is the edge)', rows, (r) => r.span, (v) => v <= 1, 2);
  every('and its nose and tail', rows, (r) => r.whole, (v) => v <= 1, 2);
}

// ---- whose stick it is ----
{ // hand(t): [x, y, takes hold], as flight/stick.js gives it: a cursor far out comes from the middle to where it lies in 1.5 s
  const s = (hand, sec = 6) => { const h = { at: null, pulls: 0 }; for (let t = 0; t < sec; t += 1 / 60) if (wantsIt(h, 1 / 60, ...hand(t))) return t; return null; }, eases = (x, y) => (t) => { const g = Math.min(1, t / 1.5), k = g * g * (3 - 2 * g); return [x * k, y * k, g < 1]; };
  const lies = [[-0.9, 0.2], [1, 0], [0.6, -0.8], [0.1, 0]].map(([x, y]) => s(eases(x, y))); check('a cursor that only lies somewhere, as after coming back from the ground, leaves the aircraft on its circle', lies.every((t) => t === null), lies.map((t) => (t === null ? 'stays' : `taken after ${n(t)} s`)).join(', '));
  const moved = s((t) => (t < 3 ? eases(-0.9, 0)(t) : [0.8, 0, false])), key = s((t) => [t > 1 ? 1 : 0, 0, false]), tap = s((t) => [t > 1 && t < 1.2 ? 1 : 0, 0, false]), little = s((t) => [0.25 * Math.sin(4 * t), 0.2, false]);
  check('a cursor that moves across, or a key held, takes it within half a second; a tap and a little unrest do not', moved > 3 && moved < 3.5 && key > 1 && key < 1.5 && tap === null && little === null, `${n(moved ?? NaN)}, ${n(key ?? NaN)} s`);
}

// ---- the small ones, at their edges ----
const near = (a, b) => Math.abs(wrap(a - b)) < 1e-9, within = (a) => Number.isFinite(a) && Math.abs(a) <= Math.PI + 1e-9;
const fronts = [0, 0.4, Math.PI - 1e-9, -Math.PI, 3 * Math.PI + 0.2, -20], suns = [0, 3, -Math.PI, 9];
check('the pass runs along the look at the front, from over the street', fronts.every((f) => within(passCourse(f, 1)) && near(passCourse(f, 1), f + Math.PI) && near(passCourse(f, null), f + Math.PI)), `${fronts.length} fronts, north and past half a turn`);
check('without a front the sun stands behind whoever looks, and by night north', suns.every((s) => within(passCourse(null, s)) && near(passCourse(null, s), s + Math.PI + 0.5) && near(passCourse(undefined, s), s + Math.PI + 0.5)) && passCourse(null, null) === 0);
const fars = [-5, 0, 1e-9, 20, 60, 500, 1e9, Infinity], sizes = [0, 8, 15, 80];
check('the roar is a number from 0 to 1.4 and never grows with the way', sizes.every((s) => fars.every((d, i) => { const v = roars(d, s); return v >= 0 && v <= 1.4 && (!i || v <= roars(fars[i - 1], s)); })) && roars(20, 80) === 1.4 && roars(1e9, 80) === 0);
const unit = (v) => v.length === 3 && v.every(Number.isFinite) && Math.abs(Math.hypot(...v) - 1) < 1e-6;
const dirs = [[1, 0, 0], [0, 1, 0], [0, 0, -1], [0.6, 0, -0.8], [-0.6, 0, 0.8], [Math.sin(3.141), 0, -Math.cos(3.141)], [Math.sin(-3.141), 0, -Math.cos(-3.141)], [1, 1e-9, 0]];
let bent = [], ended = [];
for (const a of dirs) for (const b of dirs) for (const s of [0, 0.25, 0.5, 1]) {
  const v = between(a, b, s), want = s === 0 ? a : s === 1 ? b : null, opposite = dot(a, b) < -0.999999;
  if (opposite ? !v.every(Number.isFinite) : !unit(v)) bent.push(`${a}>${b}@${s}`);
  if (want && !opposite && Math.hypot(...v.map((x, i) => x - want[i])) > 1e-4) ended.push(`${a}>${b}@${s}`);
}
check('between two directions lies a direction, the same ones and near north and south too', !bent.length, bent.slice(0, 3).join(' ') || `${dirs.length * dirs.length * 4} cases`);
check('it begins at the first and ends at the second', !ended.length, ended.slice(0, 3).join(' '));
const half = between([Math.sin(3.1), 0, -Math.cos(3.1)], [Math.sin(-3.1), 0, -Math.cos(-3.1)], 0.5);
check('across south it takes the short way', half[2] > 0.999, `z ${n(half[2], 3)}`);
