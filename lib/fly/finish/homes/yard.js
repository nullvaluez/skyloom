import { place } from '../land/streets.js';
import { SIDE, distances } from './roofs.js';

/**
 * The green between the homes of a tile, for the canvas: where it is lawn, and
 * the colour the photograph gives it there, without that day's bare trees and
 * their shade. Patios, pools and paths stay what the photograph shows. Mown
 * fields within sight of the homes belong to it as far as they are plainly grass;
 * paved ground where no home stands does not.
 */
export const OPEN = 1024, TONE = 256;
const REACH_M = [52, 66], FIELD_M = [230, 300], CELLS = 256;
const ramp = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));

/** A field of the cells read at a 1024th of the tile: the mean of what lies within one and a half cells. Spread along x beforehand. */
function soft(field) {
  const near = (at) => { const from = Math.floor(at) - 1, w = [0, 1, 2, 3].map((k) => (from + k < 0 || from + k >= CELLS ? 0 : Math.max(0, 1.6 - Math.abs(from + k - at)))); return { from, w, all: w.reduce((a, b) => a + b) }; };
  const taps = Array.from({ length: OPEN }, (_, i) => near(i / 4 - 0.5)), wide = new Float32Array(OPEN * CELLS);
  for (let i = 0; i < OPEN; i++) { const { from, w, all } = taps[i]; for (let a = 0; a < 4; a++) if (w[a]) for (let y = 0; y < CELLS; y++) wide[y * OPEN + i] += (w[a] / all) * field[y * CELLS + from + a]; }
  let row = -1, y0 = 0, a = 0, b = 0, c = 0, d = 0;
  return (i, j) => {
    if (j !== row) { const { from, w, all } = taps[j]; row = j; y0 = from * OPEN; a = w[0] / all; b = w[1] / all; c = w[2] / all; d = w[3] / all; }
    return (a && a * wide[y0 + i]) + (b && b * wide[y0 + OPEN + i]) + (c && c * wide[y0 + 2 * OPEN + i]) + (d && d * wide[y0 + 3 * OPEN + i]);
  };
}

