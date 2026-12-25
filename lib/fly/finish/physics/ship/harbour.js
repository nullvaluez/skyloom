import { Quaternion, Vector3 } from 'three';
import { useFlyStore } from '@/stores/fly-store';
import { registerBuildingLayer } from '../../../building-contact.js';
import { cinemaEnvironment } from '../../../cinema-frame.js';
import { CARRIER, SLOPE } from '../deck.js';
import { geoOf } from './places.js';
import { createOffers } from './offers.js';
import { createShip } from './ship.js';
import { shipSolid } from './solid.js';
import { createWaters } from './waters.js';

const HOOKED = 1500; // m from the ship its lens, wires and catapults matter
const OWN_HOOK = new Set(['military']); // AIRCRAFT draws it; under the others it hangs from here
const free = () => { const s = useFlyStore.getState(); return s.screen === 'flight' && s.phase === 'flying' && s.cameraMode !== 'photo' && !s.airportWatch && !s.inspectHex; };
const back = new Quaternion();
const tip = new Vector3();
const eye = new Vector3();

/**
 * The ship at sea as the game has it: sails (waters.js), is seen (ship.js), can be hit (solid.js), and shows what the
 * aircraft and the deck do with each other: lens, wire, blast deflector, shuttle. runtime.ship: { ready, caster, water, where, view(m), board(n) }.
 */
