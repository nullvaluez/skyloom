/**
 * Bakes the borders of the atlas: which country and region every tenth of a
 * degree belongs to. From the outlines the game already ships and the lines in
 * parts.mjs. The sea takes the nearest land within one degree, so harbours,
 * reclaimed land and islands too small for the map know where they are.
 *
 *   node art/finish/atlas/bake.mjs            writes lib/fly/finish/atlas/borders.js
 *   node art/finish/atlas/bake.mjs map.ppm    draws the regions as a picture, too
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { REGIONS } from '../../../lib/fly/finish/atlas/regions.js';
import { BY_PART, PARTS } from './parts.mjs';

const STEP = 0.1, W = 3600, TOP = 84, BOTTOM = -62, H = Math.round((TOP - BOTTOM) / STEP), REACH = 10;
const data = JSON.parse(readFileSync(new URL('../../../public/data/living-regions.json', import.meta.url)));
const keys = Object.keys(REGIONS), at = new Map(keys.map((k, i) => [k, i]));

// 1. Every pair of country and region that occurs, and the raster of them.
const pairs = [], pairAt = new Map(), cells = new Int16Array(W * H).fill(-1);
const pair = (country, region) => {
  if (!at.has(region)) throw new Error(`${country}: no region ${region}`);
  const name = `${country} ${region}`; if (!pairAt.has(name)) { pairAt.set(name, pairs.length); pairs.push([country, at.get(region)]); }
  return pairAt.get(name);
};
for (const { id, geometry, region: part } of data.regions) {
  const rule = PARTS[id] ?? BY_PART[part]; if (!rule) throw new Error(`no rule for ${id} (${part})`);
  let found = 0, middle = 0;
  for (const rings of geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates) {
    const ys = rings[0].map((p) => p[1]), y0 = Math.max(0, Math.floor((TOP - Math.max(...ys)) / STEP)), y1 = Math.min(H - 1, Math.ceil((TOP - Math.min(...ys)) / STEP));
    for (let y = y0; y <= y1; y++) {
      const lat = TOP - (y + 0.5) * STEP, cuts = [];
      for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > lat) !== (b[1] > lat)) cuts.push(((b[0] - a[0]) * (lat - a[1])) / (b[1] - a[1]) + a[0]); }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2) for (let x = Math.max(0, Math.ceil((cuts[i] + 180) / STEP - 0.5)); x < W && (x + 0.5) * STEP - 180 < cuts[i + 1]; x++) { cells[y * W + x] = pair(id, typeof rule === 'string' ? rule : rule(lat, (x + 0.5) * STEP - 180)); found++; }
    }
    // An island smaller than a cell still gets the one it lies in.
    const [lon, lat] = rings[0].reduce(([a, b], p) => [a + p[0] / rings[0].length, b + p[1] / rings[0].length], [0, 0]), y = Math.floor((TOP - lat) / STEP), x = Math.floor((lon + 180) / STEP);
    if (y >= 0 && y < H && x >= 0 && x < W) { middle ||= y * W + x; if (cells[y * W + x] < 0) { cells[y * W + x] = pair(id, typeof rule === 'string' ? rule : rule(lat, lon)); found++; } }
  }
  if (!found && middle) cells[middle] = pair(id, typeof rule === 'string' ? rule : rule(TOP - (Math.floor(middle / W) + 0.5) * STEP, ((middle % W) + 0.5) * STEP - 180)); // Monaco, Macao
}
// 2. The sea: ring by ring outwards from the land. A step east is shorter near the poles, so columns count by their width.
const land = cells.slice(), far = new Float32Array(W * H).fill(1e9); let edge = [];
for (let i = 0; i < W * H; i++) if (land[i] >= 0) { far[i] = 0; edge.push(i); }
for (let round = 0; edge.length && round < 400; round++) {
  const next = [];
  for (const i of edge) {
    const y = Math.floor(i / W), x = i % W, wide = Math.cos(((TOP - (y + 0.5) * STEP) * Math.PI) / 180);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const yy = y + dy, j = yy * W + ((x + dx + W) % W); if (yy < 0 || yy >= H || (!dx && !dy)) continue;
      const d = far[i] + Math.hypot(dx * wide, dy); if (d >= REACH || d >= far[j] - 1e-4) continue;
      far[j] = d; cells[j] = cells[i]; next.push(j);
    }
  }
  edge = [...new Set(next)];
}
const ocean = pair('', 'ocean'); for (let i = 0; i < W * H; i++) if (cells[i] < 0) cells[i] = ocean;

// 3. Rows as text: each run is a pair and a length, both in base 85; a row that equals the one above is one mark.
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+-./:;<=>?@[]^_{|}', B = 43; // digits under B end a number
const number = (v) => { let s = DIGITS[v % B]; for (v = Math.floor(v / B); v; v = Math.floor((v - 1) / B)) { s = DIGITS[B + ((v - 1) % B)] + s; if (v <= B) break; } return s; };
const order = new Map(); { const n = new Map(); for (let i = 1; i < W * H; i++) if (cells[i] !== cells[i - 1]) n.set(cells[i], (n.get(cells[i]) ?? 0) + 1); [...pairs.keys()].sort((a, b) => (n.get(b) ?? 0) - (n.get(a) ?? 0)).forEach((p, i) => order.set(p, i)); }
let runs = 0; const rows = [];
for (let y = 0; y < H; y++) {
  let s = ''; for (let x = 0; x < W;) { const c = cells[y * W + x]; let e = x + 1; while (e < W && cells[y * W + e] === c) e++; s += number(order.get(c)) + number(e - x); runs++; x = e; }
  rows.push(rows.length && s === rows.full ? '' : s); rows.full = s;
}
const table = [...order.keys()].map((p) => `${pairs[p][0]}${pairs[p][1]}`).join(' ');
writeFileSync(new URL('../../../lib/fly/finish/atlas/borders.js', import.meta.url), `/** Baked by art/finish/atlas/bake.mjs, do not edit: country and region of every tenth of a degree, in runs along the rows from ${TOP} north. */
export const BORDERS = { step: ${STEP}, wide: ${W}, top: ${TOP}, digits: ${JSON.stringify(DIGITS)}, base: ${B},
pairs: '${table}',
rows: '${rows.join(',')}' };
`);
console.log(`${pairs.length} pairs, ${runs} runs, ${(rows.join(',').length / 1024).toFixed(0)} KB of text; regions without a cell: ${keys.filter((k, i) => !pairs.some((p) => p[1] === i)).join(' ') || 'none'}`);
if (process.argv[2]) {
  const S = 2, w = W / S, h = Math.floor(H / S), px = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * S * W + x * S, r = pairs[cells[i]][1], k = land[i] < 0 ? 0.35 : 1; px.set([(r * 97 + 60) % 200 + 55, (r * 57 + 130) % 200 + 55, (r * 151 + 20) % 200 + 55].map((v) => v * k), (y * w + x) * 3); }
  writeFileSync(process.argv[2], Buffer.concat([Buffer.from(`P6 ${w} ${h} 255\n`), px]));
}
