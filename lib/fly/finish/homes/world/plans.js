import { hash } from '../../land/streets.js';
import { COVER, STUFF } from '../towers/kinds.js';
import { BODY, DECK, ETERNIT, LOOK, NOTE, OUTSIDE, PANE, RAIL, TOP, TRIM } from './kinds.js';

/**
 * From the rectangle of a roof and what the atlas says of the region (../../atlas/houses.js) to a house as it is built
 * there: its bodies, roof, walls, windows, balconies and what stands on it. Every number is drawn from the house's own
 * seed, so a tile gives the same street each time. Metres in the house's own frame: x along the street, z to it.
 */
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Paints of walls by name. In the full sun a wall of .5 is white already: what shall look tan reflects .15 to .3. */
export const PAINTS = Object.fromEntries(Object.entries({
  white: '#e8e4da #e2dccb #dcd8cc #ece8de #d6d2c6', chalk: '#efece4 #f1efe9 #eae6da #f0ebe0', cream: '#dccfae #d8c7a4 #e2d8bf #cdb992 #e0d3b8', yellow: '#dcc07c #d6b468 #e0cb96 #cfae6a', ochre: '#cf9f68 #d8b27c #c98a5c #e0c08e #c7955a #dcb98a #d4a574',
  pastel: '#d9c9a0 #c9b7a4 #b9c4b0 #d8b8a0 #c4cbd0 #e0d6bc #cfb0a4 #d6d0c0', bright: '#d98f5a #7fa9b4 #c9705a #e0c06a #8fae7c #d9a9a0 #b8a0c4 #e6dcc4 #cf8a4a #6f9fb0 #e8e2d2 #c96f7a', carib: '#e3b24a #4f9fae #d9705a #7fb27a #e59ab0 #efe8d8 #5f86b8 #e0884a',
  brick: '#8a4a38 #96543f #7d4334 #a3624a #8f5442', darkbrick: '#6b3d33 #744438 #5f3a34 #7d4a3c', rawbrick: '#a65f42 #b26a48 #9a5840 #b8724e #a4674c', buff: '#c2a47a #b89a70 #cbb088 #bfa884', grey: '#8f8a80 #a09a8e #7f7a72 #b0aa9c', stone: '#a89c86 #b5a88e #9a907c #c0b498 #8f8674',
  tuff: '#c9a874 #bf9c68 #d3b688 #b89162 #cdaf7e #c4a06c', limestone: '#d9cba8 #cfc09a #e0d4b4 #d2c3a0', sand: '#cfb68c #d8c29a #c4a87c #dcc6a0 #c9b083', mud: '#a98660 #b08c66 #9c7a56 #b8966c #a37f58', concrete: '#a8a297 #b2aca0 #9c968a #bab4a8', earth: '#9a5a3c #a8683f #8f5638 #b0724a',
  wood: '#6b4426 #7a5030 #5a3a22 #8a6038 #4a3020', oldwood: '#7d7264 #8a7e6e #6e6458 #948876', logs: '#6e4e34 #7d5a3c #5c4230 #86664a', falu: '#7a2f24 #82352a #702a20 #8a3c2e', nordic: '#d9b566 #e6e3da #c9973f #a9b4ac #dcd0a8 #8f9ba0', izba: '#5f86a0 #6d8f6a #c99a4a #8fa9b4 #b0623c #e0d8c0 #4f7488 #a8b88a',
  nile: '#dba79a #a9c4d2 #d9b48c #e2c9a0 #c98f74 #9fbccb #e6d6b8',
  coral: '#d08a6a #dba07c #c9785c #e0b090', clay: '#b9744f #c4835c #ad6846 #cc9068', pink: '#c98d74 #d39b82 #bf7f66 #d8a78e', blue: '#8fb0cf #a9c4dc #7da2c6 #bfd2e2 #96b4d2',
  japan: '#d9d3c5 #c9bfae #b8ab95 #e6e1d6 #a89c8a #cfc4b0 #8a7258', sheet: '#c9c4b8 #8f9ba4 #a8987c #dcd8cc #7f8c84 #b8a690 #6f7a84', iceland: '#e6e4dc #b8473a #3f6f9a #e0c04a #4a7f64 #d8d6ce #2f4f6a #c96a3a', felt: '#e4e1d8 #dcd9d0 #ebe8e0', tile: '#d9d2c8 #c9b8b0 #dcd8d0 #c4a8a0 #e2ddd4',
}).map(([k, v]) => [k, v.split(' ').map(hex)]));
/** Roofs by name, where no photograph has said yet what colour one has. */
export const ROOFS = Object.fromEntries(Object.entries({ red: '#9c4c34', orange: '#b5633c', brown: '#6e4a38', grey: '#7c7c7c', dark: '#4a4c50', silver: '#a6a9a8', rust: '#7d5540', blue: '#42709c', green: '#4d7c60', white: '#dedacf', sand: '#c9b08a', concrete: '#a8a296', straw: '#94794e', black: '#3c3e42', tan: '#a08a6c' }).map(([k, v]) => [k, hex(v)]));
const COVERS = { ...COVER, deck: DECK, eternit: ETERNIT };

