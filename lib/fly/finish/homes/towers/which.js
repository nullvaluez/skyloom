import { factsOf, placeOf } from '../../atlas/index.js';
import { TOWERS } from '../../atlas/towers.js';
import { hash } from '../../land/streets.js';
import { takesTowers } from '../../landmarks/outlines.js';
import { boxOf, holds, nameOf, rectangle } from '../plans.js';
import { amongRuins } from '../ruins/find.js';
import { clipRing } from '../../../toy-world/worker/geom.js';

/**
 * Which buildings of the map carry the tower of the village, and in what form.
 * HOMES and CITY ask this of the same tile, so that a church has one owner; the
 * far worker (far.worker.js) builds what is found. The map's own points say what
 * a building is, the atlas what it looks like there. Pure.
 */
const EQUATOR = 2 * Math.PI * 6378137, N = 2 ** 14, MECCA = [21.4225, 39.8262], RAD = Math.PI / 180, GREAT_M2 = 2200, HUGE_M2 = 9000;
const FAITH = { christian: 'christian', muslim: 'muslim', hindu: 'hindu', buddhist: 'buddhist', shinto: 'shinto', taoist: 'taoist', confucian: 'taoist', chinese_folk: 'taoist', sikh: 'sikh', jain: 'jain', jewish: 'jewish' };
/** Metres a point may lie from its building; what a house of prayer without a mapped building measures, long and deep; the least a building must have. */
const NEAR_M = 45, SIZE = { christian: [19, 10], muslim: [15, 13], hindu: [9, 7], buddhist: [16, 11], shinto: [10, 7], taoist: [13, 9], sikh: [15, 13], jain: [12, 8], jewish: [16, 11] }, LEAST_M2 = 32;
/** What stands slender and alone over the roofs of a small town: at least so tall, at most so large, and no more than so many others of 22 metres in its tile. */
const SLENDER = { high: 30, area: 400, others: 4, tall: 22 };
/** Forms whose door is on the street. */
const TO_STREET = new Set(['american', 'modern', 'korean', 'goan', 'colonial', 'newengland', 'adobe', 'portuguese', 'courthouse', 'townhall', 'mairie', 'rathaus', 'basilica']);
const FORT = /burg\b|castle|castell|castill|castel|ch[âa]teau[- ]fort|zam[eo]k|hrad|kale(si)?\b|qal[ae]|citadel|fort(e|ress|aleza)?\b|rocca|torre|alc[aá]zar|kasbah|fortezza|крепость|замок/i;
/** A bishop's church by its own name: in the form its region has for a great one, or a cathedral where great ones are halls of our time. */
const SEAT = /\bcath[eé]dral|\bbas[ií]lica|\bbasilique/i;
const memo = new WeakMap();

const read = (list) => list.split(',').map((s) => { const [name, w] = s.trim().split(' '); return [name, Number(w ?? 1)]; });
function draw(list, r) { const all = read(list); let left = r * all.reduce((s, [, w]) => s + w, 0); for (const [name, w] of all) if ((left -= w) < 0) return name; return all[0][0]; }
const areaOf = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j].x * r[i].y - r[i].x * r[j].y; return Math.abs(a) / 2; };

