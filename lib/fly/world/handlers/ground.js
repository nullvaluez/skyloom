/**
 * ONE WORLD: the world worker's 'ground-*' job kinds (lib/fly/world/world.worker.js).
 * Owned by the ground stream. Each entry is `kind: async (payload) => result` or
 * `=> ({ result, transfer })`. Nothing here may read a flag block or a pin.
 *
 *   'ground-grid'  payload { z, x, y, cells, dem: { url, cacheName, timeoutMs } }
 *                  -> { z, x, y, cells, level, position, normal, uv, index,
 *                       surfaceMinZ, surfaceMaxZ, skirtM, heights }   (buffers transferred)
 *                  The regular ground grid of one terrain tile (lib/fly/ground/grid.js).
 *                  `level` is -1 for a flat tile (coarser than GROUND.grid.minZ);
 *                  `position` is null when the DEM has no data at any level.
 *
 *   'ground-mask'  payload { z, x, y, size, vector: { tileJson, cacheName, timeoutMs }, dem }
 *                  -> { z, x, y, size, rgba: Uint8Array(size*size*4), stats }   (rgba transferred)
 *                  The tile's ground mask (lib/fly/ground/mask.js).
 */
import { GROUND } from '../../ground/config.js';
import { createDemStore } from '../../ground/dem.js';
import { gridHeights, buildGridGeometry, gridHeightAt } from '../../ground/grid.js';
import { fetchBytesCached } from '../../ground/fetch.js';
import { buildTileMask } from '../../ground/mask.js';

// One DEM store per worker and template (decoded tiles shared by every grid this worker builds).
const demStores = new Map();
export function workerDemStore(dem) {
  const url = dem?.url || GROUND.dem.url;
  let s = demStores.get(url);
  if (!s) {
    const cacheName = dem?.cacheName ?? GROUND.dem.cacheName;
    const timeoutMs = dem?.timeoutMs ?? GROUND.dem.timeoutMs;
    s = createDemStore({ template: url, fetchBytes: (u) => fetchBytesCached(u, { cacheName, timeoutMs }) });
    demStores.set(url, s);
  }
  return s;
}

async function groundGrid(p) {
  const { z, x, y } = p;
  const cells = p.cells || GROUND.grid.far;
  const grid = await gridHeights(workerDemStore(p.dem), z, x, y, cells);
  if (!grid) return { z, x, y, cells, level: -2, position: null };
  const g = buildGridGeometry(grid, z, y);
  return {
    result: {
      z, x, y, cells, level: grid.level,
      position: g.position, normal: g.normal, uv: g.uv, index: g.index,
      surfaceMinZ: g.surfaceMinZ, surfaceMaxZ: g.surfaceMaxZ, skirtM: g.skirtM,
      heights: grid.h,
    },
    transfer: [g.position.buffer, g.normal.buffer, g.uv.buffer, g.index.buffer, grid.h.buffer],
  };
}

async function groundMask(p) {
  const store = workerDemStore(p.dem);
  const heightAt = async (z, x, y) => {
    const g = await gridHeights(store, z, x, y, GROUND.grid.far);
    return g ? (u, v) => gridHeightAt(g, u, v) : () => 0;
  };
  const m = await buildTileMask(p, { fetchBytes: fetchBytesCached, heightAt });
  return { result: m, transfer: [m.rgba.buffer] };
}

export const handlers = {
  'ground-grid': groundGrid,
  'ground-mask': groundMask,
};
