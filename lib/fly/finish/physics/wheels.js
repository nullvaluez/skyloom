import { Vector3 } from 'three';
import { G, clamp, lag, mix, smooth } from '../flight/core.js';

/**
 * What the ground pushes back with: gas and a damper in every leg, and under it a tyre that rolls, grips up to a
 * friction circle, spins up when it meets the runway and slides when more is asked of it. One instance a FlightCore,
 * stepped inside it at 120 Hz. True metres, body axes x right, y up, z aft.
 *
 * Legs: 0 left main, 1 right main, 2 nose or tail. `y` is the contact patch of a leg that carries its share at rest,
 * so an aircraft on level ground stands with its origin `clearance` above it, the way its model was built.
 */
const CORNERING = 7; // side force per load and radian of slip angle, small angles
const FULL_LOCK = 1.05; // rad of the steered wheel at walking pace
const DEG = Math.PI / 180;
const TURN_G = 0.26; // sideways g a full key asks of the tyres while rolling

const right = new Vector3();
const up = new Vector3();
const aft = new Vector3();
const normal = new Vector3();
const u = new Vector3();
const roll = new Vector3();
const side = new Vector3();
const heading = new Vector3();
const force = new Vector3();
const arm = new Vector3();

/** A leg is a tyre and a gas strut in line. At rest the tyre has given TYRE of the travel; the gas holds PRE of the load before it gives at all. On its stop a leg carries three times its share. */
const REST = 0.58; // of the stroke: what one sees it sink by as the wings let go (Raymer 11.4)
const TYRE = 0.25;
const PRE = 0.3;

const leg = (x, y, z, radius) => ({
  x, y, z, radius, rest: 0, stroke: 0, share: 0, tyre: 0, room: 0, gas: 0, damp: 0, rebound: 0,
  travel: 0, load: 0, slip: 0, skid: 0, spin: 0, on: false, // m past full extension, g-loads of its share at rest, rad, 0..1, m/s at the rim
});

export class Undercarriage {
  /** gear: { points: [[x, y, z] x3] contact patches, radius: [main, nose], rotate: m/s the nose comes up at }. */
  constructor(F, gear) {
    this.F = F;
    const [l, r, n] = gear.points;
    this.legs = [leg(...l, gear.radius[0]), leg(...r, gear.radius[0]), leg(...n, gear.radius[1])];
    this.tailWheel = n[2] > l[2];
    this.base = Math.abs(n[2] - l[2]);
    this.rotate = gear.rotate;
    this.clearance = -l[1];
    // A tenth of the weight on the nose or tail wheel, and never so little that it would sit down on its tail when it
    // is rotated as far as the tail allows (Raymer 11.2): that fixes where the weight acts.
    this.arm = this.tailWheel ? 0.1 * this.base : Math.max(0.1 * this.base, this.clearance * Math.tan((F.strike + 3) * DEG));
    this.cg = l[2] + (this.tailWheel ? 1 : -1) * this.arm;
    const last = this.arm / this.base;
    this.legs.forEach((g, i) => {
      const stroke = F.travel * (i === 2 ? 0.8 : 1);
      const share = i === 2 ? last : (1 - last) / 2;
      g.rest = REST * stroke;
      g.stroke = stroke;
      g.share = share;
      g.tyre = TYRE * g.rest; // m it gives for its share
      g.room = (g.rest - g.tyre) / (1 - PRE); // m of gas over the piston when the leg hangs free: its force is that of rest times gas / what is left of the room
      g.gas = PRE * g.room;
      const critical = 2 * share * Math.sqrt(G / (g.tyre + g.gas));
      g.damp = 0.4 * critical;
      g.rebound = 0.9 * critical;
    });
    const [a, b, c] = F.gyr;
    this.k2 = [(b * F.L * 0.5) ** 2, ((c * (F.b + F.L)) / 4) ** 2, (a * F.b * 0.5) ** 2]; // pitch, yaw, roll
    this.ground = null; // ground.js: { h, sx, sz, x, z, grip, drag, rough, seed }
    this.steer = this.brake = 0; // -1..1 right, 0..1: what the feet ask for
    this.parkingBrake = false;
    this.tied = false; // to the holdback of a catapult
    this.keep = null; // { error, cross }: a runway to stay in the middle of while nobody steers
    this.feet = 0; // how firmly rudder and one brake against the other hold a tail-dragger straight, x its yaw bandwidth in the air
    this.vane = 0.5; // how far the fin turns the nose into the wind: nothing while careful feet hold the rudder against it
    this.lowering = 0; // s the nose has been on its way down
    this.nose = 0; // rad above the ground the tail holds the nose at after a landing, as long as it has the air for it; 0: lets it down
    this.rolls = 0; // m/s over what it stands on, which may be a ship
    this.uphill = 0; // rad the ground rises the way the nose points: `core.pitch - uphill` is how it stands over it
    this.reset();
  }

