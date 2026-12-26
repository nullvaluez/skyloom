/**
 * What lies under the water, read from what we have: the aerial photograph, the
 * shore on the map, the height of the land. Plain arithmetic for a worker
 * (bed.worker.js) and for Node.
 *
 * Clear water takes red within a few metres, green within fifteen, blue within
 * forty. So two ratios of a photograph's colours give the depth whatever the
 * bottom is made of, and what is then left of the brightness is the bottom:
 * pale sand 1, coral and weed .2 to .5 (Lyzenga 1978, Stumpf 2003).
 */
export const FADE = [0.62, 0.135, 0.055]; // share of the light lost a metre of depth, down and up together
/** Pale sand under no water, and water without a bottom, as the photographs show them (linear). */
export const SAND_SEEN = [0.5, 0.85, 0.7], DEEP_SEEN = [0.003, 0.006, 0.045];
/** Deeper than this a photograph says nothing, and in water less clear than this neither. */
export const SEEN_M = 24, MURKY = 0.42;

const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Logarithm and exp(-x) out of tables, right to a few parts in ten thousand: a window asks for ten million of them.
const BITS = new Float32Array(1), AS_INT = new Int32Array(BITS.buffer), LOGS = Float32Array.from({ length: 4096 }, (_, i) => Math.log(1 + (i + 0.5) / 4096) - 127 * Math.LN2), FALLS = Float32Array.from({ length: 2050 }, (_, i) => Math.exp(-i / 64));
const ln = (x) => { BITS[0] = x; const b = AS_INT[0]; return (b >> 23) * Math.LN2 + LOGS[(b >> 11) & 4095]; };
const fall = (x) => { const q = x * 64; if (q >= 2048) return 0; const i = q | 0; return FALLS[i] + (FALLS[i + 1] - FALLS[i]) * (q - i); };

/**
 * Depth (m) and trust (0 to 1) of every cell from an RGBA photograph.
 * White (cloud, surf), grey (glitter), black and places without a picture
 * (alpha 0) have no trust. water: 1 where a cell is asked for at all.
 */
export function photoDepth(rgba, count, depth = new Float32Array(count), trust = new Float32Array(count), tone = new Float32Array(count), water = null) {
  const rg = FADE[0] - FADE[1], gb = FADE[1] - FADE[2], rg0 = Math.log(SAND_SEEN[1] / SAND_SEEN[0]), gb0 = Math.log(SAND_SEEN[2] / SAND_SEEN[1]);
  for (let i = 0, o = 0; i < count; i++, o += 4) {
    if ((water && !water[i]) || !rgba[o + 3]) continue;
    let r = LIN[rgba[o]] + 0.0008, g = LIN[rgba[o + 1]] + 0.0008, b = LIN[rgba[o + 2]] + 0.0008; const top = r > g ? (r > b ? r : b) : g > b ? g : b, low = r < g ? (r < b ? r : b) : g < b ? g : b;
    if (top < 0.0125) { depth[i] = SEEN_M; continue; } // the deep, or a shadow
    // Haze and glitter lie over the water as one grey: more red than so much green and blue leave room for. Off with it, or a deep sea reads as a flat.
    let veil = 0; for (let k = 0; k < 3; k++) { const d = Math.max(0, (ln(Math.max(1e-4, b - veil) / Math.max(1e-4, g - veil)) - gb0) / gb), share = fall(rg0 + rg * d); veil = Math.min(0.92 * g, Math.max(0, (r - share * g) / (1 - share))); }
    r = Math.max(4e-4, r - veil); g = Math.max(4e-4, g - veil); b = Math.max(4e-4, b - veil);
    // Red speaks in the first metres, then green against blue.
    const near = (ln(g / r) - rg0) / rg, far = (ln(b / g) - gb0) / gb, w = step(0.012, 0.05, r / g) * step(0.004, 0.012, r), d = Math.min(SEEN_M, Math.max(0, near * w + far * (1 - w)));
    const colour = 1 - low / top, lit = step(0.012, 0.045, top); // glitter, cloud and surf are grey; the deep is dark
    depth[i] = d; trust[i] = step(0.22, 0.42, colour) * lit * (1 - step(1.02, 1.5, r / g)) * (b > 0.42 * g ? 1 : step(0.25, 0.42, b / g)) * (1 - 0.8 * step(0.35, 0.8, veil / (veil + g)));
    tone[i] = (0.4 * g + 0.6 * b) / (0.4 * SAND_SEEN[1] * fall(FADE[1] * d) + 0.6 * SAND_SEEN[2] * fall(FADE[2] * d));
  }
  return { depth, trust, tone };
}

