import { STEP, four, paint, s8, u8 } from '../row.js';
import { STEP2, STEP_H } from './kinds.js';

/**
 * A house of the world as 64 bytes, read by world-shader.js. The words are those of ../row.js, but for
 *
 *   1  wing A: x w out (STEP2) H (STEP_H) | wing B the same | balconies and porch (OUTSIDE), their depth (.02), rail (RAIL), width as a share | as there
 *   3  wing depths (STEP2), wing forms | eave, verge (.01), what stands on it (TOP), marks (NOTE) | as there | what stands behind it: as there
 *
 * On a flat roof the pitch is the height of its parapet in metres.
 */
export function writeWorld(out, o, h, u, v) {
  const turn = Math.round((((Math.atan2(h.fx, h.fy) / (2 * Math.PI)) % 1) + 1) * 65536) & 65535, { bodyA: A, bodyB: B, behind: R } = h, wing = (w) => (w ? four(s8(w.x, STEP2), u8(w.w, STEP2), s8(w.out, STEP2), u8(w.H, STEP_H)) : 0);
  out[o] = ((Math.min(65535, Math.max(0, Math.round(u * 65536)))) | (Math.min(65535, Math.max(0, Math.round(v * 65536))) << 16)) >>> 0;
  out[o + 1] = (turn | ((h.seed & 65535) << 16)) >>> 0;
  out[o + 2] = four(u8(h.w, STEP), u8(h.d, STEP), u8(h.H, 0.05), u8(h.pitch, 0.01));
  out[o + 3] = four(h.form, 0, u8(h.floor, 0.02), (h.storeys & 15) | (h.style << 4));
  out[o + 4] = wing(A);
  out[o + 5] = wing(B);
  out[o + 6] = four(h.outside ?? 0, u8(h.deep ?? 0, 0.02), h.rail ?? 0, u8(h.wide ?? 1, 1 / 255));
  out[o + 7] = four(h.chimney ?? 0, u8(h.chimneyM ?? 0, 0.01), (h.dormers ?? 0) | ((h.dormerKind ?? 0) << 4), u8(h.dormerM ?? 0, 0.02));
  out[o + 8] = paint(h.wall, h.paint);
  out[o + 9] = paint(h.wall2, h.paint2);
  out[o + 10] = paint(h.roof, h.roofRgb);
  out[o + 11] = four(h.trim, h.door, h.shutter, h.windows);
  out[o + 12] = four(u8(A?.d ?? 0, STEP2), u8(B?.d ?? 0, STEP2), A?.form ?? 0, B?.form ?? 0);
  out[o + 13] = four(u8(h.eave ?? 0, 0.01), u8(h.verge ?? 0, 0.01), h.top ?? 0, h.marks ?? 0);
  out[o + 14] = four(h.evening ?? 128, h.christmas ?? 0, h.lights ?? 0, (h.lamp ?? 0) | (h.glow ?? 0) | ((h.when ?? 0) << 4));
  out[o + 15] = four(s8(R?.x ?? 0, 0.1), u8(R?.w ?? 0, 0.06), u8(R?.out ?? 0, 0.05), u8(h.reach, 0.25));
}
