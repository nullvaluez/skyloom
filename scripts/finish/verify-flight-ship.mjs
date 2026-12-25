/** FINISH_FLIGHT aboard an aircraft carrier: a trap and a catapult shot with PHYSICS' wheels and wires, recorded, replayed and cut into a film. */
import { D, check, imp, world } from './_physics-world.mjs';

const { PerspectiveCamera, Vector3 } = await import('three');
const { Deck, SLOPE } = await imp('finish/physics/deck.js');
const { shipSolid } = await imp('finish/physics/ship/solid.js');
const { registerBuildingLayer } = await imp('building-contact.js');
const { registerCameraModel } = await imp('camera-framing.js');
const { ChaseCamera } = await imp('chase-camera.js');
const { createCameraDirector } = await imp('camera-director.js');
const { cameraOwner } = await imp('camera-mode.js');
const { InputController } = await imp('input-controller.js');
const { PilotCamera } = await imp('pilot-camera.js');
const { renderView } = await imp('render-view.js');
const { createSimHold } = await imp('sim-hold.js');
const { installTrueScaleCamera, setTrueScaleK } = await imp('true-scale.js');
const { aircraftFacts } = await imp('finish/aircraft/manifest.js');
const { createFlightService } = await imp('finish/flight/service.js');
const { createFlightState } = await imp('finish/flight/state.js');
const { SHIP_SHOTS } = await imp('finish/flight/camera/shots.js');

const R = 6378137;
let clock = 1000; // offers and springs run on the wall clock: here a frame is a sixtieth of a second
performance.now = () => clock;
/** The Talon at sea with the whole frame of FlyScene round it: on final `out` m before the ramp or, without it, on the first catapult. fast: m/s, along the strip 30 m to port of it and 25 m over the deck. */
function sea(out, fast = 0) {
  const sim = world('military', { terrain: () => 0 });
  const { flight, runtime, operations } = sim;
  const heading = 1.1;
  Object.assign(runtime.sky, { windX: -Math.sin(heading) * 5, windZ: Math.cos(heading) * 5 });
  runtime.sky.light = { sunDir: new Vector3(-0.7, 0.15, -0.35).normalize().toArray(), moonDir: [0, 1, 0] };
  runtime.waterAt = () => true;
  const deck = (runtime.deck = new Deck({ x: 0, z: -4.9e6, heading, speed: 9, heave: 0.8, pitch: 0.6 / D, roll: 0.9 / D }));
  registerBuildingLayer(runtime, shipSolid(runtime));
  deck.update(30);
  flight.latDeg = (2 * Math.atan(Math.exp(4.9e6 / R)) - Math.PI / 2) * D;
  Object.assign(flight, { renderPos: { x: 0, y: 0, z: 0 }, renderAtt: { heading: 0, pitch: 0, bank: 0 }, groundElev: 0 });
  const { spanM: width, heightM: height, lengthM: length } = aircraftFacts('military');
  registerCameraModel(flight, { width, height, length });
  setTrueScaleK(deck.k);
  const { strip, aim } = deck.plan;
  const { core } = sim;
  if (out) {
    const [x, z] = Deck.beside(strip, -out, fast ? -30 : 0);
    flight.pos.set(deck.pos.x + (-x * deck.ahead.z - z * deck.ahead.x) * deck.k, deck.plan.height + (fast ? 25 : (out + aim) * Math.tan(SLOPE / D)) + core.wheels.clearance, deck.pos.z + (x * deck.ahead.x - z * deck.ahead.z) * deck.k);
    Object.assign(flight, { heading: deck.heading - strip.turn, pitch: 0, bank: 0, speed: fast || flight.dynamics.crew.gear.approach * 1.3 });
  } else {
    deck.spot(flight, core.wheels);
    sim.world.ground.update(flight, core, 0);
    core.wheels.ground = sim.world.ground;
    flight.dynamics.seed(flight);
    core.wheels.stand(core, flight.heading, 0);
    flight.pos.y = core.pos.y;
    flight.dynamics.publish(flight, 1);
  }
  const camera = new PerspectiveCamera(55, 16 / 9, 1, 1e6);
  installTrueScaleCamera(camera);
  const input = new InputController();
  const chase = new ChaseCamera();
  Object.assign(runtime, { camera, simHold: createSimHold(), pilot: new PilotCamera('military'), traffic: { shiftSec: 0, items: [] } });
  runtime.director = createCameraDirector(runtime);
  const engine = { worldToGeo: (p) => ({ x: p.x, y: p.z }), getElevationAt: () => 0 };
  const service = (runtime.finishFlight = createFlightService({ runtime, flight, input, operations, autopilot: { mode: 'off', disengage() {} }, chase, engine }));
  const store = { screen: 'flight', phase: 'flying', cameraMode: 'chase', warpEpoch: 0, f35PilotSeat: false, aircraftId: 'military' };
  const anchor = new Vector3(0, 0, -4.9e6);
  return {
    sim, deck, runtime, service, camera, s: runtime.flightState, eye: () => camera.position.clone().add(anchor),
    /** A key, as the pilot presses it. */
    press(key) {
      input.press(key);
      service.input({ freeLook: input.freeLook, turn: 0, pitch: 0, roll: 0 }, { paused: false, controlsBlocked: false, flyState: store });
    },
    frame(cmd) {
      clock += 1000 / 60;
      const held = runtime.simHold.any();
      if (!held) sim.frame(cmd);
      service.frame(1 / 60, { paused: held, worldHeld: false, apCmd: null, flyState: store });
      camera.position.add(anchor);
      if (cameraOwner(runtime, store, {}) === 'director') runtime.director.update(1 / 60, renderView(flight), camera, { cmd: { freeLook: input.freeLook }, k: deck.k, chase });
      else chase.update(1 / 60, renderView(flight), camera, input.freeLook, deck.k, null, held);
      camera.position.sub(anchor);
      service.view(camera, anchor, store);
    },
  };
}
const local = new Vector3();
/** A scene position in the axes of the deck, m. */
const onDeck = (deck, p) => local.set((p.x - deck.pos.x) / deck.k, p.y - deck.pos.y, (p.z - deck.pos.z) / deck.k).applyQuaternion(deck.q.clone().invert());

