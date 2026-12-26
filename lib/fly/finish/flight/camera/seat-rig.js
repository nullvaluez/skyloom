import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { composeAircraftMatrix, groundHullOffset } from '../../../aircraft-pose.js';
import { readReducedMotion } from '../../../immersive.js';
import { renderView } from '../../../render-view.js';
import { PilotBody } from '../../cockpit/body.js';
import { DEFAULT_SEAT, seatLens, SEATS } from '../../cockpit/seats.js';
import { playerSettings } from '../../screens/player-settings.js';
import { clamp, lag, smooth } from '../core.js';
import { flightSettings } from '../settings.js';
import { Shake } from './shake.js';
import { toScene } from './true-frame.js';

/**
 * The pilot's head: runtime.seat. COCKPIT owns the seat, its lens and how far the head may go (SEATS), this file
 * where they go. The cabin hangs on the airframe; the head is a weight on a neck (cockpit/body.js), pushed by the
 * loads of the flight state. Metres in cabin axes (x right, y up, z aft), degrees where it says so.
 */
export const HEAD = {
  shake: 0.15, // share of the chase camera's shake: the eyes hold the world still, it is the cabin that shakes round them (body.js)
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
    this.pilot = new PilotBody();
    this.shake = new Shake();
    this.fovDeg = 60;
    this.reset();
  }
  /** Looking straight ahead, at rest: a new flight, or the pilot has just sat down. */
  reset() {
    this.yaw = this.pitch = this.zoom = this.wheel = this.surge = 0;
    this.runway = null;
    this.pilot.reset();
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
    const { seat } = this;
    const H = HEAD;
    const still = readReducedMotion();
    this.look(dt, input);

    // ---- what the loads do to a head, and where it turns by itself ----
    this.body.copy(s.q);
    rate.copy(s.pathRate).applyQuaternion(inverse.copy(s.q).invert());
    const right = -spot.set(1, 0, 0).applyQuaternion(s.q).y;
    const b = this.pilot.step(s, s.dt > 0 ? dt : 0, { // while the game is held the body is held too
      rate, right, share: playerSettings().shake, still });
    const race = still ? 0 : s.race * flightSettings().strain;
    const behind = smooth(LEAN_FROM, LEAN_FROM + 0.5, Math.abs(this.yaw)); // checking six: lean out to see past the headrest
    const side = Math.sign(this.yaw);
    this.eyeShift.set(
      keep(b.x + side * behind * seat.lean[0], seat.headBox.x),
      keep(b.y - H.duck * race + behind * seat.lean[1], seat.headBox.y),
      keep(b.z + behind * seat.lean[2], seat.headBox.z),
    );

    // ---- where the eyes look ----
    const ops = flight.operations;
    const wheels = ops?.profile && ops.runway && ops.lowSpeed;
    const up = wheels ? H.runwayDeg * DEG : 0;
    this.runway = this.runway == null ? up : lag(this.runway, up, 6, dt);
    const jolt = wheels && !still ? flight.presentation?.seatImpulse || 0 : 0;
    const lens = seatLens(seat, camera.aspect, playerSettings().fovDeg / 55);
    this.head.setFromEuler(angles.set(this.pitch - lens.tilt + this.runway + jolt + b.pitch, -this.yaw - b.yaw, b.roll));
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
