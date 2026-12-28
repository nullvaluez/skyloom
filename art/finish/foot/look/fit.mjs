/**
 * Fits the closed formula of the light in the wing (lib/fly/finish/foot/kit/cloth-glsl.js, LOOK) to the path tracer's pictures of wing.py. The formula stands
 * here once more in plain JS, with free numbers; places of the lower skin that the pictures show are compared in linear light, on a scale of stops. Pictures and films must be of one flight: fly (films.mjs), draw (wing.py), then fit.
 *
 *   node art/finish/foot/look/fit.mjs [rounds]        prints the numbers, their loss, and writes scripts/finish/fixtures/kit-light.json for verify-kit-look.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { CHORD, COLS, HALF, LIP, LOW, PORTS, ROWS, TAIL, TOP, at, section } from '../../../../lib/fly/finish/foot/kit/pattern.js';
import { curveAt } from '../../../../lib/fly/finish/foot/kit/wing.js';

const work = new URL('../work/', import.meta.url), W = 720, H = 480, LOOK_UP = 82, LENS = 66, ARC = 52 * Math.PI / 180;
const { nylon: NYLON, ramp: RAMP } = JSON.parse(readFileSync(new URL('dyes.json', work))), LIGHT = JSON.parse(readFileSync(new URL('look/light.json', work))), NAMES = Object.keys(LIGHT);
const npy = (f) => { const b = readFileSync(new URL(f, work)), n = b.readUInt16LE(8); return new Float32Array(b.buffer.slice(b.byteOffset + 10 + n, b.byteOffset + b.length)); };
const X = (() => { const b = readFileSync(new URL('films.f32', work)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + COLS * ROWS * 12)); })();
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };

// ---- the places: the lower skin (and the upper one before it), drawn as the vertex program hangs it ----
const SKINS = [{ rows: [...TOP.keys()], places: TOP }, { rows: [...LOW.keys()].map((i) => LIP + i).concat(TAIL), places: [...LOW, 1] }];
function point(low, h, f, v, what = 'place') {
  const c = curveAt(SKINS[low], v), w = what === 'across' ? [4 * f - 3, 4 - 8 * f, 4 * f - 1] : [(1 - f) * (1 - 2 * f), 4 * f * (1 - f), f * (2 * f - 1)], along = what === 'along' ? c.slope : c.weight, p = [0, 0, 0];
  c.rows.forEach((r, j) => w.forEach((k, i) => { const o = at(2 * h + i, r) * 3; for (let a = 0; a < 3; a++) p[a] += X[o + a] * k * along[j]; }));
  return p;
}
const e = LOOK_UP * Math.PI / 180, ahead = [0, Math.sin(e), -Math.cos(e)], up = cross([1, 0, 0], ahead), EYE = [0, 0.09 + 0.115 * Math.sin(e) + 0.11 * Math.cos(e), -(0.115 * Math.cos(e) - 0.11 * Math.sin(e))], px = H / 2 / Math.tan((LENS * Math.PI) / 360);
const put = (p) => { const d = add(p, EYE, -1), q = dot(d, ahead); return [W / 2 + (d[0] * px) / q, H / 2 - (dot(d, up) * px) / q, q]; };
const depth = new Float32Array(W * H).fill(1e9), who = new Array(W * H).fill(null), NU = 12, NV = 48;
for (const low of [0, 1]) for (let h = 0; h < 18; h++) {
  const v0 = SKINS[low].places[0], g = Array.from({ length: (NU + 1) * (NV + 1) }, (_, n) => { const f = (n % (NU + 1)) / NU, v = v0 + (1 - v0) * (Math.floor(n / (NU + 1)) / NV); return [f, v, ...put(point(low, h, f, v))]; });
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const q = j * (NU + 1) + i; for (const [a, b, c] of [[g[q], g[q + 1], g[q + NU + 2]], [g[q], g[q + NU + 2], g[q + NU + 1]]]) {
    const den = (b[3] - c[3]) * (a[2] - c[2]) + (c[2] - b[2]) * (a[3] - c[3]); if (Math.abs(den) < 1e-9) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(a[3], b[3], c[3]) - 0.5)); y <= Math.min(H - 1, Math.max(a[3], b[3], c[3]) - 0.5); y++) for (let x = Math.max(0, Math.ceil(Math.min(a[2], b[2], c[2]) - 0.5)); x <= Math.min(W - 1, Math.max(a[2], b[2], c[2]) - 0.5); x++) {
      const l = ((b[3] - c[3]) * (x + 0.5 - c[2]) + (c[2] - b[2]) * (y + 0.5 - c[3])) / den, m = ((c[3] - a[3]) * (x + 0.5 - c[2]) + (a[2] - c[2]) * (y + 0.5 - c[3])) / den, n = 1 - l - m; if (Math.min(l, m, n) < -1e-6) continue;
      const z = 1 / (l / a[4] + m / b[4] + n / c[4]), o = y * W + x; if (z < depth[o]) { depth[o] = z; who[o] = [low, h, clamp(((l * a[0]) / a[4] + (m * b[0]) / b[4] + (n * c[0]) / c[4]) * z, 0, 0.9999), ((l * a[1]) / a[4] + (m * b[1]) / b[4] + (n * c[1]) / c[4]) * z]; }
    }
  } }
}
const seen = Object.fromEntries(NAMES.map((n) => [n, npy(`look/up-${n}.npy`)])), places = [];
for (let y = 1; y < H - 1; y += 3) for (let x = 1; x < W - 1; x += 3) {
  const o = y * W + x, q = who[o]; if (!q || !q[0] || [o - 1, o + 1, o - W, o + W].some((k) => who[k]?.[0] !== 1)) continue;
  const [, h, f, v] = q, P = point(1, h, f, v), V = point(1, h, f, v, 'along'), N = unit(cross(V, point(1, h, f, v, 'across'))).map((k) => -k), across = add(point(1, h, 1, v), point(1, h, 0, v), -1);
  places.push({ x, y, h, f, v, u: h + f, P, N, eye: unit(add(EYE, P, -1)), px: depth[o] / px, wide: Math.hypot(...across) * 1.07, A: unit(across), V, c: Object.fromEntries(NAMES.map((n) => [n, [0, 1, 2].map((i) => seen[n][o * 3 + i])])) });
}

// ---- the formula ----
const back = (c) => c.map((x) => NYLON[0] * x ** NYLON[1] + 0.010), through = (c) => c.map((x) => NYLON[2] * x ** NYLON[3] + 0.004), tape = (d, w, s) => clamp((w - Math.abs(d)) / s + 0.5);
const rise = (v) => section(clamp(v, 0.02, 1)) * CHORD, bow = (v, f) => 4 * f * (1 - f) * smooth(0, 0.08, v) * smooth(1, 0.8, v), hole = (v, y, h) => PORTS.some(([a, b, r, s]) => (((v - a) * CHORD) / r) ** 2 + ((y - b * h) / s) ** 2 < 1);
const cellOf = (h) => clamp(h >> 1, 0, 8), from = (cell) => Math.min(4, Math.abs(cell - 4));
function dye(top, cell, v, soft) { const a = from(cell), s = soft / CHORD / 2 + 0.001; if (!top) return RAMP.low[a]; const w = a === 4 ? 0 : smooth(0.245 - s, 0.245 + s, v) * (1 - smooth(0.355 - s, 0.355 + s, v)); return RAMP.top[a].map((x, i) => x + (RAMP.top[4][i] - x) * w); }
function seams(u, v, top, p) {
  const f = u - Math.floor(u), edge = Math.min(f, 1 - f) * HALF, loaded = (Math.floor(u) % 2 ? 1 - f : f) * HALF, s = Math.max(p, 0.0015), sv = s / CHORD + 0.001;
  let d = (1 - 0.62 * tape(edge, 0.0065, s)) * (1 - 0.5 * tape(v - (top ? TOP : LOW)[0], 0.008, sv)) * (1 - 0.55 * tape(v - 1, 0.006, sv));
  if (top) for (const x of [0.40, 0.72]) d *= 1 - 0.3 * tape(v - x, 0.003, sv); else { for (const x of [0.12, 0.38, 0.66, 0.84]) d *= 1 - 0.72 * tape(loaded, 0.024, s) * tape(v - x, 0.015, sv); for (const x of [0.12, 0.66]) d *= 1 - 0.42 * tape(v - x, 0.0042, sv); }
  return d;
}
const BOWS = [0.035, 0.05], LOBE = 0.20, SUN = Object.fromEntries(NAMES.map((n) => { const el = LIGHT[n].el * Math.PI / 180, az = LIGHT[n].az * Math.PI / 180; return [n, [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]]; }));
const TINT = [0, 1, 2].map((i) => RAMP.top.reduce((s, c, a) => s + (a ? 2 : 1) * through(c)[i] * through(RAMP.low[a])[i], 0) / 9);
for (const s of places) { // what does not hang on the numbers, once
  const cell = cellOf(s.h), odd = s.h % 2, r = Math.hypot(s.P[0], s.P[1]), Vm = unit(add(s.V, s.A, -dot(s.V, s.A))), deep = Math.hypot(...s.V);
  Object.assign(s, { cell, fold: odd ? 1 - s.f : s.f, Vm, Nm: cross(Vm, s.A), roof: [s.P[0] / r, s.P[1] / r, 0], R: back(dye(false, cell, s.v, s.px)), Ra: back(RAMP.top[from(cell)]), plain: through(RAMP.top[from(cell)]), weft: through(RAMP.top[4]), next: through(RAMP.top[from(cell + (odd ? 1 : -1))]), beam: {} });
  const left = seams(s.u, s.v, false, s.px); s.T = through(dye(false, cell, s.v, s.px)).map((x) => x * left);
  { const d = Math.max(0, s.v - 0.03) * CHORD; s.mouth = 0.5 * (1 - d / Math.sqrt(d * d + 0.0676)); }
  for (const n of NAMES) {
    const D = SUN[n], rises = dot(s.Nm, D), sN = -dot(s.N, D); s.beam[n] = null; if (rises <= 0.03 || sN <= 0) continue;
    const ax = dot(s.A, D) / rises / s.wide, bx = dot(Vm, D) / rises / deep, y0 = -BOWS[0] * bow(s.v, s.f), roof = (y) => { const u = s.u + (y - y0) * ax, v = clamp(s.v + (y - y0) * bx, 0.02, 1); return rise(v) + BOWS[1] * bow(v, u - Math.floor(u)); };
    let lo = y0, hi = 0.46, nose = false; if (bx < 0) { const y = y0 + (0.04 - s.v) / bx; if (y < hi) { hi = y; const u = s.u + (y - y0) * ax; nose = y < rise(TOP[0]) + BOWS[1] * bow(0.1, u - Math.floor(u)); } }
    if (!nose) for (let i = 0; i < 9; i++) { const y = (lo + hi) / 2; if (y < roof(y)) lo = y; else hi = y; }
    const y = nose ? hi : (lo + hi) / 2, u1 = s.u + (y - y0) * ax, v1 = clamp(s.v + (y - y0) * bx, TOP[0], 1); let ribs = 0, shut = u1 < 0 || u1 > 18;
    for (let k = Math.ceil(Math.min(s.u, u1)); k <= Math.floor(Math.max(s.u, u1)); k++) { const yk = y0 + (k - s.u) / (ax || 1e-6), vk = s.v + (yk - y0) * bx; if (k <= 0 || k >= 18) shut = true; else if (!hole(vk, yk, rise(vk))) ribs++; }
    const cross1 = shut ? 0 : seams(clamp(u1, 0, 17.999), v1, true, s.px + 0.004); s.beam[n] = shut ? null : { sN, ribs, nose, T: nose ? [1, 1, 1] : through(dye(true, cellOf(Math.floor(clamp(u1, 0, 17.999))), v1, s.px + 0.004)).map((x) => x * cross1) };
  }
}
/** Light that leaves the lower skin toward the eye; p: the free numbers, named as in LOOK. */
function shine(s, n, p) {
  const D = SUN[n], { sun, up: over, down, front } = LIGHT[n], c = dot(s.N, D), b = s.beam[n], day = Math.max(0, dot(s.roof, D)), other = Math.max(0, -s.roof[0] * D[0] + s.roof[1] * D[1]), yy = s.N[1] ** 2, off = Math.hypot(...add(s.eye, D)), out = [0, 0, 0];
  const shut = p.valley * smooth(p.from, 1, s.fold), w = p.weft * Math.exp(-((((s.v - 0.30) * CHORD) / p.soft) ** 2)), bleed = p.bleed * Math.exp((-s.fold * HALF) / p.reach), glow = Math.exp(-((off / LOBE) ** 2)) / (Math.PI * LOBE ** 2);
  let direct = 0;
  const faces = c > 0 ? Math.max(smooth(0, 0.14, -dot(s.roof, D)), smooth(0, 0.02, -dot(s.Nm, D)) * (dot(s.Vm, D) > 0 ? smooth(0.55, 0.8, s.v) : smooth(0.45, 0.2, s.v))) : 0;
  if (faces) { const t = (-2 * (s.P[0] * D[0] + s.P[1] * D[1])) / (D[0] ** 2 + D[1] ** 2), Q = add(s.P, D, t), a = Math.abs(Math.atan2(Q[0], Q[1])); direct = c * faces * (1 - (t > 0.05 ? smooth(1.02, 0.98, a) * smooth(p.nose_ - 0.03, p.nose_ + 0.03, Q[2]) * smooth(1.58, 1.50, Q[2]) : 0)); }
  for (let i = 0; i < 3; i++) {
    const lets = (s.plain[i] * (1 - w) + s.weft[i] * w) * (1 - bleed) + s.next[i] * bleed, ahead_ = front[i] + p.enters * sun[i] * Math.max(0, -D[2]);
    const spread = ((sun[i] * day * (1 - p.straight) + over[i] * Math.max(0, s.roof[1])) * lets * p.near + ahead_ * s.mouth * p.nose * (1 - p.tint + 2 * p.tint * s.Ra[i])) / (1 - Math.min(0.9, p.bounce * s.Ra[i] * s.R[i]));
    const beam = b ? p.beam * sun[i] * b.sN * p.rib ** b.ribs * (b.nose ? 1 : p.straight * b.T[i]) : 0, around = (down[i] * yy * p.low + (1 - yy) * front[i] * p.side) * (1 - shut) + p.near * TINT[i] * (sun[i] * other + over[i]) * (p.other0 + p.other1 * s.roof[0] ** 2);
    out[i] = ((spread * (1 + p.straight) + beam * (1 - p.straight)) * s.T[i] + around * (s.R[i] + p.gloss) + sun[i] * direct * s.R[i]) / (1 - Math.min(0.9, shut * p.self * s.R[i])) / Math.PI + beam * p.straight * s.T[i] * glow;
  }
  return out;
}
/** Stops the formula is off, a line or a bright spot counts no more than one place that is wrong. */
const WEIGHT = [0.35, 0.45, 0.2];
function loss(p, names = NAMES) { let e2 = 0, n = 0; for (const s of places) for (const l of names) { const a = shine(s, l, p); for (let i = 0; i < 3; i++) { const d = Math.log((a[i] + 0.03) / (Math.max(0, s.c[l][i]) + 0.03)); e2 += WEIGHT[i] * Math.min(d * d, 0.6); n += WEIGHT[i]; } } return Math.sqrt(e2 / n); }

