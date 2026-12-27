import './worker-shim.js';
import '../pace/give-back.js';
import { fetchTile } from '../pace/lines.js';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import Lerc from 'lerc';
import { TERRA_CACHE, TILE_PIPELINE } from '../../fly-constants.js';
import { mergeAirfieldTiles } from '../../airfield/airfield-data.js';
import { buildAirfieldTile } from '../../airfield/airfield-tile.js';
import { projectAirportPoint } from '../../operations-airports.js';
import { buffers, buildField, kept } from './field.js';
import { bakeFleet, bakeHull } from './fleet-bake.js';
import { bakeKit } from './life.js';
import { fetchAgain } from '../fetch-again.js';
import { readNearKit } from './near-kit.js';
import { planTrip, tripBuffers } from './trips.js';

/**
 * Builds airports (field.js) off the main thread. Ask { id, rows }; the answer is { id, field } with its arrays handed
 * over, or { id, error }. Ask { hull } for one type of aircraft: { hull, baked }, { kit: true } for the models of all vehicles: { kit }. Everything it needs is what the game downloads anyway, from the same two stores.
 */
const WORLD = 2 * Math.PI * 6378137, Z = 14, DEM = 13, PAD = 1500, AT_ONCE = 6;
const TILEJSON = 'https://tiles.openfreemap.org/planet';
const RELIEF = (z, x, y) => `https://server.arcgisonline.com/arcgis/rest/services/WorldElevation3D/Terrain3D/ImageServer/tile/${z}/${y}/${x}`;
const PHOTO = (z, x, y) => `https://server.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
const stores = new Map();
let template = null;

async function bytes(url, store) {
  if (!stores.has(store)) stores.set(store, globalThis.caches ? caches.open(store).catch(() => null) : Promise.resolve(null));
  const cache = await stores.get(store), hit = await cache?.match(url).catch(() => null);
  if (hit && hit.headers.get('x-fly-nodata') !== '1') { const b = await hit.arrayBuffer(); if (b.byteLength) return b; }
  const res = await fetchTile(url, { signal: AbortSignal.timeout(TILE_PIPELINE.fetchTimeoutMs) });
  if (res.status === 404 || res.status === 204) return null;
  if (!res.ok) throw new Error(`http-${res.status}`);
  const b = await res.arrayBuffer();
  if (b.byteLength) cache?.put(url, new Response(b, { headers: { 'x-cached-at': String(Date.now()) } })).catch(() => {});
  return b.byteLength ? b : null;
}

/** Runs task over list, a few at a time, each tried twice; what fails is left out. */
async function each(list, task) {
  let next = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (next < list.length) { const item = list[next++]; await task(item).catch(() => task(item)).catch(() => {}); } }));
}
const cover = (b, z) => { const s = WORLD / 2 ** z, t = (v) => Math.floor((v + WORLD / 2) / s), out = []; for (let y = t(b.minZ); y <= t(b.maxZ); y++) for (let x = t(b.minX); x <= t(b.maxX); x++) out.push([x, y]); return out; };

async function build(rows) {
  const ends = rows.flatMap((r) => [projectAirportPoint(r.a.lon, r.a.lat), projectAirportPoint(r.b.lon, r.b.lat)]), k = Math.cosh(ends[0].z / 6378137), pad = PAD * k;
  const bounds = { minX: Math.min(...ends.map((p) => p.x)) - pad, maxX: Math.max(...ends.map((p) => p.x)) + pad, minZ: Math.min(...ends.map((p) => p.z)) - pad, maxZ: Math.max(...ends.map((p) => p.z)) + pad };
  template ??= fetch(TILEJSON, { signal: AbortSignal.timeout(TILE_PIPELINE.fetchTimeoutMs) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error('tilejson')))).then((j) => j.tiles[0]).catch((e) => { template = null; throw e; });
  const url = await template, tiles = [], sea = [], dem = new Map(), pictures = new Map(), wide = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / k, pz = wide > 5200 ? 14 : 15;
  const list = cover(bounds, Z);
  await Promise.all([
    each(list, async ([x, y]) => {
      const b = await bytes(url.replace('{z}', Z).replace('{x}', x).replace('{y}', y), TILE_PIPELINE.cache.name);
      if (!b) return;
      const vt = new VectorTile(new PbfReader(new Uint8Array(b)));
      tiles.push(buildAirfieldTile(vt, { x, y, z: Z }));
      sea.push(...waters(vt, x, y));
    }),
    each(cover(bounds, DEM), async ([x, y]) => { const b = await bytes(RELIEF(DEM, x, y), TERRA_CACHE.name); if (b) { const d = Lerc.decode(b); dem.set(`${x},${y}`, { d: d.pixels[0], n: d.width }); } }),
    each(cover(bounds, pz), async ([x, y]) => {
      const b = await bytes(PHOTO(pz, x, y), TERRA_CACHE.name);
      if (!b) return;
      const bitmap = await createImageBitmap(new Blob([b])), c = new OffscreenCanvas(256, 256).getContext('2d', { willReadFrequently: true });
      c.drawImage(bitmap, 0, 0, 256, 256);
      bitmap.close();
      pictures.set(`${x},${y}`, c.getImageData(0, 0, 256, 256).data);
    }),
  ]);
  const data = mergeAirfieldTiles(tiles, { ident: rows[0].ident ?? rows[0].id, bounds, requested: list.length, failed: list.length - tiles.length });
  return buildField(rows, data, { relief: reliefOf(dem), photo: photoOf(pictures, pz), wet: wetOf(sea) });
}

export function reliefOf(dem, zoom = DEM) {
  const span = WORLD / 2 ** zoom;
  return (X, Z) => {
    const u = (X + WORLD / 2) / span, v = (Z + WORLD / 2) / span, t = dem.get(`${Math.floor(u)},${Math.floor(v)}`);
    if (!t) return NaN;
    const n = t.n - 1, a = (u % 1) * n, b = (v % 1) * n, i = Math.min(n - 1, Math.floor(a)), j = Math.min(n - 1, Math.floor(b)), p = a - i, q = b - j, k = j * t.n + i;
    return (t.d[k] * (1 - p) + t.d[k + 1] * p) * (1 - q) + (t.d[k + t.n] * (1 - p) + t.d[k + t.n + 1] * p) * q;
  };
}
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
export function photoOf(pictures, zoom) {
  const span = WORLD / 2 ** zoom;
  return (X, Z) => {
    const u = (X + WORLD / 2) / span, v = (Z + WORLD / 2) / span, d = pictures.get(`${Math.floor(u)},${Math.floor(v)}`);
    if (!d) return null;
    const k = (Math.floor((v % 1) * 256) * 256 + Math.floor((u % 1) * 256)) * 4;
    return [LINEAR[d[k]], LINEAR[d[k + 1]], LINEAR[d[k + 2]]];
  };
}
function waters(vt, x, y) {
  const layer = vt.layers.water, out = [], span = WORLD / 2 ** Z;
  for (let i = 0; i < (layer?.length ?? 0); i++) {
    const g = layer.feature(i);
    if (g.type !== 3 || g.properties.brunnel === 'tunnel' || g.properties.class === 'swimming_pool') continue;
    const rings = g.loadGeometry().map((r) => r.map((p) => [(x + p.x / layer.extent) * span - WORLD / 2, (y + p.y / layer.extent) * span - WORLD / 2])), xs = rings.flat().map((p) => p[0]), zs = rings.flat().map((p) => p[1]);
    out.push({ rings, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
  }
  return out;
}
export const wetOf = (areas) => (x, z) => areas.some((a) => { if (x < a.x0 || x > a.x1 || z < a.z0 || z > a.z1) return false; let hit = false; for (const r of a.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) hit = !hit; return hit; });

self.onmessage = async ({ data: { id, rows, hull, kit, near, trip } }) => {
  try {
    if (trip) {
      const l = kept.get(id), t = l && planTrip(l.f, l.height, trip);
      self.postMessage({ trip: trip.no, way: t ?? null }, tripBuffers(t));
      return;
    }
    if (near) {
      const k = await readNearKit(await (await fetchAgain(new URL('/finish/airports/kit.bin', self.location.origin).href, 'arrayBuffer')));
      self.postMessage({ near: k }, [k.corners.buffer, k.index.buffer]);
      return;
    }
    if (kit) { self.postMessage({ kit: bakeKit() }); return; }
    if (hull !== undefined) {
      const baked = bakeHull(hull);
      self.postMessage({ hull, baked }, [...new Set([...Object.values(baked.attributes).map((a) => a[0].buffer), baked.index.buffer, ...Object.values(baked.parts).map((a) => a.buffer)])]);
      return;
    }
    const t0 = performance.now(), field = await build(rows);
    field.parked = field.fleet.length ? bakeFleet(field.fleet, field.masts) : null;
    field.ms = performance.now() - t0;
    self.postMessage({ id, field }, [...buffers(field), ...(field.parked ? Object.values(field.parked).map((a) => a.buffer) : [])]);
  } catch (e) {
    self.postMessage(trip ? { trip: trip.no, way: null } : { id, hull, error: String(e?.message ?? e) });
  }
};