  reset() {
    this.yaw = 0; // nose rate the steering asks for, rad/s
    this.angle = 0; // of the steered wheel, rad
    this.parked = false;
    this.touching = false;
    this.air = 0; // s since a wheel last touched
    this.nods = 0; // rad/s2 the main wheels turned the nose down with, or a tail-dragger's up, a moment ago
    this.hit = null; // { sink, load } of a touchdown nobody has read yet
    for (const g of this.legs) g.travel = g.load = g.slip = g.skid = g.spin = 0, g.on = false;
  }

  /** Nose above level when it stands on level ground, rad. Zero for a nose wheel: the models are built that way. */
  get stance() {
    const [l, , n] = this.legs;
    return Math.atan2(n.y - l.y, this.base) * (this.tailWheel ? 1 : 0);
  }

  /** Put it on its wheels, at rest or rolling at v, pointing along `heading`. The ground must be known. */
  stand(core, course, v = 0) {
    const g = this.ground;
    core.gear = core.gearTo = 1;
    const slope = Math.atan(-(g.sx * Math.sin(course) - g.sz * Math.cos(course)));
    const [{ y, z }] = this.legs;
    core.set(Math.max(v, 1e-3), course, 0, g.h - y * Math.cos(this.stance) + z * Math.sin(this.stance), 0, this.stance - slope);
    core.vel.set(Math.sin(course) * v + g.vx, g.vy, -Math.cos(course) * v + g.vz);
    core.onWheels = 1;
    this.touching = true;
    this.air = 0;
    for (const w of this.legs) { w.travel = w.rest; w.load = 1; w.on = true; w.spin = v; }
  }

  /** Go on from a moment of the recording, on the ground or above it. */
  resume(core, s) {
    this.touching = s.grounded;
    core.onWheels = +s.grounded;
    this.air = s.grounded ? 0 : 1;
    this.legs.forEach((g, i) => {
      const w = s.wheels[i];
      g.on = w.on;
      g.load = w.load;
      g.spin = w.spin;
      g.travel = w.on ? w.travel + g.rest : 0;
    });
  }

