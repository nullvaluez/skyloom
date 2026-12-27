import '../pace/give-back.js';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { TERRA_CACHE, TILE_PIPELINE } from '../../fly-constants.js';
import { isImageryGap } from '../../imagery-gap.js';
import { fetchTile } from '../pace/lines.js';
import { bedOf, MURKY, paintWater } from './bed.js';
import { breakers, exposure, packBed, solveSwell } from './swell.js';

/**
 * What the wide sea sends here: the water of 3 x 3 map tiles of zoom 8 (some 350 km) says which of the waters are open. A harbour, a river and a
 * lagoon get none of the ocean's swell, and where no swell comes from afar the wind has only as much water as there is (JONSWAP).
 */
const WIDE_Z = 8, WIDE_N = 3, WIDE_PX = 192;
const wideOf = (() => { let last = null; return (cx, cy, swell, metre) => {
  const x0 = Math.round(cx * 2 ** WIDE_Z - WIDE_N / 2), y0 = Math.round(cy * 2 ** WIDE_Z - WIDE_N / 2), key = [x0, y0, swell.toward, swell.wind].join(); if (last?.key === key) return last.made;
  const made = (async () => {
    const w = WIDE_N * WIDE_PX, wrap = 2 ** WIDE_Z, tiles = Array.from({ length: WIDE_N ** 2 }, (_, i) => [i % WIDE_N, Math.floor(i / WIDE_N)]);
    const features = (await Promise.all(tiles.map(async ([i, j]) => { const X = (((x0 + i) % wrap) + wrap) % wrap, Y = y0 + j; if (Y < 0 || Y >= wrap) return []; return (await waterOf(`${WIDE_Z}/${X}/${Y}`, WIDE_Z, X, Y)).map((rings) => ({ box: [i * WIDE_PX, j * WIDE_PX, (i + 1) * WIDE_PX, (j + 1) * WIDE_PX], rings: rings.map((r) => r.map((v, q) => (v + (q & 1 ? j : i)) * WIDE_PX)) })); }))).flat();
    const wet = paintWater(features, w, w), reach = new Float32Array(w * w), seen = exposure(wet, w, w, swell.toward, undefined, reach, metre / 2 ** WIDE_Z / WIDE_PX), out = new Float32Array(w * w);
    for (let i = 0; i < out.length; i++) out[i] = swell.local ? Math.min(1, (0.0016 * Math.sqrt(reach[i] / 9.81) * swell.wind) / Math.max(0.1, swell.height)) : seen[i] * Math.min(1, Math.max(0, (reach[i] - 2e4) / 6e4));
    // Water too narrow for this map gets what the water next to it gets, fading over a few cells.
    for (let pass = 0; pass < 2; pass++) for (let y = 1; y < w - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!wet[i]) out[i] = Math.max(out[i], 0.6 * Math.max(out[i - 1], out[i + 1], out[i - w], out[i + w])); }
    return (u, v) => { const fx = Math.min(w - 1.001, Math.max(0, (u * 2 ** WIDE_Z - x0) * WIDE_PX - 0.5)), fy = Math.min(w - 1.001, Math.max(0, (v * 2 ** WIDE_Z - y0) * WIDE_PX - 0.5)), x = fx | 0, y = fy | 0, a = fx - x, b = fy - y, i = y * w + x; return (out[i] * (1 - a) + out[i + 1] * a) * (1 - b) + (out[i + w] * (1 - a) + out[i + w + 1] * a) * b; };
  })();
  made.catch(() => { if (last?.made === made) last = null; }); last = { key, made }; return made;
}; })();

/**
 * One window of the sea's bed (bed-map.js): { id, epoch, z, x, y, n, first, photo, cell, clear, swell: { toward, periodS, height } } for n x n map tiles from
 * x, y of zoom z, which may be halves of a tile. first: the picture waits for it, so nothing is waited for long. Answers { id, data, surf (swell.js, breakers), seen, ms, short }, { id, dry } where there is no water, or { id, bare } where none of its photographs has come yet; and { id, busy } between its steps. The photograph and the map's tiles come from
 * the stores the ground fills, so little is downloaded twice. short: some of the photograph was late, a coarser one stands in for it.
 */