/** All of a z14 tile: { list: [{ form, x, y (tile units), turn, W, D (m), area, high, big, seed, facts }], names: Set of the footprints they stand for }. */
export function takenTowers(vt, x14, y14) {
  if (!vt) return { list: [], names: new Set() };
  if (!memo.has(vt)) memo.set(vt, find(vt, x14, y14));
  return memo.get(vt);
}
function find(vt, x14, y14) {
  const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y14 + 0.5)) / N))) / RAD, lon = ((x14 + 0.5) / N) * 360 - 180, m = (EQUATOR / N / 4096) * Math.cos(lat * RAD), place = placeOf(lat, lon), facts = factsOf(TOWERS, place), list = [], names = new Set(), takes = takesTowers(x14, y14);
  const poi = vt.layers.poi, points = []; for (let i = 0; i < (poi?.length ?? 0); i++) { const f = poi.feature(i), p = f.properties; if (f.type !== 1) continue; const kind = p.class === 'place_of_worship' ? FAITH[p.subclass] : p.class === 'town_hall' && (p.subclass === 'townhall' || p.subclass === 'courthouse') ? p.subclass : p.class === 'castle' && p.subclass === 'castle' ? 'castle' : null; if (!kind || !facts[kind]) continue; const [[q]] = f.loadGeometry(); points.push({ x: q.x, y: q.y, kind, name: p['name:latin'] ?? p.name ?? '' }); }
  const layer = vt.layers.building, unit = 4096 / (layer?.extent ?? 4096), all = [], alone = slender(layer, m);
  if (!points.length && !facts.village && !alone.length) return { list, names };
  if (points.length) for (let i = 0; i < (layer?.length ?? 0); i++) { const f = layer.feature(i), p = f.properties; if (f.type !== 3 || p.hide_3d) continue; const high = p.render_height === 5 && p.height == null ? 0 : (p.render_height ?? p.height ?? 0), low = p.render_min_height ?? 0; for (const r of f.loadGeometry()) if (r.length >= 4) { const b = boxOf(r); if (points.some((q) => q.x > b[0] - NEAR_M / m && q.x < b[2] + NEAR_M / m && q.y > b[1] - NEAR_M / m && q.y < b[3] + NEAR_M / m)) all.push({ r, b, high, low, area: areaOf(r) * m * m }); } }
  void unit; const owned = new Map(), free = [];
  for (const p of points) {
    let best = null, least = NEAR_M; for (const h of all) { if (h.area < LEAST_M2 || h.low > 2) continue; if (holds(h.r, p.x, p.y)) { if (!best?.in || h.area > best.area) best = Object.assign(h, { in: true }); continue; } if (best?.in) continue; const d = Math.hypot(Math.max(h.b[0] - p.x, 0, p.x - h.b[2]), Math.max(h.b[1] - p.y, 0, p.y - h.b[3])) * m; if (d < Math.min(least, 8 + Math.sqrt(h.area))) { best = h; least = d; } }
    if (best) { if (!owned.has(best)) owned.set(best, p); } else free.push(p);
  }
  const put = (p, R, W, D, area, high) => {
    const px = Math.round(((x14 * 4096 + R.x) * m) / 6), py = Math.round(((y14 * 4096 + R.y) * m) / 6), seed = Math.floor(hash(px, py, 29) * 65536), r = (n) => hash(seed, n * 7919 + 5), own = placeOf(lat, lon, seed), f = factsOf(TOWERS, own), big = Math.max(0, Math.min(1, (Math.sqrt(area) - 9) / 28));
    const great = f.great ?? facts.great; let form = p.kind === 'christian' && area > 600 && SEAT.test(p.name) ? (/modern|american/.test(great) ? 'cathedral' : draw(great, r(1))) : p.kind === 'christian' && area > (f.greatFrom ?? GREAT_M2) ? draw(great, r(1)) : p.kind === 'courthouse' || p.kind === 'townhall' || p.kind === 'castle' ? f[p.kind] : f[p.kind] && draw(f[p.kind], r(1)); if (!form) return false; if (form === 'gopuram' && area < 90) form = 'shrine'; if (form === 'shrine' && area > 420) form = f.more.south ? 'gopuram' : 'shikhara'; if (form === 'burmese' && Math.hypot(lat - 21.17, lon - 94.87) < 0.09 && r(2) < 0.85) form = 'bagan';
    // Which way it looks: a church to the west, a mosque away from Mecca, a temple to the sunrise, a hall of justice to the street.
    let turn = R.turn; const ahead = (t) => [-Math.cos(t), -Math.sin(t)]; // the way its -x looks: east, south
    if (p.kind === 'muslim') { const dl = (MECCA[1] - lon) * RAD, q = Math.atan2(Math.sin(dl), Math.cos(lat * RAD) * Math.tan(MECCA[0] * RAD) - Math.sin(lat * RAD) * Math.cos(dl)), to = [Math.sin(q), -Math.cos(q)]; let most = -2; const from = area && p.in !== false ? R.turn : Math.atan2(to[1], to[0]); for (let i = 0; i < 4; i++) { const t = from + (i * Math.PI) / 2, c = Math.cos(t) * to[0] + Math.sin(t) * to[1]; if (c > most) { most = c; turn = t; } } if (Math.abs(Math.sin(turn - R.turn)) > 0.7) [W, D] = [D, W]; }
    else if (TO_STREET.has(form)) { const s = nearestStreet(vt, R.x, R.y); if (s) { const [a, b] = ahead(turn); if (a * (s.x - R.x) + b * (s.y - R.y) < 0) turn += Math.PI; } }
    else { const want = p.kind === 'christian' || p.kind === 'castle' ? -1 : 1, [a] = ahead(turn); if (a * want < 0) turn += Math.PI; }
    if (!takes?.(R.x, R.y)) list.push({ form, x: R.x, y: R.y, turn, W, D, area, high, big, seed, more: { warm: false, ...f.more }, name: p.name }); // a landmark stands there: nobody else builds on its plan, and nothing is raised inside it
    return true;
  };
  for (const [h, p] of owned) {
    if (p.kind === 'castle' && !FORT.test(p.name) || h.area > HUGE_M2 || h.high > 60) continue;
    const R = rectangle(h.r); let { w: W, d: D, turn } = R; if (D > W) { [W, D] = [D, W]; turn += Math.PI / 2; } W *= m; D *= m; if (D < 4 || W / D > 5) continue;
    const inside = R.x >= 0 && R.y >= 0 && R.x < 4096 && R.y < 4096; // the tile its middle lies in builds it, both leave its plan free
    if (inside && !put(p, { ...R, turn }, W, D, h.area, h.high)) continue; if (!inside && !facts[p.kind]) continue;
    for (const o of all) if (o === h || holds(h.r, (o.b[0] + o.b[2]) / 2, (o.b[1] + o.b[3]) / 2)) { const cut = clipRing(o.r, layer.extent ?? 4096); if (cut.length >= 3) names.add(nameOf(cut)); }
  }
  // No building on the map: one of the usual size, where nothing else stands and no street runs.
  for (const p of free) {
    if (!SIZE[p.kind] || p.x < 0 || p.y < 0 || p.x >= 4096 || p.y >= 4096 || amongRuins(vt, p.x, p.y)) continue; const r = (n) => hash(Math.round(p.x), Math.round(p.y), 40 + n), k = 0.75 + 0.7 * r(1), W = SIZE[p.kind][0] * k, D = SIZE[p.kind][1] * k, reach = Math.hypot(W, D) / 2 + 2;
    if (list.some((o) => Math.hypot(o.x - p.x, o.y - p.y) * m < reach + Math.hypot(o.W, o.D) / 2 + 3)) continue; const s = nearestStreet(vt, p.x, p.y), away = s ? Math.hypot(s.x - p.x, s.y - p.y) * m - s.half : 99; let X = p.x, Y = p.y; if (s && away < reach) { const l = Math.hypot(p.x - s.x, p.y - s.y) || 1, go = (reach - away) / m; X += ((p.x - s.x) / l) * go; Y += ((p.y - s.y) / l) * go; const again = nearestStreet(vt, X, Y); if (Math.hypot(again.x - X, again.y - Y) * m - again.half < D / 2) continue; }
    if (all.some((h) => Math.hypot(Math.max(h.b[0] - X, 0, X - h.b[2]), Math.max(h.b[1] - Y, 0, Y - h.b[3])) * m < reach * 0.8)) continue; put({ ...p, in: false }, { x: X, y: Y, turn: 0 }, W, D, W * D, 0);
  }
  for (const h of alone) { // no office block stands there: a bell tower, a water tower, whatever the country builds
    const R = rectangle(h.r); let { w: W, d: D, turn } = R; if (D > W) { [W, D] = [D, W]; turn += Math.PI / 2; } if (list.some((o) => Math.hypot(o.x - R.x, o.y - R.y) * m < 14) || R.x < 0 || R.y < 0 || R.x >= 4096 || R.y >= 4096) continue;
    if (put({ kind: 'slender', name: '' }, { ...R, turn }, W * m, D * m, h.area, h.high)) for (const r of h.parts) { const cut = clipRing(r, layer.extent ?? 4096); if (cut.length >= 3) names.add(nameOf(cut)); }
  }
  if (facts.village) village(vt, facts.village, { m, list, lat, lon, x14, y14, all });
  return { list, names };
}
/** Buildings that are towers by their shape: [{ r, area, high, parts: all footprints that lie in it }]. */
function slender(layer, m) {
  const thin = []; let others = 0; if (!layer) return thin;
  for (let i = 0; i < layer.length; i++) { const f = layer.feature(i), p = f.properties, high = p.render_height ?? p.height ?? 0; if (f.type !== 3 || p.hide_3d || high < SLENDER.tall) continue; for (const r of f.loadGeometry()) { if (r.length < 4) continue; const area = areaOf(r) * m * m, b = boxOf(r), W = (b[2] - b[0]) * m, D = (b[3] - b[1]) * m; if (area < 12) continue; if (high >= SLENDER.high && area < SLENDER.area && Math.max(W, D) < 2.1 * Math.min(W, D) && Math.max(W, D) < high) thin.push({ r, b, area, high, parts: [] }); else if (area > 150) others++; } }
  if (!thin.length || others > SLENDER.others) return [];
  const own = thin.sort((a, b) => b.area - a.area).filter((h, i) => !thin.slice(0, i).some((o) => holds(o.r, (h.b[0] + h.b[2]) / 2, (h.b[1] + h.b[3]) / 2))); if (own.length > SLENDER.others) return []; // a row of towers is a quarter of flats
  for (let i = 0; i < layer.length; i++) { const f = layer.feature(i); if (f.type === 3) for (const r of f.loadGeometry()) { const b = boxOf(r); for (const h of own) if (holds(h.r, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2) && areaOf(r) * m * m <= h.area * 1.05) h.parts.push(r); } }
  return own;
}
/** What a small town has though no map says so: a water tower by its middle, elevators along its railway. */
function village(vt, what, { m, list, x14, y14 }) {
  const places = vt.layers.place, roads = vt.layers.transportation, inTile = (q) => q.x > 60 && q.y > 60 && q.x < 4036 && q.y < 4036; if (!places) return;
  for (let i = 0; i < places.length; i++) {
    const f = places.feature(i), p = f.properties; if (f.type !== 1 || !['town', 'village', 'hamlet'].includes(p.class)) continue; const [[c]] = f.loadGeometry(); if (c.x < 0 || c.y < 0 || c.x >= 4096 || c.y >= 4096) continue;
    const seed = Math.floor(hash(x14 * 7 + Math.round(c.x), y14 * 5 + Math.round(c.y), 31) * 65536), r = (n) => hash(seed, n * 131 + 7);
    for (const [form, share] of read(what)) {
      if (r(form.length) > share * (p.class === 'hamlet' ? 0.35 : 1)) continue; const base = { form, W: 20, D: 20, area: 400, high: 0, big: 0.5, seed: (seed + form.length * 977) & 65535, more: {}, name: p.name ?? '' };
      if (form === 'watertower' || form === 'windmill') { for (let k = 0; k < 60; k++) { const a = r(100 + k) * 2 * Math.PI, d = (140 + k * 9) / m, X = c.x + Math.cos(a) * d, Y = c.y + Math.sin(a) * d; if (!inTile({ x: X, y: Y })) continue; if (openAt(vt, X, Y, 15 / m)) { list.push({ ...base, x: X, y: Y, turn: r(3) * 6.28 }); break; } } continue; }
      let best = null; for (let j = 0; j < (roads?.length ?? 0); j++) { const g = roads.feature(j); if (g.properties.class !== 'rail' || g.properties.brunnel) continue; for (const l of g.loadGeometry()) for (let k = 1; k < l.length; k++) { const a = l[k - 1], b = l[k], L = Math.hypot(b.x - a.x, b.y - a.y); for (let e = 0.5; e * 40 < L * m; e++) { const u = (e * 40) / (L * m), X = a.x + (b.x - a.x) * u, Y = a.y + (b.y - a.y) * u, d = Math.hypot(X - c.x, Y - c.y) * m; if (d < 1300 && (!best || d < best.d)) for (const side of [1, -1]) { const q = { x: X - ((b.y - a.y) / L) * (side * 19) / m, y: Y + ((b.x - a.x) / L) * (side * 19) / m }; if (inTile(q) && openAt(vt, q.x, q.y, 13 / m)) { best = { ...q, d, turn: Math.atan2(b.y - a.y, b.x - a.x) }; break; } } } } } if (best) list.push({ ...base, W: form === 'silos' ? 60 : 34, x: best.x, y: best.y, turn: best.turn });
    }
  }
}
/** The nearest point of any street: { x, y, half: half its width in metres }. */
function nearestStreet(vt, x, y) {
  const l = vt.layers.transportation; let best = null, least = Infinity; for (let i = 0; i < (l?.length ?? 0); i++) { const f = l.feature(i), c = f.properties.class; if (f.type !== 2 || c === 'rail' || c === 'path' || c === 'ferry' || c === 'transit' || f.properties.brunnel === 'tunnel') continue; for (const r of f.loadGeometry()) for (let k = 1; k < r.length; k++) { const a = r[k - 1], b = r[k], L = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / L)), X = a.x + (b.x - a.x) * t, Y = a.y + (b.y - a.y) * t, d = (X - x) ** 2 + (Y - y) ** 2; if (d < least) { least = d; best = { x: X, y: Y, half: c === 'motorway' || c === 'trunk' ? 9 : c === 'primary' || c === 'secondary' ? 5.5 : 3.6 }; } } }
  return best;
}
/** Neither a street, a house nor water within r units of a place? */
function openAt(vt, x, y, r) {
  const s = nearestStreet(vt, x, y); if (s && Math.hypot(s.x - x, s.y - y) < r + 4) return false;
  for (const name of ['building', 'water']) { const l = vt.layers[name]; for (let i = 0; i < (l?.length ?? 0); i++) { const f = l.feature(i); if (f.type === 3) for (const g of f.loadGeometry()) { const b = boxOf(g); if (x > b[0] - r && x < b[2] + r && y > b[1] - r && y < b[3] + r && (name === 'building' || holds(g, x, y))) return false; } } }
  return true;
}
