import { rect } from '../kit.mjs';
import { level, profile, strip, suspension, truss } from '../span.mjs';

/**
 * Rainbow Bridge, Tokyo, 1993. Sources: Wikipedia and the Metropolitan Expressway: main span 570 m, 798 m with its side
 * spans, towers 126 m, 49 m wide over all, upper deck the Shuto Expressway, lower deck a road, the Yurikamome line in
 * its middle and a footpath on either side; all white, 444 lamps on its cables: white and coral, and every
 * December the seven colours. Legs, beams, anchorages and bearing: the map's outlines.
 */
const M = 285, S = 399, HALF = 14.8, PAINT = '#e9ebe9', STONE = '#c3c0b8', DOWN = -8.9;
const deck = profile([[-470, 44], [-M, 55], [0, 61.5], [M, 55], [470, 44], [560, 44]], 80), RAINBOW = ['#ff2d2d', '#ff8a1f', '#ffe12e', '#35e05a', '#2fc6ff', '#3f5bff', '#b04cff'];

function tower(k) {
  const near = k.lod === 0, z = (y) => 16.6 - 0.9 * (y / 126);
  k.use({ sheet: 'concrete', tint: STONE }).prism(rect(22, 50), -12, 4);
  for (const s of [1, -1]) { k.use({ sheet: 'steelwork', tint: PAINT, lit: 0.05 }); for (const [a, b] of near ? [[4, 30], [30, 60], [60, 92], [92, 126]] : [[4, 126]]) k.taper(rect(5.6 - a / 126, 5.0, 0, 0, s * z(a)), a, rect(5.6 - b / 126, 5.0, 0, 0, s * z(b)), b); k.cap(rect(4.6, 5, 0, 0, s * z(126)), 126); }
  // the head beam, arched underneath, and the beam that carries the decks
  const beam = (lo, hi, w) => k.use({ sheet: 'steelwork', tint: PAINT, lit: 0.05 }).plate([[-w, lo], [-w * 0.55, lo + 2.6], [w * 0.55, lo + 2.6], [w, lo], [w, hi], [-w, hi]], [], 4.4, { right: [0, 0, 1] });
  beam(114.5, 124.5, 13.8); beam(38, 44.5, 14.4);
}
function section(k, a, b, step) {
  k.solid(`deck${Math.round(a)}`, () => {
    level(k, deck, a, b, HALF, step, { paint: PAINT, roads: [[-9.4, -1, 2], [1, 9.4, 2]], deep: 1.0 });
    level(k, deck, a, b, HALF + 2.9, step, { dy: DOWN, deep: 1.4, paint: PAINT, roads: [[-12.8, -5.6, 2], [5.6, 12.8, 2]], walks: [[-17.4, -15.2], [15.2, 17.4]] });
    k.use({ sheet: 'concrete', tint: '#b9b7b0' }); strip(k, deck, a, b, -4.6, 4.6, DOWN + 0.5, step);
  });
  for (const t of [1, -1]) truss(k, deck, a, b, t * (HALF - 0.2), DOWN - 0.2, -0.3, { panel: 9.5, paint: PAINT, chord: 0.8, post: 0.4, tie: 0.5, diagonals: 'w', reach: 1, holes: 'warren' });
}
function approach(k, t) {
  k.solid(t < 0 ? 'anchorage-a' : 'anchorage-b', () => {
    const at = (x) => t * x, block = (x0, x1, z, y0, y1, tint = STONE) => k.use({ sheet: 'concrete', tint }).prism(rect(x1 - x0, z * 2, 0, at((x0 + x1) / 2), 0), y0, y1);
    block(394, 463, 22.6, -8, 26); block(394, 442, 22.6, 26, 33.5);
    for (const s of [1, -1]) for (const x of [399, 437]) k.use({ sheet: 'concrete', tint: STONE }).box(5, 27, 5, [at(x), 33, s * 20]); for (const x of [399, 437]) k.use({ sheet: 'concrete', tint: STONE }).box(5, 4, 45, [at(x), 58, 0], { bottom: true });
    const end = t > 0 ? ODAIBA : 463;
    level(k, deck, Math.min(at(S), at(end)), Math.max(at(S), at(end)), HALF, 20, { paint: PAINT, roads: [[-9.4, -1, 2], [1, 9.4, 2]], deep: 1.2 }); level(k, deck, Math.min(at(S), at(end)), Math.max(at(S), at(end)), HALF + 2.9, 20, { dy: DOWN, deep: 1.4, paint: PAINT, roads: [[-12.8, -5.6, 2], [5.6, 12.8, 2]] });
  });
}
/** Where the map's viaduct begins, 69 m behind the anchorage: its lanes come at four heights, and a pier across all of them stands before their ends. */
const ODAIBA = 535;
const pier = (k) => k.solid('viaduct', () => {
  k.use({ sheet: 'concrete', tint: STONE }).prism(rect(6, 44, 0, ODAIBA - 1, -3.5), -8, 34);
  for (const z of [-23, 16]) k.box(5, 6.2, 5, [ODAIBA - 1, 34, z]); k.box(5, 2.6, 44, [ODAIBA - 1, 40.2, -3.5], { bottom: true });
});
export default (k) => {
  pier(k);
  const curve = suspension(k, { main: 2 * M, side: S - M, saddle: 124.5, sag: 59.5, deck, planes: [-HALF, HALF], radius: 0.381, hangers: 10, section, tower, approach, paint: PAINT, necklace: 0, anchor: [S + 6, 46] });
  if (k.lod) return;
  for (const z of [-HALF, HALF]) for (let x = -390; x <= 390; x += 6.5) if (Math.abs(Math.abs(x) - M) > 4) k.point([x, curve(x) + 0.7, z], RAINBOW[Math.min(6, Math.floor(((x + 390) / 780) * 7))], { power: 1.15, size: 0.32, kind: 4 });
  for (const x of [-M, M]) for (const s of [1, -1]) {
    for (const t of [-1, 1]) k.lamp([x + t * 24, 5, s * 17], [x, 60, s * 16], { group: 1, angle: 22, power: 13, size: 1.4 }), k.lamp([x + t * 17, deck(x) + 2, s * 15.5], [x, 116, s * 14], { angle: 24, power: 7, size: 1.4 });
    k.point([x, 127, s * 15.7], '#ff2a12', { power: 1.6, kind: 1 });
  }
  for (let x = -450; x <= 522; x += 36) for (const s of [1, -1]) k.point([x, deck(x) + 8, s * 11], '#ffe3bd', { power: 0.8, size: 0.28 }), k.lamp([x, deck(x) + 7.8, s * 11], [x, deck(x), s * 7], { angle: 66, power: 0.6 });
};
