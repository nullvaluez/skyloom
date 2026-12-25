import { Vector3 } from 'three';
import { FLIGHT, FLIGHT_FEEL, WARP_TRIM } from './fly-constants';
import { pinned } from './fly-pins';
import { FlightDynamics } from './flight-dynamics';
import { FINISH_FLIGHT_ON } from './finish-line';
import { CoreFlight } from './finish/flight/adapter';
import { stepGlider, stepThrust } from './flight-character';
import {
  DEG2RAD,
  expApproach,
  expApproachAngle,
  mercatorScale,
  wrapAngle,
} from './coords';

const MAX_PITCH = 80 * DEG2RAD; // hard clamp keeps the euler rig singularity-free

/** Assisted kinematic flight in true metres/second. The pilot commands bank
 * and pitch, or a body-axis roll on an aerobatic airframe. Only horizontal
 * displacement is projected into Web Mercator. Airport operations own wheel
 * contact; FlyScene sweeps the airborne hull after free integration. */
export class FlightModel {
  constructor(cfg = FLIGHT) {
    this.cfg = cfg;
    this.pos = new Vector3(); // world units
    this.heading = 0; // rad, 0 = north (-Z), increases clockwise (east)
    this.pitch = 0; // rad, + = nose up
    this.bank = 0; // rad, + = right wing down
    this.speed = this.cfg.speeds.cruise; // true m/s
    this.airspeedRate = 0;
    this.enginePower = cfg.handling?.trim ?? .55;
    this.engineSpool = this.enginePower;

    this.turnRate = 0; // rad/s, eased toward command
    this.pitchRate = 0; // rad/s, eased toward command

    this.agl = Infinity; // meters above ground, fed by the caller
    this.latDeg = 0; // updated by the caller for mercator scale
    this.groundElev = 0; // terrain elevation (m) under the aircraft

    this.rollRate = 0;
    this.manualBank = false;

    this.boostBlocked = false;
    this.floorContact = null; // Legacy telemetry for the assisted floor.
    this._contact = { vy: 0, speed: 0 };

    // Effective full-power command, shared by the engine, camera and effects.
    this.boosting = false;
    // Post-warp altitude trim: seconds of hold remaining + the MSL altitude to
    // hold. `_trimT` 0 = the whole block below is skipped = pre-R19 exactly.
    this._trimT = 0;
    this._trimY = 0;

    this._fwd = new Vector3();
    this.configureDynamics();
  }

  configureDynamics() {
    if (FINISH_FLIGHT_ON) {
      this.dynamics = new CoreFlight(this);
      return;
    }
    this.dynamics = this.cfg.rollControl && pinned(FLIGHT_FEEL, '__flyFlightFeelOverride').enabled
      ? new FlightDynamics(this) : null;
  }

  // A departure keeps its airport profile throughout the flight. Once the
  // runway controller hands off, use the same body axes as Free Flight.
  get manualDynamics() {
    const ops = this.operations;
    if (ops?.referee) return true;
    return !!this.dynamics && (!ops?.profile ||
      (ops.phase === 'airborne' && !ops.lowSpeed));
  }

  get fighterControls() {
    return this.manualDynamics || !!(this.dynamics && this.operations?.automaticApproach);
  }

  /**
   * Swap the flight envelope MID-SESSION (hangar pick). Position, heading,
   * pitch and bank are deliberately untouched — you change aircraft, you do not
   * respawn — and the live speed is only clamped into the new envelope's
   * ceiling; step()'s normal accel limit then eases it to the commanded preset,
   * so a 750 m/s fighter dropping into a 95 m/s Skylark decelerates instead of
   * snapping. Discrete call site only (a store subscription), never per frame.
   */
  setConfig(cfg) {
    if (FINISH_FLIGHT_ON && this.cfg === cfg) return; // the scene confirms the pick it already flies, maybe in the middle of a launch
    if (this.cfg !== cfg) {
      this.enginePower = this.engineSpool = this.operations?.grounded ? 0 : cfg.handling?.trim ?? .55;
      this.boosting = false;
    }
    this.cfg = cfg;
    this.dynamics?.reset();
    this.configureDynamics();
    this.resetRoll();
    this.speed = Math.max(0, Math.min(this.speed, cfg.speeds.boost));
  }

