/**
 * WILD EARTH B (FOREST), worker half: detail 'wild-forest'.
 *
 * Asked for only while the flag is on (lib/fly/wild/forest-engine.js); no
 * other detail reads anything here. The request carries every tunable
 * (`options.wildForest`), so the worker reads no flag.
 *
 *   ring 'near' (z14): one record per tree, a jittered lattice over the tile,
 *     closed where WorldCover (10 m) says tree cover, with the canopy
 *     lattice's own keep-outs: roofs, roads, water, runways, monuments.
 *   ring 'far' (z12): one record per stand of about seven crowns, from the same
 *     two sources at that zoom.
 *
 * Rows are written once in the form the GPU reads: a block grid over the tile,
 * and inside each block an order in which the first N rows are an even
 * thinning of all of them (the lattice's Bayer index plus a hash), so a
 * renderer draws fewer trees by drawing a prefix.
 *
 * out.wildForest = {
 *   rows    Uint32Array, 4 words a tree, padded to lines of 2048 trees:
 *           [x16 | z16 << 16]                    tile-local, 0..65535 over the span
 *           [radius8 | height8 | form8 | hash8]  radius / 0.12 m, height / 0.25 m
 *           [rank16 | cover8 | tone8]            rank within the block, 0..65535
 *           [cell8 | yaw8 | site8 | 0]           near-list cell, heading, context
 *   blocks  Uint32Array [start, count] per block (row-major, n x n)
 *   nearIds, nearAt   (near ring) row numbers grouped by cell (16 x 16) then
 *           form: cell c, form f holds nearIds[nearAt[c * 16 + f] ..
 *           nearAt[c * 16 + f + 1]], for the instanced models close to the eye
 *   cover   Uint8Array 32 x 32, tree share, for reading the photo's season
 *   stats   }
 */
import { airportSceneryMask } from '../../airport-scenery-mask';
import { findAirportSurface } from '../../operations-airports';
import { DECIDUOUS, FORMS, STAND_BROAD, STAND_CONIFER, STAND_TROPIC, TREE_FORMS, SPRUCE, CYPRESS, EMERGENT, PALM, SHRUB, SCRUB, SNAG, formWeights, treelineScale } from '../../wild/forest-species';
import { fillPolygonFast, stampLine, blocked, chamfer, paintLayer, paintMonumentDiscs, hashU, hash2, RASTER, ROAD_W, WATERWAY_W, BARE_LAND, PARK_GRASS, OPEN_USE } from './ground-canopy';
import { loadWorldCover } from '../../world-cover';
import { forestPhoto as readPhoto, photoPixels, startPhoto } from '../../wild/forest-photo';
import { withReason, transferResult } from './result';
import { plantForest } from '../../finish/nature/plant';

const C_RES = 1, C_FARM = 2, C_PARK = 3, C_WOOD = 4, C_COMM = 5, C_OPEN = 6;
export const RADIUS_STEP = 0.12, HEIGHT_STEP = 0.25;

/** The ground photo of a tile, off the main thread (wild/forest-photo.js). */
export async function forestPhoto(request) { const r = await readPhoto(request); return transferResult(r, [r.data.buffer]); }

/** WILD_COVER: what a tile will need that its height does not decide, started early. `map` fetches its vector tile. */
export function forestAhead({ z, x, y, urls, landCover }, map) {
  map().catch(() => {}); if (urls) startPhoto(urls);
  loadWorldCover(z, x, y, { route: landCover, ahead: true });
}

let coverMs = 0;
/**
 * The tile's tree cover. The provider answers in anything from a tenth of a
 * second to half a minute; the z12 tile the far ring reads covers sixteen near
 * tiles, so a slow day costs their edges some sharpness and not their trees.
 */