  /** Called by the core with the acceleration of everything but gravity; adds its own and turns the aircraft. True while a wheel is on the ground. */
  step(core, acc, dt) {
    const { ground: g, F } = this;
    if (g) this.rolls = Math.hypot(core.vel.x - g.vx, core.vel.z - g.vz);
    const low = Math.min(this.legs[0].y, this.legs[2].y) - this.legs[0].rest;
    if (!g || core.gear < 0.98 || core.agl > 1.2 * F.L - low) {
      if (this.touching) this.lift();
      this.air += dt;
      this.yaw = 0;
      for (const w of this.legs) w.spin *= 1 - 0.1 * dt, w.on = false, w.load = w.travel = 0;
      return false;
    }
    right.set(1, 0, 0).applyQuaternion(core.q);
    up.set(0, 1, 0).applyQuaternion(core.q);
    aft.set(0, 0, 1).applyQuaternion(core.q);
    normal.set(-g.sx, 1, -g.sz).normalize();
    heading.copy(aft).negate().addScaledVector(normal, aft.dot(normal)).normalize();
    side.crossVectors(heading, normal);
    this.uphill = Math.asin(heading.y);
    u.set(core.vel.x - g.vx, core.vel.y - g.vy, core.vel.z - g.vz);
    const v = u.dot(heading);
    this.steering(v, core.r, dt);

    let load = 0;
    let mx = 0;
    let my = 0;
    let mz = 0;
    let touching = false;
    let sink = 0;
    const { p, qr, r } = core;
    const wade = g.kind === 'water' ? (900 * F.L) / F.m : 0; // legs and wheels in water: half its density times what they show it, a kilogram
    for (let i = 0; i < 3; i++) {
      if (i === 2) this.nods = -mx / this.k2[0];
      const w = this.legs[i];
      const y = w.y - w.rest; // the patch with the leg hanging free
      // Down along the leg to the ground: the plane under the aircraft and the bumps in it.
      const px = right.x * w.x + up.x * y + aft.x * w.z;
      const py = right.y * w.x + up.y * y + aft.y * w.z;
      const pz = right.z * w.x + up.z * y + aft.z * w.z;
      const X = core.pos.x + px - g.x;
      const Z = core.pos.z + pz - g.z;
      const gap = core.pos.y + py - (g.h + g.sx * X + g.sz * Z) - (g.rough ? bump(g, core.pos.x + px, core.pos.z + pz) : 0);
      const lean = up.dot(normal);
      if (gap >= 0 || lean < 0.35) {
        w.on = false;
        w.travel = w.load = w.slip = 0;
        w.skid = lag(w.skid, 0, 12, dt);
        w.spin *= 1 - 0.1 * dt;
        continue;
      }
      const travel = -gap / lean;
      // How fast the patch moves over the ground: the aircraft and its rotation.
      u.set(core.vel.x - g.vx, core.vel.y - g.vy, core.vel.z - g.vz).addScaledVector(right, p * y - r * w.z).addScaledVector(up, -p * w.x - qr * w.z).addScaledVector(aft, qr * y + r * w.x);
      const closing = -u.dot(normal);
      if (wade) {
        const speed = u.length();
        force.copy(u).multiplyScalar(-Math.min(wade * Math.min(1, travel) * w.radius * speed, 0.2 / dt / 6));
        acc.add(force);
        arm.set(w.x, y, w.z - this.cg);
        const fx = force.dot(right);
        const fy = force.dot(up);
        const fz = force.dot(aft);
        mx += arm.y * fz - arm.z * fy;
        my += arm.z * fx - arm.x * fz;
        mz += arm.x * fy - arm.y * fx;
        w.on = false;
        w.travel = w.load = w.slip = 0;
        continue;
      }
      if (!w.on) sink = Math.max(sink, closing);
      const share = w.share * G;
      let N = share * squeeze(w, Math.min(travel, w.stroke)) + (closing > 0 ? w.damp : w.rebound) * closing;
      // On its stop it is hard, but gives nothing back: a leg driven into the ground rises by its own spring, it does not throw.
      if (travel > w.stroke && closing > 0) N += ((6 * share) / w.gas) * (travel - w.stroke);
      N = clamp(N, 0, share * Math.min(i === 2 ? 25 : 12, travel / w.tyre)); // no more than the tyre passes on

      roll.copy(heading);
      let across = u.dot(side);
      let along = u.dot(heading);
      if (i === 2) {
        const c = Math.cos(this.angle);
        const s = Math.sin(this.angle);
        roll.multiplyScalar(c).addScaledVector(side, s);
        [along, across] = [along * c + across * s, across * c - along * s];
      }
      // Along: rolling drag, brakes with anti-skid, and for a moment the wheel that has to catch up with the runway.
      const lag0 = clamp((along - w.spin) / 12, -1, 1);
      w.spin += clamp(along - w.spin, -(900 * dt) * (0.2 + Math.min(1.5, N / share)), 900 * dt);
      const brake = i === 2 ? 0 : Math.max(this.brake, this.parkingBrake ? 0.8 : 0);
      const grip = g.grip * N;
      let Fx = g.drag * N * (1 + g.soft * travel / w.stroke) + Math.min(brake * F.stop * G * 0.5, 0.92 * grip);
      Fx = Math.min(Fx, (Math.abs(along) * w.share) / dt * 0.6) * Math.sign(along) + 0.45 * lag0 * grip;
      // Across: the tyre leans into its slip angle until the grip that is left lets go.
      w.slip = Math.atan2(across, Math.max(Math.abs(along), 2));
      const left = Math.sqrt(Math.max(0.04 * grip * grip, grip * grip - Fx * Fx));
      const Fy = left > 0 ? -left * Math.tanh((CORNERING * w.slip * N) / left) : 0;
      w.skid = lag(w.skid, clamp(Math.max(Math.abs(lag0) * 1.4, (Math.abs(CORNERING * w.slip) * N) / Math.max(1e-6, left) - 1.2, brake * F.stop * G * 0.5 > 0.92 * grip ? 0.7 : 0), 0, 1), 25, dt);

      force.copy(normal).multiplyScalar(N).addScaledVector(roll, -Fx);
      if (i === 2) force.addScaledVector(side, Fy * Math.cos(this.angle)).addScaledVector(heading, -Fy * Math.sin(this.angle));
      else force.addScaledVector(side, Fy);
      acc.add(force);
      const fx = force.dot(right);
      const fy = force.dot(up);
      const fz = force.dot(aft);
      arm.set(w.x, y + travel, w.z - this.cg);
      mx += arm.y * fz - arm.z * fy;
      my += arm.z * fx - arm.x * fz;
      mz += arm.x * fy - arm.y * fx;
      load += N;
      w.travel = travel;
      w.load = N / share;
      w.on = touching = true;
    }
    core.qr += (mx / this.k2[0]) * dt;
    core.r -= (my / this.k2[1]) * dt;
    core.p -= (mz / this.k2[2]) * dt;
    if (touching && !this.touching && this.air > 0.4) this.hit = { sink, load: load / G };
    else if (this.hit) this.hit.load = Math.max(this.hit.load, load / G);
    if (!touching && this.touching) this.lift();
    if (touching) this.air = 0;
    else this.air += dt;
    this.touching = touching;
    this.parked = touching && this.rolls < 0.3 && (this.tied || ((this.parkingBrake || this.brake > 0.3) && core.demand < 0.12));
    return touching;
  }
  lift() {
    this.touching = false;
    this.air = 0;
    this.parked = false;
  }

