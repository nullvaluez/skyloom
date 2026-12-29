import { hash } from '../land/streets.js';
import { spot } from './lots.js';
import { factsOf, placeOf } from '../atlas/index.js';
import { HOUSES } from '../atlas/houses.js';
import { CHIMNEY, FORM, GLOW, MARK, PORCH, ROOF, WALL, XMAS } from './row.js';
import { shingles } from './roof-look.js';
import { BODY } from './world/kinds.js';
import { worldHome } from './world/plans.js';
import { yuleOf } from './yule.js';

/**
 * What a home looks like: from the rectangle its roof covers, the side its drive
 * lies on and the place on earth to a body, wings, a porch, paint. Every number
 * is drawn from the home's own seed, so a tile gives the same street each time.
 */
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
export const PAINT = {
  siding: ['#d9d2c0', '#c9bfa8', '#b8b2a4', '#e6e3da', '#aeb1ac', '#959b9a', '#b6a88e', '#cfc6b2', '#858d92', '#94998a', '#dcd6c8', '#a89c86', '#78716a', '#c2b79c', '#9c8f7c', '#e2ddd0', '#7d8a84', '#bdb4a2'].map(hex),
  brick: ['#8a5646', '#9a6650', '#7d5244', '#a37660', '#86604f', '#94705c', '#6f4a3f'].map(hex),
  stone: ['#a59a87', '#8f887a', '#b0a48e', '#9a9080'].map(hex),
  grey: ['#7f7a71', '#8d877c', '#6c6963', '#969084', '#5e5c58', '#87817a'].map(hex), blue: ['#69767f', '#7a878e', '#5a666e', '#525d65', '#868f93', '#65727a'].map(hex), tan: ['#8f7955', '#7b6848', '#9e875c', '#726b4f', '#675b44', '#887c61'].map(hex), // in the sun a wall of .5 is white: what shall look tan reflects .15 to .3
};
/** What a street in North America is mostly painted: [up to, paints]. The rest of its homes take any siding. */
const MOODS = [[0.36, 'siding'], [0.56, 'grey'], [0.73, 'blue'], [0.88, 'tan'], [1, 'brick']];
Object.assign(PAINT, {
  cream: ['#d8c7a4', '#cdb78f', '#e0d3b8', '#c4ad88', '#b99f7c'].map(hex), brown: ['#8d6a52', '#7a5a48', '#9c7a60', '#a4866c', '#6d5244'].map(hex), white: ['#e8e4da', '#dedacf', '#d6d6d0', '#c9ccca'].map(hex),
  stucco: ['#d3bd9a', '#c8ad86', '#dccbae', '#bfa07a', '#cdb79a', '#b58f6c', '#e2d5bf'].map(hex), bright: ['#e3d9c4', '#d9b27a', '#c98c5a', '#e8e4da', '#b8c7b4', '#c7a0a0', '#9fb4c2', '#d8c98f', '#bb6d4e'].map(hex),
});
/**
 * How a place builds, as shares and choices. walls: [kind, paints, weight]; warm: the roof when its picture is
 * reddish, cool: when it is grey; low: share of one-storey homes among the wide ones; garage: share with one
 * in the house.
 */
