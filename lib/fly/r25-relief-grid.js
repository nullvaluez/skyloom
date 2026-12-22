import { R25_GROUND } from './fly-constants.js';

/**
 * The relief map from a height grid, apart from r25-relief.js so a worker can
 * import it. Next.js compiles `typeof window` to "object" in workers too, and
 * three.js touches `window` as it loads: through r25-relief.js the Yosemite
 * elevation worker died at load and the valley fell back to the plain terrain.
 */

/** Web Mercator world width (metres) — three-tile's ProjMCT mapWidth. */
export const MERCATOR_WIDTH_M = 2 * Math.PI * 6378137;

/**
 * Normal map from a height grid. `dem` is row-major, row 0 = NORTH (both the
 * LERC/Martini grid and terrain-rgb's image rows), `w` x `h` samples covering
 * exactly the tile (x, y, z). Returns Uint8Array(N * N * 2), layout above.
 *
 * KEEP IN LOCK-STEP with `r25ReliefMap` in workers/skirt-tail.src.js — the
 * node gate diffs the two byte for byte.
 */
export function reliefFromGrid(dem, w, h, z, N = R25_GROUND.relief.mapPx) {
  const out = new Uint8Array(N * N * 2);
  if (!dem || w < 2 || h < 2 || dem.length < w * h || N < 2) return out;
  const span = MERCATOR_WIDTH_M / Math.pow(2, z);
  const sx = span / (w - 1); // world units per grid column (east)
  const sz = span / (h - 1); // world units per grid row (south)
  // Node gradients: central differences inside, one-sided on the border.
  const gx = new Float32Array(w * h);
  const gz = new Float32Array(w * h);
  for (let r = 0; r < h; r++) {
    const r0 = r > 0 ? r - 1 : r;
    const r1 = r < h - 1 ? r + 1 : r;
    for (let c = 0; c < w; c++) {
      const c0 = c > 0 ? c - 1 : c;
      const c1 = c < w - 1 ? c + 1 : c;
      const k = r * w + c;
      gx[k] = (dem[r * w + c1] - dem[r * w + c0]) / ((c1 - c0) * sx);
      gz[k] = (dem[r1 * w + c] - dem[r0 * w + c]) / ((r1 - r0) * sz);
    }
  }
  const inv = 1 / (N - 1);
  // A grid denser than the map (LERC 257 -> 128) is PREFILTERED: each texel
  // averages the gradient at a 2x2 set of taps a quarter-footprint apart (a box
  // over its footprint), so the finest DEM detail cannot alias into the map.
  // A grid no denser than the map (terrain-rgb's 33) is sampled once.
  const q = w - 1 > N - 1 ? 0.25 * ((w - 1) / (N - 1)) : 0;
  const qz = h - 1 > N - 1 ? 0.25 * ((h - 1) / (N - 1)) : 0;
  const taps = q > 0 || qz > 0 ? 4 : 1;
  let hx = 0;
  let hz = 0;
  const tap = (fx, fy) => {
    if (fx < 0) fx = 0;
    else if (fx > w - 1) fx = w - 1;
    if (fy < 0) fy = 0;
    else if (fy > h - 1) fy = h - 1;
    let x0 = Math.floor(fx);
    if (x0 > w - 2) x0 = w - 2;
    let y0 = Math.floor(fy);
    if (y0 > h - 2) y0 = h - 2;
    const tx = fx - x0;
    const ty = fy - y0;
    const a = y0 * w + x0;
    const b = a + 1;
    const c = a + w;
    const d = c + 1;
    const ga = gx[a] + (gx[b] - gx[a]) * tx;
    const gb = gx[c] + (gx[d] - gx[c]) * tx;
    const za = gz[a] + (gz[b] - gz[a]) * tx;
    const zb = gz[c] + (gz[d] - gz[c]) * tx;
    hx += ga + (gb - ga) * ty;
    hz += za + (zb - za) * ty;
  };
  for (let j = 0; j < N; j++) {
    const fy = (1 - j * inv) * (h - 1); // row 0 of the map = south = grid row h-1
    for (let i = 0; i < N; i++) {
      const fx = i * inv * (w - 1);
      hx = 0;
      hz = 0;
      if (taps === 1) tap(fx, fy);
      else {
        tap(fx - q, fy - qz);
        tap(fx + q, fy - qz);
        tap(fx - q, fy + qz);
        tap(fx + q, fy + qz);
        hx *= 0.25;
        hz *= 0.25;
      }
      const l = Math.sqrt(hx * hx + 1 + hz * hz);
      const o = (j * N + i) * 2;
      out[o] = Math.round((-hx / l * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((-hz / l * 0.5 + 0.5) * 255);
    }
  }
  return out;
}
