import { Matrix4, Quaternion, Vector3 } from 'three';
import { rough } from '../flight/camera/shake.js';
import { Sprung } from './body.js';

/**
 * The pilot's hands in a cabin of the second edition: bones that are parts like any other. The file holds them in their
 * grip; everything here turns away from that and comes back to it. One hand stays on the stick or the wheel. The other
 * one leaves the throttle for what has to be done, opens on the way, takes hold, does it and comes home: the left one
 * in a fighter, the right one of a captain, who has the levers beside him (`busy`, `flies`).
 */
const FINGERS = ['index', 'middle', 'ring', 'small'];
const RAD = Math.PI / 180;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (k) => k * k * k * (k * (6 * k - 15) + 10);

/** Degrees each joint turns away from the grip, from the knuckle outward; the thumb last. Below 0 opens. */
export const POSES = {
  grip: { index: [0, 0, 0], middle: [0, 0, 0], ring: [0, 0, 0], small: [0, 0, 0], thumb: [0, 0, 0] },
  open: { index: [-34, -42, -22], middle: [-30, -44, -24], ring: [-26, -42, -24], small: [-24, -38, -22], thumb: [-16, -20, -14] }, // let go, on the way
  hook: { index: [-14, -20, -8], middle: [-10, -18, -8], ring: [-8, -16, -6], small: [-10, -18, -8], thumb: [-8, -10, -4] }, // round a lever that is thinner or thicker than the throttle
  point: { index: [-30, -46, -20], middle: [6, 10, 4], ring: [8, 12, 6], small: [8, 12, 6], thumb: [4, 6, 0] }, // one finger at a switch
};
/** What the left hand does away from the throttle: seconds out, there and back, how the fingers take it, and when in that time the thing itself moves. */
export const JOBS = {
  gear: { out: 0.50, stay: 0.34, back: 0.62, pose: 'hook', acts: 0.55, rank: 3 },
  flap: { out: 0.48, stay: 0.36, back: 0.60, pose: 'hook', acts: 0.53, rank: 2 },
  switch: { out: 0.62, stay: 0.24, back: 0.66, pose: 'point', acts: 0.70, rank: 1 },
};
/** Two kilos of forearm on an elbow that rests on nothing: metres it gives, sinking under a load, thrown aside as a roll begins, hanging toward the lower wing while the aircraft lies on its side, pressed back; how much of all that the hand itself gives, fingers and lever staying together; and the speed the wheels knock into it, m/s for a m/s of sink; how much of the hand's way the elbow goes along, or a pushed throttle would stretch the sleeve. The hand holds on, so one sees the sleeve swing about the wrist. */
export const ARMS = { spring: 9.5, give: 0.42, sag: 0.019, soft: 3, rise: 0.008, aside: 0.014, hang: 0.013, hand: 0.24, aft: 0.011, knock: 0.13, breath: 1.6, follow: 0.62 };
const KNOCKS = { touchdown: 1, bounce: 0.7, 'nose-down': 0.45, trap: 1 }; // what wheels and wires do to an arm
/** Degrees a joint may go: a file is careful about opening (-25), but a hand that lets go of a lever as thick as a throttle opens further, and its skin follows. */
const opens = (turn = [-60, 40], finger) => [finger === 'thumb' ? turn[0] : Math.min(turn[0], -38), turn[1]];
const ARC = 0.045, NEARER = 0.035; // metres the hand rises and comes toward the pilot half way, over whatever stands between

const m4 = new Matrix4(), m5 = new Matrix4(), v = new Vector3(), w = new Vector3(), q = new Quaternion(), one = new Vector3(1, 1, 1);

