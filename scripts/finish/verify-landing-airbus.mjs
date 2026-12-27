/** The four Airbus as they really are: approach, flare, landing run, turning, take-off, first climb, a hard pull, crosswind, each beside the number that is printed of it (fixtures/airliners.mjs). `table` prints all, `trace TYPE` one take-off by the second. */
import { COURSE, D, RUNWAY, check, imp, world } from './_physics-world.mjs';
import { AIRBUS, NOSE } from './fixtures/airliners.mjs';

const how = process.argv[2];
process.argv[2] = 'none';
const { land } = await import('./verify-landing.mjs');
const { AIRFRAMES } = await imp('finish/flight/airframes.js');
const { FlightCore, G } = await imp('finish/flight/core.js');
const { createLanding } = await imp('finish/landing/service.js');
const { mercatorScale } = await imp('coords.js');
const { airportFrame, airportPoint } = await imp('operations-airports.js');
const KT = 1.943844;
const DT = 1 / 120;
const K = mercatorScale(40.64);
const metres = (p, q) => Math.hypot(p.x - q.x, p.z - q.z) / K;

/** Down the slope with the key held from far out: the nose on a settled path, in the flare, at the touch; the run with the key down and left alone. */
export function approach(id, { wind, keys, sky } = {}) {
  const o = { nose: 0, n: 0, eas: 0, path: 0, flare: 0, most: -9, side: 0, bank: 0, crab: 0 };
  const r = land(id, { wind, sky, ...(keys ? { keys } : {}), watch: (s, L, r) => {
    const { core } = s;
    const h = s.world.referee.site.height;
    if (!r.down && h < 150 && h > 60) { o.n++; o.nose += core.pitch * D; o.eas += core.eas * KT; o.path += core.gamma * D; }
    if (!r.down && h < 25) o.most = Math.max(o.most, core.pitch * D);
    if (r.down) { o.side = Math.max(o.side, Math.abs(L.cross)); o.bank = Math.max(o.bank, Math.abs(core.bank) * D); }
  } });
  for (const k of ['nose', 'eas', 'path']) o[k] /= o.n;
  return Object.assign(o, { r, touch: r.down?.pitch * D, kt: r.down?.speed * KT, sink: r.down?.sink, run: r.end ? r.end.along - r.down.along : Infinity, sec: r.end ? r.end.t - r.down.t : Infinity });
}
/** From standing on the runway with Shift held to 450 m: where the nose comes up, how fast, where the wheels leave, how steep it goes on. */
export function takeoff(id, { wind, sky, trace, length } = {}) {
  const s = world(id, { wind, sky });
  s.runtime.input = { speedPreset: 'cruise' };
  s.runtime.landing = createLanding({ runtime: s.runtime });
  s.operations.begin(s.flight, id, RUNWAY.id);
  s.operations.lineUp(s.flight);
  if (length) { const p = airportPoint(RUNWAY, airportFrame(RUNWAY).length - length); Object.assign(s.flight.pos, { x: p.x, z: p.z }); }
  const from = s.flight.pos.clone();
  const o = { up: 0, rate: 0, off: Infinity, tail: 90, push: 0, half: 0, nose: 0, climb: 0, most: 0, side: 0 };
  const { core } = s;
  const { F } = core;
  for (let i = 0; i < 60 * 120; i++) {
    s.frame({ speedPreset: 'boost', boost: true });
    const t = i / 60;
    const on = core.wheels.touching;
    const pitch = core.pitch * D;
    o.push = Math.max(o.push, core.ax);
    if (!o.half && core.ax > 0.6 * (F.dry / F.m / G) * 0.8) o.half = t;
    if (on) {
      if (!o.up && core.qr > 0.4 / D) { o.up = core.eas * KT; o.upAt = t; }
      if (pitch > 0.5) o.tail = Math.min(o.tail, F.strike - pitch);
      o.side = Math.max(o.side, Math.abs(s.runway?.lateral ?? 0));
    }
    if (o.upAt) o.rate = Math.max(o.rate, core.qr * D);
    if (on) o.last = { sec: t, lof: core.eas * KT, at: pitch, demand: core.demand, off: metres(s.flight.pos, from) }; // the last wheel on the ground: from there on the nose goes on up without a rest
    if (o.off === Infinity && !on && i > 60 && core.agl > core.wheels.clearance + 0.3) Object.assign(o, o.last);
    if (o.off < Infinity && !o.d35 && core.agl - core.wheels.clearance > 10.7) o.d35 = metres(s.flight.pos, from);
    if (trace && i % 30 === 0) console.log(`${t.toFixed(1).padStart(5)} s ${(core.eas * KT).toFixed(0).padStart(4)} kt ax ${core.ax.toFixed(2)} spool ${core.spool.toFixed(2)} pitch ${pitch.toFixed(1)} rate ${(core.qr * D).toFixed(1)} path ${(core.gamma * D).toFixed(1)} agl ${core.agl.toFixed(0)} flap ${core.flap.toFixed(2)} gear ${core.gear.toFixed(2)} ${on ? 'on' : ''} ${metres(s.flight.pos, from).toFixed(0)} m`);
    if (o.off < Infinity) {
      o.nose = Math.max(o.nose, pitch);
      o.most = Math.max(o.most, core.gamma * D);
      if (!o.v150 && core.agl > 150) Object.assign(o, { v150: core.eas * KT, g150: core.gamma * D, p150: pitch, fpm: core.vel.y * 196.85 });
      if (core.agl > 450) break;
    }
  }
  return o;
}
/** Full steering at a walk, then at 10 m/s: the circle of the nose wheel, m. */
export function turns(id) {
  const out = {};
  for (const [key, want] of [['walk', 2.5], ['taxi', 7]]) {
    const s = world(id);
    s.operations.begin(s.flight, id, RUNWAY.id);
    s.operations.lineUp(s.flight);
    const { core } = s;
    let yaw = 0;
    let way = 0;
    let n = 0;
    for (let i = 0; i < 60 * 40; i++) {
      const v = core.wheels.rolls;
      s.frame({ turn: i > 300 ? 1 : 0, throttleDelta: v < want ? 0.4 : -1, brake: v > want + 0.6 ? 0.2 : 0 });
      if (i > 900 && v > 0.6) { yaw += Math.abs(core.r) / 60; way += v / 60; n++; }
    }
    out[key] = yaw > 0.2 ? way / yaw : Infinity;
    out[`${key}V`] = (way / n) * 60;
  }
  return out;
}
/** 250 kt, clean, 1,500 m: all the stick back, then a turn key from level to 30 degrees; the same key at approach speed. */
export function hands(id) {
  const o = {};
  const at = (v, gear, flap) => {
    const c = new FlightCore(AIRFRAMES[id]);
    c.gearTo = gear; c.flapTo = flap;
    c.set(v / KT / 0.928, 0, 0, 1500);
    for (let i = 0; i < 60; i++) c.step(DT, { preset: 'cruise' });
    return c;
  };
  let c = at(250, 0, 0);
  for (let i = 0; i < 360; i++) { c.step(DT, { preset: 'cruise', pitch: 1 }); if (c.n > (o.g ?? 0)) { o.g = c.n; o.alpha = c.alpha * D; o.stall = c.alphaMax * D; } if (!o.gSec && c.n > 2) o.gSec = i * DT; }
  for (const [key, v, gear, flap] of [['fast', 250, 0, 0], ['slow', 140, 1, 1]]) {
    c = at(v, gear, flap);
    let t = 0;
    let p = 0;
    while (c.bank < 30 / D && t < 12) { c.step(DT, { preset: gear ? 'slow' : 'cruise', turn: 1, ...(gear ? { approach: v / KT, climb: -3 / D } : {}) }); t += DT; p = Math.max(p, c.p * D); }
    o[key] = { t, p };
  }
  return o;
}

