/**
 * Paints the ground of every airport: node art/finish/airports/bake-ground.mjs [preview.jpg]
 *
 * Five layers of 1024 x 1024, tiling, four plain channels each (lib/fly/finish/airports/sheet-shader.js reads them):
 *   asphalt  4 m    rg slope, b tone (.5 = 1), a height
 *   concrete 4 m    the same, brushed along v
 *   macro    64 m   r metres to the nearest sealed crack (0 to 1), g patches (.5 = none), b mottling, a stains
 *   turf     4 m    rg slope, b tone, a height
 *   rubber   128 m along v, 16 m along u:  r streaks, g fine streaks, b scuffs, a blotches
 * Everything comes from the seeded noise below; nothing is photographed or downloaded.
 */
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { packTextures } from '../../../scripts/finish/pack-textures.mjs';

const N = 1024, HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../../..'), WORK = path.join(HERE, '.work');
let state = 1;
const seed = (s) => { state = s >>> 0; };
const rnd = () => { state = (state + 0x6d2b79f5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const field = () => new Float32Array(N * N);

/** Tiling gradient noise with cu x cv cells, about -1 to 1. */
function noise(cu, cv, s) {
  seed(s);
  const g = Float32Array.from({ length: cu * cv }, () => rnd() * Math.PI * 2), out = field();
  for (let y = 0; y < N; y++) {
    const v = (y / N) * cv, j = Math.floor(v), b = v - j, wb = b * b * b * (b * (b * 6 - 15) + 10);
    for (let x = 0; x < N; x++) {
      const u = (x / N) * cu, i = Math.floor(u), a = u - i, wa = a * a * a * (a * (a * 6 - 15) + 10);
      const at = (p, q) => { const t = g[((j + q) % cv) * cu + ((i + p) % cu)]; return Math.cos(t) * (a - p) + Math.sin(t) * (b - q); };
      out[y * N + x] = 1.5 * ((at(0, 0) * (1 - wa) + at(1, 0) * wa) * (1 - wb) + (at(0, 1) * (1 - wa) + at(1, 1) * wa) * wb);
    }
  }
  return out;
}
function fbm(cu, cv, octaves, s, gain = 0.5) {
  const out = field();
  for (let o = 0, w = 1; o < octaves; o++, w *= gain) { const n = noise(cu << o, cv << o, s + o * 17); for (let i = 0; i < out.length; i++) out[i] += w * n[i]; }
  return out;
}
/** Tiling cells: distance to the nearest of c x c scattered points, in cells, and that point's own number. */
function stones(c, s, jitter = 0.9) {
  seed(s);
  const p = Float32Array.from({ length: c * c * 3 }, rnd), dist = field(), id = field();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x / N) * c, v = (y / N) * c, i = Math.floor(u), j = Math.floor(v);
    let d = 9, best = 0;
    for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) {
      const k = (((j + q + c) % c) * c + ((i + r + c) % c)) * 3, dx = i + r + 0.5 + (p[k] - 0.5) * jitter - u, dy = j + q + 0.5 + (p[k + 1] - 0.5) * jitter - v, t = Math.hypot(dx, dy) * (0.8 + 0.4 * p[k + 2]);
      if (t < d) { d = t; best = p[k + 2]; }
    }
    dist[y * N + x] = d; id[y * N + x] = best;
  }
  return { dist, id };
}
/** Slope of a height in steps a pixel, as two channels. */
function slope(h, strength) {
  const x = field(), y = field();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const at = (a, b) => h[((j + b + N) % N) * N + ((i + a + N) % N)];
    x[j * N + i] = clamp(0.5 + (at(1, 0) - at(-1, 0)) * strength);
    y[j * N + i] = clamp(0.5 + (at(0, 1) - at(0, -1)) * strength);
  }
  return [x, y];
}