const AMERICAN = { walls: [[WALL.siding, 'siding', 1]], warm: ROOF.shingle, cool: ROOF.shingle, hip: 0.27, low: 0.45, pitch: [0.52, 0.78], chimney: 0.46, shutters: 0.42, front: 0.52, deck: 0.55, dormers: 1, porch: 1, garage: 1, over: 0.32 };
/** What differs from AMERICAN, by the name the atlas gives it (HOUSES, suburb). Where it names none a house is built as the region does (world/plans.js). */
const SUBURBS = {
  american: { ages: true },
  southwest: { walls: [[WALL.render, 'stucco', 1]], warm: ROOF.tile, cool: ROOF.tile, hip: 0.7, low: 0.72, pitch: [0.30, 0.42], chimney: 0.1, shutters: 0, front: 0.12, deck: 0, dormers: 0, porch: 0.4, over: 0.15 }, // Arizona and New Mexico
  gulf: { walls: [[WALL.render, 'stucco', 0.6], [WALL.siding, 'siding', 0.4]], hip: 0.72, low: 0.7, pitch: [0.36, 0.5], chimney: 0.06, shutters: 0.3, front: 0.2, deck: 0, dormers: 0.2, over: 0.15 }, // the Gulf coast
  california: { walls: [[WALL.render, 'stucco', 0.75], [WALL.siding, 'siding', 0.25]], warm: ROOF.tile, hip: 0.5, low: 0.6, pitch: [0.32, 0.46], chimney: 0.25, shutters: 0.1, front: 0.2, deck: 0.1, dormers: 0, over: 0.15 },
  oceania: { walls: [[WALL.brick, 'cream', 0.4], [WALL.brick, 'brown', 0.35], [WALL.render, 'white', 0.25]], warm: ROOF.tile, cool: ROOF.metal, hip: 0.86, low: 0.86, pitch: [0.40, 0.50], chimney: 0.06, shutters: 0, front: 0.1, deck: 0.35, dormers: 0, porch: 0.8, garage: 0.8, over: 0.15 }, // Australia and New Zealand
  southernAfrica: { walls: [[WALL.render, 'cream', 0.5], [WALL.brick, 'brown', 0.5]], warm: ROOF.tile, cool: ROOF.metal, hip: 0.6, low: 0.9, pitch: [0.32, 0.5], chimney: 0.2, shutters: 0, front: 0.1, deck: 0, dormers: 0, porch: 0.7, garage: 0.5, over: 0.12 },
};
/** Two times of building in North America. New: large homes of one builder, street after street of beige over brick. Old: small ones, each its own. */
const ERAS = {
  new: { low: 0.14, hip: 0.4, pitch: [0.60, 0.84], front: 0.72, dormers: 0.5, shutters: 0.5, chimney: 0.3, odds: { manor: 1.7, builder: 1.3, cape: 0, split: 0, cross: 0.6 } },
  old: { low: 0.78, hip: 0.3, pitch: [0.38, 0.62], front: 0.34, chimney: 0.72, porch: 0.8, garage: 0.62, shutters: 0.55, deck: 0.35, odds: { cape: 1.7, manor: 0.2, colonial: 0.6, split: 1.6 } },
};
const places = new Map();
/** What the atlas says of a home's place. Borders inside a country are soft: a tile asks for 32 points round itself, and its homes share them out. */
export function factsAt({ lat, lon }, seed) { const key = `${lat.toFixed(4)}/${lon.toFixed(4)}/${seed & 31}`; let f = places.get(key); if (!f) { if (places.size > 4000) places.clear(); places.set(key, (f = factsOf(HOUSES, placeOf(lat, lon, seed & 31)))); } return f; }
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

/** The photograph shows a roof in full sun and through some haze: its paint is darker, and what looks pink from above is brown. own: read inside the true outline, so that its own hue can be trusted. */
function roofPaint(rgb, seed, kind, own = false) {
  if (kind === ROOF.shingle || kind === ROOF.slate) return shingles(rgb, 0.92 + 0.16 * hash(seed, 41), 0, own);
  const m = (rgb[0] + rgb[1] + rgb[2]) / 3 || 1, warm = (rgb[0] - rgb[2]) / m, w = Math.min(1, Math.max(0, (warm + 0.02) / 0.16)), cool = Math.min(1, Math.max(0, -warm / 0.12));
  const hue = [0.99 + 0.10 * w - 0.07 * cool, 1 - 0.005 * w, 0.96 - 0.12 * w + 0.07 * cool];
  const want = Math.min(124, Math.max(84, m * 0.62 + 24)) * (0.92 + 0.16 * hash(seed, 41));
  return rgb.map((v, i) => Math.min(190, want * (hue[i] * 0.7 + (v / m) * 0.3)));
}

