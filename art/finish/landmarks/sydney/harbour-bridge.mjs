import { rect } from '../kit.mjs';
import { braced, laced, level, open, profile, range, streetLamps, truss } from '../span.mjs';

/**
 * Sydney Harbour Bridge, J. J. C. Bradfield, Ralph Freeman and Dorman Long, 1932.
 * Sources: Wikipedia "Sydney Harbour Bridge": arch span 503 m, top 134 m above the sea, 49 m clear, deck 48.8 m wide,
 * two arch trusses of 28 panels 30 m apart, 18 m deep at the crown and 57 m at the ends, hangers 7.3 to 58.8 m, four
 * pylons of granite-faced concrete 89 m high, five steel spans to each side, "Bridge Grey". Pylons (60 x 28.6 m, their
 * heads 25.7 x 10.4 m), axis and the ends of the deck are the map's. x runs north-east, z to the right.
 */
const PAINT = '#7d868a', DARK = '#3f4447', STONE = { sheet: 'ashlar', tint: '#b9a88e' }, A = 251.5, PYLON = 283.1, HALF = 24.4, Z = 15;
const deck = profile([[-760, 32], [-600, 42], [-PYLON, 55.8], [0, 59], [PYLON, 55.8], [590, 43], [740, 33]], 40);
const ground = profile([[-760, 20], [-560, 12], [-480, 4], [-330, 11], [-290, 8], [-235, 1], [235, 1], [300, 8], [400, 14], [600, 29], [740, 31]], 12);
const low = (x) => 115.7 - 107 * (x / A) ** 2, high = (x) => 134 - 68 * Math.min(1, Math.abs(x) / A) ** 1.9;
const ROADS = [[-6.5, 11.3, 6], [12.2, 18.2, 2]], TRACKS = [[-19.2, -15.6], [-11.6, -8]];

