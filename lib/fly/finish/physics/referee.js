import { mercatorScale } from '../../coords.js';
import { airportEligible, airportFrame, airportLocal, airportPoint, nearbyOperationsAirports } from '../../operations-airports.js';
import { operationsProfile } from '../../operations-profiles.js';
import { completeAtStand, completeOnRunway } from '../../ops/completion.js';
import { advanceRouteMarker } from '../../ops/ground-step.js';
import { runwayPath, runwayState } from '../../ops/runway-model.js';
import { recordStep, startRollout } from '../../ops/telemetry.js';
import { touchdownDetail } from '../../ops/touchdown.js';
import { runwayFlightOn } from '../../runway-flight.js';
import { chutePull } from '../landing/chute.js';
import { clamp, wrap } from '../flight/core.js';

const LOOK = 0.25; // s between two looks for a runway
const SEE = 9000; // m
const FIELDS = new Set(['grass', 'soil', 'sand', 'snow', 'ice', 'asphalt', 'concrete']);

/**
 * FlightOperations while FINISH_PHYSICS is on. The aircraft flies, rolls and stands by its own forces; this only says
 * in the words the rest of the game knows (phase, airport, runway, events, telemetry) what it is doing, passes the
 * levers on, and finds the runway ahead in free flight. No mode: gear down over a runway is a landing.
 */
export class Referee {
  constructor({ runtime, ops }) {
    this.runtime = runtime;
    this.ops = ops;
    this.next = 0;
    this.clock = 0;
    this.site = { ops, runway: null, height: Infinity, field: false, water: false, rise: 0 }; // for crew.js; field: open, level ground below; water: deep; rise: of the ground along the way, metre a metre
    this.path = { distance: 0, left: 0, height: 0, lateral: 0, headingError: 0, trackError: 0, heading: 0 };
    this.strip = {}; // the same of a ship (deck.js)
    this.was = { touching: false };
    this.air = 1; // s since anything touched the ground
    this.offRunway = 0;
  }

  /** FlightOperations.advance: levers and phases of this frame. True: the aircraft stands still (menu, end of a flight). */
  advance(dt, f, cmd, held) {
    const { ops } = this;
    if (held || ops.phase === 'hangar' || ops.phase === 'completed' || ops.phase === 'crashed') return true;
    const { crew, core } = f.dynamics;
    const { wheels } = core;
    const step = Math.min(dt, 0.1);
    this.clock += step;
    ops.elapsed += step;
    this.runtime.landing?.intend(step, f, cmd);
    this.site.eased = !!this.runtime.landing;
    this.site.lands = this.runtime.landing?.lands ?? null;
    this.site.chute = this.runtime.landing?.chute ? this.runtime.landing.chute * chutePull(f.cfg.aircraftId, core.eas) : 0; // m/s^2
    if (this.site.lands && this.runtime.landing.choice?.a !== this.free) this.next = 0; // taken: found in the same frame
    if (cmd.gearToggle && !core.down && !crew.toggleGear(this.site.eased ? core : null)) this.runtime.landing?.refuse();
    this.find(f, crew, cmd);

    if (ops.grounded || core.down) {
      ops.throttle = clamp(Number.isFinite(cmd.throttle) ? cmd.throttle : ops.throttle + (cmd.throttleDelta || 0) * dt * 0.35, 0, 1);
      if (cmd.throttleDelta) ops.taxiAssist = false;
      if (cmd.powerPreset != null) ops.setPowerPreset(cmd.powerPreset);
      if (cmd.toggleParkingBrake) ops.parkingBrake = !ops.parkingBrake;
      if (cmd.powerPreset === 1) ops.parkingBrake = false;
      if (cmd.powerPreset === 2 || cmd.boost) this.go(f);
      if (cmd.reverseToggle && ops.runway && f.speed >= 9) ops.runway.reverse = !ops.runway.reverse;
    }
    return false;
  }

  /** Full power: off again, from wherever it stands. */
  go(f) {
    const { ops } = this;
    ops.parkingBrake = false;
    if (ops.throttle < 1) ops.setPowerPreset(2);
    if (!ops.profile || !['parked', 'taxiOut', 'landingRoll', 'taxiIn'].includes(ops.phase)) return;
    const status = ops.takeoffStatus(f);
    if (!status.aligned) return;
    ops.reverse = status.reverse;
    ops.telemetry.rollStart = null;
    if (ops.runway) ops.runway.reverse = false;
    ops.phase = 'takeoffRoll';
  }