/** Squared distance (cells) to the nearest cell where from[i] is set: down and up the columns, then the lowest parabolas along each row (Felzenszwalb and Huttenlocher 2012). */
export function distanceTo(from, w, h, out = new Float32Array(w * h)) {
  const INF = 1e12, FAR = 1e6, f = new Float64Array(w), v = new Int32Array(w), z = new Float64Array(w + 1);
  for (let i = 0; i < w * h; i++) out[i] = from[i] ? 0 : i < w ? FAR : out[i - w] + 1;
  for (let i = w * (h - 1) - 1; i >= 0; i--) if (out[i + w] + 1 < out[i]) out[i] = out[i + w] + 1;
  for (let y = 0; y < h; y++) {
    const at = y * w; let k = -1, last = 0;
    for (let q = 0; q < w; q++) {
      const g = out[at + q]; if (g >= FAR) continue; f[q] = g * g;
      let s = -INF; while (k >= 0) { s = (f[q] + q * q - (f[last] + last * last)) / (2 * (q - last)); if (s > z[k]) break; k--; last = k >= 0 ? v[k] : 0; }
      if (k < 0) s = -INF; k++; v[k] = last = q; z[k] = s; z[k + 1] = INF;
    }
    if (k < 0) { out.fill(INF, at, at + w); continue; }
    for (let q = 0, p = 0; q < w; q++) { while (z[p + 1] < q) p++; const d = q - v[p]; out[at + q] = d * d + f[v[p]]; }
  }
  return out;
}

/** Fills cells of little trust from those round them, near ones first: averages of ever larger blocks, then back down. w and h are powers of two. */
export function fillIn(value, trust, w, h) {
  const levels = [{ v: value, t: trust, w, h }];
  while (levels.at(-1).w > 2 && levels.at(-1).h > 2) {
    const a = levels.at(-1), bw = a.w >> 1, bh = a.h >> 1, v = new Float32Array(bw * bh), t = new Float32Array(bw * bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const i = (2 * y) * a.w + 2 * x, j = i + a.w, s = a.t[i] + a.t[i + 1] + a.t[j] + a.t[j + 1], o = y * bw + x;
      if (s > 1e-6) v[o] = (a.v[i] * a.t[i] + a.v[i + 1] * a.t[i + 1] + a.v[j] * a.t[j] + a.v[j + 1] * a.t[j + 1]) / s; t[o] = Math.min(1, s);
    }
    levels.push({ v, t, w: bw, h: bh });
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const a = levels[l], b = levels[l + 1], out = l ? a.v : new Float32Array(a.v);
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
      const i = y * a.w + x, t = a.t[i]; if (t >= 1) continue;
      const u = Math.min(b.w - 1, Math.max(0, (x - 0.5) / 2)), q = Math.min(b.h - 1, Math.max(0, (y - 0.5) / 2)), x0 = u | 0, y0 = q | 0, fx = u - x0, fy = q - y0, x1 = Math.min(b.w - 1, x0 + 1), y1 = Math.min(b.h - 1, y0 + 1);
      const soft = (b.v[y0 * b.w + x0] * (1 - fx) + b.v[y0 * b.w + x1] * fx) * (1 - fy) + (b.v[y1 * b.w + x0] * (1 - fx) + b.v[y1 * b.w + x1] * fx) * fy;
      out[i] = a.v[i] * t + soft * (1 - t);
    }
    if (!l) return out;
  }
  return value;
}

/** 1 where the map has water. features: [{ box: [x0, y0, x1, y1] of the tile it came with, rings: [[x, y, x, y ...] ...] }], all in cells. */
export function paintWater(features, w, h, out = new Uint8Array(w * h)) {
  const hits = [];
  for (const { box, rings } of features) {
    const y0 = Math.max(0, Math.ceil(box[1])), y1 = Math.min(h, Math.ceil(box[3])), x0 = Math.max(0, Math.ceil(box[0])), x1 = Math.min(w, Math.ceil(box[2]));
    const rows = Array.from({ length: Math.max(0, y1 - y0) }, () => []);
    for (const r of rings) for (let i = 0, n = r.length; i < n; i += 2) {
      let ax = r[i], ay = r[i + 1], bx = r[(i + 2) % n], by = r[(i + 3) % n]; if (ay === by) continue; if (ay > by) [ax, ay, bx, by] = [bx, by, ax, ay];
      for (let y = Math.max(y0, Math.ceil(ay - 0.5)); y < Math.min(y1, by - 0.5); y++) rows[y - y0].push(ax + ((y + 0.5 - ay) / (by - ay)) * (bx - ax));
    }
    rows.forEach((row, j) => {
      hits.length = 0; hits.push(...row); hits.sort((a, b) => a - b);
      for (let q = 0; q + 1 < hits.length; q += 2) for (let x = Math.max(x0, Math.ceil(hits[q] - 0.5)); x < Math.min(x1, hits[q + 1] - 0.5); x++) out[(j + y0) * w + x] = 1;
    });
  }
  return out;
}

