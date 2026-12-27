import '../pace/give-back.js';
import { TERRA_CACHE } from '../../fly-constants.js';
import { isImageryGap } from '../../imagery-gap.js';
import { fetchTile } from '../pace/lines.js';
import { PX, balance, encode, wear } from './photo-balance.js';

/**
 * One page of sharp ground: { id, url, ref } for a tile up to z16, and
 * { id, url, base: { url, ref, at } } for a finer one. Answers { id, data },
 * { id, gap } where the provider has no picture, or { id, error }. Shares the
 * terrain's own store of tiles, so nothing is downloaded twice.
 */
const TIMEOUT_MS = 12000, KEEP = 48;
let store = null;
const gaps = new Set(), bases = new Map();
const canvas = new OffscreenCanvas(PX, PX), pen = canvas.getContext('2d', { willReadFrequently: true });

async function blobOf(url, near) {
  if (gaps.has(url)) return null;
  store ??= globalThis.caches ? caches.open(TERRA_CACHE.name).catch(() => null) : Promise.resolve(null);
  const cache = await store, hit = await cache?.match(url).catch(() => null);
  let blob = hit && (await hit.blob());
  if (!blob) {
    const res = await fetchTile(url, { mode: 'cors', credentials: 'omit', signal: AbortSignal.timeout(near ? TIMEOUT_MS : 3 * TIMEOUT_MS), ...(near && { priority: 'high' }) }); // far pages wait at the end of the line (pace/lines.js)
    if (!res.ok) throw new Error(`photo ${res.status}`);
    blob = await res.blob();
    if (!(await isImageryGap(blob))) cache?.put(url, new Response(blob, { headers: { 'content-type': blob.type } })).catch(() => {});
  }
  if (!(await isImageryGap(blob))) return blob;
  gaps.add(url);
  return null;
}

async function picture(url, near) {
  const blob = await blobOf(url, near);
  if (!blob) return null;
  const image = await createImageBitmap(blob);
  pen.drawImage(image, 0, 0, PX, PX);
  image.close();
  return pen.getImageData(0, 0, PX, PX).data;
}

/** The balanced z16 picture that several pages share. */
function baseOf({ url, ref }) {
  let b = bases.get(url);
  if (b && (b.ref || !ref)) { bases.delete(url); bases.set(url, b); return b.made; }
  b = { ref: !!ref, made: picture(url).then((p) => p && balance(p, ref)) };
  b.made.catch(() => { if (bases.get(url) === b) bases.delete(url); });
  bases.set(url, b);
  if (bases.size > KEEP) bases.delete(bases.keys().next().value);
  return b.made;
}

self.onmessage = async ({ data: { id, url, ref, base, near } }) => {
  try {
    const under = base && (await baseOf(base)), own = await picture(url, near);
    if (!own) { self.postMessage({ id, gap: true }); return; }
    const data = encode(under ? wear(own, under, base.at) : balance(own, base ? base.ref : ref));
    self.postMessage({ id, data }, [data.buffer]);
  } catch (e) {
    self.postMessage({ id, error: String(e?.message ?? e) });
  }
};
