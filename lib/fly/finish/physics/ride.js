import { clamp, lag, smooth } from '../flight/core.js';
import { Gusts, rollShare } from './gusts.js';

/**
 * What the air does to an aircraft nobody is flying at this moment. The flight core is a fly-by-wire of the best kind:
 * it holds bank and height so well that a gust moves the wings by two hundredths of a degree and nobody sees that there
 * is air. A pilot holds them like a pilot: the air carries him off, and a second later he has it back.
 *
 * This is that difference, worked out beside the core and added to the pose that is drawn, never to the flight: path,
 * heading, aim and every contact stay the core's own. A small wing on a soft spring, in the air of air-mass.js:
 *   up      it takes on the speed of the air that rises under it, the sooner the faster it flies and the lighter it is loaded
 *   pitch   the nose dips into what comes from below, and comes back
 *   roll    one wing meets more than the other; the hand that levels them is lazy
 *   aside   it slides to where it leans
 *   yaw     the tail follows a moment later
 * and now and then a bump: a sharp edge between air that rises and air that does not. One knows it by its thump.
 */
export const RIDE = {
  hold: 0.95, holdDamp: 0.5, // rad/s and damping of the hand that brings height and place back, for a fighter; slower the bigger it is
  level: 1.55, levelDamp: 0.42, // the same for the wings
  reach: 2, // s of flight: longer waves than that a pilot flies away without thinking
  roll: 3.4, // how much more than its span a wing feels: air is not even over the length of the aircraft either
  nose: 118, nods: 1.35, nodDeg: 1.5, // m/s: above this speed the nose moves as it does at this one, or a jet would never nod; how much more it does than the air alone would make it; the most of it
  short: 3.4, // rad/s the nose answers with
  tail: 0.3, // share of the roll the tail swings by
  most: [1.3, 1.5, 0.062, 0.04, 0.02], // m aside, m up (more for more span), rad roll, pitch, yaw: soft ends
  bump: { gap: [4.5, 11], up: 2.7, long: [55, 130], least: 0.13, roll: 0.1 }, // s from one to the next in lively air; m/s; m; s it lasts at least; rad/s it throws the wings with, for each m/s
  works: [2.6, 3.2], // travel of ailerons and tailplane for each rad/s they work against
  hands: 0.6, // share that is left while somebody steers
};
const soft = (x, most) => most * Math.tanh(x / most);

