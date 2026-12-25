import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { composeAircraftMatrix, groundHullOffset } from '../../../aircraft-pose.js';
import { readReducedMotion } from '../../../immersive.js';
import { renderView } from '../../../render-view.js';
import { DEFAULT_SEAT, seatLens, SEATS } from '../../cockpit/seats.js';
import { playerSettings } from '../../screens/player-settings.js';
import { clamp, lag, smooth } from '../core.js';
import { flightSettings } from '../settings.js';
import { Shake } from './shake.js';
import { Spring } from './spring.js';
import { toScene } from './true-frame.js';

/**
 * The pilot's head: runtime.seat. COCKPIT owns the seat, its lens and how far the head may go (SEATS), this file
 * the motion. The cabin hangs on the airframe; the head is a weight on a neck, pushed by the loads of the flight
 * state, and the eyes look round the bend. Metres in cabin axes (x right, y up, z aft), degrees where it says so.
 */
export const HEAD = {
  neck: 11, // rad/s of the critically damped neck: settled in 0.4 s
  sag: 0.026, nodDeg: 2.2, // at 8 g more than level flight: down, and forward
  ride: 3.2, // how much more a g of rough air moves it than one that is pulled: nobody braces for it
  aside: 0.013, push: 0.02, // a g of side force, a g of acceleration
  brace: 0.022, braceDeg: 2.3, used: 1.7, // a g that comes at once (a wire, a catapult, the brake) throws the head: metres, and the nod; 1/s at which the body gets used to it
  leadSec: 0.2, leadMaxDeg: 6, // the eyes run ahead of the bend
  rollLeadDeg: 3, levelDeg: 5, // the head goes into a roll before the wings do, then leans back toward the horizon
  shake: 0.42, buzz: 0.0012, // share of the chase camera's shake; metres the cabin shivers against the eye in a buffet, less at the load limit
  surgeDeg: 1.5, raceDeg: 5, zoomDeg: 34, // lens: burner, the ground racing past, and the reading zoom (vertical, at 16:9)
  duck: 0.02, // m he sinks into the seat then
  runwayDeg: 5.8, // eyes up from the panel on the runway
};
const DEG = Math.PI / 180;
const LEAN_FROM = 100 * DEG;
const spot = new Vector3();
const rate = new Vector3();
const basis = new Matrix4();
const inverse = new Quaternion();
const angles = new Euler(0, 0, 0, 'YXZ');
const keep = (v, [lo, hi]) => clamp(v, lo, hi);

/** `new PilotCamera(id)` returns this with the switch on; FlyScene drives it by the names PilotCamera had. */
export class SeatRig {
  constructor(aircraftId) {
    this.rig = true; // for finish/cockpit/seats.js: this is runtime.seat itself, nothing to fill in
    this.seat = SEATS[aircraftId] ?? DEFAULT_SEAT;
    this.eye = this.seat.eye;
    this.state = null; // runtime.flightState, set by service.js
    this.active = this.ready = false;
    this.eyeShift = new Vector3();
    this.body = new Quaternion();
    this.head = new Quaternion();
    this.world = new Quaternion();
    this.neck = { x: new Spring(0, HEAD.neck), y: new Spring(0, HEAD.neck), z: new Spring(0, HEAD.neck), roll: new Spring(0, HEAD.neck), up: new Spring(0, 6), aside: new Spring(0, 6), nod: new Spring(0, 9) };
    this.shake = new Shake();
    this.fovDeg = 60;
    this.reset();
  }
  /** Looking straight ahead, at rest: a new flight, or the pilot has just sat down. */
  reset() {
    this.yaw = this.pitch = this.zoom = this.wheel = this.surge = this.used = 0;
    this.runway = null;
    for (const s of Object.values(this.neck)) s.x = s.v = 0;
    this.eyeShift.setScalar(0);
  }
  setInteriorReady(ready) {
    this.ready = ready;
  }
  /** The wheel, forward is negative. False once it is rolled back past the plain view: that leaves the seat. */
  scroll(delta) {
    if (delta > 0 && this.wheel === 0) return false;
    this.wheel = clamp(this.wheel - delta * 0.0016, 0, 1);
    return true;
  }

