/**
 * NATURE, in the vector worker: what the land itself says about where a tree
 * stands. From heights: a ravine or a ridge, and which way the slope looks.
 * From the photo of the ground: where the dark, bluish crowns are, which are
 * the conifers whatever the season of the picture.
 */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

/** Mean over a square of 2r + 1 cells, clamped at the rim. */
export function blur(src, n, r) {
  const mid = new Float32Array(n * n), out = new Float32Array(n * n), w = 2 * r + 1, at = (i) => clamp(i, 0, n - 1);
  for (let y = 0; y < n; y++) { let s = 0; for (let i = -r; i <= r; i++) s += src[y * n + at(i)]; for (let x = 0; x < n; x++) { mid[y * n + x] = s / w; s += src[y * n + at(x + r + 1)] - src[y * n + at(x - r)]; } }
  for (let x = 0; x < n; x++) { let s = 0; for (let i = -r; i <= r; i++) s += mid[at(i) * n + x]; for (let y = 0; y < n; y++) { out[y * n + x] = s / w; s += mid[at(y + r + 1) * n + x] - mid[at(y - r) * n + x]; } }
  return out;
}

/** Cells the terrain had no vertex in take the mean of their neighbours, ring by ring. */
function fill(h, n) {
  for (let pass = 0; pass < n; pass++) {
    let holes = 0; const next = h.slice();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!Number.isFinite(h[y * n + x])) {
      let s = 0, c = 0; for (let j = Math.max(0, y - 1); j <= Math.min(n - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(n - 1, x + 1); i++) { const v = h[j * n + i]; if (Number.isFinite(v)) { s += v; c++; } }
      if (c) next[y * n + x] = s / c; else holes++;
    }
    h = next; if (!holes) return h;
  }
  return null;
}

/**
 * relief: n x n heights of the drawn terrain over the tile, NaN where it had no vertex; sizeM: the tile's width.
 * Returns { n, h, wet, cool }: wet 1 in a ravine, -1 on a ridge; cool 1 on a slope that looks away from the sun.
 */
export function shapeOf(relief, sizeM, lat) {
  const n = relief && Math.sqrt(relief.length), h = n ? fill(relief, n) : null; if (!h) return null;
  const cell = sizeM / n, wide = blur(blur(h, n, Math.max(1, Math.round(150 / cell))), n, Math.max(1, Math.round(110 / cell))), wet = new Float32Array(n * n), cool = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, rise = (h[Math.min(n - 1, y + 1) * n + x] - h[Math.max(0, y - 1) * n + x]) / (2 * cell);
    wet[i] = Math.tanh((wide[i] - h[i]) / 13); cool[i] = clamp(rise * (lat < 0 ? -2.4 : 2.4), -1, 1);
  }
  return { n, h, wet, cool };
}

/** rgb: the 128 px photo of the tile; tree(i): is there tree cover at that pixel? How much like a conifer it looks, in standard deviations, softened. */
export function needlesIn(rgb, tree) {
  const n = Math.sqrt(rgb.length / 3), dark = new Float32Array(n * n), blue = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const r = LIN[rgb[i * 3]] + 0.004, g = LIN[rgb[i * 3 + 1]] + 0.004, b = LIN[rgb[i * 3 + 2]] + 0.004;
    dark[i] = -Math.log(0.2126 * r + 0.7152 * g + 0.0722 * b); blue[i] = Math.log(b / g) * 0.6 + Math.log(g / r) * 0.8;
  }
  const norm = (a) => {
    let c = 0, m = 0, v = 0; for (let i = 0; i < a.length; i++) if (tree(i)) { c++; m += a[i]; }
    if (c < 40) return 0; m /= c; for (let i = 0; i < a.length; i++) if (tree(i)) v += (a[i] - m) ** 2;
    const s = Math.sqrt(v / c); for (let i = 0; i < a.length; i++) a[i] = clamp((a[i] - m) / Math.max(s, 0.05), -2.5, 2.5);
    return s;
  };
  // One even wood has nothing to say: its noise must not become a pattern.
  const strong = clamp((norm(dark) - 0.10) / 0.18, 0, 1); norm(blue);
  for (let i = 0; i < dark.length; i++) dark[i] = (dark[i] * 0.7 + blue[i] * 0.45) * strong;
  return blur(dark, n, 1);
}
