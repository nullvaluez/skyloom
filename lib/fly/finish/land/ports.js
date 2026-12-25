import { KIND, VESSELS } from './boat-kinds.js';
import { DECK, SHORE } from './kit-format.js';
import { features, fillRings, hash } from './streets.js';
import { KIND_OF } from './traffic-lanes.js';

/** Container terminals: lat, lon, metres round it whose industrial land is their yard. The map only knows it as industrial. */
const PORTS = [
  [40.68, -74.15, 2300], [40.668, -74.075, 900], [40.642, -74.188, 900], [40.6865, -74.0085, 500], [33.737, -118.25, 1300], [33.755, -118.215, 2200], [33.752, -118.277, 1300], [37.805, -122.325, 2200], [47.575, -122.352, 1600], [47.27, -122.405, 1800],
  [49.288, -123.085, 900], [49.017, -123.16, 1200], [32.125, -81.14, 1600], [32.833, -79.893, 900], [36.925, -76.325, 1400], [25.77, -80.165, 1500], [29.682, -94.995, 1100], [39.255, -76.545, 1000], [39.9, -75.14, 900], [42.343, -71.018, 700],
  [51.955, 4.03, 3500], [51.265, 4.3, 4500], [53.533, 9.905, 1600], [53.505, 9.935, 900], [53.59, 8.535, 2500], [51.955, 1.3, 1500], [50.905, -1.455, 1200], [51.503, 0.47, 1400], [49.465, 0.17, 3000], [39.44, -0.315, 1500], [36.135, -5.435, 1300], [41.34, 2.155, 1800], [44.42, 8.785, 1000], [37.955, 23.595, 1400],
  [1.262, 103.835, 1800], [1.27, 103.775, 2500], [22.335, 114.12, 1800], [22.57, 114.275, 1800], [31.34, 121.62, 3000], [30.62, 122.07, 3000], [35.075, 128.8, 2500], [35.105, 129.09, 1200], [35.605, 139.76, 1500], [35.612, 139.785, 700], [35.43, 139.68, 1200], [34.675, 135.22, 1500], [34.652, 135.4, 1000],
  [-33.975, 151.22, 1600], [-37.81, 144.915, 900], [-27.385, 153.17, 1500], [-36.843, 174.785, 700], [-23.93, -46.31, 1800], [-22.885, -43.21, 900], [-33.035, -71.625, 500], [-12.052, -77.148, 900], [-34.58, -58.365, 900], [-33.91, 18.44, 900], [-29.88, 31.025, 1300],
  [25.01, 55.055, 2500], [18.95, 72.945, 1500], [6.945, 79.85, 1200],
];

/** What a crane is among the berths. */
export const CRANE = 100;
const N = 512, YARD_M = 350; // raster of a tile's yards; how far behind a quay they reach where the map names no industrial land
const BLOCK_A = 26, BLOCK_B = 24, IN_A = 6, IN_B = 5, ROAD_A = 20, ROAD_B = 16, APRON_M = 62; // blocks of 2 x 6 stacks in fields of 6 x 5 with roads between, and the cranes' own ground

/** The ports that touch a tile, [x, y, r] in its metres. at(lat, lon): a place in the tile. */
export const portsAt = (at) => PORTS.map(([lat, lon, r]) => [...at(lat, lon), r]).filter(([x, y, r]) => x > -r && y > -r && x < 4000 + r && y < 4000 + r);

/** The industrial land of the ports round a tile: { polys, mask } (N x N), or null. */
export function portLand(vt, m, near) {
  if (!near.length) return null;
  const tileM = 4096 * m, cell = tileM / N, mask = new Uint8Array(N * N), one = new Uint8Array(N * N), polys = [];
  for (const f of features(vt, 'landuse', m)) if (f.type === 3 && f.props.class === 'industrial') {
    one.fill(0); fillRings(one, N, cell, f.rings, 1); let hit = false;
    for (let j = 4; j < N && !hit; j += 8) for (let i = 4; i < N && !hit; i += 8) hit = one[j * N + i] === 1 && near.some(([x, y, r]) => Math.hypot(i * cell - x, j * cell - y) < r);
    if (hit) { polys.push(f); for (let i = 0; i < N * N; i++) mask[i] |= one[i]; }
  }
  return { polys, mask, has: (x, y) => { const i = Math.floor(x / cell), j = Math.floor(y / cell); return i >= 0 && j >= 0 && i < N && j < N && mask[j * N + i] === 1; } };
}