function asphalt() {
  const big = stones(150, 11), fine = stones(330, 12), low = fbm(3, 3, 4, 13), grit = noise(512, 512, 14), h = field(), tone = field();
  for (let i = 0; i < h.length; i++) {
    const a = smooth(0.62, 0.18, big.dist[i]), b = smooth(0.6, 0.2, fine.dist[i]), show = big.id[i] > 0.42 ? 1 : 0.35;
    h[i] = 0.55 * a * show + 0.28 * b + 0.1 * grit[i] + 0.12 * low[i];
    const stone = 0.62 + 0.95 * ((big.id[i] * 7.3) % 1) ** 1.6;
    tone[i] = 0.5 * (0.8 + 0.42 * a * show * (stone - 0.75) + 0.16 * b * ((fine.id[i] * 5.1) % 1) + 0.1 * low[i] + 0.05 * grit[i]);
  }
  return [...slope(h, 0.55), tone, h.map((v) => clamp(0.15 + v * 0.8))];
}
function concrete() {
  const low = fbm(3, 3, 5, 21, 0.55), cloud = fbm(7, 5, 3, 22), brush = noise(18, 420, 23), brush2 = noise(40, 700, 24), pits = stones(90, 25, 1), sand = noise(512, 512, 26), h = field(), tone = field();
  for (let i = 0; i < h.length; i++) {
    const pit = pits.id[i] > 0.72 ? smooth(0.22, 0.08, pits.dist[i]) : 0, comb = 0.6 * brush[i] + 0.4 * brush2[i];
    h[i] = 0.5 + 0.2 * comb + 0.12 * sand[i] - 0.55 * pit + 0.08 * low[i];
    tone[i] = 0.5 * (1 + 0.09 * low[i] + 0.05 * cloud[i] + 0.045 * comb + 0.05 * sand[i] - 0.35 * pit);
  }
  return [...slope(h, 0.4), tone, h];
}
function turf() {
  const blades = field(), tone = field(), h = field(), clump = fbm(9, 9, 3, 31), low = fbm(3, 3, 3, 32), soil = noise(256, 256, 33);
  // Blades: short strokes, each with its own tone and lean, later ones over earlier ones.
  seed(34);
  for (let n = 0; n < 62000; n++) {
    const x = rnd() * N, y = rnd() * N, a = rnd() * Math.PI * 2, l = 6 + rnd() * 13, w = 0.7 + rnd() * 0.8, t = 0.55 + rnd() * 0.75, top = 0.35 + rnd() * 0.65;
    for (let s = 0; s < l; s += 0.6) for (let q = -w; q <= w; q += 0.6) {
      const px = (Math.round(x + Math.cos(a) * s - Math.sin(a) * q) + N * 2) % N, py = (Math.round(y + Math.sin(a) * s + Math.cos(a) * q) + N * 2) % N, k = py * N + px, z = top * (0.45 + (0.55 * s) / l) * (1 - 0.35 * Math.abs(q / w));
      if (z > blades[k]) { blades[k] = z; tone[k] = t * (0.62 + (0.5 * s) / l); }
    }
  }
  for (let i = 0; i < h.length; i++) {
    h[i] = blades[i] * (0.8 + 0.3 * clump[i]);
    tone[i] = 0.5 * clamp((blades[i] ? tone[i] : 0.34 + 0.12 * soil[i]) * (1 + 0.16 * clump[i] + 0.1 * low[i]), 0, 2);
  }
  return [...slope(h, 0.42), tone, h.map((v) => clamp(v))];
}
function macro() {
  // Sealed cracks: along the lane seams, across every so often, and wandering ones. Stored as a distance, so they stay sharp.
  const near = field().fill(1), px = N / 64, patch = field().fill(0.5), stain = field();
  const dab = (x, y) => { const r = Math.ceil(px * 1.05); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const X = Math.round(x) + a, Y = Math.round(y) + b, k = (((Y % N) + N) % N) * N + (((X % N) + N) % N), d = Math.hypot(X - x, Y - y) / px; if (d < near[k]) near[k] = d; } };
  seed(41);
  const wander = (x, y, a, length, bend) => { const way = a; let da = 0; for (let s = 0; s < length * px; s += 0.7) { dab(x, y); da = da * 0.94 + (rnd() - 0.5) * bend; a += da + (way - a) * 0.03; x += Math.cos(a) * 0.7; y += Math.sin(a) * 0.7; if (length > 3 && rnd() < 0.0016) wander(x, y, a + (rnd() < 0.5 ? 1 : -1) * (0.5 + rnd()), length * 0.35, bend); } };
  for (const x of [0, 7.5, 15.2, 22.8, 30.4, 38, 45.7, 53.4]) for (let y = 0; y < 64; ) { const l = 5 + rnd() * 24; if (rnd() < 0.3) wander(x * px, y * px, Math.PI / 2, l, 0.02); y += l + 1; }
  for (let n = 0; n < 3; n++) wander(rnd() * N, rnd() * N, rnd() < 0.7 ? (rnd() - 0.5) * 0.2 : rnd() * 6, 6 + rnd() * 18, 0.06);
  for (let n = 0; n < 7; n++) { // patches laid later: square, along the lanes
    const w = Math.round((2 + rnd() * 5) * px), l = Math.round((3 + rnd() * 16) * px), x = Math.floor(rnd() * N), y = Math.floor(rnd() * N), t = 0.5 + (rnd() < 0.68 ? -1 : 1) * (0.12 + rnd() * 0.3);
    for (let b = 0; b < l; b++) for (let a = 0; a < w; a++) { const k = ((y + b) % N) * N + ((x + a) % N), rim = Math.min(a, b, w - 1 - a, l - 1 - b); patch[k] = t; if (rim < 1.5) near[k] = Math.min(near[k], 0.03 + rim / px); }
  }
  for (let n = 0; n < 70; n++) { // drips and spills
    const x = rnd() * N, y = rnd() * N, r = (0.15 + rnd() ** 3 * 1.6) * px, deep = 0.3 + rnd() * 0.7, sq = 0.5 + rnd() * 0.5, a = rnd() * 3;
    for (let b = -Math.ceil(r * 2); b <= r * 2; b++) for (let c = -Math.ceil(r * 2); c <= r * 2; c++) { const u = c * Math.cos(a) + b * Math.sin(a), v = (-c * Math.sin(a) + b * Math.cos(a)) / sq, k = ((Math.round(y) + b + N * 4) % N) * N + ((Math.round(x) + c + N * 4) % N); stain[k] = Math.max(stain[k], deep * smooth(1, 0.2, Math.hypot(u, v) / r)); }
  }
  const low = fbm(4, 4, 6, 42, 0.58), rag = noise(64, 64, 43);
  return [near, patch, low.map((v) => clamp(0.5 + 0.4 * v)), stain.map((v, i) => clamp(v * (0.85 + 0.6 * rag[i])))];
}
function rubber() {
  // Tyre marks: many touchdowns, each a few thin streaks of 8 to 50 m.
  const streak = field(), fine = noise(256, 6, 51), blot = fbm(6, 3, 4, 53), scuff = field(), U = N / 16, V = N / 128;
  seed(52);
  for (let n = 0; n < 900; n++) {
    const u = rnd() * N, v = rnd() * N, l = (8 + rnd() ** 2 * 45) * V, w = (0.12 + rnd() * 0.22) * U, t = 0.12 + rnd() * 0.3, lean = (rnd() - 0.5) * 0.12;
    for (let s = 0; s < l; s++) { const fade = smooth(0, 0.06, s / l) * smooth(1, 0.55, s / l); for (let a = -Math.ceil(w); a <= w; a++) { const k = ((Math.round(v + s) + N) % N) * N + ((Math.round(u + a + lean * s) + N * 2) % N), e = smooth(w, w * 0.6, Math.abs(a)); streak[k] = 1 - (1 - streak[k]) * (1 - t * fade * e); } }
  }
  for (let n = 0; n < 60; n++) { const u = rnd() * N, v = rnd() * N, l = (3 + rnd() * 12) * V, w = 0.2 * U, a0 = (rnd() - 0.5) * 1.6; for (let s = 0; s < l; s++) for (let a = -w; a <= w; a++) { const k = ((Math.round(v + s) + N) % N) * N + ((Math.round(u + a + a0 * s * (U / V) * 0.1) + N * 4) % N); scuff[k] = Math.max(scuff[k], 0.7 * smooth(w, 0, Math.abs(a))); } }
  return [streak, fine.map((v) => clamp(0.5 + 0.5 * v)), scuff, blot.map((v) => clamp(0.5 + 0.45 * v))];
}

