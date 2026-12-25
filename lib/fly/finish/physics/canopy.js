/**
 * How high the trees stand: the tallest crown in every seven metres of a forest tile, read once from the rows the forest
 * is drawn from (../../wild/forest-engine.js). For wings that fly too low, and for who warns them.
 */
const WORLD = 2 * Math.PI * 6378137;
const ZOOM = 14; // of the tiles with single trees
const N = 256; // cells across a tile
const METRE = 0.25; // a step of height, and .12 one of radius, as the rows have them
const LOW = 3; // m: hedges and cattle are not in the way

/** span: true metres a tile is wide. */
export function treeTops(rows, count, span) {
  const tops = new Uint8Array(N * N);
  const cell = N / 65536;
  for (let o = 0; o < count * 4; o += 4) {
    const body = rows[o + 1];
    const high = (body >>> 8) & 255;
    if (high * METRE < LOW) continue;
    const u = (rows[o] & 65535) * cell;
    const v = (rows[o] >>> 16) * cell;
    const r = ((body & 255) * 0.12 * N) / span;
    const x1 = Math.min(N - 1, Math.floor(u + r));
    const y1 = Math.min(N - 1, Math.floor(v + r));
    for (let y = Math.max(0, Math.floor(v - r)); y <= y1; y++) for (let x = Math.max(0, Math.floor(u - r)); x <= x1; x++) if (tops[y * N + x] < high) tops[y * N + x] = high;
  }
  return tops;
}

/** tiles: runtime.forest.tiles, the resident ones by key: { ring, x, y, tops, birth }. */
export function createCanopy({ runtime }) {
  let tx = NaN;
  let ty = NaN;
  let looks = 0;
  const here = [];
  return {
    /** m the tallest tree at a scene position stands over its ground, 0 without one. */
    topAt(x, z) {
      const tiles = runtime.forest?.tiles;
      if (!tiles?.size) return 0;
      const u = (x / WORLD + 0.5) * 2 ** ZOOM;
      const v = (z / WORLD + 0.5) * 2 ** ZOOM;
      const [i, j] = [Math.floor(u), Math.floor(v)];
      if (i !== tx || j !== ty || ++looks > 200) { // a tile that has come since
        tx = i;
        ty = j;
        looks = here.length = 0;
        for (const t of tiles.values()) if (t.tops && t.x === i && t.y === j) here.push(t);
      }
      const at = Math.floor((v - j) * N) * N + Math.floor((u - i) * N);
      let top = 0;
      for (const t of here) top = Math.max(top, t.tops[at] * METRE * t.birth);
      return top;
    },
  };
}
