import { FORM, MARK, PORCH, STEP, TOLD, entriesOf, unitOf } from './row.js';
import { BODY, LOOK, OUTSIDE, STEP2, STEP_H } from './world/kinds.js';

/**
 * What a home is for feet: its bodies with their roofs, the roof, floor and step of its porch and its deck, out of its row, where the vertex
 * shaders put them (hmPrism and hmOther in house-shader.js, wPrism and wDetail in world/world-shader.js; a number changed there is changed here).
 * Without dormers, chimneys, balconies and posts. Own frame: x to the right of somebody on the street, z towards the street, y over the floor of the
 * ground storey, metres:
 *
 *   x z hw hd     middle and half its size       eave top   the roof over the walls and at the ridge
 *   along         the ridge runs along x         hip        its ends slope too
 *   over verge    the roof beyond the walls,     lean       1 or -1: one slope, high on that side of the ridge's way
 *                 at the eaves and at the ends   foot       its underside    kind   what a floor is made of
 *
 * null: a lot of an old quarter, whose row says other things.
 */
export function solidsOf(rows, o) {
  const b = (i, n) => (rows[o + i] >>> (8 * n)) & 255, s = (i, n) => (rows[o + i] << (24 - 8 * n)) >> 24, out = [];
  const W = b(2, 0) * STEP, D = b(2, 1) * STEP, H = b(2, 2) * 0.05, pitch = b(2, 3) * 0.01, form = b(3, 0), floor = b(3, 2) * 0.02, look = rows[o + 3] >>> 28, seed = (rows[o + 1] >>> 16) / 65536, dice = (n) => (seed * n) % 1;
  const add = (x, z, w, d, more) => out.push({ x, z, hw: w / 2, hd: d / 2, along: true, hip: false, lean: 0, over: 0, verge: 0, foot: -Infinity, kind: null, ...more });
  /** A body under a roof. thick: of the roof over its rafters. */
  const body = (x, z, w, d, y, slope, { back, hip = false, flat = false, lean = 0, over, verge, foot = -Infinity, thick }) => {
    let along = !back; if (hip && (along ? w < d : d < w)) along = !along; // a hipped roof has its ridge along the longer side
    if (flat) add(x, z, w, d, { eave: y, top: y, foot }); else add(x, z, w, d, { along, hip, lean, eave: y + thick, top: y + thick + (along ? d : w) * (lean ? 1 : 0.5) * slope, over, verge: hip ? over : verge, foot });
  };
  const slab = (x, z, w, d, y, kind = 'concrete') => add(x, z, w, d, { eave: y, top: y, kind });

  if (look & LOOK.world) {
    const deck = !!(form & BODY.flat), eave = b(13, 0) * 0.01, verge = b(13, 1) * 0.01;
    const one = (x, z, w, d, y, f, slope, over, foot) => { const flat = !!(f & BODY.flat); body(x, z, w, d, y, deck && !flat ? 0.34 : slope, { back: !!(f & BODY.back), hip: !!(f & (BODY.hip | BODY.lantern | BODY.round)) && !(f & BODY.half), flat, lean: f & BODY.shed ? 1 : 0, over: deck ? Math.max(over, 0.25) : over, verge: deck ? 0.2 : verge, foot, thick: 0.12 }); };
    one(0, 0, W, D, H, form, pitch, eave, look & LOOK.open ? -0.3 : -Infinity);
    for (const n of [0, 1]) if (b(12, 2 + n) & BODY.on) { const w = b(4 + n, 1) * STEP2, d = b(12, n) * STEP2, y = b(4 + n, 3) * STEP_H; one(s(4 + n, 0) * STEP2, D / 2 + s(4 + n, 2) * STEP2 - d / 2, w, d, y, b(12, 2 + n), pitch, eave, !n && look & LOOK.gallery ? y - 0.2 : -Infinity); }
    const w = b(15, 1) * 0.06, deep = b(15, 2) * 0.05; if (w > 0.5) one(s(15, 0) * 0.1, -D / 2 - deep / 2 + 0.2, w, deep + 0.4, Math.min(H - 0.2, 2.6), BODY.back, pitch * 0.8, eave * 0.7, -Infinity);
    if (b(6, 0) & OUTSIDE.porch) { const wide = (b(6, 3) / 255) * W, d = b(6, 1) * 0.02, x = wide < 0.8 * W ? (W - wide) * (dice(41) < 0.5 ? -0.5 : 0.5) : 0, hs = H / Math.max(1, b(3, 3) & 15), ya = Math.min(hs + 0.05, 3.05), yb = ya - 0.16 * d - 0.1; add(x, D / 2 + d / 2 + 0.125, wide + 0.4, d + 0.35, { lean: -1, eave: yb, top: ya, foot: yb - 0.16 }); }
    return out;
  }

  const back = (f) => !!(f & FORM.back), hip = (f) => !!(f & FORM.hip), roof = { over: 0.42, verge: 0.28, thick: 0.13 }, told = look === TOLD, unit = unitOf(form);
  body(0, 0, W, D, H, pitch, { ...roof, back: back(form), hip: hip(form) });
  for (const n of [0, 1]) { const f = b(12, 2 + n), d = b(12, n) * (told ? unit : 0.1); if (f & FORM.on) body(s(4 + n, 0) * (told ? unit : 0.1), told ? s(4 + n, 2) * unit : D / 2 + s(4 + n, 2) * 0.05 - d / 2, b(4 + n, 1) * (told ? unit : 0.06), d, b(4 + n, 3) * 0.05, told ? b(7, 1 + n) * 0.01 : pitch * (n ? 1.12 : 1), { ...roof, ...(n && !told && { over: 0.3, verge: 0.24 }), back: back(f), hip: hip(f) }); }
  { const w = b(15, 1) * 0.06, deep = b(15, 2) * 0.05, f = b(12, 2), tall = !!(f & FORM.rearTall), long = (b(13, 2) >> 1) * 2 * unit; if (told) { if (b(15, 1)) body(s(15, 0) * unit, s(15, 2) * unit, b(15, 1) * unit, long, b(13, 1) * 0.05, b(7, 3) * 0.01, { ...roof, back: !(b(13, 2) & 1), hip: !!(f & FORM.rearHip) }); } else if (w > 0.5) body(s(15, 0) * 0.1, -D / 2 - deep / 2 + 0.4, w, deep + 0.8, tall || H < 3.6 ? H - 0.04 : 2.75, pitch * (!tall && H > 3.6 ? 0.62 : 1), { ...roof, back: true, hip: !!(f & FORM.rearHip) && deep + 0.8 >= w }); }
  const { door } = entriesOf(rows, o);
  if (door) {
    const { x0, x1, deep: d, kind, z, high, slope } = door, x = (x0 + x1) / 2, w = x1 - x0;
    slab(x, z + d / 2, w, d, -0.03); slab(x, z + d + 0.2, 1.6, 0.4, -0.03 - floor / 2);
    if (kind === PORCH.portico) body(x, z + d / 2 - 0.3, w, d + 0.6, 2.62, 0.62, { back: true, over: 0.18, verge: 0.1, foot: 2.4, thick: 0.13 });
    else if (kind !== PORCH.stoop) { const ya = Math.min(high + 0.16, 3.1), yb = ya - (high < 3.6 ? (d * slope) / 2 : 0.16 * d + 0.06); add(x, z + d / 2 + 0.135, w + 0.44, d + 0.37, { lean: -1, eave: yb, top: ya, foot: yb - 0.24 }); }
  }
  if (b(13, 3) & MARK.deck) { const w = Math.min(W * 0.45, 5.2), d = 3.2 + 1.2 * dice(11); slab((dice(17) - 0.5) * (W - w) * 0.8, -D / 2 - d / 2, w, d, -0.06); }
  return out;
}

