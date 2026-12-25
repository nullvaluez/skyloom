import { clipRing } from '../../toy-world/worker/geom.js';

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

export const boxOf = (r) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const p of r) { a = Math.min(a, p.x); b = Math.min(b, p.y); c = Math.max(c, p.x); d = Math.max(d, p.y); } return [a, b, c, d]; };
/** A footprint's name: the box of its ring, cut at the tile's edge. */
export const nameOf = (ring) => boxOf(ring).map((v) => Math.round(v * 4)).join();
const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j].x * r[i].y - r[i].x * r[j].y; return a / 2; };
export function holds(ring, x, y) { let inside = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside; } return inside; }

/** The smallest rectangle round a ring that lies along one of its walls: { x, y, w, d, turn }, w along `turn`. */
export function rectangle(r) {
  let best = null;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const ex = r[i].x - r[j].x, ey = r[i].y - r[j].y, l = Math.hypot(ex, ey); if (l < 1e-6) continue;
    const c = ex / l, s = ey / l; let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of r) { const u = p.x * c + p.y * s, v = p.y * c - p.x * s; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const w = u1 - u0, d = v1 - v0, cost = w * d - l * 0.02; // of two alike the one along the longer wall
    if (!best || cost < best.cost) { const u = (u0 + u1) / 2, v = (v0 + v1) / 2; best = { cost, x: u * c - v * s, y: u * s + v * c, w, d, turn: Math.atan2(s, c) }; }
  }
  return best;
}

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

/** Homes of a z14 tile in row y by name: Map(name -> { x, y, w, d, turn, area, high, pair }) in tile units, high in metres or 0. dense: also where they stand so close that CITY draws them near by. */
export function takenHomes(vt, y14, dense = false) {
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
  for (const [h, id] of homes) {
    // One neighbour that has no other neighbour: a pair.
    const [o] = h.kin; if (h.kin.size > 1 || (h.kin.size === 1 && !(all[o].kin?.size === 1 && all[o].kin.has(id)))) continue;
    const cut = clipRing(h.raw, extent); if (cut.length < 3) continue;
    out.set(nameOf(cut), { ...h.R, area: h.a, high: h.high, pair: h.kin.size ? all[o].R : null });
  }
  return out;
}
