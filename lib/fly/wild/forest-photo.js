/** WILD EARTH B (FOREST): the ground photo under a tile, as the forest wears it. Runs in the vector worker. */
import { balanceCanopyPhoto } from '../canopy-balance.js';
import { fetchTile } from '../finish/pace/lines.js';
import { TERRA_CACHE } from '../fly-constants.js';
import { isImageryGap } from '../imagery-gap.js';

export const PHOTO = 128;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const enc = (v) => Math.round(255 * clamp(v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055, 0, 1));

/** Season and a soft copy of the ground photo, as one atlas slot. */
export function buildPhotoSlot(img, cover, leafRatio) {
  const S = img.size, out = new Uint8Array(S * S * 4), f = S / 32; let sr = 0, sg = 0, sw = 0;
  for (let cy = 0; cy < 32; cy++) for (let cx = 0; cx < 32; cx++) {
    const w = cover[cy * 32 + cx]; if (!w) continue; sw += w;
    for (let j = 0; j < f; j += 2) for (let i = 0; i < f; i += 2) { const o = ((cy * f + j) * S + cx * f + i) * 3; sr += img.rgb[o] * w; sg += img.rgb[o + 1] * w; }
  }
  let leaf = 1, judged = false;
  if (sw / 255 >= 12 && sr > 0) { const t = clamp((sg / sr - leafRatio[0]) / (leafRatio[1] - leafRatio[0]), 0, 1); leaf = t * t * (3 - 2 * t); judged = true; }
  // 3 x 3 in linear light: a crown takes the colour of its neighbourhood, not of one photographed shadow.
  const row = new Float32Array(S * S * 3);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 3; c++) { const o = y * S * 3; row[o + x * 3 + c] = (LIN[img.rgb[o + Math.max(0, x - 1) * 3 + c]] + 2 * LIN[img.rgb[o + x * 3 + c]] + LIN[img.rgb[o + Math.min(S - 1, x + 1) * 3 + c]]) / 4; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, a = (Math.max(0, y - 1) * S + x) * 3, b = (y * S + x) * 3, d = (Math.min(S - 1, y + 1) * S + x) * 3;
    for (let c = 0; c < 3; c++) out[o + c] = enc((row[a + c] + 2 * row[b + c] + row[d + c]) / 4);
    out[o + 3] = 255;
  }
  return { data: out, leaf, judged, green: sr > 0 ? +(sg / sr).toFixed(3) : 0 };
}

/** An imagery tile out of the ground's own store, or over the line that answers first. It is asked before the finest ground (finish/pace/lines.js): with one name and
 *  behind six hundred of those its patience ran out in the queue, three times over, and a place stood without its woods for a minute and a half. */
let store = null;
async function tile(url) {
  store ??= globalThis.caches ? caches.open(TERRA_CACHE.name).catch(() => null) : Promise.resolve(null);
  const cache = await store, hit = await cache?.match(url).catch(() => null); if (hit) return hit.blob();
  const res = await fetchTile(url, { mode: 'cors', credentials: 'omit', signal: AbortSignal.timeout(12000) }); if (!res.ok) throw Error(`photo ${res.status}`);
  const blob = await res.blob(); if (cache && !(await isImageryGap(blob))) cache.put(url, new Response(blob, { headers: { 'content-type': blob.type } })).catch(() => {});
  return blob;
}
/** One imagery tile averaged in linear light into quadrant (qx, qy) of the picture. */
async function quadrant(url, rgb, qx, qy) {
  const bmp = await createImageBitmap(await tile(url)), w = bmp.width, h = bmp.height, q = PHOTO / 2, cx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  cx.drawImage(bmp, 0, 0); bmp.close(); const px = cx.getImageData(0, 0, w, h).data, fx = Math.max(1, Math.floor(w / q)), fy = Math.max(1, Math.floor(h / q));
  for (let y = 0; y < q; y++) for (let x = 0; x < q; x++) {
    let r = 0, g = 0, b = 0; const x0 = Math.floor(x * w / q), y0 = Math.floor(y * h / q);
    for (let j = 0; j < fy; j++) for (let i = 0; i < fx; i++) { const o = ((y0 + j) * w + x0 + i) * 4; r += LIN[px[o]]; g += LIN[px[o + 1]]; b += LIN[px[o + 2]]; }
    const o = ((qy * q + y) * PHOTO + qx * q + x) * 3, n = fx * fy; rgb[o] = enc(r / n); rgb[o + 1] = enc(g / n); rgb[o + 2] = enc(b / n);
  }
}
const picture = async (urls) => { const rgb = new Uint8Array(PHOTO * PHOTO * 3); await Promise.all(urls.map((u, i) => quadrant(u, rgb, i & 1, i >> 1))); return rgb; };
const early = new Map();
/** WILD_COVER: start on a tile's picture before its trees are placed. The same pixels, sooner. */
export function startPhoto(urls) {
  const key = urls.join(); if (early.has(key)) return;
  early.set(key, picture(urls).catch(() => null)); if (early.size > 96) early.delete(early.keys().next().value);
}
/** FINISH LINE (NATURE): the same picture for the one who plants; forestPhoto() finds it here again. Never waits longer than its answer is worth. */
export async function photoPixels(urls) {
  const key = urls.join(); if (!early.has(key)) startPhoto(urls);
  return await Promise.race([early.get(key), new Promise((r) => setTimeout(r, 6000, null))]);
}
/** { urls: four tiles one zoom deeper, ref: the colour reference region or null, cover, leafRatio } */
export async function forestPhoto({ urls, ref, cover, leafRatio }) {
  const key = urls.join(), rgb = (await early.get(key)) ?? await picture(urls); early.delete(key);
  let img = { size: PHOTO, rgb }; if (ref) img = balanceCanopyPhoto(img, ref);
  return buildPhotoSlot(img, cover, leafRatio);
}
