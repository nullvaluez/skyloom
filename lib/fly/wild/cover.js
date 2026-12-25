import { WILD_COVER_ON } from '../wild-earth.js';
import { LAND_COVER_ROUTE } from '../world-cover.js';
import { LAND_COVER_SIDE, landCoverURL } from '../land-cover-tiles.js';
import { mercatorScale } from '../coords.js';
import { horizonFillConfig, horizonFillOn } from '../horizon-fill.js';
import { createHeightTiles } from '../horizon-fill/height-tiles.js';
import { slowLane } from '../slow-lane.js';

/**
 * WILD_COVER on the main thread: what the workers are told, and the blocks
 * asked for before anyone needs them. A warmed block goes straight from the
 * network into the store the workers read first; its bytes never pass through
 * this thread. Nothing here draws or changes what is drawn.
 */
const EARTH_R = 6378137, WORLD = 2 * Math.PI * EARTH_R;
const REACH = { 14: 4500, 12: 15500, 11: 31000 }; // true metres around the aircraft the forest and the ground classes read, by zoom
const AHEAD = [10, 20, 30, 45], AT_ONCE = 3, REST_MS = 20000;

/** What every worker request that needs land cover carries: use our own route (world-cover.js). */
export const coverRequest = () => (WILD_COVER_ON ? { landCover: true } : null);

let queue = [], busy = 0, restUntil = 0, last = null;
const asked = new Set();

/** Blocks a point needs, most wanted first. x, z are absolute scene metres, k scene units per metre. */
export function coverBlocks(x, z, k) {
  const urls = [];
  for (const zoom of [12, 14, 11]) {
    const n = 2 ** zoom / LAND_COVER_SIDE, r = REACH[zoom] * k, block = (v) => Math.floor((v / WORLD + .5) * n);
    for (let by = Math.max(0, block(z - r)); by <= Math.min(n - 1, block(z + r)); by++) for (let bx = block(x - r); bx <= block(x + r); bx++) urls.push(landCoverURL(zoom, ((bx % n) + n) % n, by));
  }
  return urls;
}

function pump() {
  while (busy < AT_ONCE && queue.length && performance.now() >= restUntil) {
    const url = queue.shift(); busy++;
    caches.open(LAND_COVER_ROUTE.cache).then(async (store) => { if (!await store.match(url)) await slowLane(() => store.add(new Request(url, { priority: 'low', credentials: 'omit', signal: AbortSignal.timeout(22000) }))); })
      .catch(() => { asked.delete(url); restUntil = performance.now() + REST_MS; }).finally(() => { busy--; pump(); });
  }
}
function warm(urls) {
  if (!globalThis.caches) return;
  if (asked.size > 2000) asked.clear();
  for (const url of urls) if (!asked.has(url)) { asked.add(url); queue.push(url); }
  pump();
}

/** The height survey under a place's far city, into the store its worker reads first: the towers on the horizon wait for it. */
const SURVEY_M = 50000;
let survey = null;
function warmSurvey(x, z, k) {
  if (!globalThis.caches || !horizonFillOn('carpet')) return;
  survey ??= createHeightTiles({ fetchImpl: fetch.bind(globalThis), cachesImpl: caches, config: horizonFillConfig() });
  const n = 2048, at = (v) => (v / WORLD + .5) * n, r = SURVEY_M * k / WORLD * n, tiles = [];
  for (let ty = Math.floor(at(z) - r); ty <= at(z) + r; ty++) for (let tx = Math.floor(at(x) - r); tx <= at(x) + r; tx++) tiles.push([tx, ty, Math.hypot(tx + .5 - at(x), ty + .5 - at(z))]);
  survey.prefetch(tiles.filter((t) => t[2] < r + .7).sort((a, b) => a[2] - b[2]));
}

/** A place the player is about to choose or has just chosen. It goes ahead of everything else waiting. */
export function warmPlace(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
  warmSurvey(EARTH_R * lon * Math.PI / 180, -EARTH_R * Math.asinh(Math.tan(lat * Math.PI / 180)), mercatorScale(lat));
  if (!WILD_COVER_ON) return;
  for (const url of queue.splice(0)) asked.delete(url);
  const a = lat * Math.PI / 180;
  warm(coverBlocks(EARTH_R * lon * Math.PI / 180, -EARTH_R * Math.asinh(Math.tan(a)), mercatorScale(lat)));
}

/** Called a few times a second in flight: the ground under the next three quarters of a minute, or the whole of a place after a jump. */
export function warmAhead(pos, k, now) {
  if (!WILD_COVER_ON) return;
  const dt = last ? now - last.now : Infinity, dx = last ? pos.x - last.x : 0, dz = last ? pos.z - last.z : 0, jumped = !last || Math.hypot(dx, dz) > 4000 * k * Math.max(1, Math.min(dt, 2));
  if (!jumped && dt < 1) return;
  last = { x: pos.x, z: pos.z, now };
  if (jumped) for (const url of queue.splice(0)) asked.delete(url);
  warm(coverBlocks(pos.x, pos.z, k));
  if (!jumped) for (const s of AHEAD) warm(coverBlocks(pos.x + dx / dt * s, pos.z + dz / dt * s, k));
}
