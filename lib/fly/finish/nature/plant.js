/**
 * NATURE, in the vector worker: where trees stand and which. Called by
 * buildWildForest (lib/fly/toy-world/worker/wild-forest.js), whose header
 * describes the rows this returns; the placement is new:
 *
 *   - mapped lawns, meadows and pitches are open, with trees near their rim only;
 *   - a wood is stands of one age: thickets of young trees, the closed middle, old giants far apart, and gaps where one fell;
 *   - species come from species.js, in patches, by what they like: ravine or ridge, shade or sun (place-facts.js), and conifers where the photo shows them;
 *   - where the cover ends, shrubs and young trees run out into the open.
 */
import { airportSceneryMask } from '../../airport-scenery-mask.js';
import { findAirportSurface } from '../../operations-airports.js';
import { portLand, portsAt } from '../land/ports.js';
import { landmarkGround } from '../landmarks/outlines.js';
import { RASTER, blocked, chamfer, fillPolygonFast, hash2, hashU } from '../../toy-world/worker/ground-canopy.js';
import { bayer8, context, keepOut, noiseOver, sortByKey, RADIUS_STEP, HEIGHT_STEP } from '../../toy-world/worker/wild-forest.js';
import { transferResult, withReason } from '../../toy-world/worker/result.js';
import { gardenOf } from './guests.js';
import { herds } from './herds.js';
import { nearLists } from './near-list.js';
import { crops, lines, orchards } from './orchards.js';
import { needlesIn, shapeOf } from './place-facts.js';
import { rowsAt } from './rock-regions.js';
import { factsOf, placeOf } from '../atlas/index.js';
import { TREES } from '../atlas/trees.js';
import { lookNear } from '../city/blocks/looks.js';
import { streetTrees } from './street-trees.js';
import { BEECH, BEECH_HELD, COW, CYPRESS, DECIDUOUS, EMERGENT, FORMS, JUNIPER, LIKES, LOG, OAK, OAK_HELD, PALM, PINE, SCRUB, SHRUB, SNAG, SPRUCE, STAND_BROAD, STAND_CONIFER, STAND_MIXED, STAND_TROPIC, THICKET, TREE_FORMS, YOUNG, formWeights, mixOf, treelineScale } from './species.js';

const C_RES = 1, C_FARM = 2, C_PARK = 3, C_WOOD = 4, C_COMM = 5, C_OPEN = 6;
const LAWN = new Set(['grass', 'village_green', 'recreation_ground', 'meadow']), FIELD = new Set(['pitch', 'track', 'playground', 'stadium', 'cemetery']);
/** Metres from the rim of a lawn over which its trees thin out. */
const RIM = [5, 13];
/**
 * Far off trees stand in groves of nine, and a street under groves is a wood with no house in it. Where there is anything built within 100 m
 * each stands alone. The land cover calls a square of ten metres a tree when some of it is: of what it says a third to a half are crowns.
 * share: of a lattice of 21 m, on bare lawns and for every tenth of trees round it; r, h: how large they grow, in a new estate and under old oaks.
 */
const TOWN = { built: 0.07, share: [0.28, 0.75], r: [0.94, 0.64], h: [0.86, 0.56], works: 0.3 };
const isConifer = (f) => f >= SPRUCE && f <= CYPRESS || f === JUNIPER, clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Of the 256 x 256 cells of the land cover within `reach` cells of each: how many are such, 0..1. */
function shareRound(cover, reach, such) {
  const N = 256, sum = new Float32Array((N + 1) * (N + 1)), out = new Float32Array(N * N), at = (v) => Math.max(0, Math.min(N, v));
  for (let j = 0; j < N; j++) for (let i = 0, row = 0; i < N; i++) { row += such(cover[j * N + i]) ? 1 : 0; sum[(j + 1) * (N + 1) + i + 1] = sum[j * (N + 1) + i + 1] + row; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x0 = at(i - reach), x1 = at(i + reach + 1), y0 = at(j - reach) * (N + 1), y1 = at(j + reach + 1) * (N + 1); out[j * N + i] = (sum[y1 + x1] - sum[y0 + x1] - sum[y1 + x0] + sum[y0 + x0]) / ((x1 - x0) * (y1 - y0) / (N + 1)); }
  return out;
}

