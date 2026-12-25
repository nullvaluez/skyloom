/** Contact with the ground: what scrapes, what ends the flight, and that nothing ever sinks through or blows up. Thirteen types. */
import { COURSE, D, RUNWAY, TYPES, check, imp, world } from './_physics-world.mjs';

const { airportPoint } = await imp('operations-airports.js');
const { setFlightSetting } = await imp('finish/flight/settings.js');
const at = airportPoint(RUNWAY, 900);
const list = (bad) => (bad.length ? bad.join('; ') : '');

function start(type, h, v, pitch) {
  const s = world(type);
  s.touches = [];
  s.hits = [];
  s.runtime.finishFlight = { touch: (hit) => s.touches.push({ ...hit }) };
  s.flight.pos.set(at.x, RUNWAY.a.elevation + h, at.z);
  Object.assign(s.flight, { heading: COURSE, pitch: pitch / D, bank: 0, speed: v, groundElev: RUNWAY.a.elevation });
  s.go = (cmd) => { s.frame(cmd); const hit = s.world.takeHit(); if (hit) s.hits.push(hit); return s; };
  return s;
}

// ---- into the ground: the flight ends, at the nose, once told -----------------------------
{
  const bad = [];
  for (const type of TYPES) {
    if (type === 'glider') continue; // it cannot be pushed over that fast
    const s = start(type, 200, 150, -20);
    for (let i = 0; i < 360 && !s.hits.length; i++) s.go({ pitch: -0.3 });
    const [hit] = s.hits;
    if (!hit || hit.speed < 20 || !['nose', 'belly', 'left', 'right'].includes(hit.part) || Math.abs(hit.y - RUNWAY.a.elevation) > 6) bad.push(`${type} ${hit ? `${hit.part} ${hit.speed.toFixed(0)} m/s at ${hit.y.toFixed(0)} m` : 'no hit'}`);
  }
  check('a dive into the ground is an impact, where the nose met it', !bad.length, list(bad));
}
// ---- on its belly: it slides, stops, stands up on its legs --------------------------------
{
  const bad = [];
  for (const type of ['military', 'bizjet', 'c17', 'f35']) {
    const s = start(type, 6, 0, 0);
    s.flight.speed = s.flight.dynamics.crew.gear.approach * 1.05;
    s.go({ speedPreset: 'slow' });
    Object.assign(s.flight.dynamics.crew, { byHand: true, gearDown: false });
    let slid = 0;
    for (let i = 0; i < 60 * 80; i++) {
      s.go({ speedPreset: 'slow', pitch: s.core.down ? 0 : -0.12 });
      if (s.core.down && !s.core.wheels.touching) slid = Math.max(slid, i / 60);
    }
    if (s.hits.length || !s.touches.length || slid < 5 || s.flight.speed > 0.4 || !s.core.wheels.touching) bad.push(`${type} ${s.hits.length} hits, ${s.touches.length} touches, slid until ${slid.toFixed(0)} s, ${s.flight.speed.toFixed(1)} m/s, wheels ${s.core.wheels.touching}`);
  }
  check('gear up on the runway: it scrapes to a stop, is no crash, and stands up afterwards', !bad.length, list(bad));
}
{
  const bad = [];
  for (const type of ['fighter', 'airliner']) {
    const s = world(type).final(2500);
    s.hits = [];
    let down = null;
    for (let i = 0; i < 60 * 120; i++) {
      s.frame({ speedPreset: 'slow' });
      if (i === 0) Object.assign(s.flight.dynamics.crew, { byHand: true, gearDown: false });
      const hit = s.world.takeHit();
      if (hit) s.hits.push(hit);
      if (s.core.down) down ??= { past: -s.runway.distance };
      if (s.core.gear > 0 && s.flight.speed > 4 && i > 600) s.hits.push('the gear came down on the way');
    }
    if (s.hits.length || !down || down.past > 1200 || s.flight.speed > 0.4) bad.push(`${type} ${down ? `down ${down.past.toFixed(0)} m past the threshold` : 'never down'}, ${s.hits.length} hits, ${s.flight.speed.toFixed(0)} m/s`);
  }
  check('gear up by hand on final: held off, down on the belly in the first 1,200 m, no crash', !bad.length, list(bad));
}
// ---- random hands for four minutes, helped and not ----------------------------------------
for (const handling of ['arcade', 'pilot']) {
  setFlightSetting('handling', handling);
  const bad = [];
  let told = 0;
  for (const type of TYPES) {
    const s = start(type, 60, 0, 0);
    s.flight.speed = s.flight.cfg.speeds.cruise;
    const r = (k) => { const x = Math.sin((Math.floor(s.t * 1.7) + k * 31) * 127.1) * 43758.5; return x - Math.floor(x); };
    const deep = Math.min(...s.core.hull.points.map((p) => p.y), -s.core.wheels.clearance);
    let low = Infinity;
    for (let i = 0; i < 60 * 240; i++) {
      s.go({ pitch: r(1) * 2 - 1.15, roll: r(2) > 0.6 ? r(3) * 2 - 1 : 0, turn: r(4) * 2 - 1, brake: r(5) > 0.7 ? 1 : 0, speedPreset: ['slow', 'cruise', 'boost'][Math.floor(r(6) * 3)], powerPreset: r(7) > 0.95 ? 2 : null });
      low = Math.min(low, s.flight.pos.y - RUNWAY.a.elevation);
    }
    const c = s.core;
    told += s.touches.length;
    // No origin deeper than its lowest skin allows, however it lies; no number lost, no speed out of nothing.
    if (!Number.isFinite(c.pos.y + c.q.x + c.p + c.vel.x) || low < -Math.max(3, Math.abs(deep)) || c.speed > 700) bad.push(`${type} lowest ${low.toFixed(1)} m, ${c.speed.toFixed(0)} m/s`);
  }
  check(`four minutes of random hands on the ground and above it, ${handling}: nothing sinks through, nothing blows up`, !bad.length, bad.length ? list(bad) : `${told} touches`);
}
