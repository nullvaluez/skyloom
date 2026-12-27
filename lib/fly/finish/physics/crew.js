import { G, atmosphere, clamp, lag, mix, smooth, wrap } from '../flight/core.js';
import { LEVERS, LIFT, PEDAL, SLOW, airbrake, brakesOf, liftPlan, pull } from '../landing/plan.js';
import { lifts } from '../landing/sense.js';
import { FLARE } from './flare.js';

const DEG = Math.PI / 180;
const AIM = 300; // m past the threshold
const SHORT = { from: 260, room: 22 }; // m before the threshold up to which nobody lands, and how high over the ground he stays until then
/**
 * The path of a helped landing. steep: down to here it stays where it is left; pushed, up: no stick gets it further
 * (heavy: for an aircraft that answers late); rate: rad/s of a full stick, times the seconds the type needs to answer:
 * nobody can hold what moves faster than he sees it; tap: the share of it a short touch gets; most: the fastest at all;
 * beam: a path this close to the touchdown zone goes there; from: level flight joins the descent where it is this steep.
 */
const PATH = { steep: -7 * DEG, pushed: -9 * DEG, heavy: -6 * DEG, up: 12 * DEG, rate: 0.045, most: 0.13, tap: 0.3, beam: 2.2 * DEG, from: -2.6 * DEG };
/** A stick moved through the right value rests there until the aircraft has arrived and `sec` more, so that who lets go in time has it. */
const LEAD = 0.4; // of the seconds a type needs to answer: how far ahead the bend of its own path is counted
const EASE = 0.2; // g the wing is let go by once the wheels have touched
const NOTCH = { sec: 0.5, near: 0.6 * DEG, track: 2 * DEG };
const JOIN = [0.16, 0.12]; // g a landing asked for bends its path with, down to the one that leads to the runway; the second for a heavy one
/** The climb after a take-off. level: m, 1,500 ft, where it eases into level flight; gives: g the seat gives way by; soft: s until it does; last: how soon the last degrees go, over the seconds a type needs to answer; done: rad; room: m it may take to get level: who would need more, a fighter, gains no more speed until then, or it is through 4,000 ft. */
const AWAY = { level: 457, room: 400, gives: 0.19, soft: 1.2, last: 0.45, done: 0.1 * DEG };
const air = {};
export const GEAR_HIGH = 6096; // m above the sea, 20,000 ft: higher up nobody moves the wheels

/** Seconds something has been held one way, + or -, 0 when let go. */
const same = (held, stick, dt) => (Math.abs(stick) < 0.05 ? 0 : (Math.sign(stick) === Math.sign(held) ? held : 0) + Math.sign(stick) * dt);

/**
 * The hands a player has not got: levers, pedals and the small corrections of the last hundred metres. Everything here
 * works through the controls of the aircraft (core.js, wheels.js), never on its forces. "Pilot" handling keeps the
 * levers that follow a rule (flaps by speed, gear with the preset) and takes away what flies: the held path, the flare,
 * the feet on a crosswind landing and the runway keeping.
 *
 * State the referee and the HUD read: gearDown, flare 0..1, taxi, climbing.
 */
export class Crew {
  constructor(gear, F) {
    this.gear = gear; // gear.js: speeds and wheels
    this.answer = 1 / F.ka + 1 / F.wq; // s until this aircraft does what it is asked
    this.brakes = brakesOf(F, gear);
    this.lift = liftPlan(F, gear);
    this.off = {};
    this.reset();
  }
  /** airborne: the start is in the air, or a warp. */
  reset({ gearDown = false } = {}) {
    this.gearDown = gearDown || !!this.gear.fixed;
    this.byHand = false; // the player has moved the gear: leave it to him until it has stood on the ground
    this.path = null; // rad, the approach path the aircraft was left on
    this.left = 0; // s since the stick last moved it
    this.held = this.turned = 0; // s the stick has been held the same way: a touch does little, a held key all; + back, right
    this.notch = { path: Infinity, track: 0 }; // s spent there; Infinity: none on the way
    this.flare = 0;
    this.climbing = 0; // s since the wheels left the runway, 0 when not climbing out
    this.pulls = 0; // m/s^2 the long brake of a landing slows it down with
    this.stowed = false; // the wheels have just gone in by themselves, for speed
    this.aim = 0; // m/s equivalent it lands with now, its allowance for the wind included
    this.joined = false; // on its way down to the runway
    this.taken = 0; // s since somebody has asked for that landing
    this.align = { heading: 0, k: 0 };
    this.keep = { error: 0, cross: 0 };
    this.standing = false;
    this.rolledFor = 0; // s since the touchdown
    this.foot = 0; // on the brakes by itself, 0..1
    this.pedal = 0; // as far as the key has pushed it, 0..1
    this.ready = 0; // s at full power on a catapult
    this.nose = { to: 0, rate: 0 }; // where the climb wants it
    this.levels = 0; // s since it eases out of the climb
    this.yours = false; // somebody else has taken this climb over
    this.set = 1; // the power this take-off is flown with
    this.bolted = false; // no wire has held: up and round again
    this.course = null; // rad, where the nose pointed when somebody last steered, off the runway
  }