/** Distance (chamfer, thirds of a cell) from the rim into every mapped lawn; 0 outside. */
function lawns({ vt }, mPerCell) {
  const mask = new Uint8Array(RASTER * RASTER); let any = false;
  for (const [name, set, key] of [['landcover', LAWN, 'subclass'], ['landuse', FIELD, 'class']]) {
    const L = vt.layers[name];
    if (L) for (let i = 0; i < L.length; i++) { const f = L.feature(i); if (f.type === 3 && set.has(f.properties[key])) { fillPolygonFast(mask, RASTER, f.loadGeometry(), L.extent, 1); any = true; } }
  }
  if (!any) return null;
  // A wood drawn inside a park's grass is a wood.
  const L = vt.layers.landcover; for (let i = 0; i < (L?.length ?? 0); i++) { const f = L.feature(i); if (f.type === 3 && f.properties.class === 'wood') fillPolygonFast(mask, RASTER, f.loadGeometry(), L.extent, 0); }
  for (let i = 0; i < mask.length; i++) mask[i] = mask[i] ? 0 : 1;
  return chamfer(mask, RASTER, Math.ceil(RIM[1] / mPerCell) + 1);
}

export function plantForest(tileCtx) {
  const t0 = performance.now(), cfg = tileCtx.options.wildForest, far = cfg.ring === 'far';
  const { vt, tileSpan, k, z, x, y } = tileCtx, out = { empty: true, tessMs: 0, v: tileCtx.v };
  const cover = tileCtx.worldCover || null, trueSpan = tileSpan / k, mPerCell = trueSpan / RASTER;
  const n2 = 2 ** z, lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n2))) * 180) / Math.PI, lon = ((x + 0.5) / n2) * 360 - 180;
  // Without the cover raster a real forest would read as bare ground: ask again before settling for less.
  if (!cover && !cfg.noCover && lat > -60 && lat < 83) return withReason(out, 'cover');
  let wcTree = 0, wcBuilt = 0, wcBare = 0, wcAll = 0;
  if (cover) for (const c of cover) { if (!c) continue; wcAll++; if (c === 10 || c === 95) wcTree++; else if (c === 50) wcBuilt++; else if (c === 60 || c === 20 || c === 100) wcBare++; }
  const arid = wcAll > 0 && wcBare / wcAll > 0.3 && wcTree / wcAll < 0.06, ctx = context(vt, far);
  const facts = factsOf(TREES, placeOf(lat, lon)), lone = cover && facts.lone && !(cfg.elev && Math.min(...cfg.elev) > (facts.upTo ?? 900)) ? facts.lone : null; // the atlas: which trees say where one is
  if (cover && !wcTree && !ctx.some((c) => c === C_WOOD || !far && (c === C_PARK || c === C_RES || c === C_COMM)) && (far || !cover.includes(20) && !cover.includes(50)) && !(lone && (cover.includes(30) || cover.includes(20))) && !(!far && facts.crop && cover.includes(40))) return withReason(out, 'zero');
  const { block, wall } = keepOut(tileCtx, cfg, mPerCell, far), lawn = far ? null : lawns(tileCtx, mPerCell);
  const airport = airportSceneryMask(vt, 128, trueSpan, false, tileCtx), E = cfg.elev, landmark = landmarkGround(tileCtx.cx, tileCtx.cz, tileSpan);
  const port = far ? null : portLand(vt, trueSpan / 4096, portsAt((la, lo) => [((lo / 360 + 0.5) * n2 - x) * trueSpan, ((1 - Math.asinh(Math.tan((la * Math.PI) / 180)) / Math.PI) / 2 * n2 - y) * trueSpan])); // LAND: nothing grows between containers
  const altAt = (u, v) => {
    if (!E) return NaN;
    const fx = Math.min(3.999, Math.max(0, u * 4)), fy = Math.min(3.999, Math.max(0, v * 4)), i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, o = j * 5 + i;
    return (E[o] * (1 - a) + E[o + 1] * a) * (1 - b) + (E[o + 5] * (1 - a) + E[o + 6] * a) * b;
  };
  // One species table per block of the tile: height above the sea changes it.
  const W = new Float32Array(TREE_FORMS), B = cfg.blocks, mixes = new Map();
  const mixAt = (u, v, site) => {
    const key = (((v * 8) | 0) * 8 + ((u * 8) | 0)) * 4 + site;
    let m = mixes.get(key);
    if (!m) {
      const alt = altAt(u, v), said = (site === 3 || !(alt > (facts.upTo ?? 900))) && [facts.wood, facts.town, facts.open, lone?.[1]][site]; let sizes = null;
      if (said) { W.fill(0); sizes = {}; for (const [f, w, size, width] of mixOf(said)) { W[f] += w; sizes[f] = [size, width]; } } else formWeights(lat, lon, alt, site, arid, W);
      mixes.set(key, m = { w: Float32Array.from(W), on: Uint8Array.from(W.keys()).filter((f) => W[f] > 0), con: 0, trop: 0, sizes, scale: said ? 1 : treelineScale(lat, alt) });
      let t = 0; for (let f = 0; f < TREE_FORMS; f++) { t += W[f]; if (isConifer(f)) m.con += W[f]; if (f >= EMERGENT && f <= PALM) m.trop += W[f]; }
      m.con /= t || 1; m.trop /= t || 1;
    }
    return m;
  };
  const con = mixAt(0.5, 0.5, 0).con, spacing = far ? cfg.spacingM : cfg.spacingM * (1 - 0.16 * con);
  const n = Math.max(B * 2, Math.round(trueSpan / spacing / B) * B), per = n / B, gx0 = x * n, gy0 = y * n;
  const treeAt = (cx, cy) => { const c = cover[Math.min(255, Math.max(0, cy)) * 256 + Math.min(255, Math.max(0, cx))]; return c === 10 || c === 95 ? 1 : 0; };
  // Share of tree cover around a point: a soft edge where the raster has a step.
  const support = (u, v) => {
    const fx = u * 256 - 0.5, fy = v * 256 - 0.5, i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j;
    const bil = (treeAt(i, j) * (1 - a) + treeAt(i + 1, j) * a) * (1 - b) + (treeAt(i, j + 1) * (1 - a) + treeAt(i + 1, j + 1) * a) * b;
    return 0.6 * bil + 0.1 * (treeAt(i - 1, j) + treeAt(i + 2, j + 1) + treeAt(i, j - 1) + treeAt(i + 1, j + 2));
  };
  const wooded = far && cover ? shareRound(cover, 3, (c) => c === 10 || c === 95) : null, houses = wooded && shareRound(cover, 3, (c) => c === 50);
  const mx0 = (tileCtx.cx - tileSpan / 2) / k, mz0 = (tileCtx.cz - tileSpan / 2) / k;
  const noise = (scale, shift, q) => { const f = noiseOver(mx0 / scale + shift, (mx0 + trueSpan) / scale + shift, mz0 / scale, (mz0 + trueSpan) / scale, q); return (x, z) => f(x / scale + shift, z / scale); };
  const aged = noise(230, 0, 12), agedFine = noise(64, 3.1, 14), bent = noise(95, 1.7, 9), stands = far ? noise(420, 0, 5) : null, kinds = [];
  // The land's own say: which species where (place-facts.js). Its cells are coarse, so a tree asks a little beside itself.
  const land = shapeOf(cfg.relief, trueSpan, lat), needles = cover && cfg.photo ? needlesIn(cfg.photo, (i) => treeAt((i & 127) * 2, (i >> 7) * 2)) : null, likes = [];
  const cellAt = (u, v, s) => Math.min(land.n - 1, Math.max(0, Math.floor((v + (hash2(s, 18) - 0.5) / land.n) * land.n))) * land.n + Math.min(land.n - 1, Math.max(0, Math.floor((u + (hash2(s, 19) - 0.5) / land.n) * land.n)));
  const likeAt = (c) => (likes[c] ??= Float32Array.from({ length: TREE_FORMS }, (_, f) => Math.exp(LIKES[f][0] * land.wet[c] * 1.2 + LIKES[f][1] * land.cool[c])));
  // Trees along the streets of a town, by block of the tile.
  const lined = Array.from({ length: B * B }, () => []), town = !far && !cfg.noCover && (!cover || wcBuilt > wcAll * 0.05);
  const wallM = (px, py) => { const i = Math.floor(px / mPerCell), j = Math.floor(py / mPerCell); return wall && i >= 0 && j >= 0 && i < RASTER && j < RASTER ? wall[j * RASTER + i] / 3 * mPerCell : 99; };
  if (town) for (const q of streetTrees(tileCtx, trueSpan, wallM, gardenOf(lat, lon), lookNear(lat, lon).lined)) lined[Math.floor(q.v * B) * B + Math.floor(q.u * B)].push(q);
  // Vines, olives, oil palms in their rows.
  if (!far) for (const q of orchards(vt, trueSpan, lat, lon, hashU(x, y), (px, py) => !blocked(block, (px / mPerCell) | 0, (py / mPerCell) | 0))) { const F = FORMS[q.form]; lined[Math.floor(q.v * B) * B + Math.floor(q.u * B)].push({ ...q, r: F.r * q.size, h: F.h * q.size }); }
  if (!far && cover && (facts.lines || facts.crop)) {
    const low = !(altAt(0.5, 0.5) > (facts.upTo ?? 900)), open = (px, py) => !blocked(block, (px / mPerCell) | 0, (py / mPerCell) | 0), at = (px, py) => cover[Math.min(255, ((py / trueSpan) * 256) | 0) * 256 + Math.min(255, ((px / trueSpan) * 256) | 0)], P = cfg.photo, pn = P ? Math.sqrt(P.length / 3) : 0;
    const green = (px, py) => { if (at(px, py) !== 40) return false; if (!P) return true; const o = (Math.min(pn - 1, ((py / trueSpan) * pn) | 0) * pn + Math.min(pn - 1, ((px / trueSpan) * pn) | 0)) * 3; return P[o + 1] > P[o] * 1.0 && P[o + 1] > P[o + 2] * 1.04; };
    if (low) for (const q of [...lines(vt, trueSpan, facts.lines, hashU(x, y), open, (px, py) => { const c = at(px, py); return c === 40 || c === 30 || c === 10 || c === 60 || c === 90; }, facts.shore), ...crops(trueSpan, facts.crop, rowsAt(lat, lon), (tileCtx.cx - tileSpan / 2) / k, (tileCtx.cz - tileSpan / 2) / k, open, green)]) { const F = FORMS[q.form]; lined[Math.floor(q.v * B) * B + Math.floor(q.u * B)].push({ ...q, r: F.r * q.size * q.width, h: F.h * q.size }); }
  }
  // Cattle, where the land cover says grass and neither a lawn, a wall nor a road is near.
  if (!far && cover && !arid && wcBuilt < wcAll * 0.06 && Math.abs(lat) < 63 && !(altAt(0.5, 0.5) > 2300)) {
    const open = (px, py) => { const u = px / trueSpan, v = py / trueSpan; if (!(u >= 0 && v >= 0 && u < 1 && v < 1)) return false; const c = ((v * 256) | 0) * 256 + ((u * 256) | 0), rx = (u * RASTER) | 0, ry = (v * RASTER) | 0; return cover[c] === 30 && (ctx[c] === 0 || ctx[c] === C_FARM) && !lawn?.[ry * RASTER + rx] && !blocked(block, rx, ry) && wallM(px, py) > 25; };
    const F = FORMS[COW]; for (const q of herds(mx0, mz0, trueSpan, open)) lined[Math.floor(q.v * B) * B + Math.floor(q.u * B)].push({ ...q, r: F.r * q.size, h: F.h * q.size });
  }
  const extra = lined.reduce((m, l) => Math.max(m, l.length), 0), all = lined.reduce((m, l) => m + l.length, 0), most = per * per + extra;
  const rows = new Uint32Array((n * n + all) * 4), blocks = new Uint32Array(B * B * 2), key = new Float64Array(most), tmp = new Uint32Array(most * 4), order = new Uint32Array(most);
  const stats = { lattice: n * n, trees: 0, keepOut: 0, forms: new Uint32Array(FORMS.length), con: +con.toFixed(3) };
  const lineM = 3900 - Math.max(0, Math.abs(lat) - 30) * 85; // above this nothing grows tall: 3,900 m in the tropics, 2,400 in the Alps, 1,200 in Norway; the map of the land cover knows better where it is lower
  let total = 0;
  for (let bj = 0; bj < B; bj++) for (let bi = 0; bi < B; bi++) {
    let m = 0;
    for (let jj = 0; jj < per; jj++) for (let ii = 0; ii < per; ii++) {
      const i = bi * per + ii, j = bj * per + jj, gx = gx0 + i, gy = gy0 + j, s = hashU(gx, gy ^ 0x2f6e2b1);
      const u = (i + 0.5 + (hash2(s, 1) - 0.5) * cfg.jitter) / n, v = (j + 0.5 + (hash2(s, 2) - 0.5) * cfg.jitter) / n;
      const cx = Math.min(255, (u * 256) | 0), cy = Math.min(255, (v * 256) | 0), wc = cover ? cover[cy * 256 + cx] : 0, c = ctx[cy * 256 + cx];
      const rx = Math.min(RASTER - 1, (u * RASTER) | 0), ry = Math.min(RASTER - 1, (v * RASTER) | 0), ri = ry * RASTER + rx;
      const at1 = cy * 256 + cx, town1 = !!wooded && c !== C_FARM && (c === C_RES || houses[at1] > TOWN.built), crowns = town1 ? wooded[at1] : 0, thorn = lone && !town1 && (wc === 30 || wc === 20) && (c === 0 || c === C_FARM);
      let p = 0, site = 0, sup = 1, edge = 0;
      if (wc === 80 || wc === 70 || wc === 60 || c === C_OPEN) p = 0;
      else if (thorn && !(cover && support(u, v) > 0.45)) { site = 3; const px = (tileCtx.cx + (u - 0.5) * tileSpan) / k, pz = (tileCtx.cz + (v - 0.5) * tileSpan) / k; p = lone[0] * (trueSpan / n) ** 2 / 1e4 * Math.max(0.06, 2.6 * (aged(px, pz) - 0.28) + 0.9 * (agedFine(px, pz) - 0.5)); }
      else if (town1) { sup = 0; site = 1; p = Math.min(0.97, (TOWN.share[0] + TOWN.share[1] * crowns) * (c === C_COMM ? TOWN.works : 1)); }
      else if (wc === 10 || wc === 95) { sup = support(u, v); edge = 1 - Math.min(1, sup * 1.25); p = cfg.pTree * Math.min(1, 0.25 + 1.05 * sup); if (c === C_RES || wcBuilt > wcAll * 0.3 && c !== C_WOOD) { site = 1; p *= 0.8; } }
      else if (c === C_WOOD) { sup = cover ? support(u, v) : 1; edge = 1 - sup; p = cfg.pWood * (0.35 + 0.65 * sup); }
      else if (far) p = cover && c !== C_FARM && (sup = support(u, v)) > 0.3 ? cfg.pTree * sup * 0.6 : 0;
      else if (cover && (sup = support(u, v)) > 0.12 && wc !== 50) { p = 0.62 * sup; edge = 1; } // the forest runs out into the open
      else if (c === C_FARM) p = 0;
      else if (c === C_PARK) { p = cfg.pPark; site = 1; }
      else if (c === C_RES) { p = arid ? cfg.pYard * 0.45 : cfg.pYard; site = 1; }
      else if (wc === 20) { p = cfg.pShrub; site = 2; }
      else if (c === C_COMM) { p = cfg.pComm; site = 1; }
      else if (wc === 50) { p = cfg.pBuilt; site = 1; }
      if (lawn?.[ri]) { const q = Math.min(1, Math.max(0, (lawn[ri] / 3 * mPerCell - RIM[0]) / (RIM[1] - RIM[0]))); p *= (site === 0 ? 1 : 0.55) * (1 - q) + 0.012 * q; if (site === 0) site = 1; edge = 0; }
      let throw_ = hash2(s, 3);
      if (p > 0 && site === 0) {
        // A wood has edges. Where the map gives half a wood, half of it stands closed and half lies open, in patches some hundred metres wide; toward the tree line
        // it climbs in tongues up the ribs, and the gullies between them are swept bare by snow and stones. One tree here, one there, evenly: no slope looks like that.
        const over = altAt(u, v) - lineM; if (p < 0.93 || over > -600) {
          const px = (tileCtx.cx + (u - 0.5) * tileSpan) / k, pz = (tileCtx.cz + (v - 0.5) * tileSpan) / k, rib = land ? -land.wet[cellAt(u, v, s)] : 0, a = far ? stands(px, pz) - 0.5 : aged(px, pz) - 0.5, b = far ? aged(px, pz) - 0.5 : agedFine(px, pz) - 0.5;
          if (over > -600) p *= 1 - clamp01((over + 260 * (a * 2.2 + b * 1.3) - 210 * rib + 330) / 260);
          throw_ = throw_ * (far ? 0.14 : 0.40) + (far ? 0.86 : 0.60) * clamp01(0.5 + 1.25 * a + 0.95 * b - (over > -900 ? 0.42 : 0.22) * rib);
        }
      }
      if (p <= 0 || throw_ >= p) continue;
      if (blocked(block, rx, ry) || port?.has(u * trueSpan, v * trueSpan) || wall && wall[ri] < cfg.wallClearM / mPerCell * 3 || airport?.[Math.min(127, (v * 128) | 0) * 128 + Math.min(127, (u * 128) | 0)]) { stats.keepOut++; continue; }
      const wx = tileCtx.cx + (u - 0.5) * tileSpan, wz = tileCtx.cz + (v - 0.5) * tileSpan;
      if (findAirportSurface(wx, wz, 15) || landmark?.(wx, wz)) { stats.keepOut++; continue; }
      const alone = town1 || site === 3 || !!(far && facts.single);
      const mix = mixAt(u, v, site), own = mix.sizes, mx = wx / k, mz = wz / k, cell = land ? cellAt(u, v, s) : 0, wet = land ? land.wet[cell] : 0;
      const needle = needles ? needles[Math.min(127, (v * 128) | 0) * 128 + Math.min(127, (u * 128) | 0)] : 0;
      // Trees of an age stand together: 0 a thicket, 1 a stand of old ones.
      const age = clamp01(0.5 + 1.9 * (0.66 * aged(mx, mz) + 0.34 * agedFine(mx, mz) - 0.5) + 0.12 * wet), sway = (bent(mx, mz) - 0.5) * 70;
      let form = 0, total1 = 0, pick;
      if (far && !alone) {
        const q = 0.5 + 0.95 * (stands(mx, mz) - 0.5) + 0.17 * needle + (land ? 0.12 * land.cool[cell] : 0);
        form = mix.trop > 0.5 ? STAND_TROPIC : q > 1.10 - mix.con ? STAND_CONIFER : q > 0.86 - mix.con ? STAND_MIXED : STAND_BROAD;
      } else {
        const like = land && likeAt(cell), dark = needle && Math.exp(1.1 * needle), light = needle && Math.exp(-0.3 * needle), on = mix.on, last = on.length - 1;
        for (let q = 0; q <= last; q++) { const f = on[q], nz = (kinds[f] ??= noise(130, f * 5.3, f * 1.7))(mx + sway, mz - sway); let w = mix.w[f] * (0.10 + 3.4 * nz * nz * nz); if (like) w *= like[f]; if (needle) w *= isConifer(f) ? dark : light; W[q] = w; total1 += w; }
        let q = 0; for (pick = hash2(s, 4) * total1; q < last && (pick -= W[q]) >= 0;) q++;
        form = on[q];
        if (edge > 0.35 && !own && hash2(s, 15) < edge * 0.72) form = arid || mix.w[SCRUB] > mix.w[SHRUB] ? SCRUB : SHRUB;
      }
      let low = form === SHRUB || form === SCRUB; const conifer = isConifer(form);
      let size = far && !alone ? 0.68 + 0.52 * age : low ? 0.55 + 1.0 * hash2(s, 5) ** 1.5 : (0.70 + 0.34 * age + 0.22 * hash2(s, 5)) * mix.scale * (1 - 0.35 * edge) * (1 - 0.14 * Math.max(0, -wet)), broad = far && !alone ? 1 : (site === 0 && !conifer && !low ? 1.13 : 0.98) + 0.28 * hash2(s, 8); // a hardwood wood closes: crown to crown, hardly a glimpse of its floor
      if (own) { size *= own[form]?.[0] ?? 1; broad *= own[form]?.[1] ?? 1; if (far && site === 0) { size *= 1.12; broad *= 1.7; } }
      if (!far && !low && site === 0 && !facts.single) {
        // Where a big one fell the light comes in: nothing, a bush, a dead stem, young trees.
        const gx1 = Math.floor(mx / 58), gz1 = Math.floor(mz / 58), q = hashU(gx1, gz1 ^ 0x77f1), g = hashU(gx >> 1, (gy >> 1) ^ 0x51ab3), leader = ((gx & 1) | (gy & 1) << 1) === (hash2(g, 2) * 4 | 0), t = hash2(s, 6);
        const gap = hash2(q, 1) < 0.17 && Math.hypot(mx / 58 - gx1 - 0.25 - 0.5 * hash2(q, 2), mz / 58 - gz1 - 0.25 - 0.5 * hash2(q, 4)) * 58 < 6 + 11 * hash2(q, 3) ** 2;
        const young = conifer ? YOUNG : DECIDUOUS[form] ? THICKET : form;
        if (gap) { if (t < 0.40) continue; if (t < 0.52) { form = LOG; size = 0.7 + 0.6 * hash2(s, 9); } else if (t < 0.57) form = SNAG; else { form = young; size *= 0.62; } }
        else if (age < 0.14) { form = young; size = 0.58 + 0.34 * hash2(s, 5) + 1.1 * age; broad = 1.12 / size + 0.22 * hash2(s, 8); } // low, and closed all the same
        // Old: one crown where four stood, and under it now and then one that waits.
        else if (age > 0.70) { if (leader) { broad = conifer ? 1.22 + 0.2 * hash2(g, 3) : 1.50 + 0.42 * hash2(g, 3); size *= 1.12; } else if (t < 0.74) continue; else size *= 0.52; }
        else if (hash2(g, 1) < 0.30) { if (leader) { broad = conifer ? 1.12 : 1.30 + 0.25 * hash2(g, 3); size *= 1.12; } else if (t < 0.42) continue; else size *= 0.66; }
      }
      if (form === OAK && hash2(s, 16) < (size < 0.8 ? 0.20 : 0.05)) form = OAK_HELD; else if (form === BEECH && hash2(s, 16) < (size < 0.8 ? 0.34 : 0.06)) form = BEECH_HELD;
      const F = FORMS[form]; low = form === SHRUB || form === SCRUB || form === LOG; if (form === LOG) broad = 1;
      let r = F.r * size * broad * (site === 1 && !low ? 1.02 : 1), h = F.h * size * (site === 1 && !low && !own ? 0.66 : 1) * (0.9 + 0.2 * hash2(s, 7));
      if (form === SNAG) h *= 0.7 + 0.5 * hash2(s, 9);
      if (town1) { r *= TOWN.r[0] + TOWN.r[1] * crowns; h *= TOWN.h[0] + TOWN.h[1] * crowns; }
      if (wall) { const w = wall[ri] / 3 * mPerCell + 1; if (r > w) { h *= 0.5 + 0.5 * w / r; r = Math.max(1, w); } }
      const o = m * 4;
      tmp[o] = (Math.min(65535, (u * 65536) | 0) | Math.min(65535, (v * 65536) | 0) << 16) >>> 0;
      tmp[o + 1] = (Math.min(255, Math.round(r / RADIUS_STEP)) | Math.min(255, Math.round(h / HEIGHT_STEP)) << 8 | form << 16 | (hashU(s, 11) & 255) << 24) >>> 0;
      tmp[o + 2] = (Math.round(255 * Math.min(1, sup)) << 16 | (hashU(s, 12) & 255) << 24) >>> 0;
      tmp[o + 3] = (((v * 16) | 0) * 16 + ((u * 16) | 0) | (hashU(s, 13) & 255) << 8 | (site === 3 ? 0 : site) << 16) >>> 0;
      // Conspicuous trees outlast shrubs as a block thins.
      key[m] = (low ? 1 : 0) + 0.7 * bayer8(gx & 7, gy & 7) / 64 + 0.3 * hash2(s, 21);
      m++; stats.forms[form]++;
    }
    for (const q of lined[bj * B + bi]) {
      const o = m * 4;
      tmp[o] = ((q.u * 65536) | 0 | ((q.v * 65536) | 0) << 16) >>> 0;
      tmp[o + 1] = (Math.round(q.r / RADIUS_STEP) | Math.round(q.h / HEIGHT_STEP) << 8 | q.form << 16 | (hashU(q.s, 11) & 255) << 24) >>> 0;
      tmp[o + 2] = (Math.round((q.coat ?? 0) * 255) << 16 | (hashU(q.s, 12) & 255) << 24) >>> 0;
      tmp[o + 3] = (((q.v * 16) | 0) * 16 + ((q.u * 16) | 0) | (q.turn === undefined ? hashU(q.s, 13) & 255 : Math.round(q.turn * 255) & 255) << 8 | 1 << 16) >>> 0;
      key[m] = 0.9 * hash2(q.s, 21); m++; stats.forms[q.form]++; if (q.form !== COW) stats.streets = (stats.streets ?? 0) + 1;
    }
    blocks[(bj * B + bi) * 2] = total; blocks[(bj * B + bi) * 2 + 1] = m;
    sortByKey(key, m, order);
    for (let q = 0; q < m; q++) {
      const from = order[q] * 4, to = (total + q) * 4;
      rows[to] = tmp[from]; rows[to + 1] = tmp[from + 1]; rows[to + 2] = (tmp[from + 2] | Math.min(65535, Math.floor((q + 0.5) / m * 65536))) >>> 0; rows[to + 3] = tmp[from + 3];
    }
    total += m;
  }
  if (!total) return withReason(out, 'zero');
  const share = new Uint8Array(32 * 32);
  if (cover) for (let cy = 0; cy < 32; cy++) for (let cx = 0; cx < 32; cx++) { let t = 0; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) t += treeAt(cx * 8 + i, cy * 8 + j); share[cy * 32 + cx] = Math.round(t / 64 * 255); }
  let leafy = 0; for (let f = 0; f < FORMS.length; f++) if (DECIDUOUS[f]) leafy += stats.forms[f];
  const near = far ? null : nearLists(rows, total);
  const padded = new Uint32Array(Math.ceil(total / 2048) * 2048 * 4); padded.set(rows.subarray(0, total * 4)); // whole texture lines
  const result = { rows: padded, blocks, ...near, cover: share, stats: { ...stats, forms: Array.from(stats.forms), trees: total, deciduous: +(leafy / total).toFixed(3), spacing: +(trueSpan / n).toFixed(2), arid, ms: +(performance.now() - t0).toFixed(1) } };
  out.empty = false; out.wildForest = result; out.tessMs = performance.now() - t0;
  return transferResult(out, [result.rows.buffer, blocks.buffer, share.buffer, ...(near ? Object.values(near).map((a) => a.buffer) : [])]);
}
