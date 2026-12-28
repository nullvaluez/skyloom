/** Whole outings in node: the game's own flight, air and buildings (_physics-world.mjs, _foot-bed.mjs), the service of foot, a camera and a hand that follows a script. In the order of FlyScene. */
import { PerspectiveCamera, Vector3 } from 'three';
import { imp, world } from './_physics-world.mjs';

const { createService } = await imp('finish/foot/service.js'), { createHands } = await imp('finish/foot/hands.js'), { createSimHold } = await imp('sim-hold.js');
const { fillMotion } = await imp('finish/flight/state.js'), { mercatorScale } = await imp('coords.js');

/**
 * place: { x, z } absolute, town: of _foot-bed.mjs or null, land(x, z), water(x, z); at: { agl or alt m, heading, pitch, bank, speed }; aspect. script(o): called before every picture with the outing, may press
 * keys (o.press('j'), o.hold('w')). Answers what every picture was: rows of { t, mode, eye, look, jet, feet, agl }.
 */
export function outing({ id = 'fighter', place, town = null, land = () => 12, water = () => false, at = {}, aspect = 32 / 9, seated = false, fps = 60, sec = 240, script, sky, wind, spoil, on, heard = false, ways = false }) {
  const sim = world(id, { terrain: land, sky, wind }), { flight, runtime, operations } = sim;
  const camera = new PerspectiveCamera(50, aspect, 2.5, 6e5), foot = { on: false, mode: 'seat', seated: () => seated }, hands = createHands({ el: null, doc: null, win: null });
  Object.assign(runtime, {
    engine: { worldToGeo: sim.geoOf, getElevationAt: sim.elevation }, camera, origin: { anchor: { x: place.x, z: place.z } }, simHold: createSimHold(), foot, waterAt: water, satBuildings: town ? { queryColumns: (x, z, r, limit, surfaces, bottom) => town.columns(x, z, r, bottom) } : null,
    autopilot: { mode: at.auto ? 'intercept' : 'off', disengage() { this.mode = 'off'; } }, chaseRig: { seeds: 0, seedFrom() { this.seeds++; }, snap() { this.seeds++; } }, finishFlight: { recording: { clear() {} } }, // and what always exists round a flight, idle, in the shapes it really has:
    airportWatch: { active: false }, stage: { mode: null, heroShown: false }, titleCam: { active: false }, replay: { state: 'off' }, arrival: { veil: 0 }, deck: null, run: { state: 'idle' },
    traffic: { items: [{ hex: 'a1', own: false, flags: 0, opacity: 1, distM: 1200, rx: place.x + 900, ryd: 700, rz: place.z + 500, yaw: 1, fix1: { vE: 90, vN: 60, vUp: 0, t: 0 }, meta: { t: 'A320' } }], frameSec: null },
  });
  const ground = land(place.x, place.z), alt = at.alt ?? ground + (at.agl ?? 600);
  flight.pos.set(place.x, alt, place.z);
  Object.assign(flight, { heading: at.heading ?? 0.6, pitch: at.pitch ?? 0, bank: at.bank ?? 0, speed: at.speed ?? 150 });
  if (at.parks) { flight.pos.y = ground + flight.dynamics.core.wheels.clearance; flight.speed = 0; }
  const service = createService({ runtime, foot, hands, heard, ways }), rows = [], o = { sim, runtime, foot, hands, service, rows, t: 0, flight, press: (k) => hands.say(k), hold: (k, is) => hands.hold(k, is), look: (dx, dy) => { o.mouse = [dx, dy]; }, wheel: (v) => { o.wheeled = v; }, mouse: null, wheeled: 0, ms: { sum: 0, n: 0, most: 0, by: {} } };
  const read = hands.read; hands.read = (...a) => { const h = read(...a); if (o.mouse) { h.dx += o.mouse[0]; h.dy += o.mouse[1]; o.mouse = null; } if (o.wheeled) { h.wheel += o.wheeled; o.wheeled = 0; } return h; };
  let dt = 1 / fps; const chase = new Vector3(), errors = [], error = console.error;
  console.error = (...a) => errors.push(a.map(String).join(' '));
  o.errors = errors;
  try {
    for (let i = 0; i < sec * fps; i++) {
      o.dt = 1 / fps;
      script(o);
      if (o.over) break;
      dt = o.dt;
      spoil?.(o);
      const paused = runtime.simHold.has('foot'), cmd = { turn: 0, pitch: 0, roll: 0, brake: 0, speedPreset: 'cruise', boost: false, power: 0, throttleDelta: 0 };
      const t0 = performance.now(); service.frame(dt, { halted: !!o.halted, cmd }); if (foot.on) { const ms = performance.now() - t0; o.ms.sum += ms; o.ms.n++; o.ms.most = Math.max(o.ms.most, ms); (o.ms.by[foot.mode] ??= [0, 0])[0] += ms; o.ms.by[foot.mode][1]++; }
      flight.latDeg = sim.geoOf(flight.pos).y;
      if (i % 3 === 0) flight.groundElev = land(flight.pos.x, flight.pos.z);
      if (at.parks) flight.dynamics.view.pos.copy(flight.pos); else if (paused) operations.advance(dt, flight, cmd, true); else if (!operations.advance(dt, flight, cmd, false)) flight.step(dt, cmd, false);
      fillMotion(sim.state, flight, dt, { mode: flight.away ? 'away' : 'free', cmd: flight.away ? null : cmd, around: { near: Infinity, nearSide: 0, overWater: false }, sky: runtime.sky.air, cloud: 0 });
      camera.position.x += runtime.origin.anchor.x; camera.position.z += runtime.origin.anchor.z;
      if (foot.on) service.updateCamera(dt, camera);
      else { const s = sim.state, back = 24, k = mercatorScale(flight.latDeg); chase.set(s.pos.x - Math.sin(s.heading) * back * k, s.pos.y + 5, s.pos.z + Math.cos(s.heading) * back * k); camera.position.copy(chase); camera.rotation.set(-0.07, -s.heading, 0, 'YXZ'); camera.fov = 46; }
      const eye = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
      camera.position.x -= runtime.origin.anchor.x; camera.position.z -= runtime.origin.anchor.z;
      o.t += dt;
      const s = sim.state;
      rows.push({ t: o.t, mode: foot.mode, phase: foot.phase, on: foot.on, eye, yaw: service.E.yaw, pitch: service.E.pitch, roll: service.E.roll, fov: camera.fov, jet: { x: s.pos.x, y: s.pos.y, z: s.pos.z, heading: s.heading, bank: s.bank, tas: s.tas, mode: s.mode }, jetPhase: foot.jet.phase, pos: { x: flight.pos.x, y: flight.pos.y, z: flight.pos.z }, agl: foot.agl, k: service.S.k, film: service.c.film, load: service.c.load, events: foot.on || foot.events.length ? foot.events.map((e) => ({ ...e })) : [] });
      on?.(o, rows.at(-1));
    }
  } finally { console.error = error; }
  return o;
}
/** Of the rows, everything somebody could feel as a fault: a leap of the eye, of the look, of the aircraft. Metres and radians a picture beyond what the picture before promised. */
export function smoothness(rows, dt = 1 / 60) {
  const r = { eye: 0, rise: 0, look: 0, jet: 0, lens: 0, at: {} };
  const worst = (key, v, row) => { if (v > r[key]) { r[key] = v; r.at[key] = `${row.mode}${row.phase ? `/${row.phase}` : ''} at ${row.t.toFixed(2)} s`; } };
  for (let i = 2; i < rows.length; i++) {
    const [a, b, c] = [rows[i - 2], rows[i - 1], rows[i]], k = c.k || 1;
    if (!a.on || !c.on) { if (a.on === b.on && b.on === c.on) continue; }
    const second = (f) => Math.hypot((f(c).x - 2 * f(b).x + f(a).x) / k, f(c).y - 2 * f(b).y + f(a).y, (f(c).z - 2 * f(b).z + f(a).z) / k);
    if (a.on && c.on) { worst(c.phase === 'flies' && a.phase === 'flies' ? 'rise' : 'eye', second((q) => q.eye), c); worst('look', Math.hypot(Math.atan2(Math.sin(c.yaw - b.yaw), Math.cos(c.yaw - b.yaw)) * Math.cos(b.pitch), c.pitch - b.pitch), c); worst('lens', Math.abs(c.fov - b.fov), c); }
    worst('jet', second((q) => q.jet), c);
  }
  r.eye /= dt * dt; r.rise /= dt * dt; r.jet /= dt * dt; r.look /= dt; r.lens /= dt; // m/s2, rad/s, degrees/s
  return r;
}
