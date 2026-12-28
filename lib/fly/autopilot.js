import { FLIGHT, TARGETING } from './fly-constants';
import { mercatorScale, wrapAngle } from './coords';
import { FINISH_FLIGHT_ON } from './finish-line';
import { flyToward } from './finish/flight/instructor';
import { joinUp, joins } from './finish/flight/join';
// PLAY PASS ENCOUNTERS imports begin
import { formationHold } from './escort-formation';
// PLAY PASS ENCOUNTERS imports end

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// FINISH_FLIGHT: the instructor asks the core for the load that turns the flight path. Its top speed is the
// airframe's own limit, so an escort may borrow a quarter more to close.
const guided = (flight, x, y, z) => ({ turn: 0, pitch: 0, boost: false, fly: flyToward(flight, x, y, z) });
const topSpeed = (F) => F.speeds.boost * (FINISH_FLIGHT_ON ? 1.25 : 1);

/**
 * Intercept + formation autopilot (Phase 5): a virtual command generator
 * that REPLACES the user's commands in the frame loop while engaged.
 *
 * Intercept: lead pursuit at boost toward `targetPos + targetVel·(dist/
 * closing)`, exponential deceleration from interceptDecelStartM down to
 * targetGS + interceptOverspeedMps, automatic transition to formation at
 * interceptHandoffM. Formation: loose position controller (λ≈1.8) holding
 * a wing slot in the target's local frame; desired velocity = slot error·λ
 * + target velocity. Hard stick input (>formationBreakDeflection held
 * formationBreakHoldSec) breaks out of either mode; a stale/lost target
 * auto-releases.
 */
export class Autopilot {
  constructor() {
    this.mode = 'off'; // 'off' | 'intercept' | 'formation' | 'orbit' (ADDRESS: round a house)
    this.orbit = null; // ADDRESS (finish/address/service.js): (dt, flight, userCmd) -> command, or null when the pilot has taken the stick
    this._breakSec = 0;
  }

  /** It follows another aircraft: only then the lock belongs to it. */
  get follows() { return this.mode === 'intercept' || this.mode === 'formation'; }

  engage(mode) {
    this.mode = mode;
    this._breakSec = 0;
  }

  disengage() {
    this.mode = 'off';
    this._breakSec = 0;
  }

