/** FINISH_FLIGHT: hands off over hills and between towers, and what a second and a third impact at the same place cost. The whole frame of FlyScene with PHYSICS' ground and the scene's own crash check. */
import { D, check, imp, world } from './_physics-world.mjs';

const { PerspectiveCamera, Vector3 } = await import('three');
const { registerCameraModel } = await imp('camera-framing.js');
const { ChaseCamera } = await imp('chase-camera.js');
const { createCameraDirector } = await imp('camera-director.js');
const { cameraOwner } = await imp('camera-mode.js');
const { InputController } = await imp('input-controller.js');
const { PilotCamera } = await imp('pilot-camera.js');
const { renderView } = await imp('render-view.js');
const { createSimHold } = await imp('sim-hold.js');
const { mercatorScale } = await imp('coords.js');
const { CrashSystem } = await imp('crash-system.js');
const { installTrueScaleCamera, setTrueScaleK } = await imp('true-scale.js');
const { aircraftFacts } = await imp('finish/aircraft/manifest.js');
const { createFlightService } = await imp('finish/flight/service.js');

const log = process.argv.includes('--log');
let clock = 1000;
performance.now = () => clock;
const at = { x: -1.25e7, z: -4.3e6 };

/** land(n, e): height of the land n metres north and e east of the start; towers: [n, e, r, top]. The aircraft flies level, y m up, from the scene position `from`, north unless told otherwise. */
export function over(id, { land = () => 0, towers = [], y, speed, from = at, heading = 0 }) {
  const sim = world(id, { wind: [0, 0] });
  const { flight, runtime, operations } = sim;
  flight.pos.set(from.x, y, from.z);
  const lat = (2 * Math.atan(Math.exp(-from.z / 6378137)) - Math.PI / 2) * D;
  const k = mercatorScale(lat);
  sim.terrain = (x, z) => land((from.z - z) / k, (x - from.x) / k);
  const columns = towers.map(([n, e, r, topY]) => ({ x: from.x + e * k, z: from.z - n * k, r: r * k, topY, baseY: 0 }));
  runtime.satBuildings = { queryColumns: (x, z, r, limit, surfaces, bottom = -Infinity) => columns.filter((c) => c.topY >= bottom && Math.hypot(c.x - x, c.z - z) < r + c.r) };
  Object.assign(flight, { heading, pitch: 0, bank: 0, speed: speed ?? flight.cfg.speeds.cruise, latDeg: lat, renderPos: { x: 0, y: 0, z: 0 }, renderAtt: { heading, pitch: 0, bank: 0 }, groundElev: land(0, 0) });
  const { spanM: width, heightM: height, lengthM: length } = aircraftFacts(id);
  const size = { width, height, length };
  registerCameraModel(flight, size);
  setTrueScaleK(k);
  const camera = new PerspectiveCamera(55, 32 / 9, 1, 1e6);
  installTrueScaleCamera(camera);
  const input = new InputController();
  const chase = new ChaseCamera();
  const crash = new CrashSystem();
  Object.assign(runtime, { camera, crashSys: crash, simHold: createSimHold(), pilot: new PilotCamera(id), traffic: { shiftSec: 0, items: [] } });
  runtime.director = createCameraDirector(runtime);
  const engine = { worldToGeo: (p) => ({ x: p.x, y: p.z }), getElevationAt: (x, z) => sim.terrain(x, z) };
  const service = (runtime.finishFlight = createFlightService({ runtime, flight, input, operations, autopilot: { mode: 'off', disengage() {} }, chase, engine }));
  const store = { screen: 'flight', phase: 'flying', cameraMode: 'chase', warpEpoch: 0, f35PilotSeat: false, aircraftId: id };
  const anchor = new Vector3(from.x, 0, from.z);
  const seen = { hits: [], least: Infinity, steps: 0, n: [9, -9], spin: 0, k };
  const was = camera.quaternion.clone();
  const r = {
    sim, flight, runtime, service, camera, store, seen, s: runtime.flightState,
    frame(command = {}, dt = 1 / 60) {
      clock += dt * 1000;
      const held = runtime.simHold.any();
      const cmd = { freeLook: input.freeLook, turn: 0, pitch: 0, roll: 0, brake: 0, speedPreset: 'cruise', ...command };
      service.input(cmd, { dt, paused: held, controlsBlocked: held, flyState: store });
      const checks = !held;
      if (checks) crash.beginStep(flight, k, size);
      if (!held) sim.frame(cmd, dt);
      service.frame(dt, { paused: held, worldHeld: false, apCmd: null, flyState: store });
      const hit = crash.update(held ? 0 : dt, { enabled: checks, terrain: true, flight, size, sampleGround: sim.terrain, satellite: true, satBuildings: runtime.satBuildings, mercK: k });
      if (hit) {
        seen.hits.push({ t: r.s.t, kind: hit.kind });
        service.impact(hit);
      }
      camera.position.add(anchor);
      if (cameraOwner(runtime, store, {}) === 'director') runtime.director.update(dt, renderView(flight), camera, { cmd, k, chase });
      else chase.update(dt, renderView(flight), camera, input.freeLook, k, null, held);
      camera.position.sub(anchor);
      service.view(camera, anchor, store);
      const { s } = r;
      if (s.mode === 'free') {
        const agl = flight.pos.y - sim.terrain(flight.pos.x, flight.pos.z);
        seen.least = Math.min(seen.least, agl);
        seen.n = [Math.min(seen.n[0], s.n), Math.max(seen.n[1], s.n)];
        if (s.view.cut === seen.cut) seen.spin = Math.max(seen.spin, (was.angleTo(camera.quaternion) * D) / dt);
        seen.cut = s.view.cut;
        was.copy(camera.quaternion);
      }
      if (log && seen.steps++ % 30 === 0) console.log(`${s.t.toFixed(1)} ${s.mode} north ${((from.z - flight.pos.z) / k).toFixed(0)} east ${((flight.pos.x - from.x) / k).toFixed(0)} y ${flight.pos.y.toFixed(0)} agl ${(flight.pos.y - sim.terrain(flight.pos.x, flight.pos.z)).toFixed(0)} ${(s.tas * 1.944).toFixed(0)} kt path ${(s.gamma * D).toFixed(1)} bank ${(s.bank * D).toFixed(0)} n ${s.n.toFixed(1)} danger ${s.danger.toFixed(2)} stick ${s.stick.x.toFixed(1)}`);
      return r;
    },
    run(sec, cmd) {
      for (let i = 0; i < sec * 60; i++) r.frame(typeof cmd === 'function' ? cmd(r.s.t) : cmd);
      return r;
    },
  };
  crash.armT = 9;
  return r;
}