  /** Why the lever of the wheels does not move: too fast for the legs, or too high; or null. One rule for the whole fleet. */
  locked(core) {
    return this.gear.fixed ? null : core.eas > core.F.gearMax ? 'fast' : core.pos.y > GEAR_HIGH ? 'high' : null;
  }

  toggleGear(core) {
    if (this.gear.fixed || (core && this.locked(core))) return false;
    this.gearDown = !this.gearDown;
    this.byHand = true;
    this.path = null;
    return true;
  }

  /**
   * Before every step. c: the command for core.js, already filled with the stick. site: { ops, runway, height of the
   * wheels over the ground, m }; runway, the one ahead or below, or null: { distance m to the threshold, height,
   * left to its far end, lateral + right of it, headingError of the nose, trackError of the way over the ground, heading }.
   */
  frame(dt, c, core, site) {
    const { gear } = this;
    const { wheels } = core;
    const { runway, rise } = site;
    const height = core.gear > 0.5 ? site.height : core.agl - core.hull.depth; // of what meets the ground first
    const ship = runway?.deck ?? null;
    const helped = !c.pilot;
    const slow = c.preset === 'slow';
    const going = !slow && !c.brake; // cruise or burner asked for: away from here
    const onGround = core.down || core.onWheels > 0.05;
    const lands = runway && !this.climbing ? site.lands : null; // asked for (../landing/service.js): { key: 0..1 }
    this.taken = lands ? this.taken + dt : 0;
    if (!lands) {
      this.pulls = 0;
      this.joined = false;
    }
    c.approach = null;
    c.align = null;
    core.tipRoom = helped && this.gearDown ? core.hull.room(core) : Infinity;

    if (onGround) {
      this.roll(dt, c, core, site, helped);
      return;
    }
    core.reverseTo = 0;
    wheels.brake = 0;
    wheels.steer = c.turn;

    // ---- gear ----
    if (this.climbing > 0) this.climbing += dt;
    else {
      this.levels = 0;
      this.yours = false;
    }
    const ahead = runway && runway.distance > -200 && runway.distance < 7500 && runway.height < 650;
    const over = core.eas / gear.approach;
    if (lands) this.levers(core, over, runway);
    else if (!gear.fixed && !this.byHand && !(site.eased && !this.gearDown && core.eas > 0.97 * core.F.gearMax)) {
      const field = site.field && height < 90 && core.vel.y < -1; // slow, low and sinking toward a meadow or a beach
      if (this.gearDown) {
        if ((this.climbing > 1 && height > 12 && core.vel.y > 1) || (going && core.eas > 1.55 * gear.approach && core.vel.y > -1.5) || (!ahead && !this.climbing && slow && (height > 500 || (height > 60 && core.vel.y > 1.5)))) this.gearDown = false;
      } else if (slow ? (ahead || field) && core.eas < 1.9 * gear.approach && core.vel.y < 2 : ahead && height < 450 && core.eas < 1.4 * gear.approach && core.vel.y < 0 && !this.climbing) this.gearDown = true; // slow and low before a runway it comes out whatever the lever says
    }
    if (this.gearDown && core.eas > 1.12 * core.F.gearMax && !gear.fixed) this.gearDown = false; // before it is torn off
    // Nobody flies past the limit with the wheels out: they start in early enough to be home by then.
    const gains = G * (core.ax - Math.sin(core.gamma)); // m/s a second
    if (site.eased && this.gearDown && !gear.fixed && (height > 8 || core.eas > 0.97 * core.F.gearMax) && core.eas + Math.max(0, gains) * (c.preset === 'boost' ? 1.7 : 1.15) * core.F.gearSec * core.gear > 0.985 * core.F.gearMax) {
      this.gearDown = this.byHand = false;
      this.stowed = true;
    }
    core.gearTo = this.gearDown ? 1 : 0;
    // Slow and low over open water, or in front of a runway with the gear up on purpose: down on the belly, just as gently.
    const belly = !this.gearDown && height < 150 && (site.water || (this.byHand && runway?.left > 0 && runway.distance < 7500));
    const landing = slow && !this.climbing && (this.gearDown || belly || !!lands);

    // ---- flaps follow the speed; the spoilers are the airbrake ----
    const full = 1 - smooth(1.3, 1.75, core.eas / gear.approach);
    const sails = core.F.eng === 'none'; // every bit of drag costs a sailplane the runway
    if (!lands) core.flapTo = landing && !sails ? Math.max(0.35, full) * (core.eas < 2.1 * gear.approach ? 1 : 0)
      : this.climbing ? 0.45 * (1 - smooth(1.25, 1.6, core.eas / gear.rotate)) : 0;
    core.spoilerTo = c.brake && !landing ? c.brake * 0.6 : 0;

    let aim = 0; // m/s to land with
    if (landing) {
      const head = Math.max(0, -(core.wind.x * Math.sin(core.heading) - core.wind.z * Math.cos(core.heading)));
      c.approach = gear.approach + (sails ? 1 + clamp(0.7 * head, 0, 10) : clamp(0.4 * head, 0, 7)); // no engine, no second try: speed against the wind
      aim = this.aim = c.approach;
      if (lands) this.slowDown(dt, c, core, runway, lands.key);
    }

    // ---- the path: where the pilot leaves it, it stays; near a runway it finds the touchdown zone ----
    if (!helped) {
      this.path = null;
      this.flare = 0;
      return;
    }
    if (this.climbing) {
      this.path = null;
      if (site.eased) this.away(dt, c, core, height);
      else if (this.climbing > 1.2 && (height > 300 || (height > 150 && core.eas > 1.7 * gear.rotate))) this.climbing = 0;
      else if ((going || this.bolted) && !c.pitch) c.climb = core.F.climb * DEG * smooth(gear.rotate * 0.98, gear.rotate * 1.12, core.eas) * smooth(-0.6, core.F.climbSec ?? 3.2, this.climbing);
      return;
    }
    if (!landing || height > (lands ? 1500 : 900)) {
      this.path = null;
      this.flare = lag(this.flare, 0, 3, dt);
      return;
    }
    // The stick moves the path itself, up as fast as down, and let go it stays: what carrier jets call the precision
    // landing mode. A load for a stick is no law down here, where the wing has half a g to give and four to lose.
    const v = Math.max(15, core.speed);
    const stick = c.pitch;
    c.pitch = 0;
    const lined = runway && runway.distance > -150 && (lands ? Math.abs(runway.trackError) < 1 && Math.abs(runway.lateral) < 300 + 0.6 * Math.max(0, runway.distance)
      : Math.abs(runway.trackError) < 0.35 && Math.abs(runway.lateral) < 60 + 0.12 * Math.max(0, runway.distance));
    // On a ship the slope is that over a deck which sails away: less steep over the water.
    const beam = !lined ? 0 : ship ? -Math.atan((runway.height / Math.max(12, runway.distance + runway.aim)) * (runway.closing / v)) : -Math.atan2(runway.height, Math.max(60, runway.distance + AIM));
    // No engine: the airbrakes hold the speed on the path, once the runway cannot be missed any more.
    if (sails) {
      const spare = lined ? smooth(2.2 * DEG, 3.2 * DEG, -beam) : 1 - smooth(8, 25, height);
      core.spoilerTo = clamp(0.2 * (core.eas - aim), 0, 1) * spare + 0.6 * smooth(3.5, 1, height);
      if (lands) c.brake = lined ? clamp(0.08 * (core.eas - aim - 1), 0, 0.3) * spare : 0; // no more than the glide can spare
    }
    const was = this.path ?? core.gamma;
    const { answer, notch } = this;
    const room = (0.8 * core.spare * G) / v; // rad/s the wing can bend the path with
    let path = was;
    const bends = (mix(...JOIN, smooth(0.5, 1.1, answer)) * G) / v;
    const pressed = !this.held;
    this.held = same(this.held, stick, dt);
    if (this.held) {
      this.left = 0;
      const long = Math.abs(this.held);
      const rate = Math.min(PATH.most, PATH.rate / answer, room) * mix(PATH.tap, 1, smooth(0.35, 1.1, long));
      path += stick * mix(rate, Math.max(rate, room), stick > 0.7 ? smooth(1.8, 3, long) : 0) * dt; // a long pull means away from here
      if (pressed) notch.path = lined && Math.abs(was - beam) > NOTCH.near ? 0 : Infinity;
      if (lined && notch.path < NOTCH.sec && (notch.path || (was - beam) * (path - beam) <= 0)) {
        path = beam;
        notch.path += Math.abs(core.gamma - beam) < NOTCH.near ? dt : 1e-6;
      }
    } else {
      this.left += dt;
      const joins = path > beam && beam < PATH.from && this.left > (lands ? 0.1 : 0.8); // slowed down in front of a runway and let go: down it goes
      // A landing asked for stays level until the way down is steep enough, and never drags in low; too high it goes down as steeply as one may, and is foretold as what it is.
      if (lands && lined && beam < PATH.from) this.joined = true;
      const way = lands && lined ? (this.joined ? Math.max(beam, PATH.steep) : 0) : beam;
      if (lined && (lands || beam > PATH.steep) && (joins || Math.abs(beam - path) < PATH.beam)) path = lands ? path + clamp((way - path) * 0.5, -bends, bends) * dt : lag(path, beam, 0.5, dt);
      else if (lands && !lined && path > 0) path = Math.max(0, path - bends * dt); // no way down any more: level, and not on up
    }
    // No higher than the engines carry it at this speed, no further than the aircraft can follow.
    const leads = Math.max(3 * DEG, 1.4 * answer * room);
    const settle = belly ? 0.15 : ship ? 0.8 * core.F.sink : core.F.sink * FLARE.touch + 0.1; // m/s at the wheels; on the belly it is held off until it is slow, on a deck it is not held off at all
    const time = FLARE.time + FLARE.slow * answer;
    // Nor steeper than it can still be caught: whoever pushes over the runway has forgotten how much he sits on.
    const low = Math.max(mix(PATH.pushed, PATH.heavy, smooth(0.5, 1.1, answer)), rise - (settle + height / (time + answer)) / v);
    const top = Math.min(PATH.up, 0.9 * core.excess + 1.2 * (core.eas / aim - 1), core.gamma + leads);
    this.path = clamp(path, Math.max(low, core.gamma - leads), Math.max(top, low));
    c.climbRate = (this.path - was) / dt;
    this.steer(dt, c, core, lined ? runway : null, v, height, !!lands);
    c.climb = this.path;
    if (ship) return;
    // Short of the runway a hill or a roof lies below, no place to set it down: over it with room to spare, and only then down.
    if (lined && !sails && !belly && runway.distance > SHORT.from) {
      this.flare = lag(this.flare, 0, 6, dt);
      const lacks = SHORT.room - height;
      if (lacks > 0) {
        this.path = Math.max(this.path, Math.min(this.path + 0.12 * dt, rise + Math.min(0.12, (0.5 * lacks) / v)));
        c.climbRate = (this.path - was) / dt;
        c.climb = this.path;
      }
      return;
    }

    // ---- the flare: sink no faster than the height left allows, and set it down ----
    const soon = Math.max(0, height + Math.min(0, core.vel.y) * FLARE.lead * answer); // judge the height it will have then
    const allowed = settle + soon / time;
    const near = height < 45;
    const down = near && stick < 0.3;
    const flaring = near && (rise - Math.sin(this.path)) * v > allowed; // toward the ground, which may climb
    this.flare = lag(this.flare, flaring || (down && height < 3) ? 1 : 0, 6, dt);
    // Low and slow with the gear out means down, also after a bounce or a pull too much: gently.
    if (down && height < 15) c.climb = Math.min(c.climb, rise - Math.min(allowed, settle + 0.08 * height) / v);
    if (flaring) {
      c.climb = rise - allowed / v;
      if (rise * v - core.vel.y > 0.7 * allowed) c.climbRate = allowed / (time * v);
    }
    // Power off over the runway, late enough that it does not run out of speed before it is down.
    if (down && height < Math.min(FLARE.cut * time, (0.06 * v * core.F.m) / Math.max(1, core.drag))) c.lever = 0;
    if (near) c.climb -= Math.max(0, core.pitch - (core.F.strike - 2) * DEG) * 0.6; // not onto its tail
    // A heavy aircraft is still bending its path when it gets there: ease off as early as it needs.
    c.climb -= LEAD * answer * (core.pathRate.x * Math.cos(core.heading) + core.pathRate.z * Math.sin(core.heading));

    // ---- the feet: out of the crab before the wheels meet the ground, a wing into the wind ----
    const k = smooth(0.155 * v, 0.05 * v, height); // some three seconds of it
    if (k > 0 && core.vel.y < 1) {
      // Only as far as the wing may dip: what is left of the crab the tyres take.
      const dip = (0.9 * Math.abs(core.beta) * core.qbar * core.F.S) / (core.F.m * 9.80665);
      const most = Math.min(core.F.b > 25 ? 0.085 : 0.13, 0.8 * core.tipRoom);
      this.align.k = Math.min(k, (0.9 * most) / Math.max(1e-3, dip) + 0.45);
      this.align.heading = runway && Math.abs(runway.trackError) < 0.5 ? runway.heading : Math.atan2(core.vel.x, -core.vel.z);
      c.align = this.align;
    }
  }

