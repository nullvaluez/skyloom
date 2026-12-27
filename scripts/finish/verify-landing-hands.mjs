/** What Space takes it lands: from the side, at an angle, in a crosswind; what is no landing stays a brake; Shift always leads out again. */
import { RUNWAY, check, imp, world } from './_physics-world.mjs';

process.argv[2] = 'none';
const { land } = await import('./verify-landing.mjs');
const { createLanding } = await imp('finish/landing/service.js');
const D = 180 / Math.PI;

const aside = [];
for (const type of ['fighter', 'a320', 'prop']) for (const [out, side, off] of [[6000, 600, 0], [6000, 1200, 0], [6000, -1200, 12], [5000, 500, 20], [3000, 300, 0], [3000, 0, 20]]) {
  const k = type === 'prop' ? 0.5 : 1;
  aside.push({ name: `${type} ${out * k} m out, ${side * k} aside, ${off} deg`, r: land(type, { out: out * k, high: 0.055 * out * k, side: side * k, off }) });
}
const taken = aside.filter((c) => c.r.events.some((e) => e.type === 'taken'));
let bad = taken.filter(({ r }) => !(r.stopped && r.down.kind === 'runway' && Math.abs(r.down.cross) < 8 && r.down.along < 800));
check('from the side or at an angle: what it takes it lands, on the line and in the zone', taken.length >= 15 && !bad.length, bad.length ? bad.map((c) => `${c.name}: ${c.r.down ? `${c.r.down.kind}, ${c.r.down.cross?.toFixed(0)} aside` : 'never down'}`).join('; ') : `${taken.length} of ${aside.length} taken`);

const windy = ['fighter', 'prop', 'a320', 'b777', 'c17'].flatMap((t) => [[20, 0], [-15, 12]].map((wind) => ({ name: `${t} ${wind}`, r: land(t, { wind, ...(t === 'prop' ? { out: 3000, high: 170 } : {}) }) })));
bad = windy.filter(({ r }) => !(r.stopped && r.down.kind === 'runway' && Math.abs(r.down.cross) < 10 && r.down.sink < 2 && r.events.some((e) => e.type === 'slot')));
check('in 20 knots from the side it lands on the line, and it knows when it is in the slot', !bad.length, bad.length ? bad.map((c) => `${c.name}: ${c.r.down ? `${c.r.down.kind}, ${c.r.down.cross?.toFixed(1)} aside, sink ${c.r.down.sink.toFixed(1)}` : 'never down'}${c.r.events.some((e) => e.type === 'slot') ? '' : ', never in the slot'}`).join('; ') : `${windy.length} landings`);

const never = (how) => { const seen = new Set(); land('fighter', { sec: 12, ...how, watch: (s, L) => { seen.add(L.phase); how.watch?.(s, L); } }); return !['approach', 'flare'].some((p) => seen.has(p)); };
const brakes = {
  'in a hard turn': never({ keys: (t) => ({ brake: +(t > 1), turn: 1 }) }),
  'with the stick pulled': never({ keys: (t) => ({ brake: +(t > 1), pitch: 1 }) }),
  'over it at 700 knots': never({ out: 2500, high: 250, fast: 2 }),
  'on a timed line': never({ watch: (s) => { s.runtime.run = { state: 'running' }; } }),
  'too high above it': never({ out: 3000, high: 1200 }),
  'for a tap': never({ keys: (t) => ({ brake: +(t > 1 && t < 1.15) }) }),
};
check('Space stays a brake where nobody means to land', Object.values(brakes).every(Boolean), Object.entries(brakes).map(([k, ok]) => (ok ? k : `${k}: IT LANDS`)).join(', '));

/** Shift from the moment `when` says so, for 4 s; then hands off. */
const round = (type, when) => {
  let from = null;
  const seen = { low: Infinity, up: false, events: [], v: 0 };
  const r = land(type, { sec: 150, keys: (t, L, s) => {
    if (from == null && when(L, s)) { from = t; s.runtime.input.speedPreset = 'boost'; }
    if (from != null && t > from + 8 && s.runtime.input.speedPreset === 'boost') s.runtime.input.speedPreset = 'cruise';
    return from == null ? { brake: +(t > 1) } : { boost: t < from + 8 };
  }, watch: (s, L, r) => {
    if (from == null) return;
    const { core } = s.flight.dynamics;
    seen.low = Math.min(seen.low, L.height);
    if (s.t > from + 20) { seen.up ||= core.gear < 0.01 && core.agl > 150; seen.v = s.flight.speed; }
    if (r.stopped) seen.stopped = true;
  } });
  return { type, from, ...seen, down: r.down, events: r.events.map((e) => e.type) };
};
const out = [];
for (const type of ['fighter', 'a320', 'b777']) out.push({ at: 'at 60 m', ...round(type, (L) => L.phase === 'approach' && L.height < 60) }, { at: 'in the flare', ...round(type, (L) => L.phase === 'flare') }, { at: 'on the wheels', ...round(type, (L, s) => L.phase === 'roll' && L.since > 1.5) });
bad = out.filter((o) => !o.up);
check('Shift leads out again: on the way down, in the flare and with the wheels on the ground', !bad.length, bad.length ? bad.map((o) => `${o.type} ${o.at}: ${o.from == null ? 'never tried' : 'does not climb away'}`).join('; ') : out.map((o) => `${o.type} ${o.at}`).join(', '));