const ramp = (n, from, to, a, b) => a + (b - a) * Math.min(1, Math.max(0, (n - from) / (to - from)));
/** The Grand Canyon as the film of Christmas morning met it: level at 2,295 m, a wall of 45 degrees up to 2,480 m five kilometres off. */
const rim = (n) => ramp(n, 4600, 5400, 1700, 2480);
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const part = (name, f) => { if (!only || name.includes(only)) f(name); };

part('rim', () => {
  for (const [name, cmd] of [['hands off', {}], ['with the burner lit', { boost: true }]]) {
    const r = over('fighter', { land: rim, y: 2295 }).run(40, cmd);
    const after = r.flight.pos.y - 2480;
    check(`the fighter meets the canyon's rim, ${name}: over it and level again, softly`, !r.seen.hits.length && r.seen.least > 12 && after < 160 && Math.abs(r.s.gamma) < 0.03 && r.seen.n[1] < 5 && r.seen.n[0] > -1.2 && r.seen.spin < 40,
      `${r.seen.hits.length} impacts, ${r.seen.least.toFixed(0)} m at the least, ${after.toFixed(0)} m over the plateau, ${r.seen.n.map((n) => n.toFixed(1)).join(' to ')} g, the view turns ${r.seen.spin.toFixed(0)} deg/s`);
  }
});

part('flat', () => {
  const r = over('fighter', { land: (n) => 6 * Math.sin(n / 300), y: 60 }).run(30, {});
  check('thirty metres over rolling fields it stays where it is', Math.abs(r.flight.pos.y - 60) < 12 && !r.seen.hits.length, `${r.flight.pos.y.toFixed(0)} m`);
});

part('heavy', () => {
  // A valley 6 km wide that ends in a wall 1,400 m higher than the aircraft: nothing with passengers climbs that.
  const head = (n, e) => Math.max(ramp(n, 7000, 9500, 900, 3300), ramp(Math.abs(e), 3000, 5000, 900, 2600));
  for (const id of (process.argv.find((a) => a.startsWith('--id='))?.slice(5) ?? 'airliner,cargo,bizjet,prop,warbird-prop,fighter').split(',')) {
    const r = over(id, { land: head, y: 1900 }).run(150, {});
    check(`the head of a valley, hands off, ${id}: over it or round`, !r.seen.hits.length && r.seen.least > 10, `${r.seen.hits.length} impacts, ${r.seen.least.toFixed(0)} m at the least, now ${((at.z - r.flight.pos.z) / r.seen.k).toFixed(0)} m north at ${r.flight.pos.y.toFixed(0)} m, heading ${(r.s.heading * D).toFixed(0)}`);
  }
});

