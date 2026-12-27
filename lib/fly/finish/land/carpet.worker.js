import '../pace/give-back.js';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { TILE_PIPELINE } from '../../fly-constants.js';
import { FAR, buildLights } from './carpet-build.js';

/** Makes the night lights of a map tile (carpet-build.js) off the main thread. Ask { key, zoom, x, y, led }; the answer is { key, at, look, count, land (of a wide tile), ms }, { key, none } or { key, error }. */
const EQUATOR = 2 * Math.PI * 6378137, TILEJSON = 'https://tiles.openfreemap.org/planet';
let template = null, store = null;

async function bytes(zoom, x, y) {
  template ??= fetch(TILEJSON, { signal: AbortSignal.timeout(TILE_PIPELINE.fetchTimeoutMs) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`TileJSON ${r.status}`)))).then((j) => j.tiles[0]).catch((e) => { template = null; throw e; });
  const url = (await template).replace('{z}', zoom).replace('{x}', ((x % 2 ** zoom) + 2 ** zoom) % 2 ** zoom).replace('{y}', y);
  store ??= globalThis.caches ? caches.open(TILE_PIPELINE.cache.name).catch(() => null) : Promise.resolve(null);
  const cache = await store, hit = await cache?.match(url).catch(() => null);
  if (hit && hit.headers.get('x-fly-nodata') !== '1') { const b = await hit.arrayBuffer(); if (b.byteLength) return b; }
  const res = await fetch(url, { signal: AbortSignal.timeout(TILE_PIPELINE.fetchTimeoutMs) });
  if (res.status === 404 || res.status === 204) return null;
  if (!res.ok) throw new Error(`http-${res.status}`);
  const b = await res.arrayBuffer();
  if (b.byteLength) cache?.put(url, new Response(b, { headers: { 'x-cached-at': String(Date.now()) } })).catch(() => {});
  return b.byteLength ? b : null;
}

self.onmessage = async ({ data: { key, zoom, x, y, led } }) => {
  try {
    const n = 2 ** zoom, b = y < 0 || y >= n ? null : await bytes(zoom, x, y); if (!b) { self.postMessage({ key, none: true }); return; }
    const t0 = performance.now(), m = (EQUATOR / n / 4096) * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n)))), { at, look, count, land } = buildLights(new VectorTile(new PbfReader(new Uint8Array(b))), { m, led, seed: [x, y], far: zoom === FAR });
    self.postMessage({ key, at, look, count, land, ms: performance.now() - t0 }, land ? [at.buffer, look.buffer, land.buffer] : [at.buffer, look.buffer]);
  } catch (e) { self.postMessage({ key, error: String(e?.message ?? e) }); }
};