/** At landing speed on a 3 degree path from far out. */
function settled(id) {
  const s = world(id).final(6000);
  let [n, nose, kt] = [0, 0, 0];
  for (let i = 0; i < 60 * 100 && !s.core.wheels.touching; i++) {
    s.frame({ speedPreset: 'slow' });
    const h = s.world.referee.site.height;
    if (h < 200 && h > 100) { n++; nose += s.core.pitch * D; kt += s.core.eas * KT; }
  }
  return { nose: nose / n, kt: kt / n };
}
const ids = Object.keys(AIRBUS);
if (how === 'trace') takeoff(process.argv[3], { trace: true });
else if (how === 'table') {
  for (const id of process.argv[3] ? [process.argv[3]] : ids) {
    const F = AIRFRAMES[id];
    const a = approach(id);
    const alone = approach(id, { keys: (t, L) => ({ brake: +(t > 1 && L?.phase !== 'roll' && !['roll', 'stopped'].includes(L?.phase)) }) });
    const t = takeoff(id);
    const w = turns(id);
    const h = hands(id);
    const x = approach(id, { wind: [25, 0] });
    const f = (v, n = 1) => (Number.isFinite(v) ? v.toFixed(n) : '-');
    console.log(`${id}: ${F.m / 1000} t\n  approach ${f(a.eas, 0)} kt nose ${f(a.nose)} on ${f(a.path)}; flare to ${f(a.most)}, touch ${f(a.touch)} at ${f(a.kt, 0)} kt sink ${f(a.sink, 2)}; run ${f(a.run, 0)} m ${f(a.sec, 0)} s held, ${f(alone.run, 0)} m ${f(alone.sec, 0)} s alone`);
    console.log(`  off: nose up at ${f(t.up, 0)} kt, ${f(t.rate)} deg/s, leaves at ${f(t.lof, 0)} kt with ${f(t.at)} deg after ${f(t.off, 0)} m ${f(t.sec, 0)} s (35 ft ${f(t.d35, 0)} m), tail ${f(t.tail)} deg left of ${F.strike}, push ${f(t.push, 2)} g after ${f(t.half)} s | at 150 m ${f(t.v150, 0)} kt nose ${f(t.p150)} path ${f(t.g150)} = ${f(t.fpm, 0)} ft/min, most nose ${f(t.nose)} path ${f(t.most)}`);
    console.log(`  turns ${f(w.walk)} m at ${f(w.walkV)} m/s, ${f(w.taxi)} at ${f(w.taxiV)} | 250 kt pull ${f(h.g, 2)} g after ${f(h.gSec)} s alpha ${f(h.alpha)} of ${f(h.stall)} | 30 deg bank in ${f(h.fast.t)} s (${f(h.fast.p, 0)} deg/s), at 140 kt ${f(h.slow.t)} s (${f(h.slow.p, 0)})`);
    console.log(`  25 kt across: touch ${f(x.touch)} deg nose, sink ${f(x.sink, 2)}, ${f(x.r.down?.cross)} m aside, on the ground at most ${f(x.side)} m, bank ${f(x.bank)}; stands ${x.r.stopped}`);
  }
}
else {
  const say = (list) => list.map((q) => q[1]).join('; ');
  const all = ids.map((id) => ({ id, F: AIRFRAMES[id], p: AIRBUS[id], a: approach(id), t: takeoff(id), h: hands(id) }));
  const ours = (c, [v, m]) => v * Math.sqrt(c.F.m / 1000 / m);
  const row = (name, ok, text) => { const list = all.map((c) => [ok(c), `${c.id} ${text(c)}`]); check(name, list.every((q) => q[0]), say(list)); };
  row('they come in at VREF + 5 of the book at our weight, within 5 in a hundred', (c) => Math.abs((c.a.eas0 = settled(c.id)).kt / (ours(c, c.p.ref) + 5) - 1) < 0.05, (c) => `${c.a.eas0.kt.toFixed(0)} kt, ${(ours(c, c.p.ref) + 5).toFixed(0)}`);
  row('nose 2 to 5 degrees up on the slope, and it touches with 5 to 7', (c) => c.a.eas0.nose > 2 && c.a.eas0.nose < 5 && c.a.touch > 5 && c.a.touch < 7, (c) => `${c.a.eas0.nose.toFixed(1)}, ${c.a.touch.toFixed(1)}`);
  const boeing = Object.entries(NOSE).map(([id, v]) => [id, settled(id).nose, v]);
  check('and the five Boeings like Boeing prints them, within 3 degrees', boeing.every(([, a, b]) => Math.abs(a - b) < 3), boeing.map(([id, a, b]) => `${id} ${a.toFixed(1)}, ${b}`).join('; '));
  row('the nose comes up with 3 degrees a second and never brings the tail within 1.2 of the runway', (c) => c.t.rate > 2.6 && c.t.rate < 3.4 && c.t.tail > 1.2, (c) => `${c.t.rate.toFixed(1)}, ${c.t.tail.toFixed(1)} left`);
  row('it leaves the ground at 1.05 to 1.18 times the speed the nose comes up at, 7 to 10 degrees up', (c) => c.t.lof / c.t.up > 1.05 && c.t.lof / c.t.up < 1.18 && c.t.at > 6.5 && c.t.at < 10, (c) => `${c.t.up.toFixed(0)}, ${c.t.lof.toFixed(0)} kt, ${c.t.at.toFixed(1)}`);
  row('the run is 60 to 90 in a hundred of the printed take-off distance at our weight', (c) => { c.want = c.p.off[0] * (c.F.m / 1000 / c.p.off[1]) ** 2; return c.t.off / c.want > 0.6 && c.t.off / c.want < 0.9; }, (c) => `${c.t.off.toFixed(0)} of ${c.want.toFixed(0)} m`);
  row('the first climb: nose about 15 degrees, a path of 7 to 10', (c) => c.t.nose > 12.5 && c.t.nose < 17.5 && c.t.g150 > 7 && c.t.g150 < 10, (c) => `${c.t.nose.toFixed(0)}, ${c.t.g150.toFixed(1)}`);
  row('from the threshold to a stop, firmly braked, shorter than the rules want it and longer than half of that', (c) => { const m = c.a.r.end.along; return !c.p.stop || (m < c.p.stop[0] && m > 0.5 * c.p.stop[0]); }, (c) => `${c.a.r.end.along.toFixed(0)} m${c.p.stop ? ` of ${c.p.stop[0]}` : ''}`);
  row('at 250 kt a hard pull gives 2.5 g and no more, short of the stall', (c) => c.h.g > 2.3 && c.h.g < 2.6 && c.h.alpha < c.h.stall - 3, (c) => c.h.g.toFixed(2));
  const windy = ids.map((id) => [id, approach(id, { wind: [25, 0] })]);
  check('25 kt across: down on the line, never more than 8 m off it', windy.every(([, x]) => x.r.stopped && x.side < 8 && x.sink < 1.8), windy.map(([id, x]) => `${id} ${x.side.toFixed(1)} m, sink ${x.sink.toFixed(1)}`).join('; '));
  const short = takeoff('a320', { length: 1300 });
  check('on a short runway it takes all the power it has', short.demand > 0.99 && short.off < all[1].t.off - 100, `${short.off.toFixed(0)} m, else ${all[1].t.off.toFixed(0)}`);
}
void COURSE;
