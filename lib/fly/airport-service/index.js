/**
 * GATE TO GATE — runtime.airports, the one airport service
 * (contracts.js AirportService). FlyScene creates it next to the operations
 * object and calls update() at useFrame priority −40.
 *
 * RUNWAY_FLIGHT warms one shared dataset here. AirportAreas owns its terrain
 * lifetime, and gate-to-gate-runtime installs its live surface provider.
 * With the preview off this still answers from the authored registry.
 */
import { findAirportSurface } from '../operations-airports.js';
import { loadAirfieldFeatures } from '../airfield/airfield-data.js';
import { runwayFlightOn } from '../runway-flight.js';
import { opsAirfieldOn } from '../ops-flags.js';

const NONE = Object.freeze({ phase: 'none', progress: 0, hasOsm: false, hasGate: false, error: null });
const EMPTY = Object.freeze([]);

export function createAirportService(runtime) {
  const listeners = new Set();
  let warm = null;
  const service = {
    /** OPS_AIRFIELD on for the current map style. Read per call (pins and ?flags= win). */
    get enabled() {
      return opsAirfieldOn();
    },
    runtime,
    update() {},
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    snapshot: () => EMPTY,
    area: () => null,
    prefetch(ident) {
      if (!runwayFlightOn() || !ident) return Promise.resolve(NONE);
      if (warm?.ident === ident) return warm.promise;
      warm?.controller.abort();
      const controller = new AbortController();
      const entry = {ident,controller,state:{...NONE,phase:'loading'}};
      warm = entry;
      entry.promise = loadAirfieldFeatures({ident},{signal:controller.signal})
        .then(data => (entry.state = {...NONE,phase:'ready',progress:1,hasOsm:!!data.tiles.loaded}))
        .catch(error => (entry.state = {...NONE,phase:'error',error:String(error)}));
      return entry.promise;
    },
    prefetchState: ident => warm?.ident===ident ? warm.state : NONE,
    surfaceAt: (x, z) => findAirportSurface(x, z),
    groundAt: () => null,
    departureOptions: () => EMPTY,
    gateFor: () => null,
    gateOptions: () => EMPTY,
    stands: () => EMPTY,
    planDeparture: () => null,
    planArrival: () => null,
    setActiveRoute() {},
    routeState: null,
    papiState: () => null,
    towerPoint: () => null,
    diagram: () => null,
    debugVisible() {},
    dispose() {
      warm?.controller.abort();
      listeners.clear();
    },
  };
  return service;
}
