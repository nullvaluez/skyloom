import { COVER, OPEN, STUFF, SURF } from './kinds.js';
import { hex, ngon, rect } from './mason.js';
import { C, bar, clamp, domeOn, gold, pick, plain, roof, wall } from './west.js';

/** Temples of the east and south east of Asia, a function each, as in west.js. Halls look to -x with their long side there, as they stand in life. */
const DEEP = -3, STONE = hex('#a8a49a');
/** A side of a curved roof: from half its length a at the eave to b at the top, corners drawn up by lift. at(along, height, share) places it. */
function slope(m, at, a, b, y, high, lift, tile, sag = 0.36, S = 3, K = 6) {
  const l = Math.hypot(high, a - b || high), rows = Array.from({ length: S + 1 }, (_, r) => { const t = r / S, e = a + (b - a) * t; return Array.from({ length: K + 1 }, (_, c) => { const u = (c / K) * 2 - 1; return at(u * e, y + high * (t - sag * t * (1 - t)) + lift * Math.abs(u) ** 3 * (1 - t) ** 2, t); }); });
  m.grid(rows, tile, { uv: (r, c) => [((c / K) * 2 - 1) * (a + (b - a) * (r / S)), (r / S) * l], L: 2 * a, H: l });
}
/** A hall under a curved roof, half hipped and half gabled as the great halls of Japan, China and Korea are. */
function great(m, W, D, h, { tile, posts, under, ridge, over = D * 0.17, lift = D * 0.07, rise = D * 0.46, double = false, base = 0.9, stone = STONE }) {
  m.box(0, 0, W + over * 1.1, D + over * 1.1, DEEP, base, wall(STUFF.ashlar, 0, stone), plain(stone)); m.walls(rect(0, 0, W, D), base, base + h, posts); let y = base + h, w = W, d = D;
  if (double) { m.lid(rect(0, 0, w + 2 * over, d + 2 * over), y - 0.1, under, -1); m.hip(0, 0, w, d, y, d * 0.24, tile, { over, ridge: w * 0.82, flare: 0.22, lift: lift * 0.8 }); w *= 0.8; d *= 0.72; y += d * 0.2; m.walls(rect(0, 0, w, d), y, y + h * 0.42, posts); y += h * 0.42; }
  const eave = d * 0.5 + over, up = rise * (d / D), W1 = w + 2 * over, D1 = d + 2 * over, w2 = W1 - eave, d2 = D1 * 0.5, skirt = up * 0.44; m.lid(rect(0, 0, W1, D1), y - 0.1, under, -1); m.walls(rect(0, 0, W1 - 0.1, D1 - 0.1), y - 0.16, y + 0.06, { ...under, near: true });
  // The skirt all round, then the gabled part on it.
  const zAt = (t) => D1 / 2 + (d2 / 2 - D1 / 2) * t, xAt = (t) => W1 / 2 + (w2 / 2 - W1 / 2) * t; for (const k of [1, -1]) { slope(m, (u, v, t) => [k * u, v, k * zAt(t)], W1 / 2, w2 / 2, y, skirt, lift, tile); slope(m, (u, v, t) => [k * xAt(t), v, -k * u], D1 / 2, d2 / 2, y, skirt, lift, tile); }
  const y1 = y + skirt, top = y + up, R = w2 / 2 + 0.25, n = 3, L = Math.hypot(top - y1, d2 / 2), curve = (t) => y1 + (top - y1) * (t - 0.22 * t * (1 - t)); for (const k of [1, -1]) { m.grid(Array.from({ length: n + 1 }, (_, r) => [-1, 1].map((e) => [e * k * R, curve(r / n), k * (d2 / 2) * (1 - r / n)])), tile, { uv: (r, c) => [c ? 2 * R : 0, (r / n + 1) * L], L: 2 * R, H: 2 * L }); m.face([[k * w2 / 2, y1 - 0.1, k * d2 / 2], [k * w2 / 2, y1 - 0.1, -k * d2 / 2], [k * w2 / 2, top - 0.1, 0]], under, [[0, 0], [1, 0], [0.5, 1]]); }
  const q = Math.max(0.24, D * 0.022); m.box(0, 0, 2 * R + 0.5, q * 2, top - 0.1, top + q * 2.2, ridge); for (const k of [1, -1]) m.box(k * (R + 0.1), 0, q * 2, q * 2.2, top - 0.1, top + q * 4.6, ridge); return top;
}
/** Storeys of roof over roof, on a square or on more sides. */
function pagoda(m, x, z, w, n, h, { tile, posts, under, sides = 4, over = 0.34, shrink = 0.9, tip = plain(hex('#5a5248')), lift = 0.05, body = 0.62 }) {
  let y = 0.8, W = w; m.box(x, z, w * 1.5, w * 1.5, DEEP, 0.8, wall(STUFF.ashlar, 0, STONE), plain(STONE));
  for (let i = 0; i < n; i++) {
    const H = h * (i ? 0.92 : 1.18), o = W * over, last = i === n - 1, e = y + H * body;
    if (sides === 4) { m.walls(rect(x, z, W, W), y, e, posts); m.lid(rect(x, z, W + 2 * o, W + 2 * o), e - 0.05, under, -1); m.hip(x, z, W, W, e, last ? W * 0.5 : H * (1 - body) * 1.35, tile, { ridge: last ? 0 : W * 0.72, over: o, flare: 0.2, lift: W * lift, steps: 2 }); }
    else { const r = W / 2 / Math.cos(Math.PI / sides); m.block(ngon(x, z, r, sides), y, e, posts, null); m.lathe(x, z, [[r + o, e + W * lift], [r + o * 0.5, e + H * 0.08], [r * 0.8, y + H * (last ? 1.2 : 0.98)], ...(last ? [[0, y + H * 1.7]] : [])], sides, tile, { round: false }); m.lathe(x, z, [[r * 0.98, e - 0.05], [r + o, e + W * lift - 0.02]].reverse(), sides, under, { round: false }); }
    y += H; W *= shrink;
  }
  const top = y + (sides === 4 ? W * 0.1 : h * 0.5), s = w * 0.9; if (tip) { m.lathe(x, z, [[0.12, top - 0.4], [0.12, top + s]], 6, tip); for (let i = 0; i < 7; i++) m.lathe(x, z, [[0.1, top + s * (0.16 + i * 0.09)], [s * (0.115 - i * 0.008), top + s * (0.19 + i * 0.09)], [0.1, top + s * (0.22 + i * 0.09)]], 8, { ...tip, near: true }); m.finial(x, top + s, z, 0.7, 'spike', tip); } return top;
}
/** Laid across: the long side of the plan is the front. */
const across = (m, fn) => m.at([0, 0, 0], Math.PI / 2, fn);
const JP = { tile: roof(COVER.asian, hex('#5c6166')), under: plain(hex('#7a5c42')), ridge: plain(hex('#4a4f54')) };
/** A stupa like a bell on round terraces. */
function bell(m, x, z, r, skin, wide = 1) { m.lathe(x, z, [[r * 1.12 * wide, DEEP], [r * 1.12 * wide, r * 0.16], [r * wide, r * 0.17], [r * 0.98 * wide, r * 0.36], [r * 0.86, r * 0.37], [r * 0.84, r * 0.56], [r * 0.7, r * 0.57], [r * 0.68, r * 0.74], [r * 0.6, r * 0.8], [r * 0.52, r * 1.12], [r * 0.42, r * 1.42], [r * 0.3, r * 1.58], [r * 0.25, r * 1.7], [r * 0.17, r * 2.1], [r * 0.09, r * 2.6], [r * 0.03, r * 3.1], [0, r * 3.2]], 20, skin); m.lathe(x, z, [[r * 0.02 + 0.03, r * 3.05], [r * 0.09, r * 3.12], [0, r * 3.36]], 8, gold); }

