import '../pace/give-back.js';
import { VectorTile } from '@mapbox/vector-tile';
import { completeTile } from '../city/blocks/complete.js';
import { PbfReader } from 'pbf';
import { TILE_PIPELINE } from '../../fly-constants.js';
import { buildKit, shareGrid, shoreLines } from './kit-build.js';
import { clarityAt, regionAt } from './region.js';

/**
 * Builds street kits (kit-build.js) off the main thread. Ask { id, x, y, full }, or with only: true for the cars alone;
 * the answer is { id, kit } with its arrays transferred and, when nobody waits for a kit any more, { id, traffic },
 * { id, none } where the map has no tile, or { id, error }. done: the last word to what was asked. Reads and fills the tile store the other
 * ground workers share, so a tile is downloaded once.
 */
const Z = 14, N = 2 ** Z, EQUATOR = 2 * Math.PI * 6378137, TILEJSON = 'https://tiles.openfreemap.org/planet';
let template = null, store = null;

const urlOf = async (x, y) => {
  template ??= fetch(TILEJSON, { signal: AbortSignal.timeout(TILE_PIPELINE.fetchTimeoutMs) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`TileJSON ${r.status}`)))).then((j) => j.tiles[0]).catch((e) => { template = null; throw e; });
  return (await template).replace('{z}', Z).replace('{x}', ((x % N) + N) % N).replace('{y}', y);
};
async function bytes(x, y) {
  const url = await urlOf(x, y);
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
const decode = (b) => new VectorTile(new PbfReader(new Uint8Array(b)));
const latOf = (y) => Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / N)));
const metres = (y) => (EQUATOR / N / 4096) * Math.cos(latOf(y));
/** A tile's corner on a flat plane of 64 x 64 tiles, in metres. */
const cornerOf = (x, y) => { const m = metres((y & ~63) + 32) * 4096; return [(x & 63) * m, (y & 63) * m]; };

const coralAt = (x, y) => { const lat = (latOf(y) * 180) / Math.PI; return Math.abs(lat) < 29 && clarityAt(lat, ((x + 0.5) / N) * 360 - 180) > 0.85; };
/** A place of the world in metres from a tile's corner. */
const placeIn = (x, y) => (lat, lon) => { const l = (lat * Math.PI) / 180, m = metres(y) * 4096; return [((lon / 360 + 0.5) * N - x) * m, (((1 - Math.log(Math.tan(l) + 1 / Math.cos(l)) / Math.PI) / 2) * N - y) * m]; };

// How built each tile is and where its shores run, kept for its neighbours' sake.
const shares = new Map();
function shareOf(x, y, vt) {
  const key = `${x}/${y}`;
  let p = shares.get(key);
  if (!p) {
    p = (vt ? Promise.resolve(vt) : bytes(x, y).then((b) => b && completeTile(decode(b), 14, x, y))).then((t) => { if (!t) return null; const grid = shareGrid(t, metres(y)); return { grid, shores: shoreLines(t, metres(y), grid, placeIn(x, y), coralAt(x, y)) }; });
    p.catch(() => shares.delete(key));
    shares.set(key, p);
    if (shares.size > 120) shares.delete(shares.keys().next().value);
  }
  return p;
}

// Cars come after the streets: they are driven when no kit has been asked for a moment. Each holds a tile's plans, so only so many may wait.
const cars = [], CARS = 12; let asked = 0, due = 0;
const drive = (done = false) => { const { id, traffic: run } = cars.shift(), traffic = run(); self.postMessage({ id, traffic, done }, [traffic.points.buffer, traffic.rows.buffer, traffic.track.buffer, traffic.still.buffer]); };
const rest = () => { due = 0; if (asked || !cars.length) return; drive(); due = setTimeout(rest, 0); };

self.onmessage = async ({ data: { id, x, y, full, only } }) => {
  asked++;
  try {
    const b = await bytes(x, y);
    if (!b) { self.postMessage({ id, none: true, done: true }); return; }
    const vt = await completeTile(decode(b), 14, x, y), around = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) around.push(shareOf(x + i, y + j, i || j ? null : vt).catch(() => null));
    const tiles = await Promise.all(around), region = regionAt((latOf(y) * 180) / Math.PI, ((x + 0.5) / N) * 360 - 180);
    const t0 = performance.now(), kit = buildKit(vt, { m: metres(y), full, region, grids: tiles.map((t) => t?.grid), shores: tiles.map((t) => t?.shores), origin: cornerOf(x, y), tile: [x, y], at: placeIn(x, y) });
    kit.ms = performance.now() - t0;
    const { traffic } = kit; delete kit.traffic;
    if (only) { cars.unshift({ id, traffic }); drive(true); return; }
    self.postMessage({ id, kit, done: true }, [kit.polys.data.buffer, kit.share.buffer, kit.room.buffer, kit.quay.buffer, kit.quays.buffer, kit.ferries.buffer, kit.berths.buffer, ...['strips', 'glow', 'walls', 'lamps', 'shores'].flatMap((n) => [kit[n].data.buffer, kit[n].at.buffer])]);
    if (cars.push({ id, traffic }) > CARS) drive();
  } catch (e) {
    self.postMessage({ id, error: String(e?.message ?? e), done: true });
  } finally {
    asked--; clearTimeout(due); due = setTimeout(rest, 60);
  }
};
urlOf(0, 0).catch(() => {}); // the address is known before the first jump
