/**
 * One home as 64 bytes: written by the worker (styles.js decides the numbers),
 * read by the vertex shader (house-shader.js). Four texels of RGBA32UI.
 *
 *   0  place in the tile u16 v16 | turn 16, seed 16 | W D (STEP) H (.05) pitch (.01) | form, tile slot, floor (.02), storeys + 16 * style
 *   1  wing A: x w (.1, .06) out (.05) H (.05) | wing B the same | porch from to (.1) depth (.02) kind + 8 * whose front it stands at (DOOR) | chimney place + 8 * where along its wall the garage opens (32nds, 0: all of the wall is its), its size (.01), dormers count + 16 * kind, their width (.02)
 *   2  wall kind and paint | second wall kind and paint | roof kind and paint | trim, door, shutters, windows
 *   3  wing depths A B (.1), wing forms A B | garage doors + 4 * which wall (SIDE) + 16 * kind + 64 * whose (GATE), bay window x (.1), its width (.02), marks | light: evening, christmas (XMAS), its colours + 8 * what stands on the lawn (SCENES in lights.js), lamp (GLOW) + 16 * when they come on (yule.js) | rear wing: x w (.1, .06) out (.05), and the way to the kerb (.25)
 *
 * Forms: 1 ridge runs back to front, 2 hipped, 4 half of that (of the body of such a home: its garage door is for one car), 8 there is one, 16 flat behind a parapet;
 * in wing A's also 32 the rear wing is as high as the house, 64 it is hipped.
 *
 * TOLD (bit 1 of the style, and not a house of the world): a laser has told the roofs of this home (../numbers/laser/), and every body has a height, a slope and
 * a place of its own. Such a home has no dormers and no bay window; their bytes hold what is new:
 *   1  wings: w (.1), how far their middle lies before that of the body (.1) | chimney place, pitch of A, of B, of the third (.01)
 *   3  garage doors, H of the third wing (.05), its depth (.2) * 2 + 1: its ridge runs along the front, marks | third wing: x w (.1), its middle like that of the others
 * A wing may stand anywhere. Form 128 of the body: a large house, places and sizes of its wings in steps twice as wide.
 */
import { LOOK } from './world/kinds.js';
import { writeQuarter } from './quarter/row.js';
import { writeWorld } from './world/row.js';

/** Metres a step of a body's width and depth: 36 m at most, a block of condominiums. */
export const STEP = 0.14;
export const TEXELS = 4, WORDS = TEXELS * 4, ROW_W = 1024, HOMES_A_LINE = ROW_W / TEXELS;
export const FORM = { back: 1, hip: 2, half: 4, on: 8, flat: 16, rearTall: 32, rearHip: 64, wide: 128, narrow: 4 };
export const WALL = { siding: 0, brick: 1, stone: 2, render: 3, boards: 4, shingle: 5, timber: 6, concrete: 7 };
export const ROOF = { shingle: 0, tile: 1, slate: 2, metal: 3, flat: 4, plain: 5, thatch: 6 };
export const PORCH = { none: 0, shed: 1, wide: 2, portico: 3, stoop: 4 };
export const CHIMNEY = { none: 0, left: 1, right: 2, ridge: 3, rear: 4 };
/** What hangs on a home between December and Epiphany, and what burns there besides: the lamp at the door, candles in the windows, a fire. */
export const XMAS = { eaves: 1, gables: 2, porch: 4, shrubs: 8, tree: 16, ridge: 32, icicles: 64, figures: 128 }, GLOW = { lamp: 3, candles: 4, fire: 8 };
/** The style of a home whose roofs a laser has told; the metres a step of its wings' places and sizes. */
export const TOLD = 2, unitOf = (form) => (form & FORM.wide ? 0.2 : 0.1);
/** Whose front the door of a home is in, whose wall its garage opens in, and which wall that is. Nought is how homes are built by lot: the door in the body, the garage in the front of wing A. */
export const DOOR = { body: 0, wingA: 1, wingB: 2, third: 3 }, GATE = { wingA: 0, body: 1, wingB: 2, third: 3 }, SIDE = { front: 0, left: 1, right: 2 };
/** The body of a home, as styles.js leaves it, as one of its wings: { x, w, out: how far its front lies before that of the house, d, H, pitch }. which: of DOOR. */
export const bodyOf = (h, which) => { const q = [null, h.wingA, h.wingB, h.rear][which]; return q ? { x: q.x, w: q.w, out: q.out, d: q.d, H: q.H, pitch: q.pitch ?? h.pitch } : { x: 0, w: h.w, out: 0, d: h.d, H: h.H, pitch: h.pitch }; };
/** Where the garage of a home opens: { x, z: the middle of its doors on the wall, seen from the middle of the body, z to the street; nx, nz: out of it; w: metres of wall } or null. */
export function gateOf(h) {
  const g = h.garage; if (!g?.doors) return null; const q = bodyOf(h, [1, 0, 2, 3][g.on ?? 0]), z1 = h.d / 2 + q.out, t = g.at ? g.at / 32 : 0.5; // DOOR of a GATE
  return g.side ? { x: q.x + (g.side === SIDE.right ? q.w / 2 : -q.w / 2), z: g.side === SIDE.right ? z1 - t * q.d : z1 - (1 - t) * q.d, nx: g.side === SIDE.right ? 1 : -1, nz: 0, w: q.d } : { x: q.x + (t - 0.5) * q.w, z: z1, nx: 0, nz: 1, w: q.w };
}
/**
 * Where people and cars go into a home of North America, out of its row, in its own frame: { door: { x0, x1, deep, kind: of its porch, z: how far its wall lies before the middle of the body, high, slope: of that
 * wall and of the roof over it } or null, garage: { x, z, nx, nz, w as gateOf() has them, doors, narrow, kind } or null, chimney }.
 */
