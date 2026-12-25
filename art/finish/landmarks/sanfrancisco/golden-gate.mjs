import { circle, rect } from '../kit.mjs';
import { level, profile, range, streetLamps, suspension, truss } from '../span.mjs';

/**
 * Golden Gate Bridge, Joseph Strauss, Charles Ellis and Irving Morrow, 1937: main span 4,200 ft (1,280 m), side spans 1,125 ft (343 m),
 * towers 746 ft (227.4 m) over the water and 500 ft over the road, 220 ft clear, cables 36 3/8 in thick and 90 ft apart, hangers every
 * 50 ft, a truss 25 ft deep, six lanes; International Orange; the steel arch of 319 ft over Fort Point (Wikipedia, goldengate.org).
 * Place and bearing, the steps of the legs and the four struts over the road: the map's building parts. x south, z west, y above the sea.
 */
const M = 640.1, S = M + 342.9, HALF = 13.7, PAINT = '#c4452f', DEEP = '#b03c29', STONE = '#b3ada0', ROAD = 75;
const deck = profile([[-1500, 72], [-S, 71.5], [-M, ROAD], [0, 79.5], [M, ROAD], [S, 70.5], [1360, 48]], 90);
// the legs: from, to, along the bridge, across it
const LEGS = [[13, 74, 16.2, 10], [74, 123, 12.1, 7.6], [123, 162, 10, 7.5], [162, 195, 10, 5.7], [195, 227.4, 7.7, 3.4]], STRUTS = [[110.5, 121.5], [150.5, 161.5], [184, 193.5], [214.5, 223.5]], Z = 13.7;