  /**
   * Away from the runway without a key, by the nose, as crews fly it: the path follows by itself, and nothing swings. At
   * 1,500 ft it eases into level flight. Who pushes, rolls or brakes has the aircraft at once and for good, who pulls until
   * he lets go. A turn banks at once, as far as the height has room for the wing, and goes on climbing.
   */
  away(dt, c, core, height) {
    if (c.brake > 0.1) { this.climbing = 0; return; }
    if (c.pitch < -0.1 || c.roll) this.yours = true;
    if (this.yours) {
      if (height > 150 || core.eas > 1.7 * this.gear.rotate) this.climbing = 0; // until then flaps and wheels are those of a take-off
      return;
    }
    if (c.preset === 'slow') c.preset = 'cruise';
    if (c.preset === 'cruise' && !c.power) {
      const drags = core.drag / (core.F.m * G);
      const room = clamp(AWAY.level + AWAY.room - height, 60, AWAY.room);
      const most = Math.sqrt((room * AWAY.gives * G) / Math.max(1e-3, 1 - Math.cos(core.gamma)));
      const power = (drags + Math.sin(core.gamma) + 0.04 * (most - core.speed)) / Math.max(0.01, core.excess + drags);
      if (power < 0.94) c.lever = Math.max(0, power);
    }
    c.lateral = Math.min(1.1, 0.1 + Math.max(0, height) / 110);
    if (c.pitch > 0.1) return;
    c.pitch = 0;
    if (height < AWAY.level && !this.levels) { this.holdNose(c, core, height); return; }
    this.levels += dt;
    c.climb = core.gamma;
    c.climbRate = -Math.min(((AWAY.gives * G) / Math.max(15, core.speed)) * smooth(0, AWAY.soft, this.levels), Math.min(1, AWAY.last / this.answer) * core.gamma);
    if (core.gamma < AWAY.done) this.climbing = 0;
  }

