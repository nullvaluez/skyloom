import { COVER, OPEN, STUFF, SURF } from './kinds.js';
import { hex, ngon, rect } from './mason.js';
import { bulb } from './islam.js';
import { C, clamp, domeOn, foot, gold, pick, plain, roof, wall } from './west.js';

/** Temples of the Indian lands, a function each, as in west.js: the gate at -x, the shrine toward +x. */
const DEEP = -3;
/** A tower that leans in as it rises: tiers of carving, each a little smaller. */
function tiers(m, x, z, w, d, y, high, n, pen, top = 0.42) { let Y = y; const band = plain(pen.rgb2); for (let i = 0; i < n; i++) { const a = 1 - (i / n) * (1 - top), b = 1 - ((i + 0.82) / n) * (1 - top), h = (high / n) * (1.24 - (0.48 * i) / (n - 1 || 1)); m.taper(rect(x, z, w * a, d * a), Y, rect(x, z, w * b, d * b), Y + h * 0.84, { ...pen, flood: 0.8 }); m.box(x, z, w * a, d * a, Y + h * 0.84, Y + h, band); Y += h; } return Y; }
/** A jar and a spike of gold. */
export const kalasha = (m, x, y, z, r) => m.lathe(x, z, [[r * 0.4, y], [r, y + r * 0.7], [r * 0.7, y + r * 1.4], [r * 0.28, y + r * 1.7], [r * 0.5, y + r * 2.1], [0, y + r * 3.6]], 10, gold);
/** Walls round a court, seen from both sides. */
const court = (m, W, D, h, pen, inside) => { const a = rect(0, 0, W, D), b = rect(0, 0, W - 0.8, D - 0.8), n = 4; m.walls(a, DEEP, h, pen); for (let i = 0; i < n; i++) m.wall(b[i], b[(i + 1) % n], DEEP, h, inside); };

