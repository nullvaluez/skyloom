import './pace/give-back.js';
import { fetchAgain } from './fetch-again.js';
import { encodeChain } from './bcn.js';

/**
 * Turns one layer of a texture pack into compressed mip levels. Planes are
 * stored side by side in one grey image, so no channel loses detail to
 * chroma subsampling and nothing passes through premultiplied alpha.
 */
const canvas = new OffscreenCanvas(1, 1);
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const STRIP = 256;

/** Decode a picture and hand it over in strips: an 8192 sheet is 256 MB once, not three times over, and nothing of it stays. */
async function eachStrip(url, visit) {
  const bitmap = await createImageBitmap(await fetchAgain(url, 'blob'), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const { width, height } = bitmap;
  canvas.width = width;
  canvas.height = Math.min(STRIP, height);
  for (let y = 0; y < height; y += STRIP) {
    const rows = Math.min(STRIP, height - y);
    ctx.clearRect(0, 0, width, rows);
    ctx.drawImage(bitmap, 0, y, width, rows, 0, 0, width, rows);
    visit(ctx.getImageData(0, 0, width, rows).data, y, rows, width);
  }
  bitmap.close();
  canvas.width = canvas.height = 1;
}

self.onmessage = async ({ data: { id, kind, w, h, planes, file, alpha, cutout, raw } }) => {
  try {
    const rgba = new Uint8ClampedArray(w * h * 4);
    if (planes) {
      rgba.fill(255);
      await eachStrip(file, (src, y0, rows, width) => {
        for (let p = 0; p < planes; p++) {
          const ox = (p & 1) * w;
          const oy = (p >> 1) * h;
          for (let y = Math.max(y0, oy); y < Math.min(y0 + rows, oy + h); y++) {
            const from = (y - y0) * width + ox;
            const to = (y - oy) * w;
            for (let x = 0; x < w; x++) rgba[(to + x) * 4 + p] = src[(from + x) * 4];
          }
        }
      });
    } else await eachStrip(file, (src, y0) => { rgba.set(src, y0 * w * 4); });
    if (alpha) await eachStrip(alpha, (src, y0, rows) => { for (let i = 0, at = y0 * w * 4 + 3; i < rows * w; i++) rgba[at + i * 4] = src[i * 4]; });
    const levels = encodeChain(rgba, w, h, kind, { cutout, raw });
    self.postMessage({ id, levels }, levels.map((l) => l.data.buffer));
  } catch (error) {
    self.postMessage({ id, error: String(error?.message ?? error) });
  }
};
