import { clipRing } from '../../toy-world/worker/geom.js';
import { areaOf as area, boxOf, holds, nameOf, rectangle } from './plans.js';
import { takenTowers } from './towers/which.js';

/**
 * Which footprints of the map are homes that HOMES draws. Its own worker and
 * CITY's ask this of the same tile, so a house has one owner and a street one
 * style. A home here is a small plain plan of one storey class, alone or one of
 * a pair, on a street people live on. Rows, blocks and dense quarters stay CITY's.
 */
const LEAST = 42, MOST = 430, TALL = 10.6, CROWD = 3400, CELLS = 128, STREET_M = 48, EQUATOR = 2 * Math.PI * 6378137;
const LIVED = new Set(['minor', 'tertiary', 'secondary', 'unclassified', 'service']);
/** Land where a small building is a shed, a classroom or a shop. */
const OTHER = new Set(['industrial', 'commercial', 'retail', 'school', 'kindergarten', 'university', 'college', 'hospital', 'cemetery', 'stadium', 'military', 'railway', 'quarry', 'garages', 'zoo', 'theme_park']);

/** Is x, y inside a park of three hectares or more? A small building there is a pavilion or a boat house, never somebody's home. m: metres a unit. */
export function parkAt(vt, m) {
  const l = vt.layers.landcover, parks = []; for (let i = 0; i < (l?.length ?? 0); i++) { const f = l.feature(i); if (f.type === 3 && f.properties.subclass === 'park') for (const r of f.loadGeometry()) if (Math.abs(area(r)) * m * m > 30000) parks.push([boxOf(r), r]); }
  return (x, y) => { let n = 0; for (const [b, r] of parks) if (x > b[0] && x < b[2] && y > b[1] && y < b[3] && holds(r, x, y)) n++; return (n & 1) === 1; }; // a hole in a park is a ring of its own
}

/** Is most of what stands in a tile taller than a house? There nobody has a gable and a garage, and what the photograph shows between the towers are yards. */
export function amongTowers(vt) {
  const l = vt?.layers.building; let all = 0, tall = 0; for (let i = 0; i < (l?.length ?? 0); i++) { const p = l.feature(i).properties; if (p.hide_3d) continue; all++; if ((p.render_height ?? p.height ?? 0) > 14) tall++; }
  return all > 40 && tall > 0.5 * all;
}

export { boxOf, holds, nameOf, rectangle };
/** Homes of the z14 tile x, y by name: Map(name -> { x, y, w, d, turn, area, high, pair }) in tile units, high in metres or 0. dense: also where they stand so close that CITY draws them near by. */
export function takenHomes(vt, x14, y14, dense = false) {
  const layer = vt?.layers.building, out = new Map(); if (!layer || amongTowers(vt)) return out;
  const extent = layer.extent ?? 4096, m = (EQUATOR / 2 ** 14 / extent) * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y14 + 0.5)) / 2 ** 14)))), unit = extent / CELLS, near = new Uint8Array(CELLS * CELLS), reach = Math.ceil(STREET_M / m / unit);
  const roads = vt.layers.transportation;
  for (let i = 0; i < (roads?.length ?? 0); i++) {
    const f = roads.feature(i), p = f.properties; if (f.type !== 2 || !LIVED.has(p.class) || p.ramp || ['parking_aisle', 'drive-through', 'alley'].includes(p.service)) continue;
    for (const l of f.loadGeometry()) for (let k = 1; k < l.length; k++) {
      const a = l[k - 1], b = l[k], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / unit));
      for (let q = 0; q <= n; q++) { const X = Math.floor((a.x + ((b.x - a.x) * q) / n) / unit), Y = Math.floor((a.y + ((b.y - a.y) * q) / n) / unit); for (let y = Math.max(0, Y - reach); y <= Math.min(CELLS - 1, Y + reach); y++) near.fill(1, y * CELLS + Math.max(0, X - reach), y * CELLS + Math.min(CELLS, Math.max(0, X + reach + 1))); }
    }
  }
  const closed = []; for (const [name, set] of [['landuse', OTHER], ['aeroway', new Set(['aerodrome', 'heliport'])]]) { const l = vt.layers[name]; for (let i = 0; i < (l?.length ?? 0); i++) { const f = l.feature(i); if (f.type === 3 && set.has(f.properties.class)) for (const r of f.loadGeometry()) closed.push([boxOf(r), r]); } }
  // Walls two houses share are walls of one map: they have corners in common.
  const corners = new Map(), all = [];
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i), p = f.properties; if (f.type !== 3 || p.hide_3d) continue;
    const high = p.render_height === 5 && p.height == null ? 0 : (p.render_height ?? p.height ?? 0);
    for (const raw of f.loadGeometry()) {
      const r = raw.length > 1 && raw[0].x === raw.at(-1).x && raw[0].y === raw.at(-1).y ? raw.slice(0, -1) : raw; if (r.length < 4) continue;
      const id = all.length; all.push({ r, raw, high, low: p.render_min_height ?? 0, a: Math.abs(area(r)) * m * m });
      for (const q of r) { const k = q.x * 65536 + q.y, l = corners.get(k); if (l) l.push(id); else corners.set(k, [id]); }
    }
  }
  const homes = [], park = parkAt(vt, m);
  all.forEach((h, id) => {
    if (h.a < LEAST || h.a > MOST || h.high > TALL || h.low > 0.5 || h.r.length > 18) return;
    const R = rectangle(h.r), W = Math.max(R.w, R.d) * m, D = Math.min(R.w, R.d) * m; if (D < 4.6 || W > 31 || W / D > 3.4 || h.a / (W * D) < 0.56) return;
    const X = Math.floor(R.x / unit), Y = Math.floor(R.y / unit); if (!near[Math.min(CELLS - 1, Math.max(0, Y)) * CELLS + Math.min(CELLS - 1, Math.max(0, X))]) return;
    if (closed.some(([b, r]) => R.x > b[0] && R.x < b[2] && R.y > b[1] && R.y < b[3] && holds(r, R.x, R.y)) || park(R.x, R.y)) return;
    const kin = new Set(); for (const q of h.r) for (const o of corners.get(q.x * 65536 + q.y)) if (o !== id && all[o].a > 30) kin.add(o);
    h.kin = kin; h.R = R; homes.push([h, id]);
  });
  if (homes.length > CROWD && !dense) return out;
  const towers = takenTowers(vt, x14, y14).names; // a chapel is nobody's home
  for (const [h, id] of homes) {
    // One neighbour that has no other neighbour: a pair.
    const [o] = h.kin; if (h.kin.size > 1 || (h.kin.size === 1 && !(all[o].kin?.size === 1 && all[o].kin.has(id)))) continue;
    const cut = clipRing(h.raw, extent), name = cut.length < 3 ? null : nameOf(cut); if (!name || towers.has(name)) continue;
    out.set(name, { ...h.R, area: h.a, high: h.high, pair: h.kin.size ? all[o].R : null });
  }
  return out;
}