/** The plans of a detached home, each by the chance that it stands there. W along the street, D deep, metres; low: one storey. */
const PLANS = {
  ranch: ({ low }) => (low ? 1 : 0), cape: ({ low, W, S }) => (low && W < 16.5 ? 0.5 * S.dormers : 0), split: ({ W, D, S }) => (W > 14 && D > 8 && S.garage > 0.5 ? 0.16 : 0),
  builder: ({ low, W }) => (low ? 0 : W < 15.5 ? 1 : 0.35), colonial: ({ low, W }) => (low || W < 14.7 ? 0 : 1), cross: ({ low, W, D }) => (W > 10.5 && D > 9 ? (low ? 0.3 : 0.5) : 0), manor: ({ low, W, D }) => (!low && W * D > 215 && W > 15 ? 1.1 : 0),
};

/** A detached home of the last hundred years, S: how the place builds. The garage stands on the side of its drive. */
function detached(h, r, S) {
  const { W, D } = h, area = W * D, right = h.drive ? h.drive.u > 0 : r(1) < 0.5, sided = (v) => (right ? v : -v), span = (a, b, n) => a + (b - a) * r(n);
  const brick = r(2) < 0.65 * S.front, stone = !brick && r(2) < S.front; let q = r(70), main = S.walls[0]; for (const w of S.walls) { main = w; if ((q -= w[2]) < 0) break; }
  const second = brick ? WALL.brick : stone ? WALL.stone : main[0], reddish = h.rgb[0] - h.rgb[2] > 34;
  const o = {
    style: 0, wall: main[0], paint: pick(PAINT[main[1]], r(3)), wall2: second, paint2: brick ? pick(PAINT.brick, r(4)) : stone ? pick(PAINT.stone, r(4)) : pick(PAINT[main[1]], r(4)),
    roof: reddish ? S.warm : S.cool, trim: r(5) < 0.8 ? 0 : 1, door: Math.floor(r(6) * 8), shutter: Math.floor(r(7) * 6), windows: Math.floor(r(8) * 4), floor: S.over, pitch: span(S.pitch[0], S.pitch[1], 9), marks: r(10) < S.shutters ? MARK.shutters : 0,
  };
  if (brick || stone) o.marks |= MARK.frontOnly;
  if (r(11) < S.deck) o.marks |= MARK.deck;
  let x = 0, z = 0; // the body's middle in the home's frame
  const narrow = D > W * 1.22, low = h.high ? h.high < 5.4 : W > 17.5 ? r(12) < S.low : r(12) < S.low * (S.low > 0.6 ? 1 : 0.45), hipped = (n, k = 1) => (r(n) < Math.min(1, S.hip * k) ? FORM.hip : 0), garage = r(71) < S.garage;
  const doors = (g) => ({ doors: g > 8 ? 3 : g < 4.6 ? 1 : r(22) < 0.72 ? 1 : 2, kind: Math.floor(r(23) * 3) }), tallM = span(5.5, 5.85, 18);
  /** A wing behind the house with \`room\` metres of depth to it. */
  const behind = (w, room) => (room < 1.6 ? null : { x: (r(82) - 0.5) * w * 0.5, w: Math.min(w * 0.9, w * span(0.36, 0.62, 81)), out: Math.min(12, room), tall: r(83) < 0.22, hip: hipped(84) > 0 });
  /** What the front leaves between two places for a porch and the door. */
  const porch = (a, b, deep, want) => { const l = Math.min(a, b), t = Math.max(a, b); if (t - l < 1.8 || r(36) > S.porch) return null; const kind = want ?? (r(32) < 0.3 ? PORCH.wide : r(32) < 0.78 ? PORCH.shed : PORCH.portico), mid = (l + t) / 2, half = kind === PORCH.portico ? 1.3 : (t - l) / 2; return { x0: Math.max(l, mid - half), x1: Math.min(t, mid + half), deep: kind === PORCH.wide ? Math.max(2, Math.min(2.8, deep)) : Math.max(1.3, Math.min(1.9, deep)), kind }; };

  if (h.block) { // four or six homes under one hipped roof: a garage at one corner, a front room at the other, an ell behind
    const g = span(6, 6.6, 17), out = Math.min(3.4, D * 0.13), room = Math.min(4.5, D * 0.16);
    z = (room - out) / 2;
    Object.assign(o, { w: W, d: D - out - room, H: 3, storeys: 1, form: FORM.hip, pitch: span(0.38, 0.46, 9), rear: { x: sided(-W * 0.12), w: W * 0.55, out: room, tall: true, hip: true }, garage: { doors: r(22) < 0.5 ? 1 : 2, kind: Math.floor(r(23) * 3) }, porch: porch(sided(W / 2 - g - 0.2), sided(-W / 2 + g + 0.2), Math.max(1.4, out), PORCH.shed) });
    o.wingA = { x: sided((W - g) / 2), w: g, out, H: 2.98, d: out + 5, form: FORM.back }; o.wingB = { x: sided(-(W - g) / 2), w: g, out: out * 0.8, H: 2.98, d: out + 5, form: FORM.back };
    return { o, x, z };
  }
  if (area < 100) { // a small old house: one gable, a stoop
    const two = h.high ? h.high >= 5.4 : r(13) >= 0.5, room = D > 8.4 && r(80) < 0.5 ? span(1.6, 2.8, 85) : 0;
    z = room / 2;
    Object.assign(o, { w: W, d: D - room, H: two ? 5.2 : 2.9, storeys: two ? 2 : 1, form: W >= D * 0.9 ? 0 : FORM.back, rear: behind(W, room), porch: { x0: -1.4, x1: 1.4, deep: 1.5, kind: r(32) < 0.4 && W > 6.5 ? PORCH.shed : PORCH.portico }, chimney: r(14) < S.chimney ? CHIMNEY.ridge : 0 });
    if (o.porch.kind === PORCH.shed) { o.porch.x0 = -W / 2 + 0.4; o.porch.x1 = W / 2 - 0.4; o.porch.deep = 1.9; }
    return { o, x, z };
  }
  if (narrow) { // a patio home or half a double: the garage door in the front gable
    const g = Math.min(W - 2.2, 5.6), out = garage ? span(1.1, 2.7, 15) : 0, two = h.high ? h.high >= 5.4 : S.low < 0.6 && r(12) > 0.55, H = two ? tallM : 3;
    z = -out / 2;
    Object.assign(o, { w: W, d: D - out, H, storeys: two ? 2 : 1, form: FORM.back | (two ? 0 : hipped(19)), chimney: r(26) < S.chimney * 0.6 ? CHIMNEY.ridge : 0, porch: { x0: right ? -W / 2 + 0.3 : -W / 2 + g + 0.1, x1: right ? W / 2 - g - 0.1 : W / 2 - 0.3, deep: Math.max(1.4, out * 0.9), kind: PORCH.shed } });
    if (garage) Object.assign(o, { wingA: { x: sided((W - g) / 2), w: g, out, H: two && r(21) < 0.5 ? H - 0.2 : 2.8, d: out + 4, form: FORM.back }, garage: { doors: 1, kind: 1 } }); else o.porch = { x0: -1.5, x1: 1.5, deep: 1.6, kind: PORCH.portico };
    return { o, x, z };
  }
  // Which plan: by the shape of the roof, the storeys and the place.
  const facts = { low, W, D, S }, odds = Object.entries(PLANS).map(([name, f]) => [name, Math.max(0, f(facts)) * (S.odds?.[name] ?? 1)]); let left = r(72) * odds.reduce((a, b) => a + b[1], 0), plan = 'ranch';
  for (const [name, w] of odds) { if (!w) continue; plan = name; if ((left -= w) < 0) break; }
  const three = W > 19.5 && r(16) < 0.4, g = three ? 9.2 : span(6.3, 6.7, 17), room = D > 9.6 && r(80) < 0.72 ? Math.min(D * 0.34, span(2, 4.6, 85)) : 0;
  const chimney = r(26) < S.chimney ? (right ? CHIMNEY.left : CHIMNEY.right) : 0;
  if (plan === 'cape') { // a steep roof with rooms and dormers in it
    const beside = garage && W > 15.5, w = beside ? W - 4.2 : W, d = D - room;
    x = beside ? sided(-2.1) : 0; z = room / 2;
    Object.assign(o, { w, d, H: 2.95, storeys: 1, form: 0, pitch: Math.min(1.08, Math.max(0.86, 7.6 / d)), dormers: w > 11 ? 3 : 2, dormerM: span(1.35, 1.75, 34), chimney: r(26) < 0.7 ? CHIMNEY.ridge : 0, rear: behind(w, room), porch: porch(-w / 2 + 0.5, w / 2 - 0.5, 1.9, r(32) < 0.45 ? PORCH.wide : PORCH.portico) });
    if (beside) Object.assign(o, { wingA: { x: sided(w / 2 + 2), w: 4.5, out: -0.8, H: 2.6, d: Math.min(d - 1, 6.6), form: 0 }, garage: { doors: 1, kind: Math.floor(r(23) * 3) } });
    return { o, x, z };
  }
  if (plan === 'cross') { // two ridges cross; a porch lies in the corner before the lower one
    const H = low ? 2.95 : tallM, w = Math.min(9, Math.max(garage ? 6 : 5, W * span(0.36, 0.46, 86))), d = Math.max(5.6, D * span(0.55, 0.70, 87)), front = (D - d) * span(0.4, 0.8, 88);
    z = (D - d) / 2 - front;
    Object.assign(o, { w: W, d, H, storeys: low ? 1 : 2, form: 0, wingA: { x: sided((W - w) / 2), w, out: front, H: H - 0.02, d: D, form: FORM.back }, chimney, porch: porch(sided(W / 2 - w - 0.15), sided(-W / 2 + 0.4), front, front > 1.7 ? PORCH.wide : PORCH.shed) });
    if (garage) o.garage = doors(w);
    if (!low && W - w > 9 && r(28) < 0.5) o.wingB = { x: sided(-W / 2 + 2.2 + 0.6 * r(29)), w: span(3, 3.8, 27), out: 0.5, H: H - 0.1, d: 3.5, form: FORM.back };
    if (!o.wingB && r(33) < 0.22 * S.dormers) { o.dormers = low ? 2 : 1; o.dormerM = 1.6; }
    return { o, x, z };
  }
  if (plan === 'split') { // half a storey up, half down: the garage under the bedrooms
    const w = Math.max(6.2, W * span(0.42, 0.5, 86)), d = D - room;
    x = sided(-w / 2 + 0.2); z = room / 2;
    Object.assign(o, { w: W - w + 0.4, d: d - 0.8, H: 3.3, storeys: 1, form: 0, floor: 0.55, wingA: { x: sided((W - 0.4) / 2 + 0.1), w, out: 0.5, H: 5.1, d, form: hipped(25) }, chimney, rear: behind(W - w, room), porch: porch(-1.8, 1.8, 1.5, PORCH.shed) });
    if (garage) o.garage = doors(w);
    return { o, x, z };
  }
  const beside = garage && W - g >= (low ? 9.5 : 8.4), H = low ? 2.9 : tallM;
  if (plan === 'colonial' || plan === 'manor') { // the garage beside the house, lower than it
    const big = plan === 'manor', hip = big ? hipped(19, 2.4) : hipped(19), out = big ? span(0.5, 2.4, 20) : span(-2, 0.7, 20), above = r(21) < (big ? 0.5 : 0.3), w = beside ? W - g + 0.35 : W, d = D - Math.max(0, out) - room;
    x = beside ? sided(-(W - w) / 2) : 0; z = (room - Math.max(0, out)) / 2;
    Object.assign(o, { w, d, H, storeys: 2, form: hip, rear: behind(w, room), chimney: hip && chimney ? CHIMNEY.ridge : chimney });
    if (garage) Object.assign(o, { garage: three ? { doors: 3, kind: Math.floor(r(23) * 3) } : doors(g), wingA: { x: beside ? sided((w + g) / 2 - 0.35) : sided((W - g) / 2), w: g, out: beside ? out : Math.max(0.6, out), H: above ? H - 0.25 : 2.75, d: Math.min(d + Math.max(0, out) - 0.6, span(6.8, 8.4, 24)), form: (r(89) < 0.35 && beside && !big ? 0 : FORM.back) | (hip && r(25) < 0.6 ? FORM.hip : 0) } });
    const fw = Math.min((beside ? w : W - g) * 0.5, span(3.4, big ? 5.4 : 4.6, 27));
    if (r(28) < (big ? 0.95 : 0.4)) o.wingB = { x: sided(-(w / 2 - fw / 2 - 0.5 * r(29))), w: fw, out: span(0.5, big ? 1.8 : 1.1, 30), H: r(31) < 0.75 ? H - 0.12 : 2.9, d: 4.5, form: FORM.back };
    const inner = beside ? sided(w / 2 - 0.3) : sided(W / 2 - g - 0.1), outer = o.wingB ? o.wingB.x + sided(fw / 2) : sided(-w / 2 + 0.6);
    o.porch = porch(inner, outer, Math.max(1.4, out + 0.8), big ? PORCH.portico : undefined);
    if (!hip && r(33) < 0.14 * S.dormers) { o.dormers = 2; o.dormerM = 1.7; }
    if (r(35) < 0.25 && !o.wingB) o.bay = { x: sided(-w * 0.28), w: 2.4 };
    return { o, x, z };
  }
  // builder: rooms over the garage that stands forward. ranch: all on one floor.
  const hip = hipped(19, low ? 1.6 : 1), out = garage ? Math.min(D * 0.3, span(1.2, low ? 4.2 : 3.2, 20)) : 0, d = D - out - room, half = garage ? g : 0;
  z = (room - out) / 2;
  Object.assign(o, { w: W, d, H, storeys: low ? 1 : 2, form: hip, rear: behind(W, room), chimney: hip && chimney ? CHIMNEY.ridge : chimney });
  if (garage) Object.assign(o, { garage: three ? { doors: 3, kind: 0 } : doors(g), wingA: { x: sided((W - g) / 2), w: g, out, H: low || r(21) < 0.25 ? 2.8 : H - 0.25, d: out + 4.5, form: FORM.back | (hip && r(25) < 0.6 ? FORM.hip : 0) } });
  const free = W - half, fw = Math.min(free * 0.52, span(3.3, 4.9, 27));
  if (r(28) < 0.62 && free > 6 && S.garage > 0.3) o.wingB = { x: sided(-(W / 2 - fw / 2)), w: fw, out: span(0.5, 1.4, 30), H: low ? H - 0.02 : r(31) < 0.6 ? H - 0.15 : 2.9, d: 4.5, form: FORM.back };
  o.porch = porch(sided(W / 2 - half - 0.1), o.wingB ? o.wingB.x + sided(fw / 2) : sided(-W / 2 + 0.6), out + 0.8);
  if (low && !hip && W > 14 && r(33) < 0.2 * S.dormers) { o.dormers = 1 + Math.floor(r(34) * 2); o.dormerM = 1.8; o.pitch = Math.max(o.pitch, 0.7); }
  if (r(35) < 0.2 && !o.wingB) o.bay = { x: sided(-W * 0.28), w: 2.4 };
  return { o, x, z };
}