  /** FINISH_FLIGHT: a stage (the title, the hangar) moves the aircraft. The next step() flies on from this pose. */
  setKinematic({ pos, heading, pitch = 0, bank = 0, speed }) {
    this.dynamics?.reset();
    this.rails = true;
    this.pos.copy(pos);
    Object.assign(this, { heading, pitch, bank, speed });
    this.agl = this.pos.y - this.groundElev;
  }

  /** FINISH_FLIGHT: catapult along the present heading: { sec: 2.5, from: 45 }. */
  launch(opts) {
    if (FINISH_FLIGHT_ON) this.dynamics.launch(this, opts);
  }

  resetRoll() {
    this.dynamics?.reset();
    this.airspeedRate = 0;
    this.rollRate = 0;
    this.manualBank = false;
  }

  /**
   * Round 19 (E): arm the post-warp altitude trim. Called by FlyScene's
   * warpToGeo with the altitude the warp actually placed the aircraft at, so
   * the servo's target IS the arrival altitude — the trim can only ever hold
   * what the warp asked for, never invent an altitude of its own.
   *
   * Deliberately NOT armed by `warpTo` (the warp-behind-a-track path): that one
   * drops you WARP.aboveM over a moving contact you are about to chase, and an
   * altitude hold is exactly the wrong assist there.
   */
  armWarpTrim(altY) {
    if (!WARP_TRIM.enabled) return;
    this._trimT = WARP_TRIM.holdSec;
    this._trimY = altY;
  }

  /** Unit forward vector in world space for current heading/pitch. */
  forward(target = this._fwd) {
    const cp = Math.cos(this.pitch);
    return target.set(
      Math.sin(this.heading) * cp,
      Math.sin(this.pitch),
      -Math.cos(this.heading) * cp
    );
  }

