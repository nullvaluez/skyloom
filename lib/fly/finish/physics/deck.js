import { Quaternion, Vector3 } from 'three';
import { mercatorScale } from '../../coords.js';
import { G, clamp, smooth, wrap } from '../flight/core.js';

const DEG = Math.PI / 180;

/**
 * A carrier, in the axes of its flight deck: x to starboard, y up, z aft, metres from the middle of the ship. After the
 * Nimitz class: 333 m long, 77 m wide, the deck 19.5 m above the water; the landing strip runs nine degrees to port,
 * four wires cross it 12 m apart; two catapults of 94.5 m end at the bow. The hull that is drawn is built to these numbers.
 */
export const CARRIER = Object.freeze({
  height: 19.5,
  outline: [[-14, 166], [-24, 100], [-30, 40], [-41, 10], [-43, -78], [-24, -100], [-17, -120], [-13, -166], [16, -166], [21, -110], [36, -70], [36, 70], [30, 110], [22, 166]],
  strip: { x: 6.5, z: 163, turn: 9.05 * DEG, length: 238, width: 24 },
  aim: 79, // m past the ramp: the hook, behind the wheels, takes the third wire
  wires: [51, 63, 75, 87], // m past the ramp
  runOut: 104, // m a wire lets itself be pulled out
  cats: [{ x: 11, z: -62, turn: 0, length: 94.5 }, { x: -7, z: -62, turn: 1.5 * DEG, length: 94.5 }],
});

/** deg: the slope down to the deck, as the ship sees it. */
export const SLOPE = 3.5;

const p = new Vector3();
const yaw = new Quaternion();
const tilt = new Quaternion();
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
/** Two waves that never meet again the same way: value and rate. */
const swing = (t, a, long, short, shift) => {
  const [u, v] = [(2 * Math.PI) / long, (2 * Math.PI) / short];
  return [a * (0.72 * Math.sin(u * t + shift) + 0.28 * Math.sin(v * t + 2.1 * shift)), a * (0.72 * u * Math.cos(u * t + shift) + 0.28 * v * Math.cos(v * t + 2.1 * shift))];
};