  /** Five seconds back: what the wheels did since has not happened. */
  resumed(f, s) {
    const { ops } = this;
    this.was.touching = s.grounded;
    ops.lastTouchdown = null;
    ops.throttle = s.throttle;
    if (s.grounded) {
      ops.phase = s.throttle > 0.5 ? 'takeoffRoll' : 'landingRoll';
      if (s.throttle > 0.5) f.dynamics.crew.climbing = 1e-3;
    } else if (ops.grounded || ops.phase === 'crashed') ops.phase = 'airborne';
  }

  /** The strip of the ship ahead, for an aircraft with a hook that slows down for it or stands on it. */
  ship(f, crew, cmd) {
    const { deck } = this.runtime;
    const { board } = f.dynamics.core;
    if (!deck || !board || this.ops.grounded) return null;
    const on = f.world.ground.kind === 'deck';
    if (!on && ((cmd.speedPreset !== 'slow' && !crew.gearDown) || crew.climbing)) return null;
    const way = deck.path(f, f.dynamics.core, crew.gear.clearance, this.strip);
    return on || (way.distance > -60 && way.distance < SEE && Math.abs(way.trackError) < 1.1 && Math.abs(way.lateral) < 400 + 0.6 * way.distance) ? way : null;
  }

  /** The runway this flight means: the one of its airport service, or in free flight the one it points at. */
  find(f, crew, cmd) {
    const { ops, site, path } = this;
    const { vel } = f.dynamics.core;
    site.rise = f.world.ground.known ? (f.world.ground.sx * vel.x + f.world.ground.sz * vel.z) / Math.max(10, Math.hypot(vel.x, vel.z)) : 0;
    if (this.clock >= this.next) {
      this.next = this.clock + LOOK;
      const { ground } = f.world;
      site.field = ground.known && !ground.runway && FIELDS.has(ground.kind) && Math.hypot(ground.sx, ground.sz) < 0.08 && !(this.runtime.flightState?.near < 80);
      site.water = ground.known && !ground.runway && ground.kind === 'water';
      if (!ops.profile || (ops.freeRoam && !ops.guided && !ops.grounded)) this.choose(f, crew, cmd);
    }
    if (ops.profile) { // what the HUD calls target and rotate
      ops.profile.approach = crew.gear.approach;
      ops.profile.rotate = crew.gear.rotate;
    }
    const strip = this.ship(f, crew, cmd);
    if (strip) {
      site.runway = strip;
      return;
    }
    const { airport } = ops.profile ? ops : { airport: this.free };
    if (!airport) {
      site.runway = null;
      return;
    }
    const reverse = ops.profile ? ops.reverse : this.freeReverse;
    const guide = runwayPath(ops.profile ? ops : { airport, reverse, profile: { clearance: crew.gear.clearance } }, f);
    path.distance = guide.distance;
    path.left = guide.remaining; // m to its far end
    path.height = guide.height;
    path.lateral = guide.lateral;
    path.headingError = guide.headingError;
    path.heading = airportFrame(airport).heading + (reverse ? Math.PI : 0);
    path.trackError = f.speed > 8 ? wrap(path.heading - f.track) : guide.headingError; // the nose may point elsewhere in a crosswind
    site.runway = path;

    if (ops.grounded || !ops.profile) return;
    const slow = cmd.speedPreset === 'slow' || crew.gearDown;
    const onFinal = guide.distance > -400 && guide.distance < 5500 && guide.height < 600 && Math.abs(guide.lateral) < 1200 && Math.abs(path.trackError) < Math.PI * 0.39;
    if (ops.phase === 'airborne' && !crew.climbing && slow && onFinal && (ops.freeRoam || ops.approachRequested || ops.takeoffs > 0)) {
      ops.phase = 'approach';
      ops.approachRequested = false;
      ops.emit('approach', { airport: airport.id, runway: ops.runwayName });
    } else if (ops.phase === 'approach' && (crew.climbing || !slow || guide.distance < -airportFrame(airport).length - 300 || Math.abs(path.trackError) > 2)) ops.phase = 'airborne';
  }