const TILEJSON = 'https://tiles.openfreemap.org/planet', PX = 256, KEEP = 96, TIMEOUT_MS = 12000;
const canvas = new OffscreenCanvas(PX, PX), pen = canvas.getContext('2d', { willReadFrequently: true });
const kept = (make) => { const m = new Map(); return (key, ...a) => { let p = m.get(key); if (p) { m.delete(key); m.set(key, p); return p; } p = make(...a); p.catch(() => m.delete(key)); m.set(key, p); if (m.size > KEEP) m.delete(m.keys().next().value); return p; }; };
let photos = null, maps = null, template = null;
const open = (name) => (globalThis.caches ? caches.open(name).catch(() => null) : Promise.resolve(null));

const pictureOf = kept(async (url) => {
  const store = await (photos ??= open(TERRA_CACHE.name)), hit = await store?.match(url).catch(() => null); let blob = hit && (await hit.blob());
  if (!blob) { const res = await fetchTile(url, { mode: 'cors', credentials: 'omit', signal: AbortSignal.timeout(TIMEOUT_MS) }); if (!res.ok) { if (res.status === 404) return null; throw new Error(`photo ${res.status}`); } blob = await res.blob(); if (!(await isImageryGap(blob))) store?.put(url, new Response(blob, { headers: { 'content-type': blob.type } })).catch(() => {}); }
  if (await isImageryGap(blob)) return null;
  const image = await createImageBitmap(blob); pen.drawImage(image, 0, 0, PX, PX); image.close(); return pen.getImageData(0, 0, PX, PX).data;
});
/**
 * The photograph of one tile, or the piece of a coarser one over it where its own is late or missing: a place without a picture is black, and black
 * reads as the deep (the lagoon that was not there after a jump). Answers { p, late }, or null where nobody has one.
 */
const PATIENCE_MS = 1600, soon = (promise, ms) => Promise.race([promise, new Promise((done) => setTimeout(done, ms, undefined))]);
async function photoOf(template, z, X, Y, patience = PATIENCE_MS) {
  const at = (up) => { const url = template.replace('{z}', z - up).replace('{x}', X >> up).replace('{y}', Y >> up); return pictureOf(url, url).catch(() => undefined); };
  const own = await soon(at(0), patience); if (own) return { p: own, late: 0 };
  for (const up of [2, 1, 3, 4]) { // two up is one picture for the whole window, and the ground has it by now
    const p = await soon(at(up), patience); if (!p) continue;
    const out = new Uint8ClampedArray(PX * PX * 4), part = 1 / 2 ** up, x0 = (X & (2 ** up - 1)) * PX * part - 0.5, y0 = (Y & (2 ** up - 1)) * PX * part - 0.5;
    for (let j = 0, o = 0; j < PX; j++) for (let i = 0; i < PX; i++, o += 4) {
      const fx = Math.min(PX - 1.001, Math.max(0, x0 + (i + 0.5) * part)), fy = Math.min(PX - 1.001, Math.max(0, y0 + (j + 0.5) * part)), x = fx | 0, y = fy | 0, a = fx - x, b = fy - y, q = (y * PX + x) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = (p[q + c] * (1 - a) + p[q + 4 + c] * a) * (1 - b) + (p[q + 4 * PX + c] * (1 - a) + p[q + 4 * PX + 4 + c] * a) * b; out[o + 3] = 255;
    }
    return { p: out, late: own === null ? 0 : 1 }; // null: there is none of its own, no need to ask again
  }
  return own === null ? null : { p: null, late: 1 };
}
const waterOf = kept(async (z, x, y) => {
  template ??= fetch(TILEJSON, { signal: AbortSignal.timeout(TIMEOUT_MS) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`TileJSON ${r.status}`)))).then((j) => j.tiles[0]).catch((e) => { template = null; throw e; });
  const url = (await template).replace('{z}', z).replace('{x}', x).replace('{y}', y), store = await (maps ??= open(TILE_PIPELINE.cache.name)), hit = await store?.match(url).catch(() => null);
  let b = hit && hit.headers.get('x-fly-nodata') !== '1' ? await hit.arrayBuffer() : null;
  if (!b?.byteLength) { const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) }); if (res.status === 404 || res.status === 204) return []; if (!res.ok) throw new Error(`map ${res.status}`); b = await res.arrayBuffer(); if (b.byteLength) store?.put(url, new Response(b, { headers: { 'x-cached-at': String(Date.now()) } })).catch(() => {}); }
  const layer = b.byteLength ? new VectorTile(new PbfReader(new Uint8Array(b))).layers.water : null, out = [];
  for (let i = 0; layer && i < layer.length; i++) { const f = layer.feature(i); if (f.type === 3 && f.properties.brunnel !== 'tunnel') out.push(f.loadGeometry().map((ring) => Float32Array.from(ring.flatMap((p) => [p.x / layer.extent, p.y / layer.extent])))); }
  return out;
});

