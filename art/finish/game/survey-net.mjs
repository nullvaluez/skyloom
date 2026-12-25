/**
 * node art/finish/game/survey-net.mjs <place> <south,west,north,east> [--out=<report.json>]
 *
 * A course survey without the game: the ground from Esri's elevation, which the game draws, and the roofs of the map's
 * buildings, in the form survey.js brings home. No page, no graphics card, half a minute. What the game invents itself
 * (homes the map does not know, trees) is not in it: keep clear.ground of a course above 30 m over land.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VectorTile } from '@mapbox/vector-tile';
import Lerc from 'lerc';
import { PbfReader } from 'pbf';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const REVIEW = path.join(ROOT, '../../../.graphics-review/finish/game');
const [place, box, ...rest] = process.argv.slice(2);
const args = Object.fromEntries(rest.map((a) => a.replace(/^--/, '').split('=')));
const [south, west, north, east] = box.split(',').map(Number);
const R = 6378137;
const RAD = Math.PI / 180;
const CELL = 25; // scene units, as survey.js
const Z = 14;
const SIZE = (2 * Math.PI * R) / 2 ** Z;
const sx = (lon) => R * lon * RAD;
const sz = (lat) => -R * Math.asinh(Math.tan(lat * RAD));
const NONE = -32768;

async function bytes(name, url) {
  const file = path.join(REVIEW, 'tiles', name);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    for (let i = 0; ; i++) {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) }).catch(() => null);
      if (res?.ok) { fs.writeFileSync(file, Buffer.from(await res.arrayBuffer())); break; }
      if (i > 4) throw Error(`${res?.status} ${url}`);
      await new Promise((f) => setTimeout(f, 800 * (i + 1)));
    }
  }
  const b = fs.readFileSync(file);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}
async function each(list, task, wide = 8) {
  let next = 0;
  await Promise.all(Array.from({ length: wide }, async () => { while (next < list.length) await task(list[next++]); }));
}

const [x0, x1] = [Math.floor(sx(west) / CELL), Math.ceil(sx(east) / CELL)];
const [z0, z1] = [Math.floor(sz(north) / CELL), Math.ceil(sz(south) / CELL)];
const [w, h] = [x1 - x0 + 1, z1 - z0 + 1];
const ground = new Int32Array(w * h).fill(NONE);
const top = new Int32Array(w * h).fill(NONE);
const tall = [];
const at = (v) => Math.floor((v + Math.PI * R) / SIZE);
const tiles = [];
for (let y = at(z0 * CELL); y <= at(z1 * CELL); y++) for (let x = at(x0 * CELL); x <= at(x1 * CELL); x++) tiles.push([x, y]);
const dem = new Map();
const maps = new Map();
const template = (await (await fetch('https://tiles.openfreemap.org/planet')).json()).tiles[0];
await each(tiles, async ([x, y]) => {
  const key = `${x}-${y}`;
  dem.set(key, Lerc.decode(await bytes(`e${Z}-${key}.lerc`, `https://services.arcgisonline.com/arcgis/rest/services/WorldElevation3D/Terrain3D/ImageServer/tile/${Z}/${y}/${x}`)));
  maps.set(key, new VectorTile(new PbfReader(new Uint8Array(await bytes(`${Z}-${key}.pbf`, template.replace('{z}', Z).replace('{x}', x).replace('{y}', y))))));
});
const height = (X, Zed) => {
  const [fx, fy] = [(X + Math.PI * R) / SIZE, (Zed + Math.PI * R) / SIZE];
  const [x, y] = [Math.floor(fx), Math.floor(fy)];
  const t = dem.get(`${x}-${y}`);
  if (!t) return null;
  const n = t.width;
  const [px, py] = [Math.min((fx - x) * (n - 1), n - 1.001), Math.min((fy - y) * (n - 1), n - 1.001)];
  const [i, j] = [Math.floor(px), Math.floor(py)];
  const [u, v] = [px - i, py - j];
  const d = t.pixels[0];
  return (d[j * n + i] * (1 - u) + d[j * n + i + 1] * u) * (1 - v) + (d[(j + 1) * n + i] * (1 - u) + d[(j + 1) * n + i + 1] * u) * v;
};
for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const g = height((x0 + i) * CELL, (z0 + j) * CELL); if (g != null) ground[j * w + i] = Math.round(g * 10); }

/** Every cell a ring covers or touches gets at least this top. */
function raise(ring, y) {
  const xs = ring.map((p) => p[0] / CELL - x0);
  const zs = ring.map((p) => p[1] / CELL - z0);
  const put = (i, j) => { if (i >= 0 && j >= 0 && i < w && j < h) top[j * w + i] = Math.max(top[j * w + i], Math.round(y * 10)); };
  ring.forEach((p, n) => { const q = ring[(n + 1) % ring.length]; const l = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / CELL)); for (let m = 0; m <= l; m++) put(Math.round(xs[n] + ((q[0] - p[0]) / CELL) * (m / l)), Math.round(zs[n] + ((q[1] - p[1]) / CELL) * (m / l))); });
  for (let j = Math.ceil(Math.min(...zs)); j <= Math.max(...zs); j++) for (let i = Math.ceil(Math.min(...xs)); i <= Math.max(...xs); i++) {
    let inside = false;
    for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) if (zs[a] > j !== zs[b] > j && i < ((xs[b] - xs[a]) * (j - zs[a])) / (zs[b] - zs[a]) + xs[a]) inside = !inside;
    if (inside) put(i, j);
  }
}
let count = 0;
for (const [key, vt] of maps) {
  const [x, y] = key.split('-').map(Number);
  const layer = vt.layers.building;
  for (let n = 0; n < (layer?.length ?? 0); n++) {
    const f = layer.feature(n);
    if (f.properties.hide_3d) continue; // an outline round the parts that are drawn: the Dubai Frame would be a wall
    const high = f.properties.render_height ?? 6;
    for (const ring of f.loadGeometry()) {
      const r = ring.map((p) => [x * SIZE - Math.PI * R + (p.x / layer.extent) * SIZE, y * SIZE - Math.PI * R + (p.y / layer.extent) * SIZE]);
      const c = r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length], [0, 0]);
      const g = height(...c) ?? 0;
      raise(r, g + high);
      count++;
      if (high > 60) tall.push([Math.round(c[0]), Math.round(c[1]), Math.round(g + high), Math.round(Math.max(...r.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))))]);
    }
  }
}

// In squares, as the game would send them: decimetres in 16 bits.
const N = 264;
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
const shots = [];
for (let b = 0; b < h; b += N) for (let a = 0; a < w; a += N) {
  const cut = (from) => { const o = new Int16Array(N * N).fill(NONE); for (let j = 0; j < Math.min(N, h - b); j++) for (let i = 0; i < Math.min(N, w - a); i++) o[j * N + i] = from[(b + j) * w + a + i]; return b64(o); };
  shots.push({ name: `${place}${shots.length}`, ok: true, extra: { cell: CELL, n: N, x0: x0 + a, z0: z0 + b, columns: count, ground: cut(ground), top: cut(top), tall: shots.length ? [] : tall } });
}
const out = args.out ?? path.join(REVIEW, `survey/${place}/report.json`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ from: 'survey-net', shots }));
let low = Infinity;
let high = -Infinity;
for (const g of ground) if (g !== NONE) { low = Math.min(low, g); high = Math.max(high, g); }
console.log(`${place}: ${w} x ${h} cells, ${tiles.length} tiles, ground ${low / 10} to ${high / 10} m, ${count} buildings, ${tall.length} over 60 m -> ${out}`);
