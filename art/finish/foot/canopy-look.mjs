/** Draws the films of canopy.mjs by the processor, to judge shape and motion without the game: flat colours a cell, sun from one side, light through the cloth. */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { COLS, HALVES, LINKS, PARTS, ROWS, TAIL, TOP, at } from '../../../lib/fly/finish/foot/kit/pattern.js';

const sharp = createRequire(import.meta.url)('sharp');
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const SUN = norm([0.45, 0.75, -0.35]);
const { CASC, SLACK, BRAKE, SLIDER, BRIDLE, BAG, PILOT, STAB } = PARTS;
const NAVY = [0.03, 0.09, 0.25], AMBER = [0.75, 0.33, 0.04], PALE = [0.8, 0.77, 0.68];

/** One moment. view: { dir, mid, m } parallel, m metres wide, or { eye, dir, fov } from an eye. */
export function draw(img, W, x0, y0, w, h, p, view, colour = null) {
  const f = norm(view.dir), side = Math.abs(f[1]) > 0.95 ? [0, 0, -1] : [0, 1, 0], r = norm(cross(f, side)), u = cross(r, f), z = new Float32Array(w * h).fill(1e9), px = view.eye ? w / 2 / Math.tan((view.fov * Math.PI) / 360) : w / view.m, mid = view.eye ?? view.mid;
  const node = (i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], put = (v) => { const d = [v[0] - mid[0], v[1] - mid[1], v[2] - mid[2]], q = dot(d, f), k = view.eye ? px / Math.max(q, 1e-3) : px; return [w / 2 + dot(d, r) * k, h / 2 - dot(d, u) * k, q]; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = ((y0 + y) * W + x0 + x) * 3; let c = [118, 152, 196]; if (view.floor !== undefined) { const t = ((view.floor - mid[1]) - ((h / 2 - y) / px) * u[1]) / f[1]; if (t > -60) c = [96, 104, 84]; } img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2]; }
  const dab = (x, y, d, c) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= w || y >= h || d < 0.05 && view.eye || d >= z[y * w + x]) return; z[y * w + x] = d; const o = ((y0 + y) * W + x0 + x) * 3; for (let i = 0; i < 3; i++) img[o + i] = 255 * Math.min(1, Math.max(0, c[i])) ** 0.45; };
  const tri = (a, b, c, col) => { if (view.eye && Math.min(a[2], b[2], c[2]) < 0.05) return; const lo = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))), hi = Math.min(h - 1, Math.floor(Math.max(a[1], b[1], c[1]))), den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(den) < 1e-9) return;
    for (let y = lo; y <= hi; y++) for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))); x <= Math.min(w - 1, Math.max(a[0], b[0], c[0])); x++) { const l = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den, n = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den, q = 1 - l - n; if (l >= -1e-6 && n >= -1e-6 && q >= -1e-6) dab(x, y, l * a[2] + n * b[2] + q * c[2], col); } };
  const sheet = (ids, base) => { const P = ids.map(node), N = norm(cross(P[2].map((v, i) => v - P[0][i]), P[3].map((v, i) => v - P[1][i]))), eye = view.eye ? norm(P[0].map((v, i) => v - mid[i])) : f, front = dot(N, eye) < 0, lit = (front ? 1 : -1) * dot(N, SUN), l = 0.30 + 0.9 * Math.max(0, lit) + 0.55 * Math.max(0, -lit), S = P.map(put), col = base.map((b) => b * l); tri(S[0], S[1], S[2], col); tri(S[0], S[2], S[3], col); };
  const paint = colour ?? ((c, r, top) => { const h = c >> 1, s = Math.abs((h + 0.5) / (HALVES / 2) - 1); return s > 0.62 ? NAVY : (h >> 1) % 2 ? AMBER : PALE; });
  const chain = [...Array(ROWS - TOP.length).keys()].map((i) => TOP.length + i).concat(TAIL);
  for (let c = 0; c < COLS - 1; c++) { for (let q = 0; q < TAIL; q++) sheet([at(c, q), at(c, q + 1), at(c + 1, q + 1), at(c + 1, q)], paint(c, q, 1)); for (let i = 0; i < chain.length - 1; i++) sheet([at(c, chain[i]), at(c + 1, chain[i]), at(c + 1, chain[i + 1]), at(c, chain[i + 1])], paint(c, i, 0)); }
  for (let c = 0; c < COLS; c += 2) for (const [a, b, d, e] of [[0, 1, 11, 10], [1, 2, 12, 11], [3, 4, 13, 12], [5, 6, 15, 14], [6, 7, 16, 15]]) sheet([a, b, d, e].map((q) => at(c, q)), [0.5, 0.48, 0.42]);
  const run = (a, b, c) => { const A = put(a), B = put(b), n = Math.ceil(Math.hypot(A[0] - B[0], A[1] - B[1])) + 1; if (n < 6000) for (let i = 0; i <= n; i++) dab(A[0] + ((B[0] - A[0]) * i) / n, A[1] + ((B[1] - A[1]) * i) / n, A[2] + ((B[2] - A[2]) * i) / n - 0.01, c); }, LINE = [0.75, 0.72, 0.62];
  for (let i = 0; i < 10; i++) for (let b = 0; b < 2; b++) { const k = CASC + i * 2 + b, s = SLACK + (i * 2 + b) * 2, c = i * 4, name = (b ? 'b' : 'f') + (c < COLS / 2 ? 'l' : 'r'); for (const j of [0, 1]) { let n = at(c, [11, 13, 15, 16][b * 2 + j]); if (c === 0) n = STAB + b * 2 + j; if (c === COLS - 1) n = STAB + 4 + b * 2 + j; run(node(k), node(n), LINE); } run(node(k), node(s), LINE); run(node(s), node(s + 1), LINE); run(node(s + 1), LINKS[name], LINE); }
  for (let e = 0; e < 2; e++) { const k = BRAKE + e * 3; for (const c of [0, 4, 8, 12]) run(node(k), node(at(e ? COLS - 1 - c : c, TAIL)), [0.8, 0.5, 0.1]); run(node(k), node(k + 1), [0.8, 0.5, 0.1]); run(node(k + 1), node(k + 2), [0.8, 0.5, 0.1]); run(node(k + 2), LINKS[e ? 'br' : 'bl'], [0.8, 0.5, 0.1]); }
  if (!view.eye || p[SLIDER * 3 + 1] > 0.8) for (const i of [0, 1, 2, 3]) sheet([SLIDER + i, SLIDER + ((i + 1) % 4), SLIDER + 4, SLIDER + 4], [0.35, 0.04, 0.03]); // once it is down it is rolled up
  run(node(at((COLS - 1) / 2, 4)), node(BRIDLE), [0.05, 0.05, 0.05]); run(node(BRIDLE), node(BAG), [0.05, 0.05, 0.05]); run(node(BAG), node(PILOT), [0.05, 0.05, 0.05]);
  for (const [n, s] of [['fl', -1], ['fr', 1], ['bl', -1], ['br', 1]]) run(LINKS[n], [0.17 * s, 0, 0], [0.02, 0.02, 0.02]);
  { const S = put([0, -0.4, 0]), R = view.eye ? 0 : px * 0.22; for (let y = -R * 2.2; y < R * 2.6; y++) for (let x = -R; x < R; x++) if ((x / R) ** 2 + (y / (R * 2.4)) ** 2 < 1) dab(S[0] + x, S[1] + y, S[2], [0.05, 0.06, 0.04]); }
}