part('towers', () => {
  const town = [[3000, 0, 40, 440], [3400, 60, 45, 380], [2600, -300, 50, 300], [2300, 10, 30, 260]];
  for (const id of ['fighter', 'airliner']) {
    const r = over(id, { towers: town, y: 300 }).run(30, {});
    check(`a tower of 440 m in the way of the ${id} at 300 m`, !r.seen.hits.length, `${r.seen.hits.length} impacts, now at ${r.flight.pos.y.toFixed(0)} m, ${r.seen.n.map((n) => n.toFixed(1)).join(' to ')} g`);
  }
});

part('street', () => {
  // An avenue: two rows of towers, their walls ten metres from the wingtips. Whoever lets go in it stays in it.
  const rows = Array.from({ length: 60 }, (_, i) => [300 + 40 * i, (i % 2 ? 1 : -1) * 39, 20, 240]);
  const r = over('fighter', { towers: rows, y: 110 }).run(12, {});
  check('hands off between two rows of towers it keeps to the street', !r.seen.hits.length && Math.abs(r.flight.pos.y - 110) < 6, `${r.seen.hits.length} impacts, ${r.flight.pos.y.toFixed(0)} m`);
});

part('again', () => {
  // Somebody who holds the stick forward whatever happens, and lets go after the third impact.
  const r = over('fighter', { y: 900 });
  const from = [];
  r.run(6, {});
  for (let i = 0; i < 60 * 80; i++) {
    const active = r.runtime.simHold.any();
    r.frame(r.seen.hits.length < 3 ? { pitch: -1 } : {});
    if (active && !r.runtime.simHold.any()) from.push(r.seen.hits.at(-1).t - r.s.t);
  }
  check('who dives into the ground again gets more room each time', from.length === 3 && Math.abs(from[0] - 5) < 0.1 && from[1] > from[0] && from[2] >= from[1] - 0.1, from.map((s) => s.toFixed(1)).join(', ') + ' s back');
  check('and whoever then lets go flies on by himself', r.seen.hits.length === 3 && Math.abs(r.s.gamma) < 0.05 && r.flight.pos.y > 30, `${r.seen.hits.length} impacts, ${r.flight.pos.y.toFixed(0)} m, path ${(r.s.gamma * D).toFixed(1)}`);
});

part('wall', () => {
  // He flies at the wall himself until it is too late, and is given the aircraft back five seconds earlier with his hands in his lap.
  const r = over('fighter', { land: rim, y: 2200 });
  r.run(60, () => (r.seen.hits.length ? {} : { turn: 0.06 }));
  check('one impact with the canyon wall is one: the aircraft gets itself out', r.seen.hits.length === 1 && r.seen.n[1] < 11, `${r.seen.hits.length} impacts, ${r.seen.n[1].toFixed(1)} g at the most, ${r.flight.pos.y.toFixed(0)} m`);
});
part('height', () => {
  // A valley floor, and a kilometre ahead a mountain. An airliner needs six seconds to bend its path: it had never a way out, and five seconds back are none.
  const mountain = (n) => ramp(n, 700, 3200, 900, 2600);
  for (const id of ['airliner', 'c17']) {
    const r = over(id, { land: mountain, y: 1060 }).run(60, {});
    const { least, hits } = r.seen;
    check(`who has no room behind him is given height: the ${id} below a mountain`, hits.length === 1 && r.flight.pos.y > 2600 && Math.abs(r.s.gamma) < 0.1, `${hits.length} impacts, ${least.toFixed(0)} m at the least, now at ${r.flight.pos.y.toFixed(0)} m`);
  }
  // A fighter that flies at the wall itself has a way out five seconds before it, and is given no more than those.
  const r = over('fighter', { land: rim, y: 2200 });
  let after = null;
  r.run(34, () => { if (r.seen.hits.length && r.s.mode === 'free') after ??= r.flight.pos.y; return { turn: 0.06 }; });
  check('and nobody who can climb out by himself is', Math.abs(after - 2200) < 5, `given back at ${after?.toFixed(0)} m`);
});
if (!only) process.exit();
