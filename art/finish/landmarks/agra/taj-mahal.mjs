import { circle, rect } from '../kit.mjs';
import { range } from '../span.mjs';

/**
 * Taj Mahal, Ustad Ahmad Lahori, 1632 to 1653: white Makrana marble on a plinth of 95 m, 57 m square with cut corners, 73 m to the tip of its
 * finial, the dome about as high as the building is wide; four minarets of some 42 m, leaning outward a little; mosque and guest house of red
 * sandstone either side, the great gate at the garden's far end (Archaeological Survey of India; UNESCO; Wikipedia). Plan, diameters
 * and the heights of every ring and balcony: the map's building parts. x east, z south of the tomb's middle, y above the river terrace.
 */
const MARBLE = { sheet: 'limestone', tint: '#f4f1ea' }, SHADE = { sheet: 'limestone', tint: '#dcd7cc' }, INLAY = { sheet: 'plain', tint: '#8f8a80' }, GOLD = { sheet: 'plain', tint: '#b98d43' }, DARK = { sheet: 'plain', tint: '#33251f' }, LATTICE = { sheet: 'panes', tint: '#e9e5dc' };
const RED = { sheet: 'ashlar', tint: '#a5604a' }, PALE = { sheet: 'ashlar', tint: '#bd846a' }, PAVING = { sheet: 'ashlar', tint: '#a07a68' };
const glow = (s, lit) => ({ ...s, lit });

/** The four-centred arch of the Mughals: round at its haunches, then nearly straight to a point. */
const arch = (c, w, y0, y1, n = 5) => {
  const r = 0.31 * w, spring = y1 - 0.465 * w, half = []; for (let i = 0; i <= n; i++) { const t = ((55 * Math.PI) / 180) * (i / n); half.push([w / 2 - r + r * Math.cos(t), spring + r * Math.sin(t)]); }
  return [[c - w / 2, y0], [c + w / 2, y0], ...half.map(([x, y]) => [c + x, y]), [c, y1], ...half.reverse().map(([x, y]) => [c - x, y])];
};
/** A flat front from a to b ([x, z], outside as in Kit.wall) with arched niches [middle, width, foot, head, depth] cut into it; the ground of a niche carries doors: dark ones in red stone, lattices of marble in white. */
function front(k, a, b, y0, y1, niches, stone, inner = SHADE, door = inner === SHADE ? LATTICE : DARK) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  k.at([(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2], yaw, () => {
    if (k.lod > 1) return void k.use(stone).wall([-L / 2, 0], [L / 2, 0], y0, y1);
    const n = k.lod ? 2 : 5;
    k.use(stone).plate([[-L / 2, y0], [L / 2, y0], [L / 2, y1], [-L / 2, y1]], niches.map(([c, w, lo, hi]) => arch(c, w, lo, hi, n)), 0.3, { origin: [0, 0, -0.15], back: false, rim: false });
    for (const [c, w, lo, hi, d] of niches) {
      const o = arch(c, w, lo, hi, n), m = o.length; k.use(inner); // its sides and vault, then its ground
      for (let i = 0; i < m; i++) { const p = o[i], q = o[(i + 1) % m]; k.face([[p[0], p[1], 0], [p[0], p[1], -d], [q[0], q[1], -d], [q[0], q[1], 0]].reverse()); }
      k.face(o.map(([x, y]) => [x, y, -d]), null, [0, 0, 1]);
      if (d > 0.6) { k.use(door).face(arch(c, w * 0.36, lo + 0.05, lo + (hi - lo) * 0.42, n).map(([x, y]) => [x, y, -d + 0.05]), null, [0, 0, 1]); if (hi - lo > 6) k.face(arch(c, w * 0.3, lo + (hi - lo) * 0.5, lo + (hi - lo) * 0.76, n).map(([x, y]) => [x, y, -d + 0.05]), null, [0, 0, 1]); }
    }
  });
}
/** An open kiosk: eight posts, an eave, a small bulb of a dome with its finial. r: to the posts. */
function chhatri(k, x, y, z, r, h, { stone = MARBLE, dome = MARBLE, posts = 8, gold = true } = {}) {
  const n = [16, 10, 8][k.lod], s = k.lod > 1;
  k.use(stone); if (s) k.prism(circle(r * 0.8, 6, x, z), y, y + h); else { for (let i = 0; i < posts; i++) { const t = ((i + 0.5) / posts) * 2 * Math.PI; k.box(r * 0.16, h, r * 0.16, [x + r * 0.88 * Math.cos(t), y, z - r * 0.88 * Math.sin(t)], { top: false }); } k.prism(circle(r * 1.02, posts, x, z), y - 0.2, y + 0.25); k.taper(circle(r * 0.98, posts, x, z), y + h * 0.82, circle(r * 0.98, posts, x, z), y + h); k.cap(circle(r * 0.98, posts, x, z), y + h * 0.82, { down: true }); }
  k.use(stone).taper(circle(r * 1.36, posts, x, z), y + h - r * 0.08, circle(r * 0.95, posts, x, z), y + h + r * 0.14).cap(circle(r * 1.36, posts, x, z), y + h - r * 0.08, { down: true });
  const d = r * 0.86, b = y + h + r * 0.14; k.use(dome).lathe([[d * 0.95, b], [d, b + d * 0.35], [d * 0.98, b + d * 0.6], [d * 0.84, b + d * 0.98], [d * 0.55, b + d * 1.3], [d * 0.24, b + d * 1.5], [d * 0.08, b + d * 1.62]], { sides: n, cx: x, cz: z, hard: false });
  if (gold && !k.lod) k.use(GOLD).lathe([[d * 0.12, b + d * 1.58], [d * 0.05, b + d * 1.7], [d * 0.13, b + d * 1.82], [d * 0.04, b + d * 1.95], [0.02, b + d * 2.25]], { sides: 6, cx: x, cz: z, hard: false });
}
/** A slim shaft at an edge that ends in a bud over the parapet. */
const pinnacle = (k, x, z, y0, y1, r, stone = MARBLE) => { if (k.lod > 1) return; k.use(stone).lathe([[r, y0], [r, y1 - r * 5], [r * 1.7, y1 - r * 4.4], [r * 1.1, y1 - r * 3.6], [r * 1.5, y1 - r * 2.2], [r * 0.3, y1 - r * 0.6], [0.02, y1]], { sides: k.lod ? 5 : 8, cx: x, cz: z, hard: false }); };

