import { rect } from '../kit.mjs';
import { level, profile, range, round, streetLamps, strip, suspension, truss } from '../span.mjs';

/**
 * Verrazzano-Narrows Bridge, Othmar Ammann, 1964. Sources: Wikipedia and MTA Bridges and Tunnels: main span 4,260 ft
 * (1,298.4 m), side spans 1,215 ft (370.3 m), towers 693 ft (211.2 m), 228 ft (69.5 m) clear, deck 103 ft wide on two
 * levels in a truss 24 ft deep, four cables of 36 in in pairs, 262 hangers a side. Tower places measured on the map.
 */
const M = 649.2, S = M + 370.3, HALF = 15.7, PAINT = '#9aa6ab', STONE = '#a8a49b';
const deck = profile([[-1700, 14], [-1160, 38], [-M, 69], [0, 81], [M, 69], [1160, 38], [1700, 12]], 90);
const ROADS = [[-14.6, -0.8, 3], [0.8, 14.6, 3]], ground = (x) => (Math.abs(x) > 1020 ? 14 : 2);

function tower(k) {
  const h = 19.9, openings = [round(0, 18, 78, 192, k.lod ? 6 : 16), round(0, 18, 10, 52, k.lod ? 6 : 16)];
  k.use({ sheet: 'steelwork', tint: PAINT }).plate([[-h * 1.12, 4], [h * 1.12, 4], [h, 211.2], [-h, 211.2]], openings, 11, { right: [0, 0, 1], smoothHoles: true });
  k.use({ sheet: 'concrete', tint: STONE }).prism(rect(20, h * 2.24 + 9), -10, 4);
  if (k.lod) return;
  for (const side of [1, -1]) for (const z of [-1, 1]) k.use({ sheet: 'steelwork', tint: PAINT }).beam([side * 5.8, 4, z * 19.9], [side * 5.8, 208.2, z * 17.5], 2.2, 0.7, { up: [side, 0, 0] });
}
function section(k, a, b, step) {
  k.solid(`deck${Math.round(a)}`, () => { level(k, deck, a, b, HALF, step, { paint: PAINT, roads: ROADS, deep: 0.9 }); level(k, deck, a, b, HALF - 0.6, step, { dy: -7.2, deep: 1.1, paint: PAINT, roads: ROADS, rail: 0 }); });
  for (const t of [1, -1]) truss(k, deck, a, b, t * (HALF - 0.2), -8.0, -0.3, { panel: 7.6, paint: PAINT, chord: 0.7, post: 0.4, tie: 0.35, diagonals: 'w', reach: 1, holes: 'warren' });
}
function approach(k, t) {
  const [a, b] = t < 0 ? [-1500, -S] : [S, 1500];
  k.solid(t < 0 ? 'approach-a' : 'approach-b', () => {
    level(k, deck, a, b, HALF, 40, { deep: 3, paint: STONE, floor: '#6f6c66', roads: ROADS });
    for (const x of range(a, b, 46).slice(0, -1)) { const y = ground(x) - 6, h = deck(x) - 3 - y; if (h > 8) k.use({ sheet: 'concrete', tint: STONE }).box(3, h, HALF * 1.5, [x, y, 0], { top: false }); }
  });
}
export default (k) => {
  suspension(k, { main: 2 * M, side: S - M, saddle: 209, sag: 119, deck, planes: [-15.3, -12.6, 12.6, 15.3], radius: 0.457, hangers: 15.2, ropes: 2, section, tower, approach, paint: PAINT, necklace: 30, lamp: '#d9fff0' });
  if (k.lod) return;
  for (const x of [-M, M]) for (const t of [-1, 1]) {
    for (const z of [-14.3, 14.3]) k.lamp([x + t * 26, deck(x) + 3, z], [x, 190, z], { angle: 24, power: 12 }), k.lamp([x + t * 24, 4, z], [x, deck(x) * 0.7, z], { angle: 30, power: 8 });
    k.point([x, 212.7, t * 16], '#ff2a12', { power: 2, kind: 1 });
  }
  streetLamps(k, deck, -1500, 1500, 48, [-HALF + 1, HALF - 1]);
};
