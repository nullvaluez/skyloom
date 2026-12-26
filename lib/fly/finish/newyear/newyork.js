import { KIND as K, Score, around } from './score.js';
import { SALT as C } from './shells.js';

/**
 * New York, from river to river: at the stroke of twelve the roofs round the Square throw silver, and in the same second the
 * whole town answers: the Park between its lit walls, six barges on the Hudson, six on the East River, the harbour before
 * Liberty, the great plaza of Brooklyn. Whoever flies over Midtown has it on every side. Three storeys stand over the town at
 * all times: mines, fans and the falls from two bridges below, quick balls over the roofs, and high above the highest tower one
 * great one after the other, never four seconds without. The quiet belongs to gold trees over the lake and the rivers, and the end to all of them.
 */
export const MIDDLE = [40.7748, -73.9728];
const at = around(MIDDLE), row = (n, [la, lo], [lb, mo], up = 0) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return at(la + (lb - la) * t, lo + (mo - lo) * t, up); });
const PARK = Array.from({ length: 9 }, (_, i) => { const t = i / 8, q = (i % 2 ? 1 : -1) * 0.0009; return at(40.7680 + 0.0285 * t + q * 0.5, -73.9762 + 0.0212 * t - q, 25); }); // from the one end of the Park to the other: a wall of light three kilometres long
const HUDSON = [at(40.7500, -74.0125), at(40.7610, -74.0060), at(40.7720, -73.9990), at(40.7830, -73.9910), at(40.7920, -73.9845), at(40.8010, -73.9780)]; // both rows run north
const EAST = [at(40.7420, -73.9690), at(40.7490, -73.9650), at(40.7560, -73.9585), at(40.7640, -73.9530), at(40.7725, -73.9445), at(40.7800, -73.9385)];
const HARBOUR = [at(40.6868, -74.0405), at(40.6902, -74.0342), at(40.6838, -74.0338), at(40.6928, -74.0282), at(40.6802, -74.0372)];
const MEADOW = [at(40.7722, -73.9752, 20), at(40.7776, -73.9698, 20)];
const SQUARE = [at(40.75642, -73.98660, 128), at(40.75810, -73.98545, 165), at(40.75510, -73.98720, 150), at(40.75720, -73.98790, 140)];
const PLAZA = [at(40.6736, -73.9700, 15), at(40.6722, -73.9688, 15)];
const DECKS = [...row(13, [40.7584, -73.9583], [40.7547, -73.9494], 40), ...row(9, [40.7077, -73.9988], [40.7043, -73.9951], 41)]; // the Queensboro and the Brooklyn Bridge
const LAKE = [PARK[4], PARK[2], PARK[6]];
const RIVERS = [...HUDSON, ...EAST];
const CHOIRS = [PARK, HUDSON, EAST, HARBOUR];
const BIG = [LAKE[0], HUDSON[3], EAST[4], MEADOW[0], HARBOUR[1], HUDSON[5], EAST[3], LAKE[2], HUDSON[2], EAST[5], LAKE[1], HARBOUR[0]]; // where the great ones open, one after the other round the whole sky, never twice running on the same side
/** The movements: two salts against each other and the metal between them. Nobody who looks up at any second may see one colour alone. */
const ACTS = [[C.red, C.white, C.silver], [C.blue, C.amber, C.brocade], [C.green, C.violet, C.silver], [C.pink, C.aqua, C.brocade], [C.violet, C.lemon, C.silver], [C.red, C.blue, C.white]];
const crest = (n, i) => Math.sin(n * 0.78 + i * 1.3); // a row of places never breaks at one height: a wave runs through it