  update(dt, flight, camera, input, trueScale, command) {
    const s = this.state;
    this.command = command; // the interiors move their sticks by it
    if (!s) return;
    const { seat, neck } = this;
    const H = HEAD;
    const still = readReducedMotion();
    this.look(dt, input);

    // ---- what the loads do to a head ----
    const over = still ? 0 : clamp((s.n - 1 + H.ride * s.ride.load) / 8, -0.6, 1.2);
    const x = neck.x.step(still ? 0 : -H.aside * clamp(s.ny, -1.6, 1.6), dt);
    const race = still ? 0 : s.race * flightSettings().strain;
    const y = neck.y.step(-H.sag * over - H.duck * race, dt);
    this.used = lag(this.used, s.ax, H.used, dt);
    const sudden = still ? 0 : clamp(s.ax - this.used, -1.6, 1.6);
    const z = neck.z.step(still ? 0 : H.push * clamp(s.ax, -1.5, 1.5) + H.brace * sudden, dt);
    const nod = neck.nod.step(H.braceDeg * DEG * sudden, dt); // forward when it is held back
    const shiver = still ? 0 : H.buzz * (s.buffet + 0.4 * s.transonic + 0.6 * smooth(5, 10, s.n)) * playerSettings().shake;
    const behind = smooth(LEAN_FROM, LEAN_FROM + 0.5, Math.abs(this.yaw)); // checking six: lean out to see past the headrest
    const side = Math.sign(this.yaw);
    this.eyeShift.set(
      keep(x + shiver * Math.sin(this.shake.phase * 5.1) + side * behind * seat.lean[0], seat.headBox.x),
      keep(y + shiver * Math.sin(this.shake.phase * 6.7 + 1) + 0.08 * this.shake.drop.x + behind * seat.lean[1], seat.headBox.y),
      keep(z + behind * seat.lean[2], seat.headBox.z),
    );

    // ---- where the eyes look ----
    this.body.copy(s.q);
    rate.copy(s.pathRate).applyQuaternion(inverse.copy(s.q).invert());
    const far = H.leadMaxDeg * DEG;
    const leadUp = neck.up.step(still ? 0 : clamp(H.leadSec * rate.x, -0.4 * far, far), dt);
    const leadAside = neck.aside.step(still ? 0 : clamp(-H.leadSec * rate.y, -far, far), dt);
    const horizon = -spot.set(1, 0, 0).applyQuaternion(s.q).y;
    const roll = neck.roll.step(still ? 0 : H.levelDeg * DEG * horizon - H.rollLeadDeg * DEG * Math.tanh(s.p / 2), dt);
    const ops = flight.operations;
    const wheels = ops?.profile && ops.runway && ops.lowSpeed;
    const up = wheels ? H.runwayDeg * DEG : 0;
    this.runway = this.runway == null ? up : lag(this.runway, up, 6, dt);
    const jolt = wheels && !still ? flight.presentation?.seatImpulse || 0 : 0;
    const lens = seatLens(seat, camera.aspect, playerSettings().fovDeg / 55);
    this.head.setFromEuler(angles.set(this.pitch - lens.tilt + this.runway + jolt + (still ? 0 : 1.6 * DEG * this.shake.drop.x) + leadUp + nod - H.nodDeg * DEG * Math.max(0, over), -this.yaw - leadAside, roll));
    this.world.multiplyQuaternions(this.body, this.head);
    if (!still) this.shake.apply(s, this.world, dt, camera.fov, seat.shell === 'deck', H.shake);
    this.head.multiplyQuaternions(inverse, this.world);

    // ---- the lens ----
    const reading = input.keys.has('z') || input.padZoom ? 1 : this.wheel;
    this.zoom = lag(this.zoom, reading, 9, dt);
    this.surge = lag(this.surge, still ? 0 : clamp(s.ax / 1.1, 0, 1), 3, dt);
    const wide = Math.tan(((lens.fovDeg + H.surgeDeg * this.surge + H.raceDeg * race) * DEG) / 2);
    const close = Math.min(Math.tan((H.zoomDeg * DEG) / 2), 0.62 * wide);
    this.fovDeg = (2 * Math.atan(wide * (close / wide) ** this.zoom)) / DEG;

    composeAircraftMatrix(renderView(flight), flight.presentation, { groundHull: true, hullY: groundHullOffset(flight) }, basis);
    camera.position.copy(spot.fromArray(this.eye).add(this.eyeShift).applyMatrix4(basis));
    toScene(this.world, trueScale, camera.quaternion);
    if (Math.abs(camera.fov - this.fovDeg) > 1e-3) {
      camera.fov = this.fovDeg;
      camera.updateProjectionMatrix();
    }
  }

  /** Drag, right stick, [ ] and Page keys turn the head; let go and it comes home. */
  look(dt, input) {
    const { freeLook: drag, keys } = input;
    const keyX = Number(keys.has(']')) - Number(keys.has('['));
    const keyY = Number(keys.has('pageup')) - Number(keys.has('pagedown'));
    if (drag.active || keyX || keyY) {
      const reach = this.seat.yawMax;
      const fine = 1 - 0.55 * this.zoom;
      this.yaw = clamp(this.yaw + (drag.active ? drag.dx * 3.4 * fine : 0) + keyX * dt * 1.7, -reach, reach);
      this.pitch = clamp(this.pitch - (drag.active ? drag.dy * 1.9 * fine : 0) + keyY * dt, -0.7, 0.95);
    } else {
      this.yaw = lag(this.yaw, 0, 6, dt);
      this.pitch = lag(this.pitch, 0, 6, dt);
    }
    drag.dx = drag.dy = 0;
  }
}
