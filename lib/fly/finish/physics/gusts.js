/**
 * Turbulence as MIL-F-8785C writes it (Dryden): white noise through the filters whose spectra are
 *   along   2 L / pi        1 / (1 + (L w)^2)
 *   across  L / pi          (1 + 3 (L w)^2) / (1 + (L w)^2)^2
 *   roll    .8 (pi L / 4b)^(1/3) / L / (1 + (4 b w / pi)^2)
 * w in rad per metre flown, all times sigma^2. Stepped at the 120 Hz of the flight core; the same seed and the same
 * steps give the same air. The states have variance 1, so sigma and length may change from step to step.
 */
const ROOT3 = Math.sqrt(3);

export class Gusts {
  constructor(seed = 1) {
    this.seed = seed;
    this.reset();
  }
  reset() {
    this.s = this.seed >>> 0 || 1;
    this.u = this.v = this.w = this.p = 0; // m/s forward, right, up; rad/s right
    this.u1 = this.v1 = this.v2 = this.w1 = this.w2 = this.p1 = 0;
  }
  /** Close to a normal deviate: four draws of a 32 bit generator. */
  noise() {
    let sum = 0;
    for (let i = 0; i < 4; i++) {
      this.s = (Math.imul(this.s, 1664525) + 1013904223) >>> 0;
      sum += this.s;
    }
    return (sum / 4294967296 - 2) * ROOT3;
  }
  /** V airspeed, sigma vertical m/s, L vertical length m, flat = sigma and length of the level gusts over the vertical ones, b span. */
  step(dt, V, sigma, L, flat, b) {
    const T = L / V;
    const a = Math.exp(-dt / (T * flat.length));
    this.u1 = a * this.u1 + Math.sqrt(1 - a * a) * this.noise();
    this.u = sigma * flat.sigma * this.u1;
    let was = this.v1;
    this.v1 = a * was + Math.sqrt((1 - a * a) / 2) * this.noise();
    this.v2 = a * this.v2 + (1 - a) * 0.5 * (was + this.v1);
    this.v = sigma * flat.sigma * (ROOT3 * this.v1 + (1 - ROOT3) * this.v2);
    const c = Math.exp(-dt / T);
    was = this.w1;
    this.w1 = c * was + Math.sqrt((1 - c * c) / 2) * this.noise();
    this.w2 = c * this.w2 + (1 - c) * 0.5 * (was + this.w1);
    this.w = sigma * (ROOT3 * this.w1 + (1 - ROOT3) * this.w2);
    const e = Math.exp((-dt * Math.PI * V) / (4 * b));
    this.p1 = e * this.p1 + Math.sqrt(1 - e * e) * this.noise();
    this.p = sigma * rollShare(L, b) * this.p1;
  }
}
/** Deviation of the roll gust, rad/s for each m/s of the vertical one. */
export const rollShare = (L, b) => Math.sqrt(((0.8 * Math.PI * Math.PI) / (8 * b * L)) * Math.cbrt((Math.PI * L) / (4 * b)));

const FT = 0.3048;
/**
 * Lengths and strength near the ground, MIL-F-8785C 3.7.2: h m, W20 the wind at 20 ft, m/s. Writes { sigma, L, flat }.
 * Below 1,000 ft the law of the ground, above 2,000 ft one length of 1,750 ft, straight between.
 */
export function groundTurbulence(h, W20, out) {
  const ft = Math.min(2000, Math.max(10, h / FT));
  const low = Math.min(1000, ft);
  const c = 0.177 + 0.000823 * low;
  const k = Math.max(0, (ft - 1000) / 1000);
  out.sigma = 0.1 * W20 * (1 - 0.75 * k);
  out.L = (low + (1750 - 1000) * k) * FT;
  out.flat.sigma = c ** -0.4;
  out.flat.length = Math.min(8, c ** -1.2);
  return out;
}
