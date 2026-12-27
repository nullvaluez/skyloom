import '../pace/give-back.js';
import { fetchAgain } from '../fetch-again.js';

/** Decodes one picture of a cabin's surface to RGBA8, for the graphics card to compress (skin.js). Its planes lie side by side in one grey picture. */
const canvas = new OffscreenCanvas(1, 1), ctx = canvas.getContext('2d', { willReadFrequently: true }), STRIP = 256;

async function eachStrip(url, visit) {
  const bitmap = await createImageBitmap(await fetchAgain(url, 'blob'), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), { width, height } = bitmap;
  canvas.width = width;
  canvas.height = Math.min(STRIP, height);
  for (let y = 0; y < height; y += STRIP) {
    const rows = Math.min(STRIP, height - y);
    ctx.clearRect(0, 0, width, rows);
    ctx.drawImage(bitmap, 0, y, width, rows, 0, 0, width, rows);
    visit(new Uint32Array(ctx.getImageData(0, 0, width, rows).data.buffer), y, rows, width);
  }
  bitmap.close();
}

self.onmessage = async ({ data: { file, alpha, planes, w, h } }) => {
  try {
    const pixels = new Uint32Array(w * h);
    // Whole pixels as one number: red is its lowest byte.
    if (planes) {
      if (planes < 4) pixels.fill(0xff000000);
      await eachStrip(file, (from, y0, rows, width) => {
        for (let p = 0; p < planes; p++) {
          const ox = (p & 1) * w, oy = (p >> 1) * h, shift = 8 * p;
          for (let y = Math.max(y0, oy); y < Math.min(y0 + rows, oy + h); y++) for (let x = 0, a = (y - y0) * width + ox, b = (y - oy) * w; x < w; x++) pixels[b + x] |= (from[a + x] & 255) << shift;
        }
      });
    } else await eachStrip(file, (from, y0) => { pixels.set(from, y0 * w); });
    if (alpha) await eachStrip(alpha, (from, y0, rows) => { for (let i = 0, at = y0 * w; i < rows * w; i++) pixels[at + i] = (pixels[at + i] & 0xffffff) | ((from[i] & 255) << 24); });
    const bytes = new Uint8Array(pixels.buffer);
    self.postMessage({ pixels: bytes }, [bytes.buffer]);
  } catch (error) {
    self.postMessage({ error: String(error?.message ?? error) });
  }
};