// ---- a trap ----
{
  const r = sea(3000);
  const seen = [];
  const said = [];
  r.runtime.prompts = { push: (p) => said.push({ ...p, reel: r.runtime.replay.offer?.reel }), drop() {} };
  let stood = 0;
  let trap = null;
  for (let i = 0; i < 60 * 110 && stood < 14; i++) {
    r.frame({ speedPreset: 'slow' });
    trap ??= r.s.events.find((e) => e.type === 'trap') && r.s.t;
    seen.push({ t: r.s.t, sail: r.deck.t, wire: r.s.deck.wire, out: r.s.deck.out, hook: r.s.deck.hook });
    if (r.sim.core.wheels.touching && r.sim.core.wheels.rolls < 0.5) stood += 1 / 60;
  }
  const offer = said.find((p) => p.id === 'gift');
  check('on the deck that sails it is offered as a film, a second after it stands', /^Wire [1-4], as a film$/.test(offer?.text) && offer.reel === true, offer?.text ?? JSON.stringify(said));
  r.press('r');
  check('and R opens it: the wheels stand, whatever the wind says', r.runtime.replay.state === 'loading' && !!r.runtime.replay, r.runtime.replay.state);
  r.frame({});
  r.runtime.replay.close();
  r.frame({ speedPreset: 'slow' });
  const { recording } = r.service;
  const m = createFlightState();
  let late = 0;
  let wrong = 0;
  for (const f of seen.slice(2, -2)) {
    late = Math.max(late, Math.abs(r.deck.t + f.t - r.s.t - f.sail));
    recording.read(f.t, m);
    if (Math.abs(f.t - trap) > 0.05 && (m.deck.wire !== f.wire || Math.abs(m.deck.out - f.out) > 0.5 || Math.abs(m.deck.hook - f.hook) > 0.05)) wrong++;
  }
  const wires = new Set();
  for (let t = trap - 1; t < recording.t1; t += 0.004) {
    recording.read(t, m);
    wires.add(m.deck.wire);
  }
  check('the recording knows where the ship was and what her wire and the hook did', trap && late < 0.01 && wrong < 12 && wires.size === 2, `${[...wires].join(' ')}, ${(late * 1000).toFixed(1)} ms, ${wrong} of ${seen.length} moments`);

  const { replay } = r.runtime;
  const now = r.deck.t;
  const live = r.s.t;
  replay.open({ reel: true });
  let guard = 0;
  while (replay.state !== 'playing' && guard++ < 900) r.frame({});
  const shots = replay.shots.map((q) => q.id);
  const hero = replay.reel.parts.findIndex((p) => p.curve);
  check('the short film of a trap: its slow moment is filmed at the wires, it ends with the ship at sea', shots[hero] === 'wire' && shots.at(-1) === 'beam' && Math.abs(replay.reel.parts[hero].pass - trap) < 0.2, shots.join(', '));
  let away = 0;
  let low = Infinity;
  let off = 0;
  let sunk = 0;
  let slip = 0;
  let was = null;
  let largest = 0;
  while (replay.state === 'playing') {
    r.frame({});
    const at = onDeck(r.deck, r.eye());
    away = Math.max(away, Math.abs(r.deck.t - (now + r.s.t - live)));
    if (r.deck.holds(at) && at.y < 0.3) sunk++;
    if (r.s.view.id !== 'wire') { was = null; continue; }
    low = Math.min(low, at.y);
    if (was) slip = Math.max(slip, at.distanceTo(was));
    was = at.clone();
    const { box } = r.s.view;
    off = Math.max(off, Math.abs(box.x) + box.halfW, Math.abs(box.y) + box.halfH);
    largest = Math.max(largest, box.halfW);
  }
  check('in the film the ship lies where she lay', away < 1e-6, `${away} s`);
  check('no camera is inside the hull', sunk === 0, `${sunk} frames`);
  check('the one at the wires stands on the deck, sails with it, and holds all of the aircraft until it fills half the picture', low > 0.8 && low < 1.2 && slip < 0.02 && off < 1.78 && largest > 0.7, `${low.toFixed(2)} m over it, ${(slip * 100).toFixed(1)} cm a frame, out to ${off.toFixed(2)} half heights, at most ${largest.toFixed(2)} to a side`);
  check('its words tell of the wire', /Wire [1-4]/.test(replay.words?.text ?? '') && !/from the wall/.test(replay.words.text), replay.words?.text);
  replay.close();
  r.frame({ speedPreset: 'slow' });
  check('closing gives the live ship back', Math.abs(r.deck.t - now) < 0.1, `${(r.deck.t - now).toFixed(3)} s`);

  replay.open({ from: trap - 10 });
  for (guard = 0; replay.state !== 'playing' && guard < 900; guard++) r.frame({});
  const film = replay.shots.map((q) => `${q.id} ${(q.from - trap).toFixed(1)}`);
  check('the whole replay slows down for the trap and shows it from the ship', replay.shots.some((q, i) => ['wire', 'island'].includes(q.id) && q.from < trap - 1 && (replay.shots[i + 1]?.from ?? 99) > trap + 1), film.join(', '));
  replay.close();
}
// ---- a shot ----
{
  const r = sea();
  let shot = null;
  for (let i = 0; i < 60 * 16; i++) {
    const t = i / 60;
    r.frame(t < 3 ? {} : { speedPreset: 'boost', boost: true, pitch: r.s.agl > 25 && r.s.agl < 60 ? 0.3 : 0 });
    shot ??= r.s.events.find((e) => e.type === 'shot') && r.s.t;
  }
  const { replay } = r.runtime;
  replay.open({ from: 0 });
  for (let i = 0; i < 900 && replay.state !== 'playing'; i++) r.frame({});
  replay.pause();
  const seen = new Set();
  let near = Infinity;
  for (const id of SHIP_SHOTS) {
    replay.setShot(id);
    for (let i = 0; i < 300; i++) r.frame({});
    replay.shots.forEach((q) => seen.add(q.id));
    if (id !== 'bow') continue;
    replay.seek(shot - 0.5);
    replay.play();
    while (replay.state === 'playing' && replay.t < shot + 4) {
      r.frame({});
      if (r.s.view.id === 'bow') near = Math.min(near, r.s.view.eye.length() - 0.5 * aircraftFacts('military').spanM);
    }
    replay.pause();
  }
  check('a shot from the catapult is seen from her bow and from her island', shot && seen.has('bow') && seen.has('island'), [...seen].join(' '));
  check('and it goes by the lens with room for the wing', near > 3 && near < 12, `${near.toFixed(1)} m`);
  replay.close();
}
// ---- somebody buzzes the tower ----
{
  const r = sea(2500, 230);
  for (let i = 0; i < 60 * 26; i++) {
    const t = i / 60;
    r.frame({ speedPreset: 'cruise', boost: t > 6 && t < 16, turn: t > 14 && t < 20 ? 1 : 0, pitch: t > 14 && t < 20 ? 0.6 : 0 });
  }
  const { replay } = r.runtime;
  replay.open({ from: 0 });
  for (let i = 0; i < 900 && replay.state !== 'playing'; i++) r.frame({});
  let past = 0;
  let slow = 0;
  const v = new Vector3();
  while (replay.state === 'playing') {
    r.frame({});
    if (r.s.view.id !== 'flyby') continue;
    slow = Math.max(slow, 1 / 60 / Math.max(1e-4, r.s.dt));
    // The island in the picture, behind the aircraft.
    v.set(29, 12, 31).applyQuaternion(r.deck.q);
    v.set(r.deck.pos.x + v.x * r.deck.k - r.eye().x, r.deck.pos.y + v.y - r.eye().y, r.deck.pos.z + v.z * r.deck.k - r.eye().z).add(r.camera.position).project(r.camera);
    if (v.z < 1 && Math.abs(v.x) < 0.9 && Math.abs(v.y) < 0.9) past++;
  }
  check('a fast pass by the ship is seen slowly, with her island behind the aircraft', past > 15 && slow > 2.5, `${past} frames, ${slow.toFixed(1)} times slower, ${replay.shots.map((q) => q.id).join(', ')}`);
}
