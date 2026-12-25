import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { TILE_PIPELINE } from '../../fly-constants.js';
import { fetchTile } from '../pace/lines.js';
import { farTile } from './far-rows.js';
import { buildTowers } from './towers/build.js';
import { takenTowers } from './towers/which.js';

/**
 * Houses by the map alone, for far-supply.js. This worker does nothing else and asks for nothing but map tiles, those the streets
 * are drawn from, so it is ready while photograph, heights and land cover are still on their way.
 * Asked { id, x, y, base }, it says { id, n, rows, dense (far-rows.js; n 0 where nobody lives in a house), towers (towers/build.js,
 * places from `base`, or null) }, or { id, error }.
 */
const Z = 14, N = 2 ** Z, TILEJSON = 'https://tiles.openfreemap.org/planet', store = globalThis.caches ? caches.open(TILE_PIPELINE.cache.name).catch(() => null) : Promise.resolve(null);
let template = null;
const limit = () => AbortSignal.timeout(TILE_PIPELINE.fetchTimeoutMs);

async function mapTile(x, y) {
  template ??= fetch(TILEJSON, { signal: limit() }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`TileJSON ${r.status}`)))).then((j) => j.tiles[0]).catch((e) => { template = null; throw e; });
  const url = (await template).replace('{z}', Z).replace('{x}', x).replace('{y}', y), cache = await store, hit = await cache?.match(url).catch(() => null);
  const res = hit && hit.headers.get('x-fly-nodata') !== '1' ? hit : await fetchTile(url, { mode: 'cors', credentials: 'omit', priority: 'high', signal: limit() });
  if (res.status === 404 || res.status === 204) return null;
  if (!res.ok) throw new Error(`http-${res.status}`);
  const bytes = await res.arrayBuffer(); if (!bytes.byteLength) return null;
  if (res !== hit) cache?.put(url, new Response(bytes.slice(0), { headers: { 'x-cached-at': String(Date.now()) } })).catch(() => {});
  return new VectorTile(new PbfReader(new Uint8Array(bytes)));
}

const NOBODY = { n: 0, rows: new Uint32Array(0), dense: false };
self.onmessage = async ({ data: { id, x, y, base } }) => {
  try {
    const own = ((x % N) + N) % N, vt = await mapTile(own, y), { n, rows, dense } = (vt && farTile(vt, own, y)) ?? NOBODY, towers = vt && buildTowers(takenTowers(vt, own, y).list, x, y, base);
    self.postMessage({ id, n, rows, dense, towers }, [rows.buffer, ...(towers ? [towers.bytes.buffer, towers.mass.buffer, towers.fine.buffer] : [])]);
  } catch (e) { self.postMessage({ id, error: String(e?.message ?? e) }); }
};
