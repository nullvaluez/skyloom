import { Euler, Quaternion, Vector3 } from 'three';
import { useEncounterStore } from '@/stores/encounter-store';
import { useFlyStore } from '@/stores/fly-store';
import { readReducedMotion } from '../../immersive.js';
import { aircraftName } from '../../player-aircraft.js';
import { aircraftFacts } from '../aircraft/manifest.js';
import { FINISH_SCREENS_CFG } from '../../finish-line.js';
import { clearView } from '../game/clear-view.js';
import { keep } from '../replaced.js';
import { HallStage } from './hall-stage.js';
import { playerSettings } from './player-settings.js';
import { TITLE_SHOTS, TITLE_SHOT_SEC, composeShot, pauseRoom, pauseShot, shotDistance } from './stage-shots.js';
import { keepOwnStill } from './own-still.js';
import { comingDown, fallLand, fell, lifted, waiting } from '../arrival/client.js';
import { alive } from './still-alive.js';
import { RAILS, gather } from './still-way.js';
import { Others } from './visit.js';

/**
 * One camera for the screens round a flight: the title, where the aircraft flies on rails over the place,
 * and the pause, where it stands still; and among the other aircraft (visit.js). It takes the place of the title camera (runtime.titleCam), which
 * FlyScene already calls with the camera in absolute scene coordinates. runtime.stage tells the others.
 */
const RAD = Math.PI / 180;
const RAIL = RAILS; // a level turn at its true bank
const DIP_SEC = 0.45;
const HOLD_SEC = 1.2; // the first picture stands still while the photograph over it fades
const PAUSE_IN = 1.1;
const PAUSE_OUT = 0.45;
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const wrap = (r) => Math.atan2(Math.sin(r), Math.cos(r));
const euler = new Euler();
const quat = new Quaternion();

/**
 * Eye and rotation for a shot round a point. Angles are taken in true metres, so the frame holds at every
 * latitude; the eye comes back in scene units. No roll: the horizon stays level.
 */
export function shotPose({ az, el, dist, fov, nx, ny }, target, heading, k, eye, rotation) {
  const a = heading - az * RAD;
  const c = Math.cos(el * RAD) * dist;
  eye.set(target.x - Math.sin(a) * c * k, target.y + Math.sin(el * RAD) * dist, target.z + Math.cos(a) * c * k);
  const t = Math.tan((fov * RAD) / 2);
  // Yaw turns left for a positive angle, which moves the subject to the right.
  return rotation.setFromEuler(euler.set(-el * RAD - Math.atan(ny * t), -a + Math.atan(nx * t), 0, 'YXZ'));
}

export class StageCamera {
  constructor(runtime, sampleGround) {
    this.runtime = runtime;
    this.sampleGround = sampleGround;
    this.stage = { mode: null, inHall: false, doorRear: 0, doorFront: 0, clearRadiusM: 0, heroShown: false, frame: null, dip: 0, panel: false };
    this.hall = new HallStage(runtime, this.stage);
    this.others = runtime.others = new Others(runtime);
    this.needsSnap = false;
    this.base = null; // where the rails begin: the launch pose of the place
    this.wrote = new Vector3();
    this.shot = 0;
    this.t = 0;
    this.held = this.looped = this.seeded = this.waits = false;
    this.look = this.blend = null;
    this.eye = new Vector3();
    this.p0 = new Vector3();
    this.q0 = new Quaternion();
    this.pause = null;
    this.stats = { eyeY: 0, angleDeg: 0 };
  }

  get active() { return this.stage.mode !== null; }

  /** CameraTransition blends when this name changes. The pause ends exactly where the chase stands: no blend. */
  transition(state) { return this.stage.mode === 'pause' || AMONG.has(this.stage.mode) || this.seeded ? state.cameraMode : 'title'; }