export async function look(films, dir) {
  mkdirSync(dir, { recursive: true });
  const side = { dir: [-1, 0, 0], mid: [0, 2.6, 0.4], m: 8.2 }, front = { dir: [0, 0, 1], mid: [0, 2.6, 0], m: 9.2 }, quarter = { dir: [-0.7, -0.35, 0.8], mid: [0, 2.7, 0], m: 9 }, eye = { eye: [0, 0.20, -0.08], dir: [0, 1, -0.10], fov: 108 }, land = { dir: [-0.75, -0.28, -0.6], mid: [0, 1.3, 1.6], m: 11, floor: -1.42 };
  const sheets = {
    fly: [4, 330, [[side, [0]], [front, [0]], [quarter, [0]], [eye, [0]], [side, [50]], [front, [50]], [quarter, [50]], [eye, [50]]]],
    brake: [4, 330, [[side, [0]], [front, [0]], [quarter, [0]], [eye, [0]]]], dive: [4, 330, [[side, [0]], [front, [0]], [quarter, [0]], [eye, [0]]]],
    open: [6, 330, [6, 24, 36, 48, 54, 60, 66, 72, 80, 88, 96, 104, 112, 122, 132, 144, 156, 170, 186, 200, 215, 230, 245, 262].map((n) => [quarter, [n]])],
    openeye: [6, 260, [48, 60, 72, 84, 96, 108, 120, 132, 144, 160, 190, 240].map((n) => [eye, [n], 'open'])],
    fall: [5, 260, [0, 6, 12, 18, 24, 32, 40, 48, 58, 70, 84, 100, 120, 140, 164].map((n) => [land, [n]])], rest: [4, 260, [0, 15, 30, 45].map((n) => [land, [n]])],
  };
  for (const [name, [cols, h, list]] of Object.entries(sheets)) {
    const W = 1920, w = Math.floor(W / cols), H = Math.ceil(list.length / cols) * h, img = Buffer.alloc(W * H * 3);
    list.forEach(([view, [n], other], i) => { const f = films[other ?? name].frames; draw(img, W, (i % cols) * w, Math.floor(i / cols) * h, w, h, f[Math.min(n, f.length - 1)], view); });
    await sharp(img, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 84 }).toFile(`${dir}/${name}.jpg`);
  }
}