export async function forestCover(z, x, y, options = {}, route) {
  const [cover, photo] = await Promise.all([coverOf(z, x, y, { noCover: options.noCover, route }), options.urls ? photoPixels(options.urls).catch(() => null) : null]);
  options.photo = photo; // FINISH LINE (NATURE): where the conifers stand
  return cover;
}
async function coverOf(z, x, y, { noCover, route }) {
  if (noCover) return null; // a sketch from the vector map alone
  const timed = async (z, x, y, options) => { const t = performance.now(), c = await loadWorldCover(z, x, y, { ...options, route }), ms = performance.now() - t; if (!c || ms > 30) coverMs = coverMs * .6 + .4 * (c ? ms : 8000); return c; };
  const own = z <= 12 || coverMs < 1500 ? await timed(z, x, y, z <= 12 ? { timeoutMs: 25000 } : undefined) : null;
  if (own || z <= 12) return own;
  const d = z - 12, n = 1 << d, wide = await timed(12, x >> d, y >> d, { timeoutMs: 25000 });
  if (!wide) return null;
  coverMs *= .9; // try the sharp tiles again before long
  const out = new Uint8Array(256 * 256), ox = (x & n - 1) * (256 >> d), oy = (y & n - 1) * (256 >> d);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) out[j * 256 + i] = wide[(oy + (j >> d)) * 256 + ox + (i >> d)];
  return out;
}

/** Order of a lattice cell in an 8 x 8 ordered thinning, 0..63. */
export function bayer8(x, y) {
  let v = 0;
  for (let bit = 0; bit < 3; bit++) { const a = (x >> bit) & 1, b = (y >> bit) & 1; v |= ((a ^ b) << 1 | b) << (2 * (2 - bit)); }
  return v;
}

/**
 * `vnoise(x, y, z)` (ground-canopy.js) over a rectangle, for one z, bit for bit.
 * A tile asks for it once a tree and a form, but touches only a few hundred
 * lattice corners, so their hashes are worked out once.
 */
export function noiseOver(x0, x1, y0, y1, z) {
  const ax = Math.floor(x0) - 1, ay = Math.floor(y0) - 1, w = Math.floor(x1) + 3 - ax, h = Math.floor(y1) + 3 - ay, iz = Math.floor(z), at = new Float64Array(w * h * 2);
  let fz = z - iz; fz = fz * fz * (3 - 2 * fz);
  for (let c = 0; c < 2; c++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) at[(j * w + i) * 2 + c] = hash2(Math.imul(ax + i, 73856093) ^ Math.imul(ay + j, 19349663), Math.imul(iz + c, 83492791));
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), o = ((iy - ay) * w + ix - ax) * 2, p = o + w * 2;
    let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = at[o] + (at[o + 2] - at[o]) * fx, b = at[p] + (at[p + 2] - at[p]) * fx, c = at[o + 1] + (at[o + 3] - at[o + 1]) * fx, d = at[p + 1] + (at[p + 3] - at[p + 1]) * fx;
    const near = a + (b - a) * fy, far = c + (d - c) * fy;
    return near + (far - near) * fz;
  };
}

const BUCKETS = 1024, bucket = new Uint32Array(BUCKETS + 1);
/** order[0..m) = the row numbers by key (0 to 2), equal keys in row order: buckets first, then the few neighbours still out of place. */
export function sortByKey(key, m, order) {
  bucket.fill(0); for (let i = 0; i < m; i++) bucket[(key[i] * 512 | 0) + 1]++;
  for (let b = 1; b < BUCKETS; b++) bucket[b] += bucket[b - 1];
  for (let i = 0; i < m; i++) order[bucket[key[i] * 512 | 0]++] = i;
  for (let i = 1; i < m; i++) { const v = order[i], k = key[v]; let j = i; for (; j > 0 && key[order[j - 1]] > k; j--) order[j] = order[j - 1]; order[j] = v; }
}

