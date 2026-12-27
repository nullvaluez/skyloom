/**
 * The fleet table: every type flown here, next to what is published of its counterpart (fixtures/published.mjs), and what makes each
 * of them itself. Prints the table with --table. A published speed is moved to our weight and wing by the root of the wing loadings, a
 * take-off run by weight, wing, lift and thrust; nothing else is touched.
 */
import { PUBLISHED } from './fixtures/published.mjs';
import { D, RUNWAY, TYPES, check, imp, world } from './_physics-world.mjs';

const { AIRFRAMES } = await imp('finish/flight/airframes.js');
const { AIRLINERS } = await imp('finish/aircraft/airliners.js');
const { FlightCore, G, atmosphere } = await imp('finish/flight/core.js');
const { gearOf, stallSpeed } = await imp('finish/physics/gear.js');
const { mercatorScale } = await imp('coords.js');
const KT = 1.943844;
const DT = 1 / 120;
const level = (c) => ({ right: 0, up: 1 - 0.25 * c.vel.y });
const POWERED = TYPES.filter((id) => AIRFRAMES[id].eng !== 'none');

// ---- flown -------------------------------------------------------------------------------
/** Level on full power until it gets no faster. */
function fastest(id, y) {
  const F = AIRFRAMES[id];
  const c = new FlightCore(F).set(F.ias.cruise / Math.sqrt(atmosphere(y).rho / 1.225), 0, 0, y);
  let was = 0;
  for (let i = 1; i < 120 * 700; i++) {
    c.step(DT, { preset: 'boost', fly: level(c) });
    c.pos.y = y;
    if (i % 1200 === 0) { if (Math.abs(c.speed - was) < 0.05) break; was = c.speed; }
  }
  return c;
}
/** Best climb at sea level the way a test pilot finds it: from the acceleration in level flight. */
function climb(id) {
  const c = new FlightCore(AIRFRAMES[id]).set(AIRFRAMES[id].ias.slow * 0.9, 0, 0, 0);
  let best = 0;
  for (let i = 0; i < 120 * 240; i++) {
    const v = c.speed;
    c.step(DT, { preset: 'boost', fly: level(c) });
    c.pos.y = 0;
    const p = (c.speed * (c.speed - v)) / DT / G;
    if (i > 600) best = Math.max(best, p);
    if (i > 2400 && p < 0.3 * best) break;
  }
  return best;
}
function roll(id) {
  const c = new FlightCore(AIRFRAMES[id]).set(AIRFRAMES[id].ias.cruise, 0, 0, 1000);
  let most = 0;
  for (let i = 0; i < 480; i++) { c.step(DT, { preset: 'cruise', roll: 1 }); most = Math.max(most, c.p); }
  return most * D;
}
/** Hold the turn key for six seconds and let go. */
function lean(id) {
  const c = new FlightCore(AIRFRAMES[id]).set(AIRFRAMES[id].ias.cruise, 0, 0, 800);
  const banks = [];
  for (let i = 0; i < 60; i++) c.step(DT, { preset: 'cruise' });
  const v = c.speed;
  for (let i = 0; i < 720; i++) { c.step(DT, { preset: 'cruise', turn: 1 }); banks.push(c.bank); }
  const full = banks.at(-1);
  const o = { bank: full * D, t90: banks.findIndex((b) => b > 0.9 * full) * DT, rate: -c.pathRate.y * D, radius: c.speed / -c.pathRate.y, lost: (v - c.speed) * KT };
  let t = 0;
  while (Math.abs(c.bank) > 5 / D && t < 20) { c.step(DT, { preset: 'cruise' }); t += DT; }
  o.out = t;
  return o;
}
/** Metres along for one down, at the best of a few speeds. */
function glide(id) {
  const F = AIRFRAMES[id];
  let best = 0;
  for (const v of [22, 24, 26, 28, 30, 33]) {
    const c = new FlightCore(F).set(v, 0, -1.2 / D, 1500);
    for (let i = 0; i < 1200; i++) c.step(DT, { fly: { right: 0, up: Math.cos(c.gamma) } });
    best = Math.max(best, (F.m * G * Math.cos(c.gamma)) / c.drag);
  }
  return best;
}
/** Take-off run and speed: brakes off to the last wheel. */
function off(id) {
  const s = world(id);
  s.operations.begin(s.flight, id, RUNWAY.id);
  s.operations.lineUp(s.flight);
  const from = s.flight.pos.clone();
  const k = mercatorScale(40.64);
  let swing = 0;
  let level0 = false;
  for (let i = 0; i < 60 * 90; i++) {
    s.frame({ powerPreset: i === 30 ? 2 : null });
    const { core } = s;
    if (core.wheels.touching && s.flight.speed > 3) swing = Math.max(swing, Math.abs(s.runway?.headingError ?? 0) * D);
    if (core.wheels.touching && core.pitch < 3 / D) level0 = true;
    if (i > 60 && !core.wheels.touching && core.agl > core.wheels.clearance + 0.3) return { m: Math.hypot(s.flight.pos.x - from.x, s.flight.pos.z - from.z) / k, kt: core.eas * KT, swing, level0 };
  }
  return { m: Infinity };
}
/** Landing, hands off: from the first wheel to a stop. */
function land(id) {
  const s = world(id).final(2000);
  const k = mercatorScale(40.64);
  let at = null;
  let nose = 0;
  for (let i = 0; i < 60 * 220; i++) {
    s.frame({ speedPreset: 'slow' });
    if (!at && s.core.wheels.touching) at = s.flight.pos.clone();
    if (!at && s.world.referee.site.height > 40) nose = s.core.pitch * D;
    if (at && s.flight.speed < 0.3) return { m: Math.hypot(s.flight.pos.x - at.x, s.flight.pos.z - at.z) / k, nose };
  }
  return { m: Infinity, nose };
}