class Hand {
  constructor(side, info, names) {
    const { parts, bones } = info, id = (name) => names.indexOf(`${side}-${name}`);
    this.arm = id('arm'); this.palm = id('palm'); this.seed = side === 'l' ? 100 : 200;
    this.wrist = new Vector3().fromArray(parts[`${side}-palm`].at);
    this.elbow = this.arm < 0 ? null : new Vector3().fromArray(parts[`${side}-arm`].at);
    this.reach = this.elbow ? new Vector3().subVectors(this.wrist, this.elbow) : null;
    this.joints = [];
    for (const finger of [...FINGERS, 'thumb']) for (let j = 1; j <= 3; j++) {
      const i = id(finger + j), p = parts[`${side}-${finger}${j}`];
      if (i < 0) continue;
      this.joints.push({ i, up: j === 1 ? this.palm : id(finger + (j - 1)), finger, j: j - 1, at: new Vector3().fromArray(p.at), x: new Vector3().fromArray(p.x), turn: opens(bones[`${side}-${finger}${j}`]?.turn, finger), angle: 0 });
    }
    this.pose = Object.fromEntries(Object.keys(POSES).map((k) => [k, k === 'grip' ? 1 : 0])); // how much of each
    this.next = 6; this.fidget = 0; this.which = 0; this.t = 0; this.press = 0;
    this.give = new Vector3(); this.bent = new Vector3(); this.turned = new Matrix4();
    this.hold = this.joints.length ? new Vector3().copy(this.joints[1].at) : this.wrist; // the middle of the first finger: where it lies on the lever
    const spring = () => new Sprung(ARMS.spring * (side === 'l' ? 0.93 : 1), ARMS.give); // two arms never swing alike
    this.sx = spring(); this.sy = spring(); this.sz = spring(); this.blow = this.p = this.began = 0;
  }
  /** What the loads do to the forearm: it is late, swings through once and lies still. s: the flight state; breath in metres. */
  weigh(s, dt, breath, share) {
    const more = clamp(s.n + 1.6 * s.ride.load - 1, -2, 8), side = clamp(s.ny + 0.05 * this.rolls(s, dt), -1.5, 1.5), low = Math.sin(s.bank || 0);
    for (let i = 0; i < s.events.length; i++) { // over a few pictures, or the sleeve would stand in another place at once
      const e = s.events[i], wheels = KNOCKS[e.type];
      if (wheels) this.blow -= ARMS.knock * wheels * (0.8 + Math.min(4, e.sink ?? 1));
    }
    if (this.blow) { const now = this.blow * (1 - Math.exp(-dt / 0.03)); this.sy.v += now; this.blow = Math.abs(this.blow) < 0.004 ? 0 : this.blow - now; }
    this.give.set(this.sx.step(ARMS.hang * low - ARMS.aside * side, dt), this.sy.step(more > 0 ? -ARMS.sag * (1 - Math.exp(-more / ARMS.soft)) : -ARMS.rise * more, dt), this.sz.step(ARMS.aft * clamp(s.ax, -1.5, 1.5), dt)).multiplyScalar(share);
    this.give.y += ARMS.breath * breath + share * 0.0022 * s.buffet * rough(12 * this.t, this.seed + 90);
    this.give.x += share * 0.0016 * s.buffet * rough(11 * this.t, this.seed + 91);
  }
  /** rad/s² of the roll, smoothed: it is the beginning of one that throws an arm. */
  rolls(s, dt) { this.began += (clamp((s.p - this.p) / dt, -14, 14) - this.began) * (1 - Math.exp(-20 * dt)); this.p = s.p; return this.began; }
  /** The wrist turns a little with an arm that is thrown aside, about where the hand holds: degrees to be seen, not to let go. */
  roll(x) { const { x: a, y: b, z: c } = this.hold; return this.turned.makeTranslation(a, b, c).multiply(m5.makeRotationZ(-2.6 * x)).multiply(m5.makeTranslation(-a, -b, -c)); }
  /** Which pose the fingers go to, and how fast. */
  take(name, dt, rate = 16) { for (const k in this.pose) this.pose[k] += ((k === name ? 1 : 0) - this.pose[k]) * (1 - Math.exp(-rate * dt)); }

