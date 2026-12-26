import { fetchTile } from '../../pace/lines.js';
import { TERRA_CACHE, TILE_PIPELINE } from '../../../fly-constants.js';

/**
 * The aerial photograph where the ruins of a tile stand, for the far worker: only the pages they lie on, from the store
 * the terrain fills. photoOf(url, x, y, list) -> (x, y in units of the tile) => [r, g, b] or null.
 */
const Z = 17, UP = 2 ** (Z - 14), PAGE = 256, AT_ONCE = 6, MOST = 40;
export async function photoOf(url, x, y, list) {
  if (!url || typeof OffscreenCanvas === 'undefined') return null;
  const want = new Map(), unit = 4096 / UP; for (const q of list) { let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of q.rings[0]) { a = Math.min(a, p.x); b = Math.min(b, p.y); c = Math.max(c, p.x); d = Math.max(d, p.y); } for (let j = Math.max(0, Math.floor(b / unit)); j <= Math.min(UP - 1, Math.floor(d / unit)); j++) for (let i = Math.max(0, Math.floor(a / unit)); i <= Math.min(UP - 1, Math.floor(c / unit)); i++) want.set(j * UP + i, (want.get(j * UP + i) ?? 0) + q.area); }
  const pages = new Map(), queue = [...want].sort((a, b) => a[1] - b[1]).slice(-MOST).map(([k]) => k), pen = new OffscreenCanvas(PAGE, PAGE).getContext('2d', { willReadFrequently: true }), store = globalThis.caches ? await caches.open(TERRA_CACHE.name).catch(() => null) : null, n = 2 ** 14;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let k; (k = queue.pop()) !== undefined;) {
      const at = url.replace('{z}', Z).replace('{x}', (((x % n) + n) % n) * UP + (k % UP)).replace('{y}', y * UP + Math.floor(k / UP)), hit = await store?.match(at).catch(() => null);
      try { const res = hit && hit.headers.get('x-fly-nodata') !== '1' ? hit : await fetchTile(at, { mode: 'cors', credentials: 'omit', priority: 'low', signal: AbortSignal.timeout(TILE_PIPELINE.fetchTimeoutMs) }); if (!res.ok) continue; const image = await createImageBitmap(await res.blob()); pen.drawImage(image, 0, 0, PAGE, PAGE); image.close(); pages.set(k, pen.getImageData(0, 0, PAGE, PAGE).data); } catch { /* the stone of the land then */ }
    }
  }));
  if (!pages.size) return null;
  return (px, py) => { const u = px / unit, v = py / unit, i = Math.floor(u), j = Math.floor(v), page = i < 0 || j < 0 || i >= UP || j >= UP ? null : pages.get(j * UP + i); if (!page) return null; const a = Math.min(PAGE - 1, Math.floor((u - i) * PAGE)), b = Math.min(PAGE - 1, Math.floor((v - j) * PAGE)), o = (b * PAGE + a) * 4; return [page[o], page[o + 1], page[o + 2]]; };
}
