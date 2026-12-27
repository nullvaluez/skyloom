import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { useFlyStore } from '../../../../../stores/fly-store';
import { cameraModelSize } from '../../../camera-framing.js';
import { easesByItself } from '../../../camera-transition.js';
import { CAMERA, CANVAS } from '../../../fly-constants.js';
import { readReducedMotion } from '../../../immersive.js';
import { getTrueScaleK } from '../../../true-scale.js';
import { playerSettings } from '../../screens/player-settings.js';
import { clamp, lag, smooth } from '../core.js';
import { flightSettings } from '../settings.js';
import { outlineOf } from './outline.js';
import { Shake, rough } from './shake.js';
import { Spring, follow } from './spring.js';
import { fromScene, setNear, toScene } from './true-frame.js';

/**
 * The chase camera. One rule decides the frame: THE MIDDLE OF THE SCREEN IS WHERE YOU ARE GOING. The aircraft flies
 * beside that line, never on it, seen from a few degrees off its tail and a little above. The standing offsets live
 * in the camera's own rolled frame, so the picture holds in any bank. Works in true metres relative to the aircraft,
 * from runtime.flightState alone. Pairs are [16:9, 32:9], mixed by the aspect in between.
 */
export const CHASE = {
  wideTan: 0.815, // lens of a 32:9 screen against the player's 16:9 setting, as a ratio of tangents
  span: [0.5, 0.7], spanHeavy: [0.56, 0.78], close: 1.25, // wingspan as a share of the frame height, over 40 m long, "Close"
  psi: [9, 14], elevation: [10.5, 10], // degrees the eye stands off the tail, and above the path
  horizonY: [0.09, 0.08], horizonRush: 0.07, // the level horizon, half heights above the middle; higher where the ground races past
  horizonRace: 0.05, elevationRace: 5, fovRace: 5, // where the ground races past: the horizon climbs further, the eye sinks to so many degrees above the path and the lens opens
  turnKeep: 0.7, elevationLow: 8.5, elevationFlat: 6, elevationDeck: 4.5, // share of psi left in a full turn; elevation near the ground and walls; more of it for a flat wing; on a runway, where the wheels are what one looks at
  lagOmega: 8, lagMaxDeg: 12, lagPushDeg: 3, leadSec: 0.25, leadMaxDeg: 7, leadOmega: 5, // the boom hangs behind the path, little in a push; the view looks into the turn
  sideOmega: 1.5, sideHold: 0.35, // seconds of a real turn the other way before a fighter crosses the frame; types that roll more slowly take longer
  onWings: 0.75, onWingsMax: 75, aboveFree: 5, aboveKeep: 0.7, // in a turn the eye stands above the wings rather than above the horizon, this share, up to these degrees; degrees their upper side may show, and what is taken off for more
  rollMaxDeg: [44, 34], rollOmega: 5.5, // the horizon tilts with the wings, this far at knife-edge
  fovSpeed: 11, fovSurge: 7, fovLow: 3, fovRush: 6, // degrees at the airframe's limit, at the moment the burner lights, near the ground, when it races past
  weight: 5.5, weightMax: 0.15, weightAt: 19, // the eye is heavy: rad/s it answers with, spans it may stay behind, m/s2 that take most of that
  breath: { sec: 16, psi: 0.7, up: 4.5, far: 0.13, sky: 0.045, pan: 4 }, // in a long level stretch the eye wanders by itself: s from one place to the next; share of psi, degrees up and down, share of the distance, half heights of the horizon, degrees it looks aside
  ride: { follow: 1.3, share: 0.55, roll: 0.75 }, // the air carries the aircraft, not the eye: that comes after it, 1/s, this much of the way, and the horizon keeps out of so much of its rocking
  company: { at: 0.44, most: [16, 27], near: 0.9 }, // somebody flies beside us: he stands at this share of the half width of the picture, for which the view turns aside by so many degrees at most (16:9, 32:9)
  float: 0.009, floatAir: 0.03, // share of the distance the aircraft drifts through the picture in still and in rough air; the view itself stays steady
  surgeBack: 0.38, brakeIn: 0.16, washout: 0.65, speedBack: 0.1, loadBack: 0.3, // share of the distance; how much of a lasting push the camera makes good
  boxX: [0.38, 0.66], boxTurn: [0.36, 0.5], // how far aside the aircraft may stand, half heights, level and in a hard turn
  boxY: [-0.5, 0.3], boxTurnY: [-0.22, -0.05], hull: 0.9, sinkOmega: 9, // the same for its middle, lowest and highest; the edge no part of it may cross
};

