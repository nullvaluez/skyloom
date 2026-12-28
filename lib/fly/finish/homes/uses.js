import { hash } from '../land/streets.js';
import { boxOf, holds } from './taken.js';

/**
 * What a mapped building is for: from the shops, schools and churches the map
 * names in it, the land it stands on, its size and its neighbours. Worker side,
 * pure. Lengths in metres, places in units of the tile.
 */
export const USE = { shops: 'shops', market: 'market', pad: 'pad', canopy: 'canopy', bank: 'bank', office: 'office', school: 'school', care: 'care', church: 'church', shed: 'shed', storage: 'storage', flats: 'flats', rows: 'rows', barn: 'barn', shelter: 'shelter', small: 'small', hotel: 'hotel', garage: 'garage', pavilion: 'pavilion' };
/** What hangs out a sign, and what kind of house that makes. */
const SELLS = new Set(['shop', 'grocery', 'fast_food', 'restaurant', 'cafe', 'bank', 'pharmacy', 'fuel', 'clothing_store', 'car', 'lodging', 'ice_cream', 'alcohol_shop', 'bar', 'beer', 'dentist', 'doctors', 'hairdresser', 'laundry', 'veterinary', 'office', 'bicycle', 'furniture', 'cinema', 'sports_centre', 'library', 'post', 'town_hall', 'museum', 'theatre', 'bakery', 'butcher', 'jewelry', 'music', 'art_gallery', 'hospital', 'clinic', 'school', 'kindergarten', 'place_of_worship']);
const PLAIN = new Set(['office', 'dentist', 'doctors', 'veterinary', 'clinic', 'insurance']);
const LAND = new Set(['school', 'kindergarten', 'university', 'college', 'hospital', 'retail', 'commercial', 'industrial', 'residential', 'cemetery', 'stadium', 'railway', 'garages']);

const list = (vt, name) => { const l = vt.layers[name], out = []; for (let i = 0; i < (l?.length ?? 0); i++) out.push(l.feature(i)); return out; };

