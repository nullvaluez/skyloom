/**
 * ONE WORLD GROUND: the byte transport the ground's worker code uses
 * (worker-safe; also runs on the main thread and in node 18+).
 *
 * Cache-first through the Cache API (shared by every worker and the page, so a
 * tile fetched once is not fetched again by another worker or the next
 * session), one in-flight request per URL per realm, a timeout, and no write
 * of a failed response. A 404 / 204 resolves null (no data there); anything
 * else that fails throws. `write: false` reads a store without writing to it
 * (another owner's store: the terrain's imagery).
 */
const inflight = new Map();
const openCaches = new Map();

function cacheFor(name) {
  if (!name || typeof caches === 'undefined') return Promise.resolve(null);
  let p = openCaches.get(name);
  if (!p) {
    p = caches.open(name).catch(() => null);
    openCaches.set(name, p);
  }
  return p;
}

async function fetchWithTimeout(url, ms) {
  if (!(ms > 0) || typeof AbortController === 'undefined') return fetch(url, { mode: 'cors', credentials: 'omit' });
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { mode: 'cors', credentials: 'omit', signal: ctl.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Bytes of `url` (ArrayBuffer) or null where the host has no data. */
export function fetchBytesCached(url, { cacheName = null, timeoutMs = 20000, write = true } = {}) {
  const key = `${cacheName}|${url}`;
  const pending = inflight.get(key);
  if (pending) return pending;
  const p = (async () => {
    const cache = await cacheFor(cacheName);
    if (cache) {
      try {
        const hit = await cache.match(url);
        if (hit) {
          if (hit.headers.get('x-ow-nodata') === '1') return null;
          const buf = await hit.arrayBuffer();
          if (buf.byteLength > 0) return buf;
        }
      } catch {
        /* a cache fault degrades to the network */
      }
    }
    const res = await fetchWithTimeout(url, timeoutMs);
    if (res.status === 404 || res.status === 204) {
      if (cache && write) cache.put(url, new Response(new Uint8Array(0), { headers: { 'x-ow-nodata': '1' } })).catch(() => {});
      return null;
    }
    if (!res.ok) throw new Error(`http-${res.status}`);
    const buf = await res.arrayBuffer();
    if (cache && write && buf.byteLength > 0) cache.put(url, new Response(buf.slice(0))).catch(() => {});
    return buf;
  })();
  inflight.set(key, p);
  p.catch(() => {}).finally(() => {
    if (inflight.get(key) === p) inflight.delete(key);
  });
  return p;
}
