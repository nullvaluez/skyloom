import { DEG2RAD, expApproach, mercatorScale, wrapAngle } from './coords';
import { spoolEngine } from './flight-character';
import { JET_ENVELOPE, WARP_TRIM } from './fly-constants';
import { pinned } from './fly-pins';
import { Euler, Quaternion, Vector3 } from 'three';
import { createFrameStep } from './frame-step';

const G = 9.81;
const HANDOFF_SEC = .3;
const right = new Vector3(), forward = new Vector3(), delta = new Quaternion();
const angles = new Euler(0, 0, 0, 'YXZ');
const vertical = new Vector3(0, 1, 0);

// The body basis is continuous. Only instruments use the conventional +/-90
// pitch representation. At a pole use the last azimuth to resolve bank.
function describe(q, pose) {
  forward.set(0, 0, -1).applyQuaternion(q);
  right.set(1, 0, 0).applyQuaternion(q);
  const horizontal = Math.hypot(forward.x, forward.z);
  if (horizontal > 1e-7) pose.heading = Math.atan2(forward.x, -forward.z);
  pose.pitch = Math.atan2(forward.y, horizontal);
  const c = Math.cos(pose.heading), s = Math.sin(pose.heading);
  pose.bank = Math.atan2((s * right.x - c * right.z) * forward.y - right.y * horizontal,
    c * right.x + s * right.z);
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function blend(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Assisted point-mass flight. Bank rotates the pull axis continuously,
 * including through inverted flight. No manoeuvre timer or scripted path.
 * Angles in radians, distances in true metres until the horizontal map step.
 */
export class FlightDynamics {
  constructor(flight) {
    this.clock = createFrameStep({ hz: 120, maxSubsteps: 8 });
    const envelope = pinned(JET_ENVELOPE, '__flyJetEnvelopeOverride');
    this.maxLoad = flight.cfg.fighterJet && envelope.enabled ? envelope.maxLoad : 0;
    // Read all non-pose properties live. The swept collision hull and guidance
    // always use flight, never this one-tick-delayed drawing pose.
    this.view = Object.create(flight, { sourceFlight: { value: flight } });
    this.view.pos = flight.pos.clone();
    this.previous = flight.pos.clone();
    this.orientation = new Quaternion();
    this.previousOrientation = new Quaternion();
    this.view.orientation = new Quaternion();
    this.reset();
  }

  reset() {
    this.active = false;
    this.preset = 'cruise';
    this.clock.reset();
    this.pull = this.lateral = this.acceleration = 0;
    this.velocityAngle = null;
    this.handoff = 0;
    this.climbOffset = 0;
    this.recovering = this.stalled = this.coordinated = false;
    this.loopInverted = false;
    this.buffet = 0;
    this.load = 1;
    this.margin = 1;
  }

  leaveRunway(f, vy) {
    this.handoff = HANDOFF_SEC;
    this.climbOffset = vy - f.speed * Math.sin(f.pitch);
  }

  advance(f, dt, cmd, pitch, targetSpeed, floorAssist) {
    if (!this.active) {
      this.active = true;
      this.orientation.setFromEuler(angles.set(f.pitch, -f.heading, -f.bank));
      this.path = f.pitch;
      this.vy = f.speed * Math.sin(this.path) + this.climbOffset;
      this.capture(f);
    }
    if (cmd.recover) this.recovering = true;
    if (Math.max(Math.abs(cmd.turn || 0), Math.abs(cmd.roll || 0), Math.abs(pitch)) > .12)
      this.recovering = false;
    if (this.recovering) f._trimT = 0;
    const { steps, alpha } = this.clock.advance(dt);
    for (let i = 0; i < steps; i++) {
      this.capture(f);
      this.integrate(f, this.clock.fixed, cmd, pitch, targetSpeed, floorAssist);
    }
    const view = this.view;
    view.pos.lerpVectors(this.previous, f.pos, alpha);
    if (this.handoff > 0) {
      // Operations draws the current position. Introduce the one-tick
      // interpolation delay gradually, without advancing collision time.
      const delay = this.handoff === HANDOFF_SEC ? alpha : 1;
      const t = delay * this.clock.fixed * blend(0, HANDOFF_SEC, this.handoff);
      const horizontal = f.speed * Math.cos(f.pitch) * mercatorScale(f.latDeg);
      view.pos.x += Math.sin(f.heading) * horizontal * t;
      view.pos.z -= Math.cos(f.heading) * horizontal * t;
      view.pos.y += this.vy * t;
    }
    view.orientation.slerpQuaternions(this.previousOrientation, this.orientation, alpha);
    describe(view.orientation, view);
    view.path = this.velocityAngle === this.path ? view.pitch : this.velocityAngle ?? view.pitch;
  }

  capture(f) {
    this.previous.copy(f.pos);
    this.previousOrientation.copy(this.orientation);
  }

  integrate(f, dt, cmd, pitch, targetSpeed, floorAssist) {
    const F = f.cfg;
    const v = Math.max(1, f.speed);
    const cruise = F.speeds.cruise;
    const roll = cmd.roll || 0;
    if (f._trimT > 0) {
      f._trimT = Math.max(0, f._trimT - dt);
      pitch *= 1 - Math.min(1, f._trimT / WARP_TRIM.releaseSec);
    }
    const h = F.handling;
    const f35 = F.aircraftId === 'f35';
    const jet = f35 || F.aircraftId === 'fighter';
    const turn = cmd.turn || 0;
    const fast = blend(1, 2.45, v / cruise);
    const slow = v / F.speeds.slow;
    const recovery = this.recovering;
    this.margin = blend(.65, 1.45, slow);
    const lowSpeedAuthority = .36 + .64 * this.margin;
    const authority = lowSpeedAuthority * (1 - .54 * fast);
    const rollMax = F.maxRollRateDeg * DEG2RAD * (.56 + .44 * this.margin) * (1 - .24 * fast);
    // Choose which way to settle using the roll still in the airframe.
    // On the last quarter of a roll, don't brake back toward inverted
    // flight when the current rate will already carry us past that point.
    const coast = f.manualBank && !roll && !turn ? f.rollRate / 13 : 0;
    const inverted = Math.cos(f.bank + coast) < -.3 && !recovery;
    const target = (inverted ? Math.PI : 0) + turn * F.maxBankDeg * DEG2RAD;
    const bankError = wrapAngle(target - f.bank);
    const holding = !recovery && !turn && (Math.abs(this.path) > 1.25 || (f.manualBank && Math.abs(pitch) > .05));
    const demand = roll ? roll * rollMax : holding ? 0 : clamp(bankError * (h?.bank ?? 3) * 1.2, -rollMax, rollMax);
    if (roll) f.manualBank = true;
    if (!roll && !holding && Math.abs(bankError) < .015) f.manualBank = false;
    f.rollRate = expApproach(f.rollRate, demand, roll ? 9 : 13, dt);
    this.lateral = f.rollRate / rollMax;
    const pitchControl = jet && !f.manualBank && !recovery;
    const release = pitchControl ? (f35 ? 7 : 8) : 13;
    this.pull = expApproach(this.pull, recovery ? 0 : pitch, pitch ? 10 : release, dt);

    // A level Slow pass is stable. Sustained back pressure raises stall
    // speed. Unload or add power to exit, with hysteresis at the boundary.
    const demandLift = Math.abs(this.pull);
    const reserve = slow - .78 - demandLift * .41;
    if (reserve < 0) this.stalled = true;
    else if (reserve > .13) this.stalled = false;
    this.buffet = expApproach(this.buffet, 1 - blend(-.03,.17,reserve), 6, dt);
    // Keep the existing axial and barrel roll envelope. The extra pitch
    // authority is for a deliberate loop, with fine aiming near centre.
    const deepPull = pitchControl ? blend(.38, 1, demandLift) * (f35 ? 1 : .8) : 0;
    const pitchAuthority = authority + lowSpeedAuthority * .2 * deepPull * fast;
    const pullRate = this.pull * F.maxPitchRateDeg * DEG2RAD * (.74 + .26 * deepPull)
      * pitchAuthority * (this.stalled ? .16 : 1);
    const cp = Math.cos(this.path), c = Math.cos(f.bank), s = Math.sin(f.bank);
    // Let the turn unwind with the wings instead of cutting yaw to zero
    // on key-up. Axial rolls keep their independent manual bank control.
    this.coordinated = !f.manualBank && !recovery &&
      (Math.abs(turn) > .01 || (this.coordinated && Math.abs(s) > .01));
    let yaw = this.coordinated ? s * F.maxYawRateDeg * DEG2RAD * 1.4 * authority * Math.sign(c) *
      (1 - .45 * demandLift) : 0;
    const pitchDemand = Math.max(Math.abs(pitch), pitchControl ? demandLift : 0);
    const arrest = recovery ? 1 : 1 - blend(.015, .12, pitchDemand);
    let correction = clamp(-this.path * 1.9, -.52, .52) * arrest * authority;
    if (this.coordinated) correction -= .027 * s * s;
    // With the lift vector inverted, gravity tightens an inside loop and
    // opposes an outside loop. Neutral inverted flight retains altitude trim.
    correction -= deepPull * (1 - c) * cp * G / v;
    if (this.stalled) correction = clamp(-.45 - this.path, -.54, .54);
    if (f._trimT > 0) {
      const cap = Math.sin(WARP_TRIM.maxHoldPitchDeg * DEG2RAD);
      const aim = Math.asin(clamp((f._trimY - f.pos.y) * WARP_TRIM.errGain / v, -cap, cap));
      correction += ((aim - this.path) * WARP_TRIM.lambda - correction) * Math.min(1, f._trimT / WARP_TRIM.releaseSec);
    }
    // Limit climb before the ceiling. Never clamp a loop at vertical.
    const ceiling = blend(F.ceiling - F.ceilingSoftZone, F.ceiling, f.pos.y);
    correction -= ceiling * Math.max(0, this.path + .25);
    let pull = pullRate * (1 - ceiling);
    if (this.maxLoad) {
      // Limit the combined lift demand, not each axis independently. Work in
      // the plane normal to the velocity so there is no heading singularity
      // at vertical. Subtract gravity again after scaling the lift vector.
      const gravity = G * cp / v;
      const across = yaw * cp + s * pull;
      const up = correction + c * pull + gravity;
      const demand = Math.hypot(across, up) * v / G;
      this.load = demand;
      if (demand > 1) {
        // Keep level trim exact. Only the load above 1 g rolls off.
        const fraction = (demand - 1) / (this.maxLoad - 1);
        this.load = 1 + (demand - 1) / Math.sqrt(Math.sqrt(1 + fraction ** 4));
        const scale = this.load / demand;
        pull *= scale;
        yaw *= scale;
        correction = (correction + gravity) * scale - gravity;
      }
    }
    const q = this.orientation;
    q.multiply(delta.setFromEuler(angles.set(pull * dt, 0, -f.rollRate * dt)));
    right.set(Math.cos(f.heading), 0, Math.sin(f.heading));
    q.premultiply(delta.setFromAxisAngle(right, correction * dt));
    q.premultiply(delta.setFromAxisAngle(vertical, -yaw * dt)).normalize();
    describe(q, f);
    // Remember whether the nose crossed a pole, even while another camera
    // owns the view. A roll around the fuselage keeps a readable horizon.
    if (recovery || f.manualBank || Math.cos(f.bank) >= 0) this.loopInverted = false;
    else if (Math.abs(f.pitch) > 1.35) this.loopInverted = true;
    this.path = f.pitch;
    f.turnRate = yaw + s * pull / Math.max(.42, cp);
    f.pitchRate = correction + c * pull;
    if (!this.maxLoad) this.load = Math.hypot(f.turnRate * cp * v, f.pitchRate * v + G * cp) / G;
    if (recovery && Math.abs(f.bank) < .012 && Math.abs(this.path) < .004 && Math.abs(f.rollRate) < .04)
      this.recovering = false;

    const err = targetSpeed - v;
    const drag = Math.min(.42 * F.accel, (h?.drag ?? .15) * .8 * Math.max(0, this.load ** 2 - 1)) *
      (1 - .9 * blend(0, .4, -this.pull));
    // Cruise trim cannot replace all the energy spent in a steep climb.
    // Give the pilot full thrust on boost or when running out of airspeed.
    const climb = this.maxLoad && !f.boosting
      ? blend(.1, .5, Math.sin(this.path)) * blend(.55, .75, v / cruise) : 0;
    const thrust = clamp(err * (err < 0 ? .32 : .58), -F.accel, F.accel - climb * (F.accel - 6));
    const trim = h?.trim ?? .55;
    const power = f.boosting ? 1 : clamp(.1 + (trim - .1) * Math.min(1, targetSpeed / cruise)
      + .33 * thrust / F.accel + .2 * Math.sin(this.path) + .1 * demandLift, 0, .94);
    const spool = spoolEngine(f, power, dt);
    const delivered = thrust > 0 ? thrust * Math.min(1, spool / Math.max(.1, power)) : thrust;
    this.acceleration = expApproach(this.acceleration, delivered, h?.rate ?? 5, dt);
    f.speed = clamp(v + (this.acceleration - 1.35 * G * Math.sin(this.path) - drag) * dt,
      .62 * F.speeds.slow, F.speeds.boost);
    // Net acceleration includes gravity, drag and speed limits. Retain the
    // latest simulation sample on displays faster than the 120 Hz clock.
    f.airspeedRate = (f.speed - v) / dt;

    const floor = f.groundElev + F.floorClearance;
    let raw = Math.sin(this.path) * f.speed;
    if (this.handoff > 0) {
      this.handoff = Math.max(0, this.handoff - dt);
      raw += this.climbOffset * blend(0, HANDOFF_SEC, this.handoff);
    }
    this.vy = floorAssist && raw < 0 ? raw * clamp((f.pos.y - floor) / F.floorSoftZone, 0, 1) : raw;
    if (this.handoff && this.vy !== raw) this.handoff = 0;
    this.velocityAngle = !this.handoff && raw === this.vy
      ? this.path : Math.atan2(this.vy, Math.cos(this.path)*f.speed);
    const length = Math.cos(this.path) * f.speed * mercatorScale(f.latDeg) * dt;
    f.pos.x += Math.sin(f.heading) * length;
    f.pos.z -= Math.cos(f.heading) * length;
    f.pos.y = Math.min(F.ceiling, f.pos.y + this.vy * dt);
    if (floorAssist) f.pos.y = Math.max(floor, f.pos.y);
    f.floorContact = null;
    if (floorAssist && raw < 0 && f.pos.y <= floor - raw * dt) {
      f._contact.vy = raw;
      f._contact.speed = f.speed;
      f.floorContact = f._contact;
    }
    f.agl = f.pos.y - f.groundElev;
  }
}
