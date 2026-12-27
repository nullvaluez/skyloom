import { Matrix4, Vector3 } from 'three';
import { useFlyStore } from '@/stores/fly-store';
import { readReducedMotion } from '../../immersive.js';
import { holdCapMs } from '../../load-guard.js';
import { aircraftFacts } from '../aircraft/manifest.js';
import { HALL_SHOTS, fitShot, flankShot, hallCamera, hallFrame, hallSize } from './hall-frame.js';
import { HallSound } from './hall-sound.js';
import { hoursAt } from './place.js';

/**
 * What happens in the hall: doors, lamps, the camera round the aircraft, and the launch as one shot. stage-camera.js
 * runs it while runtime.stage.mode is 'hall' or 'launch'; HallWords.jsx tells it what the player chose; Hall.jsx draws
 * what runtime.stage says. All poses are metres in the stage frame.
 */
const RAD = Math.PI / 180;
const ABSOLUTE = { x: 0, z: 0 };
const DOOR_SEC = 0.9;
const LAMP_SEC = 0.26;
const DARK_SEC = 0.14; // the blink behind which something else stands there
const LIGHT_SEC = 0.3;
// The catapult: m/s2, and metres until the camera, too, is out of the door and the flight takes over.
const CATAPULT = { small: { push: 27, run: 37.5 }, big: { push: 40, run: 100 } };
const FITTED = new Set(['quarter', 'front', 'side']);
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const toward = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));
const damp = (v, to, dt, sec) => v + (to - v) * (1 - Math.exp(-dt / sec));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** A shot as angles round the aircraft, so that a move between two never cuts through it. */
const round = ({ eye: [x, y, z], look, fov, nx = 0 }) => ({ az: Math.atan2(x, z), el: Math.atan2(y - 2, Math.hypot(x, z)), dist: Math.hypot(x, y - 2, z), look: [...look], fov, nx });
const unround = (s) => ({ eye: [Math.sin(s.az) * Math.cos(s.el) * s.dist, 2 + Math.sin(s.el) * s.dist, Math.cos(s.az) * Math.cos(s.el) * s.dist], look: s.look, fov: s.fov, nx: s.nx });
function between(a, b, t) {
  const turn = Math.atan2(Math.sin(b.az - a.az), Math.cos(b.az - a.az));
  const mix = (p, q) => p + (q - p) * t;
  return { az: a.az + turn * t, el: mix(a.el, b.el), dist: mix(a.dist, b.dist), look: a.look.map((v, i) => mix(v, b.look[i])), fov: mix(a.fov, b.fov), nx: mix(a.nx, b.nx) };
}

export class HallStage {
  constructor(runtime, stage) {
    Object.assign(this, { runtime, stage });
    this.frame = new Matrix4();
    this.corner = new Vector3();
    this.sound = new HallSound(runtime);
    this.fits = {};
    this.reset();
  }

  reset() {
    Object.assign(this.stage, { inHall: false, doorRear: 0, doorFront: 0, lamps: 0, slide: 0, sun: 1, spool: 0, reheat: 0, heroShown: false, frame: null });
    this.view = 'quarter';
    this.from = null; // the shot the camera comes from, and how far it is
    this.t = 1;
    this.at = null;
    this.yaw = this.tilt = this.zoom = 0;
    this.yawTo = this.tiltTo = this.zoomTo = 0;
    this.idle = 0;
    this.turned = false;
    this.launching = null;
    this.ready = null; // the aircraft that stands with its final colours
    this.entered = false; // false: the camera is still where the screen before left it
    this.dark = 0;
    this.after = new Map(); // what changes behind the dark: 'aircraft', 'place', 'skip'
    this.shut = false;
    this.want = null; // which doors should stand open
    this.near = 0; // the lens of the open air, given back on leaving
  }

  /** Which aircraft stands there now; null: none, and the hall is not to be seen. */
  show(id) { if (id && this.ready) this.sound.lamps(); this.ready = id; if (!id) this.after.clear(); }

  /** An aircraft stands there, or will as soon as it is dark. */
  get filled() { return !!this.ready || this.after.has('aircraft'); }

  /** A blink; `change` runs while it is dark. Asked for again before it is, the first one counts; changes of other kinds share the dark. */
  blink(change, what = 'aircraft') { if (!this.after.has(what)) this.after.set(what, change); }

  /** Shut the doors, and say when they are: the world behind them may change then. `shut = false` lets them open again. */
  close() {
    this.shut = true;
    return !this.entered || this.stage.doorRear + this.stage.doorFront === 0;
  }

  /** Look from one of HALL_SHOTS. */
  look(view, sec = 0.9) {
    this.view = view;
    this.from = this.at;
    this.t = this.at ? 0 : 1;
    this.sec = readReducedMotion() ? 0.001 : sec;
    this.yawTo = this.tiltTo = this.zoomTo = 0;
  }