const RANGE = { straight: [0.15, 0.6], beam: [0.4, 1.5], near: [0.1, 1.2], weft: [0, 1], soft: [0.3, 3], nose: [0, 1.5], tint: [0, 1], enters: [0, 0.4], bounce: [0, 1.8], bleed: [0, 0.6], reach: [0.05, 0.4], valley: [0, 1], from: [0, 0.8], self: [0, 1.6], low: [0.3, 1.2], side: [0, 1.2], gloss: [0, 0.08], other0: [0, 0.6], other1: [0, 3], rib: [0.02, 0.7], nose_: [-1.4, -0.7] };
let p = { straight: 0.353, beam: 0.453, near: 0.312, weft: 0.479, soft: 0.562, nose: 1.5, tint: 0.696, enters: 0.40, bounce: 1.8, bleed: 0.246, reach: 0.40, valley: 1, from: 0.254, self: 1.109, low: 0.913, side: 0.671, gloss: 0.015, other0: 0.467, other1: 0, rib: 0.086, nose_: -1.243 };
const tell = (l) => `${l.toFixed(4)} (${NAMES.map((n) => `${n} ${loss(p, [n]).toFixed(3)}`).join(', ')})`;
let best = loss(p); console.log(`${places.length} places; the numbers the program has: ${tell(best)}`);
const step = Object.fromEntries(Object.entries(RANGE).map(([k, [a, b]]) => [k, (b - a) / 10]));
for (let round = 0; round < Number(process.argv[2] ?? 0); round++) { for (const k in RANGE) for (const d of [1, -1]) for (let i = 0; i < 6; i++) { const q = { ...p, [k]: clamp(p[k] + d * step[k], ...RANGE[k]) }, l = loss(q); if (l < best - 1e-6) { best = l; p = q; } else break; } for (const k in step) step[k] *= 0.6; console.log(round, tell(best)); }
console.log(JSON.stringify(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Number(v.toFixed(3))]))));