  set(mode) {
    const before = this.stage.mode;
    if (before === mode) return;
    this.stage.mode = mode;
    this.stage.dip = 0;
    if (mode === 'title') { this.base = null; this.looped = this.seeded = false; } else this.stage.mist = null;
    if (mode === 'pause') this.pause = { t: 0, dir: 1, from: null };
    if (before === 'hall') {
      if (this.hall.near) this.runtime.camera.near = this.hall.near;
      this.hall.reset();
    }
    if (mode === 'hall') this.seeded = false;
    if (before === 'title' && mode === null) this.needsSnap = !this.seeded;
    if (AMONG.has(before) && !AMONG.has(mode)) { this.others.end(); this.stage.clearRadiusM = 0; }
    this.runtime.simHold?.set('nearby', mode === 'sky');
  }

  /** Leaving a flight for the title: come out of the chase pose instead of cutting. */
  blendFrom() { this.blend = { t: 0, ready: false }; }

  /** The picture on the screen becomes the first of the flight: FLIGHT's rig eases out of it. */
  handOver(anchor = this.runtime.origin.anchor) {
    const { camera, chaseRig } = this.runtime;
    if (!chaseRig?.seedFrom || !camera) return;
    chaseRig.seedFrom(camera, anchor);
    this.seeded = true;
  }

  /** Put the aircraft back on the launch point, which is not the seat of the title, and as high as a launch asks the sky for: so a launch or a hangar visit finds it where it was staged. */
  home() {
    const { flight } = this.runtime;
    if (!this.base || !flight || this.stage.mode !== 'title') return;
    const { start, heading } = this.base;
    this.write(flight, start.x, clearView(this.runtime, { x: start.x, z: start.z, heading, wish: start.y }).y, start.z, heading, 0);
    this.runtime.operations.gear = 1;
    this.held = true;
  }

  write(flight, x, y, z, heading, bank) {
    this.wrote.set(x, y, z);
    const pose = { pos: this.wrote, heading, pitch: 0, bank, speed: RAIL.speed };
    if (flight.setKinematic) { flight.setKinematic(pose); return; }
    flight.pos.copy(this.wrote);
    Object.assign(flight, { heading, pitch: 0, bank, turnRate: 0, pitchRate: 0 });
    flight.dynamics?.reset?.();
  }

  /** Where the store wants to be. The hall opens only on an aircraft that stands there whole: until then the title goes on behind the words. */
  follow() {
    const s = useFlyStore.getState(), mode = modeOf(s), title = this.stage.mode === 'title';
    this.waits = title && mode === 'hall' && !this.hall.filled;
    if (this.waits) return;
    if (title && mode !== 'title' && s.screen === 'hangar') this.home();
    this.set(mode);
  }

  update(dt, flight, camera, k, groundElev) {
    const step = Math.min(0.1, Math.max(0, dt || 0));
    if (this.waits) this.follow();
    if (this.stage.mode === 'title') this.title(step, flight, camera, k, groundElev);
    else if (this.stage.mode === 'hall') this.hall.update(step, flight, camera, k);
    else if (this.stage.mode === 'pause') this.paused(step, flight, camera, k);
    else if (AMONG.has(this.stage.mode)) this.among(step, flight, camera, k);
    this.stats.eyeY = camera.position.y;
  }

  sun() {
    const d = this.runtime.sky?.light.sunDir;
    return d && d[1] > -0.05 ? d : null;
  }

  /** Over the neighbourhood (N), beside another aircraft (T), and home again. */
  among(dt, flight, camera, k) {
    const { others, stage } = this;
    if (others.homeward) { others.go('home', null, camera, others.homeward); others.homeward = null; }
    if (others.mode !== 'home') others.go(stage.mode, stage.mode === 'visit' ? useFlyStore.getState().inspectHex : others.hex, camera);
    others.update(dt, flight, camera, k);
    stage.clearRadiusM = others.mode === 'visit' ? others.dist * 1.35 : 0; // an aircraft inside a cloud stands before it (SKY's march starts there)
  }

