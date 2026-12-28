import { features, polygons, twiceArea } from '../land/streets.js';
import { shown } from './registers.js';

/**
 * What the open data say of one z14 tile, in true metres from its north-west corner, x east, y south, as HOMES counts: outlines of buildings, and points with a
 * house number. Pure: decoded vector tiles in, plain lists out. Of an address nothing is read but number, street and town; owners, prices and the like are not
 * in these tiles at all.
 */
/** Classes nobody lives in, and what one is (USE in homes/uses.js; null: nobody draws it). */
const SHEDS = new Map([...['garage', 'garages', 'shed', 'allotment_house', 'boathouse'].map((k) => [k, 'garage']), ...['barn', 'farm_auxiliary', 'stable', 'sty', 'cowshed', 'hangar'].map((k) => [k, 'barn']), ...['carport', 'roof', 'shelter'].map((k) => [k, 'shelter']), ...['greenhouse', 'glasshouse', 'transformer_tower', 'digester', 'silo', 'storage_tank', 'parking', 'service', 'kiosk', 'toilets', 'bridge_structure', 'guardhouse'].map((k) => [k, null])]);

export const areaOf = (r) => Math.abs(twiceArea(r)) / 2;
export function middleOf(r) {
  const [ox, oy] = r[0]; let a = 0, x = 0, y = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const ax = r[j][0] - ox, ay = r[j][1] - oy, bx = r[i][0] - ox, by = r[i][1] - oy, c = ax * by - bx * ay;
    a += c; x += (ax + bx) * c; y += (ay + by) * c;
  }
  return Math.abs(a) < 1e-6 ? [ox, oy] : [ox + x / (3 * a), oy + y / (3 * a)];
}
export function inside(r, x, y) {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit; }
  return hit;
}
/** Metres from a point to a ring's walls. */
export function toWall(r, x, y) {
  let best = Infinity;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[j], dx = r[i][0] - a[0], dy = r[i][1] - a[1], l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
    best = Math.min(best, Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y));
  }
  return best;
}
export const boxOf = (r) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of r) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d]; };

/** How much of the smaller of two buildings { ring, holes, area, box } stands on the ground of the other, 0..1, by 9 x 9 places. The middle of a house can lie in its own yard: it says nothing. */
export function overlap(a, b) {
  const [s, l] = a.area < b.area ? [a, b] : [b, a], [x0, y0, x1, y1] = s.box, on = (o, x, y) => inside(o.ring, x, y) && !o.holes?.some((h) => inside(h, x, y)); let all = 0, both = 0;
  if (x0 > l.box[2] || x1 < l.box[0] || y0 > l.box[3] || y1 < l.box[1]) return 0;
  for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) { const x = x0 + ((i + 0.5) / 9) * (x1 - x0), y = y0 + ((j + 0.5) / 9) * (y1 - y0); if (on(s, x, y)) { all++; if (on(l, x, y)) both++; } }
  return both / Math.max(1, all);
}

/** A ring without its doubled last point and without corners on a straight wall (a hand's breadth). */
export function clean(ring, off = 0.12) {
  const r = ring.filter((p, i) => { const q = ring[(i || ring.length) - 1]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05; });
  for (let i = 0; i < r.length && r.length > 4; i++) {
    const a = r[(i || r.length) - 1], b = r[i], c = r[(i + 1) % r.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (l < 1e-6 || Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l < off) { r.splice(i, 1); i = Math.max(-1, i - 2); }
  }
  return r;
}

/** True metres a unit of a layer: m is that of a tile of 4096. */
const unitOf = (vt, name, m) => (m * 4096) / (vt?.layers[name]?.extent ?? 4096);

/** The buildings above ground whose middle lies in the tile or `more` metres beside it. */
export function readOutlines(vt, m, more = 60) {
  const out = [], T = 4096 * m;
  for (const { type, props: p, rings } of vt ? features(vt, 'building', unitOf(vt, 'building', m)) : []) {
    if (type !== 3 || p.is_underground === true || (p.level ?? 0) < 0) continue;
    for (const { outer: ring, holes } of polygons({ rings: rings.map((r) => clean(r)).filter((r) => r.length > 2) })) {
      const area = areaOf(ring), [x, y] = middleOf(ring); if (area < 8 || x < -more || y < -more || x > T + more || y > T + more) continue;
      out.push({ id: p.id, ring, holes, area, x, y, box: boxOf(ring), high: p.height ?? 0, from: p['@geometry_source'] ?? '', highFrom: p['@height_source'] ?? '', use: p.subtype ?? '', shed: SHEDS.has(p.class) || p.subtype === 'outbuilding', be: SHEDS.has(p.class) ? SHEDS.get(p.class) : p.subtype === 'outbuilding' ? 'garage' : null });
    }
  }
  return out;
}

/** May a point be shown, by what it says of its sources (registers.js)? Each says it in words of its own, its number in the register among them: nothing of that is kept. */
export const open = (sources) => { const list = json(sources); return Array.isArray(list) && list.length > 0 && list.every((s) => shown(s?.dataset, s?.license)); };
/** There a number means a block of houses, not a house. */
const BLOCKS = new Set(['JP']);
/** The country of a tile by its register, whether its numbers may be shown or not. */
export const countryOf = (vt) => (vt?.layers.address?.length ? vt.layers.address.feature(0).properties.country ?? '' : '');
const json = (v) => { try { return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; } }, townOf = (p) => { const levels = p.postal_city ? null : json(p.address_levels); return p.postal_city || (Array.isArray(levels) && levels.filter((v) => v?.value).at(-1)?.value) || ''; };
/** The points with a number. Several units at one place and number are one point. town: the post's town, else the lowest level the register names. */
export function readAddresses(vt, m, more = 60) {
  const T = 4096 * m, one = new Map();
  for (const { type, props: p, rings } of vt ? features(vt, 'address', unitOf(vt, 'address', m)) : []) {
    const number = String(p.number ?? '').trim(), street = String(p.street ?? '').trim();
    if (type !== 1 || !/\d/.test(number) || BLOCKS.has(p.country) || !open(p.sources ?? '')) continue;
    for (const [[x, y]] of rings) {
      if (x < -more || y < -more || x > T + more || y > T + more) continue;
      const key = `${x},${y},${number},${street}`, had = one.get(key); if (had) { had.units++; continue; }
      one.set(key, { x, y, number, street, units: 1, country: p.country ?? '', town: townOf(p) });
    }
  }
  return [...one.values()];
}
