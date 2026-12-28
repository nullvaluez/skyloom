import { Euler, Quaternion, Vector3 } from 'three';
import { useFlyStore } from '../../../../stores/fly-store';
import { nearbyBuildingSurfaces } from '../../building-contact.js';
import { mercatorScale } from '../../coords.js';
import { gameplayLive } from '../../front-door.js';
import { readReducedMotion } from '../../immersive.js';
import { keyboardTarget, reservedKeyEvent } from '../../keyboard-target.js';
import { pilotSeatSelected } from '../../pilot-seat.js';
import { renderView } from '../../render-view.js';
import { getTrueScaleK } from '../../true-scale.js';
import { aircraftFacts } from '../aircraft/manifest.js';
import { AIRFRAMES } from '../flight/airframes.js';
import { Shake, wander } from '../flight/camera/shake.js';
import { fromScene, setNear, toScene } from '../flight/camera/true-frame.js';
import { atmosphere } from '../flight/core.js';
import { DEG, clamp, mix, soft, wrap } from '../foot/calc.js';
import { cutHistory } from '../image/api.js';
import { stallSpeed } from '../physics/gear.js';
import { EYES, arrivalEye, besideEye, between, passCourse, roars } from './eye.js';
import { createMarks } from './marks.js';
import { ORBIT, comeOut, createOrbit, flapOf, inThinAir, orbitOf, orbitWay, paceOf, wantsIt } from './orbit.js';
import { pins as housePins, sameHouse } from './pin.js';

/**
 * runtime.address: to a house and round it. go(house) jumps there as every other change of place does (warpToGeo and its curtain, over the real Earth or through a cloud:
 * arrival/jump.js); behind that the aircraft is set on its way past the house, and the eye before it. When the curtain opens the aircraft flies by itself (orbit.js) and
 * the eye makes its one take (eye.js). J goes out over the house, a hand on the stick ends it: the aircraft is his again.
 *
 *   phase   null · 'warp' behind the curtain · 'round' the pass, the climb and the circle · 'out' its pilot is out of it (foot/service.js flies it)
 */
const R = 6378137, RAD = Math.PI / 180;
const NEAR_KM = 1.2; // no cloud where one is there already: it leans over and circles
const LOOKS = 0.4; // s between two looks at what the houses have told meanwhile
const INNER = 2.6; // s behind the curtain in which the eye stands before the house, so that what is near there comes finest; then where the take begins
const BLEND = 2.6, BACK = 1.4; // s the eye takes from anywhere to its place beside the aircraft; and back to the camera behind it
const TOP = 6; // m of a house nobody has told the height of