export function context(vt, far) {
  const ctx = new Uint8Array(256 * 256);
  paintLayer(vt, 'landuse', ctx, 256, (p) =>
    p.class === 'residential' || p.class === 'suburb' ? C_RES
      : p.class === 'commercial' || p.class === 'retail' || p.class === 'industrial' ? C_COMM
        : p.class === 'cemetery' ? C_PARK : 0);
  paintLayer(vt, 'landcover', ctx, 256, (p) =>
    p.class === 'farmland' ? C_FARM : p.class === 'grass' && PARK_GRASS.has(p.subclass) ? C_PARK : 0);
  if (!far) paintLayer(vt, 'park', ctx, 256, (p) => (p.class === 'park' || p.class === 'garden' ? C_PARK : 0));
  paintLayer(vt, 'landcover', ctx, 256, (p) => (p.class === 'wood' || p.class === 'forest' ? C_WOOD : 0));
  paintLayer(vt, 'landuse', ctx, 256, (p) => (OPEN_USE.has(p.class) ? C_OPEN : 0));
  paintLayer(vt, 'landcover', ctx, 256, (p) => (BARE_LAND.has(p.class) || BARE_LAND.has(p.subclass) ? C_OPEN : 0));
  return ctx;
}

/** What no tree may stand on: roads, water, runways (block) and roofs (bld). */
export function keepOut(tileCtx, cfg, mPerCell, far) {
  const { vt } = tileCtx, block = new Uint8Array(RASTER * RASTER), bld = new Uint8Array(RASTER * RASTER);
  const lines = (name, half) => {
    const L = vt.layers[name];
    if (L) for (let i = 0; i < L.length; i++) {
      const f = L.feature(i);
      if (f.type !== 2 || f.properties.brunnel === 'tunnel') continue;
      const h = half(f.properties);
      if (h) for (const line of f.loadGeometry()) stampLine(block, RASTER, line, L.extent, h / mPerCell, 1);
    }
  };
  const areas = (name, target, only = () => true) => {
    const L = vt.layers[name];
    if (L) for (let i = 0; i < L.length; i++) { const f = L.feature(i); if (f.type === 3 && only(f.properties)) fillPolygonFast(target, RASTER, f.loadGeometry(), L.extent, 1); }
  };
  lines('transportation', (p) => ROAD_W[p.class] && ROAD_W[p.class] / 2 + (p.class === 'path' || p.class === 'track' ? 0 : cfg.kerbM));
  areas('water', block);
  if (!far) lines('waterway', (p) => (WATERWAY_W[p.class] ?? 3) / 2 + 1);
  areas('aeroway', block);
  lines('aeroway', (p) => (p.class === 'runway' ? 30 + cfg.runwayClearM : p.class === 'taxiway' ? 20 : 8));
  let built = 0;
  if (!far) { areas('building', bld); areas('ruins', bld, (p) => p.class === 'stone'); // finish/homes/ruins/find.js
    built = paintMonumentDiscs(bld, RASTER, tileCtx) + (vt.layers.building?.length ?? 0); }
  return { block, wall: built ? chamfer(bld, RASTER, 24) : null };
}

