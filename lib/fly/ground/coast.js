/**
 * ONE WORLD GROUND: the coast fitted to the photo (worker-safe, pure).
 *
 * Port of the reference's coast fit (fableflight src/coast.rs). The water comes
 * from OpenFreeMap polygons and the ground from the satellite photo; the two
 * rarely agree to the metre, so near the line the mask's water edge is moved
 * to where the photo shows water.
 *
 * Per tile, on the mask grid: texels well out on the water and well inland
 * (beyond the band, not too far either) train a Gaussian of colour and texture
 * for each side. Texels in the band are classified by the log likelihood
 * ratio, smoothed over 5 x 5 texels, and pulled back toward the polygons the
 * further they are from the line. Each side must stay connected to its main
 * body (a boat is not an island, a dark car park is not a pond). Rivers, and
 * bodies with nothing beyond the band (islets, ponds), keep their polygons. A
 * tile whose two sides the model cannot tell apart keeps its polygons.
 *
 * No three, no DOM: the gate runs the worker's exact code on fixtures.
 */

import { GROUND } from './config.js';

const C = GROUND.mask.coast;
/** How far the line may move (m), and at most this many texels. */
const BAND_M = C.bandM;
const MAX_BAND = C.maxBand;
/** Training texels lie this many texels beyond the band, at most. */
const TRAIN = C.train;
/** Fewest training texels per side. */
const MIN_SAMPLES = C.minSamples;
/** The model must sort at least this share of each side's training texels. */
const MIN_ACC = C.minAcc;
/** Log likelihood ratios are kept within this. */
const LLR_MAX = C.llrMax;

export const COAST = Object.freeze({ BAND_M, MAX_BAND, TRAIN, MIN_SAMPLES, MIN_ACC, LLR_MAX });

/** The band (texels) a mask of `texelM` metre texels may move its line by; under 2 the fit does not run. */
export function coastBand(texelM) {
  return Math.min(MAX_BAND, Math.floor(BAND_M / texelM));
}

const RIVER = 3;
const OCEAN = 1;
const LAKE = 2;

/**
 * Harbour basins, marinas and lagoons mapped as lakes beside the ocean become
 * ocean (4-connected to an ocean texel through lake texels). In place on
 * `kind` (n x n, 0 dry). Returns whether anything changed.
 */
export function harbours(kind, n) {
  const seen = new Uint8Array(n * n);
  const q = new Int32Array(n * n);
  let qh = 0, qt = 0;
  for (let i = 0; i < n * n; i++) if (kind[i] === OCEAN) { seen[i] = 1; q[qt++] = i; }
  if (!qt) return false;
  let moved = false;
  while (qh < qt) {
    const i = q[qh++];
    const x = i % n, y = (i - x) / n;
    const go = (j) => {
      if (!seen[j] && kind[j] === LAKE) {
        seen[j] = 1;
        kind[j] = OCEAN;
        moved = true;
        q[qt++] = j;
      }
    };
    if (x > 0) go(i - 1);
    if (x + 1 < n) go(i + 1);
    if (y > 0) go(i - n);
    if (y + 1 < n) go(i + n);
  }
  return moved;
}

/** Chamfer distance (texels, 1 / sqrt 2) to the nearest texel in `set`. */
function distanceTo(set, n) {
  const D = Math.SQRT2, INF = 1e9;
  const d = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) d[i] = set[i] ? 0 : INF;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + 1);
    if (y > 0) {
      v = Math.min(v, d[i - n] + 1);
      if (x > 0) v = Math.min(v, d[i - n - 1] + D);
      if (x + 1 < n) v = Math.min(v, d[i - n + 1] + D);
    }
    d[i] = v;
  }
  for (let y = n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--) {
    const i = y * n + x;
    let v = d[i];
    if (x + 1 < n) v = Math.min(v, d[i + 1] + 1);
    if (y + 1 < n) {
      v = Math.min(v, d[i + n] + 1);
      if (x + 1 < n) v = Math.min(v, d[i + n + 1] + D);
      if (x > 0) v = Math.min(v, d[i + n - 1] + D);
    }
    d[i] = v;
  }
  return d;
}

/** Breadth-first spread from the queued texels into 4-neighbours that pass(). */
function flood(q, qt, seen, n, pass, step) {
  let qh = 0;
  while (qh < qt) {
    const i = q[qh++];
    const x = i % n, y = (i - x) / n;
    const go = (j) => {
      if (!seen[j] && pass(j)) {
        seen[j] = 1;
        if (step) step(i, j);
        q[qt++] = j;
      }
    };
    if (x > 0) go(i - 1);
    if (x + 1 < n) go(i + 1);
    if (y > 0) go(i - n);
    if (y + 1 < n) go(i + n);
  }
}

/** For each texel of `set`: whether its 4-connected body holds a `deep` texel. */
function hasDeep(set, deep, n) {
  const seen = new Uint8Array(n * n);
  const q = new Int32Array(n * n);
  let qt = 0;
  for (let i = 0; i < n * n; i++) if (set[i] && deep(i)) { seen[i] = 1; q[qt++] = i; }
  flood(q, qt, seen, n, (i) => set[i], null);
  return seen;
}

