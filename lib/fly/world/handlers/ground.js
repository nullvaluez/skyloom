/**
 * ONE WORLD: the world worker's 'ground-*' job kinds (lib/fly/world/world.worker.js).
 * Owned by the ground stream. Each entry is `kind: async (payload) => result` or
 * `=> ({ result, transfer })`. Nothing here may read a flag block or a pin.
 *
 *   'ground-grid'  payload { z, x, y, cells, dem: { url, cacheName, timeoutMs }, fine?: { root, size } }
 *                  -> { z, x, y, cells, level, position, normal, uv, index,
 *                       surfaceMinZ, surfaceMaxZ, skirtM, heights }   (buffers transferred)
 *                  The regular ground grid of one terrain tile (lib/fly/ground/grid.js).
 *                  `level` is -1 for a flat tile (coarser than GROUND.grid.minZ);
 *                  `position` is null when the DEM has no data at any level.
 *                  `nmap` { res, level, data: Uint8Array((res+1)^2 * 2) } for z >= 15: the
 *                  tile's shading normal map (grid.js gridNormalMap), else null.
 *                  `fine` blends the finer regional pack in where it covers the tile
 *                  (lib/fly/ground/fine.js); the result says `fine: true` when it did.
 *
 *   'ground-mask'  payload { z, x, y, size, vector: { tileJson, cacheName, timeoutMs }, dem,
 *                            photo?: { url, cacheName, timeoutMs, placeholderBytes } }
 *                  -> { z, x, y, size, rgba: Uint8Array(size*size*4), stats }   (rgba transferred)
 *                  The tile's ground mask (lib/fly/ground/mask.js). With `photo`, a tile
 *                  fine enough that holds sea and land fetches its imagery tile (read
 *                  from the terrain's Cache API store, never written there) and the
 *                  coast follows it (lib/fly/ground/coast.js; stats.coast says how).
 *
 *   'ground-detail' payload { base, size, files: [name, ...] }
 *                  -> { size, count, rgba: Uint8Array(size*size*4*count) }   (rgba transferred)
 *                  The detail pack's images decoded and resized to size x size, layer
 *                  after layer in the order given (public/materials/ow-ground-detail-v1).
 */
import { GROUND } from '../../ground/config.js';
import { createDemStore } from '../../ground/dem.js';
import { gridHeights, buildGridGeometry, gridHeightAt, gridNormalMap } from '../../ground/grid.js';
import { fetchBytesCached } from '../../ground/fetch.js';
import { buildTileMask } from '../../ground/mask.js';
import { loadFineField } from '../../ground/fine.js';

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
  const field = p.fine ? await loadFineField(p.fine) : null;
  const grid = await gridHeights(workerDemStore(p.dem), z, x, y, cells, field);
  if (!grid) return { z, x, y, cells, level: -2, position: null };
  const g = buildGridGeometry(grid, z, y);
  const nm = z >= GROUND.grid.normalMapMinZ ? await gridNormalMap(workerDemStore(p.dem), z, x, y, GROUND.grid.normalMapRes, field) : null;
  return {
    result: {
      z, x, y, cells, level: grid.level, fine: grid.fine,
      position: g.position, normal: g.normal, uv: g.uv, index: g.index,
      surfaceMinZ: g.surfaceMinZ, surfaceMaxZ: g.surfaceMaxZ, skirtM: g.skirtM,
      heights: grid.h,
      nmap: nm ? { res: nm.res, level: nm.level, data: nm.data } : null,
    },
    transfer: [g.position.buffer, g.normal.buffer, g.uv.buffer, g.index.buffer, grid.h.buffer, ...(nm ? [nm.data.buffer] : [])],
  };
}

async function groundMask(p) {
  const store = workerDemStore(p.dem);
  const heightAt = async (z, x, y) => {
    const g = await gridHeights(store, z, x, y, GROUND.grid.far);
    return g ? (u, v) => gridHeightAt(g, u, v) : () => 0;
  };
  const photoAt = p.photo?.url ? (z, x, y) => decodePhoto(p.photo, z, x, y) : null;
  const m = await buildTileMask(p, { fetchBytes: fetchBytesCached, heightAt, photoAt });
  return { result: m, transfer: [m.rgba.buffer] };
}

// The imagery tile at z / x / y as RGBA8 rows north first ({ rgba, size }), or null
// (no tile, the host's 'no imagery' placeholder, or no decoder in this realm).
async function decodePhoto(cfg, z, x, y) {
  if (typeof createImageBitmap === 'undefined' || typeof OffscreenCanvas === 'undefined') return null;
  const url = cfg.url.replace('{z}', z).replace('{y}', y).replace('{x}', x);
  const buf = await fetchBytesCached(url, { cacheName: cfg.cacheName, timeoutMs: cfg.timeoutMs ?? 8000, write: false });
  if (!buf || buf.byteLength === cfg.placeholderBytes) return null;
  const bmp = await createImageBitmap(new Blob([buf]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const s = bmp.width;
  if (!(s > 0) || bmp.height !== s) {
    bmp.close?.();
    return null;
  }
  const cv = new OffscreenCanvas(s, s);
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(bmp, 0, 0);
  bmp.close?.();
  return { rgba: cx.getImageData(0, 0, s, s).data, size: s };
}

// Decode one image to RGBA8 at size x size without colour conversion or premultiplication.
async function decodeImage(url, size) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`detail ${url}: ${r.status}`);
  const bmp = await createImageBitmap(await r.blob(), {
    resizeWidth: size, resizeHeight: size, resizeQuality: 'high', colorSpaceConversion: 'none', premultiplyAlpha: 'none',
  });
  const cv = new OffscreenCanvas(size, size);
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(bmp, 0, 0);
  bmp.close?.();
  return cx.getImageData(0, 0, size, size).data;
}

async function groundDetail(p) {
  const size = p.size | 0;
  const files = p.files || [];
  const per = size * size * 4;
  const rgba = new Uint8Array(per * files.length);
  const images = await Promise.all(files.map((f) => decodeImage(`${p.base}/${f}`, size)));
  images.forEach((d, i) => rgba.set(d, i * per));
  return { result: { size, count: files.length, rgba }, transfer: [rgba.buffer] };
}

export const handlers = {
  'ground-grid': groundGrid,
  'ground-mask': groundMask,
  'ground-detail': groundDetail,
};
