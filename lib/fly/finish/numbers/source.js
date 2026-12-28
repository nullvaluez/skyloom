import { openArchive, unpack } from './archive.js';

/**
 * Where the open data come from and what is kept of them. Two files with every address and every building of the world (Overture Maps, 33 and 181 GB) lie on an
 * open shelf; only the last two monthly releases stay there, so the shelf is asked which one is the newest. Whatever came once stays on this computer and is
 * good for as long as nothing newer comes: a place one has seen works without a line. No key, no server of ours. All that is told to anybody is which square of
 * two kilometres one wants, as with every map tile.
 *
 *   const s = createSource({ fetch, store });   await s.tile('addresses', x, y)  ->  { bytes, from } | { bytes: null } where nothing is known | throws: ask again later
 *
 * An error has `away` where the shelf did not answer, `resting` where it was not even asked; one without either is an answer nobody can read.
 */
export const SHELF = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/', KNOWN = '2026-12-16.0', STORE = { name: 'fly-open-homes-v1', most: 500 };
const KEY = 'https://open-homes.invalid/', DAY = 86400e3, FRESH = 7 * DAY, OLD = 100 * DAY, NONE = 30 * DAY, PATIENCE = 12000, REST = 60e3, LONGEST = 16 * REST; // ms: one tile, all it takes, may last PATIENCE

export function createSource({ fetch: get = globalThis.fetch.bind(globalThis), store = null, now = () => Date.now(), patience = PATIENCE } = {}) {
  const stats = { asks: 0, bytes: 0, kept: 0, failed: 0 }, archives = new Map(), waiting = new Map(), holds = new Map(); let known = null, rests = 0, rest = REST, put = 0;
  const kept = async (key) => { try { const r = await (await store)?.match(KEY + key), said = (h) => r.headers.get(h) ?? ''; return r ? { bytes: await r.arrayBuffer(), at: Number(said('x-at')), from: said('x-from'), way: Number(said('x-way')) } : null; } catch { return null; } };
  // Each worker clears up with the first thing it keeps: an evening may bring ten tiles or five hundred.
  const keep = (key, bytes, from, way = 0) => { Promise.resolve(store).then((s) => s?.put(KEY + key, new Response(bytes, { headers: { 'x-at': String(now()), 'x-from': from, 'x-way': String(way) } }))).then(() => (put++ % 25 ? 0 : trim(store))).catch(() => {}); };
  const forget = (key) => { Promise.resolve(store).then((s) => s?.delete(KEY + key)).catch(() => {}); };
  /** The body of an answer, all of it here. */
  const ask = async (url, init, as = 'arrayBuffer') => {
    stats.asks++;
    try { const res = await get(url, { mode: 'cors', credentials: 'omit', priority: 'low', ...init }); if (!res.ok) throw Object.assign(new Error(`http-${res.status}`), { status: res.status }); return await res[as](); } catch (e) { throw Object.assign(e, { away: true }); }
  };

  /** The releases on the shelf, the newest first: known for a week, else asked for; without an answer the ones that were there last. */
  async function find(again) {
    const said = (r) => new TextDecoder().decode(r.bytes).split(' '), had = again ? null : await kept('release'); if (had && now() - had.at < FRESH) return said(had);
    try {
      const list = [...(await ask(`${SHELF}?prefix=tiles/&delimiter=/`, { signal: AbortSignal.timeout(patience / 3) }, 'text')).matchAll(/<Prefix>tiles\/(\d{4}-\d\d-\d\d\.\d+)\/<\/Prefix>/g)].map((m) => m[1]).sort().reverse();
      if (list.length) { keep('release', new TextEncoder().encode(list.join(' ')), 'shelf'); return list; }
    } catch { /* no line: what one knows */ }
    const old = await kept('release'); return old ? said(old) : [KNOWN];
  }
  const releases = (again = false) => (known = (!again && known) || find(again).catch((e) => { known = null; throw e; }));

  /** The file of a release. Its directories never change: they are asked for once, and kept when they could be read. how: { priority, signal } of the questions. */
  function archiveOf(name, rel) {
    const id = `${rel}/${name}`; if (archives.has(id)) return archives.get(id);
    const seen = new Map(), a = openArchive({ async range(from, to, what, how) {
      const key = `dir/${id}/${from}`, had = what !== 'tile' && await kept(key); if (had) { stats.kept++; seen.set(key, null); return had.bytes; }
      const bytes = await ask(`${SHELF}tiles/${id}.pmtiles`, { headers: { range: `bytes=${from}-${to}` }, ...how }); stats.bytes += bytes.byteLength;
      if (what !== 'tile') seen.set(key, bytes.slice(0));
      return bytes;
    } });
    a.read = () => { for (const [key, bytes] of seen) if (bytes) keep(key, bytes, rel); seen.clear(); };
    a.unread = () => { for (const key of seen.keys()) forget(key); archives.delete(id); };
    archives.set(id, a); return a;
  }
  /** A tile as it lies in the newest release that has the file: a release retires, and a new one may lie there with only one of its two files for a while. */
  async function look(name, x, y, how) {
    const from = async (rel) => { const a = archiveOf(name, rel); try { const p = await a.packed(14, x, y, how); a.read(); return { p, rel }; } catch (e) { if (!e.away) a.unread(); throw e; } }, gone = (e) => { if (e.status !== 404 && e.status !== 403) throw e; return e; };
    const first = holds.get(name) ?? (await releases())[0]; let none;
    try { return await from(first); } catch (e) { none = gone(e); }
    holds.delete(name); for (const rel of (await releases(true)).slice(0, 3)) if (rel !== first) try { const got = await from(rel); holds.set(name, rel); return got; } catch (e) { none = gone(e); }
    throw none;
  }

  /** What is kept is good for a hundred days; where nothing was, a house may have been built after one. anyway: whoever wants it has waited long enough himself. */
  async function tile(name, x, y, priority, anyway) {
    const key = `${name}/14/${x}/${y}`, old = await kept(key), full = old?.bytes.byteLength > 0; let had = old && { bytes: null, from: old.from };
    if (full) try { had.bytes = await unpack(old.bytes, old.way); } catch { had = null; forget(key); }
    if (had && now() - old.at < (full ? OLD : NONE)) { stats.kept++; return had; }
    if (now() < rests && !anyway) { if (had) return had; throw Object.assign(new Error('the shelf is left alone'), { resting: true }); } // it did not answer a moment ago: nobody waits for it again and again
    try {
      const { p, rel } = await look(name, x, y, { priority, signal: AbortSignal.timeout(patience) }), bytes = p && await unpack(p.bytes, p.way);
      rest = REST; rests = 0; keep(key, p?.bytes ?? new ArrayBuffer(0), rel, p?.way); return { bytes, from: rel };
    } catch (e) { // who refuses is asked again after a minute; who lets one wait, later each time
      stats.failed++; if (e.away) { rests = now() + rest; rest = e.name === 'TimeoutError' ? Math.min(LONGEST, 2 * rest) : REST; } if (had) return had; throw e;
    }
  }
  /** One question at a time for each tile. */
  return { stats, newest: async () => (await releases())[0], tile: (name, x, y, priority = 'low', anyway = false) => { const k = `${name}/${x}/${y}`; return waiting.get(k) ?? waiting.set(k, tile(name, x, y, priority, anyway).finally(() => waiting.delete(k))).get(k); } };
}
/** Lets go of the oldest when more than `most` are kept. */
export async function trim(store, most = STORE.most) { const s = await store, keys = (await s?.keys()) ?? [], many = Math.max(0, keys.length - most); for (const k of keys.slice(0, many)) await s.delete(k); return many; }