export function buildWildForest(tileCtx) {
  if (tileCtx.options.wildForest.nature) return plantForest(tileCtx);
  const t0 = performance.now(), cfg = tileCtx.options.wildForest, far = cfg.ring === 'far';
  const { vt, tileSpan, k, z, x, y } = tileCtx;
  const out = { empty: true, tessMs: 0, v: tileCtx.v };
  const cover = tileCtx.worldCover || null, trueSpan = tileSpan / k, mPerCell = trueSpan / RASTER;
  const n2 = 2 ** z, lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n2))) * 180) / Math.PI, lon = ((x + 0.5) / n2) * 360 - 180;
  // Without the cover raster a real forest would read as bare ground: ask again before settling for less.
  if (!cover && !cfg.noCover && lat > -60 && lat < 83) return withReason(out, 'cover');
  let wcTree = 0, wcBuilt = 0, wcBare = 0, wcAll = 0;
  if (cover) for (let i = 0; i < cover.length; i++) {
    const c = cover[i]; if (!c) continue; wcAll++;
    if (c === 10 || c === 95) wcTree++; else if (c === 50) wcBuilt++; else if (c === 60 || c === 20 || c === 100) wcBare++;
  }
  const arid = wcAll > 0 && wcBare / wcAll > 0.3 && wcTree / wcAll < 0.06;
  const ctx = context(vt, far);
  if (cover && !wcTree && !ctx.some((c) => c === C_WOOD || !far && (c === C_PARK || c === C_RES || c === C_COMM)) && (far || !cover.includes(20) && !cover.includes(50))) return withReason(out, 'zero');
  const { block, wall } = keepOut(tileCtx, cfg, mPerCell, far);
  const airport = airportSceneryMask(vt, 128, trueSpan, false, tileCtx);
  const E = cfg.elev;
  const altAt = (u, v) => {
    if (!E) return NaN;
    const fx = Math.min(3.999, Math.max(0, u * 4)), fy = Math.min(3.999, Math.max(0, v * 4)), i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, o = j * 5 + i;
    return (E[o] * (1 - a) + E[o + 1] * a) * (1 - b) + (E[o + 5] * (1 - a) + E[o + 6] * a) * b;
  };
  // One species table per block of the tile: height above the sea changes it.
  const W = new Float32Array(TREE_FORMS), B = cfg.blocks, mixes = new Map();
  const mixAt = (u, v, site) => {
    const key = (((v * 8) | 0) * 8 + ((u * 8) | 0)) * 3 + site;
    let m = mixes.get(key);
    if (!m) {
      const alt = altAt(u, v); formWeights(lat, lon, alt, site, arid, W);
      mixes.set(key, m = { w: Float32Array.from(W), con: 0, trop: 0, scale: treelineScale(lat, alt) });
      let t = 0; for (let f = 0; f < TREE_FORMS; f++) { t += W[f]; if (f >= SPRUCE && f <= CYPRESS) m.con += W[f]; if (f >= EMERGENT && f <= PALM) m.trop += W[f]; }
      m.con /= t || 1; m.trop /= t || 1;
    }
    return m;
  };
  const con = mixAt(.5, .5, 0).con, spacing = far ? cfg.spacingM : cfg.spacingM * (1 - .14 * con);
  const n = Math.max(B * 2, Math.round(trueSpan / spacing / B) * B), per = n / B, gx0 = x * n, gy0 = y * n;
  const treeAt = (cx, cy) => { const c = cover[Math.min(255, Math.max(0, cy)) * 256 + Math.min(255, Math.max(0, cx))]; return c === 10 || c === 95 ? 1 : 0; };
  // Share of tree cover around a point: a soft edge where the raster has a step.
  const support = (u, v) => {
    const fx = u * 256 - .5, fy = v * 256 - .5, i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j;
    const bil = (treeAt(i, j) * (1 - a) + treeAt(i + 1, j) * a) * (1 - b) + (treeAt(i, j + 1) * (1 - a) + treeAt(i + 1, j + 1) * a) * b;
    return .6 * bil + .1 * (treeAt(i - 1, j) + treeAt(i + 2, j + 1) + treeAt(i, j - 1) + treeAt(i + 1, j + 2));
  };
  const mx0 = (tileCtx.cx - tileSpan / 2) / k, mz0 = (tileCtx.cz - tileSpan / 2) / k;
  const noise = (scale, shift, z) => noiseOver(mx0 / scale + shift, (mx0 + trueSpan) / scale + shift, mz0 / scale, (mz0 + trueSpan) / scale, z);
  const aged = noise(85, 0, 12), stands = far ? noise(420, 0, 5) : null, kinds = [];
  const rows = new Uint32Array(n * n * 4), blocks = new Uint32Array(B * B * 2), key = new Float64Array(per * per), tmp = new Uint32Array(per * per * 4), order = new Uint32Array(per * per);
  const stats = { lattice: n * n, trees: 0, keepOut: 0, forms: new Uint32Array(FORMS.length), con: +con.toFixed(3) };
  let total = 0;
  for (let bj = 0; bj < B; bj++) for (let bi = 0; bi < B; bi++) {
    let m = 0;
    for (let jj = 0; jj < per; jj++) for (let ii = 0; ii < per; ii++) {
      const i = bi * per + ii, j = bj * per + jj, s = hashU(gx0 + i, (gy0 + j) ^ 0x2f6e2b1);
      const u = (i + .5 + (hash2(s, 1) - .5) * cfg.jitter) / n, v = (j + .5 + (hash2(s, 2) - .5) * cfg.jitter) / n;
      const cx = Math.min(255, (u * 256) | 0), cy = Math.min(255, (v * 256) | 0), wc = cover ? cover[cy * 256 + cx] : 0, c = ctx[cy * 256 + cx];
      let p = 0, site = 0, sup = 1;
      if (wc === 80 || wc === 70 || wc === 60 || c === C_OPEN) p = 0;
      else if (wc === 10 || wc === 95) { sup = support(u, v); p = cfg.pTree * Math.min(1, .25 + 1.05 * sup); if (c === C_RES || wcBuilt > wcAll * .3 && c !== C_WOOD) { site = 1; p *= .8; } }
      else if (c === C_WOOD) { sup = cover ? support(u, v) : 1; p = cfg.pWood * (.35 + .65 * sup); }
      else if (far) p = cover && c !== C_FARM && (sup = support(u, v)) > .3 ? cfg.pTree * sup * .6 : 0;
      else if (c === C_FARM) p = 0;
      else if (c === C_PARK) { p = cfg.pPark; site = 1; }
      else if (c === C_RES) { p = arid ? cfg.pYard * .45 : cfg.pYard; site = 1; }
      else if (wc === 20) { p = cfg.pShrub; site = 2; }
      else if (c === C_COMM) { p = cfg.pComm; site = 1; }
      else if (wc === 50) { p = cfg.pBuilt; site = 1; }
      if (p <= 0 || hash2(s, 3) >= p) continue;
      const rx = Math.min(RASTER - 1, (u * RASTER) | 0), ry = Math.min(RASTER - 1, (v * RASTER) | 0), ri = ry * RASTER + rx;
      if (blocked(block, rx, ry) || wall && wall[ri] < cfg.wallClearM / mPerCell * 3 || airport?.[Math.min(127, (v * 128) | 0) * 128 + Math.min(127, (u * 128) | 0)]) { stats.keepOut++; continue; }
      const wx = tileCtx.cx + (u - .5) * tileSpan, wz = tileCtx.cz + (v - .5) * tileSpan;
      if (findAirportSurface(wx, wz, 15)) { stats.keepOut++; continue; }
      const mix = mixAt(u, v, site), mx = wx / k, mz = wz / k;
      // Stands: trees of a kind and of an age grow together.
      let form = 0, total1 = 0, pick;
      if (far) {
        const nz = stands(mx / 420, mz / 420) * .9 + .05;
        form = mix.trop > .5 ? STAND_TROPIC : nz < mix.con ? STAND_CONIFER : STAND_BROAD;
      } else {
        for (let f = 0; f < TREE_FORMS; f++) if (mix.w[f]) { const nz = (kinds[f] ??= noise(130, f * 5.3, f * 1.7))(mx / 130 + f * 5.3, mz / 130); W[f] = mix.w[f] * (.12 + 3.2 * nz * nz * nz); total1 += W[f]; } else W[f] = 0;
        for (pick = hash2(s, 4) * total1; form < TREE_FORMS - 1 && (pick -= W[form]) >= 0;) form++;
      }
      const F = FORMS[form], low = form === SHRUB || form === SCRUB;
      const age = .42 * hash2(s, 5) + .40 * aged(mx / 85, mz / 85) + .18 * sup, size = low ? .6 + .8 * hash2(s, 5) : (.66 + .56 * age) * mix.scale;
      let r = F.r * size * (site === 1 && !low ? .92 : 1), h = F.h * size * (site === 1 && !low ? .66 : 1) * (.9 + .2 * hash2(s, 7));
      if (form === SNAG) h *= .7 + .5 * hash2(s, 9);
      if (wall) { const w = wall[ri] / 3 * mPerCell + 1; if (r > w) { h *= .5 + .5 * w / r; r = Math.max(1, w); } }
      const o = m * 4, cell = ((v * 16) | 0) * 16 + ((u * 16) | 0);
      tmp[o] = (Math.min(65535, (u * 65536) | 0) | Math.min(65535, (v * 65536) | 0) << 16) >>> 0;
      tmp[o + 1] = (Math.min(255, Math.round(r / RADIUS_STEP)) | Math.min(255, Math.round(h / HEIGHT_STEP)) << 8 | form << 16 | (hashU(s, 11) & 255) << 24) >>> 0;
      tmp[o + 2] = (Math.round(255 * Math.min(1, sup)) << 16 | (hashU(s, 12) & 255) << 24) >>> 0;
      tmp[o + 3] = (cell | (hashU(s, 13) & 255) << 8 | site << 16) >>> 0;
      // Conspicuous trees outlast shrubs as a block thins.
      key[m] = (low ? 1 : 0) + .7 * bayer8(gx0 + i & 7, gy0 + j & 7) / 64 + .3 * hash2(s, 21);
      m++; stats.forms[form]++;
    }
    blocks[(bj * B + bi) * 2] = total; blocks[(bj * B + bi) * 2 + 1] = m;
    sortByKey(key, m, order);
    for (let q = 0; q < m; q++) {
      const from = order[q] * 4, to = (total + q) * 4;
      rows[to] = tmp[from]; rows[to + 1] = tmp[from + 1]; rows[to + 2] = (tmp[from + 2] | Math.min(65535, Math.floor((q + .5) / m * 65536))) >>> 0; rows[to + 3] = tmp[from + 3];
    }
    total += m;
  }
  if (!total) return withReason(out, 'zero');
  const share = new Uint8Array(32 * 32);
  if (cover) for (let cy = 0; cy < 32; cy++) for (let cx = 0; cx < 32; cx++) { let t = 0; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) t += treeAt(cx * 8 + i, cy * 8 + j); share[cy * 32 + cx] = Math.round(t / 64 * 255); }
  let leafy = 0; for (let f = 0; f < FORMS.length; f++) if (DECIDUOUS[f]) leafy += stats.forms[f];
  let near = null;
  if (!far) {
    const nearAt = new Uint32Array(256 * TREE_FORMS + 1), nearIds = new Float32Array(total), slot = (i) => (rows[i * 4 + 3] & 255) * TREE_FORMS + (rows[i * 4 + 1] >>> 16 & 255);
    for (let i = 0; i < total; i++) nearAt[slot(i) + 1]++;
    for (let i = 1; i < nearAt.length; i++) nearAt[i] += nearAt[i - 1];
    const next = nearAt.slice(); for (let i = 0; i < total; i++) nearIds[next[slot(i)]++] = i;
    near = { nearIds, nearAt };
  }
  const padded = new Uint32Array(Math.ceil(total / 2048) * 2048 * 4); padded.set(rows.subarray(0, total * 4)); // whole texture lines
  const result = { rows: padded, blocks, ...near, cover: share, stats: { ...stats, forms: Array.from(stats.forms), trees: total, deciduous: +(leafy / total).toFixed(3), spacing: +(trueSpan / n).toFixed(2), arid, ms: +(performance.now() - t0).toFixed(1) } };
  out.empty = false; out.wildForest = result; out.tessMs = performance.now() - t0;
  return transferResult(out, [result.rows.buffer, blocks.buffer, share.buffer, ...(near ? [near.nearIds.buffer, near.nearAt.buffer] : [])]);
}