/** The same as columns of building-contact.js, on the map. at: { x, z of its middle, y of its floor over the sea, fx, fz: where it looks, k: map units a true metre }. */
export const columnsOf = (solids, { x, z, y, fx, fz, k }) => solids.map((s) => ({
  x: x + (s.x * fz + s.z * fx) * k, z: z + (s.z * fz - s.x * fx) * k, topY: y + s.top, bottomY: y + s.foot, r: Math.hypot(s.hw + (s.along ? s.verge : s.over), s.hd + (s.along ? s.over : s.verge)) * k,
  box: { ux: fz, uz: -fx, hw: s.hw * k, hd: s.hd * k, eave: y + s.eave, along: s.along, hip: s.hip, lean: s.lean, over: s.over * k, verge: s.verge * k, kind: s.kind },
}));

/** m its floor lies over the land at its middle, as hmRead in house-shader.js has it: on a slope it follows the higher side. at(right, ahead): the land so many metres off. */
export function floorOf(rows, o, at) {
  const W = (rows[o + 2] & 255) * STEP, D = ((rows[o + 2] >>> 8) & 255) * STEP, e = Math.max(W, D) * 0.42, y = at(0, 0), up = Math.max(at(0, e), at(0, -e), at(e, 0), at(-e, 0));
  return 0.8 * Math.max(0, Math.min(up - y, 1.6)) + ((rows[o + 3] >>> 16) & 255) * 0.02;
}
