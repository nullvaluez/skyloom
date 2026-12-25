/** Down where no runway is, and off again: meadow, earth, beach, snow, ice, road; and water. Hills and wet by the federal curve. Thirteen types. */
import { D, TYPES, check, world } from './_physics-world.mjs';

const list = (bad) => bad.join('; ');
/** A field that climbs two metres in a hundred, with long swells in it; its kind for the wheels. */
function field(id, kind, { v, y = 220, terrain = (x, z) => 100 + (-z - 4.9e6) * 0.015 + 0.8 * Math.sin(x / 90) * Math.cos(z / 130) } = {}) {
  const s = world(id, { wind: [6, 4], terrain });
  s.runtime.landKindAt = () => kind;
  s.touches = [];
  s.hits = [];
  s.runtime.finishFlight = { touch: (hit) => s.touches.push({ ...hit }) };
  s.flight.pos.set(0, y, -4.9e6);
  Object.assign(s.flight, { heading: 0, pitch: 0, bank: 0, speed: v, groundElev: terrain(0, -4.9e6) });
  s.go = (cmd) => { s.frame(cmd); const hit = s.world.takeHit(); if (hit) s.hits.push(hit); return s.core; };
  return s;
}
/** Key 1, the stick just enough forward for three degrees; then key 3 once it stands. */
function visit(id, kind) {
  const s = field(id, kind, { v: 1.3 * world(id).flight.dynamics.F.ias.slow });
  const o = { sink: null, stop: null, off: null, hits: s.hits, bank: 0 };
  let from = 0;
  for (let i = 0; i < 60 * 260; i++) {
    const c = s.core;
    const path = c.gamma * D;
    const go = o.stop != null && s.t > o.stop + 2;
    s.go({ speedPreset: go ? 'cruise' : 'slow', pitch: o.sink != null ? 0 : path > -2.6 ? -0.4 : path < -3.6 ? 0.3 : 0, powerPreset: go && !from ? 2 : null });
    if (go) from ||= s.t;
    o.sink ??= s.events.find((e) => e.type === 'touchdown')?.sink ?? null;
    if (o.sink != null) o.bank = Math.max(o.bank, Math.abs(c.bank) * D);
    if (o.sink != null && o.stop == null && s.flight.speed < 0.4) o.stop = s.t;
    if (from && !c.down && c.agl > 12) { o.off = s.t - from; break; }
  }
  return o;
}
{
  const bad = [];
  for (const id of TYPES) {
    const o = visit(id, 'grass');
    if (o.sink == null || o.sink > 2.6 || o.stop == null || o.hits.length || o.bank > 9 || (id !== 'glider' && (o.off == null || o.off > 60))) bad.push(`${id} sink ${o.sink?.toFixed(1)}, stop ${o.stop?.toFixed(0)}, off ${o.off?.toFixed(0)}, ${o.hits.length} hits, bank ${o.bank.toFixed(0)}`);
  }
  check('thirteen types on a meadow that climbs: the gear comes by itself, down softly, stopped, and off again', !bad.length, list(bad));
}
{
  const bad = [];
  for (const kind of ['soil', 'sand', 'snow', 'ice', 'asphalt']) {
    for (const id of ['fighter', 'prop', 'airliner']) {
      const o = visit(id, kind);
      if (o.sink == null || o.sink > 2.6 || o.stop == null || o.off == null || o.hits.length) bad.push(`${id} on ${kind}: sink ${o.sink?.toFixed(1)}, stop ${o.stop?.toFixed(0)}, off ${o.off?.toFixed(0)}, ${o.hits.length} hits`);
    }
  }
  check('earth, beach, snow, ice and road carry them too', !bad.length, list(bad));
}
// ---- ground that is not one piece: steps of a metre, and finer terrain that arrives below the wheels ----
{
  const bad = [];
  for (const id of ['fighter', 'prop', 'airliner']) {
    let lift = 0;
    const s = field(id, 'asphalt', { v: 90, terrain: (x, z) => 100 + lift + (Math.floor(-z / 400) % 2 ? 0.9 : 0) });
    let worst = 0;
    let fast = 0;
    for (let i = 0; i < 60 * 150; i++) {
      const c = s.core;
      if (i === 60 * 60 || i === 60 * 90) lift += 1.6; // the tile below was loaded again
      s.go({ speedPreset: 'slow', pitch: c.down ? 0 : c.gamma * D > -2.6 ? -0.4 : c.gamma * D < -3.6 ? 0.3 : 0 });
      if (s.world.ground.known) worst = Math.max(worst, Math.abs(s.world.ground.h - 101));
      if (c.down) fast = Math.max(fast, Math.abs(c.vel.y));
    }
    if (worst > 5 || fast > 7 || s.flight.speed > 0.5 || !s.core.down) bad.push(`${id} ground off by ${worst.toFixed(1)} m, up at ${fast.toFixed(1)} m/s, ${s.flight.speed.toFixed(1)} m/s at the end`);
  }
  check('steps in the ground and tiles that come late lift the wheels gently and never throw them', !bad.length, list(bad));
}
// ---- water --------------------------------------------------------------------------------
const sea = (s, wave) => {
  s.runtime.waterAt = () => true;
  s.runtime.waterSurfaceAt = (x, z, out) => { const k = 0.08; const w = Math.sqrt(9.81 * k); const a = k * x * 0.76 + w * s.t; return Object.assign(out, { height: wave * Math.sin(a), dx: wave * k * Math.cos(a), dz: 0, velocity: wave * w * Math.cos(a) }); };
  return s;
};
{
  const bad = [];
  for (const id of ['fighter', 'glider', 'bizjet', 'airliner', 'flying-wing', 'c17']) {
    const s = sea(field(id, 'water', { v: 1.05 * world(id).flight.dynamics.crew.gear.approach, y: 12, terrain: () => 0 }), 0.15);
    let slow = null;
    for (let i = 0; i < 60 * 70; i++) {
      const c = s.go({ speedPreset: 'slow', pitch: s.core.down ? 0.2 : -0.05 });
      if (i === 0) Object.assign(s.flight.dynamics.crew, { byHand: true, gearDown: false });
      if (slow == null && c.down && s.flight.speed < 8) slow = s.t;
    }
    const c = s.core;
    if (s.hits.length || slow == null || slow > 45 || Math.abs(c.bank) > 0.26 || Math.abs(c.pitch) > 0.2 || !c.down) bad.push(`${id} ${s.hits.length} hits, slow after ${slow?.toFixed(0)} s, pitch ${(c.pitch * D).toFixed(0)}, bank ${(c.bank * D).toFixed(0)}, ${c.down ? '' : 'not '}afloat`);
  }
  check('belly first at landing speed: it planes, stops and floats upright', !bad.length, list(bad));
}
{
  const s = sea(field('fighter', 'water', { v: 85, y: 12, terrain: () => 0 }), 0.15);
  for (let i = 0; i < 60 * 20 && !s.hits.length; i++) { s.go({ speedPreset: 'slow', pitch: -0.05 }); if (i === 0) Object.assign(s.flight.dynamics.crew, { byHand: true, gearDown: true }); }
  check('wheels first it goes over its nose', s.hits[0]?.part === 'nose', `${s.hits[0]?.part ?? 'nothing'} ${s.hits[0]?.speed.toFixed(0) ?? ''} m/s`);
}
// ---- a wet runway takes a third more ------------------------------------------------------
{
  const run = (wetness) => {
    const s = world('airliner', { sky: { wetness } }).final(600);
    let from = null;
    for (let i = 0; i < 60 * 90; i++) { s.frame({ speedPreset: 'slow' }); if (s.core.down) from ??= -s.runway.distance; if (from != null && s.flight.speed < 0.3) return -s.runway.distance - from; }
    return Infinity;
  };
  const [dry, wet] = [run(0), run(1)];
  check('the Stratoliner stops in 900 to 1,300 m, and 20 to 50 % later in the wet', dry > 900 && dry < 1300 && wet / dry > 1.2 && wet / dry < 1.5, `${dry.toFixed(0)} and ${wet.toFixed(0)} m`);
}
