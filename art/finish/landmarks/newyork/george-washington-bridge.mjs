import { rect } from '../kit.mjs';
import { braced, level, profile, range, round, streetLamps, suspension, truss } from '../span.mjs';

/**
 * George Washington Bridge, Othmar Ammann with Cass Gilbert, 1931, lower level 1962.
 * Sources: Wikipedia "George Washington Bridge", STRUCTURE magazine "The Unfinished Bridge": main span 3,500 ft
 * (1,066.8 m), 4,760 ft between anchorages, side spans 610 ft (New Jersey) and 650 ft, deck 119 ft wide on two levels, 212 ft
 * clear, towers 604 ft (184 m) of bare lattice: four bents a tower, 75 x 215 ft at the road and 50 x 180 ft at the top,
 * inner columns upright, outer ones leaning in, an arch above the roads and one below; four cables of 3 ft in pairs,
 * suspenders of two ropes 60 ft apart. Lit from inside every night until ten since June 2026, dark while birds migrate.
 * Towers stand where the map's deck outline breaks for them.
 */
const M = 533.4, WEST = -(M + 186), EAST = M + 198, PAINT = '#9aa1a4', STONE = '#a8a49b', TOP = 184, ROOT = 5;
const IN = 16.2, HALF = 18.1, LOWER = -9.1, PLANES = [-17.5, -14.8, 14.8, 17.5];
const deck = profile([[-900, 71], [WEST, 71.2], [-M, 73], [0, 76.6], [M, 72.4], [EAST, 66], [860, 62.8], [1100, 61]], 60); // in the east up to the deck the map goes on with
const ground = (x) => (x > EAST - 20 ? 27 : 0);
const ROADS = [[-13.9, -0.4, 4], [0.4, 13.9, 4]], BELOW = [[-11.5, -0.6, 3], [0.6, 11.5, 3]];