/** Between towers. aheadSec: how early the eye reacts to a corner; asideM: the room a lens needs beside it; shortest: share of the boom that always stays. */
const WALLS = { aheadSec: 0.28, asideM: 2.5, shortest: 0.45 };
const DEG = Math.PI / 180;
const mix = MathUtils.lerp;
const Y = new Vector3(0, 1, 0);
const fwd = new Vector3();
const look = new Vector3();
const right = new Vector3();
const wing = new Vector3();
const U = new Vector3();
const R = new Vector3();
const axis = new Vector3();
const level = new Vector3();
const orbit = new Vector3();
const trail = new Vector3();
const m = new Matrix4();
const dq = new Quaternion();
const inv = new Quaternion();
const orbitQ = new Quaternion();
const ORIGIN = new Vector3();

const EDGE = 0.94; // half heights from the middle: no end of the aircraft goes further out
/** How far something that stands `out` half heights from the middle is beyond that, beginning softly. */
const lack = (out) => {
  const over = out - EDGE;
  return over <= -0.05 ? 0 : over >= 0.05 ? over : (over + 0.05) ** 2 / 0.2;
};

export class ChaseRig {
  /** `runway` films taxi, take-off roll and landing: the game's own ChaseCamera. */
  constructor(runway) {
    this.runway = runway;
    this.state = this.around = this.seat = null; // set by service.js
    this.landing = null; // the eye of a landing (landing-rig.js), with FINISH_LANDING on
    this.company = null; // who flies beside us (../../aircraft/near/company.js)
    this.pan = 0; // rad the view is turned aside for him
    this.zoom = 1;
    this.clock = 0;
    this.rests = this.breath = 0; // s without a hand in level flight; how much the eye wanders for it
    this.race = 0;
    this.fit = 1; // how much farther off than planned this aircraft stands, to be whole in the picture
    this.room = 1; // and this moment of its flight
    this.minZoom = 0.35;
    this.referenceDistanceM = 0; // unzoomed distance, for the engine sound
    this.rest = { x: 0, halfW: 0.5 };
    this.off = new Vector3();
    this.q = new Quaternion();
    this.fov = 55;
    this.boom = new Vector3();
    this.boomV = new Vector3();
    this.rate = new Vector3();
    this.spin = 0; // 1: falling and going round
    this.aim = new Vector3(); // where the view goes meanwhile
    this.lead = new Vector3();
    this.leadV = new Vector3();
    this.up = new Vector3();
    this.behind = new Vector3(); // m the eye has not followed yet
    this.behindV = new Vector3();
    this.steady = new Vector3(); // m/s2 it has got used to
    this.ridden = { x: 0, y: 0 }; // m the eye has followed what the air does to the aircraft
    this.roll = new Spring(0, CHASE.rollOmega);
    this.side = new Spring(1, CHASE.sideOmega);
    this.sink = new Spring(0, CHASE.sinkOmega); // how far the view is turned down for the whole aircraft to be in it
    this.more = new Spring(0, 16); // degrees the eye stands lower because the wings show enough of themselves
    this.sideTo = 1;
    this.shake = new Shake();
    this.shown = { off: new Vector3(), q: new Quaternion(), fov: 55 };
    this.from = { off: new Vector3(), q: new Quaternion(), fov: 55, t: 1, sec: 1 };
    this.look = { yaw: 0, pitch: 0 };
    this.snap();
  }

  /** Start again from the ideal place on the next update: a warp, or another camera had the picture. */
  snap() {
    this.ready = false;
    this._freeAmt = this.look.yaw = this.look.pitch = 0; // _freeAmt: 1 while the player looks around (read by the HUD)
    if (!this.seeded) this.from.t = 1; // leaving the title snaps once more after the seed
    this.landing?.snap();
    this.runway.snap();
  }

  /** Start from somebody else's picture and ease into the chase. eye and look are absolute scene points (x and z as in flight.pos), fovDeg is vertical. */
  seed({ eye, look: at, fovDeg }, sec = 0.9) {
    const s = this.state;
    const { from } = this;
    this.snap();
    this.seeded = true;
    easesByItself();
    from.off.set((eye.x - s.pos.x) / s.k, eye.y - s.pos.y, (eye.z - s.pos.z) / s.k);
    axis.set((at.x - s.pos.x) / s.k, at.y - s.pos.y, (at.z - s.pos.z) / s.k);
    from.q.setFromRotationMatrix(m.lookAt(from.off, axis, Y));
    // The aircraft keeps the side of the picture it is on.
    const aside = axis.set(1, 0, 0).applyQuaternion(from.q).dot(from.off) / from.off.length();
    if (Math.abs(aside) > 0.05) this.sideTo = Math.sign(aside);
    from.fov = fovDeg;
    from.t = 0;
    from.sec = sec;
  }
  /** The same, from the camera that has the picture now. */
  seedFrom(camera, anchor, sec) {
    const { x, y, z } = camera.position;
    camera.getWorldDirection(axis);
    this.seed({ eye: { x: x + anchor.x, y, z: z + anchor.z }, look: { x: x + anchor.x + axis.x * 1e3, y: y + axis.y * 1e3, z: z + anchor.z + axis.z * 1e3 }, fovDeg: camera.fov }, sec);
  }
  blendFromShown(sec) {
    this.from.off.copy(this.shown.off);
    this.from.q.copy(this.shown.q);
    this.from.fov = this.shown.fov;
    this.from.t = 0;
    this.from.sec = sec;
  }