  /** carrier: the matrix of what it holds or how it travels; squeeze 0..1 closes it; buffet trembles; matrices: uPart. */
  step(dt, matrices, carrier, { squeeze, tremble, share }) {
    this.t += dt;
    const { t, seed } = this;
    m4.makeTranslation(ARMS.hand * this.give.x, ARMS.hand * this.give.y, ARMS.hand * this.give.z); matrices[this.palm].multiplyMatrices(m4, carrier);
    if (this.elbow) matrices[this.palm].multiply(this.roll(this.give.x));
    if (this.elbow) { // the arm follows the hand about its elbow, and gives in length what it has to
      v.copy(this.wrist).applyMatrix4(carrier); this.bent.copy(v).sub(this.wrist).multiplyScalar(ARMS.follow).add(this.elbow).add(this.give); v.sub(this.bent);
      const long = v.length() / this.reach.length();
      q.setFromUnitVectors(w.copy(this.reach).normalize(), v.normalize());
      matrices[this.arm].compose(this.bent, q, one.setScalar(long)).multiply(m4.makeTranslation(-this.elbow.x, -this.elbow.y, -this.elbow.z));
    }
    // Every ten seconds or so one finger lifts and settles anew: nobody holds a thing for an hour like a statue.
    if (t > this.next) { this.next = t + 7 + 9 * Math.abs(rough(t * 0.7, seed)); this.fidget = 1; this.which = Math.floor(Math.abs(rough(t, seed + 1)) * 4.99); }
    this.fidget = Math.max(0, this.fidget - dt / 0.55);
    this.press = Math.max(0, this.press - dt / 0.42);
    const thumb = Math.sin(Math.PI * this.press) ** 2, lift = Math.sin(Math.PI * this.fidget) ** 2, pulse = 0.25 * Math.max(0, Math.sin(t * 7.1)) ** 6;
    for (const joint of this.joints) {
      const f = joint.finger === 'thumb' ? 4 : FINGERS.indexOf(joint.finger);
      let to = 0;
      for (const k in this.pose) if (this.pose[k] > 1e-3) to += this.pose[k] * POSES[k][joint.finger][joint.j];
      const held = this.pose.grip;
      to += held * (3.2 * squeeze + pulse + 0.8 * rough(0.21 * t, seed + 7 * f + joint.j) + share * tremble * 1.6 * rough(11 * t, seed + 40 + f)) - (f === this.which ? held * lift * [13, 9, 4][joint.j] * (f === 4 ? 0.6 : 1) : 0);
      if (f === 4) to += held * thumb * [9, 12, 10][joint.j]; // the brake is a slide under the left thumb
      joint.angle = clamp(to, ...joint.turn) * RAD;
      const { at } = joint;
      matrices[joint.i].copy(matrices[joint.up]).multiply(m4.makeTranslation(at.x, at.y, at.z)).multiply(m4.makeRotationAxis(joint.x, joint.angle)).multiply(m4.makeTranslation(-at.x, -at.y, -at.z));
    }
  }
}

/** What the hands do with stick and throttle, whether they have fingers of their own or not. */
export class Flyer {
  constructor() { this.pull = new Sprung(17, 0.84); this.roll = new Sprung(19, 0.82); this.push = new Sprung(8.5, 0.92); this.t = 0; }
  /**
   * Where stick and throttle go: not where a key says, but where a hand has them that flies this. It leads the roll,
   * lets go as the wings stand, pulls while the turn lasts and stops the roll with the other side. m: the readings;
   * s: the flight state; out: { x, y, spool } -1..1, -1..1, 0..1.
   */
  fly(m, s, dt, out) {
    if (!s || dt <= 0) return;
    const t = (this.t += dt), shaky = s.buffet + 0.5 * (s.turb || 0), idle = 0.02 + 0.10 * (s.turb || 0);
    const x = 0.78 * s.surf.aileron + 0.26 * m.stickX + idle * rough(0.9 * t, 61) + 0.05 * shaky * rough(9 * t, 62);
    const y = 0.92 * s.surf.elevator + 0.24 * m.stickY + idle * rough(0.8 * t, 63) + 0.05 * shaky * rough(8 * t, 64);
    out.x = clamp(this.roll.step(clamp(x, -1, 1), dt), -1, 1);
    out.y = clamp(this.pull.step(clamp(y, -1, 1), dt), -1, 1);
    out.spool = clamp(this.push.step(Math.min(1, m.throttle * 0.8 + m.burner * 0.2), dt));
  }
}