  orbit(dx, dy) {
    this.yawTo -= dx;
    this.tiltTo = clamp(this.tiltTo + dy, -0.35, 0.8);
    this.idle = 0;
  }

  lens(d) { this.zoomTo = clamp(this.zoomTo + d, -0.6, 0.45); this.idle = 0; }

  /** One continuous shot out of the door; `go` starts the flight at leaveSpeed. A second call skips to it. */
  launch(go) {
    if (this.launching) { this.launching.skip = true; return; }
    this.launching = { t: 0, go, phase: 'flank' };
    this.sound.start(this.ready);
    this.look('flank', 1.4);
  }

  /** Does a door opening or its edge stand in the picture? Then the hall may not turn. */
  doorsInSight(camera) {
    const { corner } = this;
    const [half, height, rear, front] = this.room();
    for (const z of [rear, front]) {
      for (const x of [-half, -half / 2, 0, half / 2, half]) {
        for (const y of [0, height]) {
          corner.set(x, y, z).applyMatrix4(this.frame).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
          if (corner.z <= 1 && corner.z >= -1 && Math.abs(corner.x) < 1.05 && Math.abs(corner.y) < 1.3) return true;
        }
      }
    }
    return false;
  }

  room() { return hallSize(this.ready ?? useFlyStore.getState().aircraftId).room; }

  update(dt, flight, camera, k) {
    const { runtime, stage } = this;
    const covered = !this.entered || !this.ready || this.after.size > 0;
    this.dark = covered ? Math.min(1, this.dark + dt / DARK_SEC) : Math.max(0, this.dark - dt / LIGHT_SEC);
    stage.dip = this.dark;
    if (this.dark === 1) {
      this.entered = true;
      const changes = [...this.after.values()];
      this.after.clear();
      for (const change of changes) change();
    }
    if (!this.entered) return;
    this.near ||= camera.near;
    const id = this.ready ?? stage.aircraftId ?? useFlyStore.getState().aircraftId;
    const facts = aircraftFacts(id);
    const size = hallSize(id);
    const dest = runtime.staging?.dest ?? useFlyStore.getState().spawn?.dest;
    const heading = (dest ? dest.headingDeg * RAD : flight.heading) + (this.turned ? 0 : Math.PI);
    hallFrame(this.frame, flight.pos, heading, k, facts.clearanceM);
    Object.assign(stage, { inHall: true, frame: this.frame, k, heading, heroShown: true, clearRadiusM: size.big ? 130 : 60 });
    stage.hours = dest ? hoursAt(dest) : 0;

    // The doors are the loading screen: they stand open only on a world that is there, or has kept us waiting too long.
    const { staging } = runtime;
    const there = this.there = !staging || staging.ready || staging.launched || !staging.warped || performance.now() - staging.since > (holdCapMs('warp') ?? Infinity);
    const world = !!this.ready && !this.shut && there;
    const out = this.launching?.phase === 'tail' || this.launching?.phase === 'push';
    const want = [world && !(out && this.turned) ? 1 : 0, world ? 1 : 0];
    if (this.want && (want[0] !== this.want[0] || want[1] !== this.want[1])) this.sound.doors(DOOR_SEC);
    this.want = want;
    stage.doorRear = toward(stage.doorRear, want[0], dt / DOOR_SEC);
    stage.doorFront = toward(stage.doorFront, want[1], dt / DOOR_SEC);
    stage.lamps = toward(stage.lamps, this.ready ? 1 : 0.08, dt / LAMP_SEC);

    if (this.launching) {
      this.step(dt, flight, camera, world);
      if (!this.entered) return; // the flight has begun and the hall is reset: the picture on the screen is FLIGHT's now
    }
    this.t = Math.min(1, this.t + dt / (this.sec || 0.9));
    this.idle += dt;
    this.yaw = damp(this.yaw, this.yawTo, dt, 0.12);
    this.tilt = damp(this.tilt, this.tiltTo, dt, 0.12);
    this.zoom = damp(this.zoom, this.zoomTo, dt, 0.12);
    const flank = this.view === 'flank';
    const shot0 = flank ? flankShot(facts, size, camera.aspect) : HALL_SHOTS[size.big ? `${this.view}L` : this.view] ?? HALL_SHOTS[this.view];
    const scale = flank || (size.big && HALL_SHOTS[`${this.view}L`]) ? 1 : size.scale;
    const goal = round(shot0);
    // The words need their ground: only the shots that stand beside them are fitted.
    const fit = FITTED.has(this.view) ? (this.fits[`${id}/${this.view}/${camera.aspect.toFixed(1)}`] ??= fitShot(shot0, facts, scale, size.room[3], camera.aspect)) : { dist: scale, fov: goal.fov, nx: goal.nx };
    goal.dist *= fit.dist;
    goal.nx = fit.nx;
    goal.fov = fit.fov;
    goal.look = goal.look.map((v) => v * scale);
    if (stage.slide) goal.fov += 9 * (stage.slide / this.catapult().run); // the walls run past
    const drift = this.launching || readReducedMotion() ? 0 : Math.min(1, Math.max(0, (this.idle - 6) / 4)) * 3.5 * RAD * Math.sin(this.idle * 0.16);
    goal.az += this.yaw + drift;
    goal.el = clamp(goal.el + this.tilt, -0.02, 1.2);
    goal.fov = clamp(goal.fov * Math.exp(this.zoom), flank ? 6 : 18, 46);
    this.at = this.from && this.t < 1 ? between(this.from, goal, ease(this.t)) : goal;
    const shot = unround(this.at);
    const [half, , rear, front] = size.room;
    shot.eye[0] = clamp(shot.eye[0], -half - 2.5, half + 2.5);
    shot.eye[1] = Math.max(0.5, shot.eye[1]);
    shot.eye[2] = clamp(shot.eye[2], front + 1.2, rear - 1.2);
    shot.near = Math.hypot(shot.eye[0], shot.eye[2]) < 0.6 * facts.lengthM ? 0.7 : undefined;
    hallCamera(camera, this.frame, shot);
  }

