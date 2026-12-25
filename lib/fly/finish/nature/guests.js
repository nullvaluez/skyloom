/**
 * NATURE: trees that somebody else places, in gardens, along streets, on a
 * golf course. They join the forest: the same models, light, season and draws.
 *
 *   runtime.forest.plant(key, { x, y }, trees)   x, y: the z14 web map tile they stand in
 *   runtime.forest.remove(key)
 *
 * trees: Float32Array, six numbers a tree: place in the tile (0 to 1 east, 0 to
 * 1 south), form (FORM.maple, FORM.hedge, ...), crown radius and height in true
 * metres, heading in turns. Planting again under a key replaces what stood there.
 * They grow in like the rest; their roofs, walls and roads are the caller's care.
 */
import { CELLS, nearLists } from './near-list.js';
import { factsOf, placeOf } from '../atlas/index.js';
import { TREES } from '../atlas/trees.js';
import { FORMS, SCRUB, SHRUB, TREE_FORMS, mixOf } from './species.js';

const RADIUS_STEP = 0.12, HEIGHT_STEP = 0.25, ROW_W = 2048;
/** Numbers of the forms by name, with dashes as in tree-forms.js: FORM['stone-pine']. */
export const FORM = Object.freeze(Object.fromEntries(FORMS.slice(0, TREE_FORMS).map((f, i) => [f.name, i])));
const YARD = 1;

/** What people plant round their houses and along their streets there (../atlas/trees.js), or null where climate decides. k 0..1: { name, r, h } in metres, full grown. */
export function gardenOf(lat, lon) {
  const { town } = factsOf(TREES, placeOf(lat, lon)); if (!town) return null;
  const list = mixOf(town).filter(([f]) => f !== SHRUB && f !== SCRUB), all = list.reduce((s, q) => s + q[1], 0);
  return (k) => { let left = k * all; const [f, , size, width] = list.find((q) => (left -= q[1]) < 0) ?? list[0]; return { name: FORMS[f].name, r: FORMS[f].r * size * width, h: FORMS[f].h * size }; };
}

/** The rows, blocks and near lists of worker/wild-forest.js for a list of trees. */
export function encodeTrees(list, blocksWide) {
  const n = Math.floor(list.length / 6), B = blocksWide, block = (i) => Math.min(B - 1, Math.floor(list[i * 6 + 1] * B)) * B + Math.min(B - 1, Math.floor(list[i * 6] * B));
  const rnd = (i, k) => { let h = Math.imul(i + 1, 0x9E3779B1) ^ Math.imul(k + 7, 0x85EBCA77); h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D); h ^= h >>> 12; return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => block(a) - block(b) || rnd(a, 1) - rnd(b, 1));
  const rows = new Uint32Array(Math.ceil(n / ROW_W) * ROW_W * 4), blocks = new Uint32Array(B * B * 2), forms = new Array(FORMS.length).fill(0);
  for (const i of order) blocks[block(i) * 2 + 1]++;
  for (let b = 0, at = 0; b < B * B; b++) { blocks[b * 2] = at; at += blocks[b * 2 + 1]; }
  order.forEach((i, at) => {
    const o = at * 4, [u, v, form, r, h, turn] = list.subarray(i * 6, i * 6 + 6), b = block(i), rank = (at - blocks[b * 2] + 0.5) / blocks[b * 2 + 1], byte = (x) => Math.max(0, Math.min(255, Math.round(x)));
    const cell = Math.min(CELLS - 1, Math.floor(v * CELLS)) * CELLS + Math.min(CELLS - 1, Math.floor(u * CELLS));
    rows[o] = (Math.min(65535, Math.max(0, u * 65536)) | Math.min(65535, Math.max(0, v * 65536)) << 16) >>> 0;
    rows[o + 1] = (byte(r / RADIUS_STEP) | byte(h / HEIGHT_STEP) << 8 | form << 16 | byte(rnd(i, 2) * 255) << 24) >>> 0;
    rows[o + 2] = (Math.min(65535, Math.floor(rank * 65536)) | byte(rnd(i, 3) * 255) << 24) >>> 0;
    rows[o + 3] = (cell | byte((((turn % 1) + 1) % 1) * 255) << 8 | YARD << 16) >>> 0;
    forms[form]++;
  });
  return { rows, blocks, ...nearLists(rows, n), stats: { trees: n, forms } };
}