export const ASIA = {
  /** Japan, Buddhist: a wide grey roof that seems to float, dark posts and white panels; at the great ones a pagoda. */
  japanese(m, t) {
    const W = clamp(t.W, 8, 34), D = clamp(t.D, 6.5, 26), posts = wall(STUFF.plaster, OPEN.screens, t.r(1) < 0.8 ? hex('#6a4e38') : hex('#b4462e'), hex('#ece6d8'), { flood: 0.25 }); across(m, () => great(m, W * 0.8, D * 0.8, clamp(D * 0.24, 2.6, 5), { ...JP, tile: t.r(1) < 0.85 ? JP.tile : roof(COVER.copper, hex('#7f9f8c')), posts, rise: D * 0.56, double: t.big > 0.75 }));
    if (t.big > 0.62 && t.r(2) < 0.5) pagoda(m, -D * 0.2, W * 0.5 + 7, clamp(D * 0.24, 3.2, 6.2), t.r(3) < 0.5 ? 3 : 5, clamp(D * 0.24, 3.6, 5.6), { ...JP, posts, over: 0.42 });
  },
  /** Japan, Shinto: a red gate across the path, a small hall of bare wood under copper or bark, stone lanterns. */
  shinto(m, t) {
    const W = clamp(t.W * 0.7, 6, 18), D = clamp(t.D * 0.62, 4.6, 12), red = hex('#c2452c'), wood = hex('#8a6a4c'), grey = plain(hex('#a09c92')), posts = wall(STUFF.boards, OPEN.screens, t.r(1) < 0.4 ? red : wood, hex('#e9e2d2'), { flood: 0.25 }), bark = t.r(2) < 0.55 ? roof(COVER.copper, hex('#84a090')) : roof(COVER.thatch, hex('#5a4a3c'));
    m.at([t.W * 0.14, 0, 0], Math.PI / 2, () => { const y = 3.6, r = D * 0.62; m.box(0, 0, W, D, DEEP, 0.9, wall(STUFF.ashlar, 0, hex('#a09c92')), grey); m.walls(rect(0, 0, W * 0.82, D * 0.76), 0.9, y, posts); m.lid(rect(0, 0, W * 1.06, D * 1.12), y, plain(wood), -1); m.gable(0, 0, W * 0.86, D * 0.8, y, r, bark, posts, { over: D * 0.17, ends: W * 0.09 }); for (const k of [1, -1]) for (const e of [1, -1]) bar(m, [k * W * 0.52, y + r * 0.86, e * D * 0.1], [k * W * 0.52, y + r * 1.5, -e * D * 0.2], 0.16, plain(wood)); for (let i = 0; i < 5; i++) m.box((i - 2) * W * 0.2, 0, 0.34, D * 0.26, y + r - 0.05, y + r + 0.3, plain(wood)); });
    const g = clamp(t.D * 0.34, 3.4, 8), x = -t.W * 0.5 - 1.5, H = g * 0.86, p = plain(t.r(3) < 0.72 ? red : hex('#a8a296'), { flood: 0.6 }), black = plain(hex('#2f2b29')); for (const k of [1, -1]) m.lathe(x, k * g * 0.42, [[g * 0.05, -1], [g * 0.042, H]], 10, p); m.box(x, 0, g * 0.06, g * 1.02, H * 0.74, H * 0.74 + g * 0.07, p); m.box(x, 0, g * 0.085, g * 1.2, H, H + g * 0.06, p); m.box(x, 0, g * 0.12, g * 1.3, H + g * 0.06, H + g * 0.105, black); m.box(x - 0.05, 0, g * 0.07, g * 0.11, H * 0.76, H, { ...black, near: true });
    for (const k of [1, -1]) { m.lathe(x + 3.4, k * g * 0.42, [[0.3, 0], [0.13, 0.3], [0.13, 1.2], [0.34, 1.3], [0.24, 1.75], [0.46, 1.8], [0, 2.3]], 6, { ...grey, near: true }); m.box(x + 3.4, k * g * 0.42, 0.2, 0.2, 1.36, 1.66, { surf: SURF.light, rgb: hex('#ffd89a'), glow: 0.4, near: true }); }
  },
  /** Korea: a hall on a terrace of stone, a green and red pattern under the eaves, grey tiles with a light line along the ridge. */
  koreanTemple(m, t) { const W = clamp(t.W, 7, 28), D = clamp(t.D, 5.5, 18); across(m, () => great(m, W * 0.8, D * 0.78, clamp(D * 0.28, 2.8, 5), { tile: roof(COVER.asian, hex('#565b60')), posts: wall(STUFF.plaster, OPEN.screens, hex('#94402e'), hex('#d8cdb0'), { flood: 0.3 }), under: plain(hex('#3f7f68')), ridge: plain(hex('#b8b8b0')), rise: D * 0.5, lift: D * 0.1, base: 1.4 })); },
  /** Northern China: red walls and posts, tiles in yellow or grey, marble under it; at the great ones a pagoda. */
  chinese(m, t) {
    const W = clamp(t.W, 8, 40), D = clamp(t.D, 6, 26), yellow = t.r(1) < 0.45, grey = roof(COVER.asian, hex('#5f6468')), tile = yellow ? roof(COVER.glazed, hex('#c99a34')) : t.r(1) < 0.6 ? roof(COVER.asian, hex('#4f7f62')) : grey, posts = wall(STUFF.plaster, OPEN.screens, hex('#a83a2c'), hex('#7a2e24'), { flood: 0.4 }); across(m, () => great(m, W * 0.8, D * 0.76, clamp(D * 0.28, 2.8, 6), { tile, posts, under: plain(hex('#2f6f6a')), ridge: plain(yellow ? hex('#c08a2c') : hex('#4a5054')), stone: hex('#d8d4c8'), double: t.big > 0.7, lift: D * 0.09 }));
    if (t.big > 0.55 && t.r(2) < 0.55) pagoda(m, -t.D * 0.1, W * 0.5 + 9, clamp(D * 0.34, 4.4, 9), t.r(3) < 0.5 ? 7 : 5, clamp(D * 0.24, 3.8, 5.6), { tile: grey, posts: wall(STUFF.brick, OPEN.lancet, hex('#b09a7c'), hex('#8a7458'), { flood: 0.6 }), under: plain(hex('#8a7458')), sides: 8, over: 0.17, shrink: 0.94, tip: gold, body: 0.76, lift: 0.02 });
  },
  /** The south of China, Taiwan, the Chinese of Malaya: ridges that curve up at their ends like a swallow's tail, orange tiles, dragons in every colour. */
  southChinese(m, t) {
    const W = clamp(t.W, 7, 34), D = clamp(t.D, 6, 28), tile = roof(COVER.glazed, pick(C('#c8602c #d07a34 #b4522c'), t.r(1))), posts = wall(STUFF.plaster, OPEN.screens, hex('#b83c2c'), hex('#8a2c22'), { flood: 0.5 }), under = plain(hex('#2f6f7a')), many = { surf: SURF.carved, b: 1, rgb: hex('#3f8f86'), rgb2: hex('#d9a43c'), flood: 0.5 }, n = 6;
    const swallow = (x, w, d, h) => m.at([x, 0, 0], Math.PI / 2, () => {
      const r = d * 0.36, R = w / 2 + 0.8, l = Math.hypot(r, d / 2); m.walls(rect(0, 0, w, d), DEEP, h, (i) => ({ ...posts, b: i % 2 ? 0 : OPEN.screens })); m.lid(rect(0, 0, 2 * R, d + 1.8), h, under, -1);
      for (const k of [1, -1]) { m.grid([0, 0.5, 1].map((v) => Array.from({ length: n + 1 }, (_, c) => { const u = k * ((c / n) * 2 - 1); return [u * R, h + r * (v - 0.2 * v * (1 - v)) + Math.abs(u) ** 3 * r * 0.34 * v, k * (d / 2 + 0.9) * (1 - v)]; })), tile, { uv: (a, c) => [(c / n) * 2 * R, (a / 2) * l], L: 2 * R, H: l }); m.face([[k * w / 2, h, k * d / 2], [k * w / 2, h, -k * d / 2], [k * w / 2, h + r, 0]], { ...posts, b: 0 }, [[0, 0], [d, 0], [d / 2, r]]); }
      const P = Array.from({ length: n * 2 + 1 }, (_, i) => { const u = (i / (n * 2)) * 2 - 1; return [u * (R + 0.9), h + r + Math.abs(u) ** 3 * r * 0.42 + Math.max(0, Math.abs(u) - 0.9) * r * 2.4]; }); for (const k of [1, -1]) m.grid([-0.1, 0.75].map((v) => P.map((_, i) => { const [a, b] = P[k > 0 ? i : P.length - 1 - i]; return [a, b + v, k * 0.2]; })), many, { uv: (a, c) => [c, a * 0.8], normal: () => [0, 0, k], L: P.length, H: 0.8 });
    });
    const h = clamp(D * 0.22 + 1, 3, 5.4); swallow(-t.W / 2 + W * 0.16, D * 0.9, W * 0.28, h); swallow(t.W / 2 - W * 0.24, D * 0.96, W * 0.42, h * (t.big > 0.5 ? 1.9 : 1.25)); if (t.big > 0.5) for (const k of [1, -1]) pagoda(m, -t.W / 2 + W * 0.42, k * D * 0.38, clamp(D * 0.14, 2, 4), 2, 3, { tile, posts, under, sides: 6, over: 0.4, tip: null });
  },
  /** Vietnam: low roofs of dark tile in two tiers with dragons at the corners, a slim tower of seven floors. */
  vietnamese(m, t) {
    const W = clamp(t.W, 8, 30), D = clamp(t.D, 6, 20), tile = roof(COVER.asian, t.r(1) < 0.6 ? hex('#8a4a36') : hex('#c08a34')), posts = wall(STUFF.plaster, OPEN.screens, pick(C('#d9a846 #7a3a2c'), t.r(2)), hex('#6a3428'), { flood: 0.4 }), under = plain(hex('#6a3a28')); across(m, () => great(m, W * 0.8, D * 0.76, clamp(D * 0.22, 2.6, 4.4), { tile, posts, under, ridge: plain(hex('#d8cdb8')), lift: D * 0.14, rise: D * 0.4 }));
    if (t.big > 0.45) pagoda(m, -t.D * 0.2, W * 0.5 + 6, clamp(D * 0.26, 3.4, 6), 7, 3.6, { tile, posts: wall(STUFF.plaster, OPEN.lancet, hex('#d8a08a'), hex('#efe6d2'), { flood: 0.6 }), under, sides: 6, over: 0.2, tip: gold, body: 0.74 });
  },
  /** Thailand, Laos, Cambodia: steep roofs, one stepping out from under the other, orange with green edges, horns of gold; beside it a stupa like a bell. */
  wat(m, t) {
    const W = clamp(t.W, 9, 36), D = clamp(t.D, 6, 17), B = D * 0.62, h = clamp(B * 0.5 + 1, 3.2, 7.5), lao = t.low === true, orange = roof(COVER.glazed, pick(t.tiles ?? C('#c8642c #b8522a #c07a34'), t.r(1))), edge = roof(COVER.glazed, hex('#3f7f52')), body = hex('#f0ede4'), side = wall(STUFF.plaster, OPEN.lancet, body, hex('#c99a3c'), { flood: 0.7 }), gable = { surf: SURF.carved, b: 0, rgb: hex('#c08c30'), rgb2: hex('#d9b04c'), flood: 0.8 }, y0 = 1.1 + h; m.box(0, 0, W * 0.98, D * 0.94, DEEP, 1.1, wall(STUFF.plaster, 0, hex('#dcd8cc')), plain(hex('#cfcabc')));
    const roofs = (L, w, y, r, over) => { const E = w / 2 + over, R = L / 2, n = 3; for (const k of [1, -1]) {
      m.grid(Array.from({ length: n + 1 }, (_, i) => { const v = i / n, Y = y + r * (v - 0.34 * v * (1 - v)); return [[-k * R, Y, k * E * (1 - v)], [k * R, Y, k * E * (1 - v)]]; }), orange, { uv: (a, c) => [c ? L : 0, (a / n) * r * 1.2], L, H: r * 1.2 }); m.box(0, k * E, L, 0.5, y - 0.12, y + 0.16, edge);
      m.face([[k * (R - 0.15), y, k * w / 2], [k * (R - 0.15), y, -k * w / 2], [k * (R - 0.15), y + r * 0.96, 0]], gable, [[0, 0], [w, 0], [w / 2, r]], w, r); for (const e of [1, -1]) bar(m, [k * R, y - 0.1, e * E], [k * R, y + r, 0], 0.26, gold); const s = clamp(r * 0.26, 0.7, 1.8), a = [k * (R + s * 0.35), y + r + s * 0.6, 0]; bar(m, [k * R, y + r - 0.05, 0], a, 0.17, gold); bar(m, a, [k * (R + s * 0.1), y + r + s * 1.25, 0], 0.12, gold); } };
    const L = W * 0.82, r = B * (lao ? 0.86 : 1.05), w = B * 0.24, low = 1.1 + h * 0.66; m.walls(rect(0, 0, L * 0.86, B * 0.86), 1.1, y0, side); for (const k of [1, -1]) { for (const e of [1, -1]) m.box(k * L * 0.47, e * B * 0.36, 0.5, 0.5, 1.1, y0, plain(body)); if (!lao || t.big > 0.3) m.face([[-k * L / 2, low, k * (B / 2 + w)], [k * L / 2, low, k * (B / 2 + w)], [k * L / 2, y0, k * B * 0.42], [-k * L / 2, y0, k * B * 0.42]], orange, [[0, 0], [L, 0], [L, w * 1.5], [0, w * 1.5]], L, w * 1.5); }
    roofs(L, B * 0.86, y0, r, 0.55); roofs(L * 0.72, B * 0.86, y0 + r * 0.16, r, 0.5); if (t.big > 0.35) roofs(L * 0.44, B * 0.86, y0 + r * 0.32, r, 0.45); if (t.r(2) < (lao ? 0.35 : 0.65)) bell(m, W * 0.5 + D * 0.28, 0, clamp(D * 0.3, 1.8, 6), t.r(3) < 0.45 ? gold : plain(body, { flood: 0.8 }));
  },
  /** Burma: a bell of gold on terraces, with a ring of small ones, an umbrella on its tip. */
  burmese(m, t) { const R = clamp(Math.min(t.W, t.D) * 0.42, 2.4, 22), skin = t.r(1) > 0.62 ? plain(hex('#efece4'), { flood: 0.9 }) : { ...gold, flood: 0.9 }; bell(m, 0, 0, R, skin, 1.08); if (t.big > 0.3) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; bell(m, Math.cos(a) * R * 1.22, Math.sin(a) * R * 1.22, R * 0.16, skin); } },
  /** Bagan: a temple of red brick in terraces, a tower like a cob of maize on it, porches on its sides. */
  bagan(m, t) {
    const B = clamp(Math.min(t.W, t.D) * 0.8, 3, 34), h = B * 0.36 + 0.8, brick = pick(C('#a8674a #9a5c42 #b4745a'), t.r(1)), side = wall(STUFF.brick, OPEN.lancet, brick, brick.map((v) => v * 0.8), { flood: 0.4 }), bare = { ...side, b: 0 }; m.walls(rect(0, 0, B, B), DEEP, h, side); m.lid(rect(0, 0, B, B), h, plain(brick)); m.four(0, 0, (i) => { if (B < 7 && i !== 2) return; const w = B * 0.36; m.walls(rect(B * 0.6, 0, B * 0.24, w), DEEP, h * 0.8, (k) => (k === 1 ? bare : { ...side, b: OPEN.portal })); m.gable(B * 0.6, 0, B * 0.24, w, h * 0.8, w * 0.5, roof(COVER.plain, brick), bare, { over: 0.1 }); });
    let y = h; for (let i = 0; i < 3; i++) { const w = B * (0.84 - i * 0.16), e = B * 0.075; m.box(0, 0, w, w, y, y + e, bare, plain(brick)); if (B > 6) for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.lathe(a * w * 0.47, b * w * 0.47, [[B * 0.03, y + e], [B * 0.024, y + e + B * 0.06], [0, y + e + B * 0.12]], 6, plain(brick, { near: true })); y += e; }
    const n = 6, P = (u) => B * 0.4 * (1 - 0.62 * u ** 1.7); for (let i = 0; i < n; i++) m.taper(rect(0, 0, P(i / n), P(i / n)), y + (B * 0.5 * i) / n, rect(0, 0, P((i + 1) / n), P((i + 1) / n)), y + (B * 0.5 * (i + 1)) / n, { surf: SURF.carved, b: 0, rgb: brick, rgb2: brick, flood: 0.4 }); m.lathe(0, 0, [[P(1) * 0.45, y + B * 0.5], [P(1) * 0.25, y + B * 0.62], [0, y + B * 0.86]], 10, t.r(2) < 0.5 ? gold : plain(brick));
  },
  /** Sri Lanka: a white dome like a bubble, a square box on it, a ringed spire. */
  dagoba(m, t) { const R = clamp(Math.min(t.W, t.D) * 0.44, 2.4, 40), white = plain(hex('#f3f1ea'), { flood: 0.9 }), box = hex('#efece4'); m.lathe(0, 0, [[R * 1.28, DEEP], [R * 1.28, R * 0.12], [R * 1.12, R * 0.13], [R * 1.12, R * 0.22], [R * 1.02, R * 0.23], [R * 1.02, R * 0.3]], 24, white); domeOn(m, 0, 0, R * 0.3, R, R * 0.98, white, 24); m.box(0, 0, R * 0.42, R * 0.42, R * 1.24, R * 1.5, { surf: SURF.carved, b: 0, rgb: box, rgb2: box }, plain(box)); m.lathe(0, 0, [[R * 0.13, R * 1.5], [R * 0.17, R * 1.56], [R * 0.05, R * 2.1], [0, R * 2.2]], 12, white); m.finial(0, R * 2.16, 0, R * 0.14 + 0.4, 'spike', gold); },
  /** Bali: a gate split down the middle, towers of black thatch, three to eleven roofs high, among frangipani. */
  balinese(m, t) {
    const W = clamp(t.W, 12, 44), D = clamp(t.D, 10, 34), stone = hex('#8f8a80'), red = wall(STUFF.brick, 0, hex('#a8603e'), stone, { flood: 0.3 }), thatch = roof(COVER.thatch, hex('#2f2a26')), carve = { surf: SURF.carved, b: 0, rgb: stone, rgb2: stone, flood: 0.3 }, lid = plain(stone); for (const k of [1, -1]) { m.box(0, k * D / 2, W, 0.6, DEEP, 2.1, red, lid); m.box(-W / 2, k * D * 0.32, 0.6, D * 0.36, DEEP, 2.1, red, lid); } m.box(W / 2, 0, 0.6, D, DEEP, 2.1, red, lid);
    const g = clamp(D * 0.16, 2.4, 5); for (const k of [1, -1]) { let y = DEEP; for (let i = 0; i < 5; i++) { const w = g * (1 - i * 0.17), e = (i ? y : 0) + g * (i ? 0.42 : 0.7); m.box(-W / 2, k * (0.75 + w / 2), g * 0.52 * (1 - i * 0.12), w, y, e, i % 2 ? red : carve, lid); y = e; } }
    const meru = (x, z, w, n) => { m.box(x, z, w * 1.5, w * 1.5, DEEP, 1.2, carve, lid); m.walls(rect(x, z, w, w), 1.2, 1.2 + w * 0.7, wall(STUFF.boards, 0, hex('#8a5a34'))); let y = 1.2 + w * 0.7, q = w * 1.72; for (let i = 0; i < n; i++) { m.hip(x, z, q * 0.6, q * 0.6, y, q * 0.42, thatch, { ridge: 0, over: q * 0.2 }); y += q * 0.3; q *= 0.88; } m.finial(x, y + q * 0.08, z, 0.7, 'spike', gold); }, many = t.big > 0.5; meru(W * 0.24, 0, clamp(D * 0.14, 1.9, 3.8), many ? 9 : 5); meru(W * 0.28, D * 0.27, clamp(D * 0.11, 1.6, 3), 3); if (t.r(1) < 0.6) meru(W * 0.05, -D * 0.25, clamp(D * 0.11, 1.6, 3), many ? 5 : 3);
    m.at([-W * 0.12, 0, D * 0.12], 0, () => { m.box(0, 0, 5, 4, DEEP, 0.8, carve, lid); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.box(a * 2.1, b * 1.6, 0.2, 0.2, 0.8, 3, plain(hex('#8a5a34'))); m.hip(0, 0, 5, 4, 3, 1.9, thatch, { over: 0.8 }); });
  },
  /** Mongolia, Buryatia and wherever the way goes over a pass: a white stupa with a spire of rings. */
  chorten(m, t) { const B = clamp(Math.min(t.W, t.D) * 0.8, 2, 18), white = plain(hex('#efece4'), { flood: 0.6 }); for (let i = 0; i < 4; i++) m.box(0, 0, B * (1 - i * 0.13), B * (1 - i * 0.13), i ? B * 0.12 * i : DEEP, B * 0.12 * (i + 1), white); m.lathe(0, 0, [[B * 0.24, B * 0.48], [B * 0.33, B * 0.62], [B * 0.31, B * 0.8], [B * 0.16, B * 0.92]], 16, white); m.box(0, 0, B * 0.2, B * 0.2, B * 0.92, B * 1.04, plain(hex('#d9a43c'))); m.lathe(0, 0, [[B * 0.1, B * 1.04], [B * 0.03, B * 1.5], [B * 0.09, B * 1.52], [0, B * 1.62]], 12, gold); },
};