  /** The nose of a take-off once the wheels are off: up to the angle of the climb, no closer to the runway with its tail than on the wheels, no steeper than the engines carry it, and never near the stall, whatever somebody has done to it. */
  holdNose(c, core, height) {
    const { F } = core;
    const clear = (F.strike - LIFT.holds[1]) * DEG + Math.atan(Math.max(0, height) / (0.4 * F.L));
    this.nose.to = Math.min(this.lift.nose * DEG, clear, core.pitch - core.gamma + 0.95 * core.excess, core.gamma + 0.7 * core.alphaMax);
    this.nose.rate = Math.max(LIFT.rate, this.lift.rate) * DEG;
    c.nose = this.nose;
  }

  /** The levers of a landing asked for: some flaps, the wheels, all of the flaps, each when the last has done its travel. */
  levers(core, over, runway) {
    const { gear } = this;
    const { F } = core;
    const soon = runway.distance < 45 * core.speed;
    const settled = Math.abs(core.flap - core.flapTo) < 0.02;
    if (!gear.fixed && !this.byHand && !this.gearDown && soon && settled && (core.flapTo || F.eng === 'none') && over < Math.min(LEVERS.wheels, (0.97 * F.gearMax) / gear.approach)) this.gearDown = true;
    if (F.eng === 'none' || over > 2.1) core.flapTo = 0;
    else if (over < LEVERS.full && (core.gear > 0.98 || this.byHand)) core.flapTo = 1;
    else if (over < LEVERS.flaps && soon && this.taken > LEVERS.first) core.flapTo = Math.max(core.flapTo, LEVERS.some);
  }

