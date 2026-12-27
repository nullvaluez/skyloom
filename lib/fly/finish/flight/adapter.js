import { Euler, Quaternion, Vector3 } from 'three';
import { mercatorScale } from '../../coords.js';
import { WARP_TRIM } from '../../fly-constants.js';
import { FINISH_PHYSICS_ON } from '../../finish-line.js';
import { createFrameStep } from '../../frame-step.js';
import { aboveLand } from '../physics/arrival.js';
import { Crew } from '../physics/crew.js';
import { DeckGear } from '../physics/deck.js';
import { gearOf } from '../physics/gear.js';
import { Hull } from '../physics/hull.js';
import { Undercarriage } from '../physics/wheels.js';
import { AIRFRAMES } from './airframes.js';
import { FlightCore, G, alphaForLift, aeroAt, atmosphere, clamp, lag, presetSpeed, readAttitude, smooth } from './core.js';
import { flightSettings } from './settings.js';

const DEG = Math.PI / 180;
const NOSE_FADE = 1.2; // s the drawn nose takes to settle on the path when the runway model takes over
/** The cushion below a wing: it begins so many spans above the ground (never under or over so many m), lets one sink by so much a second for each metre left, and pushes back with so much g for each m/s more, up to so much. */
const CUSHION = { spans: 1.3, from: 12, to: 40, sinks: 0.6, push: 0.35, most: 1.7 };
const rightOfTrack = new Vector3();
const windThere = new Vector3();
const carried = { x: 0, y: 0, roll: 0, pitch: 0, yaw: 0 };
const swayed = new Quaternion();
const angles = new Euler(0, 0, 0, 'YXZ');

/** Shaft speed for a share of full thrust: what an engine note, a gauge and a nozzle go by. */
const shaft = (thrust) => 0.1 + 0.9 * thrust ** 0.55;
const thrustOf = (n1) => clamp((n1 - 0.1) / 0.9, 0, 1) ** (1 / 0.55);

/**
 * Flies FlightModel with the core. It keeps the surface of FlightDynamics (../../flight-dynamics.js), because
 * about sixteen files read `flight.dynamics`; flight.* stays the truth for all of them. New: flight.pitch is the
 * nose, flight.path and flight.track say where the aircraft goes. Both are null while the core does not fly.
 *
 * Whoever writes flight.heading, pitch, bank or speed from outside (a warp, a respawn, a review pose) means a
 * flight path: the next step starts from there, with the wing in trim.
 */
export class CoreFlight {
  constructor(flight) {
    const F = (this.F = AIRFRAMES[flight.cfg.aircraftId] ?? AIRFRAMES.fighter);
    this.core = new FlightCore(F);
    if (FINISH_PHYSICS_ON) {
      const gear = gearOf(flight.cfg.aircraftId);
      this.core.wheels = new Undercarriage(F, gear);
      this.core.hull = new Hull(flight.cfg.aircraftId, F, this.core.wheels);
      if (F.hook) this.core.board = new DeckGear(F.hook);
      this.crew = new Crew(gear, F);
    }
    this.maxLoad = F.nhi ?? F.nmax;
    this.clock = createFrameStep({ hz: 120, maxSubsteps: 8 });
    this.cmd = {};
    this.view = Object.create(flight, { sourceFlight: { value: flight } });
    this.view.pos = flight.pos.clone();
    this.view.vel = new Vector3();
    this.view.orientation = new Quaternion();
    this.previous = { pos: flight.pos.clone(), vel: new Vector3(), q: new Quaternion() };
    this.written = { heading: NaN, pitch: NaN, bank: NaN, speed: NaN };
    this.active = false;
    this.preset = 'cruise';
    this.carry = 0;
    this.pull = this.nose = this.noseFade = this.launching = 0;
    this.carried = 0; // m/s, the lift lent to a sailplane on a discovery route
    this.recover = this.loopInverted = false;
  }