const tables = new Map();
/** 'plaster white 5, brick 2' as [[words], weight]. */
const read = (text) => tables.get(text) ?? tables.set(text, text.split(',').map((s) => { const q = s.trim().split(/\s+/), w = Number(q.at(-1)); return Number.isNaN(w) ? [q, 1] : [q.slice(0, -1), w]; })).get(text);
export function draw(text, r) { const rows = read(text); let left = r * rows.reduce((a, b) => a + b[1], 0); for (const [words, w] of rows) if ((left -= w) < 0) return words; return rows.at(-1)[0]; }
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

/** The photograph shows a roof in full sun and through haze: what it is made of keeps its hue, stronger, and as much light as such a roof sends back. */
export function roofTone(cover, rgb, r) {
  const m = (rgb[0] + rgb[1] + rgb[2]) / 3 || 1, hue = rgb.map((v) => v / m), turn = (by, own, share) => hue.map((v, i) => (1 + (v - 1) * by) * (1 - share) + own[i] * share), dice = 0.93 + 0.14 * r;
  const [light, tone] = cover === COVER.clay ? [clamp(m * 0.8, 78, 122), turn(1.3, [1.44, 0.87, 0.64], 0.72)] : cover === COVER.asian || cover === COVER.slate ? [clamp(m * 0.64, 60, 104), turn(0.9, [0.95, 1, 1.07], 0.45)] : cover === COVER.glazed ? [clamp(m * 0.8, 80, 130), turn(1.7, [1, 1, 1], 0.1)]
    : cover === COVER.thatch ? [clamp(m * 0.8, 88, 120), [1.2, 1, 0.72]] : cover === DECK ? [clamp(m * 0.96, 108, 205), turn(1, [1.02, 1, 0.96], 0.25)] : cover === COVER.tin || cover === COVER.seam || cover === ETERNIT ? [clamp(m * 0.88, 84, 176), turn(1.35, [1, 1, 1], 0.08)] : [clamp(m * 0.7, 74, 122), turn(1.1, [1.02, 1, 0.97], 0.3)];
  return tone.map((v) => clamp(v * light * dice, 0, 235));
}
/** What the colour of a roof says about it here: red ones are tiles, blue and green ones sheet metal, the rest what is usual. */
function coverOf(S, rgb) {
  const m = (rgb[0] + rgb[1] + rgb[2]) / 3 || 1, warm = (rgb[0] - rgb[2]) / m;
  return COVERS[warm > 0.2 ? S.warm : warm < -0.12 || rgb[1] - (rgb[0] + rgb[2]) / 2 > 0.07 * m ? S.blue ?? S.cool : S.cool];
}