let latest = 0;
self.onmessage = async ({ data: { id, epoch = 0, z, x, y, n, first = false, photo, cell, clear, wet: likely, swell } }) => {
  latest = Math.max(latest, epoch); const busy = () => self.postMessage({ id, busy: true }); busy();
  try {
    // The tiles this window lies on, each with its corner in the window's cells.
    const t0 = performance.now(), w = n * PX, wrap = 2 ** z, tiles = [], X0 = Math.floor(x), Y0 = Math.floor(y), waits = first ? 900 : PATIENCE_MS;
    for (let Y = Y0; Y < y + n; Y++) for (let X = X0; X < x + n; X++) tiles.push([(((X % wrap) + wrap) % wrap), Y, (X - x) * PX, (Y - y) * PX]);
    // Where nobody would believe the photograph (bedOf), nobody asks for it. Where there is water for sure it does not wait for the map to say so.
    const pictures_ = () => (clear > MURKY ? Promise.all(tiles.map(([X, Y]) => (Y < 0 || Y >= wrap ? null : photoOf(photo, z, X, Y, waits)))) : Promise.resolve([]));
    const wide_ = () => wideOf((x + n / 2) / wrap, (y + n / 2) / wrap, swell, cell * PX * wrap), early = likely || first ? pictures_() : null, wide = likely || first ? wide_() : null; early?.catch(() => {}); wide?.catch(() => {});
    const features = (await Promise.all(tiles.map(async ([X, Y, i, j]) => (Y < 0 || Y >= wrap ? [] : (await waterOf(`${z}/${X}/${Y}`, z, X, Y)).map((rings) => ({ box: [i, j, i + PX, j + PX], rings: rings.map((r) => r.map((v, q) => v * PX + (q & 1 ? j : i))) })))))).flat();
    busy(); const water = paintWater(features, w, w); let wet = 0; for (let i = 0; i < water.length; i++) wet += water[i];
    if (wet < (400 * n * n) / 16) { self.postMessage({ id, dry: true }); return; }
    // The picture does not wait for the oceans round about: until they are known the lagoon has its colours and no surf.
    const [pictures, at] = await Promise.all([early ?? pictures_(), first ? soon(wide, 700).catch(() => undefined) : wide ?? wide_()]), rgba = new Uint8ClampedArray(w * w * 4); let short = first && !at ? 1 : 0; if (epoch < latest) return; // the player has gone on
    if (pictures.length && pictures.every((got) => !got?.p) && pictures.some((got) => got?.late)) { self.postMessage({ id, bare: true }); return; } busy();
    pictures.forEach((got, q) => {
      short += got?.late ?? 0; if (!got?.p) return; const [, , i, j] = tiles[q], from = Math.max(0, -i), to = Math.min(PX, w - i);
      for (let r = Math.max(0, -j); r < Math.min(PX, w - j); r++) rgba.set(got.p.subarray((r * PX + from) * 4, (r * PX + to) * 4), ((j + r) * w + i + from) * 4);
    });
    const open = new Float32Array(w * w), k = 1 / (PX * wrap);
    if (at) for (let j = 0; j < w; j += 8) for (let i = 0; i < w; i += 8) { const v = at(x / wrap + (i + 4) * k, y / wrap + (j + 4) * k); for (let q = 0; q < 8; q++) open.fill(v, (j + q) * w + i, (j + q) * w + i + 8); }
    const t1 = performance.now(), bed = bedOf({ rgba, water, w, h: w, cell, clear }), waves = solveSwell({ depth: bed.depth, w, h: w, cell, ...swell, open }), data = packBed(bed, waves, w, w, cell), surf = breakers(waves, w, w);
    self.postMessage({ id, data, surf, seen: bed.seen, short, c0: waves.c0, ms: [Math.round(t1 - t0), Math.round(performance.now() - t1)] }, [data.buffer, surf.buffer]);
  } catch (e) { self.postMessage({ id, error: String(e?.message ?? e) }); }
};
