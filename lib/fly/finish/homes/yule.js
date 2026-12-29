import { hash } from '../land/streets.js';
import { XMAS } from './row.js';

/**
 * Christmas in a suburb as one sees it from above (FINISH_XMAS): neighbours do it together. A suburb is made of blocks, patches some 150 m
 * wide with both sides of their streets, and each has its own way: in one nearly every home hangs the same colours and the trees along the
 * kerb are wound with them, in the next everybody does as he likes, another stays nearly dark. A block is known by its place on the
 * map alone, so the far homes of the map and the near ones of the photograph agree. At dusk the lights come on home by home, those of a
 * block close together, and late in the evening some go out. Pure: for the workers, the shaders and the layer.
 */
const N = 2 ** 14, EQUATOR = 2 * Math.PI * 6378137, RAD = Math.PI / 180;
/** Blocks a side of a z14 tile; how far their middles stray; metres from a front to the middle of its street. */
const CELLS = 12, LOOSE = 0.7, KERB_M = 9;
/** Where every other home hangs up lights: how many blocks have which way (up to), and how many of their homes take part. */
const WAYS = [{ to: 0.22, lit: 0.93, one: true }, { to: 0.55, lit: 0.7 }, { to: 0.85, lit: 0.38 }, { to: 1, lit: 0.08 }], DARK = WAYS[3];
/** Colours of a block that does it in one way: [up to, as in BULBS of house-shader.js]. Every other home of a suburb is warm white anyway, and among them a warm block is not seen from above. */
const ONE = [[0.24, 0], [0.46, 4], [0.66, 1], [0.8, 2], [0.91, 3], [1, 5]], at = (list, v) => list.find(([to]) => v < to)[1];
/** What every home of such a block takes over from what it would do alone. */
const OWN = XMAS.porch | XMAS.shrubs | XMAS.tree | XMAS.figures;
/** In the byte of the colours: a slow wave of light runs down this street. */
export const WAVE = 128;

const blocks = new Map();
/** The block of a place, X, Y in tiles of the map: { one, lit: share of its homes, set: its colours, ridge, icicles, trees, when 0..1, wave }. share: of the homes of that part of the world (festive() in styles.js). */
export function blockAt(X, Y, share) {
  const x = X * CELLS, y = Y * CELLS, i0 = Math.floor(x), j0 = Math.floor(y); let i = i0, j = j0, best = Infinity;
  for (let b = j0 - 1; b <= j0 + 1; b++) for (let a = i0 - 1; a <= i0 + 1; a++) { const d = (a + 0.5 + LOOSE * (hash(a, b, 401) - 0.5) - x) ** 2 + (b + 0.5 + LOOSE * (hash(a, b, 402) - 0.5) - y) ** 2; if (d < best) { best = d; i = a; j = b; } }
  const key = `${i}/${j}`; let b = blocks.get(key); if (b) return b;
  const r = (n) => hash(i, j, n + 410), way = r(0) < share / 0.5 ? WAYS.find((w) => r(1) < w.to) : DARK, one = !!way.one, set = one ? at(ONE, r(2)) : 0;
  b = { id: key, one, lit: way.lit, set, ridge: one && r(3) < 0.35, icicles: one && (set === 0 || set === 4) && r(4) < 0.35, trees: one && r(5) < 0.85, when: r(6), wave: one && r(7) < 0.11 };
  if (blocks.size > 9000) blocks.clear(); blocks.set(key, b); return b;
}

/** When the lights of a home come on, 0..15: a block that does it in one way within minutes, others as they come home. dice: the home's own. */
const whenOf = (b, dice) => Math.min(15, Math.floor(16 * (b.one ? 0.86 * b.when + 0.14 * dice : 0.35 * b.when + 0.65 * dice)));

/** What a home of layOut() has up: { block, bits: XMAS, lights: colours + 8 * scene + WAVE, when }. r: its dice, place: { lat, x, y: its tile }, alone(): [XMAS, colours + 8 * scene] as it would do it by itself. */
export function yuleOf(h, r, share, { lat, x, y }, alone) {
  const side = (EQUATOR / N) * Math.cos(lat * RAD), out = h.D / 2 + KERB_M, block = blockAt(x + (h.x + h.fx * out) / side, y + (h.y + h.fy * out) / side, share), when = whenOf(block, r(57));
  if (r(51) >= block.lit) return { block, bits: 0, lights: 0, when };
  const [up, lights] = alone(); if (!block.one) return { block, bits: up, lights, when };
  return { block, bits: XMAS.eaves | XMAS.gables | (block.ridge ? XMAS.ridge : 0) | (block.icicles ? XMAS.icicles : 0) | (up & OWN), lights: (lights & 120) | block.set | (block.wave ? WAVE : 0), when };
}
/** The dice of a wound tree with the time its lights come on: when + 16 where the wave runs + the dice. block: null for the lights of a town, which come on first. */
export const treeDice = (dice, block, own = 0) => Math.min(0.999, dice) + (block ? whenOf(block, own) + (block.wave ? 16 : 0) : 0);

/** How far the dusk has come in which the lights come on, 0..1: from a sun just under the horizon to one four degrees under it, some 25 minutes in Ohio. up: the sine of the sun's height. */
const FROM = Math.sin(0.4 * RAD), TO = Math.sin(-4.4 * RAD);
export const duskOf = (up) => Math.min(1, Math.max(0, (FROM - up) / (FROM - TO)));
/** Share of the lights that burn, by the hour of the sun: from half past ten on some go out, more than half burn until morning. */
export const LATE = [[0, 0.76], [1, 0.58], [10, 0.58], [11, 1.01], [22.5, 1.01], [24, 0.76]];

export const YULE_GLSL = /* glsl */ `
uniform vec4 uHomeYule; // how far the dusk has come in which the lights come on, share of them that burns so late, how bright they are against this sky, seconds
/** A number of the home's own, the same near and far: its seed as far-rows.js keeps it. */
float yuleOwn(float seed) { return fract(floor(seed * 4096.) / 4096. * 53.); }
/** Do its lights burn? when: 0..15. Nought or one, and some seconds between. */
float yuleOn(float when, float own) { float at = (when + own) / 16. * .99; return smoothstep(at, at + .004, uHomeYule.x) * smoothstep(0., .0006, uHomeYule.y - fract(own * 7.31 + when * .381)); }
/** A wave of light down the street, seven seconds from crest to crest. uv: place in the tile, over whose edge it goes on. */
float yuleWave(vec2 uv) { return .28 + .72 * pow(.5 + .5 * sin(6.2831853 * (uv.x * 13. + uv.y * 9. - uHomeYule.w * .1433333)), 2.); }`;
