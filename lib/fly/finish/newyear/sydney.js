import { KIND as K, Score, around } from './score.js';
import { SALT as C } from './shells.js';

/**
 * Sydney: the bridge itself burns. Comets and mines from the top of its arch, a curtain from its deck into the water, and
 * barges to either side of it. A stroke, a dance in pairs, the curtain, a minute in which one gold tree after the other hangs
 * over a dark harbour, and then everything.
 */
export const MIDDLE = [-33.852284, 151.210676], ALONG = 27.45; // of the arch; where it runs to, compass
const at = around(MIDDLE), run = (ALONG * Math.PI) / 180, on = (u, up, v = 0) => [u * Math.sin(run) + v * Math.cos(run), up, u * Math.cos(run) - v * Math.sin(run)];
const span = (n, half) => Array.from({ length: n }, (_, i) => (n > 1 ? (2 * i) / (n - 1) - 1 : 0) * half);
const ARCH = span(25, 245).map((u) => on(u, 134 - 76 * (u / 251) ** 2 + 2)), FEET = [-268, 268].flatMap((u) => [on(u, 89, -17), on(u, 89, 17)]);
const DECK = [-26, 26].flatMap((v) => span(46, 236).map((u) => on(u, 50, v)));
const EAST = [at(-33.8530, 151.2190), at(-33.8545, 151.2255), at(-33.8575, 151.2330), at(-33.8600, 151.2420)], WEST = [at(-33.8500, 151.2030), at(-33.8480, 151.1960), at(-33.8505, 151.1890)], WATER = [...WEST.slice().reverse(), ...EAST];
const ROOFS = [at(-33.8640, 151.2085, 210), at(-33.8655, 151.2105, 230), at(-33.8622, 151.2112, 180)], SAILS = [at(-33.8566, 151.2150, 62)];
const MID = ARCH[12], outward = ARCH.map((p, i) => [Math.abs(i - 12), p]).sort((a, b) => a[0] - b[0]), across = ALONG;

