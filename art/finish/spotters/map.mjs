// A look at the land: node art/finish/spotters/map.mjs OUT.png south,west,north,east METRES-PER-PIXEL [lat,lon ...]   shaded relief, contours every 50 m, crosses at the places named, heights printed.
import sharp from 'sharp';
import { createRelief, metres } from './relief.mjs';

const [out, box, step = '10', ...marks] = process.argv.slice(2);
const [s, w, n, e] = box.split(',').map(Number), [my, mx] = metres((s + n) / 2), d = Number(step);
const relief = createRelief(process.env.TILES);
await relief.load([s, w, n, e]);
const W = Math.round(((e - w) * mx) / d), H = Math.round(((n - s) * my) / d), at = (i, j) => relief.height(n - (j * d) / my, w + (i * d) / mx);
const y = Array.from({ length: H }, (_, j) => Float32Array.from({ length: W }, (_, i) => at(i, j))), rgb = Buffer.alloc(W * H * 3);
let lo = Infinity, hi = -Infinity;
for (const row of y) for (const v of row) { if (v < lo) lo = v; if (v > hi) hi = v; }
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const h = y[j][i], gx = ((y[j][Math.min(W - 1, i + 1)] - y[j][Math.max(0, i - 1)]) / 2 / d) * 1.5, gy = ((y[Math.min(H - 1, j + 1)][i] - y[Math.max(0, j - 1)][i]) / 2 / d) * 1.5;
  let l = Math.max(0.12, (0.62 + 0.55 * gx + 0.55 * gy) / Math.hypot(1, gx, gy)); // light from the north-west
  const t = (h - lo) / (hi - lo), c50 = Math.floor(h / 50) !== Math.floor((y[j][Math.min(W - 1, i + 1)]) / 50) || Math.floor(h / 50) !== Math.floor(y[Math.min(H - 1, j + 1)][i] / 50);
  if (c50) l *= Math.floor(h / 50) % 5 ? 0.82 : 0.6;
  const c = [90 + 140 * t, 130 + 80 * t, 80 + 110 * t];
  for (let k = 0; k < 3; k++) rgb[(j * W + i) * 3 + k] = Math.min(255, c[k] * l * 1.25);
}
const put = (i, j, c) => { if (i >= 0 && j >= 0 && i < W && j < H) c.forEach((v, k) => { rgb[(j * W + i) * 3 + k] = v; }); };
marks.forEach((m, q) => {
  const [lat, lon] = m.split(',').map(Number), i = Math.round(((lon - w) * mx) / d), j = Math.round(((n - lat) * my) / d);
  for (let r = -8; r <= 8; r++) for (const o of [0, 1]) { put(i + r, j + o, [230, 30, 20]); put(i + o, j + r, [230, 30, 20]); }
  console.log(q, m, relief.height(lat, lon).toFixed(0), 'm');
});
// a grid of hundredths of a degree
for (let la = Math.ceil(s * 100); la <= n * 100; la++) for (let i = 0; i < W; i += 3) put(i, Math.round(((n - la / 100) * my) / d), [30, 60, 200]);
for (let lo2 = Math.ceil(w * 100); lo2 <= e * 100; lo2++) for (let j = 0; j < H; j += 3) put(Math.round(((lo2 / 100 - w) * mx) / d), j, [30, 60, 200]);
await sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).png().toFile(out);
console.log(W, H, 'low', lo.toFixed(0), 'high', hi.toFixed(0));