  /** The wheel. Away from the aircraft is positive. Returns true to sit down, false to leave the seat, null for neither. */
  scroll(delta, seated, seatAvailable) {
    if (!delta || (seated && this.seat.scroll(delta))) return null; // in the seat the wheel is a reading glass first
    const next = (seated ? this.minZoom : this.zoom) * Math.exp(clamp(delta * 0.002, -3, 3));
    this.zoom = clamp(next, this.minZoom, 5);
    if (seated) return false;
    return next < this.minZoom && seatAvailable ? true : null;
  }

  update(dt, view, camera, freeLook, k, groundSignal, held = false) {
    const s = this.state;
    if (!s) return;
    if (held) dt = 0;
    this.seeded = false;
    const kt = getTrueScaleK();
    const ops = view.operations;
    // The runway camera films wheels, the landing and the first metres after lift-off.
    const onRunway = !this.landing && view.path == null && !!ops?.profile && (ops.grounded || ops.phase === 'approach' || (ops.lowSpeed && s.agl < (this.onRunway ? 45 : 25)));
    if (this.ready && onRunway !== this.onRunway) this.blendFromShown(1.4);
    this.onRunway = onRunway;
    if (onRunway) {
      this.runway.update(dt, view, camera, freeLook, k, groundSignal, held);
      this.off.set((camera.position.x - s.pos.x) / k, camera.position.y - s.pos.y, (camera.position.z - s.pos.z) / k);
      fromScene(camera.quaternion, kt, this.q);
      this.fov = this.runway.fov;
      this.referenceDistanceM = this.runway.referenceDistanceM;
      this.zoom = this.runway.zoom = clamp(this.zoom, this.runway.minZoom, 5);
      this.minZoom = this.runway.minZoom;
      this._freeAmt = this.runway._freeAmt;
      this.ready = true;
      this.boom.set(0, 0, 0); // the free camera starts from the path when it takes over
    } else {
      this.quick = clamp(0.47 / (90 / view.dynamics.F.roll + 1 / view.dynamics.F.wp), 0.2, 1); // how fast its wings swing over, against the fighter's
      const size = cameraModelSize(view) ?? { width: view.dynamics.F.b, height: view.cfg.lengthM * 0.25, length: view.cfg.lengthM };
      const outline = outlineOf(view.cfg.aircraftId);
      this.compose(dt, s, camera.aspect, size, outline, freeLook);
      this.landing?.join(dt, s, this, view, camera.aspect, size, outline);
    }

    const { shown, from } = this;
    shown.off.copy(this.off);
    shown.q.copy(this.q);
    shown.fov = this.fov;
    if (from.t < 1) {
      from.t = Math.min(1, from.t + dt / from.sec);
      const e = MathUtils.smootherstep(from.t, 0, 1);
      shown.off.lerpVectors(from.off, this.off, e);
      shown.q.slerpQuaternions(from.q, this.q, e);
      shown.fov = mix(from.fov, this.fov, e);
    }
    camera.position.set(s.pos.x + shown.off.x * k, s.pos.y + shown.off.y, s.pos.z + shown.off.z * k);
    if (!onRunway) {
      const { ridden } = this;
      const { ride } = s;
      const { follow: rate, share } = CHASE.ride;
      ridden.x = lag(ridden.x, share * ride.x, rate, dt);
      ridden.y = lag(ridden.y, share * ride.y, rate, dt);
      const aside = (ridden.x - ride.x) * k;
      camera.position.x += Math.cos(s.track) * aside;
      camera.position.z += Math.sin(s.track) * aside;
      camera.position.y += ridden.y - ride.y;
    }
    inv.copy(shown.q);
    if (!onRunway && !readReducedMotion()) {
      this.shake.apply(s, inv, dt, shown.fov, view.cfg.lengthM > 40);
      // The wheels stop the aircraft and not the eye: it drops a little further and comes back.
      const { x: drop } = this.shake.drop;
      if (Math.abs(drop) > 1e-3) {
        const size = clamp(shown.off.length() / 25, 1, 3);
        camera.position.y += Math.max(size * drop, -0.35 * Math.max(0, s.agl + shown.off.y));
        inv.multiply(dq.setFromAxisAngle(axis.set(1, 0, 0), 2.2 * drop * DEG));
      }
    }
    toScene(inv, kt, camera.quaternion);
    // Between walls a facade stands beside the lens: draw it, do not cut it open.
    this.close = s.near < (this.close ? 75 : 45);
    setNear(camera, this.close ? 0.7 : CANVAS.near);
    if (Math.abs(camera.fov - shown.fov) > 1e-3) {
      camera.fov = shown.fov;
      camera.updateProjectionMatrix();
    }
  }

