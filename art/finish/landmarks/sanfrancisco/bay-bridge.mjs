import { circle, mix, rect } from '../kit.mjs';
import { cable, carriageway, course, level, open, parabola, range, round, streetLamps, truss } from '../span.mjs';

/**
 * San Francisco-Oakland Bay Bridge. West, 1936, Charles Purcell and Ralph Modjeski, architect Timothy Pflueger: two suspension
 * bridges end to end with one anchorage between them, main spans 2,310 ft, side spans 1,160 ft; towers W-2 and W-6 458 ft, W-3 and W-5
 * 502 ft over the water, from 40 ft up; cross-shaped shafts 30 by 20 ft, 83 ft apart at the foot, two crosses under the
 * road and three over it, an open gallery on top; trusses 66 ft apart and 35 ft deep, 30 ft from hanger to hanger, five lanes on each
 * of two decks (National Register nomination 00000525, section 7; Caltrans). The Bay Lights, Leo Villareal, on the northern hangers, lit again
 * since 20 March 2026 (illuminate.org). East, 2013: one tower of 160 m with four shafts and shear links, main span 385 m, back span
 * 180 m, one cable looped round the western end, hangers leaning out to the edges of two steel boxes, beams of 10 by 5.5 m every
 * 30 m between them; skyway of two concrete boxes, spans of 160 m, 5.5 m deep and 9 m at the piers (Caltrans, SMIP04). The course
 * of the roads, the towers' places and heights, tunnel and bearings: the map; the ground: the game's own elevation.
 * x along the bridge towards Oakland, z to its right (south-east), y above the sea. The upper road goes west, the lower one east.
 */
const STEEL = '#a9afb0', SHADE = '#8f9698', STONE = '#bab6ab', WHITE = '#f1f1ec', FLOOR = '#53595b';
const near = (k) => k.lod === 0, C = { sheet: 'concrete', tint: STONE };

// --- the western crossing, from the middle of its anchorage ---------------------------------------------------------------------
const M2 = 1084, M3 = 379.5, W1 = 1438, HALF = 9.7, DOWN = -7.7, LOW = -9.7, RIM = 1, PLANE = 10.06, PANEL = 9.144, H2 = 139.6, H3 = 153;
/** The upper road: over a crest at the anchorage, down to the city's own elevated road on Rincon Hill (43 m), level at the height of the tunnel's upper deck. */
const crest = (x) => 76.7 - 1.3e-5 * x * x, SLOPE = 2.6e-5 * M2;
const U = (x) => (x < -M2 ? crest(M2) + (x + M2) * SLOPE + 6.2e-6 * (x + M2) ** 2 : x < 1010 ? crest(x) : x < 1270 ? 60.2 + 4.79e-5 * (x - 1270) ** 2 : 60.2);
const ROADS = [[-8.75, 8.75, 5]];