  /** One long brake from wherever it is taken to the gate (../landing/plan.js), then the speed it lands with: engine and airbrake as one lever. */
  slowDown(dt, c, core, runway, key) {
    const { F } = core;
    if (F.eng === 'none') return; // what it can spare on its path, below
    atmosphere(core.pos.y, air);
    const v = core.speed;
    const to = c.approach / Math.sqrt(air.rho / 1.225) + v - core.mach * air.a; // over the ground
    if (this.taken <= dt) this.pulls = Math.max(0, G * (Math.sin(core.gamma) - core.ax)); // it goes on from the brake that is out already
    const want = clamp(pull(v, to, runway.distance - SLOW.gate * to, key, this.brakes.good), -1.5, 1.2 * G);
    this.pulls += clamp(want - this.pulls, -SLOW.onset * dt, SLOW.onset * dt);
    const W = F.m * G;
    const full = airbrake(F, core.eas);
    const need = core.drag / W - core.brakeOut * full + Math.sin(core.gamma) - this.pulls / G; // g the engines have to give, or the airbrake to take
    c.lever = clamp(need / Math.max(0.01, core.excess + core.drag / W), 0, 0.94);
    c.brake = clamp((core.thrust / W - need - 0.012) / full, 0, 1);
    c.approach = Math.max(c.approach, core.eas - 5); // or the core opens its own
  }