/** A box blur along both axes, `r` cells to each side, twice. The columns are summed a whole row at a time: down one column alone every step is a new line of memory. */
export function soften(a, w, h, r) {
  const b = new Float32Array(w * h), sums = new Float64Array(w), k = 1 / (2 * r + 1);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) { const at = y * w; let sum = r * a[at]; for (let q = 0; q <= r; q++) sum += a[at + Math.min(w - 1, q)]; for (let x = 0; x < w; x++) { b[at + x] = sum * k; sum += a[at + (x + r + 1 < w ? x + r + 1 : w - 1)] - a[at + (x > r ? x - r : 0)]; } }
    for (let x = 0; x < w; x++) sums[x] = r * b[x]; for (let q = 0; q <= r; q++) { const at = Math.min(h - 1, q) * w; for (let x = 0; x < w; x++) sums[x] += b[at + x]; }
    for (let y = 0; y < h; y++) { const at = y * w, on = Math.min(h - 1, y + r + 1) * w, off = Math.max(0, y - r) * w; for (let x = 0; x < w; x++) { a[at + x] = sums[x] * k; sums[x] += b[on + x] - b[off + x]; } }
  }
  return a;
}

/**
 * The bottom of a window. rgba: its photograph (alpha 0: no picture came),
 * water: 1 where the map has water, height: the elevation (m; below 0 where
 * the survey went on under the sea), cell: metres a cell, clear: how clear
 * this coast's water is, 0 to 1. Gives depth (m, 0 on land), tone (how bright
 * the bottom is against pale sand) and sure (how far the photograph shows it).
 */
export function bedOf({ rgba, water, height = null, w, h, cell, clear }) {
  // A bed of sand falls off as Dean's profile, two thirds of a power of the way out: that is what murky water has.
  const n = w * h, land = new Uint8Array(n), depth = new Float32Array(n), trust = new Float32Array(n), tone = new Float32Array(n), sure = new Float32Array(n); let say = step(MURKY, 0.92, clear), seen = 0, wet = 0, known = 0;
  for (let i = 0; i < n; i++) { land[i] = water[i] ? 0 : 1; wet += water[i]; }
  const shore = distanceTo(land, w, h); let lies = depth, soft = null;
  if (say > 0) { // else nobody would believe the photograph
    photoDepth(rgba, n, depth, trust, tone, water);
    // Surf in the photograph is foam over deep water and over a reef: it shows neither, nor do the cells round it.
    const white = new Float32Array(n); let foam = 0; for (let i = 0, o = 0; i < n; i++, o += 4) if (water[i] && rgba[o] > 113) { const r = LIN[rgba[o]], g = LIN[rgba[o + 1]], b = LIN[rgba[o + 2]], top = Math.max(r, g, b); foam += white[i] = step(0.5, 0.66, Math.min(r, g, b) / Math.max(top, 1e-4)) * step(0.34, 0.5, top); }
    const wide = foam > 0 ? soften(Float32Array.from(white), w, h, Math.max(3, Math.round(110 / cell))) : white; if (foam > 0) soften(white, w, h, 2);
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      if (!water[i] || !rgba[o + 3]) { trust[i] = 0; continue; }
      const r = LIN[rgba[o]], g = LIN[rgba[o + 1]], b = LIN[rgba[o + 2]], top = Math.max(r, g, b);
      // Dark water has no bottom one could see, and grey glitter lies only on open sea.
      let none = 1 - step(0.035, 0.085, top); const grey = none < 1 && top > 0.05 ? (1 - step(0.12, 0.24, 1 - Math.min(r, g, b) / top)) * step(0.05, 0.09, top) * (1 - step(0.36, 0.5, top)) * step(150, 420, Math.sqrt(shore[i]) * cell) * (1 - step(0.004, 0.03, wide[i])) : 0; if (grey > none) none = grey;
      trust[i] *= 1 - step(0.04, 0.2, white[i]); depth[i] = depth[i] * (1 - none) + 40 * none; sure[i] = trust[i] * (1 - none); seen += sure[i] > 0.5 ? 1 : 0; trust[i] = Math.max(trust[i] * (1 - none), 0.75 * none); known += trust[i];
    }
    if (known < 1) say = 0; // no picture has come at all
    lies = fillIn(depth, trust, w, h); soft = new Float32Array(n); for (let i = 0; i < n; i++) soft[i] = ln(lies[i] + 1); soften(soft, w, h, Math.max(1, Math.round(28 / cell))); // deep down a photograph's small differences are its own noise
  }
  for (let i = 0; i < n; i++) {
    if (!water[i]) { depth[i] = 0; tone[i] = 1; continue; }
    const off = Math.sqrt(shore[i]) * cell, sand = 0.11 * Math.cbrt(off * off) + 0.012 * off, under = height && height[i] < -1 ? -height[i] : 0; let d = sand;
    if (say > 0) { const even = 1 / fall(soft[i]) - 1, calm = step(7, 15, even); d = (lies[i] * (1 - calm) + even * calm) * say + sand * (1 - say); }
    if (d > 26 || clear < 0.5) d = Math.max(d, Math.min(200, under)); else if (d > 20) d += off * 0.12 * step(20, 32, d);
    if (under === 0 && d > 20) d += 0.05 * off * step(20, 36, d); // nobody has told us, so it falls off as most coasts do
    depth[i] = Math.max(0.12, Math.min(200, d)); tone[i] = Math.min(1.1, tone[i]) * sure[i] + (1 - sure[i]) * 0.72; sure[i] *= say;
  }
  return { depth, tone, sure, shore, seen: seen / Math.max(1, wet) };
}
