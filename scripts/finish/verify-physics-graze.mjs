/** Touched and not hit: a wing along a wall, a corner, a roof, the sea; and the wind behind the engines of somebody else. */
import { BoxGeometry, Matrix4 } from 'three';
import { COURSE, D, RUNWAY, check, imp, world } from './_physics-world.mjs';

const { collectPlaced, nearbyBuildingSurfaces, placedBuilding, registerBuildingLayer } = await imp('building-contact.js');
const { CrashSystem } = await imp('crash-system.js');
const { airportFrame } = await imp('operations-airports.js');
const { blastSpeed } = await imp('finish/physics/blast.js');
const { massOfSpan } = await imp('finish/physics/wakes.js');
const K = 1 / Math.cos(40.7 / D);
const Z0 = -4.97e6;

/** An aircraft at `from` (m east, up, south) and a tower { x, z, w, d, h }; go() is a frame with its crash check, as in FlyScene. */
function meet(type, { v = null, from, heading = 0, pitch = 0, box }) {
  const s = world(type, { terrain: () => 0 });
  const tower = placedBuilding(new BoxGeometry(box.w * K, box.h, box.d * K), new Matrix4().makeTranslation(box.x * K, box.h / 2, Z0 + box.z * K), 0, 0);
  registerBuildingLayer(s.runtime, (columns, x, z, r, bottom) => collectPlaced(columns, [tower], x, z, r, bottom));
  const crash = new CrashSystem();
  crash.armT = 99;
  s.runtime.crashSys = crash;
  s.told = [];
  s.runtime.finishFlight = { touch: (h) => s.told.push({ ...h }), event: (e) => s.told.push(e) };
  const { cfg } = s.flight;
  const { F } = s.core;
  s.flight.pos.set(from[0] * K, from[1], Z0 + from[2] * K);
  Object.assign(s.flight, { heading, pitch, bank: 0, speed: v ?? F.ias.cruise, groundElev: 0 });
  const size = { width: F.b, height: cfg.lengthM * 0.23, length: cfg.lengthM };
  s.go = (cmd = {}) => {
    crash.beginStep(s.flight, K, size);
    s.frame(cmd);
    s.hit ??= crash.update(1 / 60, { enabled: true, terrain: true, flight: s.flight, size, sampleGround: () => 0, satellite: true, satBuildings: nearbyBuildingSurfaces(s.runtime), mercK: K });
  };
  s.east = () => s.flight.pos.x / K;
  return s;
}
const list = (bad) => bad.join('; ');