  /** Nothing creeps with the brakes on. */
  hold(core) {
    core.vel.x = this.ground.vx;
    core.vel.z = this.ground.vz;
    core.r = 0;
  }

  /** The key or the pedal as an angle of the steered wheel: as much as the tyres carry at this speed, and against whatever else turns the nose. */
  steering(v, r, dt) {
    const speed = Math.max(1.5, Math.abs(v));
    let curve = (this.steer * TURN_G * G) / (speed * speed); // 1/m
    if (this.keep && Math.abs(this.steer) < 0.05 && v > 6) {
      const { error, cross } = this.keep;
      curve = clamp((1.2 * error - cross / Math.max(40, 2.2 * v)) / Math.max(10, 0.9 * v), -(TURN_G * G) / (speed * speed), (TURN_G * G) / (speed * speed));
    }
    const lock = mix(FULL_LOCK, 0.12, smooth(8, 45, Math.abs(v)));
    this.yaw = clamp(curve * v, -0.7, 0.7);
    const to = clamp(Math.atan(curve * this.base) + (this.keep ? 0.9 : 0.4) * (this.yaw - r) * smooth(4, 15, Math.abs(v)), -lock, lock) * (this.tailWheel ? -1 : 1);
    this.angle = lag(this.angle, to, 9, dt);
  }

  /**
   * Nose rate while the wheels carry the aircraft: the tail lifts the nose once the air is fast enough, and lets it down
   * gently. A tail-dragger rests on its tail; a push raises that, as far as level.
   */
  nod(core, qr, pull, dt) {
    const { F, tailWheel } = this;
    const lever = (G * this.arm) / this.k2[0]; // rad/s2 the weight turns the aircraft about its main wheels with
    const last = this.legs[2];
    const power = lever * (1.3 * (core.eas / this.rotate) ** 2 + (tailWheel ? 0.8 * core.spool : 0));
    const leans = core.pitch - this.uphill;
    this.lowering = last.on ? 0 : this.lowering + dt;
    let want = tailWheel ? 0.04 : last.on ? 0 : this.nose ? clamp(1.5 * (this.nose - leans), -0.06, 0.06) : F.ease ? -F.ease * smooth(0, 1.1, this.lowering) : F.nhi ? -0.09 : -0.06;
    let hold = 0;
    if (pull > 0.05) want = pull * F.nodes * DEG * (1 - smooth(0.75, 1, leans / (F.strike * DEG)));
    else if (pull < -0.05) want = tailWheel ? 0.12 * pull * smooth(0, 0.03, leans) : pull * 0.06;
    if (tailWheel ? pull < -0.05 : pull > 0.05 || !last.on) hold = this.nods; // the tail carries what the main wheels ask for
    return qr + clamp((want - qr) * 5 + hold, -power, power) * dt;
  }
}

/** Force of a leg over its share of the weight, `x` m past hanging free: the tyre alone until the gas gives, then both in line. */
function squeeze({ tyre, room, gas }, x) {
  if (x <= PRE * tyre) return x / tyre;
  const left = room - x;
  return (Math.sqrt(left * left + 4 * tyre * gas) - left) / (2 * tyre);
}

/** Unevenness of the ground, m: three waves that never line up, frozen in the ground, sized by the kind of surface. */
export function bump(g, x, z) {
  return g.rough * (0.6 * Math.sin(x * 0.291 + z * 0.177 + 1.3) + 0.34 * Math.sin(x * 0.83 - z * 0.71) + 0.2 * Math.sin(x * 2.13 + z * 1.57) * Math.cos(z * 1.9 - x * 0.6));
}