function tower(k) {
  const near = k.lod === 0, road = 72, LIT = 0.3, INNER = 0.04, steel = { sheet: 'steelwork', tint: PAINT, lit: LIT }, thin = { sheet: 'steel', tint: PAINT, lit: LIT };
  const long = (y) => (22.9 + ((15.2 - 22.9) * Math.max(0, y - road)) / (TOP - road)) / 2, out = (y) => 32.7 + ((27.4 - 32.7) * Math.max(0, y - ROOT)) / (TOP - ROOT);
  const u = [-1, -0.36, 0.36, 1], P = (y, i, s, o) => [u[i] * long(y), y, s * (o ? out(y) : IN)]; // four bents along the bridge
  for (const s of [1, -1]) {
    k.use({ sheet: 'concrete', tint: STONE }).prism(rect(30, 25, 0, 0, s * 24.6), -12, ROOT);
    for (let i = 0; i < 4; i++) for (const o of [0, 1]) if (k.lod < 2 || i % 3 === 0) k.use(steel).beam(P(ROOT, i, s, o), P(road, i, s, o), 1.5, 1.5, { up: [1, 0, 0] }).beam(P(road, i, s, o), P(TOP - 1, i, s, o), 1.35, 1.35, { up: [1, 0, 0] });
    // thirteen storeys of crossed steel on every face of a leg
    for (const [y0, y1, rows] of [[ROOT, 57, 4], [57, road + 6, 1], [road + 6, TOP - 6, 7]]) {
      for (const i of near ? [0, 1, 2, 3] : [0, 3]) braced(k, [P(y0, i, s, 0), P(y0, i, s, 1), P(y1, i, s, 1), P(y1, i, s, 0)], { rows, w: 1.0, deep: 0.7, strut: 1.1, paint: PAINT, lit: i % 3 ? INNER : LIT });
      for (const o of [0, 1]) for (let i = 0; i < 3; i++) braced(k, [P(y0, i, s, o), P(y0, i + 1, s, o), P(y1, i + 1, s, o), P(y1, i, s, o)], { rows, w: 0.85, deep: 0.6, strut: 1.0, paint: PAINT, lit: o ? LIT : INNER });
    }
  }
  // the arches: a curved box, its spandrels filled with lattice up to a level girder
  for (const [spring, crown, girder] of [[141, 157.2, 171], [36, 52.2, 58.5]]) {
    const n = [16, 8, 6][k.lod], ring = (r) => Array.from({ length: n + 1 }, (_, i) => { const t = (Math.PI * i) / n; return [spring + (crown - spring) * (r / (IN - 0.7)) * Math.sin(t), (IN - 0.7) * Math.cos(t)]; });
    for (const i of k.lod > 1 ? [0, 3] : [0, 1, 2, 3]) {
      const x = u[i] * long((spring + girder) / 2), line = ring(IN - 0.7);
      for (let j = 0; j < n; j++) {
        const [p, q] = [line[j], line[j + 1]], a = [x, ...p], b = [x, ...q];
        k.use(steel).beam(a, b, 1.4, 1.3, { up: [1, 0, 0] });
        const up1 = [x, girder, p[1]], up2 = [x, girder, q[1]]; if (near) { if (j) k.use(thin).beam(a, up1, 0.6, 0.6, { up: [1, 0, 0] }); if (girder - Math.max(p[0], q[0]) > 1.5) k.use(thin).beam(j < n / 2 ? a : b, j < n / 2 ? up2 : up1, 0.6, 0.6, { up: [1, 0, 0] }); }
      }
      k.use(steel).beam([x, girder, -IN], [x, girder, IN], 1.3, 1.6); if (girder > 100) for (const y of [TOP - 6.5]) k.beam([x, y, -IN], [x, y, IN], 1.3, 1.6);
      if (girder > 100) braced(k, [[x, girder + 0.8, -IN], [x, girder + 0.8, 0], [x, TOP - 7.3, 0], [x, TOP - 7.3, -IN]], { rows: 1, w: 0.7, deep: 0.5, paint: PAINT, lit: LIT }), braced(k, [[x, girder + 0.8, 0], [x, girder + 0.8, IN], [x, TOP - 7.3, IN], [x, TOP - 7.3, 0]], { rows: 1, w: 0.7, deep: 0.5, paint: PAINT, lit: LIT });
    }
    if (!k.lod) for (let j = 0; j <= n; j += 2) { const [y, z] = ring(IN - 0.7)[j]; k.use(thin).beam([u[0] * long(y), y, z], [u[3] * long(y), y, z], 0.7, 0.7); }
  }
  // the heads of the legs with the saddles
  k.use(steel);
  for (const s of [1, -1]) { k.prism(rect(17, 13.4, 0, 0, s * 21.9), TOP - 6, TOP - 4.6); k.cap(rect(17, 13.4, 0, 0, s * 21.9), TOP - 6, { down: true }); k.prism(rect(12, 7, 0, 0, s * IN), TOP - 4.6, TOP); }
  k.prism(rect(5, 2 * IN), TOP - 6, TOP - 4.8); k.cap(rect(5, 2 * IN), TOP - 6, { down: true });
}
function section(k, a, b, step) {
  k.solid(`deck${Math.round(a)}`, () => { level(k, deck, a, b, HALF, step, { paint: PAINT, deep: 1.6, roads: ROADS, walks: [[-17.8, -14.8], [14.8, 17.8]] }); level(k, deck, a, b, 16, step, { dy: LOWER, deep: 1.5, paint: PAINT, roads: BELOW, rail: 0 }); });
  for (const t of [1, -1]) truss(k, deck, a, b, t * IN, LOWER - 1.2, -0.6, { panel: 9.14, paint: PAINT, chord: 0.9, post: 0.55, tie: 0.6, diagonals: 'w', reach: 1, holes: 'warren' });
}
const floorOf = (k, a, b, step) => { level(k, deck, a, b, HALF, step, { deep: 2.4, paint: STONE, floor: '#5d5c58', roads: ROADS }); level(k, deck, a, b, 16, step, { dy: LOWER, deep: 1.6, paint: STONE, floor: '#5d5c58', roads: BELOW, rail: 0 }); };
export default (k) => {
  suspension(k, { main: 2 * M, side: EAST - M, saddle: TOP + 0.6, sag: 99, deck, planes: PLANES, radius: 0.457, hangers: 18.29, ropes: 2, foot: () => -0.4, tower, section: (kit, a, b, step) => section(kit, Math.max(a, WEST), b, step), paint: PAINT, cable: '#8f979b', necklace: 24, lamp: '#eef6ff', anchor: [EAST + 16, deck(EAST) - 3], power: 1.9,
    approach: (kit, t, step) => {
      if (t < 0) return; // New Jersey: the road goes into the cliff
      kit.solid('anchorage-b', () => { const lo = ground(EAST) - 8, hi = deck(EAST + 24) - 13; kit.use({ sheet: 'concrete', tint: STONE }).prism(rect(48, 62, 0, EAST + 24, 0), lo, hi); for (const s of [1, -1]) { kit.taper(rect(48, 14, 0, EAST + 24, s * 24), hi, rect(44, 9, 0, EAST + 26, s * 23.5), hi + 15); kit.cap(rect(44, 9, 0, EAST + 26, s * 23.5), hi + 15); } floorOf(kit, EAST, EAST + 48, Math.max(step, 24)); });
      kit.solid('approach-b', () => { floorOf(kit, EAST + 48, 900, 30); for (const x of range(EAST + 48, 900, 30).slice(1)) for (const z of [-13, 13]) { const y = ground(x) - 4, h = deck(x) + LOWER - 1.6 - y; if (h > 4) kit.use({ sheet: 'concrete', tint: STONE }).box(3, h, 5, [x, y, z], { top: false }); } });
    } });
  if (k.lod) return;
  // The lamps hang inside the lattice, storey by storey, and shine up and out through the steel.
  for (const x of [-M, M]) {
    for (const s of [1, -1]) for (const y of [8, 21, 34, 47, 62, 80, 94, 108, 122, 136, 150, 164]) for (const e of [-5.5, 5.5]) k.lamp([x + e, y, s * 24.5], [x + e * 1.6, y + 14, s * 25.4], { angle: 82, power: 0.7 });
    for (const z of [-9, 0, 9]) for (const y of [138, 34]) k.lamp([x, y, z], [x, y + 26, z * 1.2], { angle: 72, power: 2.6 });
    for (const s of [1, -1]) k.point([x, TOP + 2, s * IN], '#ff2a12', { power: 2, kind: 1 });
  }
  streetLamps(k, deck, WEST, 900, 44, [-14.4, 14.4], { up: 10 });
};
