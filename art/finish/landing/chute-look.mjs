/** Draws the films of chute.mjs by the processor, to judge the cloth without the game. */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url), sharp = require('sharp');
let COLS, GORES, LINK, ROWS, HUNG, K;
const SUN = norm([0.55, 0.42, -0.35]);
function norm(v) { const l = Math.hypot(...v); return v.map((x) => x / l); }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** One moment seen along `dir`, `m` metres wide, around `mid`. */
function draw(img, W, x0, y0, w, h, p, { dir, mid, m, floor }) {
  const f = norm(dir), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), px = w / m, z = new Float32Array(w * h).fill(1e9);
  const at = (i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], put = (v) => { const d = [v[0] - mid[0], v[1] - mid[1], v[2] - mid[2]]; return [w / 2 + dot(d, r) * px, h / 2 - dot(d, u) * px, dot(d, f)]; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = ((y0 + y) * W + x0 + x) * 3; let c = [120, 150, 185]; if (floor !== undefined) { const gy = (h / 2 - y) / px, t = (floor - mid[1] - gy * u[1]) / f[1]; if (t > -60) c = [92, 90, 88]; } img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2]; }
  const dab = (x, y, d, c) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= w || y >= h || d >= z[y * w + x]) return; z[y * w + x] = d; const o = ((y0 + y) * W + x0 + x) * 3; for (let i = 0; i < 3; i++) img[o + i] = 255 * Math.min(1, c[i]) ** 0.45; };
  const tri = (a, b, c, col) => {
    const lo = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))), hi = Math.min(h - 1, Math.floor(Math.max(a[1], b[1], c[1]))), den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(den) < 1e-9) return;
    for (let y = lo; y <= hi; y++) for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))); x <= Math.min(w - 1, Math.max(a[0], b[0], c[0])); x++) {
      const l = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den, n = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den, q = 1 - l - n;
      if (l >= 0 && n >= 0 && q >= 0) dab(x, y, l * a[2] + n * b[2] + q * c[2], col);
    }
  };
  for (let c = 0; c < COLS; c++) for (let j = 0; j < ROWS - 1; j++) for (const [lo, hi] of [[0.04, 0.48], [0.56, 0.98]]) {
    const n = (c + 1) % COLS, mix = (i, t) => { const A = at(i), B = at(i + 1); return A.map((v, k) => v + (B[k] - v) * t); };
    const P = [mix(c * ROWS + j, lo), mix(c * ROWS + j, hi), mix(n * ROWS + j, hi), mix(n * ROWS + j, lo)], N = norm(cross(P[2].map((v, i) => v - P[0][i]), P[3].map((v, i) => v - P[1][i])));
    const s = dot(N, SUN), front = dot(N, f) < 0, lit = front ? s : -s, base = (c >> 1) % 2 || j < 2 ? [0.8, 0.78, 0.72] : [0.86, 0.17, 0.015];
    const l = 0.28 + 0.9 * Math.max(0, lit) + 0.55 * Math.max(0, -lit), col = base.map((b) => b * l), S = P.map(put);
    tri(S[0], S[1], S[2], col); tri(S[0], S[2], S[3], col);
  }
  const run = (a, b, c) => { const A = put(a), B = put(b), n = Math.ceil(Math.hypot(A[0] - B[0], A[1] - B[1])) + 1; if (n < 4000) for (let i = 0; i <= n; i++) dab(A[0] + ((B[0] - A[0]) * i) / n, A[1] + ((B[1] - A[1]) * i) / n, A[2] + ((B[2] - A[2]) * i) / n, c); };
  for (let i = 0; i < GORES; i++) { const l = [i * 2 * ROWS + ROWS - 1, ...Array.from({ length: LINK }, (_, j) => HUNG + i * LINK + j), K]; for (let j = 1; j < l.length; j++) run(at(l[j - 1]), at(l[j]), [0.6, 0.58, 0.5]); }
  for (let i = K; i < K + 6; i++) if (i !== K + 3) run(at(i), at(i + 1), [0.05, 0.05, 0.05]);
}

export async function look(films, dir, made) {
  ({ COLS, GORES, LINK, ROWS } = made);
  HUNG = COLS * ROWS; K = HUNG + GORES * LINK;
  mkdirSync(dir, { recursive: true });
  const W = 1600, sheets = [
    ['open', 4, 112, 4, { dir: [-1, 0, 0], mid: [0, 0, 9.5], m: 21 }, [6, 18, 30, 36, 39, 42, 45, 48, 51, 54, 57, 60, 66, 72, 84, 102]],
    ['fly', 8, 200, 1, { dir: [-0.7, -0.28, -1], mid: [0, 0, 12.6], m: 8 }, [0, 20, 40, 60, 90, 120, 150, 180]],
    ['fall', 5, 190, 3, { dir: [-0.6, -0.3, -1], mid: [0, 1.4, 11], m: 9, floor: 0 }, [0, 6, 12, 18, 24, 30, 38, 46, 54, 62, 72, 84, 100, 125, 159]],
    ['rest', 5, 190, 1, { dir: [-0.6, -0.3, -1], mid: [0, 1, 11], m: 7, floor: 0 }, [0, 12, 24, 36, 48]],
  ];
  const H = sheets.reduce((s, [, , h, rows]) => s + h * rows, 0), img = Buffer.alloc(W * H * 3);
  let y = 0;
  for (const [name, cols, h, rows, view, frames] of sheets) { frames.forEach((n, i) => draw(img, W, (i % cols) * (W / cols), y + Math.floor(i / cols) * h, W / cols, h, films[name].frames[Math.min(n, films[name].frames.length - 1)], view)); y += h * rows; }
  await sharp(img, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 82 }).toFile(`${dir}/cloth.jpg`);
}