export class Ride {
  constructor() {
    this.gusts = new Gusts(20261225);
    this.now = { x: 0, y: 0, roll: 0, pitch: 0, yaw: 0 }; // m right and up, rad right wing down, nose up, nose right
    this.was = { ...this.now };
    this.reset();
  }
  reset() {
    this.gusts.reset();
    this.y = this.vy = this.x = this.vx = this.bank = this.p = this.nose = this.q = this.yaw = 0;
    this.base = null; // the rise it has got used to, m/s
    this.load = 0; // g more or less than the flight has
    this.lively = 0; // 0..1 and more: how much is going on, against a fair midday
    this.share = 0;
    this.wait = 2;
    this.bump = null;
    this.hit = null; // a bump that begins now: { force 0..1, up }
    for (const k in this.now) this.now[k] = this.was[k] = 0;
  }
  /**
   * One step. air: { sigma m/s, length m, rise m/s of the place, share 0..1 of all this, thumps 0..1 }, core: the flight. busy: somebody steers.
   */
  step(dt, core, air, busy) {
    const { F } = core;
    const R = RIDE;
    const V = Math.max(20, core.speed);
    Object.assign(this.was, this.now);
    this.share = lag(this.share, air.share * (busy ? R.hands : 1), busy ? 3 : 1.2, dt);
    this.lively = air.sigma;
    // How soon the wing takes on the speed of the air: its lift for a metre a second of it over its mass.
    const grip = Math.min(4.5, (0.6125 * Math.max(30, core.eas) * F.cla * F.S) / F.m);
    const size = clamp(F.b / 17.8, 0.62, 2.4) ** 0.6;
    this.gusts.step(dt, V, 1, Math.min(air.length, R.reach * V), LEVEL, F.b);
    this.base = this.base == null ? air.rise : lag(this.base, air.rise, 0.4, dt);
    let w = air.sigma * this.gusts.w + (air.rise - this.base);
    let pGust = air.sigma * R.roll * this.gusts.p * clamp(V / 70, 0.6, 1);

    // ---- the bump ----
    const B = R.bump;
    this.wait -= dt * Math.min(1.6, air.sigma) * air.thumps;
    if (!this.bump && this.wait < 0) {
      const dice = () => (this.gusts.noise() / 3.5 + 1) / 2; // about 0..1, mostly near the middle
      this.wait = B.gap[0] + (B.gap[1] - B.gap[0]) * clamp(dice(), 0, 1);
      const up = this.gusts.noise() > -0.35 ? 1 : -1; // one more often runs into rising air than out of it
      const size = 0.55 + 0.75 * clamp(dice(), 0, 1);
      this.bump = { t: 0, sec: Math.max(B.least, (B.long[0] + (B.long[1] - B.long[0]) * clamp(dice(), 0, 1)) / V), w: up * size * B.up * Math.min(1.4, air.sigma), side: Math.sign(this.gusts.noise()) || 1 };
      this.hit = { force: clamp((Math.abs(this.bump.w) * grip) / 9.81 / 0.75, 0, 1), up };
    }
    if (this.bump) {
      const b = this.bump;
      b.t += dt;
      const s = b.t / b.sec;
      if (s >= 1) this.bump = null;
      else {
        const bell = 0.5 - 0.5 * Math.cos(2 * Math.PI * s);
        w += b.w * bell;
        pGust += b.side * Math.abs(b.w) * B.roll * bell * Math.min(1, 18 / F.b);
      }
    }

    // ---- up and down ----
    const push = grip * (w - this.vy);
    const hold = R.hold / size;
    this.load = lag(this.load, push / 9.81, 25, dt);
    this.vy += (push - 2 * R.holdDamp * hold * this.vy - hold ** 2 * this.y) * dt;
    this.y += this.vy * dt;
    // ---- the nose ----
    const slow = Math.min(V, R.nose);
    const nod = soft((R.nods * (0.7 * this.vy - 1.2 * (w - this.vy))) / slow, (R.nodDeg * Math.PI) / 180);
    this.q += (R.short ** 2 * (nod - this.nose) - 1.3 * R.short * this.q) * dt;
    this.nose += this.q * dt;
    // ---- the wings ----
    const damping = F.wp * 0.6;
    this.p += (damping * (pGust - this.p) - (damping * (R.level / size) ** 2 * this.bank) / ((2 * R.levelDamp * R.level) / size + 1.2)) * dt;
    this.bank += this.p * dt;
    // ---- aside, and the tail ----
    this.vx += (9.81 * this.bank - 1.4 * hold * this.vx - hold ** 2 * this.x) * dt;
    this.x += this.vx * dt;
    this.yaw = lag(this.yaw, R.tail * this.p * 0.35 + 0.25 * this.bank + (0.5 * air.sigma * this.gusts.v) / Math.max(V, 90), 2.6, dt);

    const [mx, my, mr, mp, mw] = R.most;
    const k = this.share;
    this.now.x = k * soft(this.x, mx * size);
    this.now.y = k * soft(this.y, my * size);
    this.now.roll = k * soft(this.bank, mr);
    this.now.pitch = k * soft(this.nose, mp);
    this.now.yaw = k * soft(this.yaw, mw);
  }
  /** What everybody else reads of it: s.ride, and the ailerons and the tailplane that work against it. */
  report(s) {
    const { now, share } = this;
    Object.assign(s.ride, { x: now.x, y: now.y, roll: now.roll, load: share * this.load, lively: share * this.lively });
    s.surf.aileron = clamp(s.surf.aileron - share * RIDE.works[0] * this.p, -1, 1);
    s.surf.elevator = clamp(s.surf.elevator - share * RIDE.works[1] * this.q, -1, 1);
  }
  /** Between the last two steps, into out. */
  at(alpha, out) {
    for (const k in this.now) out[k] = this.was[k] + (this.now[k] - this.was[k]) * alpha;
    return out;
  }
}
const LEVEL = { sigma: 1, length: 1 };
