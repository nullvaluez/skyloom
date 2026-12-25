/**
 * One home as 64 bytes: written by the worker (styles.js decides the numbers),
 * read by the vertex shader (house-shader.js). Four texels of RGBA32UI.
 *
 *   0  place in the tile u16 v16 | turn 16, seed 16 | W D (STEP) H (.05) pitch (.01) | form, tile slot, floor (.02), storeys + 16 * style
 *   1  wing A: x w (.1, .06) out (.05) H (.05) | wing B the same | porch from to (.1) depth (.02) kind | chimney place, its size (.01), dormers count + 16 * kind, their width (.02)
 *   2  wall kind and paint | second wall kind and paint | roof kind and paint | trim, door, shutters, windows
 *   3  wing depths A B (.1), wing forms A B | garage doors + 16 * kind, bay window x (.1), its width (.02), marks | light: evening, christmas (XMAS), its colours + 8 * what stands on the lawn (SCENES in lights.js), lamp (GLOW) | rear wing: x w (.1, .06) out (.05), and the way to the kerb (.25)
 *
 * Forms: 1 ridge runs back to front, 2 hipped, 4 half of that, 8 there is one, 16 flat behind a parapet;
 * in wing A's also 32 the rear wing is as high as the house, 64 it is hipped.
 */
import { LOOK } from './world/kinds.js';
import { writeQuarter } from './quarter/row.js';
import { writeWorld } from './world/row.js';

/** Metres a step of a body's width and depth: 36 m at most, a block of condominiums. */
export const STEP = 0.14;
export const TEXELS = 4, WORDS = TEXELS * 4, ROW_W = 1024, HOMES_A_LINE = ROW_W / TEXELS;
export const FORM = { back: 1, hip: 2, half: 4, on: 8, flat: 16, rearTall: 32, rearHip: 64 };
export const WALL = { siding: 0, brick: 1, stone: 2, render: 3, boards: 4, shingle: 5, timber: 6, concrete: 7 };
export const ROOF = { shingle: 0, tile: 1, slate: 2, metal: 3, flat: 4, plain: 5, thatch: 6 };
export const PORCH = { none: 0, shed: 1, wide: 2, portico: 3, stoop: 4 };
export const CHIMNEY = { none: 0, left: 1, right: 2, ridge: 3, rear: 4 };
/** What hangs on a home between December and Epiphany, and what burns there besides: the lamp at the door, candles in the windows, a fire. */
export const XMAS = { eaves: 1, gables: 2, porch: 4, shrubs: 8, tree: 16, ridge: 32, icicles: 64, figures: 128 }, GLOW = { lamp: 3, candles: 4, fire: 8 };
/** Marks of a home. */
export const MARK = { frontOnly: 1, partyLeft: 2, partyRight: 4, deck: 8, shutters: 16, balcony: 32, tank: 64, solar: 128 };

export const u8 = (v, step = 1) => Math.max(0, Math.min(255, Math.round(v / step))), s8 = (v, step = 1) => Math.max(-127, Math.min(127, Math.round(v / step))) & 255;
export const four = (a, b, c, d) => (a | (b << 8) | (c << 16) | (d << 24)) >>> 0;
export const paint = (kind, [r, g, b]) => four(kind, u8(r), u8(g), u8(b));

/** h: a home as styles.js leaves it; u, v: its place in the tile, 0..1. */
export function writeRow(out, o, h, u, v) {
  if (h.quarter) return writeQuarter(out, o, h, u, v);
  if (h.style & LOOK.world) return writeWorld(out, o, h, u, v);
  const turn = Math.round((((Math.atan2(h.fx, h.fy) / (2 * Math.PI)) % 1) + 1) * 65536) & 65535, A = h.wingA, B = h.wingB, P = h.porch, wing = (w) => (w ? four(s8(w.x, 0.1), u8(w.w, 0.06), s8(w.out, 0.05), u8(w.H, 0.05)) : 0);
  out[o] = ((Math.min(65535, Math.max(0, Math.round(u * 65536)))) | (Math.min(65535, Math.max(0, Math.round(v * 65536))) << 16)) >>> 0;
  out[o + 1] = (turn | ((h.seed & 65535) << 16)) >>> 0;
  out[o + 2] = four(u8(h.w, STEP), u8(h.d, STEP), u8(h.H, 0.05), u8(h.pitch, 0.01));
  out[o + 3] = four(h.form, 0, u8(h.floor, 0.02), (h.storeys & 15) | (h.style << 4));
  out[o + 4] = wing(A);
  out[o + 5] = wing(B);
  out[o + 6] = P ? four(s8(P.x0, 0.1), s8(P.x1, 0.1), u8(P.deep, 0.02), P.kind) : 0;
  out[o + 7] = four(h.chimney ?? 0, u8(h.chimneyM ?? 0, 0.01), (h.dormers ?? 0) | ((h.dormerKind ?? 0) << 4), u8(h.dormerM ?? 0, 0.02));
  out[o + 8] = paint(h.wall, h.paint);
  out[o + 9] = paint(h.wall2, h.paint2);
  out[o + 10] = paint(h.roof, h.roofRgb);
  out[o + 11] = four(h.trim, h.door, h.shutter, h.windows);
  const R = h.rear;
  out[o + 12] = four(u8(A?.d ?? 0, 0.1), u8(B?.d ?? 0, 0.1), (A ? A.form | FORM.on : 0) | (R?.tall ? FORM.rearTall : 0) | (R?.hip ? FORM.rearHip : 0), B ? B.form | FORM.on : 0);
  out[o + 13] = four((h.garage?.doors ?? 0) | ((h.garage?.kind ?? 0) << 4), s8(h.bay?.x ?? 0, 0.1), u8(h.bay?.w ?? 0, 0.02), h.marks ?? 0);
  out[o + 14] = four(h.evening ?? 128, h.christmas ?? 0, h.lights ?? 0, (h.lamp ?? 0) | (h.glow ?? 0));
  out[o + 15] = four(s8(R?.x ?? 0, 0.1), u8(R?.w ?? 0, 0.06), u8(R?.out ?? 0, 0.05), u8(h.reach, 0.25));
}
