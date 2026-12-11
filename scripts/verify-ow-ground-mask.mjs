/**
 * ONE WORLD GROUND: node gate for the per-tile ground mask (lib/fly/ground/mask.js)
 * on real OpenFreeMap vector tiles.
 *
 *   node scripts/verify-ow-ground-mask.mjs
 *
 * Needs the OpenFreeMap host on the first run (tiles are cached under the OS
 * temp directory). Without the host and without a cache it prints SKIP.
 *
 *   1. orientation: in the New York harbour z14 tile, Liberty Island is land and
 *      the water 1.3 km east of it is water (u east, v south; rows stored south first)
 *   2. R / G agree: every texel with coverage >= 0.5 carries a water kind, every
 *      texel with coverage 0 is kind land; the harbour is ocean
 *   3. shore distance grows away from the shore (open harbour saturates the 63-step range,
 *      beside Liberty Island it is short of it)
 *   4. classes: lower Manhattan has paved and developed; Yosemite Valley has wood and rock
 *   5. groundClassAt reads the B low nibble at the texel that holds (u, v)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildTileMask, groundClassAt, waterAt, WATER_KIND } from '../lib/fly/ground/mask.js';
import { GROUND_CLASS } from '../lib/fly/ground/index.js';
import { GROUND } from '../lib/fly/ground/config.js';

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
}
const cacheDir = path.join(os.tmpdir(), 'ow-ground-mvt-cache');
fs.mkdirSync(cacheDir, { recursive: true });
async function fetchBytes(url) {
  const f = path.join(cacheDir, url.replace(/[^a-z0-9]+/gi, '_'));
  if (fs.existsSync(f)) {
    const b = fs.readFileSync(f);
    return b.length ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : null;
  }
  const res = await fetch(url);
  if (res.status === 404 || res.status === 204) {
    fs.writeFileSync(f, Buffer.alloc(0));
    return null;
  }
  if (!res.ok) throw new Error(`http-${res.status}`);
  const buf = await res.arrayBuffer();
  fs.writeFileSync(f, Buffer.from(buf));
  return buf;
}
const mercX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
const mercY = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};
const tileAt = (lat, lon, z) => ({ x: Math.floor(mercX(lon, z)), y: Math.floor(mercY(lat, z)) });
const uvIn = (lat, lon, z, t) => ({ u: mercX(lon, z) - t.x, v: mercY(lat, z) - t.y });

async function mask(lat, lon, z = 14) {
  const t = tileAt(lat, lon, z);
  const t0 = performance.now();
  const m = await buildTileMask({ z, x: t.x, y: t.y, size: 256 }, { fetchBytes });
  m.ms = performance.now() - t0;
  m.tile = t;
  return m;
}

let harbor;
try {
  harbor = await mask(40.689, -74.028);
} catch (e) {
  console.log(`SKIP  vector host unreachable and nothing cached (${e.message}); this run proves nothing`);
  process.exit(0);
}

// 1. Orientation.
{
  const li = uvIn(40.6892, -74.0445, 14, harbor.tile);
  const sea = uvIn(40.6845, -74.030, 14, harbor.tile);
  check('Liberty Island is land in the harbour mask', waterAt(harbor, li.u, li.v) < 0.5, `water ${waterAt(harbor, li.u, li.v).toFixed(2)} at u ${li.u.toFixed(3)} v ${li.v.toFixed(3)}`);
  check('the harbour 1.3 km east of it is water', waterAt(harbor, sea.u, sea.v) > 0.9, `water ${waterAt(harbor, sea.u, sea.v).toFixed(2)}`);
}
// 2. R / G agreement and kind.
{
  const n = harbor.size;
  let bad = 0, wet = 0, ocean = 0;
  for (let t = 0; t < n * n; t++) {
    const r = harbor.rgba[t * 4], k = harbor.rgba[t * 4 + 1] >> 6;
    if (r >= 128 && k === WATER_KIND.land) bad++;
    if (r === 0 && k !== WATER_KIND.land) bad++;
    if (r >= 128) {
      wet++;
      if (k === WATER_KIND.ocean) ocean++;
    }
  }
  check('coverage and water kind agree on every texel', bad === 0, `${bad} disagree`);
  check('the harbour tile is mostly water, and that water is ocean', wet > 0.7 * n * n && ocean > 0.9 * wet, `wet ${(wet / n / n * 100).toFixed(1)} %, ocean ${(ocean / Math.max(1, wet) * 100).toFixed(1)} % of it`);
}
// 3. Shore distance.
{
  const at = (lat, lon) => {
    const { u, v } = uvIn(lat, lon, 14, harbor.tile);
    const n = harbor.size;
    const i = Math.floor(u * n), j = Math.floor(v * n);
    return (harbor.rgba[((n - 1 - j) * n + i) * 4 + 1] & 63) * GROUND.mask.shoreStepM;
  };
  const full = 63 * GROUND.mask.shoreStepM;
  const deep = at(40.6845, -74.030);
  // Walk east from the middle of Liberty Island: the first water texel is at the
  // shore, and the distance never falls until it saturates.
  const walk = [];
  for (let k = 0; k < 120; k++) {
    const lon = -74.0445 + (k * 3) / (111320 * Math.cos((40.6892 * Math.PI) / 180));
    const p = uvIn(40.6892, lon, 14, harbor.tile);
    if (waterAt(harbor, p.u, p.v) >= 0.5) walk.push(at(40.6892, lon));
  }
  let falls = 0;
  for (let k = 1; k < walk.length; k++) if (walk[k] < walk[k - 1]) falls++;
  check(`shore distance: open harbour saturates (${full} m)`, deep === full, `deep ${deep} m`);
  check('shore distance east of Liberty Island starts at the shore and grows to the cap', walk.length > 20 && walk[0] <= 4 * GROUND.mask.shoreStepM && falls === 0 && walk[walk.length - 1] === full, `first ${walk[0]} m, last ${walk[walk.length - 1]} m, ${walk.length} wet steps, ${falls} falls`);
}
// 3b. Neighbours agree on the shore distance along their shared edges: z16 inside
// one z14 vector tile, and z14 across a vector tile edge (the neighbour vector
// tile's water fills the pad).
async function edgeAgreement(z, lat, lon, inside) {
  const t = tileAt(lat, lon, z);
  const xa = inside && t.x % 4 === 3 ? t.x - 1 : t.x;
  const n = 256, st = GROUND.mask.shoreStepM;
  const [A, B, C] = await Promise.all([[xa, t.y], [xa + 1, t.y], [xa, t.y + 1]].map(([x, y]) => buildTileMask({ z, x, y, size: n }, { fetchBytes })));
  const g = (m, i, row) => m.rgba[(row * n + i) * 4 + 1];
  let worst = 0, live = 0;
  const cmp = (a, b) => {
    if ((a >> 6 === 0) !== (b >> 6 === 0)) return; // the shore itself runs along the edge
    const da = (a & 63) * st, db = (b & 63) * st;
    if (da < 63 * st || db < 63 * st) live++;
    worst = Math.max(worst, Math.abs(da - db));
  };
  for (let row = 0; row < n; row++) cmp(g(A, n - 1, row), g(B, 0, row));
  for (let i = 0; i < n; i++) cmp(g(A, i, 0), g(C, i, n - 1)); // A's south row vs C's north row (rows south first)
  return { worst, live, texelM: A.stats.texelM };
}
{
  const a = await edgeAgreement(16, 40.6892, -74.0425, true);
  check('z16 neighbours (one vector tile) agree on the shore distance (<= 2 texels)', a.live > 10 && a.worst <= Math.max(3, 2 * a.texelM), `worst ${a.worst} m over ${a.live} edge texels short of the cap`);
  const b = await edgeAgreement(14, 40.689, -74.028, false);
  check('z14 neighbours (across a vector tile edge) agree on the shore distance (<= 2 texels)', b.live > 10 && b.worst <= Math.max(3, 2 * b.texelM), `worst ${b.worst} m over ${b.live} edge texels short of the cap, texel ${b.texelM.toFixed(1)} m`);
}
// 4. Classes.
{
  const hist = (m) => {
    const h = new Array(16).fill(0);
    for (let t = 0; t < m.size * m.size; t++) h[m.rgba[t * 4 + 2] & 15]++;
    return h;
  };
  const nyc = await mask(40.7311, -73.9892);
  const hn = hist(nyc);
  check('lower Manhattan: paved and developed texels', hn[GROUND_CLASS.paved] > 2000 && hn[GROUND_CLASS.developed] > 2000, `paved ${hn[GROUND_CLASS.paved]}, developed ${hn[GROUND_CLASS.developed]}`);
  const yos = await mask(37.72, -119.62);
  const hy = hist(yos);
  check('Yosemite Valley: wood and rock texels', hy[GROUND_CLASS.wood] > 5000 && hy[GROUND_CLASS.rock] > 1000, `wood ${hy[GROUND_CLASS.wood]}, rock ${hy[GROUND_CLASS.rock]}`);
  // 5. groundClassAt reads the texel that holds (u, v).
  let mismatch = 0;
  for (let k = 0; k < 500; k++) {
    const u = (k * 0.618034) % 1, v = (k * 0.754877) % 1;
    const n = yos.size;
    const i = Math.floor(u * n), j = Math.floor(v * n);
    if (groundClassAt(yos, u, v) !== (yos.rgba[((n - 1 - j) * n + i) * 4 + 2] & 15)) mismatch++;
  }
  check('groundClassAt reads the B low nibble of the texel holding (u, v)', mismatch === 0);
  console.log(`      build ms: harbour ${harbor.ms.toFixed(0)}, manhattan ${nyc.ms.toFixed(0)}, yosemite ${yos.ms.toFixed(0)} (node, includes decode)`);
}
console.log(`\n${failed ? 'FAILED' : 'OK'}`);
process.exit(failed ? 1 : 0);