function floors(k, a, b, step) { level(k, deck, a, b, HALF, step, { paint: PAINT, floor: DARK, deep: 2.2, roads: ROADS, tracks: TRACKS, walks: [[-24, -20], [19, 24]] }); }
function arch(k) {
  const xs = range(-A, A, 17.96), n = xs.length - 1, near = k.lod === 0;
  for (const s of [1, -1]) {
    const z = s * Z, L = (i) => [xs[i], low(xs[i]), z], H = (i) => [xs[i], high(xs[i]), z];
    for (let i = 0; i < n; i++) {
      k.use({ sheet: 'steelwork', tint: PAINT, lit: 0.06 }).beam(L(i), L(i + 1), 1.9, 2.2).beam(H(i), H(i + 1), 1.7, 1.8);
      if (!near) { open(k, [L(i), L(i + 1), H(i + 1), H(i)], { sheet: 'warren', paint: PAINT, lit: 0.06 }); continue; }
      const out = xs[i] + xs[i + 1] < 0; laced(k, out ? H(i) : H(i + 1), out ? L(i + 1) : L(i), 1.1, 0.9, { up: [0, 0, 1], paint: PAINT, lit: 0.06 }); // the diagonals fall towards the middle
    }
    for (let i = 0; i <= n; i++) {
      const [lo, hi] = [L(i), H(i)], d = deck(xs[i]) - 2; if (near || i % 4 === 0) laced(k, lo, hi, i % n ? 1.1 : 2.4, i % n ? 0.9 : 2.0, { up: [1, 0, 0], paint: PAINT, lit: 0.06 });
      if (lo[1] > d + 3) k.use({ sheet: 'steel', tint: PAINT, lit: 0.06 }).beam([xs[i], d, z], lo, near ? 0.55 : 0.8, near ? 0.4 : 0.5, { up: [1, 0, 0] }); // the hangers
      else if (i && i < n && lo[1] < d - 3) k.use({ sheet: 'steel', tint: PAINT }).beam(lo, [xs[i], d, z], 0.8, 0.8, { up: [1, 0, 0] });
    }
  }
  if (k.lod > 1) return;
  for (let i = 0; i <= n; i++) for (const f of [low, high]) { const y = f(xs[i]); if (f === low && Math.abs(y - deck(xs[i])) < 9) continue; k.use({ sheet: 'steel', tint: PAINT }).beam([xs[i], y, -Z], [xs[i], y, Z], 0.9, 0.9); if (near && i < n) { const y1 = f(xs[i + 1]); if (f === low && Math.abs(y1 - deck(xs[i + 1])) < 9) continue; k.beam([xs[i], y, -Z], [xs[i + 1], y1, 0], 0.55).beam([xs[i], y, Z], [xs[i + 1], y1, 0], 0.55); } }
  if (near) for (let i = 1; i < n; i++) if (high(xs[i]) - low(xs[i]) > 8) for (const s of [1, -1]) k.use({ sheet: 'steel', tint: PAINT }).beam([xs[i], low(xs[i]), s * Z], [xs[i], high(xs[i]), -s * Z], 0.4);
}
/** An abutment with its two pylons: granite, stepped and slightly drawn in, a tall slot in every face. */
function pylons(k, t) {
  const x = t * PYLON, lo = -9, top = deck(x) + 2.4;
  k.use(STONE).taper(rect(30.6, 62, 0, x, 0), lo, rect(28.6, 60.1, 0, x, 0), 12); k.walls(rect(28.6, 60.1, 0, x, 0), 12, top - 3, { rows: k.lod ? 1 : 5 }); k.walls(rect(29.8, 61.3, 0, x, 0), top - 3, top - 1.4); k.cap(rect(29.8, 61.3, 0, x, 0), top - 3, { down: true }); k.cap(rect(29.8, 61.3, 0, x, 0), top - 1.4);
  for (const s of [1, -1]) {
    const z = s * 20.6, r = (w, d) => rect(w, d, 0, x, z);
    k.use(STONE).taper(r(26, 10.9), top - 1.4, r(24.6, 9.9), 74, { rows: k.lod ? 1 : 3 }); k.walls(r(25.6, 10.9), 74, 75.4); k.cap(r(25.6, 10.9), 74, { down: true }); k.cap(r(25.6, 10.9), 75.4);
    k.taper(r(23.4, 8.9), 75.4, r(22.6, 8.4), 85.2); k.walls(r(24, 9.6), 85.2, 86.6); k.cap(r(24, 9.6), 85.2, { down: true }); k.cap(r(24, 9.6), 86.6); k.prism(r(20.4, 6.8), 86.6, 88.9);
    if (k.lod > 1) continue;
    k.use({ sheet: 'louvres', tint: '#4a443b' }); for (const side of [1, -1]) { const zz = z + side * 5.42; for (const u of [-6, 0, 6]) k.wall(side > 0 ? [x + u - 1.2, zz] : [x + u + 1.2, zz], side > 0 ? [x + u + 1.2, zz] : [x + u - 1.2, zz], 62.5, 71.5); k.wall([x + side * 13.02, z + side * 1.5], [x + side * 13.02, z - side * 1.5], 60, 71); }
  }
}
function approach(k, t) {
  const stops = t < 0 ? [-PYLON - 14.3, -358, -418, -478, -538, -592] : [PYLON + 14.3, 356, 414, 472, 530, 582], end = t < 0 ? -760 : 740;
  for (let i = 0; i + 1 < stops.length; i++) { const [a, b] = [stops[i], stops[i + 1]].sort((p, q) => p - q); for (const z of [-Z, Z]) truss(k, deck, a, b, z, -11, -2, { panel: (b - a) / 8, paint: PAINT, chord: 0.9, post: 0.5, tie: 0.6, diagonals: 'w', reach: 1, holes: 'warren' }); }
  k.solid(t < 0 ? 'approach-a' : 'approach-b', () => {
    const [a, b] = [stops[0], end].sort((p, q) => p - q); floors(k, a, b, [15, 30, 60][k.lod]);
    for (const x of stops.slice(1)) for (const z of [-Z, Z]) { const y = ground(x) - 5, h = deck(x) - 11.4; k.use(STONE).taper(rect(6.2, 9, 0, x, z), y, rect(5, 7.6, 0, x, z), h - 1.4); k.prism(rect(6, 8.8, 0, x, z), h - 1.4, h); }
    k.use(STONE); const [c, d] = [stops[5], end].sort((p, q) => p - q); for (const s of [1, -1]) k.wall(s > 0 ? [c, HALF - 0.4] : [d, 0.4 - HALF], s > 0 ? [d, HALF - 0.4] : [c, 0.4 - HALF], Math.min(ground(c), ground(d)) - 6, Math.min(deck(c), deck(d)) - 1);
  });
}
export default (k) => {
  for (const xs = range(-PYLON - 14.3, PYLON + 14.3, 99), i = { v: 0 }; i.v + 1 < xs.length; i.v++) k.solid(`deck${Math.round(xs[i.v])}`, () => floors(k, xs[i.v], xs[i.v + 1], [17.96, 36, 99][k.lod]));
  k.solid('arch', () => arch(k));
  for (const t of [-1, 1]) { k.solid(t < 0 ? 'pylons-south' : 'pylons-north', () => pylons(k, t)); approach(k, t); }
  if (k.lod) return;
  for (const t of [-1, 1]) for (const s of [1, -1]) { // the pylons are washed in warm light, the arch from the road
    for (const u of [-9, 9]) k.lamp([t * PYLON + u, 58.5, s * 41], [t * PYLON + u * 0.4, 80, s * 21], { angle: 36, power: 9 }), k.lamp([t * PYLON + u, 5, s * 54], [t * PYLON + u, 36, s * 30], { angle: 36, power: 12 });
    k.lamp([t * PYLON - t * 26, 58, s * 30], [t * PYLON, 80, s * 20.6], { angle: 36, power: 8 }); k.lamp([t * PYLON + t * 26, 58, s * 30], [t * PYLON, 80, s * 20.6], { angle: 36, power: 8 });
  }
  for (const x of range(-215, 215, 36)) for (const s of [1, -1]) k.lamp([x, deck(x) + 1, s * 21], [x, high(x), s * 14], { angle: 34, power: 3.2 });
  for (const x of range(-A, A, 17.96)) for (const s of [1, -1]) k.point([x, high(x) + 1.6, s * Z], '#fff3dc', { power: 0.5, size: 0.25 });
  for (const s of [1, -1]) k.point([0, 137, s * Z], '#ff2a12', { power: 2, kind: 1 });
  streetLamps(k, deck, -740, 720, 34, [-7.6, 11.8], { up: 8 });
};