  catapult() { return hallSize(this.ready ?? useFlyStore.getState().aircraftId).big ? CATAPULT.big : CATAPULT.small; }

  /** Speed at which the flight takes over, m/s. */
  get leaveSpeed() { const { push, run } = this.catapult(); return Math.sqrt(2 * push * run); }

  step(dt, flight, camera, world) {
    const l = this.launching;
    const { stage } = this;
    const { push, run } = this.catapult();
    l.t += dt;
    l.age = (l.age ?? 0) + dt;
    stage.spool = Math.min(1, l.age / 2.4) ** 1.5;
    if (l.phase === 'push' || (l.phase === 'tail' && this.t > 0.6 && world && stage.doorFront > 0.6)) stage.reheat = 1; // the flame stands before the hook lets go
    // The twin that will fly burns along unseen, so that its flame is there when it takes over.
    const { flightState } = this.runtime;
    if (flightState) Object.assign(flightState, { spool: stage.spool, reheat: stage.reheat });
    if (l.phase === 'flank') {
      // The room turns half round while the picture holds nothing but the flank: from now on the nose points at the place.
      // The sun, which will come from the other side, goes before and comes after.
      if (!this.turned && this.t > 0.55) stage.sun = toward(stage.sun, 0, dt / 0.15);
      if (!this.turned && this.t > 0.72 && !stage.sun && !this.doorsInSight(camera)) this.turned = true;
      if (this.t >= 1) {
        this.turned = true;
        l.phase = 'tail';
        this.look('rear', 1.2);
      }
    } else if (l.phase === 'tail') {
      if (this.t >= 1 && world && stage.doorFront >= 1) { l.phase = 'push'; l.t = 0; this.sound.shot(); }
    } else if (l.phase === 'push') stage.slide = 0.5 * push * l.t * l.t;
    if (this.turned) stage.sun = toward(stage.sun, 1, dt / 0.25);
    if (l.skip && world && !l.cut) {
      // Behind a short dark (HudRig.jsx lets it out again): the last moment of the run, seen from behind the tail.
      l.cut = true;
      this.blink(() => {
        this.turned = true;
        this.view = 'rear';
        this.from = null;
        this.t = stage.sun = stage.spool = stage.reheat = 1;
        Object.assign(l, { phase: 'push', t: Math.sqrt((2 * run) / push) - 2 * dt });
      }, 'skip');
    }
    if (stage.slide >= run) {
      const { go } = l;
      // The start moves the origin, and may set the aircraft a few metres higher. The picture on the screen stays round it:
      // here the camera counts in absolute coordinates, which the origin's own move of the camera knows nothing of.
      const eye = camera.position.clone().sub(flight.pos);
      this.launching = null;
      go();
      camera.position.copy(flight.pos).add(eye);
      this.runtime.flightState?.pos.copy(flight.pos); // FLIGHT writes it again only in the next frame, and its rig starts from it
      if (flight.presentation) flight.presentation.pitchOffset = flight.dynamics?.settleNose?.(0) ?? 0; // it is drawn level in this frame, too
      this.runtime.titleCam.handOver(ABSOLUTE); // after the flight has its heading: FLIGHT's rig eases out of this picture relative to it
    }
  }
}