  // The names FlightDynamics had.
  get load() { return this.core.n; }
  get buffet() { return this.core.buffet; }
  get stalled() { return this.core.stall > 0.5; }
  get recovering() { return this.core.recovering; }
  get lateral() { return this.core.p / (this.F.roll * DEG); }
  get margin() { return smooth(0.65, 1.45, this.core.eas / this.F.ias.slow); }
  get path() { return this.core.gamma; }
  get vy() { return this.core.vel.y; }

  /** Somebody else flies from here. Unless they already wrote the pose, leave them the path as the pitch and let the drawn nose settle. */
  reset() {
    const f = this.view.sourceFlight;
    if (this.active && f.pitch === this.written.pitch) {
      this.nose = f.pitch - this.path;
      this.noseFade = NOSE_FADE;
      f.pitch = this.path;
    }
    this.active = false;
    this.launching = this.pull = 0;
    this.takeoff = null;
    this.loopInverted = false;
    f.path = f.track = null;
  }
  /** The runway model lets go at a climb of vy m/s. The nose stays where it is drawn. */
  leaveRunway(f, vy) {
    this.takeoff = { vy, nose: f.pitch + (f.presentation?.pitchOffset ?? 0) };
  }
  /** What is left of the nose above the path after a reset, rad. Called once a frame by ops-presentation. */
  settleNose(dt) {
    if (this.noseFade <= 0) return 0;
    this.noseFade = this.active && !this.launching ? 0 : Math.max(0, this.noseFade - dt);
    return (this.launching ? this.path - this.core.pitch : this.nose) * smooth(0, NOSE_FADE, this.noseFade);
  }
  /** Catapult: from `from` m/s to cruise in `sec` seconds along the present heading, level. */
  launch(f, { sec = 2.5, from = 45 } = {}) {
    this.launching = this.launchSec = sec;
    this.launchFrom = from;
    this.noseFade = NOSE_FADE; // it left the floor level (SCREENS' hall), and finds its angle in the air
    this.core.set(from, f.heading, 0, f.pos.y, 0, 8 * DEG);
    this.active = true;
    this.clock.reset();
    this.capture(f);
    this.publish(f, 1);
  }

  /** Fly on from the moment in the flight state: the end of a rewind. */
  resume(f, s) {
    const { core } = this;
    core.reset();
    core.q.copy(s.q);
    core.vel.copy(s.vel);
    core.pathRate.copy(s.pathRate);
    core.pos.y = s.pos.y;
    for (const k of ['p', 'qr', 'r', 'alpha', 'beta', 'alphaMax', 'n', 'ny', 'ax', 'stall', 'buffet', 'highG', 'spool', 'reheat', 'thrust']) core[k] = s[k];
    core.nz = s.n;
    core.demand = s.throttle;
    core.brakeOut = s.surf.brake;
    readAttitude(core.q, core);
    f.pos.copy(s.pos);
    if (this.crew) {
      this.crew.reset({ gearDown: s.surf.gear > 0.5 });
      core.gear = s.surf.gear;
      core.gearTo = +this.crew.gearDown;
      core.flap = core.flapTo = core.gear > 0.1 ? s.surf.flap : 0; // without the gear it is only drawn (state.js)
      core.spoiler = s.surf.spoiler;
      core.reverse = s.surf.reverse;
      core.wheels.resume(core, s);
      f.world?.resumed(f, core, s);
    }
    this.active = true;
    this.loopInverted = s.inverted;
    this.launching = f._trimT = 0;
    this.takeoff = null;
    this.clock.reset();
    this.capture(f);
    this.publish(f, 1);
  }