/** The ship on its way: where its deck is, how it lies and how fast every point of it moves. */
export class Deck {
  /** x, z scene position at time 0; heading rad; speed m/s; heave m, pitch and roll rad: how far the sea moves it to either side. */
  constructor({ x, z, heading = 0, speed = 10.3, heave = 1, pitch = 0.75 * DEG, roll = 1 * DEG, plan = CARRIER }) {
    Object.assign(this, { plan, heading, speed, sea: { heave, pitch, roll } });
    this.home = { x, z };
    this.k = mercatorScale((2 * Math.atan(Math.exp(-z / 6378137)) - Math.PI / 2) / DEG);
    this.pos = new Vector3(); // of the middle of the deck: x, z scene, y m
    this.q = new Quaternion();
    this.vel = new Vector3(); // m/s of the middle, true axes
    this.up = new Vector3();
    this.spin = { pitch: 0, roll: 0 }; // rad/s, bow up and starboard down
    this.ahead = { x: Math.sin(heading), z: -Math.cos(heading) };
    this.t = 0;
    this.update(0);
  }
  /** Another one on the same course: for whoever wants to know where it will be. */
  twin() { return new Deck({ ...this.home, heading: this.heading, speed: this.speed, ...this.sea, plan: this.plan }); }
  /** t: seconds since it set out. */
  update(t) {
    const { heading, sea, spin, ahead } = this;
    this.t = t;
    const [y, vy] = swing(t, sea.heave, 11.2, 7.1, 0.4);
    const [pitch, rate] = swing(t, sea.pitch, 9.4, 6.3, 1.7);
    const [roll, lean] = swing(t, sea.roll, 17.5, 10.7, 2.9);
    this.pos.set(this.home.x + ahead.x * this.speed * t * this.k, this.plan.height + y, this.home.z + ahead.z * this.speed * t * this.k);
    this.vel.set(ahead.x * this.speed, vy, ahead.z * this.speed);
    spin.pitch = rate;
    spin.roll = lean;
    this.q.copy(yaw.setFromAxisAngle(Y, -heading)).multiply(tilt.setFromAxisAngle(X, pitch)).multiply(tilt.setFromAxisAngle(Z, -roll));
    this.up.set(0, 1, 0).applyQuaternion(this.q);
  }
  /** Another speed from here on. */
  slow(speed) {
    const lost = (this.speed - speed) * this.t * this.k;
    this.home.x += this.ahead.x * lost;
    this.home.z += this.ahead.z * lost;
    this.speed = speed;
  }
  /** Scene position to deck axes, seen from above. */
  local(x, z, out = {}) {
    const dx = (x - this.pos.x) / this.k;
    const dz = (z - this.pos.z) / this.k;
    const { x: sin, z: minus } = this.ahead;
    out.x = -dx * minus + dz * sin;
    out.z = -dx * sin - dz * minus;
    return out;
  }
  /** Is there deck below this point of it? */
  holds({ x, z }) {
    const { outline } = this.plan;
    let inside = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [ax, az] = outline[i];
      const [bx, bz] = outline[j];
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
    }
    return inside;
  }
  /** Height of the deck, extended, over a scene point. */
  heightAt(x, z) {
    const { up, pos, k } = this;
    return pos.y - ((up.x * (x - pos.x)) / k + (up.z * (z - pos.z)) / k) / up.y;
  }
  /** The deck as a ground for wheels: height, slope and the way it moves below this scene point. g as in ground.js. */
  plane(x, z, g) {
    const { up, vel, spin, ahead } = this;
    const at = this.local(x, z, p);
    g.h = this.heightAt(x, z);
    g.sx = -up.x / up.y;
    g.sz = -up.z / up.y;
    const rise = -spin.pitch * at.z - spin.roll * at.x;
    const over = this.plan.height * 0.6; // m over the axis it rolls and pitches about
    g.vx = vel.x + ahead.x * -spin.pitch * over - ahead.z * spin.roll * over;
    g.vy = vel.y + rise;
    g.vz = vel.z + ahead.z * -spin.pitch * over + ahead.x * spin.roll * over;
    return g;
  }
  /** A place along a line of the plan (strip, catapult): m from its start, m to the right of it. */
  along(line, at, out = {}) {
    const s = Math.sin(line.turn);
    const c = Math.cos(line.turn);
    const dx = at.x - line.x;
    const dz = at.z - line.z;
    out.s = -dx * s - dz * c;
    out.off = dx * c - dz * s;
    return out;
  }
  /** The other way round: deck axes of the place s m along a line and off m to the right of it. */
  static beside({ x, z, turn }, s, off) { return [x - Math.sin(turn) * s + Math.cos(turn) * off, z - Math.cos(turn) * s - Math.sin(turn) * off]; }
  /** The catapult this aircraft stands on: its nose wheel at the shuttle, the nose along the slot. */
  catapult(core, board, { legs }) {
    p.set(legs[2].x, 0, legs[2].z).applyQuaternion(core.q);
    const { x: sin, z: minus } = this.ahead;
    const dx = core.pos.x + p.x - board.x;
    const dz = core.pos.z + p.z - board.z;
    p.set(-dx * minus + dz * sin, 0, -dx * sin - dz * minus);
    for (const cat of this.plan.cats) {
      const { s, off } = this.along(cat, p, arm);
      if (Math.abs(s) < 3 && Math.abs(off) < 1.2 && Math.abs(wrap(this.heading - cat.turn - core.heading)) < 0.06) return cat;
    }
    return null;
  }
  /** The catapult whose slot runs below this scene position, or null. */
  slotAt(pos) {
    this.local(pos.x, pos.z, p);
    return this.plan.cats.find((cat) => { const { s, off } = this.along(cat, p, arm); return s > -16 && s < cat.length && Math.abs(off) < 1.6; }) ?? null;
  }
  /** Stand it on a catapult, nose wheel at the shuttle: for a start, or a second go after a trap. f: FlightModel. */
  spot(f, wheels, n = 0) {
    const cat = this.plan.cats[n];
    const heading = this.heading - cat.turn;
    const back = -wheels.legs[2].z;
    // The nose wheel stands at the shuttle, the origin of the aircraft behind it.
    const x = cat.x + Math.sin(cat.turn) * back;
    const z = cat.z + Math.cos(cat.turn) * back;
    const { x: sin, z: minus } = this.ahead;
    f.pos.x = this.pos.x + (-x * minus - z * sin) * this.k;
    f.pos.z = this.pos.z + (x * sin - z * minus) * this.k;
    f.pos.y = this.heightAt(f.pos.x, f.pos.z) + wheels.clearance;
    Object.assign(f, { heading, pitch: 0, bank: 0, speed: 0 });
  }
  /**
   * The landing strip as crew.js wants a runway: distance to the ramp, left to its end, lateral, height of the wheels
   * over the deck where and when they will meet it, and errors of nose and track, all as seen from the ship.
   */
  path(f, core, clearance, out) {
    const { plan } = this;
    const way = this.along(plan.strip, this.local(f.pos.x, f.pos.z, p));
    const heading = this.heading - plan.strip.turn;
    const vx = core.vel.x - this.vel.x;
    const vz = core.vel.z - this.vel.z;
    out.deck = this;
    out.aim = plan.aim;
    out.distance = -way.s;
    out.left = plan.strip.length - way.s;
    out.lateral = way.off;
    out.heading = heading;
    out.headingError = wrap(heading - f.heading);
    out.closing = vx * Math.sin(heading) - vz * Math.cos(heading);
    out.trackError = Math.hypot(vx, vz) > 5 ? wrap(heading - Math.atan2(vx, -vz)) : out.headingError;
    // The deck will have moved by then: a pilot aims at its middle level and trusts the ship's computers for the rest.
    const when = clamp((plan.aim - way.s) / Math.max(20, out.closing), 0, 12);
    const [y] = swing(this.t + when, this.sea.heave, 11.2, 7.1, 0.4);
    const [pitch] = swing(this.t + when, this.sea.pitch, 9.4, 6.3, 1.7);
    out.height = f.pos.y - clearance - (plan.height + y - Math.sin(pitch) * (plan.strip.z - plan.aim));
    return out;
  }
}