/**
 * Per mask texel: mean colour (sRGB 0..1) of the photo pixels it covers and the
 * least brightness spread over the four 2 x 2 windows holding it (water is
 * smooth, land textured). Rows of `img` and of the result run the same way.
 */
export function coastFeatures(img, s, n) {
  const col = new Float32Array(n * n * 3);
  const luma = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const y0 = Math.floor((y * s) / n), y1 = Math.min(s, Math.max(Math.floor(((y + 1) * s) / n), y0 + 1));
    for (let x = 0; x < n; x++) {
      const x0 = Math.floor((x * s) / n), x1 = Math.min(s, Math.max(Math.floor(((x + 1) * s) / n), x0 + 1));
      let r = 0, g = 0, b = 0;
      for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
        const o = (py * s + px) * 4;
        r += img[o]; g += img[o + 1]; b += img[o + 2];
      }
      const k = 1 / (255 * (y1 - y0) * (x1 - x0));
      const i = y * n + x;
      col[i * 3] = r * k; col[i * 3 + 1] = g * k; col[i * 3 + 2] = b * k;
      luma[i] = 0.3 * r * k + 0.59 * g * k + 0.11 * b * k;
    }
  }
  const at = (x, y) => luma[Math.max(0, Math.min(n - 1, y)) * n + Math.max(0, Math.min(n - 1, x))];
  const out = new Float32Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = Infinity;
    for (const [ox, oy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
      const a = at(x + ox, y + oy), b = at(x + ox + 1, y + oy), c = at(x + ox, y + oy + 1), d = at(x + ox + 1, y + oy + 1);
      const m = (a + b + c + d) * 0.25;
      v = Math.min(v, ((a - m) ** 2 + (b - m) ** 2 + (c - m) ** 2 + (d - m) ** 2) * 0.25);
    }
    const i = y * n + x;
    out[i * 4] = col[i * 3]; out[i * 4 + 1] = col[i * 3 + 1]; out[i * 4 + 2] = col[i * 3 + 2];
    out[i * 4 + 3] = Math.sqrt(v) * 4;
  }
  return out;
}

/** Inverse and log determinant of a symmetric 4 x 4 (row-major Float64Array(16)), or null. */
function inv4(m) {
  const a = Array.from(m);
  const inv = new Float64Array(16);
  for (let i = 0; i < 4; i++) inv[i * 5] = 1;
  let det = 1;
  for (let c = 0; c < 4; c++) {
    let p = c;
    for (let r = c + 1; r < 4; r++) if (Math.abs(a[r * 4 + c]) > Math.abs(a[p * 4 + c])) p = r;
    if (Math.abs(a[p * 4 + c]) < 1e-30) return null;
    if (p !== c) {
      for (let k = 0; k < 4; k++) {
        [a[c * 4 + k], a[p * 4 + k]] = [a[p * 4 + k], a[c * 4 + k]];
        [inv[c * 4 + k], inv[p * 4 + k]] = [inv[p * 4 + k], inv[c * 4 + k]];
      }
      det = -det;
    }
    const piv = a[c * 4 + c];
    det *= piv;
    for (let k = 0; k < 4; k++) { a[c * 4 + k] /= piv; inv[c * 4 + k] /= piv; }
    for (let r = 0; r < 4; r++) {
      if (r === c) continue;
      const f = a[r * 4 + c];
      if (!f) continue;
      for (let k = 0; k < 4; k++) { a[r * 4 + k] -= f * a[c * 4 + k]; inv[r * 4 + k] -= f * inv[c * 4 + k]; }
    }
  }
  if (!(det > 0) || !Number.isFinite(det)) return null;
  return { inv, logDet: Math.log(det) };
}

/** A Gaussian over the features (full covariance, an 8-bit floor under the spread). */
function gaussFit(feat, idx) {
  const k = 1 / idx.length;
  const mean = [0, 0, 0, 0];
  for (const i of idx) for (let a = 0; a < 4; a++) mean[a] += feat[i * 4 + a] * k;
  const c = new Float64Array(16);
  for (const i of idx) {
    const d = [0, 1, 2, 3].map((a) => feat[i * 4 + a] - mean[a]);
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) c[a * 4 + b] += d[a] * d[b] * k;
  }
  for (let a = 0; a < 4; a++) c[a * 5] += 4e-4;
  const r = inv4(c);
  if (!r) return null;
  return {
    logP(f, o) {
      const d0 = f[o] - mean[0], d1 = f[o + 1] - mean[1], d2 = f[o + 2] - mean[2], d3 = f[o + 3] - mean[3];
      const v = r.inv;
      const q =
        d0 * (v[0] * d0 + v[1] * d1 + v[2] * d2 + v[3] * d3) +
        d1 * (v[4] * d0 + v[5] * d1 + v[6] * d2 + v[7] * d3) +
        d2 * (v[8] * d0 + v[9] * d1 + v[10] * d2 + v[11] * d3) +
        d3 * (v[12] * d0 + v[13] * d1 + v[14] * d2 + v[15] * d3);
      return -0.5 * (q + r.logDet);
    },
  };
}

