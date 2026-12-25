import { STEP, four, paint, u8 } from '../row.js';
import { STEP_P, STEP_S } from './kinds.js';

/** A lot of an old quarter as 64 bytes, read by quarter-shader.js: the words are those of ../world/row.js, but 1: what stands there (BIT in kinds.js), height of a storey and of the parapets; and 3 without wings. */
export function writeQuarter(out, o, h, u, v) {
  const turn = Math.round((((Math.atan2(h.fx, h.fy) / (2 * Math.PI)) % 1) + 1) * 65536) & 65535, at = (q) => Math.min(65535, Math.max(0, Math.round(q * 65536)));
  out[o] = (at(u) | (at(v) << 16)) >>> 0;
  out[o + 1] = (turn | ((h.seed & 65535) << 16)) >>> 0;
  out[o + 2] = four(u8(h.w, STEP), u8(h.d, STEP), u8(h.H, 0.05), u8(h.pitch, 0.01));
  out[o + 3] = four(h.form, 0, u8(h.floor, 0.02), (h.storeys & 15) | (h.style << 4));
  out[o + 4] = h.what;
  out[o + 5] = four(u8(h.hs, STEP_S), u8(h.parapet, STEP_P), 0, 0);
  out[o + 6] = out[o + 7] = 0;
  out[o + 8] = paint(h.wall, h.paint);
  out[o + 9] = paint(h.wall2, h.paint2);
  out[o + 10] = paint(h.roof, h.roofRgb);
  out[o + 11] = four(h.trim, h.door, h.shutter, h.windows);
  out[o + 12] = 0;
  out[o + 13] = four(0, 0, 0, h.marks);
  out[o + 14] = four(h.evening, 0, 0, h.lamp);
  out[o + 15] = four(0, 0, 0, u8(h.reach, 0.25));
}
