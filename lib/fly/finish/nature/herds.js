/**
 * NATURE, in the vector worker: cattle on pasture. A cow is planted like a
 * bush and drawn with the trees, so a herd costs a few triangles and no draw
 * of its own. They stay in when snow lies (tree-material.js).
 */
import { COW } from './species.js';
import { hash2, hashU } from '../../toy-world/worker/ground-canopy.js';

const CELL = 310; // metres: at most one herd in each
const gauss = (s, k) => { const a = Math.sqrt(-2 * Math.log(1 - 0.999 * hash2(s, k))), b = 6.28318 * hash2(s, k + 1); return [a * Math.cos(b), a * Math.sin(b)]; };

/** open(x, y): is this grass that nobody mows, away from roads and walls (true metres from the tile's corner)? mx0, mz0: that corner in true metres of the world. */
export function herds(mx0, mz0, trueSpan, open) {
  const out = [];
  for (let j = Math.floor(mz0 / CELL); j * CELL < mz0 + trueSpan; j++) for (let i = Math.floor(mx0 / CELL); i * CELL < mx0 + trueSpan; i++) {
    const g = hashU(i, j ^ 0x3c0f), x = (i + 0.2 + 0.6 * hash2(g, 2)) * CELL - mx0, y = (j + 0.2 + 0.6 * hash2(g, 3)) * CELL - mz0;
    if (hash2(g, 1) > 0.24 || x < 0 || y < 0 || x >= trueSpan || y >= trueSpan) continue;
    if (![[0, 0], [45, 0], [-45, 0], [0, 45], [0, -45]].every(([a, b]) => open(x + a, y + b))) continue;
    const n = 7 + Math.floor(26 * hash2(g, 4) ** 1.4), wide = 13 + 20 * hash2(g, 5), turn = hash2(g, 6), coat = hash2(g, 7);
    for (let k = 0; k < n; k++) {
      const s = hashU(g, k + 1), [a, b] = gauss(s, 3), px = x + a * wide, py = y + b * wide;
      if (px < 0 || py < 0 || px >= trueSpan || py >= trueSpan || !open(px, py)) continue;
      const size = hash2(s, 7) < 0.16 ? 0.62 : 0.92 + 0.16 * hash2(s, 8); // some are calves
      out.push({ u: px / trueSpan, v: py / trueSpan, form: COW, size, turn: turn + (hash2(s, 9) - 0.5) * 0.55, coat, s });
    }
  }
  return out;
}
