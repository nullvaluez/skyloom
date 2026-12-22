// Moved out of ground-canopy-photo.js so a worker can use it without the photo fetcher.
import { SCENERY_COLOR } from './fly-constants.js';

const lin8 = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  lin8[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
const srgb8 = new Uint8Array(4097);
for (let i = 0; i < srgb8.length; i++) {
  const v = i / 4096;
  srgb8[i] = Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055));
}

/** Match the terrain's low-frequency ref/local ratio while keeping individual crown detail. */
export function balanceCanopyPhoto(img, ref) {
  const n = ref.size, block = img.size / n;
  if (!Number.isInteger(block) || block < 1) return img;
  const rgb = img.rgb, gain = new Float32Array(n * n * 3);
  const weight = SCENERY_COLOR.approachGain;
  for (let y = 0; y < img.size; y++) {
    for (let x = 0; x < img.size; x++) {
      const cell = (Math.floor(y / block) * n + Math.floor(x / block)) * 3;
      const src = (y * img.size + x) * 3;
      for (let c = 0; c < 3; c++) gain[cell + c] += lin8[rgb[src + c]];
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const cell = (y * n + x) * 3, offset = ref.offset + y * ref.stride + x * 4;
    for (let c = 0; c < 3; c++) {
      const ratio = (lin8[ref.data[offset + c]] + .004) / (gain[cell + c] / (block * block) + .004);
      gain[cell + c] = 1 + weight * (Math.max(.12, Math.min(8, ratio)) - 1);
    }
  }
  // Bilinear interpolation at reference texel centres avoids stamping an 8×8 grid onto the woods.
  const out = new Uint8Array(rgb.length);
  for (let y = 0; y < img.size; y++) {
    const v = Math.max(0, (y + .5) / block - .5), y0 = Math.floor(v), dy = v - y0;
    const row = y0 * n, next = Math.min(n - 1, y0 + 1) * n;
    for (let x = 0; x < img.size; x++) {
      const u = Math.max(0, (x + .5) / block - .5), x0 = Math.floor(u), dx = u - x0;
      const x1 = Math.min(n - 1, x0 + 1), src = (y * img.size + x) * 3;
      for (let c = 0; c < 3; c++) {
        const a = gain[(row + x0) * 3 + c] * (1 - dx) + gain[(row + x1) * 3 + c] * dx;
        const b = gain[(next + x0) * 3 + c] * (1 - dx) + gain[(next + x1) * 3 + c] * dx;
        out[src + c] = srgb8[Math.min(4096, Math.round(4096 * lin8[rgb[src + c]] * (a + dy * (b - a))))];
      }
    }
  }
  return { size: img.size, rgb: out };
}