  seed(f) {
    const { core, F, crew } = this;
    const { world, operations: ops } = f;
    // A lever stays where the operations core has it: an approach start has its gear out.
    if (crew) {
      crew.reset({ gearDown: (ops?.gear ?? 0) > 0.5 });
      core.gearTo = crew.gearDown ? 1 : 0;
      core.flapTo = ops?.profile && crew.gearDown ? ops.flaps ?? 0 : 0;
      world?.moved(f, core);
      if (world && ops?.grounded) {
        core.wheels.ground = world.ground;
        core.wheels.stand(core, f.heading, f.speed);
        core.wheels.parkingBrake = !!ops.parkingBrake;
        f.pos.y = core.pos.y;
        core.spool = core.demand = 0;
        this.takeoff = null;
        this.active = true;
        this.clock.reset();
        this.capture(f);
        return;
      }
    }
    // An arrival is held where the flight begins, whatever height the jump was armed with: the title has flown on since, under tonight's clouds.
    if (f._trimT > 0) f._trimY = f.pos.y = aboveLand(f.pos.y, world?.ground.heightAt(f.pos.x, f.pos.z) ?? f.groundElev);
    const at = atmosphere(f.pos.y);
    // Every start in the game writes the plain cruise speed: at height the same pressure needs a higher true airspeed.
    const v = f.speed === f.cfg.speeds.cruise ? presetSpeed(F, 'cruise', at) : Math.max(f.speed, (0.75 * F.ias.slow) / Math.sqrt(at.rho / 1.225), this.carries(f, at));
    const spool = this.active || f.engineSpool == null ? core.spool : thrustOf(f.engineSpool);
    if (this.takeoff) core.set(v, f.heading, Math.asin(clamp(this.takeoff.vy / v, -0.5, 0.5)), f.pos.y, f.bank, this.takeoff.nose);
    else core.set(v, f.heading, f.pitch, f.pos.y, f.bank);
    core.spool = core.demand = spool;
    this.takeoff = null;
    this.active = true;
    this.clock.reset();
    this.capture(f);
  }
  /** Least speed over the ground a clean wing starts with, m/s. The title flies every type at 90, and a heavy one with the wind behind it would begin in a stall. */
  carries(f, { rho }) {
    const { core, F } = this;
    if (!f.world || this.takeoff || core.gearTo || core.flapTo) return 0;
    const wind = f.world.air.wind(windThere, f.pos.y - f.groundElev);
    return 1.2 * Math.sqrt((2 * F.m * G) / (rho * F.S * F.clm)) + Math.max(0, wind.x * Math.sin(f.heading) - wind.z * Math.cos(f.heading));
  }
  capture(f) {
    this.previous.pos.copy(f.pos);
    this.previous.vel.copy(this.core.vel);
    this.previous.q.copy(this.core.q);
  }

  advance(f, dt, cmd, floorAssist) {
    const { core, written: w } = this;
    if (!this.active || f.heading !== w.heading || f.pitch !== w.pitch || f.bank !== w.bank || f.speed !== w.speed) this.seed(f);
    const before = core.speed;
    this.recover ||= !!cmd.recover;
    const { world } = f;
    world?.before(dt, f, core);
    const { steps, alpha } = this.clock.advance(dt);
    for (let i = 0; i < steps; i++) {
      this.capture(f);
      world?.step(core, this.clock.fixed);
      this.tick(f, this.clock.fixed, cmd, floorAssist && !(world && (core.gear > 0.5 || f.operations?.grounded || core.hull.touching))); // wheels want the ground, and who slides on the belly is there already
    }
    world?.after(dt, f, cmd);
    if (steps) f.airspeedRate = (core.speed - before) / (steps * this.clock.fixed);
    this.publish(f, alpha);
  }