export function newyork() {
  const s = new Score(1907, 1.75, 3), bar = 2; // the year the ball first fell
  /** One of the great, 700 to 900 m up: twice as high as the Empire State Building, over the head of whoever flies among the towers. */
  let nth = 0; const great = (t, [a, b], bigger = 0) => { const n = nth++; s.shoot(t, BIG[n % 12], [K.giant(a, null, 165 + bigger), K.ghost(a, b, 140 + bigger), K.crown(150 + bigger, a), K.giant(b, null, 180 + bigger), K.chrys(b, null, 135 + bigger)][n % 5], 420 + 35 * (n % 4)); };
  // Twelve. The Square throws silver; over the lake opens one as wide as the Park, red in its heart; the rivers answer white and blue, and the wall of light runs up both of them.
  s.salvo(0.05, SQUARE, K.mine(C.silver, 40)); s.salvo(0.9, SQUARE, K.comet(C.white), 90, 0.1); s.salvo(1.5, SQUARE, K.chrys(C.white, null, 36), 95);
  s.salvo(0.1, RIVERS, K.mine(C.white, 52)); s.shoot(2.1, LAKE[0], K.giant(C.red, null, 195), 470); s.run(2.6, PARK, 0.07, (n) => (n % 2 ? K.heart(C.white, C.red, 44) : K.peony(C.red, C.white, 34)), (n) => 150 + 55 * crest(n, 0));
  s.shoot(2.9, HUDSON[3], K.giant(C.white, null, 180), 450); s.shoot(3.2, EAST[4], K.giant(C.blue, null, 180), 460); s.run(3.1, HUDSON, 0.09, K.heart(C.white, C.blue, 54), (n) => 190 + 50 * crest(n, 1)); s.run(3.3, EAST, 0.09, K.heart(C.white, C.red, 54), (n) => 190 + 50 * crest(n, 2));
  s.shoot(3.9, HARBOUR[1], K.giant(C.blue, null, 180), 440); s.salvo(4, HARBOUR, K.heart(C.silver, C.blue, 44), 170); s.salvo(4.3, PLAZA, K.ghost(C.green, C.violet, 62), 210);
  for (let i = 0; i < 5; i++) { const [a, b, m] = ACTS[i], t = 6 + i * 2.6; s.run(t, i % 2 ? PARK : PARK.slice().reverse(), 0.13, (n) => (n % 3 === 1 ? K.ghost(a, b, 58) : K.peony(n % 2 ? a : b, null, 36)), (n) => 165 + 70 * crest(n, i)); s.run(t + 0.5, i % 2 ? HUDSON : EAST, 0.11, (n) => (n % 2 ? K.palm(b, 60) : K.heart(a, m, 62)), (n) => 200 + 60 * crest(n, i)); s.run(t + 1.2, HARBOUR, 0.2, (n) => (n % 2 ? K.dahlia(b, 40) : K.heart(a, m, 66)), (n) => 150 + 45 * (n % 3)); s.fan(t + 0.6, SQUARE[i % 4], 7, 38, i % 2 ? 29 : 209, K.comet(b), 80, 0.05); great(t + 1.7, [a, b]); }
  // Call and answer, from side to side. Each bar has a floor (mines and fans), a middle (small quick balls that run) and a roof (a great one in every second bar and one between), and a colour goes to whoever answers.
  for (let i = 0; i < 44; i++) {
    const t = 20 + i * bar, [a, b, m] = ACTS[Math.floor(i / 7.4) % ACTS.length], call = CHOIRS[i % 4], answer = CHOIRS[(i + (i % 8 < 4 ? 2 : 1)) % 4];
    if (i % 2) s.salvo(t, i % 4 === 1 ? MEADOW : [HUDSON[i % 6], EAST[(i + 2) % 6]], K.mine(b, 46)); else s.fan(t, call[(i * 5) % call.length], 9, 52, 119, K.comet(a, b), 130, 0.04);
    s.run(t + 0.35, call.filter((_, n) => (n + i) % 3 !== 2), 0.1, (n) => (n % 2 ? K.peony(b, null, 38) : K.dahlia(a, 44)), (n) => 140 + 40 * crest(n, i));
    s.run(t + 1.05, answer.filter((_, n) => (n + i) % 3 !== 0), 0.14, (n) => [K.peony(a, b, 52), K.ring(m, 48), K.heart(b, a, 58)][(n + i) % 3], (n) => 215 + 65 * crest(n, i));
    if (i % 3 !== 2) great(t + 1.6, [a, b]);
    if (i % 3 === 2) s.shoot(t + 1, SQUARE[i % 4], K.cross(a, 32), 95);
    if (i % 4 === 1) s.salvo(t + 1.3, PLAZA, K.ghost(b, a, 56), 170);
  }
  // White lights that stand and flicker over the lake, violet and green under them, silver falls from two bridges, and what crackles in the harbour and on the rivers.
  s.keep(108, 136, 1.3, PARK, (i) => (i % 3 ? K.snow(58) : K.palm(C.silver, 60)), (i) => 240 + 60 * (i % 2)); s.keep(108.6, 136, 1.1, PARK, (i) => K.peony(i % 2 ? C.violet : C.green, null, 34), (i) => 120 + 25 * (i % 3)); s.keep(109, 136, 1.4, HARBOUR, (i) => [K.crackle(C.red), K.crackle(C.lemon), K.palm(), K.ghost(C.blue, C.red, 60)][i % 4], (i) => 170 + 70 * (i % 2)); s.keep(112, 134, 3, PLAZA, K.cross(C.green, 44), 140);
  for (let t = 109; t < 136; t += 1.7) s.salvo(t, DECKS, K.fall()); s.keep(108.3, 137, 0.75, RIVERS, (i) => [K.snow(62), K.crackle(C.lemon, 60), K.ghost(C.violet, C.aqua, 66), K.palm(C.silver, 66)][i % 4], (i) => 190 + 45 * (i % 3)); for (let i = 0; i < 9; i++) great(109.5 + i * 3.1, i % 2 ? [C.white, C.violet] : [C.silver, C.green]);
  // The quiet: gold trees that hang down to the roofs, over the lake, then over a river, never one gone before the next has opened; small white lights go up the rivers one by one. The last three have a red heart.
  [LAKE[0], HUDSON[3], EAST[4], LAKE[1], HARBOUR[1], HUDSON[5], EAST[3], LAKE[2], HUDSON[2]].forEach((p, i) => { s.shoot(139.5 + i * 3.1, p, K.tree(null, i % 3 === 1 ? 135 : 165), 420 + 30 * (i % 3)); if (i % 2) s.shoot(140.6 + i * 3.1, HARBOUR[i % 5], K.tree(null, 120), 340); });
  s.run(141, HUDSON, 1.6, K.snow(46), 120); s.run(152, EAST, 1.6, K.snow(46), 120); [LAKE[0], HUDSON[4], EAST[5]].forEach((p, i) => s.shoot(168 + i * 0.7, p, K.tree(C.red, 170), 470));
  s.keep(170, 187, 1.5, SQUARE, K.comet(C.white, C.brocade), 80); s.run(173, RIVERS, 0.7, K.snow(62), (n) => 200 + 20 * (n % 3)); s.run(175, HARBOUR, 0.8, K.snow(62), 220); for (let i = 0; i < 5; i++) great(173.5 + i * 2.9, [C.amber, C.white]);
  // Uphill: faster, higher and wider with every step.
  for (let i = 0, t = 188; i < 16; i++) { const [a, b, m] = ACTS[i % 6], of = CHOIRS[i % 4], other = CHOIRS[(i + 2) % 4]; s.run(t, of, 0.1, (n) => (n % 2 ? K.peony(b, null, 38 + i) : i % 3 ? K.heart(a, m, 52 + 2 * i) : K.palm(b, 60 + i)), (n) => 140 + 9 * i + 45 * crest(n, i)); s.run(t + 0.9, other.filter((_, n) => n % 2 === i % 2), 0.1, K.dahlia(m, 44 + i), 150 + 8 * i); s.fan(t + 0.6, other[(i * 2) % other.length], 11, 60, i % 2 ? 119 : 299, K.comet(b, a), 120 + 5 * i, 0.035); if (i % 2) s.salvo(t + 1, SQUARE, K.mine(a, 32)); great(t + 1.3, [b, a], i); t += 3 - 0.09 * i; }
  // Everything, for thirty seconds: the floor burns white, the middle in all colours on both rivers and over the Park, and above it one great one after the other.
  for (let i = 0; i < 24; i++) {
    const t = 228 + i * 1.4, [a, b, m] = ACTS[i % 6];
    s.run(t, i % 2 ? PARK : HARBOUR, 0.03, (n) => (n % 2 ? K.heart(a, m, 54) : K.peony(b, null, 38)), (n) => 170 + 70 * crest(n, i)); s.run(t + 0.35, i % 2 ? HUDSON : EAST, 0.05, (n) => [K.heart(b, m, 60), K.palm(a, 66), K.peony(a, b, 50)][(n + i) % 3], (n) => 190 + 70 * crest(n, i)); s.salvo(t + 0.5, i % 2 ? MEADOW : PLAZA, K.mine(m, 48)); s.salvo(t + 0.7, i % 2 ? EAST : HUDSON, K.mine(C.white, 56)); s.fan(t + 0.7, SQUARE[i % 4], 7, 46, i % 2 ? 29 : 209, K.comet(C.white), 90, 0);
    great(t + 0.9, [a, b], 10);
  }
  // The last chord: a second of nothing, then all the metals from river to river, and the trees that stay.
  s.salvo(263, [...SQUARE, ...RIVERS], K.mine(C.white, 50)); s.run(263.5, [...HUDSON, ...PARK, ...EAST, ...HARBOUR], 0.02, (n) => [K.heart(C.white, C.red, 62), K.heart(C.white, C.blue, 62), K.crown(84, C.red)][n % 3], (n) => 190 + 60 * crest(n, 1)); s.salvo(264.3, [LAKE[0], HARBOUR[1]], K.giant(C.red, null, 200), 480); s.salvo(264.6, [HUDSON[3], EAST[4]], K.giant(C.white, null, 190), 470); s.salvo(265.4, [LAKE[1], LAKE[2], HUDSON[5], EAST[5], HARBOUR[0]], K.tree(C.white, 180), 460);
  return s.done();
}
