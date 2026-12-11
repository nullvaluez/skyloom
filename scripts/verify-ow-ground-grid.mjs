/**
 * ONE WORLD GROUND: node gate for the ground grid (lib/fly/ground/dem.js,
 * grid.js, height.js) on real Esri Terrain3D tiles.
 *
 *   node scripts/verify-ow-ground-grid.mjs
 *
 * Needs the DEM host (LERC bytes are cached under the OS temp directory, so a
 * second run is offline). Without the host and without a cache it prints SKIP
 * and exits 0: it proves nothing then, and says so.
 *
 * What it proves, on a Yosemite z14 tile and its east and south neighbours:
 *   1. vertex / index counts of a 64-cell grid with skirt; no NaN; indices in range
 *   2. every grid triangle faces up (the drawn surface is front-facing from above)
 *   3. two tiles that share an edge carry the same heights AND the same normals
 *      along it (no seam in shape or in light)
 *   4. the skirt drops max(4 m, 4 % of the tile width) below each edge vertex
 *   5. createHeightSampler().tile(z,x,y).heightAt(u,v) equals the drawn vertex
 *      height at vertices and lies on the drawn triangles between them
 *   6. ocean: a New York bight tile is flat 0 (no water clamp needed)
 *   7. the DEM level law: 64 cells -> z-2, 32 cells -> z-3, clamped to [5, 16]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDemStore, demLevelFor, demUrl } from '../lib/fly/ground/dem.js';
import { gridHeights, buildGridGeometry, gridHeightAt, tileWidthM } from '../lib/fly/ground/grid.js';
import { createHeightSampler } from '../lib/fly/ground/height.js';
import { GROUND } from '../lib/fly/ground/config.js';

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
}

const cacheDir = path.join(os.tmpdir(), 'ow-ground-dem-cache');
fs.mkdirSync(cacheDir, { recursive: true });
let network = 0;
async function fetchBytes(url) {
  const f = path.join(cacheDir, url.replace(/[^a-z0-9]+/gi, '_'));
  if (fs.existsSync(f)) {
    const b = fs.readFileSync(f);
    return b.length ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : null;
  }
  network++;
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

// Tile containing Yosemite Valley (37.72N, 119.62W) at z14.
function tileOf(lat, lon, z) {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const r = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  return { x, y };
}

const store = createDemStore({ fetchBytes });
const z = 14;
const { x, y } = tileOf(37.72, -119.62, z);

let probe;
try {
  probe = await fetchBytes(demUrl(z - 2, x >> 2, y >> 2));
} catch (e) {
  console.log(`SKIP  DEM host unreachable and no cached bytes (${e.message}); this run proves nothing`);
  process.exit(0);
}
if (!probe) {
  console.log('SKIP  DEM host answered no data for the probe tile; this run proves nothing');
  process.exit(0);
}

const N = 64;
const gA = await gridHeights(store, z, x, y, N);
const gE = await gridHeights(store, z, x + 1, y, N);
const gS = await gridHeights(store, z, x, y + 1, N);
check('grid heights resolve for the tile and its east / south neighbours', !!(gA && gE && gS));
check('DEM level for a 64-cell z14 grid is 12', gA.level === 12, `level ${gA.level}`);

const A = buildGridGeometry(gA, z, y), E = buildGridGeometry(gE, z, y), S = buildGridGeometry(gS, z, y + 1);
const GV = N + 1;
check('vertex count = (N+1)^2 + 4N', A.vertices === GV * GV + 4 * N && A.position.length === A.vertices * 3, `${A.vertices}`);
check('index count = 6N^2 + 6*4N', A.index.length === 6 * N * N + 24 * N, `${A.index.length}`);
let maxIdx = 0;
for (const i of A.index) maxIdx = Math.max(maxIdx, i);
check('indices in range', maxIdx < A.vertices, `max ${maxIdx}`);
check('no NaN in position / normal', ![...A.position, ...A.normal].some((v) => !Number.isFinite(v)));

// 2. Winding: every grid triangle's geometric normal (in metres) points up.
{
  const wM = tileWidthM(z, y);
  let down = 0;
  const P = A.position;
  for (let t = 0; t < 2 * N * N; t++) {
    const a = A.index[3 * t] * 3, b = A.index[3 * t + 1] * 3, c = A.index[3 * t + 2] * 3;
    const ux = (P[b] - P[a]) * wM, uy = (P[b + 1] - P[a + 1]) * wM, uz = P[b + 2] - P[a + 2];
    const vx = (P[c] - P[a]) * wM, vy = (P[c + 1] - P[a + 1]) * wM, vz = P[c + 2] - P[a + 2];
    const nz = ux * vy - uy * vx;
    void uz; void vz;
    if (!(nz > 0)) down++;
  }
  check('every grid triangle is counter-clockwise from above (+z face normal)', down === 0, `${down} down`);
}

// 3. Shared edges: east edge of A (i = N) vs west edge of E (i = 0); south edge of A (j = N) vs north edge of S (j = 0).
{
  let dh = 0, dn = 0;
  for (let j = 0; j <= N; j++) {
    const a = j * GV + N, e = j * GV;
    dh = Math.max(dh, Math.abs(A.position[a * 3 + 2] - E.position[e * 3 + 2]));
    for (let k = 0; k < 3; k++) dn = Math.max(dn, Math.abs(A.normal[a * 3 + k] - E.normal[e * 3 + k]));
  }
  check('east edge: heights identical with the east neighbour', dh === 0, `max dh ${dh}`);
  check('east edge: normals identical with the east neighbour', dn < 1e-6, `max dn ${dn.toExponential(2)}`);
  let sh = 0, sn = 0;
  for (let i = 0; i <= N; i++) {
    const a = N * GV + i, s = i;
    sh = Math.max(sh, Math.abs(A.position[a * 3 + 2] - S.position[s * 3 + 2]));
    // The south neighbour has a different tile width (latitude), so normals in
    // tile-local units differ by that scale; compare world-space normals.
    const wa = tileWidthM(z, y), ws = tileWidthM(z, y + 1);
    const na = [A.normal[a * 3] / wa, A.normal[a * 3 + 1] / wa, A.normal[a * 3 + 2]];
    const ns = [S.normal[s * 3] / ws, S.normal[s * 3 + 1] / ws, S.normal[s * 3 + 2]];
    const la = Math.hypot(...na), ls = Math.hypot(...ns);
    for (let k = 0; k < 3; k++) sn = Math.max(sn, Math.abs(na[k] / la - ns[k] / ls));
  }
  check('south edge: heights identical with the south neighbour', sh === 0, `max dh ${sh}`);
  check('south edge: world normals agree with the south neighbour (<1e-3)', sn < 1e-3, `max dn ${sn.toExponential(2)}`);
}

// 4. Skirt.
{
  const want = Math.max(GROUND.grid.skirtMinM, GROUND.grid.skirtK * tileWidthM(z, y));
  let worst = 0;
  const base = GV * GV;
  for (let r = 0; r < 4 * N; r++) {
    const d = base + r;
    let best = Infinity;
    // its source vertex has the same x, y
    for (let v = 0; v < base; v++) {
      if (A.position[v * 3] === A.position[d * 3] && A.position[v * 3 + 1] === A.position[d * 3 + 1]) {
        best = Math.min(best, Math.abs(A.position[v * 3 + 2] - A.position[d * 3 + 2] - want));
      }
    }
    worst = Math.max(worst, best);
  }
  check('skirt drops max(4 m, 4% tile width) under every edge vertex', worst < 1e-3, `drop ${want.toFixed(1)} m, worst error ${worst}`);
}

// 5. Height sampler = drawn surface.
{
  const sampler = createHeightSampler({ store });
  const t = await sampler.tile(z, x, y);
  let dv = 0;
  for (let j = 0; j <= N; j += 7) for (let i = 0; i <= N; i += 5) dv = Math.max(dv, Math.abs(t.heightAt(i / N, j / N) - A.position[(j * GV + i) * 3 + 2]));
  check('heightAt at vertices equals the drawn vertex height', dv < 1e-3, `max ${dv}`);
  // Between vertices: the point lies on the triangle plane through the three drawn vertices.
  let dm = 0;
  for (let k = 0; k < 200; k++) {
    const u = (k * 0.6180339887) % 1, v = (k * 0.7548776662) % 1;
    const h = t.heightAt(u, v);
    const h2 = gridHeightAt(gA, u, v);
    dm = Math.max(dm, Math.abs(h - h2));
  }
  check('heightAt between vertices is the drawn triangle interpolation', dm < 1e-6, `max ${dm}`);
  // The drawn diagonal: the gridIndex split is (a,c,b),(b,c,d) = the b-c diagonal.
  const cellU = 0.5 / N, cellV = 0.5 / N; // centre of cell (0,0) lies ON the b-c diagonal
  const a0 = A.position[2], b0 = A.position[5], c0 = A.position[GV * 3 + 2];
  check('heightAt on the cell diagonal = mean of its two diagonal vertices', Math.abs(t.heightAt(cellU, cellV) - (b0 + c0) / 2) < 1e-3, `a ${a0.toFixed(1)}`);
}

// 6. Ocean: flat zero, no clamp needed.
{
  const o = tileOf(40.3, -73.6, 12);
  const g = await gridHeights(store, 12, o.x, o.y, 32);
  let mx = 0;
  for (const h of g.h) mx = Math.max(mx, Math.abs(h));
  check('open ocean tile (New York bight z12) is flat 0', g && mx === 0, `max |h| ${mx}`);
}

// 7. Level law.
// The finer regional pack (orchestrator: "Yosemite must not get coarser"): the
// showcase USGS 3DEP heights replace the world DEM inside the pack, feathered to
// it at the pack edge, at the SAME vertices, and the shared tile edges still agree.
{
  const { loadFineField } = await import('../lib/fly/ground/fine.js');
  const { sampleElevation } = await import('../lib/fly/showcase-elevation-core.js');
  const diskFetch = async (u) => {
    const f = path.join(path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), 'public', u);
    const buf = fs.readFileSync(f);
    return { ok: true, status: 200, json: async () => JSON.parse(buf.toString('utf8')), arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
  };
  const field = await loadFineField({ root: '/regions/yosemite-v1', size: 2048 }, diskFetch);
  check('fine pack loads (2048 variant)', !!field && field.width === 2048, field ? `${field.width}x${field.height}` : 'null');
  if (field) {
    const zf = 16;
    const t = tileOf(37.7459, -119.5332, zf); // Half Dome, deep inside the pack
    const fA = await gridHeights(store, zf, t.x, t.y, N, field);
    const fE = await gridHeights(store, zf, t.x + 1, t.y, N, field);
    const plain = await gridHeights(store, zf, t.x, t.y, N, null);
    check('fine grid blends the pack (fine: true) and moves heights', fA.fine === true && fA.h.some((h, i) => Math.abs(h - plain.h[i]) > 1), `max |d| ${Math.max(...fA.h.map((h, i) => Math.abs(h - plain.h[i]))).toFixed(1)} m`);
    // A vertex deep inside the pack equals the pack's own sample there.
    const W = 40075016.68557849 / 2 ** zf, x0 = t.x * W - 20037508.342789244, y1 = 20037508.342789244 - t.y * W;
    const i = 20, j = 30, w = N + 3;
    const want = sampleElevation(field, x0 + (i / N) * W, y1 - (j / N) * W);
    check('inside the pack a vertex is the pack height', Math.abs(fA.h[(j + 1) * w + (i + 1)] - want) < 1e-3, `${fA.h[(j + 1) * w + (i + 1)].toFixed(2)} vs ${want.toFixed(2)}`);
    let dh = 0;
    for (let jj = 0; jj <= N; jj++) dh = Math.max(dh, Math.abs(fA.h[(jj + 1) * w + (N + 1)] - fE.h[(jj + 1) * w + 1]));
    check('fine grid: east edge heights identical with the east neighbour', dh === 0, `max dh ${dh}`);
    const { createHeightSampler } = await import('../lib/fly/ground/height.js');
    const hs = createHeightSampler({ store, fine: { root: '/regions/yosemite-v1', size: 2048 }, fineFetch: diskFetch });
    const ht = await hs.tile(zf, t.x, t.y);
    check('height sampler with the same fine pack answers the drawn fine grid', ht.fine === true && Math.abs(ht.heightAt(i / N, j / N) - fA.h[(j + 1) * w + (i + 1)]) < 1e-3);
  }
}

// The shading normal map (z >= 15): the DEM at the tile's own level, continuous
// across the shared tile edge (vertex-registered texels), pointing up.
{
  const { gridNormalMap } = await import('../lib/fly/ground/grid.js');
  if (gridNormalMap) {
    const zn = 15;
    const t = tileOf(37.734, -119.637, zn); // El Capitan
    const R = 256;
    const nA = await gridNormalMap(store, zn, t.x, t.y, R);
    const nE = await gridNormalMap(store, zn, t.x + 1, t.y, R);
    check('normal map resolves at the tile level', !!nA && nA.level === zn && nA.data.length === (R + 1) * (R + 1) * 2, nA ? `level ${nA.level}` : 'null');
    if (nA && nE) {
      let d = 0;
      for (let r = 0; r <= R; r++) for (let c = 0; c < 2; c++) d = Math.max(d, Math.abs(nA.data[(r * (R + 1) + R) * 2 + c] - nE.data[(r * (R + 1)) * 2 + c]));
      check('normal map: east edge texels identical with the east neighbour', d === 0, `max d ${d}`);
      const dec = (b) => { const s = b / 255 * 2 - 1; return s * Math.abs(s); };
      let steep = 0, bad = 0;
      for (let i = 0; i < nA.data.length; i += 2) {
        const ex = dec(nA.data[i]), ny = dec(nA.data[i + 1]);
        const up2 = 1 - ex * ex - ny * ny;
        if (up2 < -0.02) bad++;
        if (up2 < 0.5 * 0.5) steep++;
      }
      check('normal map decodes to unit normals pointing up', bad === 0, `${bad} invalid`);
      check('El Capitan tile has steep texels (>60 deg) in its normal map', steep > 200, `${steep} steep texels`);
      // At the grid's own resolution the map is the drawn vertex normal in world units
      // (so the shader's map normal and three's vertex normal agree in sign and axes).
      const n64 = await gridNormalMap(store, zn, t.x, t.y, 64);
      const g64 = buildGridGeometry(await gridHeights(store, zn, t.x, t.y, 64), zn, t.y);
      const Wt = 40075016.68557849 / 2 ** zn;
      let worst = 0;
      for (let j = 0; j <= 64; j += 4) for (let i = 0; i <= 64; i += 4) {
        const v = j * 65 + i;
        // tile-local normal -> world units (x, y scaled by the tile width), renormalised
        const lx = g64.normal[v * 3] / Wt, ly = g64.normal[v * 3 + 1] / Wt, lz = g64.normal[v * 3 + 2];
        const L = Math.hypot(lx, ly, lz);
        const o = ((64 - j) * 65 + i) * 2;
        worst = Math.max(worst, Math.abs(dec(n64.data[o]) - lx / L), Math.abs(dec(n64.data[o + 1]) - ly / L));
      }
      check('normal map at the grid resolution = the drawn vertex normal in world units (8-bit)', worst < 0.02, `worst ${worst.toFixed(4)}`);
    }
  }
}

check('demLevelFor(14, 64) = 12, (14, 32) = 11, (18, 64) = 16, (6, 32) = 5',
  demLevelFor(14, 64) === 12 && demLevelFor(14, 32) === 11 && demLevelFor(18, 64) === 16 && demLevelFor(6, 32) === 5);

console.log(`\n${failed ? 'FAILED' : 'OK'}  (${network} DEM tiles fetched, cache ${cacheDir})`);
process.exit(failed ? 1 : 0);
