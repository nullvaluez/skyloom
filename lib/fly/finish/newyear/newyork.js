import { KIND as K, Score, around } from './score.js';
import { SALT as C } from './shells.js';

/**
 * New York, as the city does it: at the stroke of twelve the roofs round the Square throw silver, and in the same second three
 * places answer one another across the whole town: the Park between its lit walls, the barges off Liberty, the great plaza of
 * Brooklyn. The Park leads, the harbour answers a bar later, low and wide over the water; the quiet belongs to one gold tree
 * after the other over the lake, and the end to all of them.
 */
export const MIDDLE = [40.7748, -73.9728];
const at = around(MIDDLE);
const PARK = Array.from({ length: 9 }, (_, i) => { const t = i / 8, q = (i % 2 ? 1 : -1) * 0.0009; return at(40.7680 + 0.0285 * t + q * 0.5, -73.9762 + 0.0212 * t - q, 25); }); // from the one end of the Park to the other: a wall of light three kilometres long
const MEADOW = [at(40.7722, -73.9752, 20), at(40.7776, -73.9698, 20)];
const HARBOUR = [at(40.6868, -74.0405), at(40.6902, -74.0342), at(40.6838, -74.0338), at(40.6928, -74.0282), at(40.6802, -74.0372)];
const SQUARE = [at(40.75642, -73.98660, 128), at(40.75810, -73.98545, 165), at(40.75510, -73.98720, 150), at(40.75720, -73.98790, 140)];
const PLAZA = [at(40.6736, -73.9700, 15), at(40.6722, -73.9688, 15)];
const LAKE = [PARK[4], PARK[2], PARK[6]];
const PAIRS = [[C.red, C.white], [C.blue, C.silver], [C.green, C.brocade], [C.violet, C.amber], [C.white, C.blue], [C.pink, C.aqua]];

export function newyork() {
  const s = new Score(1907, 1.35, 3), bar = 2; // the year the ball first fell
  // Twelve: the Square, and the others in the same breath.
  s.salvo(0.05, SQUARE, K.mine(C.silver, 40)); s.salvo(0.9, SQUARE, K.comet(C.white), 90, 0.1); s.salvo(1.6, SQUARE, K.chrys(C.white, null, 40), 95);
  s.salvo(2, PARK, K.crown(72), 210); s.salvo(3.4, HARBOUR, K.crown(76), 230); s.salvo(3.6, PLAZA, K.peony(C.red, C.white, 52), 150);
  for (let i = 0; i < 5; i++) { s.run(5 + i * 2.6, PARK, 0.16, K.peony(PAIRS[i][0], PAIRS[i][1], 60), (n) => 170 + 8 * n); s.run(6.3 + i * 2.6, HARBOUR, 0.2, K.peony(PAIRS[i][1], PAIRS[i][0], 62), 190); s.fan(6 + i * 2.6, SQUARE[i % 4], 7, 38, i % 2 ? 29 : 209, K.comet(C.brocade), 80, 0.05); }
  // Call and answer, four bars a colour.
  for (let i = 0; i < 44; i++) {
    const t = 20 + i * bar, [a, b] = PAIRS[Math.floor(i / 4) % PAIRS.length];
    s.run(t, i % 2 ? PARK : PARK.slice().reverse(), 0.22, (n) => (n % 2 ? K.dahlia(b, 56) : K.peony(a, b, 58)), (n) => 160 + 40 * Math.abs(Math.sin(n * 1.7 + i)));
    s.run(t + bar / 2, HARBOUR, 0.2, i % 4 === 3 ? K.ring(a) : K.peony(a, null, 56), (n) => 150 + 24 * (n % 3));
    s.run(t + 0.7 * bar, PARK.filter((_, n) => (n + i) % 3 === 0), 0.3, (n) => (i % 3 === 1 ? K.chrys(a, null, 60) : n % 2 ? K.peony(b, a, 50) : K.dahlia(a, 62)), 240);
    if (i % 2) s.salvo(t + 0.5, MEADOW, K.mine(b, 42)); else s.fan(t + 0.5, PARK[0], 9, 52, 119, K.comet(a), 120, 0.05);
    if (i % 3 === 2) s.shoot(t + 1, SQUARE[i % 4], K.cross(a, 34), 95);
    if (i % 2 === 0) s.salvo(t + 1.2, PLAZA, K.chrys(b, null, 46), 140);
  }
  // White lights that stand and flicker over the lake, and what crackles in the harbour.
  s.keep(108, 136, 1.1, PARK, (i) => (i % 3 ? K.snow(58) : K.palm(C.silver, 60)), (i) => 170 + 50 * (i % 2)); s.keep(109, 136, 1.4, HARBOUR, (i) => [K.crackle(C.red), K.crackle(C.lemon), K.palm()][i % 3], 200); s.keep(112, 134, 3, PLAZA, K.cross(C.green, 44), 140);
  // The quiet: gold trees, each by itself, the Park and the harbour by turns.
  [[140, LAKE[0]], [144, HARBOUR[1]], [148.5, LAKE[1]], [152, HARBOUR[0]], [156, LAKE[2]], [160, HARBOUR[2]], [164, LAKE[0]], [164.5, LAKE[1]], [165, LAKE[2]]].forEach(([t, p], i) => s.shoot(t, p, K.willow(i > 5 ? 84 : 72), 230 + 10 * i));
  s.keep(168, 186, 1.5, SQUARE, K.comet(C.white, C.brocade), 80); s.run(174, HARBOUR, 0.8, K.snow(62), 220);
  // Uphill.
  for (let i = 0, t = 188; i < 16; i++) { const [a, b] = PAIRS[i % 6]; s.run(t, i % 2 ? PARK : HARBOUR, 0.12, i % 3 ? K.chrys(a, null, 56 + i) : K.palm(b, 58 + i), 150 + 8 * i); s.fan(t + 0.6, i % 2 ? HARBOUR[i % 5] : PARK[(i * 2) % 9], 11, 60, i % 2 ? 119 : 299, K.comet(b), 110 + 4 * i, 0.035); if (i % 2) s.salvo(t + 1, SQUARE, K.mine(a, 32)); t += 3 - 0.09 * i; }
  // Everything.
  for (let i = 0; i < 24; i++) { const t = 228 + i * 1.4, [a, b] = PAIRS[i % 6]; s.salvo(t, i % 2 ? PARK : HARBOUR, i % 2 ? K.crown(74) : K.peony(a, b, 64), i % 2 ? 230 : 170); s.salvo(t + 0.5, i % 2 ? MEADOW : PLAZA, K.mine(b, 48)); s.fan(t + 0.7, SQUARE[i % 4], 7, 46, i % 2 ? 29 : 209, K.comet(C.white), 90, 0); }
  s.salvo(262, [...PARK, ...HARBOUR], K.crown(88), 270); s.salvo(262.7, [...PARK, ...HARBOUR], K.crown(80), 200); s.salvo(263.4, SQUARE, K.chrys(C.white, null, 46), 110); s.salvo(264.2, [...LAKE, ...HARBOUR], K.willow(94), 310);
  return s.done();
}
