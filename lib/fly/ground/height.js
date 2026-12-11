/**
 * ONE WORLD GROUND contract (FLY_ONE_WORLD.md 4.2): heights on the drawn ground,
 * for the city and forest streams' worker code. Worker-safe and pure (no three,
 * no flags, no window).
 *
 *   import { createHeightSampler } from '@/lib/fly/ground/height';
 *   const sampler = createHeightSampler();
 *   const t = await sampler.tile(z, x, y);   // null where the DEM has no data
 *   t.heightAt(u, v);                        // metres; u east, v south, 0..1 over the tile
 *
 * The answer is the ground grid the ground stream draws for that tile: the same
 * DEM (Esri Terrain3D LERC), the same DEM level and grid size for that zoom,
 * the same bilinear sampling at the vertices and the same triangle split
 * between them (lib/fly/ground/grid.js). A building or tree placed with
 * tile(z, x, y) sits on the drawn ground wherever that tile is the one drawn;
 * where the drawn tile is a finer or coarser level the difference is that
 * level's own grid error, as it would be for any two LODs.
 *
 * Options: { fetchBytes(url) -> ArrayBuffer|null, template, lru }. The default
 * transport is the ground's cached fetch (lib/fly/ground/fetch.js). Each
 * sampler keeps its own LRU of decoded DEM tiles and of built tile grids.
 */
import { GROUND, gridCellsFor } from './config.js';
import { createDemStore } from './dem.js';
import { gridHeights, gridHeightAt } from './grid.js';
import { fetchBytesCached } from './fetch.js';

export function defaultDemFetch(url) {
  return fetchBytesCached(url, { cacheName: GROUND.dem.cacheName, timeoutMs: GROUND.dem.timeoutMs });
}

export function createHeightSampler({ fetchBytes = defaultDemFetch, template = GROUND.dem.url, lru = GROUND.dem.lru, store = null } = {}) {
  const dem = store ?? createDemStore({ fetchBytes, template, lru });
  const grids = new Map();
  const cap = 64;
  return {
    /** The drawn surface of terrain tile (z, x, y), or null without DEM data. */
    tile(z, x, y) {
      const key = `${z}/${x}/${y}`;
      let p = grids.get(key);
      if (!p) {
        p = gridHeights(dem, z, x, y, gridCellsFor(z)).then((g) => (g ? { z, x, y, cells: g.cells, level: g.level, heightAt: (u, v) => gridHeightAt(g, u, v) } : null));
        grids.set(key, p);
        while (grids.size > cap) grids.delete(grids.keys().next().value);
      } else {
        grids.delete(key);
        grids.set(key, p);
      }
      return p;
    },
    /** The DEM store, shared with the ground grid builder in the same worker. */
    dem,
  };
}