/** Many keep to one string along the roof, some to a tree on the lawn, a few hang up all they have: [up to, XMAS]. */
const { eaves, gables, porch, shrubs, tree, ridge, icicles, figures } = XMAS, UP = [[0.25, eaves | gables], [0.44, eaves | gables | porch], [0.60, eaves | gables | shrubs], [0.70, porch | shrubs | tree], [0.76, tree], [0.89, eaves | gables | porch | shrubs | tree], [1, eaves | gables | porch | shrubs | tree | ridge]];
/** Colours as in BULBS (house-shader.js): warm on every other house. */
const COLOURS = [[0.53, 0], [0.72, 1], [0.79, 2], [0.83, 3], [0.93, 4], [0.96, 5], [0.985, 6], [1, 7]];
/** What a home has up at Christmas: [XMAS, colours + 8 * scene]. Neighbours do it together: in one street hardly a house is dark, in the next it is every third. */
function christmas(r, street, share) {
  if (r(51) > share * (0.56 + 0.88 * hash(street, 29, 7))) return [0, 0];
  return hung(r);
}
/** What a home hangs up that takes part, by its own taste. */
function hung(r) {
  const k = r(52), q = r(53), at = (list, v) => list.find(([to]) => v < to)[1], up = at(UP, k), set = at(COLOURS, q);
  const more = ((up & eaves) && (set === 0 || set === 4) && r(54) < 0.4 ? icicles : 0) | (r(55) < (k > 0.7 ? 0.55 : 0.2) ? figures : 0);
  return [up | more, set | (Math.floor(Math.min(0.999, r(56) ** 1.5) * 10) << 3)];
}

