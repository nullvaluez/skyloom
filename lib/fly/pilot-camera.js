import { Euler, Matrix4, MathUtils, Quaternion, Vector3 } from 'three';
import { composeAircraftMatrix, groundHullOffset } from './aircraft-pose.js';
import { speedResponse } from './scenic-motion.js';
import { SCENIC_FLIGHTS_ON } from './scenic-flags.js';
import { readReducedMotion } from './immersive.js';
import { renderView } from './render-view.js';
import { cockpitRebuild, DECK_TILT_DEG, PILOT_EYES } from './pilot-seat.js';
import { FINISH_COCKPIT_ON, FINISH_FLIGHT_ON } from './finish-line.js';
import { SeatRig } from './finish/flight/camera/seat-rig.js';
import { seatLens, SEATS } from './finish/cockpit/seats.js';

const DEG = Math.PI / 180;
const offset = new Vector3();
const forward = new Vector3();
const right = new Vector3();
const up = new Vector3();
const basis = new Matrix4();
const attitude = new Euler(0, 0, 0, 'YXZ');

/** The main camera sees the terrain from the selected airframe's eye point. The interior
 * camera uses the same optical axis and head rotation, in cockpit metres. */
export class PilotCamera {
  constructor(aircraftId = 'f35') {
    if (FINISH_FLIGHT_ON) return new SeatRig(aircraftId);
    this.eye = PILOT_EYES[aircraftId];
    this.rebuilt = cockpitRebuild();
    this.tilt = (aircraftId === 'f35' && this.rebuilt ? DECK_TILT_DEG : 14) * DEG;
    this.seat = FINISH_COCKPIT_ON ? SEATS[aircraftId] : null;
    if (this.seat) this.eye = this.seat.eye;
    this.eyeShift = new Vector3();
    this.leaned = new Vector3();
    this.head = new Quaternion();
    this.body = new Quaternion();
    this.world = new Quaternion();
    this.active = false;
    this.ready = false;
    this.reset();
  }

  reset() {
    this.previousSpeed = null;
    this.eyeShift.setScalar(0);
    this.leaned.setScalar(0);
    this.yaw = 0;
    this.pitch = 0;
  }

  setInteriorReady(ready) {
    this.ready = ready;
  }

  update(dt, flight, camera, input, trueScale, command) {
    this.command = command;
    const lens = this.seat && seatLens(this.seat, camera.aspect);
    if (lens) this.tilt = lens.tilt;
    const drag = input.freeLook;
    // Brackets look sideways on compact keyboards. Page Up/Down are a head tilt.
    const keyX = Number(input.keys.has(']')) - Number(input.keys.has('['));
    const keyY = Number(input.keys.has('pageup')) - Number(input.keys.has('pagedown'));
    const relax = Math.exp(-Math.min(dt, .1) * 6);
    if (drag.active || keyX || keyY) {
      this.yaw = MathUtils.clamp(this.yaw + (drag.active ? drag.dx * 2.8 : 0) + keyX * dt * 1.35, -(this.seat?.yawMax ?? 1.56), this.seat?.yawMax ?? 1.56);
      this.pitch = MathUtils.clamp(this.pitch - (drag.active ? drag.dy * 1.9 : 0) + keyY * dt, -.7, .82);
    } else {
      this.yaw *= relax;
      this.pitch *= relax;
    }
    drag.dx = drag.dy = 0;
    this.eyeShift.sub(this.leaned);
    const pose = renderView(flight);
    composeAircraftMatrix(pose, flight.presentation, { groundHull: true, hullY: groundHullOffset(flight) }, basis);
    // Millimetres of seat movement, shared by the cabin and the outside eye.
    // Leave the horizon entirely under aircraft and head control.
    const dynamics = flight.dynamics;
    if (this.rebuilt && dynamics?.active && !readReducedMotion()) {
      const lag = 1 - Math.exp(-Math.min(.1,dt)*6);
      const compression = Math.min(1, Math.max(0, dynamics.load-1)/10);
      this.eyeShift.x += (-.006*dynamics.lateral-this.eyeShift.x)*lag;
      this.eyeShift.y += (-.012*compression-this.eyeShift.y)*lag;
      const surge = MathUtils.clamp(flight.airspeedRate / flight.cfg.accel, -1, 1);
      this.eyeShift.z += (.012*surge-this.eyeShift.z)*lag;
    } else if (SCENIC_FLIGHTS_ON && !flight.operations?.profile && !readReducedMotion()) {
      // A restrained seat cue for the other cabins. The view axis stays fixed
      // so flight instruments and the horizon still agree in a bank.
      const surge = speedResponse(this, flight, dt, true);
      const lean = Math.sin(flight.bank);
      this.eyeShift.x += (-.006*lean - this.eyeShift.x) * (1-relax);
      this.eyeShift.y += (-.008*lean*lean - this.eyeShift.y) * (1-relax);
      this.eyeShift.z = .012 * surge;
    } else {
      this.previousSpeed = null;
      this.eyeShift.setScalar(0);
    }
    // Past the shoulder the head leans out from behind the seat to see the tail.
    if (this.seat) this.leaned.fromArray(this.seat.lean).multiplyScalar(MathUtils.smoothstep(Math.abs(this.yaw), 1.2, 2.5));
    this.leaned.x *= Math.sign(this.yaw);
    this.eyeShift.add(this.leaned);
    offset.fromArray(this.eye).add(this.eyeShift).applyMatrix4(basis);
    camera.position.copy(offset);
    this.body.setFromEuler(attitude.set(pose.pitch + (flight.presentation?.pitchOffset || 0), -pose.heading, -pose.bank + (flight.presentation?.rollOffset || 0)));
    const ops=flight.operations;
    const onField=ops?.profile && ops.runway && ops.lowSpeed;
    const target=onField ? 5.8*DEG : 0;
    this.runwayView=target+((this.runwayView??target)-target)*relax;
    const impulse=onField && !readReducedMotion() ? (flight.presentation?.seatImpulse||0) : 0;
    this.head.setFromEuler(attitude.set(this.pitch - this.tilt + this.runwayView + impulse, -this.yaw, 0));
    this.world.multiplyQuaternions(this.body, this.head);
    camera.quaternion.copy(this.world);
    if (trueScale !== 1) {
      // Invert composeTrueScaleMatrix's orthogonalisation. Upright lettering,
      // cockpit bank and the outside horizon now agree even at high latitude.
      forward.set(0, 0, -1).applyQuaternion(this.world);
      forward.y /= trueScale;
      forward.normalize().negate();
      right.set(1, 0, 0).applyQuaternion(this.world);
      right.y *= trueScale;
      right.normalize();
      up.crossVectors(forward, right);
      camera.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, forward));
    }
    const fov = lens ? lens.fovDeg : MathUtils.clamp(2 * Math.atan(Math.tan(36 * DEG) / camera.aspect) / DEG, 62, 100);
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }
}