export function entriesOf(rows, o) {
  const b = (i, n) => (rows[o + i] >>> (8 * n)) & 255, s = (i, n) => (rows[o + i] << (24 - 8 * n)) >> 24, told = rows[o + 3] >>> 28 === TOLD, unit = told ? unitOf(b(3, 0)) : 0.1, half = (b(2, 1) * STEP) / 2, doors = b(13, 0) & 3, at = b(7, 0) >> 3, side = (b(13, 0) >> 2) & 3;
  const body = (on) => { // of DOOR
    if (!on) return { x: 0, w: b(2, 0) * STEP, z: half, d: 2 * half, high: b(2, 2) * 0.05, slope: b(2, 3) * 0.01 }; const q = on === 3 ? 15 : 3 + on, d = (on === 3 ? (b(13, 2) >> 1) * 2 : b(12, on - 1)) * unit;
    return { x: s(q, 0) * unit, w: b(q, 1) * (told ? unit : 0.06), z: told ? s(q, 2) * unit + d / 2 : half + s(q, 2) * 0.05, d, high: b(on === 3 ? 13 : q, on === 3 ? 1 : 3) * 0.05, slope: b(told ? 7 : 2, told ? on : 3) * 0.01 };
  };
  const wall = body(b(6, 3) >> 3), q = body([1, 0, 2, 3][b(13, 0) >> 6]), t = at ? at / 32 : 0.5, nx = side === SIDE.right ? 1 : side === SIDE.left ? -1 : 0;
  return {
    chimney: b(7, 0) & 7, door: b(6, 3) & 7 ? { x0: s(6, 0) * 0.1, x1: s(6, 1) * 0.1, deep: b(6, 2) * 0.02, kind: b(6, 3) & 7, z: wall.z, high: wall.high, slope: wall.slope } : null,
    garage: doors ? { x: nx ? q.x + (nx * q.w) / 2 : q.x + (t - 0.5) * q.w, z: nx > 0 ? q.z - t * q.d : nx ? q.z - (1 - t) * q.d : q.z, nx, nz: nx ? 0 : 1, w: nx ? q.d : q.w, doors, narrow: !!(b(3, 0) & FORM.narrow), kind: (b(13, 0) >> 4) & 3 } : null,
  };
}
/** Whose is it, where it belongs to no home of the tile (exchange.js). */
export const NOBODY = 65535;
/** Marks of a home. */
export const MARK = { frontOnly: 1, partyLeft: 2, partyRight: 4, foot: 2, bay: 4, /* of a home that stands alone: its second stuff covers the foot of its walls, or only the bay before its front */ deck: 8, shutters: 16, balcony: 32, tank: 64, solar: 128 };

export const u8 = (v, step = 1) => Math.max(0, Math.min(255, Math.round(v / step))), s8 = (v, step = 1) => Math.max(-127, Math.min(127, Math.round(v / step))) & 255;
export const four = (a, b, c, d) => (a | (b << 8) | (c << 16) | (d << 24)) >>> 0;
export const paint = (kind, [r, g, b]) => four(kind, u8(r), u8(g), u8(b));

