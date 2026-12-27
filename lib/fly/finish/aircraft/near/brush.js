import SHEET from './sheet.json' with { type: 'json' };

/**
 * A sheet of paint and the brushes for it: colour, how open or glassy a spot is, gloss, bare metal, and height in
 * millimetres, from which the normals come at the end. Every tile knows how many of its texels make a metre, so all
 * brushes work in metres. No three.js here: this runs in coat.worker.js, and in node for the check.
 */
export const { wide: WIDE, high: HIGH, edge: EDGE, tiles: TILES } = SHEET;
const SLOPE = SHEET.slope; // the steepest it knows, metres a metre

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, k) => a + (b - a) * k;
export const chance = (seed) => () => { let t = (seed = (seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Paint as the picture wants it: white keeps its shading only up to about .6 (traffic-surface.js, fleetPaint). In: 0..255 sRGB, out: the same. */
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export function paint([r, g, b]) {
  const c = [r, g, b].map((v) => toLinear(v / 255)), l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  const k = (1 - 0.36 * step(0.42, 0.92, l)) * (l < 0.055 ? 0.055 / Math.max(l, 0.006) : 1);
  return c.map((v) => 255 * toSrgb(Math.min(1, v * k)));
}
export const linear = (...c) => c.map((v) => 255 * toSrgb(v));

// Noise that tiles every 256 steps: three octaves of soft values, 0..1 round .5.
const N = 256, CLOUD = new Float32Array(N * N);
{
  const rand = chance(20261225);
  for (const [size, weight] of [[8, 0.5], [4, 0.3], [2, 0.2]]) {
    const n = N / size, grid = Float32Array.from({ length: n * n }, rand);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / size, v = y / size, i = Math.floor(u), j = Math.floor(v), a = step(0, 1, u - i), b = step(0, 1, v - j), at = (p, q) => grid[(q % n) * n + (p % n)];
      CLOUD[y * N + x] += weight * mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b);
    }
  }
  for (let i = 0; i < N * N; i++) CLOUD[i] = clamp((CLOUD[i] - 0.5) * 1.6 + 0.5);
}
/** One bump is about eight units wide. */
export function cloud(x, y) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, i0 = i & 255, i1 = (i + 1) & 255, j0 = (j & 255) << 8, j1 = ((j + 1) & 255) << 8;
  const p = CLOUD[j0 + i0], q = CLOUD[j1 + i0];
  return mix(p + (CLOUD[j0 + i1] - p) * a, q + (CLOUD[j1 + i1] - q) * a, b);
}

/** Distance to a box with round corners, below zero inside. */
export const box = (x, y, a, b, r) => { const p = Math.abs(x) - a + r, q = Math.abs(y) - b + r; return Math.hypot(Math.max(p, 0), Math.max(q, 0)) + Math.min(Math.max(p, q), 0) - r; };

/**
 * One tile: across it runs x in metres from x0 (kx texels a metre), down it v from 0 to 1, whose length in metres may
 * change along x (long(x): of a girth or a chord). way: -1 where "up" on the body runs against v.
 */
export class Tile {
  constructor(sheet, name, x0, x1, long) {
    const [x, y, w, h] = TILES[name];
    this.sheet = sheet; this.name = name; this.left = x + EDGE * (name !== 'hull'); this.top = y + EDGE; this.w = w - 2 * EDGE * (name !== 'hull'); this.h = h - 2 * EDGE;
    this.x0 = x0; this.kx = this.w / (x1 - x0); this.long = long; this.wrap = name === 'hull' || name === 'nacelle' || name === 'track' || name === 'belly';
  }
  x(i) { return this.x0 + (i + 0.5) / this.kx; }
  v(j) { return (j + 0.5) / this.h; }
  ky(x) { return this.h / Math.max(0.05, this.long(x)); }
  at(i, j) { return (this.top + (this.wrap ? ((j % this.h) + this.h) % this.h : j)) * WIDE + this.left + i; }