  /** Turning near the ground: as steep as the height allows. Nobody steers: hold the line of the runway ahead against the wind. */
  steer(dt, c, core, runway, v, height, lands) {
    this.turned = same(this.turned, c.turn, dt);
    c.lateral = Math.min(mix(0.45, 1.1, smooth(0.5, 1.6, Math.abs(this.turned))), 0.1 + height / 110); // g
    if (!runway || c.roll) return;
    const off = -runway.trackError; // + to the right
    const reach = clamp(runway.distance + (runway.deck ? 150 : 400), runway.deck ? 180 : 350, lands ? 2600 : 1800);
    const most = lands ? clamp(0.25 + Math.abs(runway.lateral) / 2400, 0.3, 0.6) : 0.3; // from far aside a landing asked for cuts across
    const want = clamp(-runway.lateral / (0.45 * reach), -most, most);
    if (this.turned) {
      if (Math.abs(want - off) > NOTCH.track) this.notch.track = 0;
      else this.notch.track += dt;
      if (!this.notch.track || this.notch.track > NOTCH.sec) return;
    }
    const rate = clamp((want - off) * (0.9 + 60 / v), -0.12, 0.12); // rad/s
    c.lateral = 0.8;
    c.turn = clamp((rate * v) / G / c.lateral, -0.8, 0.8) * smooth(1, 6, height) * (lands ? 1 : 1 - smooth(700, 900, height));
  }

