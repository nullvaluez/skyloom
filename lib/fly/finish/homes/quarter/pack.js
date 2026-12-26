import { features, fillRings, hash } from '../../land/streets.js';

/**
 * Old towns, wall to wall. In Fez, Yazd or Lahore the map knows every lane and hardly a house, and between the lanes nothing is
 * open but courts. So here every block is filled: lots grow from the lanes inwards until they meet, a few houses round a court each.
 * How dense the lanes must lie for that the atlas says (packed in ../../atlas/houses.js). Pure; metres from the square's corner, x east, y south.
 */
/** Half the width of a lane between its walls, metres. */
const HALF = { path: 1.3, trail: 1.3, pedestrian: 2, alley: 1.5, service: 1.9, minor: 2.6, tertiary: 4.4, secondary: 5.2, primary: 8, trunk: 11, motorway: 17 };
/** A metre of lane counts so much for how closely people live there: a trail over the sand hardly at all, and a service road little (the plateau of Giza is full of both). */
const COUNTS = { path: 1, trail: 0.15, minor: 1, alley: 1, service: 0.3, tertiary: 1, secondary: 0.6, primary: 0.3 };
const NOT = new Set(['corridor', 'platform', 'cycleway', 'bridleway']), OPEN_USE = new Set(['cemetery', 'pitch', 'track', 'playground', 'stadium', 'military', 'railway', 'quarry', 'garages', 'zoo', 'theme_park', 'dam', 'hospital', 'university', 'college', 'school', 'industrial', 'commercial', 'retail', 'bus_station']), OPEN_COVER = new Set(['grass', 'park', 'garden', 'wood', 'forest', 'golf_course', 'wetland', 'ice', 'farmland', 'orchard', 'vineyard', 'scrub', 'recreation_ground', 'village_green', 'cemetery']);
/** Nobody lives between the two halves of a wide road. */
const MEDIAN_M = 4;
const LANE = 1, LOT = 2, TURN_M = 8, ZONE_M = 32, NEAR = 2;

const pool = new Map();
const array = (name, Type, size) => { let a = pool.get(name); if (!a || a.length !== size) pool.set(name, a = new Type(size)); return a; };

/** The lanes of the square: [{ a, b, half, kind }], bridges and tunnels left out. */
function lanesOf(vt, m) {
  const out = [];
  for (const f of features(vt, 'transportation', m)) {
    const p = f.props, kind = p.class === 'path' ? (p.subclass === 'pedestrian' ? 'pedestrian' : p.subclass === 'path' ? 'trail' : 'path') : p.class === 'service' && p.service === 'alley' ? 'alley' : p.class;
    if (f.type !== 2 || p.brunnel || !HALF[kind] || NOT.has(p.subclass) || p.service === 'parking_aisle' || p.service === 'driveway') continue;
    for (const l of f.rings) for (let i = 1; i < l.length; i++) if (Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]) > 0.3) out.push({ a: l[i - 1], b: l[i], half: HALF[kind] + (p.oneway && (COUNTS[kind] ?? 1) < 1 ? MEDIAN_M : 0), kind });
  }
  return out;
}
/** Metres of lanes to the hectare round each square of 32 m, over some 150 m. */
function density(lanes, side) {
  const n = Math.ceil(side / ZONE_M), sum = new Float32Array(n * n), out = new Float32Array(n * n);
  for (const { a, b, kind } of lanes) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.round(l / 8)), w = ((COUNTS[kind] ?? COUNTS.path) * l) / steps; for (let s = 0; s < steps; s++) { const t = (s + 0.5) / steps, x = Math.floor((a[0] + (b[0] - a[0]) * t) / ZONE_M), y = Math.floor((a[1] + (b[1] - a[1]) * t) / ZONE_M); if (x >= 0 && y >= 0 && x < n && y < n) sum[y * n + x] += w; } }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, k = 0; for (let j = Math.max(0, y - NEAR); j <= Math.min(n - 1, y + NEAR); j++) for (let i = Math.max(0, x - NEAR); i <= Math.min(n - 1, x + NEAR); i++) { s += sum[j * n + i]; k++; } out[y * n + x] = s / ((k * ZONE_M * ZONE_M) / 1e4); }
  return { n, out };
}

