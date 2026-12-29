import { COUNT } from '../../../lib/fly/finish/encounters/lights-show.js';

/** What the figures of lights.mjs and hull-lights.mjs are laid out with. No two lights of a figure stand nearer than CLEAR metres to one another. */
export const CLEAR = 3.7;
export const mix = (a, b, x) => a + (b - a) * x, code = (part, own = 0) => part * 256 + Math.max(0, Math.min(255, Math.round(own * 255)));
/** 0..1, the same row of numbers for the same seed. */
export const diceOf = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Points along a line of any shape, `gap` apart or a little less. */
export function along(line, gap, ends = true) {
  const fine = Array.from({ length: 400 }, (_, i) => line(i / 399)), far = [0]; for (let i = 1; i < 400; i++) far.push(far[i - 1] + Math.hypot(...fine[i].map((v, k) => v - fine[i - 1][k])));
  const n = Math.max(1, Math.round(far[399] / gap)), out = []; for (let j = ends ? 0 : 0.5; j <= n; j++) { const want = (far[399] * j) / n; if (want > far[399]) break; let i = far.findIndex((d) => d >= want); if (i < 1) i = 1; const u = (want - far[i - 1]) / (far[i] - far[i - 1] || 1); out.push([...fine[i].map((v, k) => mix(fine[i - 1][k], v, u)), j / n]); }
  return out;
}
/** Takes what is offered as long as nobody stands there. */
export class Figure {
  constructor(clear = CLEAR) { this.list = []; this.clear = clear; }
  free(p, clear = this.clear) { return this.list.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) >= clear); }
  add(points, part, own = (p) => p[3]) { for (const p of points) if (this.list.length < COUNT && this.free(p)) this.list.push([p[0], p[1], p[2], code(part, own(p))]); return this; }
  /** The rest go where most room is, among many places offered. */
  fill(offers) {
    const best = offers.map((p) => Math.min(...this.list.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]))));
    while (this.list.length < COUNT) { let i = 0; for (let j = 1; j < best.length; j++) if (best[j] > best[i]) i = j; if (best[i] < this.clear) throw new Error(`no room for the last ${COUNT - this.list.length}`); const p = offers[i]; this.list.push(p); for (let j = 0; j < offers.length; j++) best[j] = Math.min(best[j], Math.hypot(offers[j][0] - p[0], offers[j][1] - p[1], offers[j][2] - p[2])); }
    return this;
  }
}
