/** A flight in node: the real model, service, cameras and input, in the order of a frame of FlyScene, over ground and towers given as functions. */
import { register } from 'node:module';

register('../../_node-resolve.mjs', import.meta.url);
// The switches are read once, at import: this is a desktop browser with nothing saved.
const saved = new Map();
globalThis.localStorage ??= { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)), removeItem: (k) => saved.delete(k) };
globalThis.window ??= { __flyFinishUsOverride: { open: false } /* here the paints that medals win have to be won (FINISH_US.open is for now) */, location: { search: '' }, matchMedia: () => ({ matches: false, addEventListener() {} }), localStorage: globalThis.localStorage, addEventListener() {} };

export const imp = (p) => import(`../../../lib/fly/${p}`);
const { PerspectiveCamera, Vector3 } = await import('three');
const { FlightModel } = await imp('flight-model.js');
const { resolveAircraft } = await imp('player-aircraft.js');
const { ChaseCamera } = await imp('chase-camera.js');
const { PilotCamera } = await imp('pilot-camera.js');
const { createCameraDirector } = await imp('camera-director.js');
const { cameraOwner } = await imp('camera-mode.js');
const { InputController } = await imp('input-controller.js');
const { registerCameraModel } = await imp('camera-framing.js');
const { renderView } = await imp('render-view.js');
const { createSimHold } = await imp('sim-hold.js');
const { mercatorScale } = await imp('coords.js');
const { installTrueScaleCamera, setTrueScaleK } = await imp('true-scale.js');
const { createFlightService } = await imp('finish/flight/service.js');
const { aircraftFacts } = await imp('finish/aircraft/manifest.js');

export const stick = (o) => ({ turn: 0, pitch: 0, roll: 0, brake: 0, speedPreset: 'cruise', boost: false, ...o });

/** ground(x, z): height in m; towers: columns { x, z, r, topY, baseY } in scene units, as CITY's queryColumns gives them. */
export function createStage({ id = 'fighter', aspect = 32 / 9, y = 900, lat = 47, ground = () => 0, towers = [], sun = [0.5, 0.3, 0.8] } = {}) {
  const flight = new FlightModel(resolveAircraft(id).cfg);
  flight.pos.set(8e6, y, -5e6);
  flight.latDeg = lat;
  Object.assign(flight, { renderPos: { x: 0, y: 0, z: 0 }, renderAtt: { heading: 0, pitch: 0, bank: 0 } }); // FlyScene's, plain
  flight.groundElev = ground(flight.pos.x, flight.pos.z);
  const { spanM: width, heightM: height, lengthM: length } = aircraftFacts(id);
  registerCameraModel(flight, { width, height, length });
  const k = mercatorScale(lat);
  setTrueScaleK(k);
  const anchor = new Vector3(8e6, 0, -5e6);
  const camera = new PerspectiveCamera(55, aspect, 1, 1e6);
  installTrueScaleCamera(camera);
  const input = new InputController();
  const autopilot = { mode: 'off', disengage() { this.mode = 'off'; } };
  const chase = new ChaseCamera();
  const runtime = {
    camera, simHold: createSimHold(), pilot: new PilotCamera(id), traffic: { shiftSec: 0 }, sky: { light: { sunDir: sun, moonDir: [0, 1, 0] }, air: null },
    satBuildings: { queryColumns: (x, z, r) => towers.filter((c) => Math.hypot(c.x - x, c.z - z) < r + c.r) },
  };
  runtime.pilot.setInteriorReady(true);
  runtime.director = createCameraDirector(runtime);
  const engine = { worldToGeo: (p) => ({ x: p.x, y: p.z }), getElevationAt: (x, z) => ground(x, z) };
  const service = createFlightService({ runtime, flight, input, operations: {}, autopilot, chase, engine });
  runtime.finishFlight = service;
  const store = { screen: 'flight', phase: 'flying', cameraMode: 'chase', warpEpoch: 0, f35PilotSeat: false, aircraftId: id, selectF35View(on) { this.f35PilotSeat = on; } };
  const stage = {
    flight, chase, camera, anchor, runtime, store, input, service, k, s: runtime.flightState, hit: null,
    frame(dt, command) {
      const paused = runtime.simHold.any();
      if (paused) input.neutralize();
      const cmd = { ...input.read(true), ...stick(command) };
      service.input(cmd, { dt, paused, controlsBlocked: paused, flyState: store });
      if (!paused) flight.step(dt, cmd, false);
      flight.groundElev = ground(flight.pos.x, flight.pos.z);
      service.frame(dt, { paused, worldHeld: false, apCmd: null, flyState: store });
      if (this.hit) {
        this.handled = service.impact(this.hit);
        this.hit = null;
      }
      camera.position.add(anchor);
      const { pilot } = runtime;
      const owner = cameraOwner(runtime, store, {});
      const seated = owner === 'pilot' && pilot.ready;
      if (pilot.active !== seated) {
        pilot.reset();
        if (!seated) chase.snap();
      }
      pilot.active = runtime.pilotView = seated;
      if (owner === 'director') runtime.director.update(dt, renderView(flight), camera, { cmd, k, chase });
      else if (seated) pilot.update(dt, flight, camera, input, k, cmd);
      else chase.update(dt, renderView(flight), camera, input.freeLook, k, null, paused);
      camera.position.sub(anchor);
      service.view(camera, anchor, store);
      this.owner = owner;
    },
    /** cmd: a stick, or a function of the seconds since the start. */
    run(sec, cmd, each, hz = 60) {
      for (let i = 0; i < Math.round(sec * hz); i++) {
        this.frame(1 / hz, typeof cmd === 'function' ? cmd(i / hz) : cmd);
        each?.(this.s, i / hz);
      }
      return this;
    },
    press(key) {
      input.press(key);
      return this;
    },
  };
  return stage;
}