  /** On the wheels: levers, brakes, pedals. */
  roll(dt, c, core, site, helped) {
    const { ops, runway } = site;
    const { wheels, F } = core;
    const v = wheels.rolls;
    const landed = this.climbing === 0;
    if (!this.standing) {
      this.standing = true;
      this.byHand = false;
    }
    this.path = null;
    if (wheels.ground.kind === 'deck' && core.board) return this.aboard(dt, c, core, site, helped);
    // Sliding on its belly it stays there; once it has stopped, the legs lift it.
    const lies = !wheels.touching && core.gear < 0.98;
    if (!lies || (v < 0.5 && !site.water)) this.gearDown = true;
    core.gearTo = +this.gearDown;

    // Power: the operations lever, the trigger, or Shift held.
    let lever = c.preset === 'boost' && c.held ? 1 : Math.max(ops.throttle, c.power || 0);
    if (c.brake > 0.1) lever = 0;
    if (site.eased && helped && this.climbing > 0.05 && c.brake < 0.1) lever = 1; // it has flown already: a wheel that touches once more does not end the take-off
    if (ops.taxiAssist && lever > 0) lever = clamp(((this.gear.taxi - v) * 0.45 + 0.25) / (F.dry ? F.dry / F.m : 3), 0, 0.5);
    // An airliner takes off with what the real engines have where the runway is long enough; from a landing that goes round, or on a short one, with everything.
    if (this.climbing === 0 || !site.eased) this.set = 1;
    if (F.flex && site.eased && helped && lever > 0.9 && v < 15 && this.climbing < 0.05) {
      this.set = lifts(core, this, this.off, runway?.left ?? 0).set;
    }
    c.lever = Math.min(lever, this.set);
    if (lever > 0.55 && v > 0.3) this.climbing = this.climbing || 1e-3;
    else if (lever < 0.3) this.climbing = 0;

    const rolling = landed && lever < 0.2 && v > 3;
    core.spoilerTo = rolling && v > 0.35 * this.gear.approach ? 1 : 0;
    core.reverseTo = F.rev && rolling && v > (helped ? 0.42 * this.gear.approach : 12) && (helped || ops.runway?.reverse) ? 1 : 0;
    if (F.roar && core.reverseTo && core.reverse > 0.6 && v > 0.55 * this.gear.approach) c.lever = F.roar; // the sleeves are open: now the power that gives a landing its sound
    core.flapTo = landed && v > 0.4 * this.gear.approach ? 1 : F.flapCl ? 0.45 : 0;
    // Nobody on the brakes after a landing: they come on by themselves, down to a walk, and hold at a stop.
    this.rolledFor = landed ? this.rolledFor + dt : 0;
    // On snow and ice a tyre that brakes has nothing left to steer with: half of what it holds.
    // The nose comes down before anybody brakes, or it falls. A fighter with runway to spare holds it up and lets the air do it.
    const level = wheels.tailWheel || wheels.legs[2].on || v < 20;
    wheels.nose = helped && F.aero && rolling && !c.brake && runway?.left > 1400 && core.eas > 0.9 * this.gear.approach ? F.aero * DEG : 0;
    // A tyre that slides sideways has nothing left for the brakes: first back on the line, then slower. In a gale on a wet runway that is what keeps it on the runway.
    const aside = smooth(2.5 * DEG, 7 * DEG, Math.max(Math.abs(wheels.legs[0].slip), Math.abs(wheels.legs[1].slip))) * smooth(6, 14, v);
    const eased = site.eased && helped && landed; // the key is a pedal, and what comes by itself leaves it something to do
    // As hard as it takes to stand before the end of the runway, if that is more than comfort asks for.
    const takes = runway?.left > 0 ? Math.min((1.2 * v * v) / (2 * Math.max(20, runway.left - 60) * F.stop * G), (0.85 * wheels.ground.grip) / F.stop, 1) : 0;
    const auto = helped && lever === 0 && level ? Math.max(takes, Math.min(v < 14 ? 0.35 : eased ? PEDAL.auto : F.nhi ? 0.7 : 0.55, (0.5 * wheels.ground.grip) / F.stop)) * smooth(0.2, 1.4, this.rolledFor) * (1 - 0.9 * aside) : 0;
    this.foot = lag(this.foot, auto, auto > this.foot ? 2.5 : 12, dt);
    // Hard braking puts a tail-dragger on its nose; careful feet know how much it takes.
    // The key is held since long before the wheels are down: a little until the nose is, then all of it within a second. A tap gives a little.
    this.pedal = eased ? this.pedal + clamp((level ? c.brake : Math.min(c.brake, PEDAL.first)) - this.pedal, -dt / PEDAL.tap, dt / PEDAL.sec) : 0;
    const pressed = eased ? Math.min(this.pedal, ((0.92 * wheels.ground.grip) / F.stop) * (1 - 0.6 * aside)) : c.brake;
    if (site.chute) core.shove.addScaledVector(core.vel, (-site.chute * dt) / Math.max(1, core.speed));
    wheels.brake = Math.min(Math.max(pressed, this.foot), helped && wheels.tailWheel ? 0.1 + 0.5 * smooth(wheels.stance - 2.5 * DEG, wheels.stance - 0.6 * DEG, core.pitch - wheels.uphill) : 1);
    wheels.steer = c.turn;
    wheels.parkingBrake = !!ops.parkingBrake;
    wheels.keep = null;
    wheels.vane = helped ? 0 : 0.5;
    wheels.tied = false;
    wheels.feet = helped && wheels.tailWheel ? (lever > 0.55 ? 1.2 : 2.6) : 0;
    if (helped && runway && Math.abs(runway.headingError) < 0.25 && Math.abs(runway.lateral) < 60) {
      this.keep.error = runway.headingError;
      this.keep.cross = runway.lateral;
      wheels.keep = this.keep;
      this.course = null;
    } else if (helped && v > 2) {
      // On a meadow or a slope: straight on, the way he pointed it last.
      if (this.course == null || Math.abs(c.turn) > 0.05) this.course = core.heading;
      this.keep.error = wrap(this.course - core.heading);
      this.keep.cross = 0;
      wheels.keep = this.keep;
    }
    this.flare = lag(this.flare, 0, 3, dt);
    if (helped && landed && lever < 0.3) c.ease = EASE; // or a light one hops off again and floats
    // Past the speed it flies at, a helped aircraft lifts its own nose; a tail-dragger first lifts its tail to see and to gain speed.
    if (helped && lever > 0.55 && !c.pitch && wheels.touching) {
      const e = core.eas / this.gear.rotate;
      if (wheels.tailWheel) c.pitch = e > 1.02 ? 0.6 : e > 0.5 ? clamp(8 * (1.5 * DEG - core.pitch + wheels.uphill), -0.8, 0) : 0;
      else if (site.eased) { if (e > this.lift.up) c.pitch = (this.lift.rate / F.nodes) * (1 - smooth(F.strike - LIFT.holds[0], F.strike - LIFT.holds[1], (core.pitch - wheels.uphill) / DEG)); } // ../landing/plan.js
      else if (e > 1.07) c.pitch = clamp(2.4 / F.nodes, 0.45, 0.85); // a heavy one at two and a half degrees a second
    }
    if (helped && site.eased && this.climbing && !wheels.touching && !core.hull.touching && Math.abs(c.pitch) < 0.1 && lever > 0.55) this.holdNose(c, core, site.height); // nobody lets go of it when the wheels leave, or they touch again
  }