// ---- what the check of the program holds against it: nine cells by four stretches of the chord, thirty places in each ----
const round3 = (x) => Number(x.toPrecision(3)), median = (l) => l.sort((a, b) => a - b)[l.length >> 1], groups = [];
for (const v of [[0.1, 0.25], [0.25, 0.5], [0.5, 0.8], [0.8, 0.98]]) for (let cell = 0; cell < 9; cell++) { const all = places.filter((s) => s.cell === cell && s.v >= v[0] && s.v < v[1]), every = Math.max(1, Math.floor(all.length / 30)); groups.push({ cell, v, at: all.filter((_, i) => i % every === 0).slice(0, 30).map((s) => [s.x, s.y]), light: Object.fromEntries(NAMES.map((n) => [n, [0, 1, 2].map((i) => round3(median(all.map((s) => s.c[n][i]))))])) }); }
writeFileSync(new URL('../../../../scripts/finish/fixtures/kit-light.json', import.meta.url), JSON.stringify({ size: [W, H], look: [0, LOOK_UP], fov: LENS, nylon: NYLON, ramp: RAMP, lights: Object.fromEntries(NAMES.map((n) => [n, { el: LIGHT[n].el, az: LIGHT[n].az, ...Object.fromEntries(['sun', 'up', 'down', 'front'].map((k) => [k, LIGHT[n][k].map(round3)])) }])), groups }));