const CATCH = 0.45; // m over the deck a hook still takes a wire: it is pressed down
const tip = new Vector3();
const over = new Vector3();
const pull = new Vector3();
const arm = new Vector3();

/**
 * What a ship does to an aircraft besides carrying it: a wire that lets itself be pulled out to the same length whatever
 * it has caught, and a catapult. Both are forces on the hook and on the nose wheel, stepped by the core after the wheels.
 */
export class DeckGear {
  /** hook: [x, y, z] of its tip when it hangs, body axes. */
  constructor(hook) {
    this.hook = hook;
    this.deck = null; // the ship below, set by ground.js while the aircraft is near its deck
    this.x = this.z = 0; // where the ship is in the core's own metres
    this.hooked = 0; // 0 up, 1 down
    this.reset();
  }
  reset() {
    this.last = null; // m past the ramp the hook was a step ago
    this.wire = 0; // 1..4, the one that holds; 0 none
    this.out = this.held = 0; // m it has run out; s it has held
    this.shot = null; // { cat, to m/s over the deck, s }: on the catapult
    this.told = null; // what has just happened, until somebody reads it: 'trap' 'bolter' 'shot'
    this.done = false; // it has let go again
    this.passed = false; // over all the wires
  }
  /** Speed over the deck, m/s, along its own way. */
  rolls(core) { return Math.hypot(core.vel.x - this.deck.vel.x, core.vel.z - this.deck.vel.z); }

