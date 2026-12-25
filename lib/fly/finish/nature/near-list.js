/**
 * NATURE: the single trees of a tile by near cell and form, for the models
 * close to the eye (tree-draw.js). Made by the worker that planted them.
 */
import { TREE_FORMS } from './species.js';

/** Near cells along one side of a z14 tile: about 125 m each. */
export const CELLS = 16;

/**
 * rows: the first `n` tree rows (layout in toy-world/worker/wild-forest.js).
 * Cell c, form f holds nearIds[nearAt[c * TREE_FORMS + f] .. next]. nearSpot
 * repeats what the choice of a level asks of a tree: 12 bits east, 12 bits
 * south over the tile, 8 bits its own number.
 */
export function nearLists(rows, n) {
  const nearAt = new Uint32Array(CELLS * CELLS * TREE_FORMS + 1), nearIds = new Float32Array(n), nearSpot = new Uint32Array(n);
  const slot = (i) => (rows[i * 4 + 3] & 255) * TREE_FORMS + (rows[i * 4 + 1] >>> 16 & 255);
  for (let i = 0; i < n; i++) nearAt[slot(i) + 1]++;
  for (let i = 1; i < nearAt.length; i++) nearAt[i] += nearAt[i - 1];
  const next = nearAt.slice();
  for (let i = 0; i < n; i++) { const o = i * 4, q = next[slot(i)]++; nearIds[q] = i; nearSpot[q] = ((rows[o] & 65535) >>> 4 << 20 | rows[o] >>> 20 << 8 | rows[o + 1] >>> 24) >>> 0; }
  return { nearIds, nearAt, nearSpot };
}