/** Gives every hall of a tile its use, the names on it (in the order the map has them) and the land it stands on. halls: takenHalls(..).values(); homes: takenHomes(..). m: metres a unit. */
export function readUses(vt, halls, homes, m) {
  const points = list(vt, 'poi').filter((f) => f.type === 1).map((f) => { const p = f.properties, g = f.loadGeometry()[0][0]; return { x: g.x, y: g.y, cls: p.class, sub: p.subclass, name: p['name:latin'] ?? p.name_en ?? p.name ?? '' }; });
  const land = list(vt, 'landuse').filter((f) => f.type === 3 && LAND.has(f.properties.class)).flatMap((f) => f.loadGeometry().map((r) => ({ cls: f.properties.class, r, b: boxOf(r) }))).sort((a, b) => (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]) - (a.b[2] - a.b[0]) * (a.b[3] - a.b[1]));
  const farms = list(vt, 'landcover').filter((f) => f.type === 3 && f.properties.class === 'farmland').flatMap((f) => f.loadGeometry().map((r) => ({ r, b: boxOf(r) })));
  const over = (q, x, y) => x > q.b[0] && x < q.b[2] && y > q.b[1] && y < q.b[3] && holds(q.r, x, y);
  for (const h of halls) {
    h.b = boxOf(h.outer); h.at = []; h.W = Math.max(h.R.w, h.R.d) * m; h.D = Math.min(h.R.w, h.R.d) * m; h.land = null; h.farm = farms.some((q) => over(q, h.R.x, h.R.y));
    for (const q of land) if (over(q, h.R.x, h.R.y)) h.land = q.cls; // the smallest wins
  }
  const loose = []; // pumps without a mapped roof
  // A point belongs to the building it lies in, or to the nearest one within a few steps.
  for (const p of points) {
    let best = null, d = p.cls === 'place_of_worship' ? 45 : 14;
    for (const h of halls) {
      const dx = Math.max(h.b[0] - p.x, 0, p.x - h.b[2]) * m, dy = Math.max(h.b[1] - p.y, 0, p.y - h.b[3]) * m, far = Math.hypot(dx, dy); if (far > d || (p.cls === 'place_of_worship' && h.area < 110)) continue;
      if (!far && holds(h.outer, p.x, p.y)) { best = h; break; }
      if (far < d || !best) { best = h; d = far; }
    }
    if (best) best.at.push(p); else if (p.cls === 'fuel' && p.x >= 0 && p.y >= 0 && p.x < 4096 && p.y < 4096) loose.push(p);
  }
  // Alike neighbours: a dozen of one size are flats, terraces or garages.
  const kin = (h, r) => halls.filter((o) => o !== h && Math.abs(o.R.x - h.R.x) * m < r && Math.abs(o.R.y - h.R.y) * m < r && o.area > h.area * 0.62 && o.area < h.area * 1.6 && o.D > h.D * 0.72 && o.D < h.D * 1.4).length;
  // Rented garages: long low buildings side by side with a lane between them, no wider than a van needs to turn.
  const way = (h) => h.R.turn + (h.R.w < h.R.d ? Math.PI / 2 : 0), narrow = (h) => h.D < 15 && h.W > 28 && h.W > 2.8 * h.D && h.high < 6;
  const lanes = (h) => { const c = Math.cos(way(h)), s = Math.sin(way(h)); return halls.filter((o) => { if (o === h || !narrow(o) || Math.abs(Math.sin(way(o) - way(h))) > 0.12) return false; const dx = (o.R.x - h.R.x) * m, dy = (o.R.y - h.R.y) * m, gap = Math.abs(dy * c - dx * s) - (h.D + o.D) / 2; return gap > 3 && gap < 13 && Math.abs(dx * c + dy * s) < 0.4 * (h.W + o.W); }).length; };
  const lived = [...homes.values()], alone = (h) => !lived.some((o) => Math.hypot(o.x - h.R.x, o.y - h.R.y) * m < 140);
  for (const h of halls) {
    const has = (...c) => h.at.some((p) => c.includes(p.cls)), sold = h.at.filter((p) => SELLS.has(p.cls) && p.name), long = h.W / h.D, a = h.area, like = a < 1900 ? kin(h, 150) : 0;
    h.names = sold.map((p) => ({ text: p.name, cls: p.cls, sub: p.sub, x: p.x, y: p.y }));
    h.use = (h.be === USE.barn && narrow(h) && lanes(h) > 0 ? USE.storage : h.be) ?? (h.tower ? USE.church : has('place_of_worship') ? USE.care // the map does not say whose: a plain house
      : h.park && !has('shelter') ? USE.pavilion
      : has('shelter') && a < 260 ? USE.shelter
      : has('fuel') && !has('shop', 'grocery', 'fast_food') && a > 60 && a < 1100 ? USE.canopy
      : h.land === 'school' || h.land === 'university' || h.land === 'college' || (has('school') && a > 900) ? (a > 700 ? USE.school : a > 90 ? USE.small : USE.garage)
      : h.land === 'kindergarten' || has('kindergarten') ? USE.care
      : has('lodging') ? USE.hotel
      : has('grocery') && a > 700 ? USE.market
      : has('bank') && a < 900 ? USE.bank
      : sold.filter((p) => !PLAIN.has(p.cls)).length ? (a > 3200 && sold.length < 4 ? USE.market : sold.length > 1 || (a > 1000 && long > 1.8) ? USE.shops : a < 1300 ? USE.pad : USE.shops)
      : h.land === 'retail' ? (a > 3200 && long < 2.6 ? USE.market : a > 1000 || long > 2.4 ? USE.shops : USE.pad)
      : h.D < 15 && h.W > 26 && like > 2 && (h.land === 'industrial' || h.land === 'commercial' || h.land === 'garages') ? USE.storage
      : narrow(h) && lanes(h) > 0 && !sold.length ? USE.storage
      : h.land === 'industrial' || h.land === 'railway' ? (a > 420 ? USE.shed : USE.garage)
      : h.land === 'hospital' ? USE.office
      : h.farm && alone(h) ? (a > 90 ? USE.barn : USE.garage)
      : h.holes.length && a > 1200 ? USE.flats
      : a > 3400 && h.D > 34 ? (h.high > 9.5 ? USE.flats : h.high ? USE.market : USE.shed)
      : like > 2 && a > 170 ? (h.land === 'commercial' ? USE.office : h.D < 14.5 && long > 1.9 ? USE.rows : a > 260 ? USE.flats : USE.rows)
      : a < 90 ? USE.garage
      : sold.length || h.land === 'commercial' ? USE.office
      : a > 1400 && long > 3 ? USE.shops
      : a > 260 ? USE.office : USE.small); // be: somebody knows (../numbers/truth.js)
  }
  // They get a canopy of the usual size; halls.js turns it along the nearest road.
  for (const p of loose) { const w = 27 / m, d = 10.5 / m, at = (u, v) => ({ x: p.x + (u * w) / 2, y: p.y + (v * d) / 2 }), outer = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)]; halls.push({ outer, holes: [], area: 283, high: 0, R: { x: p.x, y: p.y, w, d, turn: 0 }, b: boxOf(outer), at: [p], W: 27, D: 10.5, land: null, farm: false, use: USE.canopy, names: p.name ? [{ text: p.name, cls: 'fuel', x: p.x, y: p.y }] : [], loose: true }); }
  return halls;
}
/** A number of its own for a building, the same in both tiles it lies in as long as it is whole. */
export const seedOf = (h, x14, y14) => Math.floor(hash(Math.round(x14 * 4096 + h.R.x), Math.round(y14 * 4096 + h.R.y), 17) * 65536);
