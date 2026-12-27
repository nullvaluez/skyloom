/**
 * Round 22 (A TERRA) — persistent raster cache for Esri imagery + DEM.
 *
 * WHY: the R21 TILE_PIPELINE cache (`fly-tiles-v1`) covers ONLY the
 * OpenFreeMap vector pbf the worker fetches. Every Esri IMAGERY jpeg and every
 * Terrain3D LERC blob is refetched from the network on every warp, every
 * return visit and every session — so a warp back to a place you flew five
 * minutes ago is exactly as slow as the first one, and the whole z2→z16
 * descent is paid again.
 *
 * MECHANISM: app-owned dataType loaders registered through the vendored
 * `LoaderFactory` (`registerMaterialLoader` / `registerGeometryLoader` — the
 * library's designed seam). NOT a Service Worker (Next dev scope + HMR risk
 * for zero gain) and NOT a `window.fetch` shim: upstream imagery rides
 * three's `ImageLoader`/`HTMLImageElement`, which never touches `fetch`, so a
 * shim would silently miss half the traffic. Subclassing the two vendored
 * loaders and swapping ONLY their `doLoad()` transport keeps every other
 * behavior (clip bounds, sRGB, martini decimation, the LERC worker pool)
 * byte-identical to upstream.
 *
 * The two loaders register under NEW dataTypes ('fly-image-cached' /
 * 'fly-lerc-cached'), so the stock 'image'/'lerc' loaders stay registered and
 * untouched: nothing can accidentally get the cache by omission. Only the
 * TERRA_CACHE-gated source subclasses in tile-sources.js select them.
 *
 * FAILURE POLICY (the R21 TILE_PIPELINE idiom): every cache operation is
 * wrapped — a missing Cache API, a full quota, a rejected `put`, a corrupt
 * entry — all degrade to a plain network fetch. The cache can never be the
 * reason a tile fails to load. HTTP failures are NEVER written to the cache
 * (a 404/429 stored as content would poison a tile for the life of the
 * install); they propagate as rejections so three-tile's own error material /
 * empty geometry path handles them exactly as before.
 */

import { Texture, SRGBColorSpace } from 'three';
import {
  LoaderFactory,
  TileImageLoader,
  TerrainLercLoader,
  createTileCanvas,
  getSubImage,
  flyGetPatch,
  R24_SWITCHES,
} from './vendor/three-tile/index.js';
import { primeTerrainIndex } from './terrain-ground-query.js';
import { STREAM_BATCH, TERRAIN_INDEX, TERRA_CACHE } from './fly-constants';
import { pinned } from './fly-pins.js';
import { FINISH_PACE_CFG, FINISH_PACE_ON } from './finish-line.js';
import { canWait, fetchTile } from './finish/pace/lines.js';
import { createPendingTasks } from './pending-tasks.mjs';
import { quiet } from './finish/pace/quiet.js';
import { drawImageryPart, imageryAncestor, imageryTile, isImageryGap } from './imagery-gap.js';

export const CACHED_IMAGE_TYPE = 'fly-image-cached';
export const CACHED_LERC_TYPE = 'fly-lerc-cached';

// ── Cache API plumbing ─────────────────────────────────────────────────────

let _cachePromise = null;
let _cacheDead = false; // one hard failure disables the layer for the session

/** Lazily open (once) the versioned cache. Resolves to null when unavailable. */
function openCache() {
  if (_cacheDead) return Promise.resolve(null);
  if (_cachePromise) return _cachePromise;
  _cachePromise = (async () => {
    try {
      if (typeof caches === 'undefined') return null;
      return await caches.open(TERRA_CACHE.name);
    } catch {
      _cacheDead = true;
      return null;
    }
  })();
  return _cachePromise;
}

// Insertion-order trim. `cache.keys()` is expensive, so it runs at most once
// per `trimEvery` writes rather than on every put — the budget is a soft cap
// on disk, not a correctness invariant.
let _writes = 0;
const TRIM_EVERY = 400;

async function maybeTrim(cache) {
  if (++_writes % TRIM_EVERY !== 0) return;
  try {
    const keys = await cache.keys();
    const over = keys.length - (TERRA_CACHE.maxEntries || 9000);
    if (over <= 0) return;
    // Cache API preserves insertion order, so the head is the oldest.
    for (let i = 0; i < over; i++) await cache.delete(keys[i]);
  } catch {
    /* trimming is best-effort */
  }
}

/**
 * Cache-first fetch. Returns a Response on success; throws on network/HTTP
 * failure exactly like a bare fetch would.
 * `stats` counts hits/misses for the dev handle + verify-terra.
 */