  /** The free-flight picture: this.off, this.q and this.fov, in true metres round the aircraft. */
  compose(dt, s, aspect, size, outline, freeLook) {
    const C = CHASE;
    const still = readReducedMotion();
    const wide = smooth(1.78, 3.4, aspect);
    const pick = (pair) => mix(pair[0], pair[1], wide);
    const centred = flightSettings().camera === 'centred';
    const start = !this.ready || this.boom.lengthSq() === 0; // as if it had followed this flight for a while: a cut into a hard turn is a picture of a hard turn
    const ease = (was, to, rate) => (start ? to : lag(was, to, rate, dt));
    const swing = (spring, to, omega) => {
      if (start) Object.assign(spring, { x: to, v: 0 });
      return spring.step(to, dt, omega);
    };
    // Over the ground, not through the air: parked in a gale it stands, and ahead is where the nose points.
    const over = s.vel.length();
    const going = smooth(2, 12, over);
    fwd.set(Math.sin(s.heading), 0, -Math.cos(s.heading));
    if (going) fwd.multiplyScalar(1 - going).addScaledVector(s.vel, going / over).normalize();
    // In a spin the path is a fall and the nose goes round and round: the eye keeps its side and the horizon, and the aircraft turns before it.
    const spins = smooth(0.8, 1, s.alpha / s.alphaMax) * smooth(0.7, 1.5, Math.abs(s.p * Math.cos(s.alpha) + s.r * Math.sin(s.alpha)));
    if (start || this.spin < 0.02) this.aim.copy(start ? fwd : this.boom).setY(0).normalize().setY(-0.14).normalize();
    this.spin = start ? 0 : lag(this.spin, spins, spins > this.spin ? 5 : 0.6, dt);
    fwd.lerp(this.aim, this.spin).normalize();
    const calm = 1 - this.spin;
    if (start) {
      this.rate.copy(s.pathRate);
      this.lead.copy(s.pathRate);
      this.leadV.set(0, 0, 0);
      const turns = this.rate.length();
      this.boom.copy(fwd);
      this.boomV.crossVectors(this.rate, fwd);
      if (turns > 1e-3) this.boom.applyAxisAngle(axis.copy(this.rate).divideScalar(turns), -Math.min((2 * turns) / C.lagOmega, C.lagMaxDeg * DEG));
      this.up.copy(Y);
      this.behind.set(0, 0, 0);
      this.behindV.set(0, 0, 0);
      this.steady.crossVectors(s.pathRate, s.vel);
      this.lift = this.turnT = 0;
      this.share = 1; // of its place beside the path, that walls leave the eye; at 0 it follows in the trail
      this.walls = [1, 1]; // the same, now and in a moment
      this.tuck = 1; // the share of the boom left when even the trail is not free
      this.base = 0;
      this.ready = true;
    }

    // ---- the boom: the direction of flight, seen through a spring ----
    follow(this.boom, this.boomV, fwd, C.lagOmega, dt);
    this.boom.normalize();
    const behind = Math.acos(clamp(this.boom.dot(fwd), -1, 1));
    if (behind > C.lagMaxDeg * DEG) this.boom.applyQuaternion(dq.setFromAxisAngle(axis.crossVectors(this.boom, fwd).normalize(), behind - C.lagMaxDeg * DEG));
    this.rate.lerp(s.pathRate, 1 - Math.exp(-5 * dt)); // gusts shake the aircraft, not the view

    // ---- up: carried along the path, eased back to the horizon; through a loop it stays the pilot's up ----
    this.up.addScaledVector(this.boom, -this.up.dot(this.boom)).normalize();
    level.copy(Y).addScaledVector(this.boom, -this.boom.y);
    // The nose passes the vertical long before the path does, so ask the wings which way is up, not the angles.
    if ((s.inverted || Math.abs(this.boom.y) > 0.55) && calm > 0.5 && axis.set(0, 1, 0).applyQuaternion(s.q).dot(level) < 0) level.negate();
    const flat = level.length();
    if (flat > 0.08) {
      level.normalize();
      if (start) this.up.copy(level);
      const angle = Math.atan2(axis.crossVectors(this.up, level).dot(this.boom), this.up.dot(level));
      this.up.applyAxisAngle(this.boom, clamp(angle * (1 - Math.exp(-3.2 * dt)), -2.6 * dt, 2.6 * dt) * smooth(0.08, 0.6, flat));
    }
    // Neither a push nor a change from one turn to the other may bring the eye under the wings: from there the aircraft
    // stands before everything, and between the two it is a thin line.
    wing.set(1, 0, 0).applyQuaternion(s.q).addScaledVector(this.boom, -wing.dot(this.boom)).normalize();
    const under = Math.asin(clamp(-axis.crossVectors(this.boom, fwd).dot(wing), -1, 1)) / (C.lagPushDeg * DEG);
    if (under > 0) for (const v of [this.boom, this.up]) v.applyAxisAngle(wing, (Math.tanh(under) - under) * C.lagPushDeg * DEG);
    right.crossVectors(this.boom, this.up).normalize();

    // ---- signals ----
    const load = clamp((s.n - 1) / 7, 0, 1);
    let push = still ? 0 : clamp(s.ax / 1.1, load - 1, 1); // the drag of a hard turn is no brake
    if (this.landing) push = this.pushed = ease(this.pushed, push, 12); // the burner goes out between two pictures, the eye takes a tenth of a second to notice
    // Acceleration is felt when it changes: the aircraft leaps ahead, and the camera makes up most of it in a few seconds.
    this.settled = ease(this.settled, push, 0.55);
    // It leaps at once and is caught up with slowly: an eye that rushes in on a closed throttle is a blow nobody asked for.
    const felt = Math.max(-0.9, push - C.washout * this.settled);
    this.surge = ease(this.surge, felt, felt > Math.max(0, this.surge) ? 9 : felt < 0 && this.surge < 0 ? 3.2 : 2);
    this.air = ease(this.air, s.speed01, 1.8);
    this.load = ease(this.load, load, 3);
    this.low = ease(this.low, 1 - smooth(60, 320, Math.min(s.agl, s.near * 1.6)), 2.5); // near anything
    this.tight = ease(this.tight, 1 - smooth(40, 200, s.near), 2.5); // near walls
    this.rush = ease(this.rush, still ? 0 : smooth(1.2, 6, s.rush), 2.5); // the land streams past
    this.race = still ? 0 : s.race * flightSettings().strain; // and more with every knot, as far as the player wants it in his stomach
    this.deck = ease(this.deck, s.grounded ? 1 : smooth(0.5, 1, s.surf.gear) * smooth(16, 3, s.agl), 1.4);
    this.zoomNow = ease(this.zoomNow, this.zoom, 12);
    const bendX = Math.tanh(-this.rate.dot(this.up) / 0.34);
    const bend = Math.tanh(this.rate.length() / 0.34);
    // A picture that stands for a minute is a stare: after a few quiet seconds the eye begins to wander, further in wind, not near the ground, and it is back in its place with the first touch of the stick.
    const rests = !still && !s.grounded && Math.abs(s.n - 1) < 0.3 && bend < 0.12 && Math.abs(s.stick.x) + Math.abs(s.stick.y) < 0.06;
    this.rests = rests ? this.rests + dt : 0;
    this.breath = start ? 0 : lag(this.breath, smooth(4, 14, this.rests) * (1 - 0.75 * this.low) * (0.75 + 0.35 * smooth(4, 18, s.wind.length())), rests ? 0.6 : 1.8, dt);
    const roams = (seed) => this.breath * rough(this.clock / C.breath.sec, seed);
    // The side of the frame the aircraft lives on: the outside of the last real turn. From the first moment of a
    // turn the other way its place on the old side fades, so that a reversal is one movement across the picture.
    const now = Math.abs(s.asked) > 0.25 ? s.asked : -s.pathRate.dot(this.up);
    this.turnT = Math.abs(now) > 0.1 && Math.sign(now) !== this.sideTo ? this.turnT + dt : 0;
    this.turning = start ? Math.abs(bendX) : Math.max(lag(this.turning, Math.abs(bendX), 7, dt), this.turning - (this.turnT ? 0 : 2.2 * dt));
    const hold = C.sideHold / this.quick;
    if (this.turnT > hold) {
      this.sideTo = Math.sign(now);
      this.turnT = 0;
    }
    const side = swing(this.side, this.turnT ? this.sideTo * (1 - smooth(0, hold, this.turnT)) : this.sideTo, this.turnT ? 9 * this.quick : C.sideOmega + 3 * Math.abs(bendX));

    // ---- the horizon follows the wings and stops short of them; against the rig's own up, so a loop has none ----
    const lean = still ? 0 : -(axis.set(1, 0, 0).applyQuaternion(s.q).dot(this.up) + C.ride.roll * Math.cos(s.bank) * s.ride.roll) * pick(C.rollMaxDeg) * calm * DEG * smooth(0.05, 0.5, flat);
    const roll = swing(this.roll, lean);
    U.copy(this.up).applyAxisAngle(this.boom, roll);
    R.copy(right).applyAxisAngle(this.boom, roll);
    // How far the wings lean past the picture; nothing again once they are upside down in it.
    axis.set(0, 1, 0).applyQuaternion(s.q);
    const past = still ? 0 : Math.atan2(axis.dot(R), axis.dot(U)) / DEG;
    const above = Math.asin(clamp(-this.boom.dot(axis), -1, 1)) / DEG; // degrees the path is seen from above the wings

    // ---- lens and distance ----
    const lens = playerSettings().fovDeg;
    const tan0 = Math.tan((lens * DEG) / 2) * mix(1, C.wideTan, wide);
    const base = (2 * Math.atan(tan0)) / DEG;
    const rush = C.fovRush * this.rush + C.fovRace * this.race;
    const fov = still ? base : base + C.fovSpeed * this.air ** 1.4 + C.fovSurge * Math.max(0, this.surge) + C.fovLow * this.low + rush;
    this.fov = ease(this.fov, fov, 5);
    const t = Math.tan((this.fov * DEG) / 2);
    const span = pick(size.length > 40 ? C.spanHeavy : C.span) * (useFlyStore.getState().chaseFraming === 'close' ? C.close : 1);
    const ideal = Math.max(size.width / (2 * tan0 * span), size.length * 1.06);
    this.base = this.base ? lag(this.base, ideal, 3, dt) : ideal;
    this.referenceDistanceM = this.base;
    this.minZoom = clamp((size.length * 0.58) / this.base, 0.12, 0.95);
    // Where the ground races past, the lens widens and the eye moves up to the aircraft with it: the land flees faster, the aircraft keeps its size.
    const L = this.base * this.fit * this.room * Math.max(this.minZoom, this.zoomNow) * (tan0 / Math.tan(((base + rush) * DEG) / 2)) *
      (1 + C.breath.far * roams(43) + C.speedBack * this.air + C.loadBack * this.load + (this.surge > 0 ? C.surgeBack * (1 - 0.6 * this.turning) : C.brakeIn) * this.surge);

    // ---- the eye: behind the boom, swung toward the inside of a turn, a little above ----
    // Near walls it comes most of the way back behind the tail: judge the gap by the wings.
    const psi = centred ? 0 : pick(C.psi) * side * mix(1, C.turnKeep, this.turning) * (1 - 0.5 * this.tight - 0.15 * this.low) * (1 + C.breath.psi * roams(41)) * DEG;
    const high = C.breath.up * roams(42) + mix(mix(pick(C.elevation), C.elevationLow, this.low), C.elevationRace, this.race) + C.elevationFlat * smooth(0.16, 0.07, size.height / size.width);
    // Above the wings in a turn, so that a reversal swings it over with them and it never looks along them.
    const tip = this.turning * calm * Math.sign(past) * Math.min(Math.abs(past), C.onWingsMax, (180 - Math.abs(past)) * 0.7) * DEG;
    // It stands lower where a hard pull shows their upper side already, higher where they would show the lower one.
    const stands = mix(high, C.elevationDeck, this.deck);
    const more = (above > C.aboveFree ? C.aboveKeep * (above - C.aboveFree) : Math.min(above, 0)) * (1 - this.deck) * calm;
    const el = (stands - swing(this.more, clamp(more, -stands, 0.75 * stands))) * DEG;
    this.off.copy(this.boom).multiplyScalar(-Math.cos(el) * Math.cos(psi) * L)
      .addScaledVector(R, Math.cos(el) * Math.sin(psi) * L).addScaledVector(axis.copy(U).applyAxisAngle(this.boom, C.onWings * tip), Math.sin(el) * L);
    // The eye has weight: a pull or a gust moves the aircraft in the picture first, and the camera after it.
    axis.crossVectors(s.pathRate, s.vel);
    this.steady.lerp(axis, 1 - Math.exp(-1.6 * dt));
    const jolt = axis.sub(this.steady).length();
    axis.multiplyScalar(still || jolt < 1e-3 ? 0 : (-C.weightMax * Math.min(size.width, 1.2 * size.length) * Math.tanh(jolt / C.weightAt)) / jolt);
    follow(this.behind, this.behindV, axis, C.weight, dt);
    this.off.add(this.behind);
    this.clock += dt;
    const drift = still || s.grounded ? 0 : L * (C.float + C.floatAir * s.turb);
    this.off.addScaledVector(R, drift * rough(0.17 * this.clock, 31)).addScaledVector(U, 0.7 * drift * rough(0.21 * this.clock, 32)).addScaledVector(this.boom, 1.5 * drift * rough(0.11 * this.clock, 33));
    this.clear(dt, s, size);
    this.rest.x = centred ? 0 : Math.tan(pick(C.psi) * DEG) / tan0;
    this.rest.halfW = span;

    // ---- the view: the flight path, led into the turn, with the horizon at its height ----
    follow(this.lead, this.leadV, s.pathRate, C.leadOmega, dt);
    look.copy(fwd);
    const lead = Math.min(C.leadMaxDeg * DEG, this.lead.length() * C.leadSec) * calm;
    if (lead > 1e-4) look.applyAxisAngle(axis.copy(this.lead).normalize(), lead);
    if (this.breath > 1e-3) look.applyAxisAngle(U, C.breath.pan * roams(45) * DEG);
    // Whoever flies beside us belongs in the picture: the eye goes over to our far side and looks a little toward him.
    const mate = this.company?.together > 0.01 && !centred && calm > 0.5 ? this.company : null;
    let pan = 0;
    if (mate) {
      const { rel } = mate;
      if (Math.abs(s.asked) < 0.25 && Math.abs(bendX) < 0.2 && mate.together > 0.4) this.sideTo = Math.sign(rel.x * R.x + rel.z * R.z) || this.sideTo;
      axis.set(rel.x, rel.y, rel.z).sub(this.off);
      const out = Math.atan2(axis.dot(R), axis.dot(look));
      const in_ = Math.atan((mate.at ?? C.company.at) * aspect * t);
      pan = -Math.sign(out) * clamp(Math.abs(out) - in_, 0, pick(C.company.most) * DEG) * smooth(0, 1, mate.together) * (Math.abs(out) < 2 ? 1 : 0);
    }
    this.pan = ease(this.pan, pan, 1.6);
    if (Math.abs(this.pan) > 1e-4) look.applyAxisAngle(U, this.pan);
    axis.crossVectors(look, U).normalize();
    look.applyAxisAngle(axis, -Math.atan((pick(C.horizonY) + C.horizonRush * this.rush + C.horizonRace * this.race + C.breath.sky * roams(44)) * t));
    this.q.setFromRotationMatrix(m.lookAt(ORIGIN, look, U));

    // ---- keep the whole aircraft in the picture: turn the view, never move the eye ----
    inv.copy(this.q).invert();
    axis.copy(this.off).negate().applyQuaternion(inv);
    const x = axis.x / -axis.z / t;
    const y = axis.y / -axis.z / t;
    let lowest = y;
    let highest = y;
    for (const end of outline) {
      axis.fromArray(end).applyQuaternion(s.q).sub(this.off).applyQuaternion(inv);
      const h = axis.y / Math.max(2, -axis.z) / t;
      lowest = Math.min(lowest, h);
      highest = Math.max(highest, h);
    }
    // In a hard turn the aircraft is the picture: nearer to the middle, and higher.
    const hard = this.turning ** 1.5;
    const limit = mix(pick(C.boxX), pick(C.boxTurn), hard) + Math.tan(Math.abs(this.pan)) / t;
    const knee = limit * mix(0.93, 0.6, hard);
    const cx = Math.abs(x) < knee ? x : Math.sign(x) * (knee + (limit - knee) * Math.tanh((Math.abs(x) - knee) / (limit - knee)));
    const missing = -C.hull - lowest;
    const middle = (lowest + highest) / 2;
    const place = clamp(middle, mix(C.boxY[0], C.boxTurnY[0], hard), mix(C.boxY[1], C.boxTurnY[1], hard));
    // Squeezed up to the tail the camera lets it be cut.
    const wanted = Math.max(place - middle, missing) * smooth(0.55, 0.95, this.tuck);
    const rise = swing(this.sink, wanted);
    // That spring is late for a sudden pull: what a tail or a fin then lacks to the edge of the screen is given at once.
    const cy = y + rise + (lack(-lowest - rise) - lack(highest + rise)) * smooth(0.55, 0.95, this.tuck);
    this.q.multiply(dq.setFromAxisAngle(Y, Math.atan(cx * t) - Math.atan(x * t)))
      .multiply(dq.setFromAxisAngle(axis.set(1, 0, 0), Math.atan(y * t) - Math.atan(cy * t)));
    // One that stands on its tail across the picture, out of a stall or over the top, needs more room than any view gives.
    this.room = ease(this.room, clamp((this.room * (highest - lowest)) / (2 * EDGE - 0.1), 1, 1.35), 3.5);
    // What the view cannot give, distance does, slowly and in level flight only: a long hull, a slow flight with the nose high.
    if (Math.abs(s.n - 1) < 0.4) this.fit = clamp(this.fit + 0.3 * clamp((missing - 0.06) / 0.1, -1, 1) * dt, 1, 1.5);
    this.lookAround(dt, s, freeLook, this.reach, el);
  }

