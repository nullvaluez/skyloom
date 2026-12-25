import { rect } from '../kit.mjs';
import { braced, fascia, lanes, level, portal, profile, range, round, streetLamps, strip, suspension, truss, viaduct } from '../span.mjs';

/**
 * Manhattan Bridge, Leon Moisseiff with Carrere and Hastings, 1909.
 * Sources: Wikipedia "Manhattan Bridge" after NYC DOT and HAER: main span 1,470 ft (448 m; the map's towers stand
 * 446.5 m apart), side spans 725 ft (221 m), deck 120 ft wide, 134 ft clear, four cables of 21 in, trusses 24 ft deep
 * (the first Warren truss in a suspension bridge), towers of four columns 5 ft wide that taper from 32 ft to 10 ft,
 * cable tops 322 ft, finials 350 ft over high water; upper level two roadways of two lanes, lower level three lanes
 * between two pairs of subway tracks, paths outside; anchorages 237 x 182 x 135 ft with a colonnade and an arch 46 ft
 * wide. Cables and trusses 28, 40 and 28 ft apart. Tower places, axis and the blue are the map's own.
 */
const M = 223.25, S = M + 221, ANCHOR = S + 72, NORTH = -885, SOUTH = 905;
const PAINT = '#4d6790', DARK = '#36424c', STONE = { sheet: 'ashlar', tint: '#a9a396' };
const COLUMNS = [-14.63, -6.1, 6.1, 14.63], HALF = 18.3, UP = 6.3, TOP = 98.1, FOOT = 7;
const deck = profile([[-1100, 12], [NORTH, 13], [-ANCHOR, 33.2], [-M, 39.6], [0, 43.2], [M, 39.6], [ANCHOR, 34], [SOUTH, 20.5], [1100, 20]], 30);
const ground = (x) => profile([[-1100, 12.6], [-900, 12.6], [-640, 9], [-480, 4], [-300, 1.5], [300, 3], [560, 6], [700, 13], [860, 18], [1100, 19.5]], 20)(x);