const rows = {};
for (const id of TYPES) {
  const F = AIRFRAMES[id];
  const r = (rows[id] = { vs: stallSpeed(F, 0) * KT, vs1: stallSpeed(F, 1) * KT, ref: gearOf(id).approach * KT, roll: roll(id), lean: lean(id), land: land(id) });
  if (F.eng === 'none') { r.glide = glide(id); continue; }
  r.low = fastest(id, 0).speed * KT;
  const top = (F.eng === 'prop' ? [2500, 7600] : F.eng === 'fan' ? [8500, 11000] : [11000, 15500]).map((y) => fastest(id, y)).sort((a, b) => b.mach - a.mach)[0];
  r.mach = top.mach;
  r.high = top.speed * KT;
  r.climb = climb(id);
  r.off = off(id);
}

// ---- moved to our weight ---------------------------------------------------------------------
const loaded = (id, p, m = p.m) => Math.sqrt((AIRFRAMES[id].m / AIRFRAMES[id].S) / (m / p.S));
/** Ground run grows with wing loading and shrinks with lift and thrust (Raymer 5.3): the published one for our aircraft. */
function runFor(id, p) {
  const F = AIRFRAMES[id];
  const m = p.offM ?? p.m;
  const push = (F.wet ?? F.dry) / F.m;
  const theirs = (p.T ?? F.dry) / m;
  return p.off * ((F.m / F.S) / (m / p.S)) * (theirs / push);
}
const near = (a, b, share) => Math.abs(a / b - 1) <= share;
const list = (bad) => bad.join('; ');
const of = (key, test, say) => Object.entries(PUBLISHED).filter(([id, p]) => p[key] != null && !test(id, p)).map(([id, p]) => `${id} ${say(id, p)}`);