  /** Right drag, or the right stick: an orbit round the aircraft, home again when it is let go. */
  lookAround(dt, s, freeLook, L, el) {
    const F = CAMERA.freeLook;
    const { look: turn } = this;
    const home = 4 / CAMERA.freeLookSnapbackSec;
    if (freeLook.active) {
      turn.yaw -= freeLook.dx * F.yawRate;
      turn.pitch = clamp(turn.pitch - freeLook.dy * F.pitchRate, F.minPitchRad, F.maxPitchRad);
      freeLook.dx = freeLook.dy = 0;
    } else {
      turn.yaw = lag(turn.yaw, 0, home, dt);
      turn.pitch = lag(turn.pitch, 0, home, dt);
    }
    this._freeAmt = lag(this._freeAmt, freeLook.active ? 1 : 0, freeLook.active ? F.blendLambda : home, dt);
    if (this._freeAmt < 1e-3) return;
    const a = s.heading + turn.yaw;
    const up = clamp(turn.pitch + el, -0.35, 1.5);
    orbit.set(-Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)).multiplyScalar(L);
    orbitQ.setFromRotationMatrix(m.lookAt(orbit, ORIGIN, Y));
    this.off.lerp(orbit, this._freeAmt).setLength(L);
    this.q.slerp(orbitQ, this._freeAmt);
    if (s.agl < L + 20) this.off.y = Math.max(this.off.y, (this.around.groundAt(s.pos.x + this.off.x * s.k, s.pos.z + this.off.z * s.k) ?? -Infinity) + 2 - s.pos.y);
  }

  /**
   * Before a wall comes between the eye and the aircraft, the eye leaves its place beside the path and falls in behind
   * the tail: the air the aircraft has just flown through is free. Only where even that is not, the boom gets shorter.
   * Hold the eye above the ground, and keep a hill from hiding the aircraft.
   */
  clear(dt, s, size) {
    const { around, off } = this;
    const there = (v) => v.set(s.pos.x + v.x * s.k, s.pos.y + v.y, s.pos.z + v.z * s.k);
    const walls = around.near < 160;
    if (walls) {
      const since = off.length() / Math.max(20, s.tas);
      trail.crossVectors(s.pathRate, s.vel).multiplyScalar(0.5 * since * since).addScaledVector(s.vel, -since);
      trail.y += 0.35 * size.height + 2;
      // To a point a little farther aside than the eye, for a lens sees walls before the eye is in them. Every other
      // frame from where the aircraft will be in a moment: the eye moves in while the corner is still coming. Not from
      // beyond a wall the aircraft is about to meet: that one is in front, and the picture of it must stay.
      const soon = s.frame % 2;
      let ahead = soon * WALLS.aheadSec;
      const rate = s.pathRate.length();
      if (rate > 1e-3) dq.setFromAxisAngle(axis.copy(s.pathRate).divideScalar(rate), 0.5 * rate * ahead);
      else dq.identity();
      const at = (sec) => orbit.copy(s.vel).multiplyScalar(sec).applyQuaternion(dq);
      if (soon) {
        const path = around.freeLine(s.pos, there(at(ahead)));
        if (path < 1) ahead *= 0.85 * path;
      }
      axis.copy(off).multiplyScalar(1.06);
      orbit.set(-this.boom.z, 0, this.boom.x).normalize();
      axis.addScaledVector(orbit, (axis.dot(orbit) < 0 ? -1 : 1) * WALLS.asideM);
      if (soon) axis.applyQuaternion(dq).applyQuaternion(dq); // the boom turns with the path
      at(ahead);
      axis.add(orbit);
      const seen = around.freeLine(there(orbit), there(axis));
      // A wall along the path stands as far aside as the line has come when it meets it.
      this.walls[soon] = seen < 1 ? Math.max(0, 0.92 * seen - WALLS.asideM / Math.max(4, off.distanceTo(trail))) : 1;
    } else this.walls.fill(1);
    const to = Math.min(...this.walls);
    this.share = lag(this.share, to, to < this.share ? 14 : 1.2, dt);
    let short = 1;
    if (walls && this.share < 0.999) {
      off.lerpVectors(trail, off, this.share);
      short = around.freeLine(s.pos, there(axis.copy(off).multiplyScalar(1.05)));
    }
    this.tuck = lag(this.tuck, short < 1 ? Math.max(WALLS.shortest, 0.92 * short) : 1, short < 1 ? 18 : 1.2, dt);
    off.multiplyScalar(this.tuck);
    this.reach = off.length();

    let lift = 0;
    let ground = -Infinity;
    if (s.agl < 2 * off.length() + 60) {
      const above = Math.min(Math.max(4, 0.3 * size.width), 0.6 * s.agl + 2);
      ground = around.groundAt(s.pos.x + off.x * s.k, s.pos.z + off.z * s.k) ?? -Infinity;
      const middle = around.groundAt(s.pos.x + off.x * 0.5 * s.k, s.pos.z + off.z * 0.5 * s.k) ?? -Infinity;
      lift = Math.max(0, ground + above - (s.pos.y + off.y), 2 * (middle + 0.5 * above - (s.pos.y + off.y * 0.5)));
    }
    this.lift = lag(this.lift, lift, lift > this.lift ? 12 : 2, dt);
    off.y = Math.max(off.y + this.lift, ground + 2 - s.pos.y);
  }
}