/** Where a quarter is closed: from so many metres of lanes to the hectare. { lanes, zone(x, y) }, or null. vt: the map (a joined tile, ../build.js), m: metres a unit, side: metres of the square. */
export function findQuarter(vt, m, side, from) {
  if (!from || !vt?.layers.transportation) return null; const lanes = lanesOf(vt, m), { n, out } = density(lanes, side); if (!out.some((v) => v >= from)) return null;
  return { lanes, zone: (x, y) => { const i = Math.floor(x / ZONE_M), j = Math.floor(y / ZONE_M); return i >= 0 && j >= 0 && i < n && j < n && out[j * n + i] >= from; } };
}
/**
 * The lots of such a quarter. vt, m, side: as above, lanes, zone: of findQuarter(); size: [least, most] metres a side of a lot; cell: metres a cell of the drawing; edge:
 * metres of the square beyond the tile, where the next tile's lots begin; green(x, y): does the photograph show trees or fields there?
 * Returns [{ x, y, fx, fy (to its lane), W along it, D, seed }].
 */
export function packQuarter({ vt, m, side, lanes, zone, size = [14, 22], green = null, most = 9000, cell = 1, edge = 0 }) {
  const n = Math.ceil(side / cell), taken = array('taken', Uint8Array, n * n).fill(0);
  // What is there already: streets, houses of the map, water, squares, and land that is something else.
  for (const { a, b, half } of lanes) band(taken, n, cell, a, b, half);
  for (const f of features(vt, 'building', m)) if (f.type === 3) fillRings(taken, n, cell, f.rings, LOT);
  for (const [name, set] of [['water', null], ['landuse', OPEN_USE], ['landcover', OPEN_COVER], ['aeroway', null], ['ruins', null]]) for (const f of features(vt, name, m)) if (f.type === 3 && (!set || set.has(f.props.class) || set.has(f.props.subclass))) fillRings(taken, n, cell, f.rings, LANE);
  for (const f of features(vt, 'transportation', m)) { if (f.type === 3) fillRings(taken, n, cell, f.rings, LANE); else if ((f.props.class === 'rail' || f.props.class === 'transit') && f.props.brunnel !== 'tunnel') for (const l of f.rings) for (let i = 1; i < l.length; i++) band(taken, n, cell, l[i - 1], l[i], 6); }
  if (edge) { const a = Math.round(edge / cell), b = Math.round((side - edge) / cell); taken.fill(LOT, 0, a * n); taken.fill(LOT, b * n); for (let y = a; y < b; y++) { taken.fill(LOT, y * n, y * n + a); taken.fill(LOT, y * n + b, y * n + n); } }
  // Which way the lanes run round here: from the lanes outwards, square by square.
  const tn = Math.ceil(side / TURN_M), turn = new Float32Array(tn * tn).fill(NaN); let front = [];
  for (const { a, b } of lanes) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]); for (let s = 0; s <= l; s += 4) { const x = Math.floor((a[0] + ((b[0] - a[0]) * s) / l) / TURN_M), y = Math.floor((a[1] + ((b[1] - a[1]) * s) / l) / TURN_M), o = y * tn + x; if (x >= 0 && y >= 0 && x < tn && y < tn && turn[o] !== turn[o]) { turn[o] = t; front.push(o); } } }
  for (let k = 0; k < 14 && front.length; k++) { const next = []; for (const o of front) { const x = o % tn; for (const q of [x > 0 ? o - 1 : -1, x < tn - 1 ? o + 1 : -1, o - tn, o + tn]) if (q >= 0 && q < turn.length && turn[q] !== turn[q]) { turn[q] = turn[o]; next.push(q); } } front = next; }

  const lots = [], at = (x, y) => (x < 0 || y < 0 || x >= side || y >= side ? LANE : taken[Math.min(n - 1, Math.floor(y / cell)) * n + Math.min(n - 1, Math.floor(x / cell))]);
  /** A lot round a free place, its front to (fx, fy): each side goes out metre by metre until it meets something. */
  const grow = (x, y, fx, fy, r) => {
    const rx = fy, ry = -fx, W = size[0] + (size[1] - size[0]) * r(1), D = size[0] + (size[1] - size[0]) * r(2), ext = [1.5, 1.5, 1.5, 1.5], met = [0, 0, 0, 0]; // right, left, front, back
    const free = (k, by) => { const u = k === 0 ? ext[0] + by : k === 1 ? -ext[1] - by : 0, v = k === 2 ? ext[2] + by : k === 3 ? -ext[3] - by : 0, from_ = k < 2 ? -ext[3] : -ext[1], to = k < 2 ? ext[2] : ext[0]; let hit = 0, all = 0, by_ = 0; for (let q = from_ + cell / 2; q < to; q += cell) { const U = k < 2 ? u : q, V = k < 2 ? q : v, t = at(x + rx * U + fx * V, y + ry * U + fy * V); all++; if (t) { hit++; by_ = Math.max(by_, t); } } if (hit > 0.12 * all) { met[k] = by_; return false; } return true; };
    for (let k = 0; k < 4; k++) if (!free(k, 0)) return null;
    for (let go = true; go;) { go = false; for (let k = 0; k < 4; k++) if (!met[k] && ext[k < 2 ? 0 : 2] + ext[k < 2 ? 1 : 3] < (k < 2 ? W : D) && free(k, cell)) { ext[k] += cell; go = true; } }
    for (let k = 0; k < 4; k++) if (met[k] === LOT) ext[k] += 0.4; // up to the neighbour's wall
    const w = ext[0] + ext[1], d = ext[2] + ext[3], u = (ext[0] - ext[1]) / 2, v = (ext[2] - ext[3]) / 2; if (w < 4.6 || d < 4.6 || w * d < 34 || Math.max(w, d) > 4 * Math.min(w, d)) return null;
    const cx = x + rx * u + fx * v, cy = y + ry * u + fy * v; const by = cell * 0.8; for (let a = -w / 2 + by / 2; a < w / 2; a += by) for (let b = -d / 2 + by / 2; b < d / 2; b += by) { const X = Math.floor((cx + rx * a + fx * b) / cell), Y = Math.floor((cy + ry * a + fy * b) / cell); if (X >= 0 && Y >= 0 && X < n && Y < n && !taken[Y * n + X]) taken[Y * n + X] = LOT; }
    return { x: cx, y: cy, fx, fy, W: w, D: d };
  };
  const put = (x, y, fx, fy) => {
    if (lots.length >= most || !zone(x, y) || at(x, y) || green?.(x, y)) return; const seed = Math.floor(hash(Math.round(x * 2), Math.round(y * 2), 17) * 65536), lot = grow(x, y, fx, fy, (k) => hash(seed, k * 7919 + 3)); if (lot) lots.push(Object.assign(lot, { seed }));
  };
  // First along the lanes, the wide ones before the narrow; then what is left behind them.
  for (const { a, b, half } of lanes.slice().sort((p, q) => q.half - p.half)) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l; for (let s = Math.min(3, l / 2); s < l; s += 4) for (const k of [1, -1]) { const nx = -dy * k, ny = dx * k, o = half + 2.6; put(a[0] + dx * s + nx * o, a[1] + dy * s + ny * o, -nx, -ny); } }
  for (let y = 2; y < side; y += 4) for (let x = 2; x < side; x += 4) if (!at(x, y)) { const t = turn[Math.floor(y / TURN_M) * tn + Math.floor(x / TURN_M)]; if (t === t) put(x, y, -Math.sin(t), Math.cos(t)); }
  return lots;
}
/** A band of \`half\` metres either side of a line. */
function band(mask, n, cell, a, b, half) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, nx = -uy * half, ny = ux * half, ex = ux * half * 0.7, ey = uy * half * 0.7; fillRings(mask, n, cell, [[[a[0] - ex + nx, a[1] - ey + ny], [b[0] + ex + nx, b[1] + ey + ny], [b[0] + ex - nx, b[1] + ey - ny], [a[0] - ex - nx, a[1] - ey - ny]]], LANE); }