{
  const bad = [];
  for (const type of ['fighter', 'warbird-prop', 'prop', 'airliner']) {
    const half = world(type).core.F.b * 0.48;
    const { cruise } = world(type).core.F.ias;
    for (const [into, over] of [[4, false], [12, false], [30, true]]) {
      const s = meet(type, { from: [0, 120, 0], heading: Math.asin(into / cruise), box: { x: half + 46, z: -1200, w: 80, d: 2600, h: 300 } });
      let deep = 0;
      for (let i = 0; i < 360 && !s.hit; i++) { s.go(); deep = Math.max(deep, s.east() + half - (half + 6)); }
      const touches = s.told.filter((t) => t.type === 'scrape').length;
      if (!!s.hit !== over || !s.told.length || (!over && (deep > 1.5 || touches !== 1 || Math.abs(s.core.bank) > 0.3))) bad.push(`${type} at ${into} m/s: ${s.hit ? 'over' : 'flies on'}, ${touches} touches, wing ${deep.toFixed(1)} m deep`);
    }
  }
  check('a wingtip that meets a wall at 4 and 12 m/s scrapes along it and comes off; at 30 it is the end', !bad.length, list(bad));
}
{
  const bad = [];
  for (const type of ['fighter', 'warbird-prop', 'prop', 'airliner']) {
    const half = world(type).core.F.b * 0.48;
    for (const [cut, over] of [[0.1, false], [0.4, true]]) {
      const s = meet(type, { from: [0, 120, 0], box: { x: half * (1 - cut) + 20, z: -150, w: 40, d: 40, h: 300 } });
      const v = s.core.speed;
      let slow = v;
      let swung = 0;
      for (let i = 0; i < 240 && !s.hit; i++) { s.go(); slow = Math.min(slow, s.core.speed); swung = Math.max(swung, Math.abs(s.flight.heading) * D); }
      if (!!s.hit !== over || (!over && (v - slow < 0.02 * v || swung < 1 || swung > 40))) bad.push(`${type}, ${cut * 100} %: ${s.hit ? 'over' : 'flies on'}, ${(v - slow).toFixed(0)} m/s lost, ${swung.toFixed(0)} deg`);
    }
  }
  check('a corner takes a tenth of a wing: slower, the nose turned, still flying; four tenths are the end', !bad.length, list(bad));
}
{
  const bad = [];
  for (const [sink, over] of [[3, false], [12, true]]) {
    const s = meet('fighter', { from: [0, 110, 0], box: { x: 0, z: -900, w: 200, d: 1600, h: 100 } });
    let low = Infinity;
    for (let i = 0; i < 300 && !s.hit; i++) { s.go({ pitch: s.told.length ? 0 : s.core.vel.y > -sink ? -0.25 : 0.15 }); low = Math.min(low, s.flight.pos.y); }
    if (!!s.hit !== over || !s.told.length !== over || (!over && low < 100.5)) bad.push(`at ${sink} m/s ${s.hit ? 'over' : 'flies on'}, lowest ${(low - 100).toFixed(1)} m`);
  }
  check('a belly brushes a roof at 3 m/s and goes on, at 12 it does not', !bad.length, list(bad));
}
{
  const s = world('fighter', { terrain: () => 0 });
  s.runtime.waterAt = () => true;
  s.runtime.waterSurfaceAt = (x, z, out) => Object.assign(out, { height: 0.4 * Math.sin(0.06 * x + 0.9 * s.t), dx: 0, dz: 0, velocity: 0.36 * Math.cos(0.06 * x + 0.9 * s.t) });
  const told = [];
  s.runtime.finishFlight = { touch: (h) => told.push({ ...h }), event: (e) => told.push(e) };
  s.flight.pos.set(0, s.core.hull.depth + 4, Z0);
  Object.assign(s.flight, { heading: 0, pitch: -3.5 / 180, bank: 0, speed: 180, groundElev: 0 });
  let hit = null;
  for (let i = 0; i < 300; i++) { s.frame({ pitch: told.length ? 0.35 : s.core.vel.y > -3.5 ? -0.2 : 0.1 }); hit ??= s.world.takeHit(); }
  check('the Vector slaps a wave at 180 m/s and 3.5 down, and climbs away', !hit && told.some((e) => e.type === 'splash') && s.flight.pos.y > 30 && s.core.speed > 150, `${hit ? 'over' : 'flies on'}, ${s.flight.pos.y.toFixed(0)} m, ${s.core.speed.toFixed(0)} m/s`);
}
// ---- jet blast -----------------------------------------------------------------------
{
  const m = massOfSpan(64.4);
  const ends = (share) => { let x = 20; while (blastSpeed(m, share, x, true) > 15.65) x++; return x; }; // 35 mph
  const [off, taxi] = [ends(0.28), ends(0.015)];
  check('behind a 747 35 mph reach 1,900 ft at take-off thrust and 400 ft as it taxis, within a fifth', Math.abs(off / 579 - 1) < 0.2 && Math.abs(taxi / 122 - 1) < 0.2, `${off} and ${taxi} m`);
  const parked = (thrust) => {
    const s = world('prop');
    s.operations.begin(s.flight, 'prop', RUNWAY.id);
    s.operations.lineUp(s.flight);
    const at = s.flight.pos.clone();
    const { ux, uz } = airportFrame(RUNWAY);
    for (let i = 0; i < 600; i++) {
      const v = thrust ? 30 : 0;
      const fix = (u, t) => ({ vE: Math.sin(COURSE) * u, vN: Math.cos(COURSE) * u, vUp: 0, t });
      s.runtime.traffic.items = [{ hex: 'a', meta: { t: 'B744' }, rx: at.x + ux * 110 * K, ryd: at.y, rz: at.z + uz * 110 * K, distM: 110, flags: 1, opacity: 1, yaw: COURSE, fix0: fix(Math.max(0, v - 2), 0), fix1: fix(v, 1) }];
      s.frame();
    }
    return s.flight.pos.distanceTo(at) / K;
  };
  const [still, blown] = [parked(false), parked(true)];
  check('a Skylark parked 80 m behind a 747: safe while it stands, blown away when it opens up', still < 0.3 && blown > 10, `${still.toFixed(1)} and ${blown.toFixed(0)} m`);
}
// ---- trees ---------------------------------------------------------------------------
{
  const { treeTops } = await imp('finish/physics/canopy.js');
  const span = (2 * Math.PI * 6378137) / 2 ** 14;
  const [tx, ty] = [8192, Math.floor((Z0 / span) + 8192)];
  // A wood of trees 20 m high, eight metres apart, over the middle half of a tile.
  const rows = [];
  for (let v = 0.25; v < 0.75; v += 0.004) for (let u = 0.25; u < 0.75; u += 0.004) rows.push(((u * 65536) | ((v * 65536) << 16)) >>> 0, 33 | (80 << 8), 0, 0); // radius 4 m, as worker/wild-forest.js writes them
  const tops = treeTops(Uint32Array.from(rows), rows.length / 4, span / K);
  const x = (tx - 8192 + 0.5) * span;
  const z = (ty - 8192 + 0.8) * span;
  const over = (h, cmd = {}) => { // north across the wood, h m over the ground
    const s = world('fighter', { terrain: () => 50 });
    s.runtime.forest = { tiles: new Map([['a', { ring: 'near', x: tx, y: ty, tops, birth: 1 }]]) };
    const told = [];
    s.runtime.finishFlight = { touch: (e) => told.push({ ...e }), event: () => {} };
    s.flight.pos.set(x, 50 + h, z);
    Object.assign(s.flight, { heading: 0, pitch: 0, bank: 0, speed: 180, groundElev: 50 });
    let hit = null;
    let slow = 180;
    let warned = 0;
    for (let i = 0; i < 480 && !hit; i++) { s.frame(cmd); hit = s.world.takeHit(); slow = Math.min(slow, s.core.speed); warned = Math.max(warned, s.state.danger); }
    return { hit, slow, told, warned };
  };
  const [clear, brush, trunk] = [over(26), over(19), over(9)];
  check('26 m over a wood of 20 m trees nothing touches, at 19 the crowns do and one flies on, at 9 it is the end', !clear.told.length && !clear.hit && brush.told.some((e) => e.kind === 'tree') && !brush.hit && brush.slow < 178 && trunk.hit?.kind === 'tree', `${clear.told.length} touches; ${brush.told.length}, down to ${brush.slow.toFixed(0)} m/s; ${trunk.hit ? 'over' : 'flies on'}`);
}
