/**
 * ONE WORLD GROUND: the DEM the ground grid is built from (worker-safe, pure).
 *
 * Source: Esri World Elevation Terrain3D LERC, the same tiles the previous
 * world meshes with Martini. A tile is 257 x 257 float samples; sample 256 of
 * tile x is sample 0 of tile x+1 (measured: 0.17 m apart, LERC tolerance), so
 * the samples of one level form one global lattice of 256 * 2^L + 1 points per
 * side. A sample on a shared edge is always read from the tile to its east /
 * south (`tile = floor(g / 256)`), so two terrain tiles that share an edge read
 * the very same numbers there.
 *
 * Over open ocean Terrain3D answers a 70-byte constant-zero tile and lakes are
 * flat at their surface (measured over New York harbour, Lake Tahoe and Death
 * Valley), so the grid needs no water clamp.
 *
 * No DOM and no three. `fetchBytes(url)` is injected (the worker passes a
 * cached fetch, a node gate passes a fixture), so a node gate runs the same
 * code the worker runs.
 */
import LercModule from 'lerc';
import { GROUND } from './config.js';

const Lerc = LercModule && typeof LercModule.decode === 'function' ? LercModule : LercModule?.default;

/** Samples per DEM tile side minus one: the lattice step between tile origins. */
export const DEM_SPAN = 256;

/**
 * Decode one LERC blob into { n, h } (n = samples per side, h row-major from
 * the north-west corner). Invalid samples (LERC no-data, non-finite, the
 * provider's -3.4e38 fill) are filled from the nearest valid sample on their
 * row, then column; a blob with no valid sample decodes to null.
 */
export function decodeDem(buf) {
  if (!buf || !(buf.byteLength > 0)) return null;
  const d = Lerc.decode(buf instanceof ArrayBuffer ? buf : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const n = d.width;
  if (!n || d.height !== n) return null;
  const src = d.pixels[0];
  const mask = d.maskData || null;
  const h = new Float32Array(n * n);
  let bad = 0;
  const invalid = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const v = src[i];
    if ((mask && !mask[i]) || !(v > -12000 && v < 9000)) {
      invalid[i] = 1;
      bad++;
    } else h[i] = v;
  }
  if (bad === n * n) return null;
  if (bad) fillInvalid(h, invalid, n);
  return { n, h };
}

/** Fill invalid samples from the nearest valid one on their row, then whole rows from the nearest filled row. */
export function fillInvalid(h, invalid, n) {
  const rowOk = new Uint8Array(n);
  for (let y = 0; y < n; y++) {
    const o = y * n;
    let prev = -1;
    for (let x = 0; x <= n; x++) {
      if (x < n && invalid[o + x]) continue;
      // [prev+1, x-1] is an invalid run between valid samples prev and x (either may be absent)
      for (let k = prev + 1; k < x; k++) {
        const useNext = prev < 0 || (x < n && x - k < k - prev);
        if (prev < 0 && x >= n) break;
        h[o + k] = useNext ? h[o + x] : h[o + prev];
      }
      if (x < n) {
        rowOk[y] = 1;
        prev = x;
      }
    }
  }
  for (let y = 0; y < n; y++) {
    if (rowOk[y]) continue;
    let best = -1;
    for (let d = 1; d < n && best < 0; d++) {
      if (y - d >= 0 && rowOk[y - d]) best = y - d;
      else if (y + d < n && rowOk[y + d]) best = y + d;
    }
    if (best >= 0) h.copyWithin(y * n, best * n, best * n + n);
  }
}

/** The DEM tile URL. */
export function demUrl(z, x, y, template = GROUND.dem.url) {
  return template.replace('{z}', z).replace('{x}', x).replace('{y}', y);
}

/**
 * A per-worker store of decoded DEM tiles (an LRU of promises, so concurrent
 * builds share one fetch).
 *   get(z, x, y) -> Promise<{ n, h } | null>     (x wraps; y outside the world -> null)
 */
export function createDemStore({ fetchBytes, template = GROUND.dem.url, lru = GROUND.dem.lru } = {}) {
  if (typeof fetchBytes !== 'function') throw new Error('dem: fetchBytes is required');
  const tiles = new Map();
  const stats = { fetched: 0, hits: 0, failed: 0, empty: 0 };
  function get(z, x, y) {
    const size = 2 ** z;
    if (y < 0 || y >= size) return Promise.resolve(null);
    const xx = ((x % size) + size) % size;
    const key = `${z}/${xx}/${y}`;
    const hit = tiles.get(key);
    if (hit) {
      stats.hits++;
      tiles.delete(key);
      tiles.set(key, hit);
      return hit;
    }
    stats.fetched++;
    const p = Promise.resolve()
      .then(() => fetchBytes(demUrl(z, xx, y, template)))
      .then((buf) => {
        const t = buf ? decodeDem(buf) : null;
        if (!t) stats.empty++;
        return t;
      })
      .catch(() => {
        stats.failed++;
        tiles.delete(key); // a transport failure is retried by the next request
        return null;
      });
    tiles.set(key, p);
    while (tiles.size > lru) tiles.delete(tiles.keys().next().value);
    return p;
  }
  return { get, stats: () => ({ ...stats, resident: tiles.size }) };
}

