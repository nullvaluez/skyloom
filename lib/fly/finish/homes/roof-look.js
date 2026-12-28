/**
 * What the photograph says about the roof of a mapped building: its colour, and
 * whether it is a deck or has slopes. Slopes that look different ways are lit
 * differently, and shingles are never white. Pure.
 */

/**
 * How light a roof is painted (green, sRGB byte) by how light it is on the photograph. There a street in full sun has 143, half of all roofs
 * lie between 118 and 140, the dark ones near 90; in the game the same street comes out at 111. So that a roof stands to its street as it does
 * there, 90 becomes 74, 126 becomes 92 and 150 becomes 112. Taken by a plain share the dark ones came out black in full sun, like roofs in
 * shade: below a twentieth the picture's curve darkens with the square.
 */
export const roofTone = (m) => Math.min(124, Math.max(68, m < 110 ? 78 + (m - 110) * 0.22 : 78 + (m - 110) * 0.85));
/** Asphalt shingles, slates or painted sheet by the colour of their roof on the photograph; k: this roof's own share; more: added to its tone. The haze of the photograph turns a brown roof pink, so only how warm it is counts; its green stays in the middle. */
export function shingles(rgb, k = 1, more = 0, own = false) {
  if (own) return ownShingles(rgb, k);
  const m = (rgb[0] + rgb[1] + rgb[2]) / 3 || 1, warm = Math.min(0.26, Math.max(-0.14, (rgb[0] - rgb[2]) / m)) + 0.02, want = (roofTone(m) + more) * k;
  return [want * (1 + 0.42 * warm), want, want * (1 - 0.66 * warm)];
}

/**
 * The same where every pixel is sure to be roof. Fifteen roofs, measured on this photograph and on two sharper ones of a county (Lab, slopes in the sun, against the concrete of the same street): this one
 * lays haze over them, that makes them 60 % lighter and 3 to 4 pinker than they are (CAST). A lit slope lies at 50 to 69 there; in the light of the game a grey of 75 comes out at 55, of 90 at 68, of 105 at 78
 * (paint in bytes), and a tint three times as strong as it was painted: so little of it is left in, or brown roofs are salmon.
 */
const CAST = [0.975, 1.02, 1.005], ownTone = (m) => Math.min(112, Math.max(58, 74 + (m - 122) * 0.6));
const ownShingles = (rgb, k) => { const m = (rgb[0] + rgb[1] + rgb[2]) / 3 || 1, c = softer(rgb.map((v, i) => v * CAST[i]), 0.4), n = (c[0] + c[1] + c[2]) / 3 || 1; return c.map((v) => (v / n) * ownTone(m) * k); };
/** A colour with so much of its distance from grey. */
export const softer = (rgb, share) => { const m = (rgb[0] + rgb[1] + rgb[2]) / 3; return rgb.map((v) => m + (v - m) * share); };

/** Two shades of one roof: how far apart they lie, if each covers a good part of it. */
function shades(cells) {
  const s = Float32Array.from(cells).sort(), n = s.length, sum = new Float64Array(n + 1); s.forEach((v, i) => { sum[i + 1] = sum[i] + v; }); let best = 0, gap = 0;
  for (let k = Math.ceil(n * 0.24); k <= n * 0.76; k++) { const a = sum[k] / k, b = (sum[n] - sum[k]) / (n - k), v = k * (n - k) * (b - a) ** 2; if (v > best) { best = v; gap = b - a; } }
  let all = 0; const mean = sum[n] / n; for (const v of s) all += (v - mean) ** 2;
  return n > 12 && best / n > 0.7 * all ? gap : 0; // two heaps, not one wide one
}

/** ring: metres in the site, R: { x, y, w, d, turn } metres, w along turn. Returns { rgb, light, warm, blue, facets (grey levels between slopes that look different ways), rough } or null where there is no picture. */
export function roofLook(site, { rgb, stride, luma, rough }, holds, ring, R) {
  const { n, cell } = site, c = Math.cos(R.turn), s = Math.sin(R.turn), step = Math.max(cell, Math.min(R.w, R.d) / 26), cols = [[], [], []], half = [[0, 0], [0, 0], [0, 0], [0, 0]], blocks = new Map(); let wild = 0, k = 0;
  const along = R.w >= R.d ? 0 : 1;
  for (let v = -R.d / 2 + 1.2; v < R.d / 2 - 1; v += step) for (let u = -R.w / 2 + 1.2; u < R.w / 2 - 1; u += step) {
    const x = R.x + u * c - v * s, y = R.y + u * s + v * c, i = Math.floor(x / cell), j = Math.floor(y / cell);
    if (i < 0 || j < 0 || i >= n || j >= n || !holds(ring, x, y)) continue;
    const q = j * n + i, o = q * stride; if (stride === 4 && !rgb[o + 3]) continue; // its page has not come: no roof is as green as the lawn that stands for it
    for (let t = 0; t < 3; t++) cols[t].push(rgb[o + t]);
    wild += rough[q]; k++; const cell3 = (j >> 2) * 4096 + (i >> 2), b3 = blocks.get(cell3) ?? blocks.set(cell3, [0, 0]).get(cell3); b3[0] += luma[q]; b3[1]++;
    const a = Math.abs(v) / R.d, b = Math.abs(u) / R.w; if (a > 0.06) { const h = half[v > 0 ? 0 : 1]; h[0] += luma[q]; h[1]++; } if (b > 0.06) { const h = half[u > 0 ? 2 : 3]; h[0] += luma[q]; h[1]++; }
  }
  if (k < 12) return null;
  const mid = cols.map((l) => Float32Array.from(l).sort()[l.length >> 1]), m = (mid[0] + mid[1] + mid[2]) / 3, mean = half.map(([a, b]) => a / Math.max(1, b)), across = Math.abs(mean[0] - mean[1]), ends = Math.abs(mean[2] - mean[3]);
  return { rgb: mid, light: m, warm: (mid[0] - mid[2]) / (3 * m), facets: Math.max(along ? ends : across, 0.75 * shades([...blocks.values()].filter((q) => q[1] > 3).map((q) => q[0] / q[1]))), ends: along ? across : ends, rough: wild / k };
}