/** Room for a wing on a deck: a little inside the walls below it, or both would lie in one plane. */
const inset = (w) => ({ ...w, w: w.w - 0.08, d: w.d - 0.08, out: w.out - 0.04 });
const PLANS = {
  /** A flat roof one lives on: storeys, one more over a part of it, the head of the stairs, tanks. */
  cube({ o, W, D, S, r, has, span, n }) {
    let low = n; o.form = BODY.flat; o.pitch = span(S.parapet ?? [0.35, 0.95], 9);
    if (n > 1 && W * D > 64 && has(S.partial ?? 0.36, 40)) { low = n - 1; const f = 0.45 + 0.35 * r(42), side = r(43) < 0.5; o.bodyA = inset(side ? { x: (r(44) < 0.5 ? -1 : 1) * (W - W * f) / 2, w: W * f, d: D, out: 0 } : { x: 0, w: W, d: D * f, out: -(D - D * f) }); Object.assign(o.bodyA, { H: n * o.hs, form: BODY.flat | BODY.on }); }
    o.storeys = low; o.H = low * o.hs; const on = o.bodyA ?? { x: 0, w: W, d: D, out: 0 };
    if (has(S.head ?? 0.45, 41) && on.w > 5 && on.d > 5) { const w = span([2.5, 3.3], 45), d = span([2.9, 3.8], 46); o.bodyB = { x: on.x + (r(47) < 0.5 ? -1 : 1) * (on.w / 2 - w / 2 - 0.35), w, d, out: on.out - (r(48) < 0.6 ? on.d - d - 0.35 : 0.35), H: n * o.hs + 2.35, form: BODY.flat | BODY.on }; }
    if (!o.bodyA && has(S.stubs, 49)) o.top |= TOP.stubs; if (has(S.tank, 50)) o.top |= TOP.tank; if (has(S.steps, 51) && low > 1) o.top |= TOP.steps;
  },
  /** Two slopes: along the street or with the gable to it, a wing across a large plan, a low annex at one end. */
  gable({ o, W, D, S, r, has, span, n, at }) {
    const front = has(S.front, 52) && D > W * 0.72; let back = front || D > W * 1.08, [w, d] = [W, D]; o.pitch = span(S.pitch, 9); o.eave = span(S.eave ?? [0.3, 0.5], 53); o.verge = span(S.verge ?? [0.1, 0.3], 54);
    o.H = n * o.hs - (o.pitch > 0.9 ? 0.3 : 0); o.storeys = n; const half = has(S.half, 55) ? BODY.half : 0;
    if (!back && W > 12.5 && has(S.annex ?? 0.25, 56)) { const a = span([3.4, 5.2], 57), s = r(58) < 0.5 ? -1 : 1, deep = D * span([0.55, 0.85], 59); w = W - a; at.x = -s * a / 2; o.bodyB = { x: s * (w / 2 + a / 2 - 0.05), w: a + 0.1, d: deep, out: -(D - deep) * r(60), H: 2.5, form: BODY.on | (r(74) < 0.5 ? BODY.flat : 0) }; }
    else if (W * D > 150 && Math.min(W, D) > 9 && r(75) < 0.6) { const s = r(76) < 0.5 ? -1 : 1, c = clamp(W * 0.42, 5, 8); d = D * span([0.58, 0.7], 77); at.z = -(D - d) / 2; back = false; o.bodyA = { x: s * (W - c) / 2, w: c, d: D - 0.1, out: D - d, H: o.H - 0.02, form: BODY.back | BODY.on | half }; }
    Object.assign(o, { w, d, form: (back ? BODY.back : 0) | (has(S.hip, 78) && !half ? BODY.hip : half) });
  },
  hip(q) { PLANS.gable({ ...q, S: { ...q.S, hip: 1, half: 0, annex: (q.S.annex ?? 0.25) * 0.5, front: 0 } }); },
  /** The Alps: a wide low gable far over the walls, wood over white, balconies across the whole front. */
  chalet({ o, W, D, r, span, n, S }) {
    const back = D > W * 0.8; Object.assign(o, { form: back ? BODY.back : 0, pitch: span(S.low ?? [0.36, 0.5], 9), eave: span([0.85, 1.25], 53), verge: span([0.9, 1.45], 54), storeys: Math.max(2, n), H: Math.max(2, n) * 2.62 });
    o.outside = r(62) < 0.12 ? 0 : OUTSIDE.first | (o.storeys > 2 || back && r(61) < 0.45 ? OUTSIDE.second : 0); Object.assign(o, { deep: span([1.05, 1.35], 63), wide: r(64) < 0.7 ? 0.98 : 0.6, rail: RAIL.boards }); if (r(65) < 0.78) o.style |= LOOK.upper;
  },
  /** Japan: a storey under tiles on a wider one whose roof runs round it. */
  japanese({ o, W, D, r, span, n, S, at }) {
    o.pitch = span(S.pitch, 9); o.eave = span([0.5, 0.75], 53); o.verge = span([0.35, 0.6], 54); const kind = r(66) < 0.34 ? BODY.lantern : r(66) < 0.8 ? 0 : BODY.hip;
    if (n < 2 || W * D < 46) { Object.assign(o, { form: (D > W * 1.08 ? BODY.back : 0) | kind, storeys: n, H: n * 2.8 }); return; }
    const w = W - span([0.9, 2.6], 67), d = D - span([0.9, 2], 68); at.x = (r(69) - 0.5) * (W - w) * 0.8; at.z = (r(70) - 0.6) * (D - d) * 0.6;
    Object.assign(o, { w, d, form: (d > w * 1.08 ? BODY.back : 0) | kind, storeys: 2, H: 5.5, bodyA: { x: -at.x, w: W, d: D, out: (D - d) / 2 - at.z, H: 2.72, form: BODY.hip | BODY.on } });
  },
  /** The tropics: a roof on posts round the house, against sun and rain. */
  gallery({ o, W, D, r, span, S }) {
    const out = Math.min(span([1.1, 1.7], 67), Math.min(W, D) * 0.2), w = W - 2 * out, d = D - 2 * out; o.pitch = span(S.pitch, 9);
    Object.assign(o, { style: o.style | LOOK.gallery, w, d, eave: 0.5, verge: 0.4, storeys: 1, H: 2.5 + out * o.pitch + 0.25, form: (d > w * 1.05 ? BODY.back : 0) | (r(66) < 0.6 ? BODY.hip : r(66) < 0.8 ? BODY.lantern : 0), bodyA: { x: 0, w: W, d: D, out, H: 2.4, form: BODY.hip | BODY.on } });
  },
  /** On posts above water, mud and snakes. */
  stilt(q) { const { o, span, W, D } = q; PLANS.gable({ ...q, n: 1, S: { ...q.S, annex: 0, half: 0 } }); o.style |= LOOK.open; o.floor = span([1.5, 2.5], 71); if (W * D > 40) Object.assign(o, { outside: OUTSIDE.porch, deep: 1.7, wide: 0.8 }); },
  /** Russia: logs or boards, three windows in the gable to the street, the yard house behind under the same ridge. */
  izba({ o, W, D, r, span, S, at }) {
    const back = D > W * 0.86; Object.assign(o, { form: back ? BODY.back : 0, pitch: span([0.72, 0.98], 9), eave: span([0.4, 0.6], 53), verge: span([0.4, 0.6], 54), storeys: 1, H: span([2.6, 3.05], 63) }); if (r(65) < (S.gables ?? 0.6)) o.marks |= NOTE.gables;
    if (back && D > 11) { const d = D * span([0.55, 0.68], 67); at.z = (D - d) / 2; Object.assign(o, { d, behind: { x: 0, w: W * 0.94, out: D - d } }); }
  },
  /** One slope of tin over a room or two. */
  shed({ o, span, D, W, r }) { Object.assign(o, { form: BODY.shed | (r(66) < 0.35 && D > W ? BODY.back : 0), pitch: span([0.07, 0.17], 9), eave: 0.3, verge: 0.2, storeys: 1, H: span([2.3, 2.8], 63) }); },
  /** Round, under a cone of thatch; in Mongolia of felt, low and white. */
  hut({ o, W, D, span }) { const w = Math.min(W, D, 8); Object.assign(o, { w, d: w, form: BODY.round, pitch: span([0.75, 1.1], 9), eave: 0.55, storeys: 1, H: span([1.9, 2.4], 63), windows: PANE.deep }); },
  /** Apulia: a round room of white stone under a grey cone of slabs. */
  trullo({ o, W, D, span, r }) { const w = clamp(Math.min(W, D), 5, 8); Object.assign(o, { w, d: w, form: BODY.round, pitch: span([0.95, 1.2], 9), eave: 0.15, storeys: 1, H: span([2, 2.6], 63), windows: PANE.deep, roof: COVER.slate, roofRgb: pick(PAINTS.grey, r(4)).map((v) => v * 0.72) }); },
  /** The Mara: long and low, rounded at the corners, walls and roof of earth and dung. */
  maasai({ o, span, r }) { Object.assign(o, { w: span([5.2, 7.6], 60), d: span([3.2, 3.9], 61), form: BODY.half | BODY.lantern, pitch: 0.36, eave: 0.02, verge: 0.02, storeys: 1, H: span([1.2, 1.45], 63), windows: PANE.deep, roof: COVER.plain, roofRgb: pick(PAINTS.mud, r(4)).map((v) => v * 0.82) }); },
  ger({ o, W, D, r, span }) { const w = clamp(Math.min(W, D), 5, 7.5); Object.assign(o, { w, d: w, form: BODY.round, pitch: span([0.42, 0.52], 9), eave: 0.05, storeys: 1, H: 1.5, wall: STUFF.plaster, paint: pick(PAINTS.felt, r(3)), roof: COVER.plain, roofRgb: pick(PAINTS.felt, r(4)) }); },
  /** The far north of Japan: no eaves, no tiles, a roof of painted sheet that keeps its snow, a lobby against the wind. */
  snowbox({ o, W, D, r, span, n }) { Object.assign(o, { form: BODY.flat, pitch: span([0.12, 0.35], 9), storeys: n, H: n * 2.85, bodyA: r(66) < 0.7 ? { x: (r(67) - 0.5) * (W - 3), w: 2.2, d: D * 0.4, out: 1.3, H: 2.5, form: BODY.flat | BODY.on } : null }); },
  /** Rooms along two or three sides of a yard. */
  court({ o, W, D, S, r, span, at, has }) {
    const flat = has(S.flat ?? 1, 66), d = Math.max(3.6, D * span([0.34, 0.44], 67)), w = Math.max(3.4, W * span([0.26, 0.34], 68)), s = r(69) < 0.5 ? -1 : 1, form = BODY.on | (flat ? BODY.flat : BODY.back); at.z = -(D - d) / 2;
    Object.assign(o, { d, pitch: flat ? span(S.parapet ?? [0.2, 0.6], 9) : span(S.pitch, 9), eave: flat ? 0 : 0.35, verge: flat ? 0 : 0.2, storeys: 1, H: span([2.9, 3.4], 63), form: flat ? BODY.flat : 0, bodyA: { x: s * (W - w) / 2, w, d: D - 0.2, out: D - d - 0.1, H: 2.8, form } }); if (r(70) < 0.6) o.bodyB = { x: -s * (W - w * 0.8) / 2, w: w * 0.8, d: D * 0.45, out: D - d - 0.4, H: 2.6, form };
  },
};