/** The double deck between two trusses. */
function decks(k, a, b, step = [PANEL, 27.5, 90][k.lod]) {
  const near_ = near(k), n = Math.max(1, Math.round((b - a) / 90));
  for (let i = 0; i < n; i++) {
    const p = a + ((b - a) * i) / n, q = a + ((b - a) * (i + 1)) / n;
    k.solid(`deck${Math.round(p)}`, () => {
      level(k, U, p, q, HALF, step, { paint: SHADE, roads: ROADS, deep: 1.9, rail: 0, floor: FLOOR });
      level(k, U, p, q, HALF, step, { dy: DOWN, paint: SHADE, roads: ROADS, deep: 1.7, rail: 0, floor: FLOOR });
    });
  }
  for (const s of [1, -1]) truss(k, U, a, b, s * PLANE, LOW, RIM, { panel: PANEL, paint: STEEL, chord: 0.86, post: 0.42, tie: 0.52, diagonals: 'w', reach: 1, holes: 'warren' });
  if (near_) { // the wind bracing between the lower chords
    k.use({ sheet: 'steel', tint: SHADE }); const xs = range(a, b, PANEL * 2);
    for (let i = 0; i + 1 < xs.length; i++) for (const s of [1, -1]) k.beam([xs[i], U(xs[i]) + LOW + 0.4, -s * PLANE], [xs[i + 1], U(xs[i + 1]) + LOW + 0.4, s * PLANE], 0.42, 0.42);
  }
}
/** A shaft's plan at a height: a cross, longer along the bridge; t from the foot to the top. */
const shaft = (t, z) => { const [a, b, c, d] = mix([4.57, 3.05, 1.7, 2.6], [3.35, 2.4, 1.35, 1.95], t); return [[-a, c], [-d, c], [-d, b], [d, b], [d, c], [a, c], [a, -c], [d, -c], [d, -b], [-d, -b], [-d, -c], [-a, -c]].map(([x, y]) => [x, z + y]); };
const BASE = 12.2;
/** One of the four towers. H: top of its steel. */
function tower(k, x, H) {
  const u = U(x), z = (y) => 12.65 - 2.59 * ((y - BASE) / (H - BASE)), lit = [0.42, u + 6, 58], S = { sheet: 'steelwork', tint: STEEL, lit }, D = { sheet: 'steelwork', tint: SHADE, lit };
  /** A brace of two plated faces, laced between them. */
  const bar = ([y0, z0], [y1, z1], w, deep, paint = S) => {
    k.use(paint).beam([0, y0, z0], [0, y1, z1], w, deep, { up: [1, 0, 0], sides: near(k) ? 'tb' : 'tblr' }); if (!near(k)) return;
    const l = Math.hypot(y1 - y0, z1 - z0), ny = (z1 - z0) / l, nz = -(y1 - y0) / l;
    for (const s of [1, -1]) { const e = (y, c, q) => [q * deep / 2, y + (s * ny * w) / 2, c + (s * nz * w) / 2]; open(k, [e(y0, z0, -1), e(y0, z0, 1), e(y1, z1, 1), e(y1, z1, -1)], { sheet: 'lacing', paint: SHADE, nv: Math.round(l / deep), lit }); }
  };
  k.at([x, 0, 0], 0, () => {
    const cuts = range(BASE, H, [23, 47, 200][k.lod]), at = (y) => (y - BASE) / (H - BASE);
    for (const s of [1, -1]) {
      k.use(S);
      for (let i = 0; i + 1 < cuts.length; i++) { const [a, b] = [cuts[i], cuts[i + 1]]; if (k.lod < 2) k.taper(shaft(at(a), s * z(a)), a, shaft(at(b), s * z(b)), b); else k.taper(rect(8.4, 5, 0, 0, s * z(a)), a, rect(6, 4, 0, 0, s * z(b)), b); }
      k.cap(k.lod < 2 ? shaft(1, s * z(H)) : rect(6, 4, 0, 0, s * z(H)), H);
      k.use(D).box(6, 1.5, 4.2, [0, H, s * z(H)]).box(4.4, 1.5, 2.2, [0, H + 1.5, s * z(H)]); // the saddle's housing
      if (near(k)) k.use({ sheet: 'steel', tint: SHADE }).box(0.3, 4, 0.3, [0, H + 3, s * z(H)]);
    }
    const inner = (y) => z(y) - 1.9, crosses = (y0, y1, n) => { for (let i = 0; i < n; i++) { const a = y0 + ((y1 - y0) * i) / n, b = y0 + ((y1 - y0) * (i + 1)) / n; for (const s of [1, -1]) bar([a, -s * inner(a)], [b, s * inner(b)], 2.1, 3.5 - 0.06 * (s > 0)); if (near(k)) for (const f of [1, -1]) k.use(S).face(circle(2.3, 8).map(([p, q]) => [f * 1.8, (a + b) / 2 - q, -f * p]), null, [f, 0, 0]); } };
    const beam = (y0, y1, deep, paint = S) => k.use(paint).box(deep, y1 - y0, 2 * inner(y0) + 0.6, [0, y0, 0], { bottom: true });
    const foot = u + LOW;
    beam(BASE + 0.7, BASE + 3.8, 4.2); crosses(BASE + 3.8, foot - 6, 2); beam(foot - 6, foot - 0.6, 4.6); if (k.lod < 2) beam(u - 2.4, u - 0.3, 3, D);
    crosses(u + 6.4, H - 9.4, 3);
    beam(H - 9.4, H - 7, 4.6); beam(H - 2.6, H - 0.3, 5); // the open gallery
    const n = [9, 5, 0][k.lod], w = inner(H); for (let i = 0; i < n; i++) k.use(S).box(near(k) ? 3.4 : 3, 4.4, near(k) ? 0.7 : 1, [0, H - 7, -w + ((i + 0.5) * 2 * w) / n]);
  });
}
/** A tower's pier in the water: a fender of concrete with timber about it, the caisson and the stepped base of the steel. */
function pier(k, x, long = 38.7) {
  const w = long / 2; k.at([x, 0, 0], 0, () => {
    k.use({ sheet: 'planks', tint: '#5b5148' }).prism(rect(31, long + 8.5), -8, 3.3, { roof: C }); k.use(C).prism(rect(22.9, long), -8, 6.2);
    if (k.lod > 1) return void k.prism(rect(13, long - 5), 6.2, BASE);
    k.prism([[-7.4, w - 4], [-5.2, w - 4], [-5.2, w - 1.8], [5.2, w - 1.8], [5.2, w - 4], [7.4, w - 4], [7.4, 4 - w], [5.2, 4 - w], [5.2, 1.8 - w], [-5.2, 1.8 - w], [-5.2, 4 - w], [-7.4, 4 - w]], 6.2, BASE);
  });
}
/** Moran's Island: the anchorage both bridges pull at, 285 ft of concrete in deep vertical folds; the roads go through it between two walls. */
function anchorage(k) {
  const L = 28, Z = 13.4, top = U(0) + LOW - 0.6, head = 85.5; // half length, half width
  k.use({ sheet: 'planks', tint: '#5b5148' }).prism(rect(69, 40), -8, 3.4, { roof: C });
  k.use(C).prism(rect(62, 31), -8, 9);
  k.prism(rect(2 * L, 2 * Z - 1.6), 9, top);
  for (const s of [1, -1]) {
    if (k.lod < 2) for (const [x, w, h] of [[-24.6, 6.8, 0], [-14.2, 5.4, -5], [-4.7, 5.4, -9], [4.7, 5.4, -9], [14.2, 5.4, -5], [24.6, 6.8, 0]]) k.box(w, top + h - 9, 1.6, [x, 9, s * (Z - 0.1)]).box(w - 1.8, top + h - 12, 0.7, [x, 9, s * (Z + 0.95)]);
    if (k.lod < 2) for (const e of [1, -1]) k.box(1.5, top - 9, 5.6, [e * (L + 0.7), 9, s * 9.9]).box(0.8, top - 13, 3.6, [e * (L + 1.8), 9, s * 10.1]);
    // the walls beside the roads, stepped at both ends, where the cables go in
    k.box(2 * L - 8, head - top, 4.6, [0, top, s * 11.9], { yaw: 0 }); for (const e of [1, -1]) k.box(5, head - top - 2.2, 4.6, [e * (L - 1.6), top, s * 11.9]); if (near(k)) for (let i = -4; i <= 4; i++) k.box(2.2, head - top - 3, 0.6, [i * 5.2, top, s * 14.4]);
  }
}
/** Main cables of one half, t = -1 towards the city, 1 towards the island. */
const curveOf = (t) => {
  const a = parabola(M3, H3 + 2, M2, H2 + 2, 70.4), b = parabola(27, 82, M3, H3 + 2, 17.6), end = t < 0 ? [W1, U(-W1) + 4.6] : [1433, U(1433) + 3.2], c = parabola(M2, H2 + 2, end[0], end[1], 17.6);
  return { y: (x) => { const d = Math.abs(x); return d < M3 ? b(d) : d < M2 ? a(d) : c(d); }, stops: [27, M3, M2, end[0]] };
};
function cables(k, t) {
  const { y, stops } = curveOf(t);
  for (const z of [-PLANE, PLANE]) for (let i = 0; i < 3; i++) {
    const [a, b] = [t * stops[i], t * stops[i + 1]];
    cable(k, y, Math.min(a, b), Math.max(a, b), z, { radius: 0.365, step: 18, hangers: PANEL, foot: (x) => U(x) + RIM, hangerRadius: 0.085, tint: '#9aa1a3', hangerTint: '#747b7e', skip: 5 });
  }
  if (!near(k)) return;
  for (const x of range(t * 30, t * (stops[3] - 3), PANEL)) {
    if (Math.min(Math.abs(Math.abs(x) - M2), Math.abs(Math.abs(x) - M3)) < 5) continue;
    const h = y(x) - U(x) - RIM; if (h > 2.4) k.point([x, y(x) - 0.5, -PLANE - 0.25], '#f3f6ff', { power: 1.1, size: h - 0.7, kind: 9 }); // the Bay Lights
    k.point([x, y(x) + 0.75, PLANE], '#ffeccf', { power: 1.1, size: 0.26 }); if (Math.round(x / PANEL) % 2) k.point([x, y(x) + 0.75, -PLANE], '#ffeccf', { power: 1.1, size: 0.26 });
  }
}
/** Lamps over the upper road, a row of light under it, and the wash on towers and trusses. */
function lamps(k, a, b, towers) {
  if (!near(k)) return;
  streetLamps(k, U, a, b, 46, [-9.3, 9.3], { up: 9, color: '#ffe9cc', power: 1.1, pool: 0.75 });
  for (const x of range(a, b, PANEL)) for (const s of [1, -1]) k.point([x, U(x) - 2.6, s * 7.4], '#ffc27c', { power: 0.8, size: 0.28 }); // the lower road glows between the trusses
  for (const x of range(a, b, 18.3)) for (const s of [1, -1]) k.lamp([x, U(x) - 2.4, s * 6], [x, U(x) + DOWN, s * 8], { angle: 78, power: 1.3 });
  for (const [x, H] of towers) for (const t of [-1, 1]) for (const s of [1, -1]) {
    k.lamp([x + t * 21, U(x) + 1.5, s * 11.5], [x, H - 18, s * 10.4], { angle: 27, power: 13, size: 1.2 }); k.lamp([x + t * 13.5, 6.5, s * 15], [x, 50, s * 11.8], { angle: 34, power: 6, size: 1.2 });
    if (t > 0) k.point([x, H + 7.2, s * PLANE], '#ff2a12', { power: 1.8, kind: 1 });
  }
  if (b < W1) for (const s of [1, -1]) for (const x of [-20, 0, 20]) k.lamp([x * 1.3, 5, s * 19.4], [x, 62, s * 13], { angle: 40, power: 34, size: 1.4 }); // Moran's Island, from its fender
}
/** A steel pier on land, in the manner of the towers. */
function bent(k, x, foot) {
  const top = U(x) + LOW, z = 10.4; k.solid(`bent${Math.round(x)}`, () => {
    k.use(C).prism(rect(7, 28, 0, x), foot - 6, foot + 2.4);
    for (const s of [1, -1]) k.use({ sheet: 'steelwork', tint: STEEL }).box(3.4, top - foot - 2.4, 2.2, [x, foot + 2.4, s * z], { top: false });
    const n = Math.max(1, Math.round((top - foot - 2.4) / 19)), at = (i) => foot + 2.4 + ((top - foot - 2.4) * i) / n;
    for (let i = 0; i < n; i++) for (const s of [1, -1]) { k.use({ sheet: 'steelwork', tint: STEEL }).beam([x, at(i), -s * (z - 1)], [x, at(i + 1), s * (z - 1)], 1.1, 1.9, { up: [1, 0, 0] }); k.box(2.2, 1.6, 2 * z, [x, at(i + 1) - 1.6, 0], { bottom: true }); }
  });
}
/** Rincon Hill to the pier at the Embarcadero: the concrete viaduct that bends off the hill, the anchorage, three spans of truss. */
const HILL = [[-1400, -0.2], [-1700, -0.6], [-1750, -1.4], [-1810, -8.6], [-1851, -17], [-1875, -23.6], [-2002, -57]].reverse();
/** The lower road runs into the hill. */
const under = (x) => { const t = Math.min(1, Math.max(0, (-1780 - x) / 90)); return U(x) + DOWN - 3.6 * t * t * (3 - 2 * t); };
function approach(k) {
  const city = course(HILL, 26), y = (s) => U(city.at(s)[0]), a = city.where(-1877), b = city.where(-1668), rough = { half: 9.9, roads: ROADS, box: { sheet: 'concrete', tint: '#aaa69b' } };
  k.solid('viaduct', () => { carriageway(k, city, a, b, y, { ...rough, foot: 8.6, deep: () => 2.1 }); carriageway(k, city, a, b, (s) => under(city.at(s)[0]), { ...rough, foot: 8.6, deep: () => 2.1 }); });
  k.solid('viaduct-legs', () => { for (const s of range(a + 10, b - 14, 21)) for (const t of [1, -1]) { const [x, , z] = city.point(s, t * 9.1, 0), d = city.dir(s); k.use({ sheet: 'concrete', tint: '#aaa69b' }).box(1.7, y(s) - 2, 1.5, [x, 0, z], { yaw: (Math.atan2(d[1], d[0]) * 180) / Math.PI, top: false }); } });
  k.solid('city-anchorage', () => {
    const [x0, x1] = [-1668, -1606], m = (x0 + x1) / 2, top = U(m) + DOWN - 2.4;
    k.use(C).prism(rect(x1 - x0, 33, 0, m), 0, 20).prism(rect(x1 - x0 - 5, 29, 0, m), 20, top);
    for (const s of [1, -1]) { k.box(x1 - x0 - 5, U(m) + 3 - top, 2.6, [m, top, s * 13.2]); if (k.lod < 2) for (let i = -2; i <= 2; i++) k.box(6.4, top - 6, 1.5, [m + i * 11.4, 0, s * 17]).box(4.4, top - 3, 1.4, [m + i * 11.4, 0, s * 15.2]); }
  });
  k.solid('pier-w1', () => {
    k.use(C); for (const s of [1, -1]) { k.box(15, U(-W1) + 5.6, 5.4, [-W1, 0, s * 12.8]); if (k.lod < 2) k.box(10.6, U(-W1) + 2.4, 1.6, [-W1, 0, s * 16]).box(17.4, U(-W1) - 6, 3, [-W1, 0, s * 12.8]); }
    k.box(11, U(-W1) + LOW - 1, 21, [-W1, 0, 0]);
  });
  bent(k, -1494, 4); bent(k, -1550, 4.6); decks(k, -1606, -W1);
  const drop = parabola(-1612, 9, -W1, U(-W1) + 4.6, 0); for (const z of [-PLANE, PLANE]) cable(k, drop, -1612, -W1, z, { radius: 0.365, step: 60, tint: '#9aa1a3' });
  if (!near(k)) return;
  streetLamps(k, U, -1600, -W1, 46, [-9.3, 9.3], { up: 9, color: '#ffe9cc', power: 1.1, pool: 0.75 });
  for (const s of range(a + 8, b, 46)) for (const t of [1, -1]) { const p = city.point(s, t * 9.3, y(s) + 9); k.point(p, '#ffe9cc', { power: 1.1, size: 0.3 }); k.lamp(p, [p[0], p[1] - 9, p[2]], { angle: 66, power: 0.75 }); }
}
/** Yerba Buena: the truss ends in the hillside, the upper road goes on over the lower one to the mouth of the tunnel. */
const MOUTH = 1558;
function mouth(k, name, up, low, depth = 10) { // the portal's face looks towards -x, its foot at y = low - 1
  const w = 10.6, arch = round(0, 2 * w, low - 1.5, up + 8.2, k.lod ? 8 : 20);
  k.solid(name, () => {
    k.use(C).plate([[-19, low - 4], [19, low - 4], [19, up + 13], [13.4, up + 13], [13.4, up + 16.5], [-13.4, up + 16.5], [-13.4, up + 13], [-19, up + 13]], [arch], depth, { origin: [depth / 2, 0, 0], right: [0, 0, -1], holeSurface: { sheet: 'concrete', tint: '#6d6a62' }, smoothHoles: true });
    k.use({ sheet: 'plain', tint: '#0b0a09' }).face(arch.map(([p, y]) => [depth - 0.6, y, p]), null, [-1, 0, 0]);
    if (k.lod < 2) { for (const s of [1, -1]) k.use(C).box(1.6, up + 14.5 - low, 2.6, [-0.7, low - 2, s * 13.8]).box(1.1, up + 11 - low, 1.6, [-0.5, low - 2, s * 17.4]); k.use(C).box(1.2, 1.5, 22, [-0.6, up + 10.6, 0], { bottom: true }); }
  });
}
function island(k) {
  const near_ = near(k); k.solid('island-end', () => {
    k.use(C).box(20, 34, 31, [1443, 16, 0]); for (const s of [1, -1]) k.box(14, U(W1) + 5 - 34, 3.4, [1441, 34, s * 12]);
    level(k, U, 1433, MOUTH + 9, HALF, [20, 40, 60][k.lod], { paint: STONE, roads: ROADS, deep: 1.5, rail: 0.9 }); level(k, U, 1433, MOUTH + 9, HALF, [20, 40, 60][k.lod], { dy: DOWN, paint: STONE, roads: ROADS, deep: 1.5, rail: 0 });
    for (const x of range(1462, 1544, near_ ? 13.6 : 27)) { for (const s of [1, -1]) k.use(C).box(1.2, 16, 1.2, [x, U(x) - 17.4, s * 9.2], { top: false }); k.box(1.3, 1.1, 18.4, [x, U(x) - 2.5, 0], { bottom: true }); }
  });
  k.at([MOUTH, 0, 0], 0, () => mouth(k, 'mouth-west', U(MOUTH), U(MOUTH) + DOWN));
  if (near_) for (const y of [U(MOUTH) + 5.4, U(MOUTH) - 2.4]) for (const s of [1, -1]) k.point([MOUTH + 5, y, s * 5.6], '#ffc27e', { power: 1.2, size: 0.4 }); // the light in the bore
}
function half(k, t) {
  const at = (x, H, name) => k.solid(name, () => { pier(k, t * x, x === M2 && t < 0 ? 36 : 38.7); tower(k, t * x, H); });
  at(M3, H3, `tower-${t < 0 ? 'w3' : 'w5'}`); at(M2, H2, `tower-${t < 0 ? 'w2' : 'w6'}`);
  if (t < 0) k.solid('anchorage-w4', () => anchorage(k)); else island(k);
  if (t < 0) decks(k, -W1, 27); else decks(k, 27, 1434);
  cables(k, t); const list = [[t * M3, H3], [t * M2, H2]]; if (t < 0) lamps(k, -W1 + 20, 24, list); else lamps(k, 32, MOUTH - 8, list);
}