/**
 * The DEM level a terrain tile of zoom z with `cells` grid cells is built
 * from: the level whose sample spacing equals the grid spacing (256 samples
 * per DEM tile, so 2 levels up for 64 cells, 3 for 32), within [minZ, maxZ].
 */
export function demLevelFor(z, cells) {
  const up = Math.round(Math.log2(DEM_SPAN / cells));
  return Math.max(GROUND.dem.minZ, Math.min(GROUND.dem.maxZ, z - up));
}

/**
 * Load every DEM tile of level L that a lattice window touches and return a
 * synchronous sampler over the window. The window is in lattice samples of
 * level L: [gx0, gx1] x [gy0, gy1] (inclusive, fractional allowed).
 *
 * Returns null when the tile at the window's centre has no data (the caller
 * retries one level up). A missing neighbour is replaced by edge-replicating
 * the nearest loaded sample, so only the one-sample pad (normals) can be
 * affected by a missing neighbour.
 */
export async function demWindow(store, L, gx0, gy0, gx1, gy1) {
  const tx0 = Math.floor(gx0 / DEM_SPAN), tx1 = Math.floor(gx1 / DEM_SPAN);
  const ty0 = Math.floor(gy0 / DEM_SPAN), ty1 = Math.floor(gy1 / DEM_SPAN);
  const cols = tx1 - tx0 + 1, rows = ty1 - ty0 + 1;
  const loads = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) loads.push(store.get(L, tx, ty));
  const got = await Promise.all(loads);
  const cx = Math.floor((gx0 + gx1) / 2 / DEM_SPAN) - tx0, cy = Math.floor((gy0 + gy1) / 2 / DEM_SPAN) - ty0;
  if (!got[Math.max(0, Math.min(rows - 1, cy)) * cols + Math.max(0, Math.min(cols - 1, cx))]) return null;
  const n = DEM_SPAN + 1;
  const worldMax = DEM_SPAN * 2 ** L;
  const at = (gx, gy) => {
    // y clamps to the world; x is periodic in the store.
    gy = gy < 0 ? 0 : gy > worldMax ? worldMax : gy;
    let tx = Math.floor(gx / DEM_SPAN), ty = Math.floor(gy / DEM_SPAN);
    if (ty * DEM_SPAN === worldMax) ty -= 1; // the south pole edge: last tile's row 256
    let lx = gx - tx * DEM_SPAN, ly = gy - ty * DEM_SPAN;
    let ix = tx - tx0, iy = ty - ty0;
    // Outside the loaded window: clamp to it (edge-replicate).
    if (ix < 0) { ix = 0; lx = 0; } else if (ix >= cols) { ix = cols - 1; lx = DEM_SPAN; }
    if (iy < 0) { iy = 0; ly = 0; } else if (iy >= rows) { iy = rows - 1; ly = DEM_SPAN; }
    let t = got[iy * cols + ix];
    if (!t) {
      // A missing neighbour: read the nearest sample of the centre tile instead.
      const c = got[Math.max(0, Math.min(rows - 1, cy)) * cols + Math.max(0, Math.min(cols - 1, cx))];
      const ox = (tx0 + cx) * DEM_SPAN, oy = (ty0 + cy) * DEM_SPAN;
      lx = Math.max(0, Math.min(DEM_SPAN, gx - ox));
      ly = Math.max(0, Math.min(DEM_SPAN, gy - oy));
      t = c;
    }
    return t.h[ly * n + lx];
  };
  /** Bilinear at a fractional lattice position (exact at integer positions). */
  const sample = (gx, gy) => {
    const x0 = Math.floor(gx), y0 = Math.floor(gy);
    const fx = gx - x0, fy = gy - y0;
    const a = at(x0, y0);
    if (fx === 0 && fy === 0) return a;
    const b = fx ? at(x0 + 1, y0) : a, c = fy ? at(x0, y0 + 1) : a, d = fx && fy ? at(x0 + 1, y0 + 1) : fx ? b : c;
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  };
  return { sample, level: L };
}
