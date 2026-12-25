import { rect } from '../kit.mjs';
import { band, braced, laced, level, profile, range, round, streetLamps, strip, suspension, truss } from '../span.mjs';

/**
 * Williamsburg Bridge, Leffert Buck with Henry Hornbostel, 1903.
 * Sources: Wikipedia "Williamsburg Bridge", ASCE landmark page, F. Griggs in STRUCTURE (Feb. 2017): main span 1,600 ft
 * (487.7 m), side spans 596.5 ft that hang from nothing (straight backstays, the trusses stand on trestles), four
 * cables of 18.75 in that lie 34 ft apart in pairs at the anchorages, 22 ft at the towers and 4 ft at mid-span,
 * suspenders every 20 ft, two lattice trusses 40 ft deep and 67 ft apart, deck 118 ft wide, 135 ft clear, towers of
 * 335 ft with eight columns, 40 ft long at the road and 20 ft at the top, leaning in above the road; two subway tracks
 * in the middle, a roadway inside and one outside each truss, paths above the inner roads. Places: the map.
 */
const M = 243.85, S = M + 181.8, ANCHOR = S + 46, NORTH = -1095, SOUTH = 985;
const PAINT = '#a7a29a', DARK = '#4b4a48', RAIL = '#a5564c', STONE = { sheet: 'limestone', tint: '#b3a893' };
const TRUSS = 10.2, HALF = 18, ROAD = 41.2, FOOT = 7, TOP = 101.5;
const deck = profile([[-1300, 6.2], [NORTH, 6.4], [-ANCHOR, 35.5], [-M, 40.4], [0, 43.6], [M, 40.4], [ANCHOR, 36], [SOUTH, 17.4], [1200, 15]], 34);
const ground = (x) => profile([[-1200, 8.4], [-900, 5.6], [-500, 2.3], [-300, 0.8], [260, 3], [480, 8.6], [720, 13.6], [880, 16.5], [1200, 13]], 20)(x);
/** Half the distance between the cables of a pair, along the bridge. */
const pair = (x) => { const t = Math.abs(x) / M; return t <= 1 ? 0.61 + (3.35 - 0.61) * t * t : 3.35 + 1.83 * Math.min(1, (Math.abs(x) - M) / (S - M)); };