/** Metres from the ground to the ridge of a home as styles.js leaves it. */
export const topOf = (h) => h.peak ?? h.floor + Math.max(h.H + ((h.form & 1 ? h.w : h.d) / 2) * h.pitch, ...(h.style === TOLD ? [h.wingA, h.wingB, h.rear] : []).map((w) => (w ? w.H + ((w.form & 1 ? w.w : w.d) / 2) * w.pitch : 0)));

/** h: a home as styles.js leaves it; u, v: its place in the tile, 0..1. */
export function writeRow(out, o, h, u, v) {
  if (h.quarter) return writeQuarter(out, o, h, u, v);
  if (h.style & LOOK.world) return writeWorld(out, o, h, u, v);
  const turn = Math.round((((Math.atan2(h.fx, h.fy) / (2 * Math.PI)) % 1) + 1) * 65536) & 65535, A = h.wingA, B = h.wingB, P = h.porch, told = h.style === TOLD, unit = unitOf(h.form), mid = (w) => s8(w.out + (h.d - w.d) / 2, unit), wing = (w) => (w ? four(s8(w.x, told ? unit : 0.1), u8(w.w, told ? unit : 0.06), told ? mid(w) : s8(w.out, 0.05), u8(w.H, 0.05)) : 0), deep = (w) => u8(w?.d ?? 0, told ? unit : 0.1);
  out[o] = ((Math.min(65535, Math.max(0, Math.round(u * 65536)))) | (Math.min(65535, Math.max(0, Math.round(v * 65536))) << 16)) >>> 0;
  out[o + 1] = (turn | ((h.seed & 65535) << 16)) >>> 0;
  out[o + 2] = four(u8(h.w, STEP), u8(h.d, STEP), u8(h.H, 0.05), u8(h.pitch, 0.01));
  out[o + 3] = four(h.form | (h.garage?.narrow ? FORM.narrow : 0), 0, u8(h.floor, 0.02), (h.storeys & 15) | (h.style << 4));
  out[o + 4] = wing(A);
  out[o + 5] = wing(B);
  out[o + 6] = P ? four(s8(P.x0, 0.1), s8(P.x1, 0.1), u8(P.deep, 0.02), P.kind | ((P.on ?? 0) << 3)) : 0;
  const G = h.garage, stack = (h.chimney ?? 0) | ((G?.at ?? 0) << 3); out[o + 7] = told ? four(stack, u8(A?.pitch ?? 0, 0.01), u8(B?.pitch ?? 0, 0.01), u8(h.rear?.pitch ?? 0, 0.01)) : four(stack, u8(h.chimneyM ?? 0, 0.01), (h.dormers ?? 0) | ((h.dormerKind ?? 0) << 4), u8(h.dormerM ?? 0, 0.02));
  out[o + 8] = paint(h.wall, h.paint);
  out[o + 9] = paint(h.wall2, h.paint2);
  out[o + 10] = paint(h.roof, h.roofRgb);
  out[o + 11] = four(h.trim, h.door, h.shutter, h.windows);
  const R = h.rear;
  out[o + 12] = four(deep(A), deep(B), (A ? A.form | FORM.on : 0) | (R?.tall ? FORM.rearTall : 0) | (R?.hip || (told && R?.form & FORM.hip) ? FORM.rearHip : 0), B ? B.form | FORM.on : 0);
  out[o + 13] = four((G?.doors ?? 0) | ((G?.side ?? 0) << 2) | ((G?.kind ?? 0) << 4) | ((G?.on ?? 0) << 6), told ? u8(R?.H ?? 0, 0.05) : s8(h.bay?.x ?? 0, 0.1), told ? (R ? Math.min(127, Math.round(R.d / (2 * unit))) * 2 + (R.form & FORM.back ? 0 : 1) : 0) : u8(h.bay?.w ?? 0, 0.02), h.marks ?? 0);
  out[o + 14] = four(h.evening ?? 128, h.christmas ?? 0, h.lights ?? 0, (h.lamp ?? 0) | (h.glow ?? 0) | ((h.when ?? 0) << 4));
  out[o + 15] = four(s8(R?.x ?? 0, told ? unit : 0.1), u8(R?.w ?? 0, told ? unit : 0.06), told ? (R ? mid(R) : 0) : u8(R?.out ?? 0, 0.05), u8(h.reach, 0.25));
}