export function sydney() {
  const s = new Score(2027, 1.2, 3), beat = 0.5;
  // The stroke of twelve.
  s.salvo(0.05, ARCH, K.mine(C.silver, 52)); s.salvo(1.3, ARCH, K.comet(C.white), 120, 0); s.run(1.9, WATER, 0.05, (i) => K.crown(i % 3 === 1 ? 104 : 66, i % 2 ? C.red : C.blue), (i) => (i % 3 === 1 ? 300 : 190)); s.run(3.4, WATER, 0.05, (i) => (i % 2 ? K.ghost(C.blue, C.pink, 64) : K.heart(C.white, C.red, 48)), (i) => 140 + 50 * (i % 3)); s.salvo(3.6, ROOFS, K.chrys(C.red), 150);
  for (let i = 0; i < 4; i++) for (const [n, p] of outward) s.shoot(5 + i * 3 + n * 0.09, p, K.comet(i % 2 ? C.brocade : C.red), 95, 0.35, p === MID ? 0 : 0);
  s.run(6, WATER, 0.28, K.peony(C.red, C.silver, 66), 210); s.run(9, WATER.slice().reverse(), 0.28, K.peony(C.silver, C.red, 66), 210); s.salvo(12, WATER, K.ghost(C.green, C.aqua), 200); s.run(14.5, WATER, 0.1, (i) => K.crown(i % 2 ? 58 : 96, [C.green, C.violet, C.red][i % 3]), (i) => (i % 2 ? 160 : 290)); s.salvo(15, FEET, K.mine(C.brocade, 50));
  // Pairs, west and east by turns, and fans over the arch on every second bar.
  const PAIRS = [[C.blue, C.brocade], [C.red, C.white], [C.green, C.violet], [C.amber, C.blue], [C.pink, C.silver], [C.aqua, C.gold]];
  for (let bar = 0; bar < 28; bar++) {
    const t = 20 + bar * 4 * beat, [a, b] = PAIRS[Math.floor(bar / 4) % PAIRS.length], side = bar % 2 ? EAST : WEST;
    s.run(t, side, beat / 2, (i) => (i % 2 ? K.peony(b, null, 54) : K.peony(a, b, 62)), (i) => 160 + 35 * i);
    s.run(t + 2 * beat, bar % 2 ? WEST : EAST, beat / 2, (i) => ((i + bar) % 3 ? K.dahlia(b, 58) : K.chrys(a, null, 56)), (i) => 230 - 30 * i);
    if (bar % 2) s.fan(t + beat, MID, 9, 58, across, K.comet(a), 130, 0.05); else s.salvo(t + beat, FEET, K.mine(b, 40));
    if (bar % 4 === 2) s.shoot(t + 3 * beat, [EAST[0], WEST[0], EAST[2], WEST[1]][(bar >> 2) % 4], bar % 8 === 2 ? K.giant(a, null, 135) : K.ghost(a, b, 112), 330);
    if (bar % 4 === 3) { s.salvo(t + 2 * beat, [ARCH[4], ARCH[8], ARCH[16], ARCH[20]], K.ring(a), 90); s.salvo(t + 3 * beat, ROOFS, K.cross(b), 130); }
  }
  // Rings and crossettes, then the arch lights up from end to end, there and back.
  for (let i = 0; i < 6; i++) s.run(77 + i * 4, i % 2 ? ARCH : ARCH.slice().reverse(), 0.07, i % 3 ? K.comet(PAIRS[i][0]) : K.mine(PAIRS[i][0], 40), 100, 0.12, i % 2 ? across : across + 180);
  s.keep(77, 104, 0.9, WATER, (i) => [K.cross(C.brocade), K.ring(C.aqua), K.dahlia(C.pink), K.palm()][i % 4], (i) => 170 + 60 * (i % 2));
  // The curtain: silver from the whole deck into the water, gold above it.
  for (let t = 106; t < 150; t += 3) s.salvo(t, DECK, K.fall(t < 139 ? C.silver : C.brocade), 0, 0);
  s.keep(110, 150, 2.6, WATER, K.willow(62), 240); s.keep(122, 148, 3.1, ROOFS, K.snow(), 150);
  // The quiet: one tree of gold after the other over a dark harbour.
  [[158, EAST[0]], [162.5, WEST[1]], [167, EAST[2]], [171, WEST[0]], [176, EAST[1]], [180.5, WEST[2]], [185, EAST[3]], [189, EAST[0]], [189.4, WEST[0]]].forEach(([t, p], i) => s.shoot(t, p, K.tree(i > 6 ? C.red : null, i % 3 === 1 ? 100 : 140), 310 + 14 * i));
  s.salvo(196, SAILS, K.mine(C.silver, 34)); s.keep(196, 212, 1.6, [...SAILS, ...FEET], K.comet(C.white, C.blue), 120);
  s.run(204, WATER, 0.9, K.snow(66), 250);
  // Uphill: the same run over the arch, faster every time, and higher each layer.
  for (let i = 0, t = 214; i < 14; i++) { const step = 0.075 - 0.0035 * i; s.run(t, i % 2 ? ARCH : ARCH.slice().reverse(), step, K.comet(PAIRS[i % 6][i % 2]), 90 + 5 * i, 0.2, i % 2 ? across : across + 180); s.salvo(t + 25 * step, i % 2 ? EAST : WEST, i % 3 ? K.crackle(PAIRS[i % 6][0]) : K.palm(), 150 + 8 * i); t += 25 * step + 2.6 - 0.09 * i; }
  for (let bar = 0; bar < 30; bar++) { const t = 268 + bar * 2, a = PAIRS[bar % 6][0], b = PAIRS[bar % 6][1]; s.run(t, bar % 2 ? EAST : WEST, 0.05, (i) => [K.chrys(a, null, 58 + bar / 2), K.ghost(b, a, 74 + bar / 2), K.heart(a, b, 44)][(i + bar) % 3], (i) => 170 + ((i + bar) % 3) * 55); s.run(t + 0.5, FEET, 0.12, K.mine(b, 46)); if (bar % 3 === 0) s.fan(t + 1, MID, 13, 66, across, K.comet(b), 140, 0.03); if (bar % 4 === 1) s.salvo(t + 1.2, ROOFS, K.peony(a, b, 52), 160); }
  // Everything.
  for (let i = 0; i < 26; i++) { const t = 330 + i * 1.5; const [a, b] = PAIRS[i % 6]; s.run(t, i % 2 ? WATER : [...FEET, ...ROOFS], 0.03, (n) => (i % 2 ? [K.crown(72, a), K.ghost(a, b, 66), K.heart(b, C.white, 46)][n % 3] : K.peony(n % 2 ? a : C.silver, b, 54)), (n) => (i % 2 ? 170 + 60 * ((n + i) % 3) : 140)); if (i % 3 === 0) s.shoot(t + 0.8, WATER[(i * 2) % 7], K.giant(a, null, 150), 370); s.run(t + 0.2, ARCH, 0.02, i % 2 ? K.mine(C.silver, 48) : K.comet(C.brocade), 120, 0.25, i % 4 < 2 ? across : across + 180); }
  for (let t = 345; t < 372; t += 3) s.salvo(t, DECK, K.fall(C.brocade), 0, 0);
  s.run(371, WATER, 0.03, (i) => K.crown(i % 2 ? 112 : 84, i % 2 ? C.red : C.white), (i) => (i % 2 ? 350 : 220)); s.salvo(371.7, WATER, K.heart(C.white, C.blue, 60), 190); s.salvo(372, [EAST[1], WEST[0]], K.giant(C.red, null, 175), 420); s.salvo(372.4, [...ROOFS, ...FEET], K.willow(80), 240); s.salvo(373, ARCH, K.mine(C.white, 60)); s.salvo(374, WATER, K.tree(C.red, 150), 380);
  return s.done();
}