  tick(f, dt, cmd, floorAssist) {
    const { core, F } = this;
    core.pos.y = f.pos.y;
    const { ground } = f.world ?? {};
    core.agl = f.pos.y - (ground?.known ? ground.h + ground.sx * (core.pos.x - ground.x) + ground.sz * (core.pos.z - ground.z) : f.groundElev);
    this.carry = this.cushion(ground);
    if (F.eng === 'none') this.soar(f, dt);
    if (this.launching) this.catapult(f, dt);
    else core.step(dt, this.command(f, dt, cmd));
    this.pull = lag(this.pull, core.recovering ? 0 : this.cmd.pitch || 0, 10, dt);
    const g = 6 * Math.min(F.nmax, 10); // m/s2 the ceiling and the floor may bend the path with
    const floor = floorAssist ? f.groundElev + (f.lowFloor ?? f.cfg.floorClearance) : -Infinity; // lowFloor: GAME, a line runs under bridges
    core.bend(floorAssist ? Math.min(60, f.pos.y < floor ? (floor - f.pos.y) * 1.5 : -Math.sqrt(2 * g * (f.pos.y - floor))) : -Infinity,
      Math.sqrt(2 * g * Math.max(0, f.cfg.ceiling - f.pos.y)));
    // The floor carries an aircraft that has run out of height, a sailplane above all. Let it glide on, not hang.
    if (f.pos.y - floor < 30 && core.speed < F.ias.slow) core.vel.setLength(F.ias.slow);
    const k = mercatorScale(f.latDeg) * dt;
    f.pos.x += core.vel.x * k;
    f.pos.z += core.vel.z * k;
    f.pos.y = Math.min(f.cfg.ceiling, f.pos.y + core.vel.y * dt);
    readAttitude(core.q, core);
    // Over the top of a loop, or pulling through from inverted flight, "up" is the pilot's up. A roll keeps the horizon.
    if (core.recovering || this.cmd.roll || core.stall > 0.1 || Math.cos(core.bank) >= 0) this.loopInverted = false; // nor does a spin turn the picture over
    else if (Math.abs(core.pitch) > 1.35 || (this.pull > 0.3 && core.n > 1.8)) this.loopInverted = true;
  }

  /**
   * On a discovery route a sailplane is carried where its pilot holds a gentle climb, or the route could not be flown.
   * Anywhere else it lives on the air there is (../physics/clouds.js).
   */
  soar(f, dt) {
    const { core, F } = this;
    const asked = core.gamma > 0.01 && !this.cmd.pilot && (!f.world || f.world.guided) ? clamp(1.1 * core.speed * Math.sin(core.gamma) + 1.2, 0, 6) : 0;
    this.carried = lag(this.carried, asked * smooth(F.ias.slow, F.ias.slow + 6, core.eas) * Math.max(0, Math.cos(core.bank)), 1.5, dt);
    core.wind.y = f.world ? core.wind.y + this.carried : this.carried;
  }

  /**
   * Low over water or land the air under the wings carries, more than it does in truth: who sinks into it, or flies at
   * rising ground, is held up softly, and who goes on pushing goes through. Nothing for whoever lands, is slow, or
   * flies with "Pilot" handling.
   */
  cushion(ground) {
    const { core, F } = this;
    const C = CUSHION;
    const from = clamp(C.spans * F.b, C.from, C.to);
    if (core.agl > from || core.gear > 0.05 || core.onWheels || flightSettings().handling === 'pilot') return 0;
    const room = Math.max(0, core.agl - 2);
    const rises = ground?.known ? ground.sx * core.vel.x + ground.sz * core.vel.z : 0;
    return clamp((rises - core.vel.y - C.sinks * room) * C.push, 0, C.most) * smooth(from, 0.4 * from, core.agl) * smooth(1.3, 1.6, core.eas / F.ias.slow);
  }

  /** The frame's stick as the core wants it. */
  command(f, dt, cmd) {
    const c = this.cmd;
    const at = cmd.speedOverride == null ? null : atmosphere(f.pos.y);
    const boosting = !f.cfg.unpowered && at == null && (!!cmd.boost || cmd.speedPreset === 'boost');
    f.boosting = boosting;
    c.preset = this.preset = boosting || cmd.boost ? 'boost' : cmd.speedPreset ?? 'cruise';
    c.turn = cmd.turn;
    c.pitch = cmd.pitch;
    c.roll = cmd.roll;
    c.brake = cmd.brake;
    c.power = cmd.power;
    c.recover = this.recover;
    c.pilot = flightSettings().handling === 'pilot';
    c.fly = cmd.fly ?? null;
    c.guide = cmd.guide ?? null;
    // Escorts keep the reach they had: 1.25 x the airframe's limit, never past Mach 1.8.
    c.speed = at && { to: Math.min(cmd.speedOverride, 1.8 * at.a, (1.25 * this.F.ne) / Math.sqrt(at.rho / 1.225)), accel: f.cfg.accel };
    c.climbRate = c.ease = 0;
    c.carry = this.carry;
    c.climb = cmd.climb ?? 0; // the path a cursor in the middle of the screen keeps (service.js)
    c.lever = c.align = c.approach = c.lateral = c.nose = null;
    c.held = cmd.boost;
    this.recover = false;
    if (f._trimT > 0) {
      // Arrival: a parked cursor is not a pilot. Hold the height of the arrival until somebody takes the stick.
      if (c.recover || c.fly || cmd.pitchIntent || cmd.roll || Math.abs(cmd.pitch) >= WARP_TRIM.cancelPitch) f._trimT = 0;
      else {
        f._trimT = Math.max(0, f._trimT - dt);
        const held = Math.min(1, f._trimT / WARP_TRIM.releaseSec);
        const cap = Math.sin(WARP_TRIM.maxHoldPitchDeg * DEG);
        c.pitch *= 1 - held;
        const trim = held * Math.asin(clamp(((f._trimY - f.pos.y) * WARP_TRIM.errGain) / this.core.speed, -cap, cap));
        c.climb = cmd.over ? Math.max(trim, c.climb) : trim; // over: a ridge ahead (overland.js)
      }
    }
    if (f.world && !c.fly && !c.speed) this.crew.frame(dt, c, this.core, f.world.referee.site);
    return c;
  }