export const INDIA = {
  /** The south: a gate tower of many storeys full of painted figures, a barrel on top with a row of spikes, walls in stripes of red and white, a low hall, a small dome over the shrine. */
  gopuram(m, t) {
    const W = clamp(t.W, 9, 70), D = clamp(t.D, 7, 60), great = t.big > 0.62, w = clamp(D * 0.36, 4.4, 17), d = w * 0.62, T = clamp(t.high > 12 ? t.high : w * (great ? 2.3 : 1.75), 8, 46), many = t.r(1) < 0.78, base = hex('#cdbfa6'), body = { surf: SURF.carved, b: many ? 1 : 0, rgb: many ? pick(C('#d8b48c #c9d2c2 #e0c4a0'), t.r(2)) : hex('#cbb894'), rgb2: hex('#e9dcc0') }, wallH = clamp(D * 0.08 + 2.2, 2.6, 5.5);
    court(m, W, D, wallH, wall(STUFF.banded, 0, hex('#b4483a'), hex('#efe8dc')), plain(base));
    const gate = (x, W2, D2, H2) => {
      const f = H2 * 0.2; m.walls(rect(x, 0, D2, W2), DEEP, f, (i) => wall(STUFF.ashlar, i === 1 || i === 3 ? OPEN.portal : OPEN.niches, base, hex('#a89878'), { flood: 0.7 })); m.box(x, 0, D2 * 1.06, W2 * 1.06, f, f + 0.35, plain(hex('#e9dcc0')));
      const y = tiers(m, x, 0, D2 * 0.96, W2 * 0.96, f + 0.3, H2 * 0.62, H2 > 22 ? 7 : H2 > 13 ? 5 : 3, body), l = W2 * 0.46, r = D2 * 0.24, n = 6;
      m.at([x, y, 0], Math.PI / 2, () => {
        const P = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r * 1.35]; });
        m.grid([1, -1].map((e) => P.map(([z, v]) => [(e * l) / 2, v, z])), { ...body, rgb: hex('#d9b25c') }, { uv: (a, c) => [a * l, c * r * 0.6], L: l, H: r * 3.6 });
        for (const e of [1, -1]) for (let i = 0; i < n; i++) m.face([[(e * l) / 2, 0, 0], ...(e > 0 ? [P[i], P[i + 1]] : [P[i + 1], P[i]]).map(([z, v]) => [(e * l) / 2, v, z])], plain(hex('#c9763c')), [[0, 0], [1, 0], [1, 1]]);
        const q = H2 > 16 ? 7 : 5; for (let i = 0; i < q; i++) kalasha(m, (i / (q - 1) - 0.5) * l * 0.92, r * 1.3, 0, r * 0.13);
      });
    };
    gate(-W / 2 + d * 0.45, w, d, T); if (great && W > 34) gate(W / 2 - d * 0.35, w * 0.72, d * 0.72, T * 0.66);
    const L = W * 0.44, B = D * 0.46, h = wallH * 1.15; m.walls(rect(W * 0.06, 0, L, B), DEEP, h, wall(STUFF.ashlar, OPEN.arcade, base, base)); m.lid(rect(W * 0.06, 0, L + 0.8, B + 0.8), h + 0.1, plain(hex('#b8aa90')));
    const s = clamp(B * 0.42, 2.4, 8), X = W * 0.06 + L * 0.34, y = tiers(m, X, 0, s, s, h, s * 0.9, 2, body, 0.7); bulb(m, X, 0, y, s * 0.36, s * 0.55, great ? gold : body, { bulge: 1.1, n: 10 }); kalasha(m, X, y + s * 0.52, 0, s * 0.07);
  },
  /** Kerala: low wide roofs of tile or copper one over the other, a round shrine, walls of wood, a lamp mast of brass. */
  keralan(m, t) {
    const W = clamp(t.W, 12, 46), D = clamp(t.D, 9, 38), clay = t.r(1) < 0.72, tile = roof(clay ? COVER.clay : COVER.copper, clay ? pick(C('#8a4a34 #7c4430 #94543c'), t.r(2)) : hex('#8a7a58')), white = hex('#ece6d8'), wood = wall(STUFF.boards, OPEN.screens, hex('#6a452e'), hex('#5a3a28'), { flood: 0.4 }), side = wall(STUFF.plaster, OPEN.none, white, white), band = 3.6;
    const walk = (x, z, l, turn) => m.at([x, 0, z], turn, () => { m.walls(rect(0, 0, l, band), DEEP, 2.4, side); m.gable(0, 0, l, band, 2.4, 1.9, tile, side, { over: 0.9 }); }); // the walk round the court
    for (const k of [1, -1]) { walk(0, k * (D / 2 - band / 2), W, 0); walk(k * (W / 2 - band / 2), 0, D - band, Math.PI / 2); }
    m.at([-W / 2 + band / 2, 0, 0], Math.PI / 2, () => { const w = clamp(D * 0.26, 5, 9); m.walls(rect(0, 0, w, band * 1.25), 0, 5, wood); m.hip(0, 0, w, band * 1.25, 5, 2.6, tile, { over: 1.3, ridge: w * 0.6, flare: 0.1 }); m.gable(0, 0, w * 0.62, band * 0.5, 6.7, 1.5, tile, wood, { over: 0.35 }); });
    const r = clamp(Math.min(W, D) * 0.16, 2.4, 6.5), x = W * 0.12, soft = t.r(3) < 0.55, n = soft ? 18 : 4, k = soft ? 1 : 1.25; m.block(ngon(x, 0, r * k, n), DEEP, 3, wood, null); m.lathe(x, 0, [[r * 1.42 * k, 2.6], [r * 0.7 * k, 2.6 + r * 0.62]], n, tile, { round: soft }); m.block(ngon(x, 0, r * 0.66 * k, n), 2.6 + r * 0.6, 3.4 + r * 0.62, wood, null); m.lathe(x, 0, [[r * 0.98 * k, 3.1 + r * 0.62], [0, 3.2 + r * 1.75]], n, tile, { round: soft }); kalasha(m, x, 3 + r * 1.72, 0, 0.34);
    m.lathe(-W * 0.16, 0, [[0.34, 0], [0.16, 0.8], [0.13, 9.5], [0.26, 9.7], [0, 10.6]], 8, gold);
  },
  /** The north: a tower of stone or white plaster that curves inward to a ribbed cushion, a flag, a porch before it. */
  shikhara(m, t) {
    const B = clamp(Math.min(t.D, t.W * 0.62) * 0.9, 3.2, 20), H = clamp(t.high > 9 ? t.high * 0.92 : B * 1.75, 6, 38), white = t.r(1) < 0.5, body = white ? pick(C('#efeae0 #f0e2cc #e9dcd4'), t.r(2)) : pick(C('#c9a07a #b98a66 #cbb08a'), t.r(2)), paint = pick(C('#d9742c #c8482c #d9a43c'), t.r(3)), skin = { surf: SURF.carved, b: 0, rgb: body, rgb2: body, flood: 0.7 }, rib = white ? plain(body, { flood: 0.7 }) : skin, x = t.W / 2 - B / 2, base = B * 0.42, side = wall(white ? STUFF.plaster : STUFF.ashlar, OPEN.niches, body, white ? paint : body, { flood: 0.7 });
    m.walls(rect(x, 0, B * 1.06, B * 1.06), DEEP, 0.5, foot(body)); m.walls(rect(x, 0, B * 0.94, B * 0.94), 0.5, base, side); m.box(x, 0, B, B, base, base + 0.3, plain(white ? paint : body)); const n = 7, P = (u) => B * 0.46 * (1 - 0.72 * u ** 2.1), up = (u) => base + 0.3 + (H - base) * 0.86 * u;
    for (let i = 0; i < n; i++) { const a = P(i / n) * 2, b = P((i + 1) / n) * 2, y0 = up(i / n), y1 = up((i + 1) / n), k = 1.07, s = 0.62; m.taper(rect(x, 0, a, a), y0, rect(x, 0, b, b), y1, skin); m.taper(rect(x, 0, a * k, a * s), y0, rect(x, 0, b * k, b * s), y1, rib); m.taper(rect(x, 0, a * s, a * k), y0, rect(x, 0, b * s, b * k), y1, rib); }
    const y = up(1), r = P(1) * 1.25; m.lathe(x, 0, [[r * 0.8, y - 0.1], [r * 1.18, y + r * 0.32], [r * 0.8, y + r * 0.66], [0, y + r * 0.75]], 16, white ? plain(paint) : skin); kalasha(m, x, y + r * 0.7, 0, r * 0.34); m.finial(x + r * 0.5, y, r * 0.4, H * 0.2, 'flag', { surf: SURF.plain, rgb: hex('#8a6a4a'), cloth: { rgb: hex('#e2641e') } });
    const l = t.W - B, h = base * 0.86, X = x - B / 2 - l / 2, soft = t.r(4) < 0.6; if (l > 2.2) { m.walls(rect(X, 0, l, B * 0.8), DEEP, h, { ...side, b: OPEN.arcade, flood: 0.5 }); m.lid(rect(X, 0, l + 0.5, B * 0.8 + 0.5), h + 0.06, plain(body)); const q = Math.min(l, B * 0.8) * 0.4; if (soft) domeOn(m, X, 0, h, q, q * 0.8, plain(body), 12); else m.hip(X, 0, l, B * 0.8, h, B * 0.28, skin, { over: 0.2 }); kalasha(m, X, h + (soft ? q * 0.76 : B * 0.26), 0, 0.28); }
  },
  /** A shrine at the roadside or in a village: a painted box with a small spire, a flag. */
  shrine(m, t) {
    const B = clamp(Math.min(t.D, t.W) * 0.7, 2.6, 6), h = B * 0.7 + 0.8, body = pick(C('#e8dcc8 #e2b48c #d8c8b4 #e9d27c #d99a86 #b8d0cc'), t.r(1)), paint = pick(C('#d9742c #c8482c #3f7f9c'), t.r(2)), skin = { surf: SURF.carved, b: t.south ? 1 : 0, rgb: body, rgb2: paint }, x = B * 0.16;
    m.walls(rect(0, 0, B * 1.5, B * 1.15), DEEP, 0.4, foot(hex('#a89a86'))); m.walls(rect(0, 0, B * 1.4, B), 0.4, h, (i) => wall(STUFF.plaster, i === 1 ? OPEN.portal : 0, body, paint, { flood: 0.5 })); m.lid(rect(0, 0, B * 1.6, B * 1.2), h + 0.1, plain(paint)); const y = tiers(m, x, 0, B * 0.86, B * 0.86, h + 0.1, B * (t.south ? 0.8 : 1.4), t.south ? 2 : 4, skin, t.south ? 0.72 : 0.3);
    if (t.south) bulb(m, x, 0, y, B * 0.3, B * 0.44, skin, { n: 8 }); else m.lathe(x, 0, [[B * 0.1, y], [B * 0.2, y + 0.2], [0, y + 0.4]], 8, plain(paint)); kalasha(m, x, y + (t.south ? B * 0.42 : 0.35), 0, 0.17); m.finial(-B * 0.7, 0.4, B * 0.5, h + B, 'flag', { surf: SURF.plain, rgb: hex('#8a6a4a'), cloth: { rgb: t.r(3) < 0.7 ? hex('#e2641e') : hex('#c8322a') } });
  },
  /** The Punjab: white, ribbed domes of gold or white, small ones at the corners, a tall flag in saffron cloth. */
  gurdwara(m, t) {
    const B = clamp(Math.min(t.D, t.W) * 0.86, 8, 30), h = clamp(B * 0.42, 4, 12), body = hex('#f1eee6'), saffron = hex('#e2741e'), side = wall(STUFF.plaster, OPEN.storeysRound, body, hex('#e2d6b8'), { flood: 1 }), dome = t.r(1) < 0.55 ? gold : plain(body, { flood: 0.6 }), r = B * 0.21;
    m.walls(rect(0, 0, B, B), DEEP, h, side); m.lid(rect(0, 0, B, B), h - 0.3, plain(body)); m.crenels(rect(0, 0, B, B), h, plain(body), { size: 0.7, high: 0.7 }); m.block(ngon(0, 0, r, 12), h - 0.3, h + r * 0.9, { ...side, b: OPEN.round }, null); const e = bulb(m, 0, 0, h + r * 0.9, r, r * 1.6, dome, { bulge: 1.18, n: 18 }); kalasha(m, 0, e - 0.2, 0, r * 0.12);
    for (const [i, k] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const X = i * B * 0.42, Z = k * B * 0.42, q = B * 0.075; m.block(ngon(X, Z, q, 8), h - 0.3, h + q * 2, { ...side, b: OPEN.arcade }, null); m.block(ngon(X, Z, q * 1.3, 8), h + q * 2, h + q * 2.1, plain(body)); bulb(m, X, Z, h + q * 2.1, q, q * 1.7, dome, { n: 8 }); }
    m.lathe(-B * 0.62, B * 0.4, [[0.24, 0], [0.17, h * 2.6], [0.3, h * 2.62], [0, h * 2.7]], 8, plain(saffron)); m.finial(-B * 0.62, h * 2.3, B * 0.4, 3.2, 'flag', { surf: SURF.plain, rgb: saffron, cloth: { rgb: saffron } });
  },
  /** Nepal: roof over roof of tile on brick, struts of carved wood, a tip of gold. */
  newari(m, t) {
    const B = clamp(Math.min(t.D, t.W) * 0.72, 3, 13), n = B > 7 ? 3 : 2, brick = wall(STUFF.brick, OPEN.screens, hex('#94533e'), hex('#4a3024'), { flood: 0.5 }), tile = roof(COVER.plain, hex('#7c4a38')), under = plain(hex('#5a3626')); for (let i = 0; i < 3; i++) m.box(0, 0, B * (1.9 - i * 0.3), B * (1.9 - i * 0.3), i ? i * 0.6 - 0.1 : DEEP, (i + 1) * 0.6, wall(STUFF.brick, 0, hex('#8a5a48')), plain(hex('#9a7a66')));
    let y = 1.8, w = B; for (let i = 0; i < n; i++) { const h = w * 0.46 + 0.8, last = i === n - 1, o = w * 0.34; m.walls(rect(0, 0, w, w), y, y + h, brick); m.lid(rect(0, 0, w + 2 * o, w + 2 * o), y + h - o * 0.5, under, -1); m.hip(0, 0, w, w, y + h - o * 0.5, last ? w * 0.9 : w * 0.62, tile, { ridge: 0, over: o }); if (last) { kalasha(m, 0, y + h - o * 0.5 + w * 0.88, 0, w * 0.13); break; } y += h - o * 0.5 + w * 0.4; w *= 0.68; }
  },
  /** Tibet, Ladakh, Bhutan: white walls that lean inward, a band of dark red under a flat roof, ornaments of gold, flags of prayer. */
  gompa(m, t) {
    const W = clamp(t.W * 0.96, 7, 46), D = clamp(t.D * 0.96, 6, 34), h = clamp(t.high > 5 ? t.high : D * 0.42 + 3, 5, 17), sand = plain(hex('#b8a88e')), side = wall(STUFF.plaster, OPEN.storeys, t.r(1) < 0.8 ? hex('#eeeae0') : hex('#a8483a'), hex('#2f2a28'), { flood: 0.4 }), red = hex('#7a2e24'); m.taper(rect(0, 0, W, D), DEEP, rect(0, 0, W * 0.93, D * 0.91), h * 0.84, side); m.box(0, 0, W * 0.935, D * 0.915, h * 0.84, h, plain(red), sand);
    const w = W * 0.42, d = D * 0.5, H = h * 1.36, x = W * 0.08, rich = t.r(2) < 0.6; if (t.big > 0.3) { m.taper(rect(x, 0, w, d), h - 0.2, rect(x, 0, w * 0.95, d * 0.94), H * 0.92, { ...side, rgb: red }); m.box(x, 0, w * 0.97, d * 0.96, H * 0.92, H, plain(hex('#5a2018')), rich ? null : sand); if (rich) m.hip(x, 0, w, d, H, d * 0.34, gold, { over: 0.8, flare: 0.3, lift: 0.4 }); }
    for (const [i, k] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.lathe(i * W * 0.44, k * D * 0.43, [[0.42, h], [0.42, h + 1.3], [0.2, h + 1.5], [0, h + 2]], 8, gold); const c = C('#3a68b0 #efece4 #c8322a #3f8f52 #e2b43c'); for (let i = 0; i < 12; i++) { const y = h * (0.9 - i * 0.066); m.box(-W * 0.52 - i * 0.55, D * 0.5 + i * 0.3, 0.02, 0.4, y, y + 0.45, plain(c[i % 5], { near: true })); }
  },
};
