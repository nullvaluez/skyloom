import { clamp, smooth } from '../flight/core.js';

/**
 * Rising air of a sunny day: the updraft model of Allen, NASA 2006 (AIAA 2006-1510): how wide and how strong a
 * thermal is at each share of the height of the mixed layer. The columns stand on a jittered grid over land.
 */
/** Mean speed and radius of an updraft at a share s of the layer's height zi (m), for a convective speed of 1 m/s. */
export function updraft(s, zi, out) {
  const k = Math.cbrt(clamp(s, 0, 1));
  out.mean = Math.max(0, k * (1 - 1.1 * s));
  out.radius = Math.max(10, 0.102 * k * (1 - 0.25 * s) * zi);
  const core = out.radius < 600 ? 0.0011 * out.radius + 0.14 : 0.8;
  out.peak = (3 * out.mean * (1 - core)) / (1 - core ** 3);
  return out;
}
/** Shape across a column: a bell whose mean over the radius is `mean`, with a ring of sinking air outside it. */
const WIDE = 0.68;
export const across = (r) => Math.exp(-((r / WIDE) ** 2)) - 0.12 * smooth(0.8, 1.3, r) * (1 - smooth(1.7, 2.6, r));

/** Convective speed w*, m/s, from the sine of the sun's height and the share of the sky covered. */
export const convection = (sinSun, cover) => 2.7 * Math.sqrt(Math.max(0, sinSun)) * (1 - 0.75 * smooth(0.55, 0.95, cover));

/** A cell's column: place inside the cell and strength, the same every time. */
export function hash(ix, iz, n) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(n, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