function tower(k) {
  const long = (y) => 9.75 + ((3.05 - 9.75) * (y - FOOT)) / (TOP - FOOT), cuts = k.lod > 1 ? [FOOT, TOP] : [FOOT, 30, 53, 76, TOP];
  k.use(STONE).prism(rect(17, 42), -10, 4.6); k.taper(rect(17, 42), 4.6, rect(14, 39), 5.6); k.prism(rect(14, 39), 5.6, FOOT);
  k.use({ sheet: 'steelwork', tint: PAINT });
  for (const z of COLUMNS) for (let i = 0; i + 1 < cuts.length; i++) k.taper(rect(long(cuts[i]), 1.52, 0, 0, z), cuts[i], rect(long(cuts[i + 1]), 1.52, 0, 0, z), cuts[i + 1]);
  // crossed bracing in the outer bays, in two planes; the middle bay stays open for the roads up to an arch
  for (const side of [1, -1]) {
    const x = (y) => side * (long(y) / 2 - 0.45), bay = (z0, z1, y0, y1, rows, w) => braced(k, [[x(y0), y0, z0], [x(y0), y0, z1], [x(y1), y1, z1], [x(y1), y1, z0]], { rows, w, paint: PAINT, deep: 0.3 });
    for (const [a, b] of [[-13.87, -6.86], [6.86, 13.87]]) { bay(a, b, FOOT + 0.5, 37, 4, 0.55); bay(a, b, 53.5, 93, 5, 0.5); }
    bay(-5.34, 5.34, 85.5, 93, 1, 0.45); // below the road the middle stays open: Washington Street looks through it at the Empire State Building
    k.use({ sheet: 'steelwork', tint: PAINT });
    for (const [lo, hi] of [[77.5, 85.5], [28.6, 37]]) { const p = portal(-5.34, 5.34, lo, hi, 9.6, lo, hi - 1.1); k.plate(p.outline, [p.hole], 0.5, { origin: [x((lo + hi) / 2), 0, 0], right: [0, 0, 1], smoothHoles: true }); }
    for (const [y, h] of [[37, 1.6], [51.8, 1.7]]) k.beam([x(y), y + h / 2, -15.4], [x(y), y + h / 2, 15.4], 0.7, h);
  }
  // the head: a deep girder under a cornice, a globe on every column
  k.use({ sheet: 'steelwork', tint: PAINT }).prism(rect(long(93) + 0.5, 31.6), 93, 95.6); k.cap(rect(long(93) + 0.5, 31.6), 93, { down: true });
  k.prism(rect(5.4, 33), 95.6, 96.5); k.cap(rect(5.4, 33), 95.6, { down: true }); k.prism(rect(4.2, 31.6), 96.5, 97.6);
  const n = [18, 8, 5][k.lod];
  for (const z of COLUMNS) { k.lathe([[1.05, 97.6], [0.95, 100.4], [1.25, 100.7], [1.25, 101.2], [0.55, 101.7], [0.5, 102.4]], { sides: n, cx: 0, cz: z }); k.lathe(Array.from({ length: k.lod ? 5 : 9 }, (_, i, a) => { const t = -1.2 + (2.75 * i) / (k.lod ? 4 : 8); return [1.5 * Math.cos(t), 103.9 + 1.5 * Math.sin(t)]; }), { sides: n, cx: 0, cz: z, hard: false }); }
}
/** Two levels in four trusses: three lanes between the subway tracks below, two roadways above the tracks, paths outside. */
function levels(k, a, b, step) {
  level(k, deck, a, b, HALF, step, { paint: PAINT, floor: DARK, deep: 1.7, roads: [[-5.1, 5.1, 3]], tracks: [[-14, -10.4], [-10.3, -6.7], [6.7, 10.3], [10.4, 14]], walks: [[-18, -15], [15, 18]] });
  for (const t of [-1, 1]) {
    const z0 = t < 0 ? -14.4 : 6.3, z1 = z0 + 8.1;
    lanes(k, deck, a, b, z0 + 0.3, z1 - 0.3, 2, step, UP); k.use({ sheet: 'steelwork', tint: PAINT });
    k.at([0, 0, t * 10.35], 0, () => { for (const s of [1, -1]) fascia(k, deck, a, b, s, 4.05, UP - 0.9, UP, 0.85, step); });
    k.use({ sheet: 'floorbeams', tint: DARK }); strip(k, deck, a, b, z0, z1, UP - 0.9, step, { down: true });
  }
}
function section(k, a, b, step) {
  k.solid(`deck${Math.round(a)}`, () => levels(k, a, b, step));
  for (const z of COLUMNS) truss(k, deck, a, b, z, -1.1, 6.2, { panel: 5.46, paint: PAINT, chord: 0.62, post: 0.34, tie: 0.42, diagonals: 'w', reach: 1, holes: 'warren' });
}
function approach(k, t, step) {
  const [a, b] = t < 0 ? [-ANCHOR, -S] : [S, ANCHOR], [c, d] = t < 0 ? [NORTH, -ANCHOR] : [ANCHOR, SOUTH], e = t < 0 ? c : d;
  // the anchorage: rock-faced granite, an arch for the street, a colonnade in its flanks
  k.solid(t < 0 ? 'anchorage-a' : 'anchorage-b', () => {
    const m = (a + b) / 2, lo = Math.min(ground(a), ground(b)) - 5, hi = deck(m) - 1.6, mid = hi - 12.2;
    k.use(STONE).plate([[-36, lo], [36, lo], [36, mid], [-36, mid]], [round(0, 14, lo + 0.1, ground(m) + 14, k.lod ? 6 : 16)], 55, { origin: [m, 0, 0], smoothHoles: true });
    for (const s of [1, -1]) {
      k.use(STONE).plate([[-36, mid], [36, mid], [36, hi], [-36, hi]], k.lod > 1 ? [] : range(-26, 26, 13).map((x) => round(x, 8.4, mid + 1.7, hi - 2.2, k.lod ? 4 : 10)), 5, { origin: [m, 0, s * 25], right: [s, 0, 0], back: false, smoothHoles: true });
      for (const [y0, w] of [[hi - 0.9, 0.9], [mid, 0.6]]) k.box(72 + w, 0.9, 1.6 + w, [m, y0, s * 27.4], { bottom: true });
      k.use({ sheet: 'ashlar', tint: '#6d675d' }).wall(s > 0 ? [a, 22.5] : [b, -22.5], s > 0 ? [b, 22.5] : [a, -22.5], mid, hi);
      k.use(STONE).cap(rect(72, 5, 0, m, s * 25), mid + 1.65); const x = m + s * 36; k.wall([x, s * 27.5], [x, s * -27.5], mid, hi);
    }
    k.use(STONE).cap(rect(72, 55, 0, m, 0), hi); levels(k, a, b, Math.max(step, 24));
  });
  // the viaduct down to the plaza: steel on columns, stone at its end
  k.solid(t < 0 ? 'approach-a' : 'approach-b', () => {
    const turn = t < 0 ? c + 95 : d - 95, [p, q] = t < 0 ? [turn, d] : [c, turn];
    levels(k, p, q, Math.max(step, 30));
    for (const x of range(p, q, k.lod > 1 ? 60 : 20).slice(1, -1)) { const y = ground(x) - 3; for (const z of [-15, -6.1, 6.1, 15]) k.use({ sheet: 'steelwork', tint: PAINT }).box(1.1, deck(x) - 1.6 - y, 1.1, [x, y, z], { top: false }); k.beam([x, deck(x) - 2.6, -17], [x, deck(x) - 2.6, 17], 0.9, 1.9); }
    const [g, h] = t < 0 ? [c, turn] : [turn, d];
    viaduct(k, deck, ground, g, h, HALF, { bay: 15, pier: 5, recess: 4, stone: STONE }); k.use(STONE); strip(k, deck, g, h, -HALF, HALF, 0, 24);
    lanes(k, deck, g, h, -5.1, 5.1, 3, 24, 0.06); for (const s of [-1, 1]) lanes(k, (x) => deck(x) + UP * Math.min(1, Math.abs(x - e) / 95), g, h, s < 0 ? -14.1 : 6.6, s < 0 ? -6.6 : 14.1, 2, 16, 0.08);
  });
}
export default (k) => {
  suspension(k, { main: 2 * M, side: S - M, saddle: TOP, sag: 44.6, deck, foot: () => UP, planes: COLUMNS, radius: 0.267, hangers: 10.92, ropes: 4, section, tower, approach, paint: PAINT, cable: '#6f8399', necklace: 14.5, lamp: '#e4efff', anchor: [S + 12, 36] });
  if (k.lod) return;
  for (const x of [-M, M]) for (const t of [-1, 1]) {
    for (const z of [-10.4, 0, 10.4]) k.lamp([x + t * 20, deck(x) + UP + 2, z], [x, 88, z * 0.9], { angle: 30, power: 6 }), k.lamp([x + t * 16, 3, z * 1.2], [x, 34, z], { angle: 36, power: 4 });
    for (const y of [4, deck(x) + 8]) k.lamp([x, y, t * 34], [x, y + 34, t * 14], { angle: 36, power: 7 });
    for (const z of COLUMNS) if (t > 0) k.point([x, 103.9, z], '#fff1d8', { power: 1.6, size: 0.9 });
    k.point([x, 106.4, t * 14.63], '#ff2a12', { power: 1.6, kind: 1 });
  }
  streetLamps(k, deck, NORTH + 20, SOUTH - 20, 38, [-14.2, 14.2], { dy: UP, up: 8 });
  streetLamps(k, deck, -ANCHOR, ANCHOR, 22, [-5.2, 5.2], { up: 5, color: '#ffc890', power: 0.7, pool: 0.5 });
};