const PLINTH = 6, PARAPET = 29.6, HALF = 28.15, CUT = 7.4;
function tomb(k) {
  const near = k.lod === 0, far = k.lod > 1, lit = [0.10, PLINTH, 60], M = glow(MARBLE, lit), flat = HALF - CUT, sides = (fn) => { for (let s = 0; s < 4; s++) k.at([0, 0, 0], s * 90, fn); };
  k.solid('plinth', () => {
    const P = 47.7; sides(() => front(k, [-P, P], [P, P], 0, PLINTH, far ? [] : range(-P + 6, P - 6, near ? 6.05 : 12.1).map((c) => [c, near ? 3.4 : 6, 0.8, 5, 0.25]), glow(MARBLE, 0.05)));
    k.use({ sheet: 'limestone', tint: '#ece8df' }).cap(rect(2 * P, 2 * P), PLINTH); for (const x of [-1, 1]) for (const z of [-1, 1]) k.use(glow(MARBLE, 0.05)).prism(circle(4.1, 8, x * P, z * P), 0, PLINTH + 0.02);
    if (near) sides(() => { k.use(MARBLE).box(2 * P - 8, 0.95, 0.22, [0, PLINTH, P - 0.3]); });
    k.use(glow(MARBLE, 0.05)).box(12, PLINTH, 3.4, [0, 0, P + 1.6]); // the stairs lie behind this wall
  });
  k.solid('tomb', () => {
    sides(() => {
      // two tiers of niches either side of the great one, and on the cut corner
      const tiers = (c) => [[c, 5.2, PLINTH + 1.3, 16.4, 1.7], [c, 5.2, 18.2, 27.2, 1.7]];
      front(k, [-flat, HALF], [-10.4, HALF], PLINTH, PARAPET, tiers(0), M); front(k, [10.4, HALF], [flat, HALF], PLINTH, PARAPET, tiers(0), M);
      front(k, [flat, HALF], [HALF, flat], PLINTH, PARAPET, tiers(0), M);
      // the great portal stands forward and higher
      front(k, [-10.4, HALF + 0.9], [10.4, HALF + 0.9], PLINTH, 36.2, [[0, 12.6, PLINTH + 0.15, 30.4, 5.2]], M); for (const s of [1, -1]) k.use(M).wall(s > 0 ? [10.4, HALF + 0.9] : [-10.4, HALF - 3], s > 0 ? [10.4, HALF - 3] : [-10.4, HALF + 0.9], PLINTH, 36.2);
      k.use(M).cap([[-10.4, HALF + 0.9], [10.4, HALF + 0.9], [10.4, HALF - 3], [-10.4, HALF - 3]], 36.2); k.wall([10.4, HALF - 3], [-10.4, HALF - 3], PARAPET - 1, 36.2);
      if (!far) { // bands of black script round the portal, thin frames round the rest
        k.use(INLAY); const z = HALF + 0.94; for (const s of [1, -1]) { k.box(0.75, 26.6, 0.05, [s * 8.4, PLINTH + 0.5, z], { top: false }); if (near) for (const o of [7.65, 9.15]) k.box(0.1, 27.4, 0.05, [s * o, PLINTH + 0.4, z], { top: false }); } k.box(17.5, 0.75, 0.05, [0, 32.5, z], { bottom: true });
        if (near) for (const s of [1, -1]) for (const y of [PLINTH + 0.7, 17.4]) { const x = s * (10.4 + flat) / 2; for (const o of [-3.7, 3.7]) k.box(0.12, 10.2, 0.05, [x + o, y, HALF + 0.03], { top: false }); k.box(7.5, 0.12, 0.05, [x, y + 10.1, HALF + 0.03]); }
      }
      for (const s of [1, -1]) { pinnacle(k, s * 10.6, HALF + 0.7, PLINTH, 41.4, 0.42, M); pinnacle(k, s * flat, HALF, PLINTH, 34.6, 0.36, M); }
      if (!far) k.use(M).box(2 * flat, 1.1, 0.5, [0, PARAPET - 0.2, HALF - 0.1]);
    });
    k.use({ sheet: 'limestone', tint: '#e8e4da' }).cap([[-flat, HALF], [flat, HALF], [HALF, flat], [HALF, -flat], [flat, -HALF], [-flat, -HALF], [-HALF, -flat], [-HALF, flat]], PARAPET);
    for (const x of [-1, 1]) for (const z of [-1, 1]) { k.use(M).prism(circle(5.7, 8, x * 16.8, z * 16.8), PARAPET, 31); chhatri(k, x * 16.8, 31, z * 16.8, 5.1, 4.6, { stone: M, dome: glow(MARBLE, 0.16) }); }
  });
  k.solid('dome', () => {
    const n = [56, 28, 16][k.lod], D = { ...MARBLE, crown: [0.34, 40, 40] };
    k.use(D).lathe([[16.2, PARAPET], [16.2, 31], [15.2, 31.4], [15.2, 38.6], [15.8, 39.2], [15.8, 40.2], [14.1, 41]], { sides: n });
    k.lathe([[14, 41], [14.45, 42.8], [14.66, 45], [14.6, 47.4], [14, 50], [12.8, 52.7], [11.1, 55.1], [8.9, 57.3], [6.5, 59.2], [4.3, 60.9], [2.7, 62.2], [1.9, 63.1]], { sides: n, hard: false });
    if (k.lod < 2) { k.use(INLAY); for (const [y, r] of [[38.2, 15.24], [41.15, 14.08]]) k.lathe([[r, y], [r, y + 0.35]], { sides: n }); k.use(glow(SHADE, 0.2)).lathe([[1.9, 62.9], [3.3, 63.2], [2.4, 63.8], [1.1, 64.4]], { sides: 16, hard: false }); } // the lotus on its crown
    k.use({ ...GOLD, crown: 0.4 }).lathe([[0.9, 64.3], [0.5, 65], [1.35, 65.9], [0.45, 66.9], [0.95, 67.8], [0.35, 68.7], [0.6, 69.5], [0.2, 70.3], [0.02, 73]], { sides: k.lod ? 5 : 10, hard: false });
  });
}
function minaret(k, x, z) {
  const n = [20, 12, 8][k.lod], out = (y) => (y - PLINTH) * 0.011, S = glow(MARBLE, [0.12, PLINTH, 40]), r = (y) => 3.05 - (y - PLINTH) * 0.0145;
  k.solid('minaret', () => {
    const at = (y, fn) => k.at([Math.sign(x) * out(y), 0, Math.sign(z) * out(y)], 0, fn), rings = [PLINTH, 14, 22, 31.4];
    for (let i = 0; i < 3; i++) at((rings[i] + rings[i + 1]) / 2, () => { const [a, b] = [rings[i], rings[i + 1]]; k.use(S).lathe([[r(a), a], [r(b), b]], { sides: n, cx: x, cz: z }); k.lathe([[r(b), b - 1.1], [r(b) + 0.95, b - 0.1], [r(b) + 0.95, b + 0.2], [r(b) - 0.4, b + 0.2]], { sides: n, cx: x, cz: z }); if (!k.lod) k.use(glow(SHADE, 0.12)).lathe([[r(b) + 0.9, b + 0.2], [r(b) + 0.9, b + 1]], { sides: n, cx: x, cz: z }).lathe([[r(b) + 0.82, b + 1], [r(b) + 0.82, b + 0.2]], { sides: n, cx: x, cz: z }); });
    if (k.lod === 0) for (const y of range(PLINTH + 3, 30, 2.6)) at(y, () => k.use(INLAY).lathe([[r(y) + 0.015, y], [r(y) + 0.015, y + 0.09]], { sides: n, cx: x, cz: z }));
    at(34, () => chhatri(k, x, 31.6, z, 2.75, 4.5, { stone: S, dome: glow(MARBLE, 0.16) }));
  });
}
/** Mosque in the west, its answer in the east: red sandstone, a white portal towards the tomb, three domes. turn: which way it looks. */
function wing(k, x, z, turn) {
  const near = k.lod === 0, far = k.lod > 1; k.at([x, 0, z], turn, () => k.solid('wing', () => { // looks to +z, 55.8 wide, 23.4 deep
    const W = 27.9, D = 11.7, top = 15.4, R = glow(RED, 0.05);
    for (const s of [1, -1]) front(k, s > 0 ? [8, D] : [-W, D], s > 0 ? [W, D] : [-8, D], 0, top, [[-s * 0.6, 8.4, 0.3, 11.6, 3.2]], R, PALE);
    front(k, [-8, D + 0.8], [8, D + 0.8], 0, 20.6, [[0, 11, 0.2, 16.4, 5]], R, PALE); for (const s of [1, -1]) k.use(R).wall(s > 0 ? [8, D + 0.8] : [-8, D - 4], s > 0 ? [8, D - 4] : [-8, D + 0.8], 0, 20.6); k.use(R).cap(rect(16, 4.8, 0, 0, D - 1.6), 20.6).wall([8, D - 4], [-8, D - 4], top - 1, 20.6);
    front(k, [W, -D], [-W, -D], -13, top, far ? [] : range(-22, 22, 11).map((c) => [c, 5, 1.5, 11, 0.5]), R, PALE); front(k, [W, D], [W, -D], 0, top, [[0, 6, 1, 11.6, 0.8]], R, PALE); front(k, [-W, -D], [-W, D], 0, top, [[0, 6, 1, 11.6, 0.8]], R, PALE);
    k.use(PALE).cap(rect(2 * W, 2 * D), top - 0.6); if (!far) { k.use(MARBLE); for (const s of [1, -1]) { k.box(0.5, 18.6, 0.05, [s * 6.6, 0.4, D + 0.84], { top: false }); } k.box(13.7, 0.5, 0.05, [0, 18.9, D + 0.84], { bottom: true }); k.box(2 * W, 0.45, 0.4, [0, top - 1.3, D - 0.05], { bottom: true }); }
    for (const [cx, r, h] of [[-17.2, 6.3, 1.6], [0, 8.2, 3.4], [17.2, 6.3, 1.6]]) { const n = [28, 14, 8][k.lod], b = top + h; k.use(RED).lathe([[r * 0.98, top - 0.6], [r * 0.98, b]], { sides: n, cx, cz: -1.6 }); k.use(glow(MARBLE, 0.06)).lathe([[r * 0.95, b], [r, b + r * 0.3], [r * 0.97, b + r * 0.55], [r * 0.82, b + r * 0.92], [r * 0.52, b + r * 1.22], [r * 0.2, b + r * 1.42], [r * 0.05, b + r * 1.55]], { sides: n, cx, cz: -1.6, hard: false }); if (near) k.use(GOLD).lathe([[0.3, b + r * 1.5], [0.12, b + r * 1.62], [0.35, b + r * 1.72], [0.02, b + r * 2]], { sides: 6, cx, cz: -1.6, hard: false }); }
    for (const a of [1, -1]) for (const b of [1, -1]) { k.use(R).prism(circle(2.3, 8, a * W, b * D), b < 0 ? -13 : 0, top + 1.2); chhatri(k, a * W, top + 1.2, b * D, 2, 2.9, { stone: RED }); }
  }));
}
/** Octagonal towers at the corners of terrace and garden. */
function corner(k, x, z, foot) { k.solid('corner', () => { k.use(glow(RED, 0.04)).prism(circle(7.6, 8, x, z), foot, 5.4).prism(circle(6.4, 8, x, z), 5.4, 10.8); if (k.lod < 2) { for (const y of [5.2, 10.6]) k.use(PALE).prism(circle(y < 6 ? 8.1 : 6.9, 8, x, z), y, y + 0.4); if (!k.lod) for (let i = 0; i < 8; i++) k.at([x, 0, z], i * 45 + 22.5, () => k.use(DARK).face(arch(0, 2.6, 0.6, 4.4).map(([a, b]) => [a, b, 7.07]), null, [0, 0, 1]).face(arch(0, 2.2, 6, 9.6).map(([a, b]) => [a, b, 5.97]), null, [0, 0, 1])); } chhatri(k, x, 11.2, z, 4.2, 4.6, { stone: RED }); }); }
function gate(k, x, z, foot) {
  const near = k.lod === 0, far = k.lod > 1; k.at([x, foot, z], 0, () => k.solid('great-gate', () => {
    const W = 20.4, D = 15.9, top = 20.4, R = glow(RED, 0.06);
    for (const f of [0, 180]) k.at([0, 0, 0], f, () => {
      for (const s of [1, -1]) front(k, s > 0 ? [8.6, D] : [-W, D], s > 0 ? [W, D] : [-8.6, D], -3, top, [[0, 5, 1, 9, 1.6], [0, 5, 10.8, 18, 1.6]], R, PALE);
      front(k, [-8.6, D + 1], [8.6, D + 1], -3, 25.2, [[0, 11.4, -2.9, 20.4, 4.6]], R, PALE); for (const s of [1, -1]) k.use(R).wall(s > 0 ? [8.6, D + 1] : [-8.6, D - 3], s > 0 ? [8.6, D - 3] : [-8.6, D + 1], -3, 25.2); k.use(R).cap(rect(17.2, 4, 0, 0, D - 1), 25.2).wall([8.6, D - 3], [-8.6, D - 3], top - 1, 25.2);
      if (!far) { k.use(MARBLE); for (const s of [1, -1]) k.box(0.9, 23.4, 0.05, [s * 7, 0, D + 1.04], { top: false }); k.box(14.9, 0.9, 0.05, [0, 22.7, D + 1.04], { bottom: true }); }
      for (let i = 0; i < (far ? 5 : 11); i++) chhatri(k, -7.2 + (i * 14.4) / (far ? 4 : 10), 25.3, D - 0.4, far ? 1.2 : 0.62, 1.3, { stone: R, posts: 4, gold: false });
    });
    for (const s of [90, 270]) k.at([0, 0, 0], s, () => front(k, [-D, W], [D, W], -3, top, [[-7, 5, 1, 9, 0.9], [7, 5, 1, 9, 0.9], [-7, 5, 10.8, 18, 0.9], [7, 5, 10.8, 18, 0.9]], R, PALE));
    k.use(PALE).cap(rect(2 * W, 2 * D), top); for (const a of [1, -1]) for (const b of [1, -1]) { k.use(R).prism(circle(3, 8, a * W, b * D), -3, 24); chhatri(k, a * W, 24.2, b * D, 2.7, 3.6, { stone: RED }); }
    if (near) k.use(DARK).box(5.4, 8.4, 0.1, [0, -3, D - 3.4]);
  }));
}
export default (k) => {
  tomb(k); for (const x of [-47.7, 47.7]) for (const z of [-47.6, 47.6]) minaret(k, x, z);
  wing(k, -138.2, 1.2, -90); wing(k, 140.1, 0.2, 90);
  k.solid('terrace', () => { // the river terrace of red stone, high over the Yamuna in the north
    const A = [-151, 151, -56, 57]; k.use(PAVING).cap(rect(302, 113, 0, 0, 0.5), 0); front(k, [A[1], A[2]], [A[0], A[2]], -14, 0, k.lod ? [] : range(-140, 140, 14).map((c) => [c, 6, -10, -2, 0.4]), RED, PALE); for (const [a, b] of [[[A[0], A[2]], [A[0], A[3]]], [[A[1], A[3]], [A[1], A[2]]], [[A[0], A[3]], [A[1], A[3]]]]) k.use(RED).wall(a, b, -14, 0);
    if (k.lod < 2) { k.use({ sheet: 'limestone', tint: '#e3ddd0' }); for (const s of [1, -1]) k.box(0.5, 0.06, 113, [s * 56, 0, 0.5]).box(0.5, 0.06, 113, [s * 112, 0, 0.5]); }
  });
  for (const [x, z] of [[-144, 55], [-145.6, -48.5], [147.2, -49.6], [148.2, 54.6]]) corner(k, x, z, -14); for (const [x, z] of [[-145.3, 361.8], [149.8, 359.1]]) corner(k, x, z, -6);
  gate(k, 9.8, 371.8, 0);
  k.solid('garden', () => { // walls, and the walks beside the long pool, with their cypresses
    for (const [x, x1] of [[-151, -147], [152, 156]]) k.use(glow(RED, 0.02)).box(1.6, 9, 297, [(x + x1) / 2, -4, 210]); for (const [a, b] of [[-146, -11], [31, 150]]) k.box(b - a, 9, 1.6, [(a + b) / 2, -4, 366]);
    const axis = (z) => 1.6 + (z / 372) * 8; if (k.lod > 1) return; k.use(PAVING);
    for (const [z0, z1] of [[58, 187], [229, 352]]) for (const s of [-1, 1]) { const f = (z, o) => [axis(z) + s * o, 0.12, z], [p, q, u, v] = [f(z0, 3.6), f(z1, 3.6), f(z1, 8.4), f(z0, 8.4)]; k.face(s > 0 ? [p, q, u, v] : [v, u, q, p], null, [0, 1, 0]); }
    k.use(MARBLE).prism(circle(12, 4, axis(208), 208).map(([x, z]) => [x, z]), -2, 1.2); // the raised tank half way
    k.use({ sheet: 'cloth', tint: '#3c5a35' }); for (const [z0, z1] of [[66, 184], [232, 346]]) for (const z of range(z0, z1, k.lod ? 14 : 7)) for (const s of [-1, 1]) k.lathe([[0.25, 0], [0.95, 0.9], [0.8, 2.6], [0.05, 4.6]], { sides: k.lod ? 5 : 7, cx: axis(z) + s * 10.4, cz: z, hard: false });
  });
  if (k.lod) return;
  // soft white light on the marble, warm on the red stone
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { for (const s of [-1, 1]) { k.lamp([a * 45 + b * s * 15, PLINTH + 0.8, b * 45 + a * s * 15], [a * 16 + b * s * 6, 34, b * 16 + a * s * 6], { angle: 40, power: 14, size: 1.5 }); k.lamp([a * 27 + b * s * 20, PARAPET + 0.8, b * 27 + a * s * 20], [a * 6, 52, b * 6], { group: 1, angle: 44, power: 7, size: 1.4 }); } }
  for (const x of [-47.7, 47.7]) for (const z of [-47.6, 47.6]) for (const o of [-7, 7]) k.lamp([x + o, PLINTH + 0.6, z - Math.sign(z) * 7], [x, 25, z], { angle: 32, power: 4.5 });
  for (const [x, s] of [[-138, 1], [140, -1]]) for (const z of [-20, 0, 20]) k.lamp([x + s * 30, 0.8, z], [x + s * 11, 9, z], { angle: 42, power: 6 }); for (const x of [-12, 12]) for (const s of [-1, 1]) k.lamp([9.8 + x, 0.8, 371.8 + s * 36], [9.8 + x * 0.6, 13, 371.8 + s * 16], { angle: 40, power: 9 });
  for (const z of [...range(70, 180, 22), ...range(236, 344, 22)]) for (const s of [-1, 1]) k.point([1.6 + (z / 372) * 8 + s * 9.4, 1.1, z], '#ffcf96', { power: 0.6, size: 0.2 });
};
