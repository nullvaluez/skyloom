/**
 * One file with every tile of the world in it (PMTiles version 3), read by byte range. No package: a header, directories in varints, gzip through
 * DecompressionStream. Pure: `range(from, to, what, how)` asks for bytes and may keep what it brings; nothing in here knows of a browser, a cache or a worker.
 *
 *   const a = openArchive({ range });  await a.tile(14, x, y, how)  ->  ArrayBuffer (unpacked) or null where the world has nothing there; how: handed on to range()
 *   await a.packed(14, x, y, how)  ->  { bytes, way }, as they lie in the file: unpack(bytes, way)
 *
 * The first 16 KB hold the header and the root directory. The root names leaf directories, a leaf names tiles. Neighbours on the map are neighbours on the
 * Hilbert curve, so one leaf serves a whole region: the first tile of a region costs two asks, every further one a single ask.
 */
const HEAD = 16384, NONE = 1, GZIP = 2, LEAVES = 64;

/** Number of a tile on the curve that runs through all zoom levels. */
export function tileId(z, x, y) {
  let id = (4 ** z - 1) / 3;
  for (let s = 2 ** (z - 1); s >= 1; s /= 2) {
    const rx = x & s ? 1 : 0, ry = y & s ? 1 : 0;
    id += s * s * ((3 * rx) ^ ry);
    if (!ry) { if (rx) { x = s - 1 - x; y = s - 1 - y; } const t = x; x = y; y = t; }
    x &= s - 1; y &= s - 1; // JS: what lies above this level has been counted
  }
  return id;
}

export async function gunzip(bytes) {
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export const unpack = async (bytes, way) => { if (way === GZIP) return gunzip(bytes); if (way === NONE || way === 0) return bytes; throw new Error(`pmtiles: packed in way ${way}`); };

/** The head of an archive: where its parts lie. Numbers of 64 bits stay exact far beyond any file. */
export function readHead(buf) {
  const v = new DataView(buf), big = (o) => Number(v.getBigUint64(o, true));
  if (v.byteLength < 127 || String.fromCharCode(...new Uint8Array(buf, 0, 7)) !== 'PMTiles') throw new Error('pmtiles: no archive');
  if (v.getUint8(7) !== 3) throw new Error(`pmtiles: version ${v.getUint8(7)}`);
  return { rootAt: big(8), rootLong: big(16), leavesAt: big(40), tilesAt: big(56), inner: v.getUint8(97), outer: v.getUint8(98), least: v.getUint8(100), most: v.getUint8(101) };
}

/** A directory as columns: id, run (0: a leaf directory lies there), at, long. */
export function readDirectory(buf) {
  const b = new Uint8Array(buf); let o = 0;
  const next = () => { let v = 0, f = 1, c; do { c = b[o++]; v += (c & 127) * f; f *= 128; } while (c > 127); return v; };
  const n = next(), id = new Float64Array(n), run = new Uint32Array(n), at = new Float64Array(n), long = new Uint32Array(n);
  for (let i = 0, last = 0; i < n; i++) id[i] = last += next();
  for (let i = 0; i < n; i++) run[i] = next();
  for (let i = 0; i < n; i++) long[i] = next();
  for (let i = 0; i < n; i++) { const v = next(); at[i] = v ? v - 1 : at[i - 1] + long[i - 1]; }
  if (o > b.length) throw new Error('pmtiles: a directory is cut off');
  return { n, id, run, at, long };
}

/** The entry that holds a tile: a leaf that may, or the tile itself; null when neither. */
export function find({ n, id, run, at, long }, want) {
  let lo = 0, hi = n - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (id[m] > want) hi = m - 1; else lo = m + 1; }
  if (hi < 0 || (run[hi] && want >= id[hi] + run[hi])) return null;
  return { at: at[hi], long: long[hi], leaf: run[hi] === 0 };
}

export function openArchive({ range, leaves = LEAVES }) {
  let head = null; const kept = new Map();
  const ask = async (from, long, what, how) => { const b = await range(from, from + long - 1, what, how); if (b.byteLength < long && what !== 'head') throw new Error('pmtiles: cut off'); return b; };
  const opened = (how) => (head ??= ask(0, HEAD, 'head', how).then(async (b) => { const h = readHead(b); return { h, root: readDirectory(await unpack(b.slice(h.rootAt, h.rootAt + h.rootLong), h.inner)) }; }).catch((e) => { head = null; throw e; }));
  const leaf = (h, e, how) => {
    const old = kept.get(e.at); if (old) { kept.delete(e.at); kept.set(e.at, old); return old; }
    const p = ask(h.leavesAt + e.at, e.long, 'leaf', how).then((b) => unpack(b, h.inner)).then(readDirectory); kept.set(e.at, p); p.catch(() => kept.delete(e.at));
    if (kept.size > leaves) kept.delete(kept.keys().next().value); return p;
  };
  /** Where a tile lies: { from, long } in the file, or null. */
  const where = async (z, x, y, how) => {
    const { h, root } = await opened(how); if (z < h.least || z > h.most) return null; const id = tileId(z, x, y);
    for (let d = root, depth = 0; depth < 4; depth++) { const e = find(d, id); if (!e) return null; if (!e.leaf) return { from: h.tilesAt + e.at, long: e.long }; d = await leaf(h, e, how); }
    throw new Error('pmtiles: leaves without end');
  };
  const packed = async (z, x, y, how) => { const e = await where(z, x, y, how); if (!e) return null; const { h } = await opened(how); return { bytes: await ask(e.from, e.long, 'tile', how), way: h.outer }; };
  return { opened, where, packed, tile: async (...tile) => { const p = await packed(...tile); return p && unpack(p.bytes, p.way); } };
}