/** Fills a home from layOut() with everything row.js writes. place: { lat, lon }, and with xmas (FINISH_XMAS) its tile x, y. The body's middle becomes x, y. */
export function dress(h, place) {
  const facts = factsAt(place, h.seed), world = !facts.suburb, here = world ? {} : { ...AMERICAN, ...SUBURBS[facts.suburb] }, era = here.ages && h.kin ? (h.kin > 168 ? 'new' : h.kin < 132 ? 'old' : null) : null, S = era ? { ...here, ...ERAS[era] } : here;
  const r = (n) => hash(h.seed, n * 7919 + 13), { o, x, z } = world ? worldHome(h, facts, place) : h.open?.plan?.(h, r, S, detached) ?? detached(h, r, S); // plan: its true outline (../numbers/plan.js)
  const street = h.street?.id ?? 0, mood = S.walls?.[0][1] === 'siding' && MOODS.find(([to]) => hash(street, 11, 3) < to)[1];
  if (mood) {
    const i = Math.floor(r(90) * 4), own = r(91) < 0.66 ? mood : 'siding', one = era === 'new'; // one builder, a handful of paints a street
    if (own === 'brick') Object.assign(o, { wall: WALL.brick, wall2: WALL.brick });
    const paints = own === 'siding' && one ? PAINT.siding.slice(0, 8) : PAINT[own], like = o.wall2 === o.wall;
    o.paint = pick(paints, one ? hash(street, i, 5) : r(92));
    if (like) o.paint2 = one || own === 'brick' ? o.paint : pick(paints, r(4)); else if (one) o.paint2 = pick(o.wall2 === WALL.brick ? PAINT.brick : PAINT.stone, hash(street, i, 6));
  }
  h.era = era; h.open?.skin?.(o, { r, street: hash(street, 21, 4), place, era, paints: PAINT }); h.open?.fact?.wear(o); // skin: what new houses of the region wear (../numbers/laser/skins.js)
  const [strings, candles] = festive(place), yule = place.xmas && strings > 0.1 ? yuleOf(h, r, strings, place, () => hung(r)) : null, [all, lights] = yule ? [yule.bits, yule.lights] : christmas(r, street, strings), bits = !world ? all : all & ~(o.form & (BODY.flat | BODY.round) ? XMAS.porch | XMAS.gables | XMAS.ridge | XMAS.icicles : XMAS.porch);
  const [px, py] = spot(h, x, z);
  // Lot measures are from the walls of the whole roof; keep them so, relative to the body.
  Object.assign(h, o, { cx: h.x, cy: h.y, x: px, y: py, offX: x, offZ: z, roofRgb: o.roofRgb ?? roofPaint(h.rgb, h.seed, o.roof, !!h.open), evening: Math.floor(r(61) * 256), christmas: bits, lights, lamp: r(62) < 0.62 ? 1 + Math.floor(r(63) * 3) : 0, glow: (r(64) < candles ? GLOW.candles : 0) | (o.chimney && r(65) < 0.62 ? GLOW.fire : 0), ...(yule && { yule: yule.block, when: yule.when }) });
  return h;
}

/** Share of homes that hang up lights, and of those with a candle in every window: every other one in North America; the candles most of all round the Baltic. */
export function festive({ lat, lon }) {
  if (lon < -50 && lat > 24) return [0.5, 0.26];
  if (lon > -12 && lon < 32 && lat > 36) return lat > 54 && lon > 4 ? [0.3, 0.85] : [0.24, 0.2];
  if (lon < -34 && lat <= 24) return [0.16, 0];
  if (lat < -10 && lon > 110) return [0.2, 0];
  return [0.02, 0];
}
