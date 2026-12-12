import { DEG2RAD, expApproach, mercatorScale, wrapAngle } from './coords';
import { spoolEngine } from './flight-character';
import { WARP_TRIM } from './fly-constants';
import { createFrameStep, lerpAngle } from './frame-step';

const G = 9.81;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function blend(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Assisted point-mass flight. Integrate the direction of travel independently
 * of the incidence the player sees. Bank rotates the lift vector continuously,
 * including through inverted flight. No manoeuvre timer or scripted path.
 * Angles in radians, distances in true metres until the horizontal map step.
 */
export class FlightDynamics {
  constructor(flight) {
    this.clock = createFrameStep({ hz: 120, maxSubsteps: 8 });
    // Read all non-pose properties live. The swept collision hull and guidance
    // always use flight, never this one-tick-delayed drawing pose.
    this.view = Object.create(flight);
    this.view.pos = flight.pos.clone();
    this.previous = flight.pos.clone();
    this.reset();
  }

  reset() {
    this.active = false;
    this.preset = 'cruise';
    this.clock.reset();
    this.pull = this.lateral = this.incidence = this.acceleration = 0;
    this.velocityAngle = null;
    this.load = 1;
    this.margin = 1;
  }

  advance(f, dt, cmd, pitch, targetSpeed, floorAssist) {
    if (!this.active) {
      this.active = true;
      this.path = f.pitch;
      this.vy = f.speed * Math.sin(this.path);
      this.capture(f);
    }
    const { steps, alpha } = this.clock.advance(dt);
    for (let i = 0; i < steps; i++) {
      this.capture(f);
      this.integrate(f, this.clock.fixed, cmd, pitch, targetSpeed, floorAssist);
    }
    const view = this.view;
    view.pos.lerpVectors(this.previous, f.pos, alpha);
    view.heading = lerpAngle(this.heading, f.heading, alpha);
    view.bank = lerpAngle(this.bank, f.bank, alpha);
    view.pitch = lerpAngle(this.pitch, f.pitch, alpha);
    view.path = lerpAngle(this.previousPath, this.velocityAngle ?? this.path, alpha);
  }

  capture(f) {
    this.previous.copy(f.pos);
    this.heading = f.heading;
    this.pitch = f.pitch;
    this.bank = f.bank;
    this.previousPath = this.velocityAngle ?? this.path;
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
    const turn = cmd.turn || 0;
    const speedRatio = v / cruise;
    const fast = blend(1, 2.45, speedRatio);
    // Soft, recoverable loss of lift below the slow preset. Retain some
    // aileron and nose-down authority even with very little airspeed.
    this.margin = blend(.65, 1.45, v / F.speeds.slow);
    const authority = (.36 + .64 * this.margin) * (1 - .54 * fast);
    const rollMax = F.maxRollRateDeg * DEG2RAD * (.56 + .44 * this.margin) * (1 - .24 * fast);
    const bankError = wrapAngle(turn * F.maxBankDeg * DEG2RAD - f.bank);
    const holding = f.manualBank && Math.abs(pitch) > .05 && !turn;
    const demand = roll ? roll * rollMax : holding ? 0 : clamp(bankError * 3.6, -rollMax, rollMax);
    if (roll) f.manualBank = true;
    if (!roll && !holding && Math.abs(bankError) < .015) f.manualBank = false;
    f.rollRate = expApproach(f.rollRate, demand, roll ? 9 : 13, dt);
    f.bank = wrapAngle(f.bank + f.rollRate * dt);
    this.lateral = f.rollRate / rollMax;
    this.pull = expApproach(this.pull, pitch, pitch ? 10 : 13, dt);

    const s = Math.sin(f.bank), c = Math.cos(f.bank);
    const rolling = blend(.3, .83, Math.abs(f.rollRate) / rollMax);
    const upright = blend(.01, .28, c);
    const coordinated = (1 - rolling) * upright;
    const g = G / v;
    // Bank steering supplies coordinated lift. As the pilot rolls through
    // knife edge, unload that assist. A fast axial roll gets partial weight
    // support, but stopping inverted restores gravity immediately.
    const support = 1 - .72 * rolling;
    const pullRate = this.pull * F.maxPitchRateDeg * DEG2RAD * .74 * authority;
    const lift = support * g + pullRate;
    // Blend out overlapping turn assistance as the pilot adds back pressure.
    const side = s * (lift + coordinated * (.49 * authority - g - .5 * Math.max(0, pullRate)));
    const sink = g * (1 - c) * support * (1 - .69 * coordinated);
    const slowSink = (1 - this.margin) * g * .48;
    const released = 1 - blend(.015, .12, Math.abs(pitch));
    const arrest = released * (1 - rolling) * upright;
    const level = clamp(-this.path * 1.9, -.43, .43) * arrest;
    let vertical = pullRate * c - sink - slowSink + level;
    if (f._trimT > 0) {
      const cap = Math.sin(WARP_TRIM.maxHoldPitchDeg * DEG2RAD);
      const aim = Math.asin(clamp((f._trimY - f.pos.y) * WARP_TRIM.errGain / v, -cap, cap));
      const hold = Math.min(1, f._trimT / WARP_TRIM.releaseSec);
      vertical = vertical * (1-hold) + (aim - this.path) * WARP_TRIM.lambda * hold;
    }
    const cp = Math.cos(this.path);
    f.turnRate = clamp(side / Math.max(.42, cp), -.86, .86);
    f.pitchRate = vertical;
    f.heading = wrapAngle(f.heading + f.turnRate * dt);
    this.path = clamp(this.path + vertical * dt, -76 * DEG2RAD, 76 * DEG2RAD);
    this.load = Math.hypot(side * v, (vertical * v + G * cp)) / G;
    // A few degrees of incidence separate the nose from the velocity cue.
    this.incidence = expApproach(this.incidence, .057 * this.pull + .036 * (1 - this.margin), 8, dt);
    f.pitch = this.path + c * this.incidence;

    // The preset is a speed request to an autothrottle. Climbing and loading
    // the wing cost energy even while that request stays fixed.
    const err = targetSpeed - v;
    // Unloading into a dive has a lower induced drag penalty.
    const drag = Math.min(17, .12 * Math.max(0, this.load * this.load - 1)) *
      (1 - .9 * blend(0, .4, -this.pull));
    const thrust = clamp(err * .56, -F.accel, F.accel);
    this.acceleration = expApproach(this.acceleration, thrust, 5, dt);
    f.speed = clamp(v + (this.acceleration - 1.35 * G * Math.sin(this.path) - drag) * dt,
      .62 * F.speeds.slow, F.speeds.boost);
    const power = f.boosting ? 1 : clamp(.1 + .45 * Math.min(1, targetSpeed / cruise)
      + .33 * thrust / F.accel, 0, .88);
    spoolEngine(f, power, dt);

    const floor = f.groundElev + F.floorClearance;
    const raw = Math.sin(this.path) * f.speed;
    this.vy = floorAssist && raw < 0 ? raw * clamp((f.pos.y - floor) / F.floorSoftZone, 0, 1) : raw;
    this.velocityAngle = raw === this.vy ? this.path : Math.atan2(this.vy, Math.cos(this.path)*f.speed);
    const length = Math.cos(this.path) * f.speed * mercatorScale(f.latDeg) * dt;
    f.pos.x += Math.sin(f.heading) * length;
    f.pos.z -= Math.cos(f.heading) * length;
    f.pos.y += this.vy * dt;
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