export function createAddress({ runtime, pins = housePins() }) {
  const spot = new Vector3(), q = new Quaternion(), angles = new Euler(0, 0, 0, 'YXZ'), solid = nearbyBuildingSurfaces(runtime);
  const S = { phase: null, house: null, name: '', x: 0, z: 0, k: 1, ground: 0, top: TOP, half: 8, front: null, course: 0, O: null, way: null, t: 0, held: 0, looked: 0, short: false, own: {}, eye: {}, from: null, blend: 0, floor: 0, ring: new Float64Array(16), n: 0, hand: { at: null, pulls: 0 }, view: false, told: false, seen: 0, been: null, next: null, waits: 0 };
  const shake = new Shake(), craft = { x: 0, y: 0, z: 0, course: 0, bank: 0, size: 15 }, a = { x: 0, y: 0, z: 0, speed: 0, heading: 0, gamma: 0 }, fly = { right: 0, up: 1 }, out = { turn: 0, pitch: 0, boost: false, fly, speedOverride: 0, speedPreset: 'cruise', freeLook: false }, target = { x: 0, y: 0, z: 0, number: null, street: null, name: '', own: true };
  let camera0 = null, near0 = 2.5, wobble = 0;

  const height = (x, z) => { const { engine } = runtime, geo = engine?.worldToGeo(spot.set(x, 0, z)); return geo ? engine.getElevationAt(geo.x, geo.y) : null; };
  const highest = (x, z, r) => { let h = height(x, z); if (h == null) return null; for (const c of solid.queryColumns(x, z, r * S.k, Infinity, false, h)) h = Math.max(h, c.topY); return h; };
  const place = (h) => { S.k = mercatorScale(h.lat); S.x = h.lon * RAD * R; S.z = -Math.log(Math.tan(Math.PI / 4 + (h.lat * RAD) / 2)) * R; };
  const sunAt = () => { const { sun } = runtime; return sun && Number.isFinite(sun.az) && sun.sinEl > 0.02 ? sun.az : null; };

  /** What is known of the house by now: its ground, its height and which way it looks. True when that is another thing than before. */
  function look() {
    const { house } = S, was = S.ground, h = height(S.x, S.z), told = runtime.numbers?.ready ? runtime.numbers.under?.(S.x, S.z) : null;
    if (h != null) S.ground = h; const roof = highest(S.x, S.z, 4), top = told ? told.y - S.ground : roof != null ? roof - S.ground : 0; if (top > 2) S.top = clamp(top, 3, 480);
    const front = Number.isFinite(told?.front) ? told.front : null, turned = front !== null && (S.front === null || Math.abs(wrap(front - S.front)) > 0.1); if (front !== null) S.front = front;
    S.half = house.ring?.length > 2 ? clamp(Math.max(...house.ring.map(([x, z]) => Math.hypot(x, z))), 5, 90) : 9;
    return turned || Math.abs(S.ground - was) > 1.5;
  }
  /** Which aircraft it is, and what it may do round this house. */
  function kind() {
    const id = runtime.flight.cfg.aircraftId, F = AIRFRAMES[id] ?? AIRFRAMES.fighter, facts = aircraftFacts(id); craft.size = Math.max(facts.spanM, 0.8 * facts.lengthM);
    S.O = inThinAir(orbitOf({ stall: stallSpeed(F, F.flapCl ? ORBIT.flap : 0), spanM: facts.spanM, eng: F.eng, roll: F.roll }), atmosphere(S.ground + 300, {}).rho / 1.225);
  }
  /** Sets it on its way past the house. Between two pictures, behind the curtain. */
  function put() {
    S.course = passCourse(S.front, sunAt()); const s = Math.sin(S.course), c = Math.cos(S.course); let top = S.ground;
    for (const m of [-300, -150, -60, 0, 60, 160, 300]) top = Math.max(top, highest(S.x + (s * m + c * S.O.aside) * S.k, S.z + (-c * m + s * S.O.aside) * S.k, 40) ?? -1e4);
    const p = comeOut(S.O, { course: S.course, ground: S.ground, top }), { flight } = runtime; S.floor = top; S.ring.fill(-1e4);
    spot.set(S.x + p.x * S.k, p.y, S.z + p.z * S.k); flight.setKinematic({ pos: spot, heading: S.course, pitch: 0, bank: 0, speed: S.O.v }); S.way = createOrbit(S.course);
    return p;
  }

  /** May he leave this flight for another place? */
  const may = () => {
    const s = useFlyStore.getState(), { operations: ops } = runtime;
    return gameplayLive(s) && !!runtime.warpToGeo && !ops?.grounded && !runtime.foot?.on && !runtime.worldLoading && !runtime.stage?.mode && !runtime.airportWatch?.active && ops?.phase !== 'crashed' && (runtime.replay?.state ?? 'off') === 'off' && runtime.run?.state !== 'running';
  };
  function begin(house, phase) {
    if (S.phase) end(false);
    pins.choose(house); place(house);
    Object.assign(S, { phase, house, name: house.name || 'Your house', ground: Number.isFinite(house.ground) ? house.ground : height(S.x, S.z) ?? 0, top: TOP, front: null, t: 0, held: 0, looked: 0, own: {}, eye: {}, from: null, blend: 0, told: false, seen: 0, floor: 0, short: !!S.been && sameHouse(S.been, house) });
    look(); kind(); runtime.escort = null; runtime.targeting && (runtime.targeting.lockedHex = null);
  }
  function engage() { const ap = runtime.autopilot; if (!ap) return; ap.engage('orbit'); ap.orbit = orbit; S.hand.at = null; S.hand.pulls = 0; }

  /** From where it is: it flies there and circles; the eye goes to its place when it is there (frame). */
  function joins(house) { const { pos } = runtime.flight; begin(house, 'round'); S.course = Math.atan2(S.x - pos.x, pos.z - S.z); S.way = createOrbit(); S.own.beside = {}; S.short = true; S.t = Infinity; engage(); return true; }
  function go(house) {
    if (!house || !may()) return false;
    const { flight, engine } = runtime, here = engine.worldToGeo(flight.pos), km = Math.hypot((house.lat - here.y) * 111.32, (house.lon - here.x) * 111.32 * Math.cos(house.lat * RAD));
    if (km < NEAR_KM) return joins(house);
    begin(house, 'warp'); const p = put(), geo = engine.worldToGeo(spot.set(S.x + p.x * S.k, 0, S.z + p.z * S.k));
    if (!runtime.warpToGeo(geo.y, geo.x, { altM: p.y, headingRad: S.course, name: S.name, kind: 'house' })) { S.phase = null; return false; }
    put(); engage(); show(true); runtime.prompts?.drop('house');
    return true;
  }
  const goHome = () => { const { home } = pins; if (home) return go(home); runtime.prompts?.push({ id: 'house', key: 'M', text: 'Type your address on the map, and make it your house', priority: 3, ttlMs: 8000 }); return false; };

  /** The eye is ours, or the game's again. */
  function show(on, sec = BACK) {
    if (on === S.view) return; S.view = on;
    if (on) { near0 = camera0?.near ?? near0; return; }
    if (!camera0) return; setNear(camera0, near0); if (!runtime.foot?.on && !pilotSeatSelected(useFlyStore.getState())) runtime.chaseRig?.seedFrom?.(camera0, runtime.origin?.anchor ?? { x: 0, z: 0 }, sec);
  }
  /** It is over: whoever flies has it. */
  function end(blend = true) { if (runtime.autopilot?.mode === 'orbit') runtime.autopilot.disengage(); if (runtime.flight?.dynamics?.core) runtime.flight.dynamics.core.flapTo = 0; S.phase = null; show(false, blend ? BACK : 0.01); runtime.prompts?.drop('house'); }

  // ---- once a picture ----
  /** What the autopilot asks (autopilot.js 'orbit'): how it is to be flown now. Null: a hand has taken the stick. */
  function orbit(dt, flight, user) {
    if (!S.phase || S.phase === 'out') return null;
    const { input } = runtime; if (S.phase === 'round' && wantsIt(S.hand, dt, user.turn || user.roll || 0, user.pitch || 0, !!input?.mouseActive && input.grip < 1)) { end(); return null; }
    a.x = (flight.pos.x - S.x) / S.k; a.y = flight.pos.y; a.z = (flight.pos.z - S.z) / S.k; a.speed = Math.max(20, flight.speed); a.heading = flight.track ?? flight.heading; a.gamma = flight.dynamics?.core?.gamma ?? 0;
    if (S.phase === 'warp') { fly.right = 0; fly.up = 1; } else orbitWay(S.way, dt, S.O, a, { ground: S.ground, floor: S.floor }, fly);
    out.speedOverride = paceOf(S.O, Math.hypot(a.x, a.z), wrap(Math.atan2(-a.x, a.z) - a.heading), flight.cfg.speeds.cruise); if (flight.dynamics?.core) flight.dynamics.core.flapTo = flapOf(S.O, out.speedOverride, a.speed); out.speedPreset = user.speedPreset; out.freeLook = user.freeLook;
    return out;
  }
  /** What stands under its circle: one place a picture. */
  function scout() {
    const n = S.n++ % 16, w = (n / 16) * 2 * Math.PI, r = Math.min(S.O.radius, 900); S.ring[n] = highest(S.x + Math.sin(w) * r * S.k, S.z - Math.cos(w) * r * S.k, 60) ?? -1e4; if (S.way?.phase === 'round') S.floor = Math.max(S.ground, ...S.ring);
  }
  function frame(dt) {
    const { foot } = runtime, s = useFlyStore.getState();
    if (S.phase && !gameplayLive(s) && !runtime.worldLoading) { S.phase = null; show(false, 0.01); return; } // back to the title, into the lounge
    if (S.next && !S.phase && gameplayLive(s) && !runtime.worldLoading && (S.waits += dt) > 1.6) { const h = S.next; S.next = null; if (may()) joins(h); } // a flight that has begun before the house goes there by itself
    if (!S.phase) return;
    if (s.phase === 'paused' || runtime.simHold?.others?.('foot')) return;
    if (foot?.on) { if (S.phase !== 'out') { S.phase = 'out'; show(false); runtime.prompts?.drop('house'); } return; }
    if (S.phase === 'out') { S.phase = 'round'; S.way = createOrbit(); S.t = Infinity; S.seen = 0; engage(); } // he sits in it again: it goes on round the house, seen as ever
    if (S.phase === 'warp') {
      S.held += dt; if ((S.looked += dt) > LOOKS) { S.looked = 0; if (look()) { kind(); put(); } }
      if (runtime.worldLoading || S.held < 0.2 || runtime.jumpCovers?.()) return; // the last of the way down is drawn before the game, which flies already
      put(); S.phase = 'round'; S.t = 0; S.been = S.house; cutHistory('house'); if (pilotSeatSelected(s) || readReducedMotion()) { S.t = Infinity; show(false, 0.01); }
    }
    if (runtime.autopilot?.mode !== 'orbit') { S.phase = null; show(false); runtime.prompts?.drop('house'); return; } // F, a menu that flies elsewhere
    S.t += dt; S.seen += dt; scout(); if ((S.looked += dt) > LOOKS) { S.looked = 0; look(); }
    const far = Math.hypot((runtime.flight.pos.x - S.x) / S.k, (runtime.flight.pos.z - S.z) / S.k);
    if (S.t === Infinity && !S.view && S.seen > 1.5 && far < 1.7 * S.O.radius && s.cameraMode === 'chase' && !pilotSeatSelected(s) && !readReducedMotion()) { S.blend = 0; S.from = {}; show(true); } // it is there: the eye goes to its place beside it
    if (!S.told && (S.t === Infinity ? S.view || far < 1.3 * S.O.radius : S.t > EYES.falls + 1.5)) { S.told = true; runtime.prompts?.push({ id: 'house', key: 'J', pad: 'B', text: S.house && pins.isHome(S.house) ? 'Jump out over your house' : 'Jump out over the house', priority: 3, ttlMs: 14000 }); }
  }

  /** Where it is seen from, into the camera: absolute coordinates, as foot's. */
  function updateCamera(dt, camera) {
    camera0 = camera; const { flight } = runtime, view = renderView(flight), aspect = camera.aspect, still = runtime.worldLoading === true;
    craft.x = (view.pos.x - S.x) / S.k; craft.y = view.pos.y; craft.z = (view.pos.z - S.z) / S.k; craft.course = flight.track ?? view.heading; craft.bank = view.bank;
    const house = { course: S.course, ground: S.ground, top: S.top, half: S.half }, e = S.eye; let near = 1;
    if (S.phase === 'warp') arrivalEye(S.held < INNER ? EYES.falls : 0, dt, house, craft, aspect, e, {});
    else if (S.t === Infinity || S.short) {
      const b = besideEye(house, craft, aspect, S.own.beside ??= {}); Object.assign(e, b); near = 2;
      if (S.short && S.t < 2.4) { const u = (1 - S.t / 2.4) ** 3; e.y += 60 * u; e.pitch -= 0.16 * u; e.fov += 9 * u; } // out of the cloud, still falling
      if (S.from) { // from wherever it was: seen from the aircraft, so that it keeps up with it
        const f = S.from; if (f.x === undefined) { angles.setFromQuaternion(fromScene(camera.quaternion, getTrueScaleK(), q), 'YXZ'); Object.assign(f, { x: (camera.position.x - view.pos.x) / S.k, y: camera.position.y - view.pos.y, z: (camera.position.z - view.pos.z) / S.k, yaw: -angles.y, pitch: angles.x, fov: camera.fov, course: craft.course }); }
        const u = soft((S.blend += dt) / BLEND), turned = wrap(craft.course - f.course), c = Math.cos(turned), s = Math.sin(turned); if (u >= 1) S.from = null;
        e.x = mix(craft.x + f.x * c - f.z * s, e.x, u); e.y = mix(craft.y + f.y, e.y, u); e.z = mix(craft.z + f.x * s + f.z * c, e.z, u); const yaw = f.yaw + turned; e.yaw = yaw + wrap(e.yaw - yaw) * u; e.pitch = mix(f.pitch, e.pitch, u); e.fov = mix(f.fov, e.fov, u);
      }
    } else arrivalEye(S.t, dt, house, craft, aspect, e, S.own);
    camera.position.set(S.x + e.x * S.k, e.y, S.z + e.z * S.k); q.setFromEuler(angles.set(e.pitch, -e.yaw, 0, 'YXZ'));
    // A camera in somebody's hands, and what the air does to it when the aircraft goes over it.
    if (!still && !readReducedMotion()) { const off = Math.hypot(craft.x - e.x, craft.y - e.y, craft.z - e.z); wander(q, wobble += dt, S.t < EYES.leaves ? 0.35 : 0.16); if (S.t < EYES.leaves && !S.short) shake.kick = Math.max(shake.kick, 0.5 * roars(off, craft.size)); shake.jolt(q, dt, e.fov, 9); }
    toScene(q, getTrueScaleK(), camera.quaternion);
    if (Math.abs(camera.fov - e.fov) > 1e-3) { camera.fov = e.fov; camera.updateProjectionMatrix(); }
    setNear(camera, near);
  }

  const marks = createMarks({ runtime, pins, S });
  /** Key Home, wherever one flies. */
  const onKey = (e) => { if (e.key !== 'Home' || e.repeat || reservedKeyEvent(e) || keyboardTarget(e.target) || !may()) return; e.preventDefault(); e.stopImmediatePropagation(); if (!(S.phase && sameHouse(S.house, pins.home))) goHome(); };
  globalThis.window?.addEventListener('keydown', onKey, true);
  return {
    pins, S, may, go, goHome, frame, updateCamera, marks: marks.draw,
    /** A flight begins 3 km before the chosen house (operations-runtime.js). */
    starts() { S.next = pins.now; S.waits = 0; },
    /** The camera is ours this moment (camera-mode.js). */
    get view() { return S.view && !!S.phase && S.phase !== 'out'; },
    /** The eye stands among the houses: those near it are to be whole (doorstep/mount.js). */
    get close() { return S.view && (S.phase === 'warp' || (S.phase === 'round' && !S.short && S.t < EYES.leaves + 1)); },
    get phase() { return S.phase; },
    /** Where whoever jumps now wants to go: the house it circles, or the pin if that is near. Scene coordinates. runs: the aircraft is ours, and makes its run past it (foot/service.js); course: of the way there, or null. */
    target() {
      const h = S.phase ? S.house : pins.shown; if (!h) return null; if (!S.phase) place(h); const { pos } = runtime.flight, off = Math.hypot(pos.x - S.x, pos.z - S.z) / S.k; if (off > 4500) return null;
      if (!S.phase) { Object.assign(S, { house: h, ground: height(S.x, S.z) ?? 0, top: TOP, front: null }); look(); }
      return Object.assign(target, { x: S.x, y: S.ground + S.top, z: S.z, number: h.number || null, street: h.street || null, name: h.name || '', home: pins.isHome(h), front: S.front, half: S.half, ring: h.ring ?? null, top: S.top, ground: S.ground, course: S.phase ? S.course : null, runs: S.phase === 'round' });
    },
    end, dispose() { globalThis.window?.removeEventListener('keydown', onKey, true); if (S.phase) end(false); },
  };
}
export { between };
