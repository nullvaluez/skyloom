import { Matrix4, Quaternion, Vector3 } from 'three';
import { rough } from '../flight/camera/shake.js';

/**
 * The pilot's hands in a cabin of the second edition: bones that are parts like any other. The file holds them in their
 * grip; everything here turns away from that and comes back to it. The right hand stays on the stick. The left one
 * leaves the throttle for what has to be done, opens on the way, takes hold, does it and comes home.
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
const JOBS = {
  gear: { out: 0.36, stay: 0.30, back: 0.46, pose: 'hook', acts: 0.40, rank: 3 },
  flap: { out: 0.34, stay: 0.34, back: 0.44, pose: 'hook', acts: 0.38, rank: 2 },
  switch: { out: 0.62, stay: 0.24, back: 0.66, pose: 'point', acts: 0.70, rank: 1 },
};
const ARC = 0.045, NEARER = 0.035; // metres the hand rises and comes toward the pilot half way, over whatever stands between

const m4 = new Matrix4(), v = new Vector3(), w = new Vector3(), q = new Quaternion(), one = new Vector3(1, 1, 1);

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
      this.joints.push({ i, up: j === 1 ? this.palm : id(finger + (j - 1)), finger, j: j - 1, at: new Vector3().fromArray(p.at), x: new Vector3().fromArray(p.x), turn: bones[`${side}-${finger}${j}`]?.turn ?? [-60, 40], angle: 0 });
    }
    this.pose = Object.fromEntries(Object.keys(POSES).map((k) => [k, k === 'grip' ? 1 : 0])); // how much of each
    this.next = 6; this.fidget = 0; this.which = 0; this.t = 0;
  }
  /** Which pose the fingers go to, and how fast. */
  take(name, dt, rate = 16) { for (const k in this.pose) this.pose[k] += ((k === name ? 1 : 0) - this.pose[k]) * (1 - Math.exp(-rate * dt)); }

  /** carrier: the matrix of what it holds or how it travels; squeeze 0..1 closes it; buffet trembles; matrices: uPart. */
  step(dt, matrices, carrier, { squeeze, tremble, share }) {
    this.t += dt;
    const { t, seed } = this;
    matrices[this.palm].copy(carrier);
    if (this.elbow) { // the arm follows the hand about its elbow, and gives in length what it has to
      v.copy(this.wrist).applyMatrix4(carrier).sub(this.elbow);
      const long = v.length() / this.reach.length();
      q.setFromUnitVectors(w.copy(this.reach).normalize(), v.normalize());
      matrices[this.arm].compose(v.copy(this.elbow), q, one.setScalar(long)).multiply(m4.makeTranslation(-this.elbow.x, -this.elbow.y, -this.elbow.z));
    }
    // Every ten seconds or so one finger lifts and settles anew: nobody holds a thing for an hour like a statue.
    if (t > this.next) { this.next = t + 7 + 9 * Math.abs(rough(t * 0.7, seed)); this.fidget = 1; this.which = Math.floor(Math.abs(rough(t, seed + 1)) * 3.99); }
    this.fidget = Math.max(0, this.fidget - dt / 0.55);
    const lift = Math.sin(Math.PI * this.fidget) ** 2, pulse = 0.25 * Math.max(0, Math.sin(t * 7.1)) ** 6;
    for (const joint of this.joints) {
      const f = FINGERS.indexOf(joint.finger);
      let to = 0;
      for (const k in this.pose) if (this.pose[k] > 1e-3) to += this.pose[k] * POSES[k][joint.finger][joint.j];
      const held = this.pose.grip;
      to += held * (3.2 * squeeze + pulse + 0.8 * rough(0.21 * t, seed + 7 * f + joint.j) + share * tremble * 1.6 * rough(11 * t, seed + 40 + f)) - (f === this.which ? held * lift * [13, 9, 4][joint.j] : 0);
      joint.angle = clamp(to, ...joint.turn) * RAD;
      const { at } = joint;
      matrices[joint.i].copy(matrices[joint.up]).multiply(m4.makeTranslation(at.x, at.y, at.z)).multiply(m4.makeRotationAxis(joint.x, joint.angle)).multiply(m4.makeTranslation(-at.x, -at.y, -at.z));
    }
  }
}

export class Hands {
  /** null for a cabin whose hands have no bones. */
  static of(info, names) { return info.bones && names.includes('l-palm') && names.includes('r-palm') ? new Hands(info, names) : null; }
  constructor(info, names) {
    this.left = new Hand('l', info, names); this.right = new Hand('r', info, names);
    this.places = Object.fromEntries(Object.entries(info.places ?? {}).map(([k, at]) => [k, new Vector3().fromArray(at)]));
    this.job = null; this.t = 0; this.done = false; this.k = 0; // how far away from the throttle, 0..1
    this.travel = new Matrix4();
  }
  /** Something to do. A higher rank breaks in; the same one starts over. False: this cabin has no such place, or the hand is busy with more. */
  ask(name, act = null) {
    const job = JOBS[name];
    if (!job || !this.places[name] || (this.job && this.job.job.rank > job.rank)) return false;
    // Half way back he turns round where he is.
    this.job = { name, job, act }; this.t = this.k * job.out; this.done = false;
    return true;
  }
  /** levers: the matrices of throttle and stick; load g; tremble 0..1. */
  step(dt, matrices, { throttle, stick, load, tremble, share = 1 }) {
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
      const { k } = this, from = this.places.throttle ?? this.left.wrist;
      v.copy(from).applyMatrix4(throttle); w.copy(this.places[name]).sub(v).multiplyScalar(k); // from where the throttle stands now
      const bow = Math.sin(Math.PI * k);
      carrier = this.travel.makeTranslation(w.x, w.y + ARC * bow, w.z + NEARER * bow).multiply(throttle);
    } else this.k = 0;
    this.left.take(pose, dt); this.right.take('grip', dt);
    const feel = { squeeze, tremble, share };
    this.left.step(dt, matrices, carrier, feel); this.right.step(dt, matrices, stick, feel);
  }
}
