import { COVER, OPEN, STUFF, SURF } from './kinds.js';
import { hex, ngon, rect } from './mason.js';
import { C, COPPER, GOLD, OLDTILE, WHITE, ball, clamp, domeOn, foot, gold, hall, onion, pick, plain, roof, shaft, wall } from './west.js';

/** Churches of the east, as in west.js. */
const DEEP = -3, NIGHT = (t, share) => (t.r(90) < share ? [0.9, 0.35] : 0), dark = { surf: SURF.plain, rgb: hex('#3a3632') };
/** A drum with windows and what covers it. */
const drum = (m, x, z, y, r, h, pen, n = 12) => m.block(ngon(x, z, r, n), y, y + h, { ...pen, b: OPEN.lancet }, null);

export const ORTHODOX = {
  /** The Cyclades: a white cube, a blue dome, a wall with two bells. */
  cycladic(m, t) {
    const B = clamp(t.D * 0.92, 4.2, 12), L = clamp(t.W * 0.94, 5, 20), H = B * 0.62 + 0.6, white = hex('#f3f1ea'), blue = plain(pick(C('#2f62a8 #2a589c #3a70b4'), t.r(1)), { flood: 0.3 }), side = wall(STUFF.plaster, OPEN.none, white, white, { flood: [0.6, 0.2] }), x = -L / 2;
    m.walls(rect(0, 0, L, B), -3, 0, plain(white)); m.walls(rect(0, 0, L, B), 0, H, side); m.lid(rect(0, 0, L, B), H, plain(white)); m.at([x, 0, 0], Math.PI, () => { m.plate(0.05, 1.15, 0, 1.1, 2.3, wall(STUFF.boards, 0, hex('#2f62a8'))); });
    if (t.r(2) < 0.78 && L > 5.4) { const r = B * 0.34, X = L * 0.14; m.block(ngon(X, 0, r, 8), H, H + r * 0.75, { ...side, b: OPEN.slits }, null); domeOn(m, X, 0, H + r * 0.75, r * 1.05, r * 0.95, blue); m.finial(X, H + r * 1.65, 0, 0.9, 'latin', plain(white)); } else { const n = 7, P = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [Math.cos(a) * B * 0.5, H + Math.sin(a) * B * 0.32]; }); for (let i = 0; i < n; i++) m.face([[L / 2, P[i][1], P[i][0]], [L / 2, P[i + 1][1], P[i + 1][0]], [-L / 2, P[i + 1][1], P[i + 1][0]], [-L / 2, P[i][1], P[i][0]]].reverse(), t.r(3) < 0.3 ? blue : plain(white), [[0, 0], [1, 0], [1, 1], [0, 1]]); for (const k of [1, -1]) for (let i = 0; i < n; i++) m.face([[k * L / 2, H, 0], ...(k > 0 ? [P[i], P[i + 1]] : [P[i + 1], P[i]]).map(([z, y]) => [k * L / 2, y, z])], plain(white), [[0, 0], [1, 0], [1, 1]]); }
    const w = B * 0.4, y = H + B * 0.05; m.box(x + 0.3, 0, 0.6, w, H - 0.2, y + w * 1.25, { ...side, b: OPEN.belfry }, plain(white)); m.box(x + 0.3, 0, 0.6, w * 0.5, y + w * 1.25, y + w * 1.8, { ...side, b: OPEN.belfry }, plain(white)); m.finial(x + 0.3, y + w * 1.8, 0, 0.9, 'latin', plain(white));
  },
  /** Greece, Serbia, Macedonia, Bulgaria: a cross of tiled roofs, stone with rows of brick, domes on tall drums. */
  byzantine(m, t) {
    const B = clamp(t.D * 0.95, 7, 24), L = clamp(t.W * 0.95, B, 34), H = B * 0.56 + 1, body = pick(t.white ? C('#ece6da #e6dcc4') : C('#c9a98a #cbb48e #b98a68 #d2bf9c'), t.r(1)), side = wall(t.white ? STUFF.plaster : STUFF.banded, OPEN.lancet, body, t.white ? WHITE : body.map((v, i) => v * [0.86, 0.68, 0.62][i])), cover = t.metal ? roof(COVER.copper, pick(COPPER, t.r(2))) : roof(COVER.clay, pick(C('#a8583c #b0644a #9a4e36'), t.r(2))), light = NIGHT(t, 0.5), x = L * 0.08;
    m.walls(rect(0, 0, L, B), -3, 0, foot(body)); m.walls(rect(0, 0, L, B), 0, H * 0.72, (i) => ({ ...side, b: i === 1 ? OPEN.portal : OPEN.lancet, flood: light })); m.hip(0, 0, L, B, H * 0.72, B * 0.16, cover, { over: 0.4 });
    for (const [w, d, a] of [[L * 0.98, B * 0.44, 0], [B * 0.98, B * 0.44, Math.PI / 2]]) m.at([a ? x : 0, 0, 0], a, () => { m.walls(rect(0, 0, w, d), H * 0.6, H * 1.12, { ...side, b: OPEN.lancet, flood: light ? 0.5 : 0 }); m.gable(0, 0, w, d, H * 1.12, d * 0.36, cover, { ...side, b: OPEN.none }); });
    const r = B * 0.235, y = H * 1.2, h = B * 0.34; drum(m, x, 0, y, r, h, { ...side, flood: light ? 0.6 : 0 }); domeOn(m, x, 0, y + h, r * 1.1, r * 0.85, cover); m.finial(x, y + h + r * 0.8, 0, 1.5, 'latin', t.metal ? gold : dark);
    if (t.big > 0.4) for (const [i, k] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const X = x + i * B * 0.36, Z = k * B * 0.34, q = r * 0.52; drum(m, X, Z, H * 0.74, q, h * 0.95, side, 8); domeOn(m, X, Z, H * 0.74 + h * 0.95, q * 1.12, q * 0.9, cover, 10); m.finial(X, H * 0.74 + h * 0.95 + q * 0.8, Z, 1, 'latin', t.metal ? gold : dark, true); }
    if (t.tower ?? t.r(4) < 0.6) { const w = B * 0.26, X = -L / 2 + w * 0.5, T = H * 1.9; shaft(m, X, 0, w, [[T * 0.64, OPEN.slits], [T, OPEN.belfry]], { ...side, flood: light }); m.hip(X, 0, w, w, T, w * 0.5, cover, { ridge: 0, over: 0.35 }); m.finial(X, T + w * 0.45, 0, 1.4, 'latin', t.metal ? gold : dark); }
  },
  /** Russia: a white cube with zakomary, five onions of gold, blue or green, a bell tower under a tent or a needle. */
  russian(m, t) {
    const B = clamp(Math.min(t.D * 0.95, t.W * 0.55), 6.5, 19), H = B * 0.82, x = t.W / 2 - B / 2, body = pick(t.bodies ?? C('#f0ece2 #f0ece2 #e8cf9a #d89a86 #b8ccd8 #a85a4a'), t.r(1)), side = wall(STUFF.plaster, OPEN.round, body, WHITE), five = t.big > 0.3, cap = t.r(2) < 0.42 ? gold : t.r(2) < 0.68 ? roof(COVER.copper, hex('#5f8f78')) : t.r(2) < 0.86 ? plain(hex('#2f4f8c')) : roof(COVER.shingle, hex('#5a5a5c')), green = roof(COVER.seam, pick(C('#5f8f78 #6a7a80 #7a4a3e'), t.r(3))), light = NIGHT(t, 0.6);
    m.walls(rect(x, 0, B, B), -3, 0, foot(body)); m.walls(rect(x, 0, B, B), 0, H * 0.55, { ...side, b: OPEN.round, flood: light }); m.walls(rect(x, 0, B, B), H * 0.55, H, { ...side, b: OPEN.niches, flood: light ? 0.5 : 0 }); m.box(x, 0, B + 0.5, B + 0.5, H - 0.12, H + 0.22, plain(WHITE)); m.hip(x, 0, B, B, H + 0.2, B * 0.13, green, { ridge: 0, over: 0.45 }); for (let i = 0, n = 3; i < n; i++) m.lathe(x + B / 2, (i - 1) * B * 0.3, [[B * 0.14, -1], [B * 0.14, H * 0.5], [B * 0.05, H * 0.6], [0, H * 0.62]], 8, { ...side, b: 0 });
    const put = (X, Z, r, y, h) => { m.block(ngon(X, Z, r, 10), y, y + h, { ...side, b: OPEN.lancet, flood: light ? 0.6 : 0 }, null); const tip = onion(m, X, Z, y + h, r * 1.42, r * 3.5, cap, { neck: 0.7 }); m.finial(X, tip - r * 0.15, Z, r * 1.6 + 0.6, 'orthodox', gold); }; const c = B * (five ? 0.13 : 0.17); put(x, 0, c, H + B * 0.06, B * 0.34); if (five) for (const [i, k] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) put(x + i * B * 0.31, k * B * 0.31, c * 0.72, H, B * 0.26);
    const l = t.W - B, w = clamp(B * 0.36, 3, 6.4), X = -t.W / 2 + w / 2, h = H * 0.5; if (l > w + 2) { m.walls(rect(x - B / 2 - (l - w) / 2, 0, l - w + 0.4, B * 0.8), -3, h, { ...side, b: OPEN.round }); m.gable(x - B / 2 - (l - w) / 2, 0, l - w + 0.4, B * 0.8, h, B * 0.2, green, null); }
    const T = H * 1.35, tent = t.r(4) < 0.45; shaft(m, X, 0, w, [[T * 0.5, OPEN.portal], [T * 0.74, OPEN.oculus]], { ...side, flood: light }); m.block(ngon(X, 0, w * 0.48, 8), T * 0.74, T, { ...side, b: OPEN.belfry, flood: light ? 0.6 : 0 }, null); const tip = T + w * (tent ? 1.9 : 2.6); m.lathe(X, 0, tent ? [[w * 0.62, T], [w * 0.1, tip]] : [[w * 0.6, T], [w * 0.4, T + w * 0.4], [w * 0.14, T + w * 0.75], [w * 0.07, tip]], 8, tent ? green : cap, { round: false }); const e = onion(m, X, 0, tip - 0.2, w * 0.16, w * 0.42, cap, { n: 8 }); m.finial(X, e - 0.1, 0, 1.7, 'orthodox', gold);
  },
  /** Ukraine: white and gold or green, domes like pears in the manner of the Cossacks. */
  ukrainian(m, t) {
    const B = clamp(Math.min(t.D * 0.9, t.W * 0.42), 6, 15), H = B * 1.05, body = pick(C('#f0ece2 #cfe0e4 #e9d9a8 #f0ece2'), t.r(1)), side = wall(STUFF.plaster, OPEN.round, body, WHITE), cap = t.r(2) < 0.5 ? gold : roof(COVER.copper, hex('#4f8a72')), light = NIGHT(t, 0.55);
    const pear = (X, r, y) => { const p = [[1.08, 0], [1.1, 0.06], [0.86, 0.2], [0.98, 0.34], [0.78, 0.5], [0.34, 0.6], [0.3, 0.72], [0.34, 0.78], [0.2, 0.92], [0, 1]]; m.lathe(X, 0, p.map(([a, b]) => [a * r, y + b * r * 2.5]), 12, cap); m.finial(X, y + r * 2.4, 0, r * 0.5 + 0.7, 'orthodox', gold); };
    for (const [X, b, h] of [[0, B, H], [B * 0.95, B * 0.72, H * 0.8], [-B * 0.95, B * 0.72, H * 0.8]]) { const r = b * 0.52; m.block(ngon(X, 0, r, 8), -3, h, { ...side, flood: light }, null); m.block(ngon(X, 0, r + 0.3, 8), h - 0.1, h + 0.25, plain(WHITE)); m.lathe(X, 0, [[r * 1.02, h + 0.2], [r * 0.6, h + r * 0.5]], 8, cap === gold ? roof(COVER.copper, hex('#4f8a72')) : cap, { round: false }); m.block(ngon(X, 0, r * 0.56, 8), h + r * 0.45, h + r * 1.05, { ...side, b: OPEN.lancet, flood: light ? 0.5 : 0 }, null); pear(X, r * 0.58, h + r * 1.05); }
  },
  /** The Carpathians, Maramures: all of wood, a steep roof of shingles, a tower with a gallery and a long spire. */
  wooden(m, t) {
    const W = clamp(t.W, 11, 24), D = clamp(t.D, 6, 11), H = 2.8, logs = wall(STUFF.logs, OPEN.none, hex('#6a5240'), hex('#5a4434')), tar = roof(COVER.shingle, hex('#6a6058')), x = -W * 0.22, w = D * 0.42, T = H + D * 1.25;
    m.walls(rect(0, 0, W * 0.92, D * 0.8), -2, 0, foot(hex('#8a8680'))); m.walls(rect(0, 0, W * 0.92, D * 0.8), 0, H, logs); m.hip(0, 0, W * 0.92, D * 0.8, H, D * 0.95, tar, { over: 1.0, ridge: W * 0.62, flare: 0.16 });
    m.walls(rect(x, 0, w, w), H, T, logs); m.walls(rect(x, 0, w + 0.9, w + 0.9), T - 0.2, T + 1.7, wall(STUFF.boards, OPEN.arcade, hex('#5a4434'), hex('#4a3628'))); m.lid(rect(x, 0, w + 0.9, w + 0.9), T - 0.2, plain(hex('#4a3628')), -1); m.lathe(x, 0, [[(w + 1.6) * 0.71, T + 1.6], [w * 0.34, T + 2.9], [w * 0.1, T + D * 1.1], [0, T + D * 1.75]], t.tent ? 8 : 4, tar, { round: false }); for (const [i, k] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.lathe(x + i * w * 0.55, k * w * 0.55, [[0.42, T + 1.7], [0, T + 3.4]], 4, tar, { round: false }); m.finial(x, T + D * 1.72, 0, 1.4, 'latin', dark);
  },
  /** Armenia, Georgia: blond or red stone, a cross of gables, a drum under a pointed cone. */
  caucasian(m, t) {
    const B = clamp(t.D * 0.96, 7, 19), L = clamp(t.W * 0.92, B, 27), H = B * 0.68, body = pick(C('#c2a27c #b98a6c #cbb692 #a87a5e'), t.r(1)), side = wall(STUFF.ashlar, OPEN.slits, body, body.map((v) => v * 0.9)), stone = roof(COVER.plain, body.map((v) => v * 0.86)), light = NIGHT(t, 0.5);
    for (const [w, d, a, h] of [[L, B * 0.46, 0, H * 1.12], [B, B * 0.46, Math.PI / 2, H * 1.12], [L * 0.9, B * 0.94, 0, H * 0.72]]) m.at([0, 0, 0], a, () => { m.walls(rect(0, 0, w, d), -3, h, (i) => ({ ...side, b: i === 1 && !a ? OPEN.portal : OPEN.slits, flood: light })); if (d > B * 0.6) m.hip(0, 0, w, d, h, B * 0.1, stone, { over: 0.3 }); else m.gable(0, 0, w, d, h, d * 0.48, stone, { ...side, b: OPEN.slits }, { over: 0.3 }); });
    const r = B * 0.21, y = H * 1.2, h = B * 0.44; m.block(ngon(0, 0, r, 12), y, y + h, { ...side, b: OPEN.lancet, flood: light ? 0.6 : 0 }, null); m.lathe(0, 0, [[r * 1.12, y + h], [0, y + h + r * 2.1]], 12, stone, { round: false }); m.finial(0, y + h + r * 2.05, 0, 1.4, 'latin', gold);
  },
  /** Ethiopia: round, under wide cones of tin, painted green, yellow and red. */
  ethiopian(m, t) {
    const R = clamp(Math.min(t.W, t.D) * 0.48, 5, 15), H = R * 0.42 + 1.2, body = pick(C('#e6d9a8 #dcd6c6 #cfe0c2'), t.r(1)), tin = roof(COVER.tin, pick(C('#a8aaa6 #8fa08a #b4a48e'), t.r(2))), light = NIGHT(t, 0.3), ring = (r, n = 16) => ngon(0, 0, r, n);
    m.walls(ring(R), -2, 0.3, foot(hex('#8a8076'))); m.walls(ring(R * 0.94), 0.3, H, wall(STUFF.plaster, OPEN.round, body, hex('#2f7a4a'), { flood: light })); [['#2f7a4a', 0], ['#e0b83c', 0.24], ['#b43a2e', 0.48]].forEach(([c, y]) => m.walls(ring(R * 0.955), H - 1 + y, H - 0.78 + y, plain(hex(c), { near: true }))); m.lathe(0, 0, [[R * 1.16, H - 0.4], [R * 0.52, H + R * 0.34]], 16, tin); m.walls(ring(R * 0.5), H + R * 0.32, H + R * 0.56, wall(STUFF.plaster, OPEN.storeys, body, hex('#b43a2e'))); m.lathe(0, 0, [[R * 0.64, H + R * 0.52], [0, H + R * 0.92]], 16, tin); m.finial(0, H + R * 0.9, 0, 1.9, 'celtic', gold);
  },
};
export { ball, GOLD, OLDTILE };
