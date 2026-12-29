/** The game's own flight, runway and air code over a made-up Earth, for node: a desktop browser with nothing saved, JFK from the catalogue, a wind. */
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

register('../_node-resolve.mjs', import.meta.url);
const saved = new Map();
globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)), removeItem: (k) => saved.delete(k) };
globalThis.window = { __flyFinishUsOverride: { open: false } /* here the paints that medals win have to be won (FINISH_US.open is for now) */, location: { search: '' }, matchMedia: () => ({ matches: false, addEventListener() {} }), localStorage: globalThis.localStorage, addEventListener() {} };

export const imp = (p) => import(`../../lib/fly/${p}`);
export const D = 180 / Math.PI;
const { Vector3 } = await import('three');
const { FlightModel } = await imp('flight-model.js');
const { FlightOperations } = await imp('flight-operations.js');
const { PLAYER_AIRCRAFT, resolveAircraft } = await imp('player-aircraft.js');
const { createWorld } = await imp('finish/physics/service.js');
const { airportFrame, airportPoint, findAirportSurface, projectAirportPoint, registerAirport } = await imp('operations-airports.js');
const { createFlightState, fillMotion } = await imp('finish/flight/state.js');
export const TYPES = PLAYER_AIRCRAFT.map((a) => a.id);

let bad = 0;
export const check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };

const { airports } = JSON.parse(readFileSync(new URL('../../public/data/runways/v1/regions/4-6.json', import.meta.url), 'utf8'));
/** JFK 13R: 3 km of flat concrete by the sea. */
export const RUNWAY = registerAirport(airports.find((a) => a.id === 'KJFK:13R-31L'));
const frame = airportFrame(RUNWAY);
export const COURSE = frame.heading;

/** wind: [across from the left, against] in kt; terrain (x, z) -> m; more: overrides of runtime.sky. */
export function world(id, { wind = [0, 0], terrain = () => 3.5, sky = {}, sun = 0.5 } = {}) {
  const [across, against] = wind.map((v) => v * 0.5144);
  const flight = new FlightModel(resolveAircraft(id).cfg);
  const operations = new FlightOperations();
  operations.phase = 'airborne';
  const R = 6378137;
  const geo = new Vector3();
  const engine = {
    worldToGeo: (p) => geo.set((p.x / R) * D, (2 * Math.atan(Math.exp(-p.z / R)) - Math.PI / 2) * D, p.y),
    getElevationAt(lon, lat) { const p = projectAirportPoint(lon, lat); return findAirportSurface(p.x, p.z)?.height ?? sim.terrain(p.x, p.z); },
  };
  const runtime = { flight, operations, traffic: { items: [] }, sun: { sinEl: sun }, sky: {
    windX: -frame.uz * across - frame.ux * against, windZ: frame.ux * across - frame.uz * against, wetness: 0, cover: 0.3, cloudBaseM: 1400,
    air: { inCloud: 0, rain: 0, snow: 0, turb: 0 }, light: { sunDir: [0, sun, 0] }, ...sky } };
  const world = createWorld({ runtime, flight, operations, engine });
  const state = (runtime.flightState = createFlightState());
  const around = { near: Infinity, nearSide: 0, overWater: false };
  const events = [];
  operations.warp(flight);
  operations.tapEvents((e) => events.push({ ...e, t: sim.t }));
  let n = 0;
  const sim = {
    flight, operations, runtime, world, state, events, terrain, t: 0,
    geoOf: engine.worldToGeo, elevation: engine.getElevationAt, // for whoever builds more of the game round it (_foot-outing.mjs)
    get core() { return flight.dynamics.core; },
    get runway() { return world.referee.site.runway; },
    /** On final: metres before the threshold, on a 3 degree path, gear out. */
    final(out, height = (out + 300) * Math.tan(3 / D)) {
      const p = airportPoint(RUNWAY, (RUNWAY.thresholdA || 0) - out);
      flight.pos.set(p.x, RUNWAY.a.elevation + height + sim.core.wheels.clearance, p.z);
      Object.assign(flight, { heading: COURSE, pitch: -3 / D, bank: 0, speed: flight.dynamics.crew.gear.approach * 1.1 });
      operations.gear = operations.flaps = 1;
      const g = engine.worldToGeo(flight.pos);
      flight.latDeg = g.y;
      flight.groundElev = engine.getElevationAt(g.x, g.y);
      return sim;
    },
    /** One frame, in the order of FlyScene. */
    frame(cmd = {}, dt = 1 / 60) {
      const c = { turn: 0, pitch: 0, roll: 0, brake: 0, speedPreset: 'cruise', boost: false, power: 0, throttleDelta: 0, ...cmd };
      const g = engine.worldToGeo(flight.pos);
      flight.latDeg = g.y;
      if (n++ % 3 === 0) flight.groundElev = engine.getElevationAt(g.x, g.y);
      const lent = operations.grounded || !['airborne', 'approach'].includes(operations.phase); // the floor of FlyScene: under everybody whose contact it does not check
      if (!operations.advance(dt, flight, c, false)) flight.step(dt, c, lent);
      fillMotion(state, flight, dt, { mode: 'free', cmd: c, around, sky: runtime.sky.air, cloud: 0 });
      sim.t += dt;
      return sim;
    },
  };
  return sim;
}