export class Hands {
  /** null for a cabin whose hands have no bones. */
  static of(info, names) { return info.bones && names.includes('l-palm') && names.includes('r-palm') ? new Hands(info, names) : null; }
  constructor(info, names) {
    this.left = new Hand('l', info, names); this.right = new Hand('r', info, names);
    const lever = info.parts.throttle?.at[0] ?? -1, off = (hand) => Math.abs(hand.wrist.x - lever);
    this.busy = off(this.right) < off(this.left) ? this.right : this.left; this.flies = this.busy === this.left ? this.right : this.left;
    this.places = Object.fromEntries(Object.entries(info.places ?? {}).map(([k, at]) => [k, new Vector3().fromArray(at)]));
    this.job = null; this.t = 0; this.done = false; this.k = 0; // how far away from the throttle, 0..1
    this.travel = new Matrix4();
    this.boards = 0;
    this.feel = { squeeze: 0, tremble: 0, share: 1 };
  }
  /** Something to do. A higher rank breaks in; the same one starts over. False: this cabin has no such place, or the hand is busy with more. */
  ask(name, act = null) {
    const job = JOBS[name];
    if (!job || !this.places[name] || (this.job && this.job.job.rank > job.rank)) return false;
    // Half way back he turns round where he is.
    this.job = { name, job, act }; this.t = this.k * job.out; this.done = false;
    return true;
  }
  /** levers: the matrices of throttle and stick; load g; tremble 0..1; s: the flight state, for the weight of the arms; breath in metres. */
  step(dt, matrices, { throttle, stick, load, tremble, share = 1, s = null, breath = 0, boards = 0 }) {
    if (s && dt > 0) { this.left.weigh(s, dt, breath, share); this.right.weigh(s, dt, breath, share); }
    if (Math.abs(boards - this.boards) > 0.25) { this.boards = boards; if (!this.job) this.busy.press = 1; }
    const squeeze = clamp((load - 1.5) / 5);
    let carrier = throttle, pose = 'grip';
    if (this.job) {
      const { name, job, act } = this.job;
      this.t += dt;
      const { out, stay, back } = job, t = this.t;
      this.k = t < out ? ease(t / out) : t < out + stay ? 1 : 1 - ease(clamp((t - out - stay) / back));
      if (!this.done && t >= job.acts) { this.done = true; act?.(); }
      pose = t < out * 0.62 ? 'open' : t < out + stay ? job.pose : t < out + stay + back * 0.72 ? 'open' : 'grip';
      if (t > out + stay + back) { this.job = null; this.k = 0; }
      const { k } = this, from = this.places.throttle ?? this.busy.wrist;
      v.copy(from).applyMatrix4(throttle); w.copy(this.places[name]).sub(v).multiplyScalar(k); // from where the throttle stands now
      const bow = Math.sin(Math.PI * k);
      carrier = this.travel.makeTranslation(w.x, w.y + ARC * bow, w.z + NEARER * bow).multiply(throttle);
    } else this.k = 0;
    this.busy.take(pose, dt); this.flies.take('grip', dt);
    const { feel } = this; feel.squeeze = squeeze; feel.tremble = tremble; feel.share = share;
    this.busy.step(dt, matrices, carrier, feel); this.flies.step(dt, matrices, stick, feel);
  }
}