const layers = { asphalt: asphalt(), concrete: concrete(), macro: macro(), turf: turf(), rubber: rubber() };
rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });
for (const [name, planes] of Object.entries(layers)) for (const [c, plane] of planes.entries()) {
  await sharp(Buffer.from(plane.map((v) => Math.round(255 * clamp(v)))), { raw: { width: N, height: N, channels: 1 } }).png().toFile(path.join(WORK, `${name}-${'rgba'[c]}.png`));
}
if (process.argv[2]) {
  const grey = await Promise.all(Object.keys(layers).flatMap((name) => ['r', 'b', 'a'].map((c) => sharp(path.join(WORK, `${name}-${c}.png`)).resize(230).png().toBuffer())));
  await sharp({ create: { width: 5 * 234, height: 3 * 234, channels: 3, background: '#224' } }).composite(grey.map((input, i) => ({ input, left: Math.floor(i / 3) * 234, top: (i % 3) * 234 }))).jpeg({ quality: 88 }).toFile(process.argv[2]);
}
const packed = await packTextures({ root: ROOT, out: 'public/finish/airports/ground', maps: { ground: { kind: 'data', raw: true, size: N, quality: 80 } }, layers: Object.keys(layers).map((name) => ({ name, ground: Object.fromEntries(['r', 'g', 'b', 'a'].map((c) => [c, `${name}-${c}.png`])) })) }, WORK);
rmSync(WORK, { recursive: true, force: true });
console.log(JSON.stringify(packed).slice(0, 200));