/**
 * Move the water's edge in (cov, kind) (n x n texels: cov 0..255 coverage,
 * kind 0 dry / 1 ocean / 2 lake / 3 river) to the water in `img` (RGBA, s x s,
 * the same footprint and row order). texelM: metres per mask texel.
 * Returns { moved, reason } (moved: texels whose wet / dry side changed).
 */
export function fitCoast(cov, kind, n, img, s, texelM) {
  const band = coastBand(texelM);
  if (band < 2) return { moved: 0, reason: 'coarse' };
  if (!img || img.length !== s * s * 4) return { moved: 0, reason: 'no-photo' };
  const N = n * n;
  const river = new Uint8Array(N), sea = new Uint8Array(N), land = new Uint8Array(N);
  let anySea = false, anyLand = false;
  for (let i = 0; i < N; i++) {
    const w = cov[i] > 127;
    if (w && kind[i] === RIVER) river[i] = 1;
    else if (w) { sea[i] = 1; anySea = true; }
    else { land[i] = 1; anyLand = true; }
  }
  if (!anySea || !anyLand) return { moved: 0, reason: 'one-side' };
  const dSea = distanceTo(sea, n), dLand = distanceTo(land, n);
  const depth = (i) => (sea[i] ? dLand[i] : dSea[i]);
  const feat = coastFeatures(img, s, n);
  const ws = [], ls = [];
  for (let i = 0; i < N; i++) {
    const d = depth(i);
    if (d > band + 1 && d <= band + 1 + TRAIN) {
      if (sea[i]) ws.push(i);
      else if (land[i]) ls.push(i);
    }
  }
  if (ws.length < MIN_SAMPLES || ls.length < MIN_SAMPLES) return { moved: 0, reason: 'few-samples' };
  const gw = gaussFit(feat, ws), gl = gaussFit(feat, ls);
  if (!gw || !gl) return { moved: 0, reason: 'singular' };
  const llr = (i) => Math.max(-LLR_MAX, Math.min(LLR_MAX, gw.logP(feat, i * 4) - gl.logP(feat, i * 4)));
  let okW = 0, okL = 0;
  for (const i of ws) if (llr(i) > 0) okW++;
  for (const i of ls) if (llr(i) <= 0) okL++;
  if (okW / ws.length < MIN_ACC || okL / ls.length < MIN_ACC) return { moved: 0, reason: 'cannot-tell' };

  const deepSea = hasDeep(sea, (i) => depth(i) > band, n);
  const deepLand = hasDeep(land, (i) => depth(i) > band, n);
  const movable = new Uint8Array(N);
  for (let i = 0; i < N; i++) movable[i] = !river[i] && depth(i) <= band && (sea[i] ? deepSea[i] : deepLand[i]) ? 1 : 0;

  const raw = new Float32Array(N);
  for (let i = 0; i < N; i++) raw[i] = movable[i] ? llr(i) : sea[i] ? LLR_MAX : land[i] ? -LLR_MAX : 0;
  const score = new Float32Array(N);
  const W3 = [3, 2, 1];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    if (!movable[i]) continue;
    let sm = 0, c = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
      const w = W3[Math.max(Math.abs(dx), Math.abs(dy))];
      sm += raw[yy * n + xx] * w;
      c += w;
    }
    const side = sea[i] ? 1 : -1;
    score[i] = sm / c + side * (0.4 + (2.5 * Math.max(0, depth(i) - 1)) / band);
  }
  const wantWet = (i) => (movable[i] ? score[i] > 0 : !!sea[i]);

  const newKind = new Uint8Array(N);
  const reached = new Uint8Array(N);
  const q = new Int32Array(N);
  let qt = 0;
  for (let i = 0; i < N; i++) if (sea[i] && wantWet(i)) { reached[i] = 1; newKind[i] = kind[i]; q[qt++] = i; }
  flood(q, qt, reached, n, (i) => movable[i] && !sea[i] && wantWet(i), (from, to) => { newKind[to] = newKind[from]; });
  const dry = new Uint8Array(N);
  qt = 0;
  for (let i = 0; i < N; i++) if (land[i] && !river[i] && !reached[i]) { dry[i] = 1; q[qt++] = i; }
  flood(q, qt, dry, n, (i) => movable[i] && sea[i] && !wantWet(i), null);

  let moved = 0;
  for (let i = 0; i < N; i++) {
    if (!movable[i]) continue;
    const w = sea[i] ? !dry[i] : !!reached[i];
    const soft = 1 / (1 + Math.exp(-score[i]));
    const r = w ? Math.max(soft, 0.55) : Math.min(soft, 0.45);
    cov[i] = Math.round(r * 255);
    if (w && !sea[i]) kind[i] = newKind[i] || OCEAN;
    else if (!w && sea[i]) kind[i] = 0;
    if (w !== !!sea[i]) moved++;
  }
  return { moved, reason: 'fit' };
}