  /**
   * @param dt seconds
   * @param flight FlightModel (absolute world pos, true-angle heading/pitch)
   * @param target TrafficEngine track (rx/ry/rz absolute, fix1 velocities)
   * @param userCmd this frame's raw input commands
   * @returns command struct for FlightModel, or null when off/disengaged
   */
  update(dt, flight, target, userCmd) {
    if (this.mode === 'off') return null;
    if (this.mode === 'orbit') return this.orbit?.(dt, flight, userCmd) ?? null;
    if (!target || !target.fix1 || target.stale === 2) {
      this.disengage(); // stale >30s or lost: hand back control
      return null;
    }

    // Hard input breaks out
    if (
        Math.abs(userCmd.roll || 0) > TARGETING.formationBreakDeflection ||
      Math.abs(userCmd.turn) > TARGETING.formationBreakDeflection ||
      Math.abs(userCmd.pitch) > TARGETING.formationBreakDeflection
    ) {
      this._breakSec += dt;
      if (this._breakSec >= TARGETING.formationBreakHoldSec) {
        this.disengage();
        return null;
      }
    } else {
      this._breakSec = 0;
    }

    const k = mercatorScale(flight.latDeg);
    // Target state in TRUE meters relative to the player (x east, y up,
    // z south — matching the world axes with mercator stretch removed).
    // ryd (round 8.5 H1): chase the RENDERED altitude — in toy the target
    // draws in the drawn frame, and an intercept/formation must end up
    // visually alongside it (the player's own render Y is its true pos.y).
    const dx = (target.rx - flight.pos.x) / k;
    const dy = target.ryd - flight.pos.y;
    const dz = (target.rz - flight.pos.z) / k;
    const distM = Math.hypot(dx, dy, dz);
    const tv = target.fix1;
    const tSpeed = Math.hypot(tv.vE, tv.vN);

    if (FINISH_FLIGHT_ON && joins(tSpeed)) {
      const { fly, speed, there } = joinUp(flight, target, dx, dy, dz, topSpeed(flight.cfg ?? FLIGHT));
      if (there) this.mode = 'formation';
      return { turn: 0, pitch: 0, boost: false, fly, speedOverride: speed, speedPreset: userCmd.speedPreset, freeLook: userCmd.freeLook };
    }

    if (this.mode === 'intercept' && distM <= TARGETING.interceptHandoffM) {
      this.mode = 'formation'; // arrived: hold the wing slot
    }

    if (this.mode === 'intercept') {
      // Closing speed along the line of sight (own velocity from the model)
      const fwd = flight.forward();
      const inv = 1 / (distM || 1);
      const losX = dx * inv;
      const losY = dy * inv;
      const losZ = dz * inv;
      const ownAlong = flight.speed * (fwd.x * losX + fwd.y * losY + fwd.z * losZ);
      const tgtAlong = tv.vE * losX + tv.vUp * losY + -tv.vN * losZ; // vN is north = -z
      const closing = Math.max(40, ownAlong - tgtAlong);
      const leadT = Math.min(25, distM / closing);

      // Lead-pursuit aim point (world units: horizontal offsets re-stretched)
      const aimX = target.rx + tv.vE * leadT * k;
      const aimY = target.ryd + tv.vUp * leadT; // rendered altitude (see dy above)
      const aimZ = target.rz - tv.vN * leadT * k;

      const cmd = this._steer(flight, aimX, aimY, aimZ, k);
      // Braking-curve speed law: the fastest speed from which constant
      // decel (with margin) still reaches `arrive` right at the handoff
      // distance — v(d) = sqrt(arrive² + 2·a·(d - handoff)). A fixed
      // decel-start distance can't work: shedding boost at FLIGHT.accel
      // needs ~7km, not 1km.
      // Round 17: accel + the boost ceiling are the AIRCRAFT's (flight.cfg),
      // not the global FLIGHT block — a glider braking on a fighter's 40 m/s²
      // would overshoot every intercept. (Accepted quirk, FLY_ROUND17_PLAN §3:
      // slow aircraft simply cannot close on a fast target.)
      const F = flight.cfg ?? FLIGHT;
      const arrive = tSpeed + TARGETING.interceptOverspeedMps;
      const brakeD = Math.max(0, distM - TARGETING.interceptHandoffM);
      const vAllowed = Math.sqrt(arrive * arrive + 2 * F.accel * 0.85 * brakeD);
      cmd.speedOverride = Math.min(topSpeed(F), vAllowed);
      cmd.speedPreset = userCmd.speedPreset;
      cmd.freeLook = userCmd.freeLook;
      return cmd;
    }

    // --- Formation: hold the wing slot in the target's local frame --------
    const yaw = target.yaw; // heading of the target (rad, 0=N, cw+)
    const fx = Math.sin(yaw); // target forward, true frame (x east, z south)
    const fz = -Math.cos(yaw);
    const rx = -fz; // right = forward rotated -90° about Y
    const rz = fx;
    const slot = TARGETING.formationSlot;
    const slotX = rx * slot.right - fx * slot.back; // true meters, relative to target
    const slotZ = rz * slot.right - fz * slot.back;
    // Slot position relative to the PLAYER (true meters)
    const ex = dx + slotX;
    const ey = dy + slot.up;
    const ez = dz + slotZ;

    // PLAY PASS ENCOUNTERS begin — ENCOUNTER_FEEL: hold the slot by speed along
    // the target's track (lib/fly/escort-formation.js); null = the classic law below.
    const held = formationHold(ex, ey, ez, yaw, tv, tSpeed, flight.cfg ?? FLIGHT, TARGETING.formationLambda);
    if (held) {
      const hc = this._steerDirection(flight, held.vx, held.vy, held.vz, held.vHoriz);
      hc.speedOverride = held.speed;
      hc.speedPreset = userCmd.speedPreset;
      hc.freeLook = userCmd.freeLook;
      return hc;
    }
    // PLAY PASS ENCOUNTERS end

    // Loose position controller: desired velocity DIRECTION from
    // error·λ + target velocity; MAGNITUDE from a braking curve over the
    // slot error (excess over target speed ∝ √error) so a distant slot is
    // chased briskly but arrival is asymptotic — no boost-overshoot orbits.
    const lam = TARGETING.formationLambda;
    const vx = ex * lam + tv.vE;
    const vy = ey * lam + tv.vUp;
    const vz = ez * lam + -tv.vN;
    const vHoriz = Math.hypot(vx, vz);
    const errDist = Math.hypot(ex, ey, ez);
    const Ff = flight.cfg ?? FLIGHT; // round 17: per-aircraft envelope
    const excess = 0.8 * Math.sqrt(2 * Ff.accel * errDist);
    const desiredSpeed = clamp(tSpeed + excess, 40, topSpeed(Ff));

    const cmd = this._steerDirection(flight, vx, vy, vz, vHoriz);
    cmd.speedOverride = desiredSpeed;
    cmd.speedPreset = userCmd.speedPreset;
    cmd.freeLook = userCmd.freeLook;
    return cmd;
  }

  /** Steer toward an absolute world point. */
  _steer(flight, aimX, aimY, aimZ, k) {
    const dx = aimX - flight.pos.x;
    const dz = aimZ - flight.pos.z;
    if (FINISH_FLIGHT_ON) return guided(flight, dx / k, aimY - flight.pos.y, dz / k);
    const brg = Math.atan2(dx, -dz); // mercator k cancels in the ratio
    const hErr = wrapAngle(brg - flight.heading);
    const horiz = Math.hypot(dx / k, dz / k);
    const pitchDes = Math.atan2(aimY - flight.pos.y, Math.max(1, horiz));
    const pErr = pitchDes - flight.pitch;
    return {
      turn: clamp(hErr * 1.8, -1, 1),
      pitch: clamp(pErr * 2.4, -1, 1),
      boost: false,
    };
  }

  /** Steer along a desired velocity direction (true-frame components). */
  _steerDirection(flight, vx, vy, vz, vHoriz) {
    if (FINISH_FLIGHT_ON) return guided(flight, vx, vy, vz);
    const brg = Math.atan2(vx, -vz);
    const hErr = wrapAngle(brg - flight.heading);
    const pitchDes = Math.atan2(vy, Math.max(1, vHoriz));
    const pErr = pitchDes - flight.pitch;
    return {
      turn: clamp(hErr * 1.8, -1, 1),
      pitch: clamp(pErr * 2.4, -1, 1),
      boost: false,
    };
  }
}
