/** The first seconds of a flight with nobody at the stick: "Fly now" from the title, a jump, and the launch out of the hall keep the height the place was found at. */
import { EventDispatcher, PerspectiveCamera, Vector3 } from 'three';
import { D, TYPES, check, imp, world } from './_physics-world.mjs';

const { clearView } = await imp('finish/game/clear-view.js');

/** Hands off for `sec` from height y: how far it got from there. */
const alone = (s, y, sec) => {
  let far = 0;
  for (let i = 0; i < sec * 60; i++) { s.frame(); far = Math.max(far, Math.abs(s.flight.pos.y - y)); }
  return Number.isFinite(far) ? far : Infinity;
};
{
  // "Fly now" over a valley with walls of 900 m: the place is written down for 2,850 m, the title has flown on at 2,661, under the clouds, at 90 m/s with 24 kt from behind.
  const flyNow = (id) => {
    const s = world(id, { terrain: (x, z) => 1400 + 900 / (1 + Math.exp((Math.abs(z - 700) - 750) / 60)) });
    const { flight, operations } = s;
    const heading = 76 / D;
    Object.assign(s.runtime.sky, { windX: 12 * Math.sin(heading), windZ: -12 * Math.cos(heading) });
    flight.pos.set(0, 2850, 0);
    flight.groundElev = s.terrain(0, 0);
    flight.armWarpTrim(2850);
    flight.setKinematic({ pos: new Vector3(0, 2661, 0), heading, bank: 0.26, speed: 90 });
    operations.warp(flight);
    return alone(s, 2661, 30);
  };
  const far = TYPES.filter((id) => id !== 'glider').map(flyNow);
  check('"Fly now", hands off, rising air over cliffs: all twelve with an engine keep the height the title left them at, within 30 m', far.every((m) => m < 30), `farthest ${Math.max(...far).toFixed(0)} m, the Vector ${far[0].toFixed(0)}`);

  // A jump asks for 800 m above the sea, and Denver lies at 1,609.
  const jump = (id) => {
    const s = world(id, { terrain: () => 1609 });
    s.flight.pos.set(0, 800, 0);
    s.flight.armWarpTrim(800);
    return alone(s, 1609 + 450, 15);
  };
  const off = ['fighter', 'prop', 'cargo'].map(jump);
  const seen = (wish) => clearView({ engine: { getElevationAt: () => 1609 } }, { x: 0, z: 0, wish }).y;
  check('a jump written down for the sea begins 450 m over the land, behind the curtain already, and stays there', off.every((m) => m < 30) && seen(800) === 2059 && seen(1700) === 1700, off.map((m) => `${m.toFixed(0)} m`).join(', '));
}
{
  // Yosemite is written down for 2,850 m and tonight's deck begins at 2,743: the title flies below it, and the game's own runtime lets the aircraft out of the hall.
  const { useFlyStore } = await import('../../stores/fly-store.js');
  const { FlightModel } = await imp('flight-model.js');
  const { FlightOperations } = await imp('flight-operations.js');
  const { resolveAircraft } = await imp('player-aircraft.js');
  const { projectAirportPoint } = await imp('operations-airports.js');
  const { destinationById } = await imp('destinations.js');
  const { StageCamera } = await imp('finish/screens/stage-camera.js');
  const { connectFlightOperations } = await imp('operations-runtime.js');
  const dest = destinationById('yosemite');
  const out = async (base, staged, own) => { // own: a seat of its own for the title, low and a few kilometres aside
    const scene = (lon, lat, y) => { const p = projectAirportPoint(lon, lat); return new Vector3(p.x, y, p.z); };
    const engine = { object: null, map: new EventDispatcher(), _anchor: new Vector3(), geoToWorld: scene, getElevationAt: () => dest.groundM, notifyWarp() {},
      worldToGeo: (v) => new Vector3((v.x / 6378137) * D, (2 * Math.atan(Math.exp(-v.z / 6378137)) - Math.PI / 2) * D, v.y) };
    const flight = new FlightModel(resolveAircraft('fighter').cfg);
    const camera = new PerspectiveCamera(50, 16 / 9);
    const cloudAt = (x, y) => (y > base && y < base + 900 ? 1 : 0);
    const runtime = { engine, camera, flight, simHold: { add() {}, remove() {}, set() {} }, worldLoading: false, worldReadiness: { ready: true }, origin: { anchor: new Vector3() }, sky: { cloudBaseM: base, cloudTopM: base + 900, cover: 0.85, light: { sunDir: [0.3, 0.4, 0.5] }, cloudAt } };
    const off = connectFlightOperations({ runtime, flight, engine, operations: new FlightOperations(), input: { neutralize() {} }, autopilot: { disengage() {} }, chase: { snap() {} }, rebase() {}, crashSys: { disarm() {} }, crashRef: { current: {} } });
    useFlyStore.setState({ screen: 'title', spawn: { dest: { ...dest, title: { ...dest.title, ...own } } }, aircraftId: 'fighter' });
    flight.pos.copy(scene(dest.lon, dest.lat, dest.altM));
    flight.groundElev = dest.groundM;
    const title = (runtime.titleCam = new StageCamera(runtime, () => dest.groundM));
    title.set('title');
    // Under tonight's clouds behind the curtain, which asks twice a second; then the rails.
    window.__flyBoot = { pct: 50 };
    await new Promise((done) => { setTimeout(done, Math.max(0, 520 - performance.now())); });
    title.title(1 / 60, flight, camera, 1.26, dest.groundM);
    window.__flyBoot = { pct: 100 };
    for (let i = 0; i < 120; i++) title.title(1 / 60, flight, camera, 1.26, dest.groundM);
    const seen = flight.pos.y;
    useFlyStore.setState({ screen: 'hangar' });
    title.home();
    if (staged) flight.pos.y = staged; // GAME's curtain has put it there
    const { warpEpoch } = useFlyStore.getState();
    const gone = runtime.launchSetup({ flightMode: 'free', aircraftId: 'fighter', dest, catapult: 45 });
    off();
    return { seen, y: gone ? flight.pos.y : NaN, curtain: useFlyStore.getState().warpEpoch !== warpEpoch };
  };
  const plain = { altM: undefined, at: undefined, shots: undefined }, seat = { ...plain, altM: 1800, at: [dest.lat + 0.03, dest.lon] };
  const low = await out(2743, 0, plain);
  const away = await out(2743, low.seen, plain);
  const clear = await out(9000, 0, plain);
  const aside = [await out(2743, 0, seat), await out(9000, 0, seat)];
  check('out of the hall it flies under the deck, from the height of the title and without a curtain; under a clear sky from the height written down', [low, away].every((o) => o.y < 2743 && Math.abs(o.y - o.seen) < 1 && !o.curtain) && clear.y === dest.altM && !clear.curtain, `${low.y.toFixed(0)} m, ${away.y.toFixed(0)} m, ${clear.y.toFixed(0)} m`);
  check('and so it does where the title has a seat of its own, lower and 3 km aside', aside.every((o) => !o.curtain && Math.abs(o.seen - 1800) < 30) && Math.abs(aside[0].y - low.y) < 1 && aside[1].y === dest.altM, aside.map((o) => `title ${o.seen.toFixed(0)} m, flight ${o.y.toFixed(0)} m${o.curtain ? ', CURTAIN' : ''}`).join('; '));
}
process.exit();