function tower(k) {
  const near = k.lod === 0, bar = { paint: PAINT, lace: near };
  for (const s of [1, -1]) { k.use(STONE).prism(rect(20, 15, 0, 0, s * 14.4), -10, 5.6); k.taper(rect(20, 15, 0, 0, s * 14.4), 5.6, rect(17, 12, 0, 0, s * 14.4), FOOT); }
  // eight columns: straight to the road, then leaning in over it and towards each other
  const x = (y) => (y < ROAD ? 5.6 : 5.6 + ((2.3 - 5.6) * (y - ROAD)) / (TOP - ROAD)), z = (y, o) => (y < ROAD ? (o ? 18.1 : 11) : o ? 18.1 + ((13.55 - 18.1) * (y - ROAD)) / (TOP - ROAD) : 11 + ((6.85 - 11) * (y - ROAD)) / (TOP - ROAD));
  const P = (y, sx, sz, o) => [sx * x(y), y, sz * z(y, o)];
  k.use({ sheet: 'steelwork', tint: PAINT });
  for (const sx of [1, -1]) for (const sz of [1, -1]) for (const o of [0, 1]) k.beam(P(FOOT, sx, sz, o), P(ROAD, sx, sz, o), 1.25, 1.1, { up: [1, 0, 0] }).beam(P(ROAD, sx, sz, o), P(TOP, sx, sz, o), 1.15, 1.0, { up: [1, 0, 0] });
  const cuts = [[FOOT, 38, 3], [57.5, TOP - 2, 5]];
  for (const sz of [1, -1]) for (const [y0, y1, rows] of cuts) {
    for (const sx of [1, -1]) braced(k, [P(y0, sx, sz, 0), P(y0, sx, sz, 1), P(y1, sx, sz, 1), P(y1, sx, sz, 0)], { rows, w: 0.55, deep: 0.45, ...bar }); // across each leg
    for (const o of [0, 1]) braced(k, [P(y0, -1, sz, o), P(y0, 1, sz, o), P(y1, 1, sz, o), P(y1, -1, sz, o)], { rows, w: 0.6, deep: 0.5, ...bar }); // along it
  }
  for (const sz of [1, -1]) for (const o of [0, 1]) braced(k, [P(38, -1, sz, o), P(38, 1, sz, o), P(57.5, 1, sz, o), P(57.5, -1, sz, o)], { rows: 1, w: 0.7, deep: 0.5, ...bar });
  // the great crosses between the legs, over the road and under it
  for (const sx of [1, -1]) {
    for (const [y0, y1, rows] of [[60, 92, 2], [FOOT + 2, 37, 1]]) braced(k, [P(y0, sx, -1, 0), P(y0, sx, 1, 0), P(y1, sx, 1, 0), P(y1, sx, -1, 0)], { rows, w: 1.0, deep: 0.7, strut: 1.3, ...bar });
    for (const y of [59, 37.4]) laced(k, P(y, sx, -1, 0), P(y, sx, 1, 0), 1.6, 0.9, { up: [1, 0, 0], paint: PAINT });
    for (const y of [38, 57.5]) for (const sz of [1, -1]) k.use({ sheet: 'steelwork', tint: PAINT }).beam(P(y, sx, sz, 0), P(y, sx, sz, 1), 0.9, 1.3);
  }
  // the head: a lattice girder from cable to cable under a flat cap
  k.use({ sheet: 'steelwork', tint: PAINT });
  for (const y of [92.6, TOP - 1]) for (const sx of [1, -1]) k.beam([sx * 2.6, y, -14.6], [sx * 2.6, y, 14.6], 0.8, 1.1);
  for (const sx of [1, -1]) braced(k, [[sx * 2.6, 93, -6.6], [sx * 2.6, 93, 6.6], [sx * 2.6, TOP - 1.2, 6.6], [sx * 2.6, TOP - 1.2, -6.6]], { rows: 1, w: 0.5, deep: 0.4, ...bar });
  k.use({ sheet: 'steelwork', tint: PAINT }).prism(rect(7.6, 31), TOP - 0.4, TOP + 0.5); k.cap(rect(7.6, 31), TOP - 0.4, { down: true });
  for (const sz of [1, -1]) for (const o of [0, 1]) k.box(5.2, 1.5, 1.7, [0, TOP + 0.5, sz * (o ? 13.55 : 6.85)]);
}
function floor(k, a, b, step) {
  level(k, deck, a, b, HALF, step, { paint: PAINT, floor: DARK, deep: 1.6, roads: [[-9.4, -3.7, 2], [3.7, 9.4, 2], [-17.3, -11, 2], [11, 17.3, 2]], tracks: [[-3.6, 0], [0, 3.6]] });
  for (const s of [1, -1]) k.at([0, 0, s * 6.6], 0, () => { // the paths over the inner roads, with their red fences
    k.use({ sheet: 'concrete', tint: '#8d8b86' }); strip(k, deck, a, b, -2, 2, 5.7, step); k.use({ sheet: 'steel', tint: DARK }); strip(k, deck, a, b, -2.1, 2.1, 5.3, step, { down: true });
    k.use({ sheet: 'steel', tint: RAIL }); if (k.lod < 2) for (const z of [2.05, -2.05]) for (const y of k.lod ? [7.3] : [6.1, 6.6, 7.1, 7.6]) for (const side of [1, -1]) band(k, deck, a, b, z, y - 0.05, y + (k.lod ? 0.35 : 0.05), step, side);
  });
}
const web = (k, a, b) => { for (const t of [1, -1]) truss(k, deck, a, b, t * TRUSS, -2, 10.2, { panel: 6.1, paint: PAINT, chord: 0.95, post: 0.42, tie: 0.44, diagonals: 'x', reach: 2, holes: 'lattice' }); };
function section(k, a, b, step) {
  k.solid(`deck${Math.round(a)}`, () => floor(k, a, b, step)); web(k, a, b);
  if (!k.lod) for (const x of range(a, b, 12.2).slice(0, -1)) { k.use({ sheet: 'steel', tint: PAINT }).beam([x, deck(x) + 9.9, -TRUSS], [x, deck(x) + 9.9, TRUSS], 0.4, 0.7); k.use({ sheet: 'steel', tint: DARK }).beam([x, deck(x) - 1.9, -17.8], [x, deck(x) - 1.9, 17.8], 0.5, 0.9, { sides: 'blr' }); }
}
function approach(k, t, step) {
  // the trestle that carries the side span, half way to the anchorage
  k.solid(t < 0 ? 'trestle-a' : 'trestle-b', () => {
    const c = t * (M + 100);
    for (const s of [1, -1]) {
      const y = ground(c), P = (h, u, v) => [c + u * 4.4, h, s * (TRUSS + v * 3.4)]; k.use(STONE).prism(rect(14, 11, 0, c, s * TRUSS), y - 6, y + 2.5); k.use({ sheet: 'steelwork', tint: PAINT });
      for (const u of [1, -1]) for (const v of [1, -1]) k.beam(P(y + 2.5, u, v), P(deck(c) - 1.9, u, v), 0.9, 0.9);
      for (const u of [1, -1]) braced(k, [P(y + 3, u, -1), P(y + 3, u, 1), P(deck(c) - 2.4, u, 1), P(deck(c) - 2.4, u, -1)], { rows: 3, w: 0.4, paint: PAINT });
      for (const v of [1, -1]) braced(k, [P(y + 3, -1, v), P(y + 3, 1, v), P(deck(c) - 2.4, 1, v), P(deck(c) - 2.4, -1, v)], { rows: 3, w: 0.4, paint: PAINT });
    }
  });
  const [a, b] = t < 0 ? [-ANCHOR, -S] : [S, ANCHOR], [c, d] = t < 0 ? [NORTH, -ANCHOR] : [ANCHOR, SOUTH];
  k.solid(t < 0 ? 'anchorage-a' : 'anchorage-b', () => {
    const m = (a + b) / 2, lo = Math.min(ground(a), ground(b)) - 5, hi = deck(m) - 1.4;
    k.use(STONE).plate([[-23, lo], [23, lo], [23, hi], [-23, hi]], [round(0, 9, lo + 0.1, ground(m) + 12, k.lod ? 6 : 14)], 54, { origin: [m, 0, 0], smoothHoles: true }); k.cap(rect(46, 54, 0, m, 0), hi);
    for (const y of [hi - 2.4, hi - 0.6]) { k.walls(rect(47.4, 55.4, 0, m, 0), y, y + 0.9); k.cap(rect(47.4, 55.4, 0, m, 0), y, { down: true }); k.cap(rect(47.4, 55.4, 0, m, 0), y + 0.9); }
    floor(k, a, b, Math.max(step, 23));
  });
  k.solid(t < 0 ? 'approach-a' : 'approach-b', () => {
    floor(k, c, d, Math.max(step, 30));
    for (const x of range(c, d, k.lod > 1 ? 72 : 18).slice(1, -1)) { const y = ground(x) - 3, h = deck(x) - 1.6 - y; if (h < 5) continue; for (const z of [-16.5, -5.6, 5.6, 16.5]) k.use({ sheet: 'steelwork', tint: PAINT }).box(0.9, h, 0.9, [x, y, z], { top: false }); k.beam([x, deck(x) - 2.4, -17.5], [x, deck(x) - 2.4, 17.5], 0.8, 1.6); }
    k.use(STONE); for (const s of [1, -1]) k.wall(s > 0 ? [t < 0 ? c : d - 60, HALF - 0.3] : [t < 0 ? c + 60 : d, -HALF + 0.3], s > 0 ? [t < 0 ? c + 60 : d, HALF - 0.3] : [t < 0 ? c : d - 60, -HALF + 0.3], ground(t < 0 ? c : d) - 4, Math.min(deck(t < 0 ? c : d), deck(t < 0 ? c + 60 : d - 60)) - 0.4);
  });
}
export default (k) => {
  const planes = [1, -1].flatMap((s) => [1, -1].map((o) => (x) => s * (TRUSS + o * pair(x))));
  suspension(k, { main: 2 * M, side: S - M, saddle: TOP + 1.2, sag: 54.2, deck, foot: () => -1.4, planes, radius: 0.238, hangers: 6.1, ropes: 2, section, tower, approach, paint: PAINT, cable: '#8b8780', sideCable: false, anchor: [S + 20, 36.5], necklace: 15, lamp: '#eef3ff' });
  if (k.lod) return;
  for (const x of [-M, M]) for (const t of [-1, 1]) {
    for (const z of [-13, 13]) k.lamp([x + t * 22, deck(x) + 2, z], [x, 88, z * 0.8], { angle: 26, power: 6 }), k.lamp([x + t * 18, 3, z * 1.1], [x, 32, z], { angle: 34, power: 3.4 });
    k.lamp([x, deck(x) + 4, t * 34], [x, 82, t * 11], { angle: 30, power: 6 }); k.lamp([x, 3, t * 40], [x, 30, t * 15], { angle: 32, power: 5 });
    k.point([x, TOP + 3, t * 13.5], '#ff2a12', { power: 1.6, kind: 1 });
  }
  streetLamps(k, deck, NORTH + 20, SOUTH - 20, 36, [-17.4, 17.4], { up: 8.5 });
  streetLamps(k, deck, -ANCHOR, ANCHOR, 24, [-6.6, 6.6], { up: 5, color: '#ffc890', power: 0.6, pool: 0.4 });
};