/** open: OPEN x OPEN, 255 lawn .. 0 something else. tone: TONE x TONE x 4, colour of the grass (sRGB) and the share of trees over it. */
export function yardOf(site, ground, homes = []) {
  const { n, solid, reach, wood } = site, { rgb, stride, luma, rough, made, seen } = ground, pad = (n - SIDE) / 2, open = new Uint8Array(OPEN * OPEN), up = SIDE / OPEN;
  // Fields: how much of a cell of 7 m and its neighbours is plain grass, and how far the nearest street with homes is.
  const S0 = SIDE / CELLS, share = new Float32Array(CELLS * CELLS), paved = new Float32Array(CELLS * CELLS * 2), kept = new Float32Array(CELLS * CELLS), W = n >> 2, streets = new Uint8Array(W * W), step = site.cell * 4;
  for (const c of site.chains) if (c.lived && c.cls !== 'service') for (let s = 0; s < c.lenM; s += step) { const [x, y] = place(c, s), i = Math.floor(x / step), j = Math.floor(y / step); if (i >= 0 && j >= 0 && i < W && j < W) streets[j * W + i] = 1; }
  const away = distances((i) => streets[i] === 1, W, 'away');
  for (let y = 0; y < SIDE; y += 2) for (let x = 0; x < SIDE; x += 2) { const q = (y + pad) * n + x + pad; if (solid[q]) continue; const c = Math.floor(y / S0) * CELLS + Math.floor(x / S0); if (made[q] < -12 && rough[q] < 24 && luma[q] >= 46 && seen(q)) share[c] += 4 / (S0 * S0); paved[c * 2 + 1]++; if (made[q] > 6) paved[c * 2]++; }
  const cellM = S0 * site.cell;
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) { let a = 0, b = 0; for (let y = Math.max(0, j - 1); y <= Math.min(CELLS - 1, j + 1); y++) for (let x = Math.max(0, i - 1); x <= Math.min(CELLS - 1, i + 1); x++) { a += paved[(y * CELLS + x) * 2]; b += paved[(y * CELLS + x) * 2 + 1]; } kept[j * CELLS + i] = b > 12 && a > 0.52 * b ? 1 : 0; }
  for (const h of homes) { const x = h.x / cellM - pad / S0, y = h.y / cellM - pad / S0, r = 26 / cellM; for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(CELLS - 1, y + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(CELLS - 1, x + r); i++) kept[j * CELLS + i] = 0; }
  const kept_ = soft(kept), share_ = soft(share);
  for (let j = 0; j < OPEN; j++) for (let i = 0; i < OPEN; i++) {
    const at = (j * up + pad) * n + i * up + pad, far = Math.max(reach[at], reach[at + up - 1], reach[at + (up - 1) * n], reach[at + (up - 1) * (n + 1)]); let sum = 0, zone = far >= REACH_M[1] ? 0 : (1 - ramp(far, REACH_M[0], REACH_M[1])) * (1 - ramp(kept_(i, j), 0.25, 0.75));
    if (zone < 1) { const d = (away[((j * up + pad) >> 2) * W + ((i * up + pad) >> 2)] * step) / 3; if (d < FIELD_M[1]) zone = Math.max(zone, ramp(share_(i, j), 0.42, 0.66) * (1 - ramp(d, FIELD_M[0], FIELD_M[1]))); }
    if (!zone) continue;
    for (let y = 0; y < up; y++) for (let x = 0; x < up; x++) {
      const q = at + y * n + x, s = solid[q], r = reach[q];
      // Built things are even; crowns, their shade and litter are not green either, but restless. Under a street and its fringe lies nothing worth keeping.
      const grass = s === 1 ? (r < 12 ? 1 : 0) : s === 2 || s > 3 ? 0 : s === 3 ? 1 : !seen(q) ? (wood[Math.floor(q / n / 8) * (n >> 3) + ((q % n) >> 3)] ? 0 : 1) : luma[q] < 48 ? 1 : 1 - Math.min(1, Math.max(0, (made[q] - 6) / 50)) * (1 - Math.min(1, Math.max(0, (rough[q] - 22) / 14)));
      sum += grass;
    }
    open[j * OPEN + i] = Math.round((255 * sum * zone) / (up * up));
  }
  // The grass itself: clearly green, even, not in the shade, and never what stands for a page that has not come.
  const S = SIDE / TONE, sums = new Float32Array(TONE * TONE * 5), all = [0, 0, 0, 0];
  for (let y = 0; y < SIDE; y += 2) for (let x = 0; x < SIDE; x += 2) {
    const q = (y + pad) * n + x + pad; if (solid[q] || !seen(q)) continue;
    const t = (Math.floor(y / S) * TONE + Math.floor(x / S)) * 5, tree = rough[q] > 30 || luma[q] < 50;
    sums[t + 4] += tree ? 1 : -1;
    if (tree || made[q] > -40 || rough[q] > 20) continue;
    const o = q * stride; for (let c = 0; c < 3; c++) { sums[t + c] += rgb[o + c]; all[c] += rgb[o + c]; } sums[t + 3]++; all[3]++;
  }
  const mean = all[3] > 400 ? all.slice(0, 3).map((v) => v / all[3]) : [92, 98, 74], wide = blurred(sums, TONE), tone = new Uint8Array(TONE * TONE * 4);
  for (let i = 0; i < TONE * TONE; i++) {
    const w = wide[i * 5 + 3], k = w / (w + 24); // few green pixels: the tile's own mean
    for (let c = 0; c < 3; c++) tone[i * 4 + c] = Math.round((w ? (wide[i * 5 + c] / w) * k : 0) + mean[c] * (1 - k));
    tone[i * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0, wide[i * 5 + 4] / (S * S * 0.25 * 9) * 0.5 + 0.5)));
  }
  return { open, tone, mean };
}

/** Where the ground between the houses is earth: what the photograph shows stays. */
export const noYard = () => ({ open: new Uint8Array(OPEN * OPEN), tone: new Uint8Array(TONE * TONE * 4), mean: [92, 98, 74] });

/** The colour of one home's own lawn, or null where the picture shows none. */
export function lawnOf(site, ground, h) {
  const { cell, n, solid } = site, { rgb, stride, luma, rough, made, seen } = ground, sum = [0, 0, 0]; let k = 0;
  for (let u = -h.W / 2 - Math.min(h.left, 14); u <= h.W / 2 + Math.min(h.right, 14); u += 2.6) for (let v = -h.D / 2 - h.back; v < h.D / 2 + Math.min(h.reach, 30); v += 2.6) {
    const x = Math.floor((h.x + h.fy * u + h.fx * v) / cell), y = Math.floor((h.y - h.fx * u + h.fy * v) / cell), q = y * n + x;
    if (x < 0 || y < 0 || x >= n || y >= n || solid[q] || !seen(q) || luma[q] < 50 || rough[q] > 24 || made[q] > -30) continue;
    const o = q * stride; for (let c = 0; c < 3; c++) sum[c] += rgb[o + c]; k++;
  }
  return k > 7 ? sum.map((v) => v / k) : null;
}

/** Sums over 3 x 3 cells, five numbers each. */
function blurred(a, n) {
  const out = new Float32Array(a.length);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let j = Math.max(0, y - 1); j <= Math.min(n - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(n - 1, x + 1); i++) for (let c = 0; c < 5; c++) out[(y * n + x) * 5 + c] += a[(j * n + i) * 5 + c];
  return out;
}