// ---- 1. speeds one lands at -------------------------------------------------------------------
{
  // The four jets lift more than theirs on the owner's wish (AGILITY): they may be slower, never faster.
  const jets = new Set(['fighter', 'military', 'warbird-jet', 'f35']);
  const want = (id, p) => p.ref * (jets.has(id) ? 1 : loaded(id, p, p.refM ?? p.m));
  const bad = of('ref', (id, p) => near(rows[id].ref, want(id, p), 0.07), (id, p) => `${rows[id].ref.toFixed(0)} kt, published ${want(id, p).toFixed(0)}`);
  check('approach speeds within 7 % of the published ones at our weight', !bad.length, list(bad));
  const slow = of('vs1', (id, p) => jets.has(id) || near(rows[id].vs1, p.vs1 * loaded(id, p, p.stallM ?? p.m), 0.08), (id, p) => `${rows[id].vs1.toFixed(0)} kt, published ${(p.vs1 * loaded(id, p, p.stallM ?? p.m)).toFixed(0)}`);
  check('and the stall ready to land within 8 %', !slow.length, list(slow));
}
// ---- 2. how fast --------------------------------------------------------------------------------
{
  const low = of('low', (id, p) => near(rows[id].low, p.low, 0.04), (id, p) => `${rows[id].low.toFixed(0)} kt, published ${p.low}`);
  check('top speed near the ground within 4 %', !low.length, list(low));
  const mach = of('mach', (id, p) => near(rows[id].mach, p.mach, 0.08), (id, p) => `Mach ${rows[id].mach.toFixed(2)}, published ${p.mach}`);
  const high = of('high', (id, p) => near(rows[id].high, p.high, 0.04), (id, p) => `${rows[id].high.toFixed(0)} kt, published ${p.high}`);
  check('and up high within 8 % of its Mach number, the Mustang within 4 % of its knots', !mach.length && !high.length, list([...mach, ...high]));
}
// ---- 3. power --------------------------------------------------------------------------------------
{
  // Thrust is about a quarter over the book, so that a chase never feels slow: climb gains the most from it.
  const bad = of('climb', (id, p) => rows[id].climb >= 0.95 * p.climb && rows[id].climb <= 1.9 * p.climb, (id, p) => `${rows[id].climb.toFixed(1)} m/s, published ${p.climb}`);
  check('nobody climbs worse than the book, nobody twice as well', !bad.length, list(bad));
  const run = of('off', (id, p) => near(rows[id].off.m, runFor(id, p), 0.45) || near(rows[id].off.m, p.off, 0.1), (id, p) => `${rows[id].off.m.toFixed(0)} m, for our weight and thrust ${runFor(id, p).toFixed(0)}`);
  check('take-off runs are those of the book at our weight and thrust, within 45 %', !run.length, list(run));
  const stop = of('stop', (id, p) => rows[id].land.m > 0.8 * p.stop && rows[id].land.m < 1.6 * p.stop, (id, p) => `${rows[id].land.m.toFixed(0)} m, published ${p.stop}`);
  check('landing runs, without parachutes: .8 to 1.6 times the published', !stop.length, list(stop));
}
// ---- 4. thirteen, not one thirteen times -----------------------------------------------------------
{
  const t = (id) => rows[id].lean;
  const least = (f) => TYPES.reduce((a, b) => (f(b) < f(a) ? b : a));
  const most = (f, of13 = TYPES) => of13.reduce((a, b) => (f(b) > f(a) ? b : a));
  const own = TYPES.filter((id) => !AIRLINERS[id]); // the airliners of live traffic came later: a 777 and an A350 are slower still than the Leviathan, and rightly so
  const says = [
    ['fighter', 'is where you point it: a quarter turn in under 4 s, wings level half a second after the key', t('fighter').rate > 22.5 && t('fighter').out < 0.55 && most((id) => t(id).rate) === 'fighter'],
    ['military', 'the same claws on a heavier beast: later than the Vector into every turn, and 125 kt over the fence', t('military').t90 > t('fighter').t90 && t('military').radius > t('fighter').radius && rows.military.ref < 130],
    ['warbird-jet', 'a needle: rolls before anybody else and lands hot', least((id) => t(id).t90) === 'warbird-jet' && rows['warbird-jet'].ref > rows.fighter.ref],
    ['f35', 'a fist: pays more for a turn than the Vector and meets a wall at Mach 1.6', t('f35').lost > t('fighter').lost && rows.f35.mach < 1.7],
    ['warbird-prop', 'lifts its tail, swings on its wheels, and is off in 350 m', rows['warbird-prop'].off.level0 && rows['warbird-prop'].off.swing > 1 && rows['warbird-prop'].off.swing < 4 && rows['warbird-prop'].off.m < 400],
    ['prop', 'turns in a farmer\'s field and lands at a walk of the others', t('prop').radius < 160 && rows.prop.ref < 65],
    ['glider', 'lives on height: 45 metres along for one down', rows.glider.glide > 44 && rows.glider.glide < 52],
    ['bizjet', 'on rails: quicker into a turn than anything that carries people', t('bizjet').t90 < Math.min(t('airliner').t90, t('concorde').t90, t('c17').t90)],
    ['airliner', 'takes two seconds and a half to lean, and as long to come back', t('airliner').t90 > 2 && t('airliner').out > 2],
    ['cargo', 'leans in like a ship: the last of all, five kilometres round', most((id) => t(id).t90, own) === 'cargo' && most((id) => t(id).radius, own) === 'cargo'],
    ['flying-wing', 'does not want to slow down: no aircraft with an engine glides further', most((id) => 1 / (2 * Math.sqrt(AIRFRAMES[id].cd0 * AIRFRAMES[id].k)), POWERED) === 'flying-wing'],
    ['c17', 'stops shorter than half its weight does', rows.c17.land.m < rows.airliner.land.m && rows.c17.land.m < rows['flying-wing'].land.m && rows.c17.land.m < 800],
    ['concorde', 'comes in with its nose in the air, eleven degrees of it', rows.concorde.land.nose > 9 && most((id) => rows[id].land.nose) === 'concorde'],
  ];
  const bad = says.filter(([, , ok]) => !ok).map(([id, line]) => `${id} ${line}`);
  check('each of the thirteen is itself', !bad.length, list(bad));
}