// --- the eastern crossing, from the foot of its tower -----------------------------------------------------------------------------
const BACK = -180, FRONT = 385, OUT = 36.2, TOP = 156; // where the cable's planes meet the deck: 36.2 m either side of the tower
const EAST = [[-801, 122.8], [-755, 112.2], [-634, 82.6], [-480, 45.6], [-366, 29.2], [-281, 22.3], [387, 22.3], [489, 28], [619, 49.4], [716, 77.1], [798, 107.9], [1311, 352.9], [2158, 758.6], [2263, 810.6], [2394, 878.3], [2519, 947.5], [2660, 1030]];
const WEST = [[-802, 119.3], [-723, 100.5], [-612, 71.3], [-450, 18.6], [-409, 7.1], [-353, -5.4], [-295, -15.1], [-240, -19.6], [-195, -21.3], [387, -21.3], [459, -16.6], [531, -9.4], [603, 2.9], [645, 12.5], [674, 19.9], [743, 41.8], [811, 67.7], [877, 97.9], [1336, 318.6], [2224, 744.8], [2430, 851.7], [2532, 908.3], [2680, 995]];
/** Height of either road by x: from the tunnel's two levels to one over the water, down to the shore of Oakland. */
const run = (points) => (x) => { let i = 0; while (i < points.length - 2 && x > points[i + 1][0]) i++; const [a, b] = [points[i], points[i + 1]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); };
const eased = (f, soft) => (x) => [-1, -0.5, 0, 0.5, 1].reduce((s, t, i) => s + f(x + t * soft) * [1, 2, 3, 2, 1][i], 0) / 9;
const RISE = [[-180, 54.2], [0, 53.8], [385, 50.2], [2640, 7.2], [2760, 6.4]], yEast = eased(run([[-900, 52.5], [-640, 52.6], ...RISE]), 60), yWest = eased(run([[-900, 60.2], [-760, 60.2], [-400, 55.8], ...RISE]), 60);
const SHELL = { sheet: 'metal', tint: WHITE }, CAST = { sheet: 'concrete', tint: '#cfccc3' };
/** Five lanes between two shoulders; the footpath hangs on the southern side of the eastbound road. */
const five = { half: 14.1, roads: [[-9, 9, 5]], rail: 0.95 };