  /**
   * On the deck of a ship. Down means full power, for only a wire can hold it and there is no runway left without one;
   * on the catapult full power is the sign to fire. After that it is a take-off like any other.
   */
  aboard(dt, c, core, { ops, runway }, helped) {
    const { wheels, board, F } = core;
    const v = wheels.rolls;
    this.gearDown = true;
    core.gearTo = 1;
    core.spoilerTo = core.reverseTo = 0;
    wheels.steer = c.turn;
    wheels.vane = helped ? 0 : 0.5;
    wheels.keep = null;
    const asked = c.preset === 'boost' && c.held ? 1 : Math.max(ops.throttle, c.power || 0);
    const holds = board.wire && !board.done;
    if (holds) ops.throttle = 0;
    const lever = board.shot ? 1 : board.wire ? (holds && board.held < 0.7 ? 1 : 0) : v > 20 && helped ? 1 : c.brake > 0.1 ? 0 : asked;
    c.lever = lever;
    if (board.shot || (lever > 0.55 && v > 20 && !board.wire)) this.climbing = this.climbing || 1e-3;
    else if (lever < 0.3) this.climbing = 0;
    this.bolted = !!this.climbing && !board.shot;
    core.flapTo = this.climbing ? 0.45 : 1;
    wheels.brake = holds || lever > 0.1 ? 0 : Math.max(c.brake, 0.8);
    const cat = board.shot ? null : board.deck?.catapult(core, board, wheels);
    wheels.tied = !!cat;
    if (cat) {
      // Held back until the engines give all they have, and a breath more.
      this.ready = lever > 0.9 && core.spool > 0.92 ? this.ready + dt : 0;
      if (this.ready > 0.9) {
        const wind = -(core.wind.x * Math.sin(core.heading) - core.wind.z * Math.cos(core.heading)) + board.deck.speed; // over the deck
        board.fire(cat, clamp(1.22 * this.gear.rotate - wind, 40, 85));
        wheels.tied = false;
        this.ready = 0;
      }
    } else if (helped && runway?.deck && v > 5) {
      this.keep.error = runway.headingError;
      this.keep.cross = runway.lateral;
      wheels.keep = this.keep;
    }
    if (board.wire && board.done && asked > 0.5) board.reset();
    // Past its speed it lifts its own nose, as on land.
    if (helped && this.climbing && !board.shot && !c.pitch && core.eas > 1.02 * this.gear.rotate) c.pitch = 0.45;
  }

  /** The wheels have just left the ground. */
  liftoff() {
    this.standing = false;
    this.course = null;
    this.rolledFor = this.foot = this.pedal = 0;
  }
}