/** The long straight quays of the terminals in the 3 x 3 tiles round one, longest first, each with inland(a, b): the place a metres along it and b behind it. shores: their shore lines. */
export function portQuays(shores, near, tileM) {
  const runs = [];
  shores.forEach((lines, n) => {
    const ox = ((n % 3) - 1) * tileM, oy = (Math.floor(n / 3) - 1) * tileM; let last = null;
    for (const [a, b, c, d, kind, deck] of lines ?? []) {
      const x0 = a + ox, y0 = b + oy, x1 = c + ox, y1 = d + oy; if (kind !== SHORE.quay || deck !== DECK.wall || !near.some(([x, y, r]) => Math.hypot(x0 - x, y0 - y) < r)) continue;
      const l = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / l, dy = (y1 - y0) / l;
      if (last && Math.hypot(last.x1 - x0, last.y1 - y0) < 1 && last.dx * dx + last.dy * dy > 0.996) { last.x1 = x1; last.y1 = y1; const q = Math.hypot(x1 - last.x0, y1 - last.y0); last.dx = (x1 - last.x0) / q; last.dy = (y1 - last.y0) / q; last.long = q; } else runs.push(last = { x0, y0, x1, y1, dx, dy, long: l, own: n === 4 });
    }
  });
  for (const r of runs) r.inland = (a, b) => [r.x0 + r.dx * a + r.dy * b, r.y0 + r.dy * a - r.dx * b]; // the water is on the side of (-dy, dx)
  return runs.filter((r) => r.long > 170).sort((a, b) => b.long - a.long);
}

/** What lies under the boxes where the map names no land: a strip behind each quay. */
export const portYards = (quays) => quays.filter((r) => r.own).map(({ long, inland }) => ({ type: 3, props: {}, rings: [[inland(0, 1), inland(0, YARD_M), inland(long, YARD_M), inland(long, 1), inland(0, 1)]] }));

/**
 * What stands in a port: cranes along the quays, stacks behind them in blocks, high masts at the roads between.
 * quays: portQuays, land: portLand, solid: [rings] of houses and water, ways: streets and tracks, origin: the tile's corner on
 * the plane its neighbours share, wet: is there water. { rows: still things (kit-format.js, traffic), masts: [x, y] each, berths: ships (kit-format.js) }.
 */
