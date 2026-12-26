import { factsOf, placeOf } from '../../atlas/index.js';
import { GREAT_RUINS, RUINS } from '../../atlas/ruins.js';
import { hash } from '../../land/streets.js';
import { landmarkTakes } from '../../landmarks/outlines.js';
import { classifyRingsSat } from '../../../toy-world/worker/geom.js';
import { areaOf, boxOf, holds, rectangle } from '../plans.js';

/**
 * Ruins are ruins: which outlines of the map's building layer are what is left of a temple, a platform or a town of
 * long ago. The map marks them with a point of their own, or draws the whole field as historic ground; atlas/ruins.js
 * knows the great ones it says nothing about. They leave the building layer, so that nobody raises flats on them, and
 * build.js raises stones instead. Asked by every worker that reads buildings (city/blocks/complete.js), so pure.
 */
/** False: ruins stay among the buildings, as flats. */
export const RUINS_ON = true;
const EQUATOR = 2 * Math.PI * 6378137, N = 2 ** 14, RAD = Math.PI / 180;
/** What makes a building of today of it: somebody trades, sleeps, prays or learns there. */
const TODAY = /^(shop|restaurant|cafe|fast_food|lodging|bar|beer|clothing_store|grocery|bank|pharmacy|school|college|office|toilets|museum|hospital|police|post|town_hall|library|bus|railway|fuel|parking|ice_cream|art_gallery\/(gallery|arts_centre)|information\/office|sports_centre|community)/;
const LIVE = { minor: 1, tertiary: 1, secondary: 1, primary: 1, unclassified: 1, trunk: 1, motorway: 1, service: 0.5 };
/** What serves the visitors of a ruin and makes no house of it: in an outline larger than this, square metres. */
const SLIGHT = /^(toilets|shop\/(books|gift)|information|cafe|library\/books|ice_cream)/, SLIGHT_M2 = 250;
/** A quiet field with so many outlines is a field of ruins for certain, whatever small one the map has drawn round a single piece of it. */
const SURE = 40;
/** What stands among ruins and is used today, a ticket office, a museum, a convent, is low where the map gives no height: two storeys. */
const LOW_M = 6.5;
/** Historic ground is a quarter where people live from this share of house numbers, shops, metres of street a hectare, or of ground under roofs of a house's size. */
const LIVED = { numbers: 0.05, shops: 0.06, street: 45, cover: 0.2, size: 95 };

const pointsOf = (layer, test) => { const out = []; for (let i = 0; i < (layer?.length ?? 0); i++) { const f = layer.feature(i); if (f.type !== 1) continue; const kind = test(f.properties); if (kind) for (const g of f.loadGeometry()) out.push({ x: g[0].x, y: g[0].y, kind, faith: f.properties.subclass, name: f.properties['name:latin'] ?? f.properties.name ?? '' }); } return out; };
const mid = (r) => { let x = 0, y = 0; for (const p of r) { x += p.x; y += p.y; } return [x / r.length, y / r.length]; };
/** Metres from a point to a ring's edge. */
function edgeGap(r, x, y, m) { let best = Infinity; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[j], b = r[i], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(a.x + dx * t - x, a.y + dy * t - y)); } return best * m; }

/** Which fields cover a place: a picture of the tile whose cells name a set of fields, so that thousands of buildings can be asked for at no cost. */
const RASTER = 1024, UNIT = 4096 / RASTER, NONE = [];
function coverOf(fields) {
  if (!fields.length) return () => NONE; const grid = new Uint16Array(RASTER * RASTER), sets = [NONE], next = new Map();
  fields.forEach((f, i) => stamp(grid, f.rings, (id) => { const key = id * 65536 + i; let to = next.get(key); if (to === undefined) { to = sets.length < 65535 ? sets.push([...sets[id], f]) - 1 : id; next.set(key, to); } return to; }));
  return (x, y) => (x >= 0 && y >= 0 && x < 4096 && y < 4096 ? sets[grid[Math.floor(y / UNIT) * RASTER + Math.floor(x / UNIT)]] : NONE);
}
function stamp(grid, rings, add) {
  const rows = new Map(); for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[j], b = r[i]; if (a.y === b.y) continue; const y0 = Math.min(a.y, b.y) / UNIT, y1 = Math.max(a.y, b.y) / UNIT, k = (b.x - a.x) / (b.y - a.y); for (let q = Math.max(0, Math.ceil(y0 - 0.5)); q <= Math.min(RASTER - 1, Math.ceil(y1 - 0.5) - 1); q++) { const x = (a.x + ((q + 0.5) * UNIT - a.y) * k) / UNIT; (rows.get(q) ?? rows.set(q, []).get(q)).push(x); } }
  for (const [q, xs] of rows) { xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = q * RASTER + Math.max(0, Math.ceil(xs[i] - 0.5)), e = q * RASTER + Math.min(RASTER - 1, Math.ceil(xs[i + 1] - 0.5) - 1), was = -1, is = 0; x <= e; x++) { if (grid[x] !== was) is = add((was = grid[x])); grid[x] = is; } }
}
/** Lines by the squares they come near, for the distance to the next street. */
function linesNear(lines, reach) {
  const CELL = Math.max(64, reach), bins = new Map(); for (const l of lines) { const [a, b] = l; for (let i = Math.floor((Math.min(a.x, b.x) - reach) / CELL); i <= Math.floor((Math.max(a.x, b.x) + reach) / CELL); i++) for (let j = Math.floor((Math.min(a.y, b.y) - reach) / CELL); j <= Math.floor((Math.max(a.y, b.y) + reach) / CELL); j++) { const k = i * 4096 + j; (bins.get(k) ?? bins.set(k, []).get(k)).push(l); } }
  return (x, y) => { for (const [a, b] of bins.get(Math.floor(x / CELL) * 4096 + Math.floor(y / CELL)) ?? []) { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(a.x + dx * t - x, a.y + dy * t - y) <= reach) return true; } return false; };
}