  catapult(f, dt) {
    const { core, F } = this;
    this.launching = Math.max(0, this.launching - dt);
    const at = atmosphere(f.pos.y);
    const s = 1 - this.launching / this.launchSec;
    const v = this.launchFrom + (presetSpeed(F, 'cruise', at) - this.launchFrom) * (1 - (1 - s) ** 1.6);
    const ae = aeroAt(F, v / at.a);
    const trim = alphaForLift((F.m * G) / (0.5 * at.rho * v * v * F.S), ae.clmax, ae.cla) - F.inc;
    const pushed = (v - core.speed) / (dt * G);
    const { spool } = core;
    core.set(v, core.heading, 0, f.pos.y, 0, Math.min(trim, 8 * DEG));
    core.ax = pushed;
    core.alpha = core.pitch;
    core.demand = 1;
    core.spool = lag(spool, 1, 3, dt);
    core.reheat = F.wet ? 1 : 0; // lit in the hall, it burns until cruise
    this.preset = 'cruise';
    f.boosting = false;
  }

  /** Where the air has the aircraft this moment (../physics/ride.js): only what is drawn moves, the flight goes on along its line. */
  sway(f, alpha) {
    const { view } = this;
    const { x, y, roll, pitch, yaw } = f.world.air.ride.at(alpha, carried);
    if (!(x || y || roll || pitch || yaw)) return;
    const k = mercatorScale(f.latDeg);
    view.pos.x += Math.cos(f.track) * x * k;
    view.pos.z += Math.sin(f.track) * x * k;
    view.pos.y += y;
    view.orientation.multiply(swayed.setFromEuler(angles.set(pitch, -yaw, -roll)));
  }
  publish(f, alpha) {
    const { core, previous, view, written: w } = this;
    w.heading = f.heading = core.heading;
    w.pitch = f.pitch = core.pitch;
    w.bank = f.bank = core.bank;
    w.speed = f.speed = core.speed;
    f.path = core.gamma;
    f.track = Math.atan2(core.vel.x, -core.vel.z);
    f.rollRate = core.p;
    f.turnRate = -core.pathRate.y;
    f.pitchRate = core.pathRate.dot(rightOfTrack.set(Math.cos(f.track), 0, Math.sin(f.track)));
    f.manualBank = core.kept;
    f.enginePower = shaft(core.demand);
    f.engineSpool = shaft(core.spool);
    f.agl = f.pos.y - f.groundElev;
    f.floorContact = null;
    view.pos.lerpVectors(previous.pos, f.pos, alpha);
    view.vel.lerpVectors(previous.vel, core.vel, alpha);
    view.orientation.slerpQuaternions(previous.q, core.q, alpha);
    if (f.world) this.sway(f, alpha);
    readAttitude(view.orientation, view);
    view.path = Math.atan2(view.vel.y, Math.hypot(view.vel.x, view.vel.z));
    view.track = Math.atan2(view.vel.x, -view.vel.z);
  }
}