  choose(f, crew, cmd) {
    const { ops, site } = this;
    const id = f.cfg.aircraftId;
    const core = f.dynamics.core;
    const wants = (cmd.speedPreset === 'slow' || crew.gearDown) && !crew.climbing && f.agl < 1100 && !site.runway?.deck;
    let best = null;
    let cost = 1.25;
    let reverse = false;
    const meant = this.runtime.landing?.choice; // Space has already said which one
    if (meant) [best, reverse] = [meant.a, meant.reverse];
    else if (wants) {
      const track = Math.atan2(core.vel.x, -core.vel.z);
      for (const a of nearbyOperationsAirports(f.pos.x, f.pos.z, SEE)) {
        const frame = airportFrame(a);
        const local = airportLocal(a, f.pos.x, f.pos.z);
        for (const back of [false, true]) {
          const distance = back ? local.along - frame.length + (a.thresholdB || 0) : (a.thresholdA || 0) - local.along;
          const error = Math.abs(wrap(frame.heading + (back ? Math.PI : 0) - track));
          if (distance < -frame.length || distance > SEE || error > 0.9) continue;
          const mine = Math.abs(local.cross) / (160 + 0.3 * Math.max(0, distance)) + error / 0.7 + (airportEligible(a, id) ? 0 : 0.35) - (a === (ops.airport ?? this.free) ? 0.15 : 0);
          if (mine < cost) [best, cost, reverse] = [a, mine, back];
        }
      }
    }
    this.free = best;
    this.freeReverse = reverse;
    const profile = operationsProfile(id);
    if (best && profile) {
      if (!ops.profile) {
        ops.profile = profile;
        ops.freeRoam = true;
        ops.departure = null;
        ops.phase = 'airborne';
        ops.lastTouchdown = null;
        if (runwayFlightOn()) ops.runway = runwayState();
      }
      ops.airport = best;
      ops.destination = best.id;
      ops.reverse = reverse;
    } else if (ops.profile && ops.freeRoam && !ops.guided) {
      ops.profile = ops.airport = ops.destination = null;
      ops.runway = null;
      ops.phase = 'airborne';
      ops.approachRequested = false;
    }
  }

  /** Right after the steps of the frame: what the wheels have done. */
  after(dt, f, cmd, ground) {
    const { ops, was } = this;
    const { crew, core } = f.dynamics;
    const { wheels } = core;
    const k = mercatorScale(f.latDeg);
    ops.gear = core.gear;
    ops.flaps = core.flap;
    ops.vy = core.vel.y;
    // On its belly it is down as well, unless it only brushes the ground on its way.
    const slides = core.hull.touching && !wheels.touching && f.speed < 1.5 * crew.gear.approach;
    // Skimmed so softly that no frame saw the touch itself: it stands, so it has landed.
    const hit = wheels.hit ?? (wheels.touching && core.onWheels > 0.9 ? { sink: 0.1 } : slides ? { sink: core.hull.worst.into } : null);
    if (wheels.hit && was.touching) this.runtime.finishFlight?.event?.({ type: 'bounce', sink: wheels.hit.sink }); // a hop
    if (core.down && !was.touching && hit) {
      // Wheels that brush the runway on the way up have not landed.
      if (!(crew.climbing && core.demand > 0.5)) this.down(f, core, ground, hit, k);
      was.touching = true;
    }
    // A hop on landing is part of the landing.
    this.air = core.down ? 0 : this.air + dt;
    if (was.touching && this.air > (crew.climbing ? 0.35 : 1.6)) {
      this.up(f, core, crew);
      was.touching = false;
    }
    if (!ops.grounded && !core.down) ops.throttle = core.demand;
    ops.lowSpeed = ops.grounded;

    if (!ops.profile) return;
    const contact = ground.runway;
    if (ops.runway) {
      const r = ops.runway;
      r.steering = wheels.steer;
      r.brake = wheels.brake;
      r.flare = crew.flare;
      r.climb = crew.climbing > 0 && !wheels.touching ? 1 : 0;
      r.settle = 0;
      r.compression = Math.min(1, wheels.legs[0].travel / wheels.legs[0].stroke);
      r.noseLoad = clamp(wheels.legs[2].load, 0, 1);
    }
    const t = ops.telemetry;
    t.spoilers = core.spoiler;
    if (ops.grounded) {
      const { profile: p } = ops;
      if (ops.phase === 'parked' && f.speed > 0.3) ops.phase = 'taxiOut';
      if (ops.phase === 'taxiOut' && contact?.kind === 'runway' && f.speed > p.taxiSpeed * 1.5) ops.phase = 'takeoffRoll';
      if (ops.phase === 'takeoffRoll' && f.speed < p.taxiSpeed && ops.throttle < 0.5) ops.phase = 'taxiOut';
      ops.routeWarning = contact ? null : 'Off the pavement. Steer back to the marked route.';
      if (ops.phase === 'taxiIn' || ops.phase === 'landingRoll') ops.updateArrivalExit(f);
      completeOnRunway(ops, f);
      if (ops.phase !== 'completed') completeAtStand(ops, f, dt, k);
      if (ops.phase !== 'completed') advanceRouteMarker(ops, f, k);
    }
    recordStep(ops, f, cmd, dt, contact, ground.h);
    t.reverse = core.reverse;
    t.onGround[0] = +wheels.legs[0].on;
    t.onGround[1] = +wheels.legs[1].on;
    t.onGround[2] = +wheels.legs[2].on;
  }