/** h: a home from layOut() or far-rows.js, S: the atlas's facts of its place. Returns { o, x, z } as detached() in ../styles.js does: all writeWorld() needs, and where the body's middle lies. */
export function worldHome(h, S, { lat }) {
  const r = (n) => hash(h.seed, n * 7919 + 13), span = ([a, b], n) => a + (b - a) * r(n), has = (share, n) => r(n) < (share ?? 0), { W, D } = h, at = { x: 0, z: 0 };
  const [stuff, ink] = draw(S.walls, r(1)), [stuff2, ink2] = draw(S.second ?? S.walls, r(2)), storeys = S.storeys ?? [0.5, 0.5], hs = (S.storey ?? 2.9) * (0.96 + 0.08 * r(11)); let n = 1, left = r(12) * storeys.reduce((a, b) => a + b, 0); for (let i = 0; i < storeys.length; i++) if ((left -= storeys[i]) < 0) { n = i + 1; break; }
  if (h.high) n = clamp(Math.round(h.high / 3.05), 1, 4); else if (W * D < 60 && storeys.length < 3) n = Math.min(n, 2);
  const plan = W * D < 34 && S.small ? S.small : draw(S.plans, r(72))[0], flat = plan === 'cube' || plan === 'snowbox' || plan === 'court' && has(S.flat ?? 1, 66), rgb = h.guess && S.roofs ? ROOFS[draw(S.roofs, r(73))[0]] : h.rgb, cover = flat ? DECK : plan === 'hut' ? COVER.thatch : coverOf(S, rgb);
  const o = {
    style: LOOK.world, w: W, d: D, hs, floor: span(S.floor ?? [0.15, 0.4], 8), form: 0, storeys: n, H: n * hs, pitch: 0.5, eave: 0, verge: 0, top: 0, marks: lat < 0 ? NOTE.south : 0, outside: 0,
    wall: STUFF[stuff], paint: pick(PAINTS[ink], r(3)), wall2: STUFF[stuff2], paint2: pick(PAINTS[ink2], r(4)), roof: cover, roofRgb: roofTone(cover, rgb, r(6)), trim: TRIM[draw(S.trims ?? 'white', r(5))[0]], door: Math.floor(r(7) * 8), shutter: S.leaves ? pick(S.leaves, r(13)) : Math.floor(r(13) * 8), windows: PANE[draw(S.windows ?? 'casement', r(14))[0]],
  };
  PLANS[plan]({ o, W, D, S, r, has, span, n, at });
  if (has(S.upper, 15) && o.storeys > 1) o.style |= LOOK.upper; if (has(S.gables, 16) && !flat && plan !== 'izba') o.marks |= NOTE.gables; if (has(S.shutters, 17)) o.marks |= NOTE.shutters;
  if (o.storeys > 1 && !o.outside && has(S.balcony, 18)) Object.assign(o, { outside: OUTSIDE.first | (o.storeys > 2 ? OUTSIDE.second : 0), deep: span([1, 1.5], 19), wide: r(20) < 0.45 ? 0.96 : 0.35 + 0.3 * r(21), rail: RAIL[draw(S.rail ?? 'iron 2, wall 2', r(22))[0]] }); else if (!o.outside && has(S.porch, 23)) Object.assign(o, { outside: OUTSIDE.porch, deep: span([1.3, 2.3], 24), wide: r(25) < 0.6 ? 0.94 : 0.55 });
  if (has(S.chimney, 26) && !(o.form & BODY.round)) { o.chimney = has(S.ends, 27) ? 1 + Math.floor(r(28) * 2) : r(29) < 0.75 ? 3 : 4; o.chimneyM = span([0.24, 0.42], 30); if (o.chimney < 3 && r(31) < 0.55) o.top |= TOP.two; }
  if (!flat && !(o.form & (BODY.round | BODY.shed)) && has(S.dormers, 32) && o.pitch > 0.6) Object.assign(o, { dormers: clamp(Math.floor((o.form & BODY.back ? o.d : o.w) / 4.2 * (0.6 + 0.7 * r(33))), 1, 4), dormerKind: { gable: 0, flap: 1, box: 2 }[draw(S.dormer ?? 'gable 3, flap 2', r(34))[0]], dormerM: span([1.2, 2.1], 35) });
  if (has(S.solar, 36)) o.top |= TOP.solar; else if (!flat && has(S.panels, 37)) o.top |= TOP.panels; if (S.black && o.top & TOP.tank) o.top |= TOP.black;
  o.peak = o.floor + (o.form & BODY.flat ? Math.max(o.H + o.pitch, o.bodyB?.H ?? 0, o.bodyA?.H ?? 0) : o.H + ((o.form & BODY.back ? o.w : o.d) / 2) * o.pitch);
  return { o, ...at };
}