/** Points of a tile by where they lie: (ring, box, gap in metres, seen(point, metres)) -> the first one inside the outline or no farther from it, or null. */
function sown(points, m, scale) {
  const CELL = 96, bins = new Map(); for (const q of points) { const k = Math.floor(q.x / CELL) * 4096 + Math.floor(q.y / CELL); (bins.get(k) ?? bins.set(k, []).get(k)).push(q); }
  const at = (ring, b, gap, seen) => { const g = gap / m, x0 = b[0] * scale - g, y0 = b[1] * scale - g, x1 = b[2] * scale + g, y1 = b[3] * scale + g; for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) for (const q of bins.get(i * 4096 + j) ?? []) if (q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1) { const x = q.x / scale, y = q.y / scale, d = holds(ring, x, y) ? 0 : edgeGap(ring, x, y, m * scale); if (d <= gap && seen(q, d)) return q; } return null; };
  return points.length ? at : () => null;
}

/** The great fields within reach of a tile, in its units: [{ x, y, r, facts }]. */
function greatNear(x14, y14, m) {
  const out = [], ring = ([lat, lon, r]) => { const s = Math.sin(lat * RAD); return { x: (((lon + 180) / 360) * N - x14) * 4096, y: ((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N - y14) * 4096, r: r / m }; };
  for (const [lat, lon, r, facts] of GREAT_RUINS) {
    const g = ring([lat, lon, r]);
    if (g.x > -g.r && g.y > -g.r && g.x < 4096 + g.r && g.y < 4096 + g.r) out.push({ ...g, facts, homes: facts.homes?.map(ring) });
  }
  return out;
}

/** { list, layer, fields, great } of a z14 tile, or null where nothing is a ruin. list: { rings, x, y (tile units), area (m2), high, low, name, facts, seed }. */
export function findRuins(vt, x14, y14) {
  const layer = vt.layers.building; if (!layer?.length) return null;
  const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y14 + 0.5)) / N))) / RAD, lon = ((x14 + 0.5) / N) * 360 - 180, m = (EQUATOR / N / 4096) * Math.cos(lat * RAD), scale = 4096 / (layer.extent ?? 4096);
  const marks = pointsOf(vt.layers.poi, (p) => p.subclass === 'ruins' && p.class === 'castle'), great = greatNear(x14, y14, m), fields = [], park = vt.layers.park;
  for (let i = 0; i < (park?.length ?? 0); i++) { const f = park.feature(i); if (f.type === 3 && f.properties.class === 'historic') fields.push({ rings: f.loadGeometry() }); }
  if (!marks.length && !great.length && !fields.length) return null;
  const inner = (v) => Math.min(4095, Math.max(0, v)), over = coverOf(fields), markAt = sown(marks, m, scale), any = () => true;
  // Only what lies in a field, in a circle or beside a mark is looked at more closely; every other building stays as the map has it.
  const seen = new Uint8Array(1024); for (const q of marks) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const a = Math.floor(q.x / 128) + i, b = Math.floor(q.y / 128) + j; if (a >= 0 && b >= 0 && a < 32 && b < 32) seen[b * 32 + a] = 1; }
  const all = [], whole = new Map(); // of each feature with a building in question all of its polygons
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i); if (f.type !== 3) continue; const rings = f.loadGeometry(), p = f.properties; let ask = false;
    for (const r of rings) { const [x0, y0, x1, y1] = boxOf(r).map((v) => v * scale), cx = inner((x0 + x1) / 2), cy = inner((y0 + y1) / 2); if (over(cx, cy) !== NONE || great.some((g) => Math.hypot(cx - g.x, cy - g.y) < g.r + x1 - x0 + y1 - y0)) ask = true; else for (let a = Math.max(0, Math.floor(x0 / 128)); a <= Math.min(31, Math.floor(x1 / 128)) && !ask; a++) for (let b = Math.max(0, Math.floor(y0 / 128)); b <= Math.min(31, Math.floor(y1 / 128)); b++) if (seen[b * 32 + a]) { ask = true; break; } if (ask) break; }
    if (!ask) continue; let n = 0;
    for (const { outer, holes } of classifyRingsSat(rings)) { const [x, y] = mid(outer); all.push({ i, p, outer, holes, x: inner(x * scale), y: inner(y * scale), box: boxOf(outer), area: (Math.abs(areaOf(outer)) - holes.reduce((s, h) => s + Math.abs(areaOf(h)), 0)) * (m * scale) ** 2 }); n++; }
    whole.set(i, n);
  }
  const today = pointsOf(vt.layers.poi, (p) => (TODAY.test(`${p.class}/${p.subclass}`) && p.subclass !== 'ticket' ? (SLIGHT.test(`${p.class}/${p.subclass}`) ? 'slight' : 'today') : p.class === 'place_of_worship' ? 'faith' : null)), numbers = pointsOf(vt.layers.housenumber, () => 'number'), streets = [];
  if (fields.length || great.length) { const l = vt.layers.transportation; for (let i = 0; i < (l?.length ?? 0); i++) { const f = l.feature(i), w = LIVE[f.properties.class]; if (f.type !== 2 || !w) continue; for (const g of f.loadGeometry()) for (let k = 1; k < g.length; k++) streets.push([g[k - 1], g[k], w]); } }
  for (const f of fields) Object.assign(f, { n: 0, sum: 0, numbers: 0, today: 0, street: 0 });
  for (const h of all) { h.over = over(h.x, h.y); if (!h.p.hide_3d) for (const f of h.over) { f.n++; f.sum += h.area; } }
  for (const q of numbers) for (const f of over(q.x, q.y)) f.numbers++; for (const q of today) if (q.kind !== 'faith') for (const f of over(q.x, q.y)) f.today++; for (const [a, b, w] of streets) for (const f of over((a.x + b.x) / 2, (a.y + b.y) / 2)) f.street += Math.hypot(b.x - a.x, b.y - a.y) * m * w;
  for (const f of fields) {
    const ha = Math.abs(f.rings.reduce((s, r) => s + areaOf(r), 0)) * m * m / 1e4, n = f.n || 1;
    f.dense = f.sum / 1e4 / Math.max(0.01, ha) > LIVED.cover && f.sum / n > LIVED.size; f.numbered = f.numbers > LIVED.numbers * n + 1; f.lived = f.dense || f.numbered || f.today > LIVED.shops * n + 2 || f.street / Math.max(0.5, ha) > LIVED.street;
  }
  let gone, byStreet; const taken = () => (gone === undefined ? (gone = landmarkTakes(14, x14, y14)) : gone), near = (x, y) => (byStreet ??= linesNear(streets.filter((l) => l[2] >= 1), 28 / m))(x, y);
  const land = factsOf(RUINS, placeOf(lat, lon)), left_ = land.gone ?? '';
  const list = [], left = new Map(), lost = new Set(), lowly = new Map(), todayAt = sown(today, m, scale), numberAt = sown(numbers, m, scale); // left: feature -> its polygons that stay buildings
  for (const h of all) {
    let low = false; const mark = markAt(h.outer, h.box, h.area < 60 ? 3 : 0.5, any), circle = great.find((g) => Math.hypot(h.x - g.x, h.y - g.y) < g.r), mine = h.over;
    const tall = h.p.render_height ?? h.p.height ?? 0; let ruin = !!mark && tall <= 25 && !todayAt(h.outer, h.box, 0.5, (q) => q.kind !== 'faith'); // a temple in the cellar of an office is a point on the map as well
    if (!ruin && (circle || mine.length)) {
      const field = mine.reduce((a, b) => (a && a.n >= b.n ? a : b), null), sure = !!field && !field.lived && field.n >= SURE, quiet = sure ? !mine.some((f) => f.numbered) : !mine.some((f) => f.lived), blank = h.p.render_height === 5 && h.p.height == null;
      const used = todayAt(h.outer, h.box, 2.5, (q, d) => (q.kind === 'faith' ? d < 0.5 && !left_.includes(q.faith) : q.kind === 'today' || !(sure || circle) || h.area < SLIGHT_M2)) || numberAt(h.outer, h.box, 2.5, any);
      const monks = blank && circle?.homes?.some((o) => Math.hypot(o.x - h.x, o.y - h.y) < o.r);
      ruin = !used && !monks && (circle ? !(mine.length && !quiet && mine.some((f) => f.dense)) : quiet || (!mine.some((f) => f.dense || f.numbered) && !near(h.x, h.y)));
      low = blank && used?.kind !== 'faith' && (!!circle || quiet);
    }
    if (!ruin) { const to = low ? lowly : left; (to.get(h.i) ?? to.set(h.i, []).get(h.i)).push(h.outer, ...h.holes); continue; }
    lost.add(h.i); if (h.p.hide_3d || taken()?.(h.x, h.y) || h.box[2] * scale <= 0 || h.box[3] * scale <= 0 || h.box[0] * scale >= 4096 || h.box[1] * scale >= 4096) continue; // a landmark stands there, or it lies in the next tile; of one across the edge each tile builds its piece
    const px = Math.round(((x14 * 4096 + h.x) * m) / 4), py = Math.round(((y14 * 4096 + h.y) * m) / 4), high = h.p.render_height === 5 && h.p.height == null ? 0 : (h.p.render_height ?? h.p.height ?? 0);
    list.push({ rings: [h.outer, ...h.holes].map((r) => r.map((p) => ({ x: p.x * scale, y: p.y * scale }))), x: h.x, y: h.y, area: h.area, high, low: h.p.render_min_height ?? 0, name: mark?.name ?? '', facts: circle?.facts ?? null, seed: Math.floor(hash(px, py, 83) * 65536), theatre: false });
  }
  const quiet = fields.filter((f) => !f.lived); if (!lost.size && !lowly.size) return quiet.length || great.length ? { list, layer, fields: quiet, great, lat, lon, m } : null;
  const kept = []; for (let i = 0; i < layer.length; i++) if (!lost.has(i) && !lowly.has(i)) kept.push([i, null]); else { if (left.has(i)) kept.push([i, left.get(i)]); if (lowly.has(i)) kept.push([i, lowly.get(i), true]); }
  const rest = Object.assign(Object.create(layer), { feature: (k) => { const [i, rings, low] = kept[k], f = layer.feature(i); if (low) f.properties = { ...f.properties, height: LOW_M, render_height: LOW_M }; if (rings) f.loadGeometry = () => rings.map((r) => r.map((p) => Object.assign(Object.create(Object.getPrototypeOf(p)), p))); return f; } }); Object.defineProperty(rest, 'length', { value: kept.length, writable: true, enumerable: true });
  for (const q of list) q.facts = { ...land, ...q.facts };
  const theatres = pointsOf(vt.layers.poi, (p) => p.class === 'theatre' || /theat|odeo|odei|teatr/i.test(p['name:latin'] ?? p.name ?? '')); for (const q of list) q.theatre = q.area > 500 && theatres.some((t) => holds(q.rings[0], t.x, t.y));
  return { list, layer: rest, fields: quiet, great, lat, lon, m };
}

