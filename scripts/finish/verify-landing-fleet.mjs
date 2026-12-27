/** Every type through the whole circuit with one key each: Space to land and stand, Shift to be off again; and the lock on the lever of the wheels. `table`: the numbers of all of them. */
import { TYPES, check, imp, world } from './_physics-world.mjs';

const table = process.argv[2] === 'table';
const how = process.argv[3]; // table across, table wet
process.argv[2] = 'none';
const { land } = await import('./verify-landing.mjs');
const { AIRFRAMES } = await imp('finish/flight/airframes.js');
const { createLanding } = await imp('finish/landing/service.js');
const KT = 1.9438;
const D = 180 / Math.PI;

/** On from where a landing has ended: Shift held until a second after the wheels have left, then no key at all until it flies level again. */
function circuit(type, more) {
  const r = land(type, { ...(type === 'glider' ? { out: 3000, high: 300 } : {}), ...more });
  const c = { type, r, foretold: null, left: null, v: 0, up: false, tail: 0, bank: 0, steps: 0, hop: false, nose: -9, back: 0, light: 9, events: [] };
  if (!r.stopped) return c;
  const { flight: f, runtime } = r.sim;
  const { core, crew } = f.dynamics;
  const L = runtime.landing;
  const from = r.sim.t;
  let was = f.speed;
  c.foretold = L.off && { ...L.off };
  for (let q = 0; q < 180 * 60; q++) {
    const t = r.sim.t - from;
    const key = t > 0.5 && !(c.left != null && t > c.t + 1);
    r.sim.frame({ speedPreset: key ? 'boost' : runtime.input.speedPreset, boost: key });
    for (const e of L.events) c.events.push({ ...e, t });
    if (core.down) c.tail = Math.max(c.tail, core.pitch * D);
    c.bank = Math.max(c.bank, Math.abs(core.bank) * D);
    if (Math.abs(f.speed - was) > 1.2) c.steps++;
    was = f.speed;
    if (core.down) { // a wheel that skips over a joint has not left
      if (c.left != null && t - c.t > 0.4) c.hop = true;
      c.left = null;
    } else if (c.left == null && L.strip) { c.left = L.along; c.v = f.speed; c.t = t; c.ratio = core.eas / crew.gear.rotate; }
    if (c.left == null) continue;
    const since = t - c.t;
    const high = core.agl - core.wheels.clearance;
    if (high < 450 && !c.level) { c.nose = Math.max(c.nose, core.pitch * D); c.back = Math.max(c.back, c.nose - core.pitch * D); }
    if (since > 0.5) c.light = Math.min(c.light, core.n);
    if (high < 10) c.at10 = L.phase;
    if (high > 20) c.at20 ??= L.phase;
    for (const s of [5, 10, 20]) if (since >= s && !c[`h${s}`]) { c[`h${s}`] = high; c[`f${s}`] = core.vel.y * 196.85; }
    if (since > 20 && !c.kt) { c.up = core.gear < 0.01 || crew.gear.fixed; c.climb = core.gamma * D; c.kt = f.speed * KT; c.sec = t; }
    if (since > 20 && high > 440 && Math.abs(core.gamma) * D < 0.3) { c.level = high; break; }
    if (since > (type === 'prop' ? 30 : 100)) break; // the Cessna takes two minutes and more: long enough to see its nose rest
  }
  return c;
}
const WEATHER = { across: { wind: [15, 0] }, wet: { sky: { wetness: 1 } } };
const all = TYPES.map((t) => circuit(t, table ? WEATHER[how] : undefined));
const run = (c) => (c.left == null ? null : c.left - c.r.end.along);
const told = (c) => (c.foretold ? c.foretold.along - c.r.end.along : null);
if (table) {
  for (const c of all) {
    const { r } = c;
    console.log(c.type.padEnd(13), `touch ${(r.down.speed * KT).toFixed(0)} kt sink ${r.down.sink.toFixed(2)} at ${r.down.along?.toFixed(0)} nose ${(r.down.pitch * D).toFixed(1)} | rolls ${(r.end.along - r.down.along).toFixed(0)} m ${(r.end.t - r.down.t).toFixed(0)} s |`,
      c.left == null ? 'does not leave the ground' : `off after ${c.t.toFixed(0)} s, ${run(c).toFixed(0)} m (told ${told(c)?.toFixed(0)}) at ${(c.v * KT).toFixed(0)} kt = ${c.ratio?.toFixed(2)} rotate, tail ${c.tail.toFixed(1)} of ${AIRFRAMES[c.type].strike}, bank ${c.bank.toFixed(1)}, h ${c.h5?.toFixed(0)} ${c.h10?.toFixed(0)} ${c.h20?.toFixed(0)} m, ${c.f5?.toFixed(0)} ft/min, nose ${c.nose.toFixed(1)} back ${c.back.toFixed(1)}, level at ${c.level?.toFixed(0)} m, lightest ${c.light.toFixed(2)} g, wheels up ${c.up}${c.hop ? ', hops' : ''}`, '|', c.events.map((e) => e.type).join(' '));
  }
} else {
  const powered = all.filter((c) => c.type !== 'glider');
  const list = (bad, say) => (bad.length ? bad.map(say).join('; ') : `${powered.length} types`);
  let bad = powered.filter((c) => !(c.r.stopped && c.left != null && c.up && !c.hop));
  check('land, stand, off again, wheels up: every type with an engine, one key each', !bad.length, list(bad, (c) => `${c.type} ${!c.r.stopped ? 'does not stand' : c.left == null ? 'stays down' : c.hop ? 'hops' : 'wheels out'}`));
  const slow = (c) => AIRFRAMES[c.type].eng === 'prop';
  // The two old heavy ones have engines for a climb of 11 degrees, the others for 15 to 22, and leave at 160 knots with 8 degrees of the 15 for the wing: 2,000 ft/min after ten seconds, not five.
  // The Cessna: 700 ft/min is what the real one climbs with (172S, sea level: 730), 47 m after 20 s with the first seconds in it.
  const enough = (c) => (c.type === 'prop' ? c.h5 > 5 && c.h10 > 18 && c.h20 > 44 : slow(c) ? c.h5 > 5 && c.h10 > 20 && c.h20 > 50 : c.type === 'c17' || AIRFRAMES[c.type].flex ? c.h5 > 14 && (['airliner', 'cargo'].includes(c.type) ? c.f10 : c.f5) >= 2000 && c.h10 > 60 && c.h20 > 170 : c.h5 > 25 && c.f5 > 1800 && c.h10 > 80 && c.h20 > 190);
  bad = powered.filter((c) => !enough(c) || c.kt < c.v * KT);
  check('off the runway it climbs away without a key: 25 m after 5 s, 80 after 10, 190 after 20, the heavy ones 14, 60 and 170 with 2,000 ft/min after 5 s, and it gets faster', !bad.length, list(bad, (c) => `${c.type} ${c.h5?.toFixed(0)} ${c.h10?.toFixed(0)} ${c.h20?.toFixed(0)} m, ${c.f5?.toFixed(0)} ft/min, ${(c.v * KT).toFixed(0)} to ${c.kt?.toFixed(0)} kt`));
  bad = powered.filter((c) => !(c.back <= 1 && (!AIRFRAMES[c.type].flex || (c.nose > 12.5 && c.nose < 16))));
  check('the nose goes up to the angle of its climb and rests there up to 1,500 ft, never back by more than a degree; airliners 12.5 to 16', !bad.length, list(bad, (c) => `${c.type} ${c.nose.toFixed(1)}, back ${c.back.toFixed(1)}`));
  bad = powered.filter((c) => !(c.light >= 0.7 && (c.type === 'prop' || (c.level > 450 && c.level < 950))));
  check('there it eases into level flight, nobody lighter than .7 g', !bad.length, list(bad, (c) => `${c.type} ${c.light.toFixed(2)} g, level at ${c.level?.toFixed(0)} m`));
  bad = powered.filter((c) => !(c.at10 === 'off' && c.at20 === 'none'));
  check('the take-off lasts until the wheels are 15 m up: still so at 10 m, over at 20', !bad.length, list(bad, (c) => `${c.type} ${c.at10}, ${c.at20}`));
  bad = powered.filter((c) => c.tail > AIRFRAMES[c.type].strike - 1 || c.bank > 6 || c.steps);
  check('nobody drags the tail, tips over or jumps in speed on the way', !bad.length, list(bad, (c) => `${c.type} nose ${c.tail.toFixed(1)}, bank ${c.bank.toFixed(1)}, ${c.steps} jumps`));
  bad = powered.filter((c) => !c.foretold || c.left == null || Math.abs(told(c) - run(c)) > Math.max(40, 0.12 * run(c)));
  check('where the wheels will leave the runway is told before one tries, within 12 in a hundred', !bad.length, list(bad, (c) => `${c.type} ${run(c)?.toFixed(0)} m, told ${told(c)?.toFixed(0)}`));

  // The lever of the wheels. Each time from a fresh start in the air: v m/s equivalent, y m high, wheels out or in.
  const fly = (type, v, y, out, sec, cmd = () => ({})) => {
    const F = AIRFRAMES[type];
    const s = world(type);
    s.runtime.input = { speedPreset: 'cruise' };
    s.runtime.landing = createLanding({ runtime: s.runtime });
    const { flight: f } = s;
    f.pos.y = y;
    s.operations.gear = +out;
    Object.assign(f, { heading: 1, pitch: 0, bank: 0, speed: v * Math.exp(y / 20500) });
    const seen = { events: [], past: 0, out: false, warned: 0, L: s.runtime.landing };
    for (let q = 0; q < sec * 60; q++) {
      s.frame({ speedPreset: 'cruise', ...cmd(q) });
      const { core } = f.dynamics;
      seen.events.push(...s.runtime.landing.events.map((e) => e.type));
      if (core.gear > 0.05) seen.past = Math.max(seen.past, core.eas / F.gearMax);
      seen.warned = Math.max(seen.warned, s.runtime.landing.gear.warn);
      seen.out = f.dynamics.crew.gearDown;
    }
    return seen;
  };
  const pulled = (q) => ({ gearToggle: q === 5 });
  const locks = powered.filter((c) => c.type !== 'prop').map(({ type }) => {
    const F = AIRFRAMES[type];
    const fast = fly(type, 1.15 * F.gearMax, 900, false, 0.4, pulled);
    const high = fly(type, 0.85 * F.gearMax, 6500, false, 0.4, pulled);
    const slow = fly(type, 0.85 * F.gearMax, 900, false, 0.4, pulled);
    const away = fly(type, 0.7 * F.gearMax, 900, true, 30, () => ({ speedPreset: 'boost', boost: true }));
    return { type, fast: fast.events.includes('refused') && !fast.out && fast.L.gear.locked === 'fast', high: high.events.includes('refused') && !high.out && high.L.gear.locked === 'high', slow: !slow.events.includes('refused') && slow.out, out: away.out, past: away.past, warned: away.warned };
  });
  bad = locks.filter((l) => !(l.fast && l.high && l.slow));
  check('too fast or above 20,000 ft the lever of the wheels is refused, below both it moves them', !bad.length, list(bad, (l) => `${l.type} fast ${l.fast} high ${l.high} slow ${l.slow}`));
  bad = locks.filter((l) => l.out || l.past > 1);
  check('at full power the wheels go in by themselves before the limit', !bad.length, list(bad, (l) => `${l.type}${l.out ? ' stay out,' : ''} ${(100 * l.past).toFixed(0)} in a hundred`));
}