function tower(k, t) {
  const near = k.lod === 0, lit = [0.34, 78, 62], STEEL = { sheet: 'steelwork', tint: PAINT, lit }, FOLD = { sheet: 'steelwork', tint: DEEP, lit };
  for (const s of [1, -1]) for (const [y0, y1, w, d] of LEGS) {
    k.use(y0 > 70 ? STEEL : { ...STEEL, lit: 0.06 }).walls(rect(w, d, 0, 0, s * Z), y0, y1); if (k.lod < 2) k.cap(rect(w, d, 0, 0, s * Z), y1);
    if (near && y0 > 70) for (const x of [-1, 1]) for (const u of [-0.3, 0.3]) k.use(FOLD).box(0.5, y1 - y0 - 1.6, d * 0.24, [x * (w / 2 + 0.2), y0 + 0.4, s * Z + u * d]); // the flutes of Morrow's steel
  }
  // Four struts over the road, their faces folded like a curtain; under it two crosses.
  STRUTS.forEach(([lo, hi], i) => {
    const wide = Z - LEGS[Math.min(4, i + 1)][3] / 2 + 0.3, deepX = [9.4, 8.2, 7.4, 6][i]; k.use(STEEL).box(deepX, hi - lo, wide * 2, [0, lo, 0], { bottom: true }); if (k.lod > 1) return;
    for (const x of [-1, 1]) { const n = near ? 9 : 4; for (let j = 0; j < n; j++) { const z = -wide + ((j + 0.5) * 2 * wide) / n; k.use(j % 2 ? STEEL : FOLD).box(0.6, hi - lo - 1.2 - 1.6 * Math.abs(j - (n - 1) / 2) / n, (2 * wide / n) * 0.62, [x * (deepX / 2 + 0.25), lo + 0.6, z]); } }
    if (near) for (const s of [-1, 1]) { const q = [[0, lo, s * wide], [0, lo - 4.2, s * wide], [0, lo, s * (wide - 4.6)]]; for (const x of [-1, 1]) { const f = q.map(([, y, z]) => [x * deepX * 0.46, y, z]); k.use(STEEL).face(x * s > 0 ? [f[0], f[1], f[2]] : [f[0], f[2], f[1]]); } }
  });
  k.use({ ...FOLD, lit: 0.06 }); if (k.lod < 2) for (const [y0, y1] of [[14, 42], [42, 68]]) for (const x of near ? [-5, 5] : [0]) { k.beam([x, y0, -9], [x, y1, 9], 1.6, 1.1, { up: [1, 0, 0] }); k.beam([x, y0, 9], [x, y1, -9], 1.6, 1.1, { up: [1, 0, 0] }); k.beam([x, y1, -9], [x, y1, 9], 1.6, 1.4); }
  if (near) { k.use(STEEL); for (const s of [1, -1]) k.box(9, 1.2, 5, [0, 227.4, s * Z]).box(3.4, 3.2, 2.4, [0, 228.4, s * Z]); }
  // piers: in the south a ring of concrete keeps ships and surf away
  k.use({ sheet: 'concrete', tint: STONE }).prism(rect(27, 48), -12, 13); if (t > 0) { const ring = (a, b, n) => circle(1, n).map(([x, z]) => [x * a, z * b]); const n = k.lod ? 16 : 32; k.walls(ring(23.5, 45.5, n), -12, 4.6).cap(ring(23.5, 45.5, n), 4.6, { holes: [ring(19, 41, n)] }); k.walls(ring(19, 41, n).reverse(), -2, 4.6); }
}
function section(k, a, b, step) {
  k.solid(`deck${Math.round(a)}`, () => { level(k, deck, a, b, HALF, step, { paint: PAINT, roads: [[-9.45, 9.45, 6]], walks: [[-13, -9.9], [9.9, 13]], deep: 1.3 }); if (k.lod < 2) { k.use({ sheet: 'floorbeams', tint: DEEP }); level(k, deck, a, b, HALF - 1, step, { dy: -7.6, deep: 0.5, paint: PAINT, rail: 0, floor: DEEP }); } });
  for (const t of [1, -1]) truss(k, deck, a, b, t * (HALF - 0.1), -8.4, -0.5, { panel: 7.62, paint: PAINT, chord: 0.75, post: 0.42, tie: 0.4, diagonals: 'w', reach: 1, holes: 'warren' });
}
/** The end of a side span: tall pylons with fluted faces, the viaduct behind them, in the south over the arch of Fort Point. */
function approach(k, t) {
  const near = k.lod === 0, C = { sheet: 'concrete', tint: STONE }, pylon = (x, foot) => { for (const z of [-1, 1]) { k.use(C).box(9, deck(x) + 16 - foot, 9, [x, foot, z * 17.4], { top: false }).box(7.4, 3.2, 7.4, [x, deck(x) + 16, z * 17.4]); if (near) for (const s of [-1, 1]) for (const u of [-2.4, 0, 2.4]) k.box(0.7, deck(x) + 12 - foot, 0.5, [x + u, foot, z * 17.4 + s * 4.6]); } k.use(C).box(9, 7, 28, [x, deck(x) - 11, 0], { bottom: true }); };
  const steel = (a, b) => { level(k, deck, a, b, HALF, [12, 30, 90][k.lod], { paint: PAINT, roads: [[-9.45, 9.45, 6]], walks: [[-13, -9.9], [9.9, 13]], deep: 1.6 }); for (const s of [1, -1]) truss(k, deck, a, b, s * (HALF - 1.6), -7.4, -1.2, { panel: 7.62, paint: PAINT, chord: 0.6, post: 0.36, tie: 0.32, diagonals: 'w', reach: 1, holes: 'warren' }); };
  const leg = (x, foot) => { k.use({ sheet: 'steel', tint: PAINT }); for (const z of [-10, 10]) k.box(1.6, deck(x) - 8 - foot, 1.6, [x, foot, z], { top: false }); if (k.lod < 2) for (let y = foot + 4; y + 14 < deck(x) - 8; y += 14) { k.beam([x, y, -10], [x, y + 14, 10], 0.5).beam([x, y, 10], [x, y + 14, -10], 0.5); } };
  if (t > 0) {
    k.solid('fort-point', () => { // two pylons and the arch between them
      const a = S + 7, b = S + 104.2, c = (a + b) / 2, arch = (u) => 6 + 48 * (1 - ((u - c) / ((b - a) / 2)) ** 2); pylon(S + 2.5, -4); pylon(b + 4.5, 2); steel(S - 2, b + 5);
      const xs = range(a, b, [6.1, 12, 24][k.lod]); for (const z of [-HALF + 1.6, HALF - 1.6]) for (let i = 0; i + 1 < xs.length; i++) { const [u, v] = [xs[i], xs[i + 1]], w = 3.2; k.use({ sheet: 'steelwork', tint: PAINT }).beam([u, arch(u), z], [v, arch(v), z], 1.0, 0.9); k.beam([u, arch(u) + w, z], [v, arch(v) + w, z], 1.0, 0.9); if (k.lod < 2) { k.use({ sheet: 'steel', tint: PAINT }).beam([u, arch(u), z], [v, arch(v) + w, z], 0.35); k.beam([v, arch(v) + w, z], [v, deck(v) - 7.4, z], 0.5); } }
      if (near) for (const u of xs) k.use({ sheet: 'steel', tint: PAINT }).beam([u, arch(u) + 1.6, -HALF + 1.6], [u, arch(u) + 1.6, HALF - 1.6], 0.45);
    });
    k.solid('viaduct-south', () => { steel(S + 110, 1330); for (const x of [S + 150, S + 190, S + 232, S + 274, S + 318]) leg(x, 14); });
  } else k.solid('viaduct-north', () => { pylon(-S - 3, 18); steel(-1352, -S + 2); for (const x of [-S - 60, -S - 122, -S - 184, -S - 246, -S - 306]) leg(x, 14); leg(-1326, 30);
    k.use(C).box(42, 30.6, 30, [-1371, 40, 0]); level(k, deck, -1392, -1352, HALF, 20, { paint: STONE, roads: [[-9.45, 9.45, 6]], walks: [[-13, -9.9], [9.9, 13]], deep: 1.3 }); // the abutment stands in the hillside, where the road meets the hill
  });
}
export default (k) => {
  suspension(k, { main: 2 * M, side: S - M, saddle: 228.6, sag: 143.2, deck, planes: [-HALF, HALF], radius: 0.462, hangers: 15.24, ropes: 4, section, tower, approach, paint: PAINT, cable: '#bd4a35', anchor: [S + 2, 73], necklace: 0 });
  if (k.lod) return;
  for (const x of [-M, M]) for (const t of [-1, 1]) {
    // sodium light on the shafts, dimmer the higher, so that the towers seem to rise into the dark
    for (const z of [-13.7, 13.7]) k.lamp([x + t * 22, deck(x) + 2, z], [x, 140, z], { angle: 26, power: 22 }), k.lamp([x + t * 24, 14, z], [x, 60, z], { angle: 32, power: 9 });
    k.lamp([x + t * 16, deck(x) + 2, 0], [x, 150, 0], { angle: 30, power: 12 }); k.point([x, 232.6, t * 13.7], '#ff2a12', { power: 2, kind: 1 });
  }
  k.point([0, 85, -HALF], '#ff2a12', { power: 0.8, kind: 1 }); for (const s of [-1, 1]) streetLamps(k, deck, s < 0 ? -1376 : 0, s < 0 ? 0 : 1320, 45.7, [-10.4, 10.4], { up: 9, color: '#ffb45e', power: 1.15 });
};