export function createHarbour({ gl, parent, runtime, flight }) {
  const waters = createWaters(runtime);
  const release = registerBuildingLayer(runtime, shipSolid(runtime));
  const show = { shields: [0, 0], shuttles: [0, 0], firing: false, shot: -1, air: [0, 13], ball: null, cut: 0, wire: 0, hook: { x: 0, y: 0, z: 0 }, shank: null };
  const root = { x: 0, y: 0, z: 0 };
  let ship = null;
  let boarding = null;
  let fired = 99; // s since the last shot

  /** A place on the aircraft (body axes) in the axes of the deck. */
  function onDeck(deck, core, x, y, z, out) {
    tip.set(x, y, z).applyQuaternion(core.q);
    tip.set(tip.x + (flight.pos.x - deck.pos.x) / deck.k, tip.y + flight.pos.y - deck.pos.y, tip.z + (flight.pos.z - deck.pos.z) / deck.k).applyQuaternion(back.copy(deck.q).invert());
    out.x = tip.x; out.y = tip.y; out.z = tip.z;
    return out;
  }
  function watch(dt, deck) {
    const core = flight.dynamics?.core, board = core?.board, near = !!board && Math.hypot(flight.pos.x - deck.pos.x, flight.pos.z - deck.pos.z) < HOOKED * deck.k, state = runtime.flightState?.deck;
    const film = !!runtime.replay?.taken, shot = near && (film ? state?.shot > 0 : !!board.shot); // a recording knows how far along the slot, not which one
    const cats = deck.plan.cats, cat = !near ? null : film ? (state?.on ? deck.slotAt(flight.pos) : null) : board.deck && core.onWheels > 0 ? (board.shot?.cat ?? deck.catapult(core, board, core.wheels)) : null, n = cats.indexOf(cat);
    fired = shot ? 0 : fired + dt;
    for (const i of [0, 1]) {
      if (i === n) { show.shields[i] = 1; show.shuttles[i] = shot ? state?.shot ?? 0 : 0; } else if (fired > 3) show.shields[i] = 0;
      if (i !== n) show.shuttles[i] = Math.max(0, show.shuttles[i] - 9 * dt); // it comes back at its own pace
    }
    show.firing = n >= 0 && (shot || flight.dynamics.crew.ready > 0.35) || fired < 2.5; // he kneels when the engines give all they have
    show.shot = shot ? n : -1;
    const { windX = 0, windZ = 0 } = runtime.sky ?? {}, x = windX - deck.vel.x, z = windZ - deck.vel.z;
    show.air[0] = -x * deck.ahead.z + z * deck.ahead.x; show.air[1] = -(x * deck.ahead.x + z * deck.ahead.z);
    show.ball = state?.near ? state.ball : null;
    show.wire = near ? state?.wire ?? 0 : 0;
    // The hook: let down in a second and a half about its root in the tail.
    const low = near ? state?.hook ?? 0 : 0, [, hy, hz] = board?.hook ?? [0, 0, 0], ry = -0.9, rz = hz - 1.9;
    if (low > 0.03) onDeck(deck, core, 0, ry + (hy - ry) * low, hz, show.hook);
    show.shank = low > 0.03 && !OWN_HOOK.has(flight.cfg.aircraftId) ? onDeck(deck, core, 0, ry, rz, root) : null;
  }
  /** Holds the aircraft on its catapult until the world round it stands. */
  function hold(dt, deck) {
    const { core, crew } = flight.dynamics ?? {};
    if (!core?.board) { boarding = null; return; }
    if (boarding.cut) { boarding.cut = false; runtime.chaseRig?.snap(); }
    deck.spot(flight, core.wheels, boarding.n);
    flight.groundElev = 0;
    core.gear = core.gearTo = 1;
    crew.gearDown = true;
    flight.world.ground.update(flight, core, 0);
    flight.dynamics.seed(flight);
    core.wheels.stand(core, flight.heading, 0);
    flight.pos.y = core.pos.y;
    flight.dynamics.publish(flight, 1);
    boarding.t = runtime.worldLoading ? 0 : boarding.t + dt;
    if (boarding.t > 0.3) boarding = null;
  }

  const api = runtime.ship = {
    get ready() { return !runtime.deck || !!ship?.ready; },
    get caster() { return ship?.caster ?? null; },
    get water() { return waters.water; },
    /** Where she is now: { name, lat, lon, heading rad, speed m/s }, or null away from her waters. */
    get where() { const { deck } = runtime; return deck ? { name: deck.water.name, ...geoOf(deck.pos.x, deck.pos.z), heading: deck.heading, speed: deck.speed } : null; },
    /** A jump that ends with her ahead, on the slope down to her deck: runtime.warpToGeo(...runtime.ship.view(3000)). */
    view(metres = 3000) {
      const { deck } = runtime;
      if (!deck) return null;
      const way = deck.heading - CARRIER.strip.turn, out = metres * deck.k, { lat, lon } = geoOf(deck.pos.x - Math.sin(way) * out, deck.pos.z + Math.cos(way) * out);
      return [lat, lon, { altM: CARRIER.height + metres * Math.tan((SLOPE * Math.PI) / 180), headingRad: way }];
    },
    /** On catapult n (0 starboard, 1 port), as after a trap: for a start and for another go. Only an aircraft with a hook. */
    board(n = 0) { if (!runtime.deck || !flight.dynamics?.core?.board) return false; boarding = { n, t: 0, cut: true }; return true; },
    /** Behind her once more, on the slope down to her deck. */
    again() { if (!runtime.deck || !flight.dynamics?.core?.board) return false; offers.again(); return true; },
  };
  const off = runtime.arrivals?.expect('ship', () => api.ready, { waitMs: 12000 });
  const restored = () => { ship?.dispose(); ship = null; };
  gl.domElement.addEventListener('webglcontextrestored', restored);
  const offers = createOffers({ runtime, flight, board: api.board, free });
  let lens = null; // the camera of this frame
  const unseen = (deck) => { const { x: ax = 0, z: az = 0 } = runtime.origin?.anchor ?? {}, e = lens.matrixWorld.elements; return (deck.pos.x - ax - e[12]) * e[8] + (deck.pos.z - az - e[14]) * e[10] > 0; }; // behind its back
  return {
    hand: offers.hand,
    update(dt, camera, rows) {
      lens = camera;
      waters.update(dt, flight.pos, unseen);
      const { deck } = runtime;
      if (!deck) { ship?.dispose(); ship = null; return; }
      if (boarding) hold(dt, deck);
      watch(dt, deck);
      offers.update(dt, deck, Math.hypot(flight.pos.x - deck.pos.x, flight.pos.z - deck.pos.z) / deck.k);
      ship ??= createShip({ gl, parent, runtime });
      const anchor = runtime.origin?.anchor ?? { x: 0, z: 0 };
      ship.update(dt, { deck, eye: eye.set(camera.position.x + anchor.x, camera.position.y, camera.position.z + anchor.z), night: cinemaEnvironment.night, wet: runtime.sky?.wetness ?? 0, rows, show });
    },
    dispose() {
      gl.domElement.removeEventListener('webglcontextrestored', restored);
      offers.dispose(); off?.(); release(); ship?.dispose(); waters.dispose();
      if (runtime.ship === api) delete runtime.ship;
    },
  };
}
