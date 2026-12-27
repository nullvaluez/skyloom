import '../pace/give-back.js';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { TILE_PIPELINE } from '../../fly-constants.js';
import { fetchTile } from '../pace/lines.js';

/**
 * The lifts of one z12 tile of the map: { x, y } in, { x, y, lifts: [{ way: chair_lift | gondola | cable_car | ..., points: Float64Array of x z in scene units }] } out.
 * The tile comes from the store the ground fills, so it is hardly ever asked for twice.
 */
const Z = 12, N = 2 ** Z, SPAN = (2 * Math.PI * 6378137) / N, TILEJSON = 'https://tiles.openfreemap.org/planet', BIG = new Set(['chair_lift', 'gondola', 'cable_car', 'mixed_lift']);
let template = null;

async function tile(x, y) {
  const cache = globalThis.caches ? await caches.open(TILE_PIPELINE.cache.name).catch(() => null) : null;
  template ??= (await (await fetchTile(TILEJSON, { signal: AbortSignal.timeout(12000) })).json()).tiles[0];
  const url = template.replace('{z}', Z).replace('{x}', ((x % N) + N) % N).replace('{y}', y), hit = await cache?.match(url).catch(() => null); if (hit) return new Uint8Array(await hit.arrayBuffer());
  const res = await fetchTile(url, { mode: 'cors', credentials: 'omit', signal: AbortSignal.timeout(15000) }); if (res.status === 404 || res.status === 204) return null; if (!res.ok) throw new Error(`http-${res.status}`);
  cache?.put(url, res.clone()).catch(() => {}); return new Uint8Array(await res.arrayBuffer());
}
export function liftsOf(bytes, x, y) {
  const layer = bytes && new VectorTile(new PbfReader(bytes)).layers.transportation, lifts = []; if (!layer) return lifts;
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i); if (f.properties.class !== 'aerialway' || !BIG.has(f.properties.subclass)) continue;
    for (const line of f.loadGeometry()) if (line.length > 1) { const points = new Float64Array(line.length * 2); line.forEach((p, j) => { points[j * 2] = (x + p.x / layer.extent - N / 2) * SPAN; points[j * 2 + 1] = (y + p.y / layer.extent - N / 2) * SPAN; }); lifts.push({ way: f.properties.subclass, points }); }
  }
  return lifts;
}
if (typeof self !== 'undefined' && typeof document === 'undefined') self.onmessage = async ({ data: { x, y } }) => {
  for (let tries = 0; ; tries++) try { self.postMessage({ x, y, lifts: liftsOf(await tile(x, y), x, y) }); return; } catch (error) { if (tries > 2) { self.postMessage({ x, y, error: String(error) }); return; } await new Promise((r) => setTimeout(r, 4000 * (tries + 1))); }
};
