import '../pace/give-back.js';
import { VectorTile } from '@mapbox/vector-tile';
import { completeTile } from '../city/blocks/complete.js';
import { PbfReader } from 'pbf';
import { TILE_PIPELINE } from '../../fly-constants.js';
import { fetchTile } from '../pace/lines.js';
import { withUS } from '../landmarks/outlines.js';
import { farTile } from './far-rows.js';
import { buildRuins } from './ruins/build.js';
import { photoOf } from './ruins/photo.js';
import { buildTowers } from './towers/build.js';
import { takenTowers } from './towers/which.js';

/**
 * Houses by the map alone, for far-supply.js. This worker does nothing else and asks for nothing but map tiles, those the streets
 * are drawn from, so it is ready while photograph, heights and land cover are still on their way.
 * Asked { id, x, y, base, photo }, it says { id, n, rows, dense (far-rows.js; n 0 where nobody lives in a house), towers (towers/build.js,
 * places from `base`, or null) }, or { id, error }. Where ruins lie (ruins/) a second word follows, { id, base, ruins }: their stones take their
 * colours from the photograph (its address), and nobody waits for that.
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
  return completeTile(new VectorTile(new PbfReader(new Uint8Array(bytes))), Z, x, y);
}

/** Nobody lives there. New every time: an answer is handed over with its lists, and what is handed over is gone here. */
const nobody = () => ({ n: 0, rows: new Uint32Array(0), dense: false });
self.onmessage = async ({ data: { id, x, y, base, photo, us, xmas } }) => {
  if (us) withUS();
  let found = null; const own = ((x % N) + N) % N;
  try {
    const vt = await mapTile(own, y), { n, rows, dense } = (vt && farTile(vt, own, y, xmas)) ?? nobody(), towers = vt && buildTowers(takenTowers(vt, own, y).list, x, y, base);
    self.postMessage({ id, n, rows, dense, towers, stones: !!(base && vt?.ruins?.list.length) }, [rows.buffer, ...(towers ? [towers.bytes.buffer, towers.mass.buffer, towers.fine.buffer] : [])]); if (base && vt?.ruins?.list.length) found = vt;
  } catch (e) { self.postMessage({ id, error: String(e?.message ?? e) }); }
  if (found) try { const ruins = buildRuins(found, x, y, base, await photoOf(photo, own, y, found.ruins.list)); self.postMessage({ id, base, ruins: ruins ?? null }, ruins ? [ruins.bytes.buffer, ruins.mass.buffer, ruins.fine.buffer] : []); } catch (e) { self.postMessage({ id, base, ruins: null, error: String(e?.message ?? e) }); /* bare ground then, as in the photograph */ }
};