  /** fn(texel, x, v, i, j) for every texel. */
  every(fn) { for (let j = 0; j < this.h; j++) for (let i = 0, o = this.at(0, j); i < this.w; i++) fn(o + i, this.x(i), this.v(j), i, j); }

  /** fn(texel, dx, dy, texels a metre) for all within a, b metres of a point; dy in the sense of v. */
  round(x, v, a, b, fn) {
    const ky = this.ky(x), c = (x - this.x0) * this.kx - 0.5, r = v * this.h - 0.5, k = Math.min(this.kx, ky);
    for (let j = Math.ceil(r - b * ky); j <= r + b * ky; j++) {
      if (!this.wrap && (j < 0 || j >= this.h)) continue;
      const o = this.at(0, j), dy = (j - r) / ky;
      for (let i = Math.max(0, Math.ceil(c - a * this.kx)), to = Math.min(this.w - 1, c + a * this.kx); i <= to; i++) fn(o + i, (i - c) / this.kx, dy, k);
    }
  }

  /** A joint along x at v (a number or a function of x). o: wide m, ink 0..1, deep mm, lap mm (the lower plate lies under the upper one). */
  seam(x0, x1, v, o) {
    for (let i = Math.max(0, Math.round((x0 - this.x0) * this.kx)), to = Math.min(this.w - 1, (x1 - this.x0) * this.kx); i <= to; i++) {
      const x = this.x(i), ky = this.ky(x), r = (typeof v === 'function' ? v(x) : v) * this.h - 0.5, reach = Math.ceil((o.lap ? 0.09 : 0.03) * ky) + 1;
      for (let j = Math.floor(r) - reach; j <= r + reach + 1; j++) if (this.wrap || (j >= 0 && j < this.h)) this.sheet.line(this.at(i, j), (j - r) / ky, ky, o);
    }
  }
  /** A joint across x, from v0 to v1. */
  rib(x, v0, v1, o) {
    const at = typeof x === 'function' ? x : () => x, reach = Math.ceil((o.lap ? 0.09 : 0.03) * this.kx) + 1;
    for (let j = Math.round(v0 * this.h); j < v1 * this.h; j++) {
      const c = (at(this.v(j)) - this.x0) * this.kx - 0.5, row = this.at(0, j);
      for (let i = Math.max(0, Math.floor(c) - reach); i <= Math.min(this.w - 1, c + reach + 1); i++) this.sheet.line(row + i, (i - c) / this.kx, this.kx, o);
    }
  }
  /** The outline of a door or a hatch. */
  frame(x, v, a, b, r, o) { this.round(x, v, a + 0.12, b + 0.12, (t, dx, dy, k) => this.sheet.line(t, box(dx, dy, a, b, r), k, o)); }

  /**
   * What the air draws along the skin: a streak that begins at a point, `go` metres long (below zero: the other way), widening
   * from `a` to `b` metres, `k` strong. rain: runs down v instead of along x.
   */
  streak(x, v, go, a, b, k, color, seed, rain = false) {
    const l = Math.abs(go), sg = Math.sign(go), across = b * 1.6;
    this.round(rain ? x : x + go / 2, rain ? v + (go / 2) / Math.max(0.05, this.long(x)) : v, rain ? across : l / 2, rain ? l / 2 : across, (t, dx, dy) => {
      const u = (rain ? dy : dx) * sg / l + 0.5, d = rain ? dx : dy, w = a + (b - a) * u;
      const s = Math.exp(-2.6 * u) * Math.exp(-(d * d) / (w * w)) * step(0, 0.03, u) * step(1, 0.7, u) * (0.45 + 1.1 * cloud(d * 90 + seed * 57, u * 9 + seed * 13));
      if (s > 0.004) this.sheet.dirt(t, k * s, color);
    });
  }

