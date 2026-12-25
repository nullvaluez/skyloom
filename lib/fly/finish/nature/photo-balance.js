/**
 * What makes a stack of web photo tiles wear one light (photo.worker.js).
 * Pictures are Uint8 RGBA, 256 px, north up; the answers are square roots of
 * linear albedo, as the ground canvas stores colour.
 */
export const PX = 256;
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const LUMA = [0.2126, 0.7152, 0.0722];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Mean linear colour of n x n cells over a square of `size` pixels at (ox, oy). */
export function cells(rgba, n, { ox = 0, oy = 0, size = PX, linear = false } = {}) {
  const out = new Float32Array(n * n * 3), block = size / n, share = 1 / (block * block), stride = linear ? 3 : 4;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const c = (Math.floor(y / block) * n + Math.floor(x / block)) * 3, p = ((oy + y) * PX + ox + x) * stride;
    for (let k = 0; k < 3; k++) out[c + k] += (linear ? rgba[p + k] : LIN[rgba[p + k]]) * share;
  }
  return out;
}

/** Bilinear read of an n x n grid of colours whose cell centres sit at (i + .5) / n; `pad` rings of cells lie outside the picture. */
function reader(grid, n, pad = 0) {
  const w = n + pad * 2, top = w - 1;
  return (u, v, out) => {
    const x = clamp(u * n - 0.5 + pad, 0, top), y = clamp(v * n - 0.5 + pad, 0, top);
    const i = Math.min(top - 1, Math.floor(x)), j = Math.min(top - 1, Math.floor(y)), a = x - i, b = y - j, o = (j * w + i) * 3, q = o + w * 3;
    for (let k = 0; k < 3; k++) out[k] = (grid[o + k] * (1 - a) + grid[o + 3 + k] * a) * (1 - b) + (grid[q + k] * (1 - a) + grid[q + 3 + k] * a) * b;
  };
}

/**
 * A tile up to z16 in the light of the regional reference: the same sum the
 * terrain program does for its own tiles (world-bend.js r25RefRatio), so a
 * page and the tile under it have one colour. ref: { n, data } with one ring
 * of neighbours, linear, or null while the place has none. Linear RGB floats.
 */
export function balance(rgba, ref, gain = 0.88) {
  const out = new Float32Array(PX * PX * 3), lo = [0, 0, 0], far = [0, 0, 0];
  const low = ref && ref.n > 1 && reader(cells(rgba, ref.n), ref.n), region = ref && reader(ref.data, ref.n, 1), flat = ref && ref.n === 1 ? cells(rgba, 1) : null;
  for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
    const p = (y * PX + x) * 4, q = (y * PX + x) * 3, r = LIN[rgba[p]], g = LIN[rgba[p + 1]], b = LIN[rgba[p + 2]];
    if (!ref) { out[q] = r; out[q + 1] = g; out[q + 2] = b; continue; }
    const u = (x + 0.5) / PX, v = (y + 0.5) / PX;
    if (flat) { lo[0] = flat[0]; lo[1] = flat[1]; lo[2] = flat[2]; } else low(u, v, lo);
    region(u, v, far);
    for (let k = 0; k < 3; k++) far[k] = 1 + gain * (clamp((far[k] + 0.004) / (lo[k] + 0.004), 0.12, 8) - 1);
    // Neutral paint and roofs keep their hue and take the region's exposure only.
    const peak = Math.max(r, g, b), chroma = (peak - Math.min(r, g, b)) / Math.max(0.001, peak), t = clamp((chroma - 0.06) / 0.3, 0, 1), own = t * t * (3 - 2 * t);
    const lift = (r * far[0] * LUMA[0] + g * far[1] * LUMA[1] + b * far[2] * LUMA[2]) / Math.max(0.0001, r * LUMA[0] + g * LUMA[1] + b * LUMA[2]);
    out[q] = r * (lift + (far[0] - lift) * own); out[q + 1] = g * (lift + (far[1] - lift) * own); out[q + 2] = b * (lift + (far[2] - lift) * own);
  }
  return out;
}

/**
 * A finer tile: its own structure in the colour of the z16 picture under it.
 * `base` is balance()'s answer for the ancestor, `at` the part of it this tile
 * covers. Where both show the same thing the gain is one, so a seam between
 * two captures leaves no step.
 */
export function wear(rgba, base, { ox, oy, size }) {
  const n = Math.max(2, size / 16), own = cells(rgba, n), under = cells(base, n, { ox, oy, size, linear: true });
  for (let i = 0; i < own.length; i++) own[i] = clamp((under[i] + 0.003) / (own[i] + 0.003), 0.3, 3.4);
  const gain = reader(own, n), k = [0, 0, 0], out = new Float32Array(PX * PX * 3);
  for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
    const p = (y * PX + x) * 4, q = (y * PX + x) * 3;
    gain((x + 0.5) / PX, (y + 0.5) / PX, k);
    out[q] = LIN[rgba[p]] * k[0]; out[q + 1] = LIN[rgba[p + 1]] * k[1]; out[q + 2] = LIN[rgba[p + 2]] * k[2];
  }
  return out;
}

/** Linear floats to the canvas's bytes; alpha is left for the time of arrival. */
export function encode(rgb) {
  const out = new Uint8Array(PX * PX * 4);
  for (let i = 0, q = 0; i < out.length; i += 4, q += 3) {
    out[i] = Math.min(255, Math.sqrt(rgb[q]) * 255 + 0.5); out[i + 1] = Math.min(255, Math.sqrt(rgb[q + 1]) * 255 + 0.5); out[i + 2] = Math.min(255, Math.sqrt(rgb[q + 2]) * 255 + 0.5);
  }
  return out;
}