const drift = ['fighter', 'prop', 'a320', 'airliner', 'warbird-prop'].map((type) => {
  const r = land(type, type === 'prop' ? { out: 3000, high: 170 } : {});
  const L = r.sim.runtime.landing;
  const told = [];
  let left = null;
  for (let q = 0; q < 60 * 60 && left == null; q++) {
    r.sim.frame({ speedPreset: 'boost', boost: true });
    if (L.off) told.push(L.off.along);
    else if (told.length > 30) left = L.along;
  }
  return { type, off: [told[60], told[told.length >> 1], told.at(-1)].map((x) => x - left) };
});
check('the mark where it leaves the ground holds still while it rolls', drift.every((d) => Math.abs(d.off[2]) < 40 && Math.abs(d.off[1]) < 90 && Math.abs(d.off[0]) < 130), drift.map((d) => `${d.type} ${d.off.map((x) => x.toFixed(0)).join('/')} m`).join(', '));

/** Off the runway, Shift let go a second after the wheels are up; then somebody takes over, 2 s after lift-off, for `sec`. */
const over = (type, how, sec = 3, end = 12) => {
  const s = world(type);
  s.runtime.input = { speedPreset: 'cruise' };
  s.runtime.landing = createLanding({ runtime: s.runtime });
  s.operations.begin(s.flight, type, RUNWAY.id);
  s.operations.lineUp(s.flight);
  const { core, crew } = s.flight.dynamics;
  const o = { type, bank: 0, clear: 99, top: -99, low: 99 };
  let up = null;
  let air = 0;
  for (let q = 0; q < 60 * 110; q++) {
    const t = up == null ? -1 : s.t - up;
    const mine = t > 2 && t < 2 + sec;
    const key = s.t > 0.5 && t < 1;
    s.frame({ speedPreset: key ? 'boost' : s.runtime.input.speedPreset, boost: key, ...(mine ? how : {}) });
    air = core.down ? 0 : air + 1;
    if (up == null && air > 21) up = s.t; // as the referee counts it: wheels that skip over a joint have not left
    if (t < 0) continue;
    if (core.down && t > 0.5) o.touched = true;
    if (mine) o.bank = Math.max(o.bank, Math.abs(core.bank) * D);
    if (mine && t > 1.5 + sec) o.path = core.gamma * D;
    if (t > 2 && !crew.gear.fixed) o.clear = Math.min(o.clear, core.agl - (core.F.b / 2) * Math.abs(Math.sin(core.bank)) * Math.cos(core.pitch)); // of a wingtip as high as the middle
    if (t > end && o.then == null) { o.then = core.gamma * D; o.high = core.agl; }
    if (t > end + 2) break;
  }
  return o;
};
const say = (o) => `${o.type} bank ${o.bank.toFixed(0)}, path ${o.path?.toFixed(1)} then ${o.then?.toFixed(1)} at ${o.high?.toFixed(0)} m${o.touched ? ', TOUCHED' : ''}`;
const five = ['fighter', 'prop', 'a320', 'b777', 'crj'];
const alone = five.map((t) => over(t, {}));
const pull = five.map((t) => over(t, { pitch: 0.8 }, 3, 20)); // the Cessna has spent its speed by then and needs a while to have it back
check('off the runway a pull is obeyed at once, and let go it climbs on by itself', pull.every((o, i) => o.path > alone[i].path + 1.5 && o.then > 1.5 && !o.touched), pull.map(say).join('; '));
const push = five.map((t) => over(t, { pitch: -0.5 }, 1.2));
check('a push ends the climb: it stays as low as he wants it', push.every((o, i) => o.then < alone[i].then - 2 && o.high < alone[i].high - 10), push.map(say).join('; '));
const turns = five.map((t) => over(t, { turn: 1 }, 8));
check('a turn banks at once, no wingtip near the ground, and climbs on', turns.every((o) => o.bank > 12 && o.clear > 1.5 && o.then > 1.5 && !o.touched), turns.map((o) => `${say(o)}, tip ${o.clear.toFixed(0)} m`).join('; '));
const space = ['fighter', 'a320'].map((t) => over(t, { brake: 1 }, 6));
check('Space ends it', space.every((o, i) => o.then < 2 && o.high < alone[i * 2].high - 20), space.map(say).join('; '));

// As on the film of LaGuardia: round again from 35 m, the key held for 1.2 s and let go. Only the key, as a keyboard does it: the preset stays where the landing has put it.
const again = ['fighter', 'prop', 'airliner', 'cargo', 'a320', 'b777', 'crj'].map((type) => {
  const o = { type, low: 99 };
  let from = null;
  land(type, { ...(type === 'prop' ? { out: 3000, high: 170 } : {}), sec: 200, keys: (t, L) => {
    if (from == null && L.phase === 'approach' && L.height < 35) from = t;
    return from == null ? { brake: +(t > 1) } : { boost: t < from + 1.2 };
  }, watch: (s, L, r) => {
    if (from == null) return;
    const { core, crew } = s.flight.dynamics;
    const high = core.agl - core.wheels.clearance;
    o.low = Math.min(o.low, high);
    if (s.t > from + 8) o.sinks ||= core.vel.y < 1 && high < 440;
    if (s.t > from + 20 && o.high == null) Object.assign(o, { high, wheels: crew.gear.fixed ? 0 : core.gear });
    if (type === 'prop' ? s.t > from + 40 : high > 440) { o.up = true; r.down ??= {}; }
  } });
  return o;
});
check('round again from 35 m with Shift held for 1.2 s: up it goes, the wheels in, to 1,500 ft', again.every((o) => o.up && !o.sinks && o.low > 15 && o.wheels < 0.01 && o.high > (o.type === 'prop' ? 70 : 150)), again.map((o) => `${o.type} not under ${o.low.toFixed(0)} m, after 20 s ${o.high?.toFixed(0)} m${o.wheels < 0.01 ? '' : ', WHEELS OUT'}${o.sinks ? ', SINKS' : ''}`).join('; '));