/** Does a place of the tile (its units) lie among ruins, where nothing is raised that the map does not know? */
export const amongRuins = (vt, x, y) => !!vt.ruins && (vt.ruins.great.some((g) => Math.hypot(x - g.x, y - g.y) < g.r) || vt.ruins.fields.some((f) => f.rings.reduce((odd, r) => odd !== holds(r, x, y), false)));

/** Rings as a layer of the map, for those who read land by layers: outlines of ruins (class `stone`) and the ground they lie in (class `field`). */
function asLayer(found) {
  const round = (g) => [Array.from({ length: 24 }, (_, i) => ({ x: g.x + Math.cos((i * Math.PI) / 12) * g.r, y: g.y + Math.sin((i * Math.PI) / 12) * g.r }))];
  const all = [...found.fields.map((f) => ['field', f.rings]), ...found.great.map((g) => ['field', round(g)]), ...found.list.map((q) => ['stone', q.rings])];
  return { extent: 4096, length: all.length, feature: (i) => { const [kind, rings] = all[i]; return { type: 3, extent: 4096, properties: { class: kind }, bbox: () => rings.map(boxOf).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]), loadGeometry: () => rings.map((r) => r.map((p) => ({ x: p.x, y: p.y }))) }; } };
}
/** The tile without its ruins among the buildings; they lie in vt.ruins, and as land in the layer `ruins`. */
export function settleRuins(vt, x14, y14) {
  const found = RUINS_ON ? findRuins(vt, x14, y14) : null; if (!found) return vt;
  vt.ruins = found; vt.layers.building = found.layer; vt.layers.ruins = asLayer(found); return vt;
}
export { rectangle };