  title(dt, flight, camera, k, groundElev) {
    const still = readReducedMotion();
    // Anybody else who moves the aircraft (a new place, a staged one) moves the start of the rails.
    if (!this.base || flight.pos.distanceTo(this.wrote) > 1) {
      const dest = this.runtime.staging?.dest ?? useFlyStore.getState().spawn?.dest;
      const heading = this.blend || !dest ? flight.heading : dest.headingDeg * RAD;
      const face = this.blend || !dest ? undefined : (dest.title?.faceDeg ?? dest.headingDeg) * RAD;
      const low = this.blend ? null : dest?.title?.altM; // the title sits lower and nearer than a flight begins
      const at = this.blend ? null : dest?.title?.at, seat = at && this.runtime.engine?.geoToWorld ? this.runtime.engine.geoToWorld(at[1], at[0]) : flight.pos; // or a few kilometres aside, where there is more to see
      this.base = { start: flight.pos.clone(), x: seat.x, y: low ?? flight.pos.y, z: seat.z, heading, face, lift: 0, clear: 0, asked: -Infinity, own: this.blend ? null : dest?.title?.shots ?? null };
      this.stage.mist = this.blend ? null : dest?.title?.mist ?? null; // so much of the valley mist lies over this view: the water of a fjord is what one comes for
      this.t = 0;
      this.shot = 0;
      this.held = false;
      this.look = null;
    }
    const b = this.base;
    const covered = (window.__flyBoot?.pct ?? 100) < 100 || (this.runtime.staging && !this.runtime.staging.ready && !this.runtime.staging.launched);
    const behind = waiting(); // the fall stands before it: the shot begins in the cloud
    if (!covered && !this.held && !behind) this.t += dt;
    if (!covered && !fell() && !this.shot && !this.looped && !this.blend && this.t > 0 && this.t < HOLD_SEC && !this.runtime.arrivals?.missing(null).length) this.keep();
    // The first picture goes on where the photograph over it has come to, and gathers way.
    if (covered || this.t <= dt) this.from = this.shot || this.looped || still ? 0 : alive.behind(this.runtime.staging?.dest?.id ?? useFlyStore.getState().spawn?.dest?.id);
    const s = still ? 0 : this.shot ? this.t : this.from + gather(this.t - (fell() ? 0 : HOLD_SEC));
    const fresh = !this.look;
    this.look ??= composeShot(this.shot, b.heading, this.sun(), b.face, b.own);
    const w = ((this.look.turn ?? (this.shot % 2 ? -1 : 1)) * RAIL.speed) / RAIL.radiusM;
    // Half the turn before the heading of the shot, half after it.
    const h0 = this.look.heading - (w * TITLE_SHOT_SEC) / 2;
    const h = this.held ? b.heading : h0 + w * s;
    const r = RAIL.speed / w;
    const x = this.held ? b.x : b.x + (Math.cos(h0) - Math.cos(h)) * r * k;
    const z = this.held ? b.z : b.z - (Math.sin(h) - Math.sin(h0)) * r * k;
    // Rails that start at the end of a low flight climb away from the ground ahead.
    const ahead = this.sampleGround?.(x + Math.sin(h) * 500 * k, z - Math.cos(h) * 500 * k) ?? groundElev ?? 0;
    // Under or over tonight's clouds, wherever the place can be seen: decided behind the curtain, while the sky settles.
    const now = performance.now();
    if (covered && now - b.asked > 500) { b.asked = now; b.clear = clearView(this.runtime, { x: b.x, z: b.z, heading: b.face ?? b.heading, wish: b.y, wide: true }).y - b.y; }
    const lift = Math.max(b.clear + (this.look.up ?? (this.shot ? Math.max(0, b.start.y - b.y) : 0)), Math.max(ahead, groundElev ?? 0) + (this.look.clear ?? 260) - b.y); // up: this shot flies so many metres over the seat of the place; the later ones of a low seat begin where a flight would
    b.lift += (lift - b.lift) * (covered || fresh ? 1 : 1 - Math.exp(-dt / 1.5));
    if (this.runtime.operations) this.runtime.operations.gear = this.runtime.operations.flaps = 0; // parked in its hangar phase, but flying here
    this.write(flight, x, b.y + b.lift, z, h, this.held ? 0 : Math.atan((RAIL.speed * w) / 9.81));

    const shot = { ...this.look };
    shot.az += still ? 0 : shot.drift * (Math.min(1, s / TITLE_SHOT_SEC) - 0.5);
    shot.dist = shotDistance(aircraftFacts(useFlyStore.getState().aircraftId), shot.fill, shot.fov);
    if (behind) fallLand(shot, { heading: h / RAD - shot.az, bank: this.held ? 0 : Math.atan((RAIL.speed * w) / 9.81) / RAD, ft: flight.pos.y * 3.28084, light: this.runtime.sky?.light });
    const down = this.shot || this.looped ? 0 : comingDown(); // out of the cloud: from above and behind, still falling, to where the shot begins
    if (down > 0) Object.assign(shot, lifted(shot, down));
    shotPose(shot, flight.pos, h, k, this.eye, quat);
    this.stats.angleDeg = (h / RAD - shot.az + 540) % 360;
    this.settle(camera, shot.fov, dt);
    const left = TITLE_SHOT_SEC - this.t;
    this.stage.dip = still || this.held ? 0 : Math.max(0, 1 - left / DIP_SEC, this.shot || this.looped ? 1 - this.t / DIP_SEC : 0);
    if (!still && left <= 0) {
      this.shot = (this.shot + 1) % TITLE_SHOTS;
      this.looped = true;
      this.t = 0;
      this.look = null;
    }
  }

