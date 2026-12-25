/** The edge of the envelope: where each wing gives up, who falls out of the sky and who does not, and that everybody gets back. */
import { D, TYPES, check, imp, world } from './_physics-world.mjs';

const { AIRFRAMES } = await imp('finish/flight/airframes.js');
const { FlightCore, G } = await imp('finish/flight/core.js');
const { setFlightSetting } = await imp('finish/flight/settings.js');
setFlightSetting('turbulence', 0);
const list = (bad) => bad.join('; ');
const SPINS = TYPES.filter((id) => AIRFRAMES[id].over);

function high(id, v, cover = 1) {
  const s = world(id, { sky: { cover } });
  Object.assign(s.flight, { heading: 0, pitch: 0, bank: 0, speed: v });
  s.flight.pos.y = 3500;
  return s;
}
/** Slow down with the stick coming back over four seconds, hold it `held` seconds past the stall, then do `after`. */
function stall(id, { turn = 0, held = 6, after = () => ({}) } = {}) {
  const F = AIRFRAMES[id];
  const s = high(id, F.ias.slow * 1.25);
  const o = { at: null, turns: 0, rate: 0, alpha: 0, sink: 0, out: null, more: 0, buffet: null, bank: 0 };
  for (let i = 0; i < 60 * 60; i++) {
    const c = s.core;
    const on = o.at == null || s.t < o.at + held;
    s.frame({ speedPreset: 'slow', pitch: on ? Math.min(1, s.t / 4) : 0, turn: on ? turn * Math.min(1, s.t) : 0, ...(on ? null : after(s.t - o.at - held)) });
    if (o.buffet == null && c.buffet > 0.3) o.buffet = s.t;
    if (o.at == null) { if (c.alpha > c.alphaMax * 0.99) o.at = s.t; if (s.t > 20) break; continue; }
    const w = c.p * Math.cos(c.alpha) + c.r * Math.sin(c.alpha);
    o.turns += Math.abs(w) / 60 / (2 * Math.PI);
    o.rate = Math.max(o.rate, Math.hypot(c.p, c.r) * D);
    o.alpha = Math.max(o.alpha, c.alpha * D);
    o.sink = Math.min(o.sink, c.vel.y);
    if (on) o.bank = Math.max(o.bank, Math.abs(c.bank));
    else if (o.out == null) {
      o.more += Math.abs(w) / 60 / (2 * Math.PI);
      if (Math.hypot(c.p, c.r) < 0.3 && c.alpha < 0.85 * c.alphaMax) o.out = s.t - o.at - held;
    }
    if (o.out != null && s.t > o.at + held + o.out + 18) break;
    if (o.out != null && s.t < o.at + held + o.out + 0.1) s.frame({ speedPreset: 'slow', recover: true }); // and the key that levels it
  }
  Object.assign(o, { b: s.core.bank, g: s.core.gamma });
  o.level = Math.abs(s.core.bank) < 0.1 && Math.abs(s.core.gamma) < 0.2;
  return o;
}

// ---- 1. the speed a wing gives up at is the one of its lift -------------------------------
setFlightSetting('handling', 'pilot');
{
  const bad = [];
  for (const id of TYPES) {
    const F = AIRFRAMES[id];
    const c = new FlightCore(F).set(F.ias.slow * 1.2, 0, 0, 0);
    let least = 0;
    // Half a metre a second slower every second, the height held as long as the wing gives it.
    for (let i = 0; i < 120 * 200; i++) {
      c.step(1 / 120, { preset: 'slow', pilot: true, fly: { right: 0, up: 1 - 0.2 * c.vel.y }, speed: { to: F.ias.slow * 1.2 - i / 240, accel: 4 } });
      c.pos.y = 0;
      if (c.vel.y < -1.5 && i > 240) { least = c.eas; break; } // it sinks: the wing has no more
    }
    const rule = Math.sqrt((2 * F.m * G) / (1.225 * F.S * F.clm * F.lim)); // a limiter keeps this share of the top lift
    if (Math.abs(least / rule - 1) > 0.06) bad.push(`${id} ${least.toFixed(1)} for ${rule.toFixed(1)} m/s`);
  }
  check('level flight ends within 6 % of the speed the formula gives', !bad.length, list(bad));
}
// ---- 2. those without a limiter: warning, wing drop, spin, and out ------------------------
{
  const bad = [];
  const seen = [];
  for (const id of SPINS) {
    for (const turn of [0, 1]) {
      if (id === 'glider' && !turn) continue; // straight ahead it only mushes, as its like do
      const o = stall(id, { turn });
      seen.push(`${id} ${(o.turns - o.more).toFixed(1)}`);
      if (!(o.buffet < o.at) || o.bank < 0.8 || o.turns - o.more < 0.8 || o.turns > 5 || o.rate > 400 || o.alpha > 70 || o.out == null || o.out > 3 || o.more > 1.5 || !o.level) bad.push(`${id}${turn ? ' in a turn' : ''}: bank ${(o.bank * D).toFixed(0)}, ${(o.turns - o.more).toFixed(1)} turns, ${o.rate.toFixed(0)} deg/s, alpha ${o.alpha.toFixed(0)}, out ${o.out?.toFixed(1)} s ${o.more.toFixed(2)} turns, level ${o.level} bank ${(o.b * D).toFixed(0)} path ${(o.g * D).toFixed(0)}`);
    }
  }
  check('held past the stall: buffet first, then a wing, then a spin; let go it is out within 1.5 turns and level again', !bad.length, bad.length ? list(bad) : `turns in 6 s: ${seen.join(', ')}`);
}
// ---- 3. computers and big ones: full stick for ever is no stall ---------------------------
{
  const bad = [];
  for (const id of TYPES.filter((t) => !SPINS.includes(t))) {
    for (const turn of [0, 1]) {
      const s = high(id, AIRFRAMES[id].ias.slow * 1.25);
      let worst = 0;
      for (let i = 0; i < 60 * 30; i++) { s.frame({ speedPreset: 'slow', pitch: Math.min(1, s.t / 2), turn }); worst = Math.max(worst, s.core.stall); }
      if (worst > 0.05) bad.push(`${id} ${worst.toFixed(2)}`);
    }
  }
  check('with a limiter: half a minute of full stick, straight and turning, and the flow holds', !bad.length, list(bad));
}
// ---- 4. arcade: nobody can fall -----------------------------------------------------------
setFlightSetting('handling', 'arcade');
{
  const bad = [];
  for (const id of TYPES) {
    const s = high(id, AIRFRAMES[id].ias.slow * 1.25);
    let worst = 0;
    // Over the top at walking pace included: it may nod, it must not start to turn round its path.
    let round = 0;
    for (let i = 0; i < 60 * 30; i++) {
      s.frame({ speedPreset: 'slow', pitch: Math.min(1, s.t / 2), turn: s.t > 10 ? 1 : 0 });
      const c = s.core;
      round = c.stall > 0.1 ? round + (c.p * Math.cos(c.alpha) + c.r * Math.sin(c.alpha)) / 60 / (2 * Math.PI) : 0;
      worst = Math.max(worst, Math.abs(round));
    }
    if (worst > 0.5) bad.push(`${id} ${worst.toFixed(2)} turns`);
  }
  check('Arcade: half a minute of full stick, over the top at walking pace too, spins nobody', !bad.length, list(bad));
}