  down(f, core, ground, hit, k) {
    const { ops } = this;
    const { sink } = hit;
    const bounced = !!ops.lastTouchdown && ops.lastTouchdown.clock > this.clock - 6;
    ops.throttle = 0;
    ops.taxiAssist = ops.parkingBrake = false;
    ops.vy = 0;
    const quality = bounced ? 'Recovered bounce' : sink < 1 ? 'Smooth' : sink < 2 ? 'Good' : sink < 3.2 ? 'Firm' : 'Hard';
    const surface = ground.runway;
    if (!ops.profile || !surface || surface.kind !== 'runway') {
      ops.lastTouchdown = { sink, quality, airport: null, clock: this.clock };
      if (ops.profile) {
        ops.phase = 'landingRoll';
        startRollout(ops);
      }
      ops.emit('touchdown', { ...ops.lastTouchdown, kind: ground.kind, speed: f.speed, bank: f.bank, pitch: f.pitch, gearDown: core.gear > 0.9, mains: null });
      return;
    }
    const a = surface.airport;
    const frame = airportFrame(a);
    const local = airportLocal(a, f.pos.x, f.pos.z);
    const error = Math.abs(wrap(f.heading - frame.heading));
    ops.airport = a;
    ops.destination = a.id;
    ops.reverse = error > Math.PI / 2;
    ops.lastTouchdown = { sink, quality, airport: a.id, clock: this.clock };
    ops.bounced = bounced;
    ops.contactCount++;
    ops.guided = false;
    const detail = touchdownDetail(ops, f, surface, local, frame.length, ops.reverse, error, ground.h);
    if (ops.runway) ops.runway.score = { ...detail, sink, quality };
    ops.emit('touchdown', { sink, quality, airport: a.id, kind: 'runway', ...detail });
    startRollout(ops);
    ops.phase = 'landingRoll';
    ops.routeIndex = 0;
    ops.arrivalExit = null;
  }

  up(f, core, crew) {
    const { ops, runtime } = this;
    crew.liftoff();
    runtime.finishFlight?.event?.({ type: 'liftoff' });
    ops.taxiAssist = false;
    if (runtime.input && runtime.input.speedPreset === 'boost' && !runtime.input.keys?.has('shift')) runtime.input.speedPreset = 'cruise';
    if (!ops.profile) return;
    if (crew.climbing && ops.phase !== 'airborne') {
      const start = ops.telemetry.rollStart;
      const rollM = start ? Math.hypot(f.pos.x - start.x, f.pos.z - start.z) / mercatorScale(f.latDeg) : null;
      ops.takeoffs++;
      ops.emit(ops.lastTouchdown ? 'touch-and-go' : 'takeoff', { airport: ops.airport.id, runway: ops.runwayName, rollM, speed: f.speed });
      ops.lastTouchdown = null;
    }
    ops.phase = 'airborne';
  }

  /** The point on the runway ahead a pilot aims at, for the bot and the HUD. */
  aim(out) {
    const a = this.ops.airport ?? this.free;
    if (!a) return null;
    const reverse = this.ops.profile ? this.ops.reverse : this.freeReverse;
    const { length } = airportFrame(a);
    return airportPoint(a, reverse ? length - (a.thresholdB || 0) - 300 : (a.thresholdA || 0) + 300, 0, out);
  }
}