  /** The first picture of the place, before anything in it has moved: the next visit to the title opens on it (own-still.js). */
  keep() {
    const { staging, sun, sky } = this.runtime, s = useFlyStore.getState(), at = staging?.dest ?? s.spawn;
    if (sky && at && at.kind !== 'house') keepOwnStill({ id: at.id ?? at.destId ?? null, lat: at.lat, lon: at.lon, el: (Math.asin(sun?.sinEl ?? NaN) * 180) / Math.PI, craft: aircraftName(s.aircraftId), ship: s.aircraftId });
  }

  /** The shot into the camera, through the blend out of a flight if there is one. */
  settle(camera, fov, dt) {
    const b = this.blend;
    if (b) {
      if (!b.ready) { b.ready = true; this.p0.copy(camera.position); this.q0.copy(camera.quaternion); b.fov = camera.fov; }
      b.t = Math.min(1, b.t + dt / 1.6);
      const e = ease(b.t);
      camera.position.lerpVectors(this.p0, this.eye, e);
      camera.quaternion.slerpQuaternions(this.q0, quat, e);
      fov = b.fov + (fov - b.fov) * e;
      if (b.t >= 1) this.blend = null;
    } else {
      camera.position.copy(this.eye);
      camera.quaternion.copy(quat);
    }
    lens(camera, fov);
  }