const swing = { y: parabola(BACK - 3, 55.5, 0, TOP, 7), front: parabola(0, TOP, FRONT, 51, 18) };
const loop = (x) => (x < 0 ? swing.y(x) : swing.front(x));
/** Planes through the tower's top and the outer edge of each deck: the cable lies in them, and so do its hangers. */
const lean = (x) => { const d = yEast(x); return OUT - ((OUT - 2.6) * Math.max(0, loop(x) - d)) / (TOP - yEast(0)); };
function sail(k) {
  const near_ = near(k), T = (y) => 1 - 0.33 * ((y - 4) / 152), lit = [0.5, 60, 60], S = { ...SHELL, lit };
  // the tower: four five-sided shafts with a slot between them, bridged by links
  k.solid('tower-t1', () => {
    k.use(CAST).prism(circle(17, 8).map(([x, z]) => [x * 1.05, z * 0.86]), -8, 5.2); k.prism(circle(13, 8).map(([x, z]) => [x * 1.0, z * 0.8]), 5.2, 8.4);
    const leg = (y, a, b) => { const t = T(y), X = 9.7 * t, Z = 6.75 * t, g = 1.15, c = 2.9 * t, p = [[g, g * 0.8], [X, g * 0.8], [X, Z - c], [X - c, Z], [g, Z]].map(([x, z]) => [x * a, z * b]); return a * b > 0 ? p.reverse() : p; };
    const cuts = range(8.4, 151, [24, 48, 143][k.lod]);
    if (k.lod < 2) for (const a of [1, -1]) for (const b of [1, -1]) { k.use(S); for (let i = 0; i + 1 < cuts.length; i++) k.taper(leg(cuts[i], a, b), cuts[i], leg(cuts[i + 1], a, b), cuts[i + 1]); k.cap(leg(151, a, b), 151); }
    else k.use(S).taper(rect(19, 13), 8.4, rect(12.6, 8.8), 151).cap(rect(12.6, 8.8), 151);
    if (k.lod < 2) for (const y of range(17, 144, near_ ? 4.6 : 12)) { const t = T(y); k.use({ sheet: 'steel', tint: '#c9ccca', lit }); for (const s of [1, -1]) k.box(2.4, near_ ? 1.7 : 3, 1.4, [0, y, s * 4.4 * t], { bottom: true }).box(1.4, near_ ? 1.7 : 3, 1.9, [s * 6.2 * t, y, 0], { bottom: true }); }
    // the head: a grillage over the shafts and the covers of the two saddles
    k.use(S).box(14, 3.4, 10.4, [0, 151, 0], { bottom: true }); for (const s of [1, -1]) k.taper(rect(12, 2.6, 0, 0, s * 2.7), 154.4, rect(6.4, 1.9, 0, 0, s * 2.7), 158.6).cap(rect(6.4, 1.9, 0, 0, s * 2.7), 158.6);
  });
  // two boxes and the beams between them
  for (const [name, road, c] of [['north', yWest, course(WEST, 45)], ['south', yEast, course(EAST, 45)]]) {
    const a = c.where(BACK - 8), b = c.where(FRONT + 4), y = (s) => road(c.at(s)[0]), n = 4;
    white(k, c, road, a + 12, b - 4);
    for (let i = 0; i < n; i++) k.solid(`box-${name}${i}`, () => carriageway(k, c, a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n, y, { ...five, foot: 9.6, deep: () => 5.5, edge: 1.5, box: SHELL, floor: '#8b8b86', walks: name === 'south' ? [[14.4, 19]] : [] }));
  }
  k.solid('beams', () => { for (let x = BACK + 15; x < FRONT; x += 30) if (Math.abs(x) > 14) { const y = yEast(x); k.use(SHELL).box(10, 4.4, 17, [x, y - 5.4, 0.4], { bottom: true }); } });
  path(k, BACK - 8, FRONT + 4);
  // piers: W2 on the island's shore, E2 in the bay
  k.solid('pier-w2', () => { const y = yEast(BACK) - 5.5; k.use(CAST).box(15, 7, 74, [BACK, y - 7, 0.4], { bottom: true }); for (const s of [1, -1]) for (const z of [11, 30]) k.box(8.5, y - 9, 7, [BACK, 2, s * z], { top: false }); });
  k.solid('pier-e2', () => { const y = yEast(FRONT) - 5.5; k.use(CAST).box(8, 6, 66, [FRONT, y - 6, 0.4], { bottom: true }); for (const s of [1, -1]) { k.box(6.4, y - 6, 9, [FRONT, 0, s * 22], { top: false }); footing(k, [FRONT, s * 22], [1, 0], 17); } });
  if (k.lod > 1) return;
  // the cable, from the eastern ends of the decks over the tower and round behind the western end
  const pts = [...range(BACK - 3, 0, 12), ...range(0, FRONT, 12).slice(1)].map((x) => [x, loop(x), lean(x)]), hang = [...range(-172, -12, 10), ...range(14, 374, 10)];
  for (const s of [1, -1]) {
    if (near_) { for (let i = 0; i + 1 < pts.length; i++) k.wire([pts[i][0], pts[i][1], s * pts[i][2] + 0.4], [pts[i + 1][0], pts[i + 1][1], s * pts[i + 1][2] + 0.4], 0.39, '#dcdedb'); }
    if (near_) for (const x of hang) { const y = loop(x), d = yEast(x) + 0.4; if (y - d > 1.4) for (const o of [-0.35, 0.35]) k.wire([x + o, y - 0.3, s * lean(x) + 0.4], [x + o, d, s * OUT + 0.4], 0.055, '#c3c7c6'); }
    if (k.lod === 1) for (const [a, b] of [[BACK, -90], [-90, 0], [0, 130], [130, 260], [260, FRONT]]) k.unseen('cable', (h) => { const xs = range(a, b, 16); for (let i = 0; i + 1 < xs.length; i++) { const [p, q] = [xs[i], xs[i + 1]]; h.face([[p, yEast(p), s * OUT + 0.4], [q, yEast(q), s * OUT + 0.4], [q, loop(q), s * lean(q) + 0.4], [p, loop(p), s * lean(p) + 0.4]]); } });
  }
  if (!near_) return;
  k.cable([[-183, 54, OUT], [-189, 50, OUT - 3], [-191, 49, 20], [-191, 49, -20], [-189, 50, 3 - OUT], [-183, 54, -OUT]], 0.39, '#dcdedb');
  for (const t of [-1, 1]) for (const s of [1, -1]) { k.lamp([t * 26, 55.5, s * 9.5], [0, 128, s * 3], { angle: 26, power: 20, size: 1.4 }); k.lamp([t * 15, 55, s * 9.4], [t * 5, 80, s * 4], { angle: 34, power: 6 }); }
  for (let y = 62; y < 150; y += 9.2) for (const s of [1, -1]) k.point([0, y, s * 1.6], '#eaf0ff', { power: 0.5, size: 0.3 }); // light in the slots
  for (const s of [1, -1]) k.point([0, 160.4, s * 2.7], '#ff2a12', { power: 1.8, kind: 1 });
}
/** A pile cap at the water's face, pointed against the current. */
function footing(k, [x, z], [dx, dz], r) { const yaw = (Math.atan2(dz, dx) * 180) / Math.PI; k.at([x, 0, z], yaw, () => k.use(CAST).prism([[-r * 0.55, r * 0.8], [r * 0.55, r * 0.8], [r * 0.75, 0], [r * 0.55, -r * 0.8], [-r * 0.55, -r * 0.8], [-r * 0.75, 0]], -8, 3.6)); }
/** The path for walkers and cyclists: a slim slab beside the eastbound road, a rail on it. */
function path(k, x0, x1) {
  if (k.lod > 1) return; const c = course(EAST, 45), [a, b] = [c.where(x0), c.where(x1)], n = Math.max(1, Math.round((b - a) / 400));
  for (let i = 0; i < n; i++) k.solid('path', () => carriageway(k, { ...c, point: (s, z, y) => c.point(s, z + 17.2, y) }, a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n, (s) => yEast(c.at(s)[0]) + 0.2, { half: 2.4, foot: 1.7, deep: () => 1.2, edge: 0.5, roads: [], rail: 1.1, box: { sheet: 'concrete', tint: '#b9b7b0' }, floor: '#a19e96' }));
}
/** White light from slim masts at both edges of every carriageway. */
function white(k, c, road, a, b) { if (near(k)) for (const s of range(a, b, 34)) for (const t of [1, -1]) { const p = c.point(s, t * 13.4, road(c.at(s)[0]) + 10); k.point(p, '#eef3ff', { power: 1.15, size: 0.3 }); k.lamp(p, c.point(s, t * 6, road(c.at(s)[0])), { angle: 66, power: 0.85 }); k.use({ sheet: 'steel', tint: WHITE }).box(0.22, 10, 0.22, [p[0], p[1] - 10, p[2]], { top: false }); } }
/** Between the tunnel and the self-anchored span: two roads that part from one above the other to side by side, each on single columns. */
function transition(k) {
  const lines = [['upper', yWest, course(WEST, 45), 8.9], ['lower', yEast, course(EAST, 45), 8.9]];
  for (const [name, road, c] of lines) {
    const a = c.where(-790), b = c.where(BACK - 8), y = (s) => road(c.at(s)[0]), deep = (s) => 3.4 - 1.9 * Math.min(1, Math.max(0, (-640 - c.at(s)[0]) / 90)), wide = { half: 12.4, roads: ROADS, foot: 5.2, deep, edge: 0.8, box: CAST, floor: '#a8a69f' }, first = name === 'lower' ? c.where(-640) : a; // the lower road runs on the island's own ground first
    const n = 5; for (let i = 0; i < n; i++) k.solid(`${name}${i}`, () => carriageway(k, c, first + ((b - first) * i) / n, first + ((b - first) * (i + 1)) / n, y, wide));
    k.solid(`${name}-columns`, () => { for (const s of range(first + 24, b - 30, 52)) { const [x, , z] = c.point(s, 0, 0); k.use(CAST).prism(circle(2, k.lod ? 6 : 12, x, z), 0, y(s) - 3.2, { roof: null }); if (k.lod < 2) k.taper(circle(2, k.lod ? 6 : 12, x, z), y(s) - 8, circle(3.6, k.lod ? 6 : 12, x, z), y(s) - 3.3); } });
    white(k, c, road, first + 10, b - 6);
  }
  const c = course(WEST, 45), s = c.where(-780), [x, , z] = c.point(s, 0, 0), d = c.dir(s);
  k.at([x, 0, z], (Math.atan2(d[1], d[0]) * 180) / Math.PI + 180, () => mouth(k, 'mouth-east', yWest(-780), yWest(-780) + DOWN, 13));
}
/** The roads as data, for the check over the drawn ground (tools/bay/ground.mjs). */
export const COURSES = { HILL, EAST, WEST, U, under, yEast, yWest };
export const MIDWAY = [1500, 415]; // the skyway's own point, in the frame of the tower
const SPAN = 160;
function skyway(k) {
  k.at([0, 0, 0], -25.6, () => k.at([-MIDWAY[0], 0, -MIDWAY[1]], 0, () => { // its own bearing is that of the long straight
    for (const [name, road, c] of [['north', yWest, course(WEST, 45)], ['south', yEast, course(EAST, 45)]]) {
      const a = c.where(FRONT + 4), b = c.where(2641), y = (s) => road(c.at(s)[0]), posts = [a - 4]; let s = a + 136; for (; s < b - 60; s += SPAN) posts.push(s); posts.push(b + 40);
      const deep = (q) => { let i = 0; while (i < posts.length - 2 && q > posts[i + 1]) i++; const [p, r] = [posts[i], posts[i + 1]], u = Math.abs((2 * (q - p)) / (r - p) - 1); return Math.min(5.5 + 3.5 * u * u, Math.max(2.2, y(q) - 1.2)); };
      const n = 14; for (let i = 0; i < n; i++) k.solid(`${name}${i}`, () => carriageway(k, c, a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n, y, { ...five, half: 13.7, foot: 7.4, deep, edge: 0.7, box: CAST, step: [16, 32, 80][k.lod] }));
      k.solid(`${name}-piers`, () => { for (const p of posts.slice(1, -1)) { const [x, , z] = c.point(p, 0, 0), d = c.dir(p), h = y(p) - deep(p); if (h < 3) continue; k.at([x, 0, z], (Math.atan2(d[1], d[0]) * 180) / Math.PI, () => { k.use(CAST); if (k.lod < 2) { k.box(5, h + 0.4, 7, [0, 0, 0], { top: false }); for (const e of [1, -1]) for (const g of [1, -1]) k.box(2.1, h + 0.4, 2.3, [e * 2.1, 0, g * 3], { top: false }); } else k.box(6, h, 8, [0, 0, 0], { top: false }); }); footing(k, [x, z], d, 13); } });
      white(k, c, road, a + 10, b - 20);
    }
    path(k, FRONT + 4, 2636);
  }));
}

const PARTS = { 'bay-approach': approach, 'bay-west': (k) => half(k, -1), 'bay-yerba-buena': (k) => half(k, 1), 'bay-tower': (k) => { sail(k); transition(k); }, 'bay-skyway': skyway };
export default (k, site) => PARTS[site.id](k);
