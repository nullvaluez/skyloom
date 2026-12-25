/**
 * What the photograph says about the roof of a mapped building: its colour, and
 * whether it is a deck or has slopes. Slopes that look different ways are lit
 * differently, and shingles are never white. Pure.
 */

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