  /**
   * Advance one frame.
   * @param dt seconds (caller clamps)
   * @param cmd {turn: -1..1, pitch: -1..1 (+ = pull up), speedPreset, boost}
   */
  step(dt, cmd, assistedFloor = true) {
    if (FINISH_FLIGHT_ON) {
      this.rails = false;
      this.dynamics.advance(this, dt, cmd, assistedFloor);
      return;
    }
    const F = this.cfg;

    // --- Speed: ease toward preset with an accel limit -------------------
    // speedOverride (m/s) lets the Phase-5 autopilot command continuous
    // speeds; player input still runs through the presets.
    // Round 18 (A5): an empty BOOST METER coerces the held boost off. The
    // fallback is `cmd.speedPreset` — cruise for a Shift-holder — which is why
    // "the meter runs dry" reads as the plane settling back to cruise while
    // the HUD legend (which prints the RAW input) still says BOOST. With
    // boostBlocked false this is `cmd.boost`, so the expression below is the
    // round-17 one, value for value.
    //
    // W1 integration (Fable): the '3' PRESET is coerced too — a meter that
    // only governed held Shift left preset boost as an unlimited loophole,
    // and the user picked the full meter. The preset swap below is the same
    // identity when boostBlocked is false. (Harness fleet keeps unlimited
    // boost via the sanctioned __flyBoostInfinite pin in scripts/_boot.js —
    // the meter never drains there, so this branch never engages;
    // verify-edge-fx's 40 s @ 750 m/s gate holds untouched.)
    const boosting = this.boostBlocked ? false : cmd.boost;
    // Shift and preset 3 request the same power. On a glider both select
    // fast glide, with the extra speed paid for in altitude.
    const effPreset =
      this.boostBlocked && cmd.speedPreset === 'boost' ? 'cruise' : cmd.speedPreset;
    this.boosting = !F.unpowered && (!!boosting || effPreset === 'boost');
    const presetSpeed =
      cmd.speedOverride ?? F.speeds[boosting ? 'boost' : effPreset] ?? F.speeds.cruise;
    let targetSpeed = presetSpeed;
    // Ceiling: thrust fades approaching the ceiling, gentle push-down above
    if (this.pos.y > F.ceiling - F.ceilingSoftZone) {
      const over = (this.pos.y - (F.ceiling - F.ceilingSoftZone)) / F.ceilingSoftZone;
      targetSpeed = Math.min(targetSpeed, F.speeds.cruise * Math.max(0.3, 1 - over));
    }
    const manual = this.manualDynamics && cmd.speedOverride == null;
    if (!manual && this.dynamics?.active) this.resetRoll();
    if (manual) {
      this.dynamics.preset = this.boosting ? 'boost' : effPreset ?? 'cruise';
      if (cmd.pitchIntent || cmd.roll || Math.abs(cmd.pitch) >= WARP_TRIM.cancelPitch) this._trimT = 0;
      this.dynamics.advance(this, dt, cmd, cmd.pitch ?? 0, targetSpeed, assistedFloor);
      return;
    }
    const assisted = cmd.speedOverride != null;
    const previousSpeed = this.speed;
    let glideRate = null;
    if (F.unpowered) {
      this.enginePower = this.engineSpool = 0;
      if (dt > 0) glideRate = stepGlider(this, targetSpeed, dt);
    } else stepThrust(this, targetSpeed, dt, assisted);
    this.airspeedRate = dt > 0 ? (this.speed - previousSpeed) / dt : 0;

    // --- Commanded rates (halved above the high-speed cutover) -----------
    const cutover = F.highSpeedTurnCutover;
    const blend = Math.max(0, Math.min(1, (this.speed / cutover - 0.75) * 2));
    const speedFactor = 1 - 0.5 * blend * blend * (3 - 2 * blend);
    const maxTurn = F.maxYawRateDeg * DEG2RAD * speedFactor * 2.2; // turn feels ~2x yaw authority
    const maxPitchRate = F.maxPitchRateDeg * DEG2RAD * speedFactor;

    // --- Round 19 (E SLIPSTREAM): post-warp altitude trim -----------------
    // The arrival assist. For WARP_TRIM.holdSec after a warp the PITCH axis is
    // flown by the instructor, not the stick — because the stick, on arrival,
    // is not the player. Mouse-steer is absolute (input-controller's read():
    // `pitch += _shape(-mouse.y)`), so a warp hands control back with the
    // cursor still parked wherever it was clicked; measured, an Atlas-height
    // cursor is a sustained cmd.pitch −0.471 that pins the nose at the −80°
    // clamp and puts 2,300 m into the ground in 16 s. That is P12.
    //
    // It IGNORES the small stick rather than fighting it: fighting settles at
    // an equilibrium (rate command vs servo ≈ 13° nose-down ≈ 40 m/s of sink)
    // which still fails the ±60 m contract. A deflection at or past
    // cancelPitch is a decision, not a parked cursor — that ends the window
    // permanently, the same frame, and normal flight resumes.
    //
    // `_trimT === 0` (no warp yet, or the window spent) makes pitchCmd the
    // SAME NUMBER as cmd.pitch, so every line below is byte-for-byte the R18
    // model for every harness that never warps.
    let pitchCmd = cmd.pitch;
    if (this._trimT > 0) {
      this._trimT = Math.max(0, this._trimT - dt);
      if (Math.abs(cmd.pitch) >= WARP_TRIM.cancelPitch || (F.rollControl && cmd.roll)) {
        this._trimT = 0; // deliberate stick: hand it all back, this frame
      } else {
        // Fade the stick back in over the last releaseSec instead of switching
        // it on at t=holdSec: a trim that ENDS is a nose that drops in one
        // frame, which reads as the aircraft being dropped a second time.
        // Through the body of the window this multiplier is exactly 0.
        const w = Math.min(1, this._trimT / Math.max(0.01, WARP_TRIM.releaseSec));
        pitchCmd = cmd.pitch * (1 - w);
      }
    }

    // Normal steering commands a bank. Turning builds as the wing banks.
    // The intercept controller already calculates the heading rate it needs.
    const maxBank = F.maxBankDeg * DEG2RAD;
    const targetBank = assisted
      ? Math.max(-maxBank, Math.min(maxBank, Math.atan(this.speed * cmd.turn * maxTurn / 9.81)))
      : cmd.turn * maxBank;
    const roll = !assisted && F.rollControl ? (cmd.roll || 0) : 0;
    if (roll) this.manualBank = true;
    if (assisted && this.manualBank) this.resetRoll();
    if (this.manualBank) {
      // Rate command about the fuselage. Releasing roll arrests the rotation.
      // Keep the chosen bank while pulling, then ease back to coordinated flight.
      this.rollRate = expApproach(this.rollRate, roll * F.maxRollRateDeg * DEG2RAD, 7, dt);
      this.bank = wrapAngle(this.bank + this.rollRate * dt);
      if (!roll && Math.abs(pitchCmd) < 0.05) {
        this.bank = wrapAngle(expApproachAngle(this.bank, targetBank, 1.55, dt));
        if (Math.abs(wrapAngle(this.bank - targetBank)) < 0.012 && Math.abs(this.rollRate) < 0.025) this.resetRoll();
      }
    } else {
      this.bank = wrapAngle(expApproachAngle(this.bank, targetBank, F.bankLambda, dt));
    }
    const bankSin = Math.sin(this.bank);
    let yaw = assisted ? cmd.turn * maxTurn : maxTurn * bankSin / Math.sin(maxBank);
    let elevationRate = pitchCmd * maxPitchRate;
    if (this.manualBank) {
      // Resolve a pull along the aircraft's own up axis. At knife-edge it
      // bends the track sideways, and inverted it brings the nose down.
      yaw = bankSin * (9.81 / Math.max(1, this.speed) + elevationRate) /
        Math.max(0.35, Math.cos(this.pitch)) + cmd.turn * maxTurn * 0.35;
      elevationRate = elevationRate * Math.cos(this.bank) -
        (1 - Math.cos(this.bank)) * 9.81 / Math.max(1, this.speed);
    }
    this.turnRate = expApproach(this.turnRate, yaw, F.rateLambda, dt);
    this.pitchRate = expApproach(this.pitchRate, elevationRate, F.rateLambda, dt);

    // --- Integrate heading/pitch -----------------------------------------
    this.heading = wrapAngle(this.heading + this.turnRate * dt);
    this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch + this.pitchRate * dt));

    // Auto-level pitch drift toward horizon when unpitched input
    if (Math.abs(pitchCmd) < 0.05) {
      this.pitch = expApproach(this.pitch, 0, 0.25, dt);
    }

    // Trim servo: hold the ARRIVAL altitude, not an invented one. The target
    // pitch is whatever nulls the altitude error at the current speed, capped
    // at maxHoldPitchDeg so a trim can never read as a zoom-climb — and since
    // the warp places the aircraft AT _trimY with pitch 0, the usual case is a
    // zero error, a zero hold pitch, and an aircraft that simply stays put.
    if (this._trimT > 0) {
      const sinHold = Math.max(
        -1,
        Math.min(1, ((this._trimY - this.pos.y) * WARP_TRIM.errGain) / Math.max(1, this.speed))
      );
      const cap = Math.sin(WARP_TRIM.maxHoldPitchDeg * DEG2RAD);
      const holdPitch = Math.asin(Math.max(-cap, Math.min(cap, sinHold)));
      const lt = 1 - Math.exp(-WARP_TRIM.lambda * dt);
      this.pitch += (holdPitch - this.pitch) * lt;
      this.pitchRate *= 1 - lt; // don't let a stale rate re-open what was just closed
    }

    // --- Soft floor: scale descent to zero approaching terrain + clearance
    const floor = this.groundElev + F.floorClearance;
    const sinkRaw = glideRate ?? (Math.sin(this.pitch) * this.speed);
    let vy = sinkRaw;
    if (assistedFloor && vy < 0) {
      const bandTop = floor + F.floorSoftZone;
      if (this.pos.y <= floor) {
        vy = 0;
      } else if (this.pos.y < bandTop) {
        vy *= (this.pos.y - floor) / F.floorSoftZone;
      }
    }

    // --- Displace ----------------------------------------------------------
    const k = mercatorScale(this.latDeg); // horizontal true-m → map-units
    const cp = Math.cos(this.pitch);
    const vxz = this.speed * cp;
    this.pos.x += Math.sin(this.heading) * vxz * k * dt;
    this.pos.z += -Math.cos(this.heading) * vxz * k * dt;
    this.pos.y += vy * dt;

    // Terrain slide: never below floor (arcade forgiveness, no crash)
    if (assistedFloor && this.pos.y < floor) this.pos.y = floor;

    if (assistedFloor && sinkRaw < 0 && this.pos.y <= floor - sinkRaw * dt) {
      this._contact.vy = sinkRaw;
      this._contact.speed = this.speed;
      this.floorContact = this._contact;
    } else {
      this.floorContact = null;
    }

    this.agl = this.pos.y - this.groundElev;
  }
}