  step(core, acc, dt) {
    const { deck } = this;
    this.hooked = clamp(this.hooked + (deck && core.gear > 0.5 && !this.shot && !this.done ? dt : -dt) / 1.5, 0, 1);
    if (!deck) return;
    this.x += deck.vel.x * dt;
    this.z += deck.vel.z * dt;
    over.set(core.vel.x - deck.vel.x, 0, core.vel.z - deck.vel.z);
    const v = over.length();
    if (this.shot) return this.throw(core, acc, v, dt);
    const { strip, wires, runOut } = deck.plan;
    tip.fromArray(this.hook).applyQuaternion(core.q);
    const { x: sin, z: minus } = deck.ahead;
    const dx = core.pos.x + tip.x - this.x;
    const dz = core.pos.z + tip.z - this.z;
    p.set(-dx * minus + dz * sin, 0, -dx * sin - dz * minus);
    const { s, off } = deck.along(strip, p, arm);
    if (this.wire) {
      this.held += dt;
      this.out += v * dt;
      if (v < 1 || this.done) { // it stands: the wire lets go
        this.done = true;
        return;
      }
      const a = clamp((v * v) / (2 * Math.max(1.5, runOut - this.out)) + core.thrust / core.F.m, 4, 45) * smooth(0, 0.22, this.held);
      pull.copy(over).multiplyScalar(-a / v);
      acc.add(pull);
      // The shank passes it on where it hangs from the keel. That brings the nose on the deck.
      const { k2, cg } = core.wheels;
      arm.set(1, 0, 0).applyQuaternion(core.q);
      const fx = pull.dot(arm);
      arm.set(0, 1, 0).applyQuaternion(core.q);
      const fy = pull.dot(arm);
      arm.set(0, 0, 1).applyQuaternion(core.q);
      const fz = pull.dot(arm);
      const y = 0.35 * this.hook[1];
      const z = 0.7 * this.hook[2];
      core.qr += ((y * fz - (z - cg) * fy) / k2[0]) * dt;
      core.r -= (((z - cg) * fx) / k2[1]) * dt;
      return;
    }
    const low = core.pos.y + tip.y - deck.plan.height;
    if (this.last != null && s > this.last && this.hooked > 0.9 && Math.abs(off) < strip.width / 2 && v > 12) {
      const i = wires.findIndex((w) => this.last < w && w <= s);
      if (i >= 0 && core.wheels.touching && this.near(core, tip) < CATCH) {
        this.wire = i + 1;
        this.out = this.held = 0;
        this.done = false;
        this.told = 'trap';
      } else if (s > wires.at(-1) && !this.passed && core.wheels.touching) {
        this.passed = true;
        this.told = 'bolter';
      }
    }
    if (low > 12) this.passed = false;
    this.last = s;
  }
  /** m of the hook's tip over the deck below it. */
  near(core, t) {
    const g = core.wheels.ground;
    return core.pos.y + t.y - (g.h + g.sx * (core.pos.x + t.x - g.x) + g.sz * (core.pos.z + t.z - g.z));
  }

  /** On the catapult: from a stand to `to` m/s over the deck in its length. */
  fire(cat, to) { this.shot = { cat, to, s: 0 }; this.told = 'shot'; }
  throw(core, acc, v, dt) {
    const { shot, deck } = this;
    const heading = deck.heading - shot.cat.turn;
    const { length } = shot.cat;
    shot.s += v * dt;
    if (shot.s >= length || !core.wheels.touching) {
      this.shot = null;
      this.last = null;
      return;
    }
    const a = Math.max(0, (shot.to * shot.to) / (2 * length) - core.thrust / core.F.m) * smooth(-0.6, 3, shot.s); // the engines do their share
    acc.x += Math.sin(heading) * a;
    acc.z -= Math.cos(heading) * a;
    // The shuttle runs in a slot and holds the nose wheel: nothing else has a say in the direction, not even whoever steers for the middle of the landing strip.
    const across = over.x * Math.cos(heading) + over.z * Math.sin(heading); // m/s to the right of it
    acc.x -= 10 * across * Math.cos(heading);
    acc.z -= 10 * across * Math.sin(heading);
    core.r = clamp(4 * wrap(heading - core.heading), -0.3, 0.3);
  }
}