  /** The margin repeats the edge, or on a closed tile the other side. */
  close() {
    const { col, gloss, metal, high } = this.sheet, copy = (to, from) => { for (let c = 0; c < 4; c++) col[to * 4 + c] = col[from * 4 + c]; gloss[to] = gloss[from]; metal[to] = metal[from]; high[to] = high[from]; };
    for (let e = 1; e <= EDGE; e++) for (let i = 0; i < this.w; i++) { copy(this.left + i + (this.top - e) * WIDE, this.at(i, this.wrap ? this.h - e : 0)); copy(this.left + i + (this.top + this.h - 1 + e) * WIDE, this.at(i, this.wrap ? e - 1 : this.h - 1)); }
    if (this.left % WIDE) for (let j = -EDGE; j < this.h + EDGE; j++) { const row = (this.top + j) * WIDE + this.left; for (let e = 1; e <= EDGE; e++) { copy(row - e, row); copy(row + this.w - 1 + e, row + this.w - 1); } }
  }
}

export class Sheet {
  constructor() {
    const n = WIDE * HIGH;
    this.col = new Uint8ClampedArray(n * 4); this.gloss = new Uint8ClampedArray(n); this.metal = new Uint8ClampedArray(n); this.high = new Float32Array(n); // gloss: roughness, 0..255
  }
  lay(t, [r, g, b], rough, metal = 0) { const i = t * 4; this.col[i] = r; this.col[i + 1] = g; this.col[i + 2] = b; this.col[i + 3] = 255; this.gloss[t] = rough * 255; this.metal[t] = metal * 255; }
  tint(t, [r, g, b], k) { const c = this.col, i = t * 4; c[i] += (r - c[i]) * k; c[i + 1] += (g - c[i + 1]) * k; c[i + 2] += (b - c[i + 2]) * k; }
  dark(t, k) { const c = this.col, i = t * 4; c[i] *= k; c[i + 1] *= k; c[i + 2] *= k; }
  dirt(t, k, color) { this.tint(t, color, Math.min(0.85, k)); this.gloss[t] += (150 - this.gloss[t]) * Math.min(1, k * 0.9); }
  /** Something else on the skin: k of it covers what was there. */
  put(t, color, k, rough, metal = 0) { if (k <= 0) return; this.tint(t, color, k); this.gloss[t] += (rough * 255 - this.gloss[t]) * k; this.metal[t] += (metal * 255 - this.metal[t]) * k; }
  line(t, d, k, { wide = 0.004, ink = 0.5, deep = 0, lap = 0, color = null }) {
    const c = clamp((wide / 2 - Math.abs(d)) * k + 0.5, 0, Math.min(1, wide * k)) * ink;
    if (c > 0) { if (color) this.tint(t, color, c); else this.dark(t, 1 - c); }
    if (deep) this.high[t] -= deep * clamp((wide / 2 - Math.abs(d)) * k + 1);
    if (lap && d > -0.5 / k) this.high[t] += lap * Math.exp(-Math.max(0, d) / 0.03);
  }
  /** Colour with its share of paint, and slopes, roughness and metal, as the card takes them. Slopes by the root: near zero they need fine steps. */
  bake(tiles) {
    const n = WIDE * HIGH, skin = new Uint8Array(n * 4), { high, gloss, metal } = this, code = (s) => 127.5 + 127.5 * (s < 0 ? -Math.sqrt(Math.min(1, -s)) : Math.sqrt(Math.min(1, s)));
    for (let t = 0, k = 0; t < n; t++, k += 4) { skin[k] = skin[k + 1] = 128; skin[k + 2] = gloss[t]; skin[k + 3] = metal[t]; }
    for (const tile of tiles) {
      const kx = tile.kx / 2000 / SLOPE, ky = Float32Array.from({ length: tile.w }, (_, i) => tile.ky(tile.x(i)) / 2000 / SLOPE); // mm of height over two texels
      for (let j = 0; j < tile.h; j++) for (let i = 0, t = tile.at(0, j), k = t * 4; i < tile.w; i++, t++, k += 4) { skin[k] = code((high[t + 1] - high[t - 1]) * kx); skin[k + 1] = code((high[t + WIDE] - high[t - WIDE]) * ky[i]); }
    }
    return { coat: new Uint8Array(this.col.buffer), skin };
  }
}