  paused(dt, flight, camera, k) {
    const p = this.pause;
    const at = flight.dynamics?.active && flight.dynamics.view ? flight.dynamics.view : flight;
    const id = useFlyStore.getState().aircraftId;
    if (!p.from) {
      const dx = (camera.position.x - at.pos.x) / k;
      const dy = camera.position.y - at.pos.y;
      const dz = (camera.position.z - at.pos.z) / k;
      const dist = Math.hypot(dx, dy, dz);
      const inside = dist < 0.6 * aircraftFacts(id).lengthM;
      this.p0.copy(camera.position);
      this.q0.copy(camera.quaternion);
      const az = inside ? 0 : wrap(at.heading - Math.atan2(-dx, dz)) / RAD;
      p.from = { az, el: inside ? 9 : Math.asin(dy / dist) / RAD, dist: inside ? 40 : dist, fov: camera.fov, inside };
      p.to = pauseShot(az, at.heading, this.sun());
      p.panel = 0;
      p.still = readReducedMotion();
    }
    p.t = p.dir > 0 ? Math.min(1, p.t + dt / PAUSE_IN) : Math.max(0, p.t - dt / PAUSE_OUT);
    if (p.dir > 0 && p.t === 1 && !p.still) p.drift = (p.drift ?? 0) + 0.4 * dt;
    const e = p.still ? (p.dir > 0 ? 1 : 0) : ease(p.t);
    // The lens follows the player's own setting, so changing it in the settings shows at once.
    const fov = (2 * Math.atan(Math.tan((playerSettings().fovDeg * RAD) / 2) * 0.62)) / RAD;
    p.panel += ((this.stage.panel ? 1 : 0) - p.panel) * (1 - Math.exp(-dt / 0.16));
    const room = pauseRoom(camera.aspect, p.panel);
    const goal = { ny: p.to.ny, nx: room.nx, el: p.to.el, az: p.to.az + (p.drift ?? 0) * Math.sign(p.to.az - p.from.az), dist: shotDistance(aircraftFacts(id), room.fill, 35.8) };
    const mix = (a, b) => a + (b - a) * e;
    shotPose({ ...goal, az: mix(p.from.az, goal.az), el: mix(p.from.el, goal.el), dist: mix(p.from.dist, goal.dist), fov }, at.pos, at.heading, k, this.eye, quat);
    camera.position.copy(this.eye);
    camera.quaternion.copy(quat);
    if (!p.from.inside && e < 1) {
      // Leave and rejoin the chase pose exactly.
      camera.quaternion.slerpQuaternions(this.q0, quat, e);
      if (e < 1e-4) camera.position.copy(this.p0);
    }
    lens(camera, p.from.inside ? fov : mix(p.from.fov, fov));
    if (p.dir < 0 && p.t === 0 && p.done) {
      const { done } = p;
      p.done = null;
      done();
    }
  }

  /** Swing back to where the flight was left, then call `done`. */
  leave(done) {
    if (this.stage.mode !== 'pause' || !this.pause.from || this.pause.from.inside || this.pause.still) { done(); return; }
    this.pause.dir = -1;
    this.pause.done = done;
  }
}

function lens(camera, fov) {
  if (Math.abs(camera.fov - fov) < 0.01) return;
  camera.fov = fov;
  camera.updateProjectionMatrix();
}

const AMONG = new Set(['sky', 'visit']);
const modeOf = (s) => {
  if (s.airportWatch) return null;
  if (s.screen === 'title') return 'title';
  if (FINISH_SCREENS_CFG.hall && s.spawn && (s.screen === 'hangar' || s.hangarOpen)) return 'hall';
  if (s.screen !== 'flight' || s.cameraMode === 'photo') return null;
  if (s.phase === 'paused') return 'pause';
  // A name taken out of replaces.js brings its old panel back, and with it the flight's own camera.
  return s.phase !== 'flying' ? null : s.inspectHex ? (keep('InspectModal') ? null : 'visit') : useEncounterStore.getState().nearbyOpen && !keep('EncounterExperience') ? 'sky' : null;
};

/** Create it as runtime.titleCam and follow the store. Returns the uninstall. */
export function installStageCamera(runtime, sampleGround) {
  const cam = new StageCamera(runtime, sampleGround);
  runtime.titleCam = cam;
  runtime.stage = cam.stage;
  cam.set(modeOf(useFlyStore.getState()));
  const off = useFlyStore.subscribe(() => cam.follow()), offNear = useEncounterStore.subscribe(() => cam.follow());
  return () => {
    off();
    offNear();
    if (runtime.titleCam === cam) runtime.titleCam = runtime.stage = runtime.others = undefined;
  };
}