export const rasterStats = {
  hits: 0,
  misses: 0,
  writes: 0,
  errors: 0,
  bypass: 0,
  // R24 (A "MOTION HOLD") — the failure receipts. `errorTiles` is incremented by
  // the vendored patch #8 site and mirrored here by terrain-engine's publisher.
  timeouts: 0,
  retries: 0,
  giveUps: 0,
  errorTiles: 0,
  // Tiles Esri has no imagery for, and those drawn from a coarser tile instead.
  gaps: 0,
  gapFills: 0,
};

/**
 * R24 (A "MOTION HOLD") — TILE_HOLD.raster, or null for the R22 behaviour.
 *
 * THE DEFECT THIS CLOSES. Until now the raster path had NO failure policy of any
 * kind, in a file whose own header promises the opposite: no timeout (the fetch
 * below was bare, so a hung connection hangs a tile forever — and because
 * `Tile._removeSubTiles` sets `_loadState = "loading"` before awaiting it, a
 * hung merge freezes that tile AND ITS ENTIRE SUBTREE for the session), no
 * retry, no backoff and no telemetry. A single transient 429 or 5xx from Esri
 * hands the tile a 20%-opacity BLACK material that it keeps until the LOD
 * collapses it away — a dark square in the satellite plane with nothing
 * anywhere that counts it. R21 built exactly this machinery for the VECTOR
 * chunk path (`STREAM_KEEPER.retry`: reason-coded TTL, exponential backoff,
 * jitter, an AbortController timeout) and it was never ported to raster; this
 * is that port, deliberately keeping R21's shape so the two paths read alike.
 *
 * Null = every knob off ⇒ one bare, untimed attempt ⇒ the R22 code path.
 */
let _policy = null;
export function setRasterPolicy(p) {
  _policy = p && typeof p === 'object' ? p : null;
  return _policy;
}

/** Which HTTP statuses are worth asking again about. A 404 is an answer. */
function retryableStatus(s) {
  return s === 408 || s === 425 || s === 429 || s === 500 || s === 502 || s === 503 || s === 504;
}

/**
 * One attempt, with the policy's timeout. Separated so the retry loop below
 * reads as a loop and not as a nest. With no policy this is the R22 expression:
 * `fetch(url, { mode:'cors', credentials:'omit' })` and nothing else.
 */