if (process.argv.includes('--table')) {
  const f = (v, n = 0) => (v == null || !Number.isFinite(v) ? '-' : v.toFixed(n));
  console.log('\n| Type | Counterpart | Approach kt | Stall landing | Top low kt | Top high | Climb m/s | Off m | Stop m | Roll deg/s | Bank, 90 % in | Round m |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const id of TYPES) {
    const r = rows[id];
    const p = PUBLISHED[id] ?? { like: 'Skyloom original' };
    const b = (v) => (v == null ? '' : ` (${v})`);
    console.log(`| ${id} | ${p.like} | ${f(r.ref)}${b(p.ref && f(p.ref * loaded(id, p, p.refM ?? p.m)))} | ${f(r.vs1)}${b(p.vs1 && f(p.vs1 * loaded(id, p, p.stallM ?? p.m)))} | ${f(r.low)}${b(p.low)} | ${r.mach ? (p.high ? `${f(r.high)} kt (${p.high})` : `M ${f(r.mach, 2)}${b(p.mach)}`) : `glide ${f(r.glide)}${b(p.glide)}`} | ${f(r.climb, 1)}${b(p.climb)} | ${f(r.off?.m)}${b(p.off && f(runFor(id, p)))} | ${f(r.land.m)}${b(p.stop)} | ${f(r.roll)} | ${f(r.lean.bank)}, ${f(r.lean.t90, 2)} s | ${f(r.lean.radius)} |`);
  }
  console.log('In brackets the published number, moved to our weight. Sources:');
  for (const [id, p] of Object.entries(PUBLISHED)) console.log(`${id}: ${p.like}, ${p.src}`);
}