export function portRows(quays, land, solid, ways, u, tileM, origin, wet) {
  const rows = [], masts = [], berths = []; if (!quays.length) return { rows, masts, berths };
  const cell = tileM / N, open = land.mask.slice(); for (const rings of solid) fillRings(open, N, cell, rings, 0);
  for (const c of ways) for (let i = 1; i < c.pts.length; i++) {
    const [a, b] = [c.pts[i - 1], c.pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), r = Math.ceil(((c.widthM ?? 4) / 2 + 3) / cell);
    for (let s = 0; s <= l; s += cell) { const x = Math.floor((a[0] + ((b[0] - a[0]) * s) / l) / cell), y = Math.floor((a[1] + ((b[1] - a[1]) * s) / l) / cell); for (let q = y - r; q <= y + r; q++) if (q >= 0 && q < N) for (let p = x - r; p <= x + r; p++) if (p >= 0 && p < N) open[q * N + p] = 0; }
  }
  const free = (x, y) => { const i = Math.floor(x / cell), j = Math.floor(y / cell); return i >= 0 && j >= 0 && i < N && j < N && open[j * N + i] === 1; };
  for (const r of quays) {
    if (!r.own) continue; let clear = 0, tried = 0; for (let a = 20; a < r.long; a += 40, tried += 2) clear += free(...r.inland(a, 25)) + free(...r.inland(a, 60)); if (clear < tried * 0.4) continue;
    for (let a = 30; a < r.long; a += 90) masts.push(r.inland(a, 34)); // the cranes' ground is lit all night
    // Ships lie at half of the berths: three or four cranes stand together, of one paint, and then for a while none.
    const stands = []; // of each berth: where its places are, how many cranes
    if (r.long > 300) for (let a = 45, i = 0; a < r.long - 30; a += 84 + 50 * hash(r.x0, i, 1), i++) { const berth = Math.floor(i / 4), [x, y] = r.inland(a, 10), s = (stands[berth] ??= { at: [], cranes: 0 }); s.at.push(a); if (hash(r.x0, berth, 9) < 0.56 && free(...r.inland(a, 30))) { s.cranes++; rows.push([x * u, y * u, -r.dy, r.dx, KIND_OF.crane + hash(r.x0, berth, 2) * 0.98, 0, 0, 0]); berths.push([x * u, y * u, -r.dy * 1000, r.dx * 1000, CRANE, 0]); } }
    // A ship under the cranes, a bulk carrier where there are none, a tug that waits at the bow: along the quay, a fender's width off it.
    let end = 0;
    const moor = (kind, a, seed) => {
      const { long, beam } = VESSELS[kind], off = -(beam / 2 + 2.2), way = hash(r.x0, seed, 12) < 0.5 ? 1 : -1; if (a - long / 2 < end || a + long / 2 > r.long - 4) return false;
      if (![-0.48, 0, 0.48].every((q) => wet(...r.inland(a + q * long, off)) && wet(...r.inland(a + q * long, off * 2 - 8)))) return false;
      const [x, y] = r.inland(a, off); berths.push([x * u, y * u, r.dx * way * 1000, r.dy * way * 1000, kind, hash(r.x0, seed, 13) * 1000]); end = a + long / 2 + 9; return true;
    };
    stands.forEach(({ at, cranes }, i) => {
      const middle = (at[0] + at.at(-1)) / 2, fit = (kind) => Math.min(Math.max(middle, end + VESSELS[kind].long / 2 + 6), r.long - VESSELS[kind].long / 2 - 6);
      if (cranes > 1 ? !moor(KIND.container, fit(KIND.container), i) : hash(r.x0, i, 10) > 0.4 || !moor(KIND.bulk, fit(KIND.bulk), i)) return;
      if (hash(r.x0, i, 14) < 0.5) moor(KIND.harbour, end + VESSELS[KIND.harbour].long / 2 + 5, i + 50);
    });
  }
  // One grid for the port, along its longest quay.
  const { dx, dy } = quays[0], [ox, oy] = origin, corners = [[0, 0], [tileM, 0], [0, tileM], [tileM, tileM]].map(([x, y]) => [(x + ox) * dx + (y + oy) * dy, (y + oy) * dx - (x + ox) * dy]), [as, bs] = [0, 1].map((k) => corners.map((c) => c[k]));
  const along = (i) => i * BLOCK_A + Math.floor(i / IN_A) * ROAD_A, across = (j) => j * BLOCK_B + Math.floor(j / IN_B) * ROAD_B, spot = (a, b) => [a * dx - b * dy - ox, a * dy + b * dx - oy];
  const per = [BLOCK_A + ROAD_A / IN_A, BLOCK_B + ROAD_B / IN_B], within = (x, y) => x > 13 && y > 13 && x < tileM - 13 && y < tileM - 13;
  for (let j = Math.floor(Math.min(...bs) / per[1]) - 1; j <= Math.max(...bs) / per[1] + 1; j++) for (let i = Math.floor(Math.min(...as) / per[0]) - 1; i <= Math.max(...as) / per[0] + 1; i++) {
    const a = along(i), b = across(j), [x, y] = spot(a, b); if (!within(x, y)) continue;
    if (i % 3 === 0 && j % IN_B === 0) { const p = spot(a - 16, b - 15); if (land.has(...p)) masts.push(p); }
    const field = hash(Math.floor(i / IN_A), Math.floor(j / IN_B), 7), one = hash(i, j, 8); if (field < 0.12 || one < 0.1) continue;
    if (![[0, 0], [12.5, 8], [12.5, -8], [-12.5, 8], [-12.5, -8], [0, 8], [0, -8]].every(([p, q]) => free(...spot(a + p, b + q)))) continue;
    if (quays.some((r) => { const p = (x - r.x0) * r.dx + (y - r.y0) * r.dy, q = (x - r.x0) * r.dy - (y - r.y0) * r.dx; return p > -15 && p < r.long + 15 && q > -8 && q < APRON_M; })) continue;
    rows.push([x * u, y * u, dx, dy, KIND_OF.block + (field > 0.84 ? 0.19 * one : 0.2 + 0.78 * one), 0, 0, 0]); // the first fifth of the dice: a field of single boxes
  }
  return { rows, masts, berths };
}