async function fetchOnce(url, timeoutMs, read) {
  const ac = timeoutMs > 0 ? new AbortController() : null;
  const timer = ac && setTimeout(() => ac.abort(), timeoutMs);
  try {
    const response = await (FINISH_PACE_ON && FINISH_PACE_CFG.lines !== false ? fetchTile : fetch)(url, { mode: 'cors', credentials: 'omit', signal: ac?.signal });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      const error = new Error(`raster ${response.status} ${url}`);
      error.flyStatus = response.status;
      throw error;
    }
    // fetch resolves at the headers. Keep the deadline through the last byte.
    return await read(response);
  } finally {
    clearTimeout(timer);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Bounded, reason-coded retry. THE BOUND IS THE POINT: `retries` is small (2)
 * and the backoff is exponential with jitter, because the failure this protects
 * against is transient contention — R24 measured the quadtree issuing ~10-20x
 * its transport-limited request rate under motion, which is exactly the way to
 * earn a 429 — and hammering a service that is already rate-limiting is how a
 * retry turns into the outage. A non-retryable status (404, 403) is an ANSWER
 * and is thrown on the first attempt, unchanged.
 *
 * With `_policy` null this function is `fetch(...)` + upstream's own `!res.ok`
 * throw, i.e. the R22 body verbatim: `retries` reads 0, the loop runs once,
 * `timeoutMs` is 0 so `fetchOnce` takes its no-AbortController branch.
 */
async function fetchWithPolicy(url, read = res => res) {
  const p = _policy;
  const tries = Math.max(0, p?.retries ?? 0) + 1;
  const timeoutMs = p?.timeoutMs ?? 0;
  const base = p?.backoffBaseMs ?? 0;
  let last = null;
  for (let i = 0; i < tries; i++) {
    try {
      // What stands at the end of the line waits there longer than it takes to answer; whoever gives up only asks again.
      return await fetchOnce(url, FINISH_PACE_ON && canWait(url) ? timeoutMs * 3 : timeoutMs, read);
    } catch (e) {
      // An AbortError is our own timeout firing, and it IS worth another ask.
      const aborted = e?.name === 'AbortError';
      if (aborted) rasterStats.timeouts++;
      if (e?.flyStatus && !retryableStatus(e.flyStatus)) throw e;
      last = e;
    }
    if (i < tries - 1) {
      rasterStats.retries++;
      // Exponential with the R21 jitter fraction, so a burst of tiles failing
      // together does not come back as a synchronised burst.
      const wait = base * 2 ** i * (0.8 + Math.random() * 0.4);
      if (wait > 0) await sleep(wait);
    }
  }
  rasterStats.giveUps++;
  throw last ?? new Error(`raster failed ${url}`);
}

/**
 * HARNESS-ONLY alias, exported for the same reason the vendored module exports
 * `flyBoundaryEdgesRef`: the retry loop is the one piece of R24 that can HANG a
 * tile if it is wrong, and asserting its bound, its non-retryable path and its
 * timeout is worth more than reading it. scripts/r24-a-unit.js §6 is the caller.
 * Nothing in the app imports this name.
 */
export const __flyFetchWithPolicy = (url) => fetchWithPolicy(url);

const pendingRaster = createPendingTasks();
const workerGrid = pinned(TERRAIN_INDEX, '__flyTerrainIndexOverride').enabled;
if (workerGrid) rasterStats.grids = { prepared: 0, used: 0, bytes: 0 };
const directBlob = pinned(STREAM_BATCH, '__flyStreamBatchOverride').enabled;
async function cachedFetch(url) {
  // Terrain, child crops and relief backfill can ask for the same parent DEM
  // together. Share transport/body decoding, then give EACH worker its own
  // ArrayBuffer (workers transfer/detach it). No geographic or GPU cache changes.
  const payload = await pendingRaster(url, () => fetchCachedPayload(url));
  // Both callers consume only blob() or arrayBuffer(). The immutable Blob
  // already provides arrayBuffer(), with a fresh transferable for each reader.
  return directBlob ? payload.blob : new Response(payload.blob, payload);
}

// Tiles that answered with the "no data" picture this session. A descent into
// them again costs a Map lookup, never a request.
const gapUrls = new Set();
const MAX_GAPS = 20000;

function gapError(url) {
  const error = new Error(`no imagery ${url}`);
  error.flyGap = true;
  return error;
}

function knownGap(url) {
  if (gapUrls.has(url)) return true;
  // Past z14 the levels are nested: nothing is finer than a missing tile. (Above
  // that a level can be missing on its own: z10 mid-Atlantic, with z11 present.)
  const t = gapUrls.size && imageryTile(url);
  return !!t && t.z > 15 && gapUrls.has(imageryAncestor(url, 1).url);
}

/** Throws for the "no data" picture, so it is never drawn and never stored. */
async function refuseGap(url, payload, cache) {
  if (!imageryTile(url) || !(await isImageryGap(payload.blob))) return;
  rasterStats.gaps++;
  if (gapUrls.size >= MAX_GAPS) gapUrls.clear();
  gapUrls.add(url);
  // Players' caches hold copies from before this check.
  if (cache) try { await cache.delete(url); } catch { rasterStats.errors++; }
  throw gapError(url);
}

/** The nearest coarser tile with real imagery. Siblings share its request. */
async function imageryAbove(url, clip) {
  for (let up = 1; ; up++) {
    const at = imageryAncestor(url, up, clip);
    if (!at) throw gapError(url);
    try {
      return { res: await cachedFetch(at.url), clip: at.clip };
    } catch (error) {
      if (!error?.flyGap) throw error;
    }
  }
}

async function readPayload(response) {
  return { blob: await response.blob(), status: response.status, statusText: response.statusText, headers: response.headers };
}

async function fetchCachedPayload(url) {
  if (knownGap(url)) throw gapError(url);
  const cache = await openCache();
  if (cache) {
    try {
      const hit = await cache.match(url);
      if (hit) {
        const payload = await readPayload(hit);
        await refuseGap(url, payload, cache);
        rasterStats.hits++;
        return payload;
      }
    } catch (error) {
      if (error?.flyGap) throw error;
      rasterStats.errors++;
    }
  } else {
    rasterStats.bypass++;
  }
  const payload = await fetchWithPolicy(url, readPayload);
  rasterStats.misses++;
  await refuseGap(url, payload, null);
  if (cache) {
    try {
      // Fire-and-forget: a slow disk must never hold up a tile.
      cache
        .put(url, new Response(payload.blob, payload))
        .then(() => {
          rasterStats.writes++;
          return maybeTrim(cache);
        })
        .catch(() => {
          rasterStats.errors++;
        });
    } catch {
      rasterStats.errors++;
    }
  }
  return payload;
}

/**
 * LIVING WORLD (GROUND, NIGHT_LIGHTS): the same cache-first transport for a
 * caller that wants the bytes rather than a three-tile texture — the NASA GIBS
 * night-light tiles (lib/fly/night-lights-atlas.js), which GIBS serves
 * `no-store`, so without this every night flight refetched them. Same failure
 * policy as the loaders: a cache fault degrades to the network, an HTTP
 * failure throws and is never stored. Nothing calls it while the flag is off.
 */
export async function fetchRasterBlob(url) {
  const payload = await pendingRaster(url, () => fetchCachedPayload(url));
  return payload.blob;
}

/**
 * Warm a URL without building any GPU resource.
 * `useCache` is the caller's TERRA_CACHE state: with the cache layer OFF the
 * prefetch still helps (the descent's own ImageLoader/FileLoader fetches hit
 * the browser's HTTP cache), but writing entries into `fly-raster-v1` that no
 * loader will ever read would be dead weight, so it is skipped.
 */
export async function prefetchUrl(url, useCache = true) {
  try {
    const cache = useCache ? await openCache() : null;
    if (cache) {
      const hit = await cache.match(url);
      if (hit) return 'hit';
    }
    // Warp prefetch and live refinement can request the same tile together.
    // Join a live reader and keep the body deadline on speculative requests too.
    if (useCache) await fetchRasterBlob(url);
    else await fetchOnce(url, _policy?.timeoutMs, readPayload);
    return 'net';
  } catch {
    return 'err';
  }
}

// ── The two loaders ────────────────────────────────────────────────────────

/** Nothing of the tile lies outside of its source: then the vendored `_materialClip` leaves the picture as it is. */
function insideSource({ source, bounds: b }) {
  const s = source?._projectionBounds;
  return !!s && !!b && s[0] <= b[0] && s[1] <= b[1] && s[2] >= b[2] && s[3] >= b[3];
}

/** The vendored getSubImage, on a canvas of our choice. */
function cutFrom(bitmap, [u0, v0, u1, v1], kind) {
  const n = bitmap.width, canvas = createTileCanvas(n, n), px = (v) => Math.floor(v * n);
  canvas.getContext('2d', kind).drawImage(bitmap, px(u0), px(v0), px(u1 - u0), px(v1 - v0), 0, 0, n, n);
  return canvas;
}

/**
 * Imagery. Upstream `TileImageLoader.doLoad` is:
 *   loader.loadAsync(url) → HTMLImageElement → (clip) → new Texture(img)
 * We swap the transport for cachedFetch → blob → createImageBitmap, keep the
 * identical clip step (the vendored `getSubImage`, which draws through an
 * OffscreenCanvas and accepts an ImageBitmap), and set the identical color
 * space. Unclipped images also pass through a canvas: WebGL ignores flipY
 * for ImageBitmap, whereas the upstream HTMLImageElement honors Texture's
 * default flipY. Uploading the raw bitmap mirrors every tile independently.
 * Keep decoding/cropping north-up and let the canvas upload perform the flip.
 * `needsUpdate` is set explicitly: upstream relies on TileLoader's
 * `_materialClip` to raise it, which only runs on the first material build.
 */
class FlyCachedImageLoader extends TileImageLoader {
  constructor() {
    super();
    this.dataType = CACHED_IMAGE_TYPE;
    this.info = {
      ...this.info,
      description: 'R22 A TERRA: XYZ image loader over the fly-raster Cache API',
    };
  }

  async doLoad(url, params) {
    // A transport failure already exhausted the retry policy. Let the tile
    // keep its valid parent and retry later instead of starting an untimed GET.
    let res, part = null;
    try {
      res = await cachedFetch(url);
    } catch (error) {
      if (!error?.flyGap) throw error;
      ({ res, clip: part } = await imageryAbove(url, params.clipBounds));
      rasterStats.gapFills++;
    }
    let bitmap;
    let image;
    let flipped = false;
    try {
      const blob = directBlob ? res : await res.blob();
      const cb = params.clipBounds, cut = part || (cb && cb[2] - cb[0] < 1);
      // FINISH LINE, PACE (pace/quiet.js): the decoder turns the whole photo over and it goes to the card as it is; what is cut from one stays in the processor's memory.
      if (quiet.photos && !cut && insideSource(params)) {
        image = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none' });
        flipped = true;
      } else {
        const soft = quiet.photos ? { willReadFrequently: true } : undefined;
        bitmap = await createImageBitmap(blob);
        if (part) {
          image = createTileCanvas(bitmap.width, bitmap.height);
          drawImageryPart(image.getContext('2d', soft), bitmap, part, bitmap.width);
        } else if (cut) {
          image = soft ? cutFrom(bitmap, cb, soft) : getSubImage(bitmap, cb);
        } else {
          image = createTileCanvas(bitmap.width, bitmap.height);
          image.getContext('2d', soft).drawImage(bitmap, 0, 0);
        }
      }
    } catch (error) {
      if (part) throw error;
      // Degrade to upstream's own transport rather than failing the tile.
      return super.doLoad(url, params);
    } finally {
      // The canvas owns its pixels now; retaining the decoder bitmap doubles
      // residency until GC during fast streaming. Also close on crop failure.
      bitmap?.close();
    }
    const tex = new Texture(image);
    if (flipped) tex.flipY = false;
    tex.colorSpace = SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
}

/**
 * DEM. Upstream `TerrainLercLoader.doLoad` is:
 *   fileLoader.loadAsync(url) → ArrayBuffer → workerPool(decode+martini)
 * Only the first step changes. The worker pool, the clip bounds and the
 * R22 error table all travel exactly as they do upstream.
 */
export class FlyCachedLercLoader extends TerrainLercLoader {
  constructor() {
    super();
    this.dataType = CACHED_LERC_TYPE;
    this.info = {
      ...this.info,
      description: 'R22 A TERRA: ArcGIS LERC loader over the fly-raster Cache API',
    };
  }

  async doLoad(url, params) {
    const { z, clipBounds } = params;
    const res = await cachedFetch(url);
    const demData = await res.arrayBuffer();
    const msg = {
      demData,
      z,
      clipBounds,
      errTable: flyGetPatch().demErrorTable || undefined,
    };
    // R25 D GROUND (R25_GROUND.relief): the cached twin of vendored PATCH 32 —
    // request the relief map only while the app asks for it (Visuals Enhanced,
    // the worker spliced for it); otherwise the message is exactly R22's.
    if (R24_SWITCHES.r25Relief && R24_SWITCHES.r25ReliefPx > 1) msg.r25Relief = R24_SWITCHES.r25ReliefPx;
    if (workerGrid && R24_SWITCHES.skirtWorker) msg.terrainIndex = true;
    const data = (await this._workerPool.postMessage(msg, [demData])).data;
    // A provider's 200-OK all-no-data response is not a reusable raw DEM.
    // Keep partially valid raw tiles: other clipped regions may still use them.
    if (data.demNoDataFull) {
      try { const cache = await openCache(); await cache?.delete(url); } catch { /* cache remains optional */ }
    }
    // Same construction as upstream (setAttributes, not setData — the worker
    // has already run the martini decimation).
    const geometry = this.geometryFromData(data, z);
    if (workerGrid && data.terrainIndex) primeTerrainIndex(geometry, data, rasterStats.grids);
    return geometry;
  }
}

// ── Registration (idempotent — HMR/StrictMode safe) ─────────────────────────

let _registered = false;

/**
 * Register the cached loaders exactly once per module instance. Safe to call
 * on every engine construction. Returns true when the cached dataTypes are
 * available for a source to select.
 */
export function registerRasterCacheLoaders() {
  if (_registered) return true;
  try {
    if (typeof window === 'undefined' || typeof caches === 'undefined') return false;
    LoaderFactory.registerMaterialLoader(new FlyCachedImageLoader());
    LoaderFactory.registerGeometryLoader(new FlyCachedLercLoader());
    _registered = true;
    return true;
  } catch {
    return false;
  }
}

/** True once the cached dataTypes are live in the LoaderFactory. */
export function rasterCacheReady() {
  return _registered;
}

/** Dev/harness handle: cache stats + a manual purge. */
export function installRasterCacheHandle() {
  if (typeof window === 'undefined') return;
  window.__flyRasterCache = {
    stats: () => ({ ...rasterStats, name: TERRA_CACHE.name, dead: _cacheDead }),
    purge: async () => {
      try {
        await caches.delete(TERRA_CACHE.name);
      } catch {
        /* ignore */
      }
      _cachePromise = null;
      rasterStats.hits = rasterStats.misses = rasterStats.writes = 0;
      rasterStats.errors = rasterStats.bypass = 0;
      return true;
    },
    count: async () => {
      try {
        const c = await openCache();
        return c ? (await c.keys()).length : -1;
      } catch {
        return -1;
      }
    },
  };
}
