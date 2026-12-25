import { MAT, Shape } from './shape.mjs';

/**
 * What works round a parked aircraft, modelled from the sizes of the real things. kit.mjs shades and packs them.
 * Each: (S) => ({ parts?: { name: [id, pivot] }, lights?: { head, tail, beacon } }). Part 0 is the thing itself.
 */
const WHITE = '#cfd0cc', YELLOW = '#d79a12', BLACK = '#2b2b2c', DARK = '#3a3c3f', STEEL = '#9a9d9f', GREY = '#7d8183', ORANGE = '#dd5716', SILVER = '#b9bcbc';
const paint = (S) => S.look(WHITE, MAT.paint, 0.38).flag(2), plain = (S, hex, rough = 0.42) => S.look(hex, MAT.paint, rough).flag(0), black = (S) => S.look(BLACK, MAT.rubber, 0.75).flag(0), steel = (S) => S.look(STEEL, MAT.metal, 0.42, 0.7).flag(0), glass = (S) => S.look('#0b1216', MAT.glass, 0.06).flag(0);
const rail = (S, points, r = 0.021) => S.pipe(points, r, 6), arcs = (cz, cy, r, a0, a1, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cz + Math.cos(a) * r, cy + Math.sin(a) * r]; });
/** A flat pane between four corners, its frame round it. */
const pane = (S, q, frame = 0.03) => { glass(S); S.face(q); if (frame) { black(S); q.forEach((p, i) => S.pipe([p, q[(i + 1) % 4]], frame / 2, 4, { cap: false })); } };
const beacon = (S, x, y, z) => { black(S); S.lathe(x, y, z, [[0.07, 0], [0.07, 0.03], [0.055, 0.04]], 12); S.look('#ff9a20', MAT.amber, 0.2).flag(0); S.lathe(x, y + 0.04, z, [[0.052, 0], [0.052, 0.09], [0.035, 0.125], [0, 0.13]], 12, { soft: 70 }); return [x, y + 0.1, z]; };
const headlamp = (S, x, y, z, r = 0.07) => { black(S); S.lathe(x, y, z, [[r + 0.02, 0.02], [r + 0.02, -0.03], [r, -0.035]], 14, { axis: 'z' }); S.look('#fff4dc', MAT.head, 0.1); S.lathe(x, y, z, [[r, -0.03], [r * 0.7, -0.045], [0, -0.05]], 14, { axis: 'z', soft: 80 }); return [x, y, z - 0.06]; };
const tail = (S, x, y, z, w = 0.12) => { S.look('#c01810', MAT.red, 0.25).flag(0); S.box(x, y, z, w, 0.07, 0.03, 0.012); return [x, y, z + 0.03]; };
const grille = (S, x, y, z, w, h, axis = 'z') => { S.look('#1b1b1c', MAT.grille, 0.8).flag(0); if (axis === 'z') S.box(x, y, z, w, h, 0.02, 0.006); else S.box(x, y, z, 0.02, h, w, 0.006); };
const seat = (S, x, y, z) => { S.look('#202225', MAT.rubber, 0.85).flag(0); S.box(x, y, z, 0.46, 0.12, 0.44, 0.05, { s: 2 }); S.box(x, y + 0.32, z + 0.22, 0.44, 0.56, 0.11, 0.05, { s: 2 }); };
const wheelhelm = (S, x, y, z, r = 0.17) => { black(S); S.put(x, y, z, 0, -0.55); S.pipe(Array.from({ length: 13 }, (_, i) => [Math.cos((i / 6) * Math.PI) * r, 0, Math.sin((i / 6) * Math.PI) * r]), 0.014, 5, { cap: false }); S.pipe([[0, 0, 0], [0, -0.34, 0]], 0.02, 6); S.box(0, 0, 0, r * 1.9, 0.02, 0.03, 0.005); S.done(); };

// ---- people ---------------------------------------------------------------------------------------------------------
const LIMBS = { legL: [1, [-0.095, 0.93, 0]], legR: [2, [0.095, 0.93, 0]], armL: [3, [-0.205, 1.42, 0]], armR: [4, [0.205, 1.42, 0]] };
const VESTS = { orange: '#e4591a', lime: '#b9cf22' };
/** A ramp worker, or without a vest a passenger, 1.78 m. pose: where the hands are; walk: legs and arms are parts that swing, up: the arms with the wands. */
export function person(S, { vest = 'orange', pose = 'stand', trousers = '#1d2430', skin = '#8a5a41', wands = false, cap = false, bagged = false } = {}) {
  const walk = pose === 'walk', arms = walk || pose === 'up', coat = () => (vest ? S.look(VESTS[vest], MAT.cloth, 0.8) : S.look('#c8c8c8', MAT.cloth, 0.88).flag(2)), J = { stand: [[0.27, 1.13, 0.02], [0.25, 0.87, -0.10]], push: [[0.29, 1.17, -0.08], [0.22, 1.08, -0.40]], up: [[0.36, 1.55, -0.02], [0.34, 1.86, -0.08]], hips: [[0.36, 1.18, 0.10], [0.19, 1.00, -0.04]], radio: [[0.27, 1.13, 0.02], [0.25, 0.87, -0.10]], walk: [[0.27, 1.13, 0.03], [0.26, 0.88, -0.06]] }[pose];
  S.flag(0);
  for (const s of [-1, 1]) {
    S.as(walk ? (s < 0 ? 1 : 2) : 0);
    const step = walk ? 0 : 0.03 * s; // feet a little apart and one before the other
    S.look(trousers, MAT.cloth, 0.92); S.pipe([[s * 0.095, 0.93, 0.0], [s * 0.115, 0.70, -0.015 - step * 0.5], [s * 0.12, 0.49, -0.02 - step]], 0.092, 9, { to: 0.068 }); S.pipe([[s * 0.12, 0.50, -0.02 - step], [s * 0.125, 0.29, 0.0 - step], [s * 0.125, 0.10, 0.02 - step]], 0.069, 9, { to: 0.054 });
    if (vest) S.look(SILVER, MAT.strip, 0.4).pipe([[s * 0.1235, 0.36, -0.006 - step], [s * 0.1245, 0.31, -0.002 - step]], 0.069, 9, { cap: false, to: 0.068 });
    S.look('#17171a', MAT.rubber, 0.8); S.box(s * 0.13, 0.055, -0.035 - step, 0.105, 0.11, 0.29, 0.045, { s: 2 });
  }
  S.as(0).look(trousers, MAT.cloth, 0.92); S.box(0, 0.93, 0.005, 0.34, 0.2, 0.225, 0.085, { s: 2 });
  coat(); S.box(0, 1.20, 0.0, 0.415, 0.50, 0.255, 0.105, { s: 3 }); S.box(0, 1.395, 0.005, 0.44, 0.14, 0.20, 0.068, { s: 2 });
  if (vest) { S.look(SILVER, MAT.strip, 0.4); S.box(0, 1.07, 0, 0.422, 0.05, 0.262, 0.024, { s: 2, skip: 'yY' }); for (const s of [-1, 1]) S.box(s * 0.12, 1.26, 0, 0.045, 0.40, 0.268, 0.01, { skip: 'yY' }); } else S.flag(0);
  for (const s of [-1, 1]) {
    S.as(arms ? (s < 0 ? 3 : 4) : 0);
    const mirror = pose === 'radio' && s > 0 ? [[0.34, 1.20, -0.02], [0.16, 1.52, -0.09]] : J, [e, h] = mirror.map(([x, y, z]) => [x * s, y, z]);
    coat(); S.pipe([[s * 0.205, 1.42, 0.01], [(s * 0.205 + e[0]) / 2 + s * 0.012, (1.42 + e[1]) / 2, (0.01 + e[2]) / 2 + 0.01], e], 0.066, 8, { to: 0.052 }); if (vest) S.look('#23304a', MAT.cloth, 0.9); S.pipe([e, [(e[0] + h[0]) / 2, (e[1] + h[1]) / 2, (e[2] + h[2]) / 2], h], 0.051, 8, { to: 0.038 });
    S.look(vest ? '#2a2a2c' : skin, vest ? MAT.rubber : MAT.skin, 0.8).flag(0); S.box(h[0], h[1] - (pose === 'up' ? -0.05 : 0.05), h[2] - 0.01, 0.055, 0.12, 0.085, 0.026, { s: 2 });
    if (wands) { black(S); S.pipe([[h[0], h[1] + 0.02, h[2] - 0.01], [h[0] - s * 0.05, h[1] + 0.16, h[2] - 0.05]], 0.018, 6); S.look('#ff6a10', MAT.amber, 0.3); S.pipe([[h[0] - s * 0.05, h[1] + 0.16, h[2] - 0.05], [h[0] - s * 0.17, h[1] + 0.52, h[2] - 0.15]], 0.021, 7); }
  }
  S.as(0).look(skin, MAT.skin, 0.62); S.pipe([[0, 1.44, 0.01], [0, 1.54, 0.0]], 0.052, 9, { cap: false }); S.put(0, 1.655, -0.005); S.lathe(0, 0, 0, [[0, -0.125], [0.045, -0.115], [0.072, -0.07], [0.083, 0], [0.081, 0.05], [0.058, 0.10], [0, 0.122]], 14, { soft: 90 }); S.done(); S.box(0, 1.635, -0.088, 0.024, 0.04, 0.03, 0.011);
  S.look(cap ? '#f0f0ec' : '#241c17', MAT.cloth, 0.85); S.lathe(0, 1.675, 0.004, cap ? [[0.094, 0], [0.094, 0.05], [0.07, 0.098], [0, 0.112]] : [[0.09, -0.02], [0.091, 0.035], [0.066, 0.09], [0, 0.112]], 14, { soft: 90 }); if (cap) S.box(0, 1.685, -0.11, 0.15, 0.014, 0.09, 0.006);
  if (!vest) { if (bagged) { S.look('#23262b', MAT.bag, 0.5).flag(0); S.box(0.24, 0.36, 0.30, 0.34, 0.50, 0.22, 0.05); black(S); S.pipe([[0.24, 0.60, 0.26], [0.26, 0.90, 0.10]], 0.012, 5); } return { parts: LIMBS, height: 1.8 }; }
  for (const s of [-1, 1]) { S.look('#1a1a1c', MAT.rubber, 0.6); S.lathe(s * 0.075, 1.655, 0.0, [[0, 0], [0.047, 0], [0.047, 0.03], [0.03, 0.045], [0, 0.047]].map(([r, h]) => [r, h * s]).sort((a, b) => (s > 0 ? a[1] - b[1] : b[1] - a[1])), 12, { axis: 'x' }); } // ear defenders
  S.look('#1a1a1c', MAT.rubber, 0.6); S.pipe(arcs(0, 0, 0.103, 5, 175, 10).map(([x, y]) => [x, 1.672 + y, 0.0]), 0.011, 5);
  return { parts: arms ? LIMBS : {}, height: 1.8 };
}
/** Sits at a wheel; his seat's top at y = 0. */
function driver(S, x, y, z, vest = 'lime') {
  S.put(x, y, z); S.flag(0);
  S.look('#1d2430', MAT.cloth, 0.92); for (const s of [-1, 1]) { S.pipe([[s * 0.09, 0.09, 0.02], [s * 0.11, 0.11, -0.40]], 0.085, 8, { to: 0.07 }); S.pipe([[s * 0.11, 0.11, -0.40], [s * 0.11, -0.30, -0.46]], 0.068, 8, { to: 0.055 }); }
  S.look(VESTS[vest], MAT.cloth, 0.8); S.box(0, 0.34, 0.06, 0.40, 0.52, 0.25, 0.10, { s: 2 }); for (const s of [-1, 1]) { S.pipe([[s * 0.20, 0.53, 0.05], [s * 0.27, 0.28, -0.05]], 0.062, 7, { to: 0.05 }); S.look('#23304a', MAT.cloth, 0.9); S.pipe([[s * 0.27, 0.28, -0.05], [s * 0.15, 0.30, -0.36]], 0.049, 7, { to: 0.038 }); S.look(VESTS[vest], MAT.cloth, 0.8); }
  S.look(SILVER, MAT.strip, 0.4); S.box(0, 0.24, 0.06, 0.408, 0.05, 0.258, 0.024, { skip: 'yY' });
  S.look('#94644a', MAT.skin, 0.62); S.put(0, 0.79, 0.04); S.lathe(0, 0, 0, [[0, -0.16], [0.05, -0.12], [0.075, -0.05], [0.083, 0.02], [0.07, 0.09], [0, 0.125]], 12, { soft: 90 }); S.done();
  S.look('#1c1a19', MAT.cloth, 0.9); S.lathe(0, 0.80, 0.045, [[0.09, 0.0], [0.09, 0.045], [0.06, 0.10], [0, 0.122]], 12, { soft: 90 }); for (const s of [-1, 1]) S.box(s * 0.088, 0.80, 0.04, 0.035, 0.09, 0.075, 0.015);
  S.done();
}

// ---- vehicles -------------------------------------------------------------------------------------------------------
/** Tows the baggage carts: open, with a sun roof. 2.9 m. */
export function tractor(S) {
  paint(S); S.side([[-1.42, 0.40], [-1.45, 0.52], [-1.42, 0.86], [-1.30, 0.94], [-0.40, 1.04], [-0.34, 0.60], [0.36, 0.60], [0.40, 0.96], [1.18, 0.98], [1.38, 0.90], [1.42, 0.44], ...arcs(0.98, 0.40, 0.44, 5, 175, 7), [0.4, 0.34], ...arcs(-0.92, 0.36, 0.41, 5, 175, 7)], -0.66, 0.66, 0.045);
  black(S); S.box(0, 0.42, 0, 1.0, 0.26, 2.6, 0.03); S.box(0, 0.50, -1.50, 1.36, 0.20, 0.10, 0.03); S.box(0, 0.52, 1.47, 1.30, 0.18, 0.08, 0.03);
  S.look('#4c4f52', MAT.floor, 0.7, 0.3).flag(0); S.box(0, 0.615, 0.02, 1.30, 0.02, 0.68, 0.005);
  seat(S, -0.30, 0.78, 0.18); seat(S, 0.30, 0.78, 0.18); driver(S, -0.30, 0.84, 0.16);
  plain(S, DARK); S.box(-0.30, 0.94, -0.36, 0.62, 0.30, 0.14, 0.05); wheelhelm(S, -0.30, 1.13, -0.22);
  for (const [x, z] of [[-0.54, -0.92], [0.54, -0.92]]) S.wheel(x, 0.33, z, 0.33, 0.20); for (const x of [-0.52, 0.52]) S.wheel(x, 0.39, 0.98, 0.39, 0.25);
  steel(S); for (const x of [-0.60, 0.60]) { S.pipe([[x, 0.98, -0.42], [x, 1.60, -0.28], [x, 1.98, -0.20]], 0.026, 7); S.pipe([[x, 0.96, 0.52], [x, 1.98, 0.56]], 0.026, 7); }
  paint(S); S.box(0, 2.01, 0.16, 1.34, 0.055, 1.12, 0.026, { s: 2 });
  grille(S, 0, 0.72, -1.435, 0.72, 0.22); const head = [-0.52, 0.52].map((x) => headlamp(S, x, 0.73, -1.43)), tails = [-0.55, 0.55].map((x) => tail(S, x, 0.78, 1.40)), light = beacon(S, 0.35, 2.04, 0.45);
  steel(S); S.box(0, 0.42, 1.60, 0.10, 0.16, 0.22, 0.02); S.pipe([[0, 0.34, 1.64], [0, 0.56, 1.64]], 0.018, 6);
  return { lights: { head, tail: tails, beacon: [light] }, length: 3.05, parts: {} };
}
const BAGS = [['#1f2329', 0.42, 0.66, 0.27], ['#3b2a22', 0.45, 0.60, 0.25], ['#6e1717', 0.40, 0.62, 0.26], ['#1b3354', 0.46, 0.70, 0.29], ['#4a4d50', 0.38, 0.55, 0.23], ['#8a8f93', 0.44, 0.68, 0.28], ['#24422f', 0.40, 0.56, 0.30], ['#121316', 0.52, 0.36, 0.30], ['#a34a13', 0.38, 0.54, 0.24]];
/** One suitcase lying on its broad side, its middle at (x, y, z). */
export function bag(S, x, y, z, k = 0, turn = 0) { const [c, w, l, t] = BAGS[k % BAGS.length]; S.put(x, y, z, turn); S.look(c, MAT.bag, 0.55).flag(0); S.box(0, 0, 0, w, t, l, 0.05); black(S); S.box(0, 0, -l / 2 - 0.012, w * 0.4, 0.03, 0.03, 0.01); S.box(w * 0.38, 0, l / 2 + 0.005, 0.05, t * 0.8, 0.03, 0.012); S.box(-w * 0.38, 0, l / 2 + 0.005, 0.05, t * 0.8, 0.03, 0.012); S.done(); return t; }
/** A baggage cart with a roof and curtains; open: its right curtain is drawn back. 3.5 m with its bar. */
export function cart(S, { open = true, full = 0.8 } = {}) {
  steel(S); S.box(0, 0.46, 0, 1.52, 0.10, 2.90, 0.02); S.look('#5d6062', MAT.floor, 0.7, 0.3).flag(0); S.box(0, 0.515, 0, 1.46, 0.012, 2.84, 0.002);
  for (const z of [-1.05, 1.05]) { black(S); S.box(0, 0.33, z, 1.0, 0.07, 0.07, 0.01); for (const x of [-0.58, 0.58]) S.wheel(x, 0.22, z, 0.22, 0.13, { n: 16 }); }
  steel(S); for (const x of [-0.73, 0.73]) for (const z of [-1.42, 1.42]) S.box(x, 1.18, z, 0.05, 1.36, 0.05, 0.01); for (const z of [-1.42, 1.42]) { S.box(0, 0.82, z, 1.42, 0.03, 0.03, 0.006); S.box(0, 1.18, z, 1.42, 0.03, 0.03, 0.006); }
  S.look('#c8c9c6', MAT.paint, 0.5).flag(0); S.box(0, 1.90, 0, 1.60, 0.07, 2.98, 0.03, { s: 2 });
  S.look('#c9cbcc', MAT.cloth, 0.7).flag(2);
  const curtain = (x, z0, z1) => { const n = Math.max(2, Math.round((z1 - z0) / 0.09)); for (let i = 0; i < n; i++) { const a = z0 + ((z1 - z0) * i) / n, b = z0 + ((z1 - z0) * (i + 1)) / n, w = (k) => x + (k % 2 ? 0.026 : -0.026); S.face(x > 0 ? [[w(i), 0.56, a], [w(i), 1.86, a], [w(i + 1), 1.86, b], [w(i + 1), 0.56, b]].reverse() : [[w(i), 0.56, a], [w(i), 1.86, a], [w(i + 1), 1.86, b], [w(i + 1), 0.56, b]]); } };
  curtain(-0.73, -1.38, 1.38); if (open) { curtain(0.73, -1.38, -0.98); curtain(0.73, 0.98, 1.38); } else curtain(0.73, -1.38, 1.38);
  let k = 0; for (let layer = 0; layer < 4; layer++) for (let i = 0; i < 6; i++) for (const x of [-0.36, 0.30]) { if ((k * 7 + layer * 5) % 10 > full * 10 - layer * 1.6 || (x > 0 && layer > 2)) { k++; continue; } bag(S, x + ((k * 13) % 7) * 0.012 - 0.04, 0.665 + layer * 0.275, -1.15 + i * 0.46 + ((k * 5) % 3) * 0.03, k * 5 + layer, ((k * 11) % 5) * 0.05 + (k % 3 ? 0 : 1.57)); k++; }
  steel(S); S.pipe([[0, 0.42, -1.45], [0, 0.40, -1.90]], 0.035, 7); S.pipe([[-0.35, 0.43, -1.42], [0, 0.40, -1.82]], 0.024, 6); S.pipe([[0.35, 0.43, -1.42], [0, 0.40, -1.82]], 0.024, 6); S.box(0, 0.42, 1.52, 0.10, 0.12, 0.12, 0.02);
  S.look('#c2341a', MAT.strip, 0.4).flag(0); for (const s of [-1, 1]) for (const z of [-1.2, 0, 1.2]) S.box(s * 0.765, 0.46, z, 0.012, 0.05, 0.16, 0.003);
  return { lights: {}, length: 3.55, parts: {} };
}
/** Belt loader, its boom on part 1 (hinge at the low end, straight up means rise 0). 7.6 m. */
export function beltLoader(S) {
  paint(S); S.side([[-2.05, 0.42], [-2.10, 0.55], [-2.02, 0.92], [-0.55, 0.92], [-0.45, 0.66], [2.00, 0.66], [2.10, 0.55], [2.08, 0.40], ...arcs(1.38, 0.36, 0.42, 5, 175, 7), [0.6, 0.34], ...arcs(-1.35, 0.36, 0.42, 5, 175, 7)], -0.98, 0.98, 0.04);
  black(S); S.box(0, 0.42, 0, 1.4, 0.24, 3.9, 0.03); S.box(0, 0.50, -2.13, 1.9, 0.20, 0.08, 0.03); S.box(0, 0.48, 2.14, 1.9, 0.18, 0.08, 0.03);
  for (const x of [-0.82, 0.82]) for (const z of [-1.35, 1.38]) S.wheel(x, 0.35, z, 0.35, 0.22);
  seat(S, -0.66, 0.84, -0.62); driver(S, -0.66, 0.90, -0.64, 'orange'); plain(S, DARK); S.box(-0.66, 1.00, -1.18, 0.50, 0.26, 0.14, 0.05); wheelhelm(S, -0.66, 1.20, -1.05);
  steel(S); rail(S, [[-0.94, 0.92, -0.25], [-0.94, 1.45, -0.25], [-0.42, 1.45, -0.25], [-0.42, 0.92, -0.25]], 0.02); S.pipe([[0.75, 0.66, 0.9], [0.75, 0.90, 0.6]], 0.05, 8); S.pipe([[-0.2, 0.66, 0.9], [-0.2, 0.90, 0.6]], 0.05, 8);
  const head = [-0.80, 0.80].map((x) => headlamp(S, x, 0.76, -2.06)), tails = [-0.85, 0.85].map((x) => tail(S, x, 0.60, 2.12)), light = beacon(S, 0.80, 0.94, -1.80);
  S.as(1); const B = [0.36, 1.02]; // the boom lies along z, its belt 0.95 wide; pivot below its low end
  for (const x of [B[0] - 0.52, B[0] + 0.52]) { paint(S); S.box(x, B[1], 0, 0.07, 0.30, 7.5, 0.022); steel(S); S.box(x, B[1] + 0.165, 0, 0.05, 0.03, 7.4, 0.008); }
  S.look('#1c1c1d', MAT.belt, 0.9).flag(0); S.box(B[0], B[1] + 0.06, 0, 0.97, 0.02, 7.3, 0.004); S.look('#33343a', MAT.rubber, 0.85); S.box(B[0], B[1] - 0.10, 0, 0.97, 0.03, 7.3, 0.004);
  steel(S); for (const z of [-3.72, 3.72]) S.lathe(B[0] - 0.49, B[1] + 0.0, z, [[0, 0], [0.075, 0], [0.075, 0.98], [0, 0.98]], 12, { axis: 'x' }); black(S); S.box(B[0], B[1], -3.84, 1.12, 0.34, 0.09, 0.035, { s: 2 });
  steel(S); rail(S, [[B[0] - 0.56, B[1] + 0.15, -3.2], [B[0] - 0.56, B[1] + 0.95, -3.1], [B[0] - 0.56, B[1] + 0.95, 1.2], [B[0] - 0.56, B[1] + 0.15, 1.35]], 0.021); for (const z of [-2.0, -0.9, 0.2]) rail(S, [[B[0] - 0.56, B[1] + 0.15, z], [B[0] - 0.56, B[1] + 0.95, z]], 0.018); rail(S, [[B[0] - 0.56, B[1] + 0.55, -3.12], [B[0] - 0.56, B[1] + 0.55, 1.28]], 0.016);
  S.as(0);
  return { lights: { head, tail: tails, beacon: [light] }, length: 7.6, parts: { boom: [1, [0.36, 0.92, 2.6]] }, belt: { x: 0.36, y: 1.09, z0: 3.6, z1: -3.6 } };
}
/** Pushback tractor with its tow bar on part 1. 5.6 m; big: for wide bodies. */
export function pushback(S, { big = false } = {}) {
  const L = big ? 4.1 : 2.75, W = big ? 1.45 : 1.14, H = big ? 1.36 : 1.10, r = big ? 0.66 : 0.50, zf = -L * 0.60, zb = L * 0.60;
  paint(S); S.side([[-L, 0.44], [-L - 0.05, 0.60], [-L, H - 0.10], [-L + 0.16, H], [L - 0.20, H], [L, H - 0.14], [L + 0.04, 0.60], [L - 0.02, 0.44], ...arcs(zb, r * 0.92, r + 0.10, 5, 175, 9), [zb - r - 0.4, 0.34], [zf + r + 0.4, 0.34], ...arcs(zf, r * 0.92, r + 0.10, 5, 175, 9)], -W, W, 0.05);
  black(S); S.box(0, 0.62, 0, W * 1.25, 0.5, L * 1.92, 0.04); S.box(0, 0.56, -L - 0.10, W * 2 - 0.1, 0.30, 0.14, 0.05, { s: 2 }); S.box(0, 0.56, L + 0.09, W * 2 - 0.1, 0.30, 0.14, 0.05, { s: 2 });
  S.look(YELLOW, MAT.hazard, 0.5).flag(0); for (const s of [-1, 1]) for (const z of [-L - 0.005, L + 0.005]) S.box(s * (W - 0.20), H - 0.26, z, 0.34, 0.17, 0.05, 0.01); for (const s of [-1, 1]) S.box(s * (W + 0.004), H - 0.12, 0, 0.012, 0.09, L * 0.55, 0.002);
  for (const x of [-W + 0.20, W - 0.20]) for (const z of [zf, zb]) S.wheel(x, r, z, r, big ? 0.46 : 0.34, { rim: '#d8d9d4', n: 26 });
  // Engine deck: louvres, filler, a step at each corner.
  S.look('#54585b', MAT.floor, 0.7, 0.3).flag(0); S.box(0, H + 0.008, L * 0.42, W * 1.7, 0.02, L * 0.92, 0.004); grille(S, 0, H - 0.34, L + 0.03, W * 0.9, 0.26); for (const s of [-1, 1]) grille(S, s * (W + 0.005), H - 0.36, L * 0.10, L * 0.34, 0.24, 'x');
  black(S); S.pipe([[W * 0.55, H, L * 0.70], [W * 0.55, H + 0.42, L * 0.70], [W * 0.55, H + 0.52, L * 0.78]], 0.055, 10);
  // Cab.
  const c0 = -L + 0.25, c1 = c0 + (big ? 1.95 : 1.55), x0 = -W + 0.10, x1 = big ? W * 0.55 : W - 0.34, y0 = H - 0.02, y1 = H + (big ? 1.18 : 1.02);
  paint(S); S.box((x0 + x1) / 2, y1 + 0.05, (c0 + c1) / 2 + 0.05, x1 - x0 + 0.16, 0.10, c1 - c0 + 0.24, 0.045, { s: 2 }); S.box((x0 + x1) / 2, y0 + 0.10, c0 + 0.02, x1 - x0, 0.26, 0.07, 0.02); for (const x of [x0, x1]) S.box(x, y0 + 0.10, (c0 + c1) / 2, 0.06, 0.26, c1 - c0, 0.02); S.box((x0 + x1) / 2, y0 + 0.10, c1, x1 - x0, 0.26, 0.06, 0.02);
  black(S); for (const [x, z, lean] of [[x0, c0, 0.14], [x1, c0, 0.14], [x0, c1, -0.04], [x1, c1, -0.04]]) S.pipe([[x, y0 + 0.2, z], [x, y1, z + lean]], 0.035, 6);
  const wy = y0 + 0.24; pane(S, [[x1, wy, c0], [x0, wy, c0], [x0, y1, c0 + 0.14], [x1, y1, c0 + 0.14]]); pane(S, [[x0, wy, c1], [x1, wy, c1], [x1, y1, c1 - 0.04], [x0, y1, c1 - 0.04]]); pane(S, [[x0, wy, c0], [x0, wy, c1], [x0, y1, c1 - 0.04], [x0, y1, c0 + 0.14]]); pane(S, [[x1, wy, c1], [x1, wy, c0], [x1, y1, c0 + 0.14], [x1, y1, c1 - 0.04]]);
  const sx = (x0 + x1) / 2 - (big ? 0.25 : 0.2); seat(S, sx, y0 + 0.16, c0 + 0.95); driver(S, sx, y0 + 0.22, c0 + 0.92, 'lime'); plain(S, DARK); S.box((x0 + x1) / 2, y0 + 0.26, c0 + 0.26, x1 - x0 - 0.12, 0.26, 0.30, 0.06); wheelhelm(S, sx, y0 + 0.55, c0 + 0.48);
  steel(S); rail(S, [[-W + 0.1, H, c1 + 0.3], [-W + 0.1, H + 0.55, c1 + 0.3], [-W + 0.1, H + 0.55, L - 0.4], [-W + 0.1, H, L - 0.4]]); for (const s of [-1, 1]) { black(S); S.box(s * (x1 - x0) * 0.62 + (x0 + x1) / 2, y1 - 0.30, c0 - 0.05, 0.20, 0.30, 0.05, 0.02); }
  const head = [-W + 0.24, W - 0.24].map((x) => headlamp(S, x, H - 0.30, -L - 0.03, 0.085)), tails = [-W + 0.24, W - 0.24].map((x) => tail(S, x, H - 0.12, L - 0.02, 0.18)), light = beacon(S, x1 - 0.25, y1 + 0.10, c1 - 0.1), work = [-0.35, 0.35].map((d) => headlamp(S, (x0 + x1) / 2 + d, y1 + 0.13, c0 + 0.12, 0.05));
  S.look('#232323', MAT.fire ?? MAT.paint, 0.4).flag(0); plain(S, '#a31d12'); S.lathe(W - 0.22, H, L * 0.10, [[0, 0], [0.075, 0], [0.075, 0.42], [0.03, 0.50], [0, 0.50]], 12);
  // The tow bar runs from its nose forward to the aircraft's nose wheel.
  S.as(1); const n = -L - 0.16, T = big ? 5.2 : 4.3; plain(S, YELLOW, 0.5); S.pipe([[0, 0.50, n], [0, 0.42, n - 0.6], [0, 0.40, n - T + 0.5]], big ? 0.085 : 0.065, 10); steel(S); S.box(0, 0.50, n + 0.02, 0.16, 0.10, 0.24, 0.02); plain(S, '#b3261a', 0.5); S.box(0, 0.40, n - T + 0.36, 0.34, 0.13, 0.36, 0.03); S.box(-0.17, 0.38, n - T + 0.08, 0.07, 0.10, 0.34, 0.02); S.box(0.17, 0.38, n - T + 0.08, 0.07, 0.10, 0.34, 0.02);
  for (const x of [-0.30, 0.30]) S.wheel(x, 0.17, n - T * 0.55, 0.17, 0.10, { n: 14 }); steel(S); S.pipe([[-0.32, 0.17, n - T * 0.55], [0.32, 0.17, n - T * 0.55]], 0.025, 6); S.pipe([[0, 0.40, n - T * 0.5], [0, 0.17, n - T * 0.55]], 0.03, 6);
  S.as(0);
  return { lights: { head: [...head, ...work], tail: tails, beacon: [light] }, length: L * 2 + 0.3, bar: L + T, parts: { bar: [1, [0, 0.5, n]] } };
}
/** Ground power unit on its trailer, 3 m. */
export function gpu(S) {
  paint(S); S.side([[-1.35, 0.46], [-1.40, 0.60], [-1.40, 1.34], [-1.20, 1.52], [1.24, 1.52], [1.40, 1.38], [1.40, 0.56], [1.34, 0.46]], -0.72, 0.72, 0.05); black(S); S.box(0, 0.42, 0, 1.30, 0.14, 2.9, 0.02);
  for (const x of [-0.62, 0.62]) for (const z of [-0.92, 0.92]) S.wheel(x, 0.26, z, 0.26, 0.15, { n: 18 });
  for (const s of [-1, 1]) { grille(S, s * 0.725, 1.02, 0.72, 0.80, 0.62, 'x'); plain(S, '#5a5f63'); S.box(s * 0.728, 1.02, -0.45, 0.012, 0.68, 0.98, 0.004); steel(S); S.box(s * 0.738, 1.02, -0.02, 0.02, 0.12, 0.03, 0.005); }
  S.look('#0d1a22', MAT.board, 0.2).flag(0); S.box(0.734, 1.16, -0.62, 0.012, 0.18, 0.34, 0.003); plain(S, '#c21a12'); S.lathe(0.735, 0.92, -0.80, [[0, 0], [0.04, 0], [0.04, 0.03], [0, 0.03]], 10, { axis: 'x' });
  black(S); S.pipe([[0.2, 1.52, 1.0], [0.2, 1.72, 1.0], [0.2, 1.78, 1.10]], 0.05, 9); steel(S); S.pipe([[0, 0.42, -1.45], [0, 0.32, -2.15]], 0.032, 7); S.pipe([[-0.18, 0.32, -2.15], [0.18, 0.32, -2.15]], 0.02, 6);
  S.look(YELLOW, MAT.hazard, 0.5); S.box(0, 0.58, 1.405, 1.36, 0.12, 0.012, 0.003); S.box(0, 0.58, -1.405, 1.36, 0.12, 0.012, 0.003);
  return { lights: { beacon: [beacon(S, -0.35, 1.53, 0.9)] }, length: 3.6, parts: {} };
}
/** Catering truck: cab and chassis, its van on part 1 (lifted by its matrix), the scissors on part 2 (height 1 = lifted 1 m). 8.2 m. */
export function catering(S) {
  const F = -4.05;
  plain(S, WHITE, 0.35); S.side([[F, 0.62], [F - 0.06, 0.78], [F - 0.04, 1.30], [F + 0.22, 1.42], [F + 0.62, 2.20], [F + 0.95, 2.32], [F + 1.72, 2.32], [F + 1.74, 0.62], ...arcs(F + 0.95, 0.50, 0.58, 12, 168, 8)], -1.10, 1.10, 0.06);
  black(S); S.box(0, 0.60, 0.3, 0.95, 0.26, 7.4, 0.03); S.box(0, 0.52, F - 0.10, 2.2, 0.26, 0.16, 0.05, { s: 2 }); S.box(0, 0.60, 3.95, 2.2, 0.16, 0.08, 0.03);
  for (const x of [-0.92, 0.92]) S.wheel(x, 0.48, F + 0.95, 0.48, 0.28, { n: 26 }); for (const x of [-0.98, -0.68, 0.68, 0.98]) S.wheel(x, 0.48, 2.35, 0.48, 0.26, { n: 26 });
  const g = (q) => pane(S, q, 0.035); g([[0.98, 1.47, F + 0.225], [-0.98, 1.47, F + 0.225], [-0.90, 2.18, F + 0.59], [0.90, 2.18, F + 0.59]]); for (const s of [-1, 1]) g((s > 0 ? (q) => q : (q) => [...q].reverse())([[s * 1.108, 1.50, F + 1.55], [s * 1.108, 1.50, F + 0.48], [s * 1.108, 2.10, F + 0.76], [s * 1.108, 2.10, F + 1.55]]));
  grille(S, 0, 1.02, F - 0.045, 1.3, 0.34); for (const s of [-1, 1]) { black(S); S.box(s * 1.24, 1.72, F + 0.42, 0.16, 0.42, 0.09, 0.03, { s: 2 }); S.pipe([[s * 1.08, 1.92, F + 0.5], [s * 1.24, 1.9, F + 0.45]], 0.015, 5); }
  const head = [-0.86, 0.86].map((x) => headlamp(S, x, 0.98, F - 0.05, 0.10)), tails = [-0.95, 0.95].map((x) => tail(S, x, 0.62, 4.0, 0.2)), light = beacon(S, 0, 2.33, F + 1.2);
  steel(S); for (const x of [-1.0, 1.0]) for (const z of [-1.6, 3.3]) { S.box(x, 0.36, z, 0.10, 0.62, 0.10, 0.01); S.box(x, 0.05, z, 0.26, 0.05, 0.26, 0.01); }
  S.as(2); steel(S); for (const x of [-0.72, 0.72]) for (const [a, b] of [[-1.5, 3.1], [3.1, -1.5]]) S.pipe([[x, 0, a], [x, 1, b]], 0.055, 6); S.pipe([[-0.72, 0.5, 0.8], [0.72, 0.5, 0.8]], 0.04, 6);
  S.as(1); plain(S, '#dfe0dc', 0.4); S.box(0, 2.02, 0.95, 2.44, 2.20, 5.9, 0.07, { s: 2 }); S.look('#ffffff', MAT.paint, 0.4).flag(2); for (const s of [-1, 1]) { S.box(s * 1.224, 1.32, 0.95, 0.012, 0.16, 5.7, 0.003); S.box(s * 1.224, 1.58, 0.95, 0.012, 0.05, 5.7, 0.002); } steel(S); for (const s of [-1, 1]) for (const z of [-1.95, 3.86]) S.box(s * 1.21, 2.02, z, 0.05, 2.16, 0.05, 0.01);
  for (const z of [-2.02, 3.915]) { plain(S, '#c4c6c4', 0.45); for (let k = 0; k < 7; k++) S.box(0, 1.10 + k * 0.29, z, 1.9, 0.27, 0.03, 0.01); steel(S); S.box(0, 1.03, z, 0.3, 0.05, 0.05, 0.01); }
  S.look('#6b6e70', MAT.floor, 0.7, 0.3).flag(0); S.box(0, 0.93, -2.75, 2.2, 0.07, 1.5, 0.015); steel(S); for (const x of [-1.06, 1.06]) { rail(S, [[x, 0.96, -3.45], [x, 2.02, -3.45], [x, 2.02, -2.05]]); rail(S, [[x, 1.48, -3.45], [x, 1.48, -2.05]], 0.016); rail(S, [[x, 0.96, -2.75], [x, 2.02, -2.75]], 0.018); } black(S); S.box(0, 0.93, -3.54, 2.1, 0.14, 0.08, 0.035);
  S.as(0);
  return { lights: { head, tail: tails, beacon: [light] }, length: 8.3, parts: { van: [1, [0, 0, 0]], lift: [2, [0, 0.76, 0]] } };
}

// ---- small things ---------------------------------------------------------------------------------------------------
export function cone(S) { S.look('#26262a', MAT.rubber, 0.8).flag(0); S.box(0, 0.02, 0, 0.36, 0.04, 0.36, 0.015); S.look(ORANGE, MAT.paint, 0.6); S.lathe(0, 0.04, 0, [[0.145, 0], [0.108, 0.24]], 18); S.look('#e8e8e4', MAT.strip, 0.4); S.lathe(0, 0.28, 0, [[0.108, 0], [0.085, 0.15]], 18); S.look(ORANGE, MAT.paint, 0.6); S.lathe(0, 0.43, 0, [[0.085, 0], [0.048, 0.24], [0.03, 0.26], [0, 0.26]], 18); return { parts: {} }; }
export function chocks(S) { for (const z of [-0.62, 0.62]) { S.look(YELLOW, MAT.paint, 0.6).flag(0); S.side([[z - 0.14, 0.02], [z - 0.05, 0.19], [z + 0.05, 0.19], [z + 0.14, 0.02]], -0.30, 0.30, 0.02); } S.look('#3b3b38', MAT.rubber, 0.8); S.pipe([[0.31, 0.05, -0.62], [0.37, 0.025, 0], [0.31, 0.05, 0.62]], 0.012, 5, { bend: 4 }); return { parts: {} }; }
export const suitcase = (S, k) => { bag(S, 0, BAGS[k % BAGS.length][3] / 2, 0, k); return { parts: {} }; };

// ---- the bridge -----------------------------------------------------------------------------------------------------
/**
 * An apron drive bridge. Its floor is y = 0 except for the parts that stand on the ground; the tunnel runs to -z.
 * glassy: walls of glass, or ribbed steel with a band of windows. See PARTS for what moves; bridge.js sets them.
 */
export const BRIDGE = { base: 0, column: 1, link: 2, inner: 3, outer: 4, cab: 5, hood: 6, ram: 7, bogie: 8, stairs: 9, R: 1.72, A: 9.4, B: 9.6, aw: 1.16, bw: 1.40 };
export function bridge(S, { glassy = true } = {}) {
  const frame = () => plain(S, glassy ? '#d5d7d6' : '#c9cac6', 0.40).flag(2), trim = () => plain(S, '#54585c', 0.45), inside = (hex, mat = MAT.paint, rough = 0.6) => S.look(hex, mat, rough).flag(1);
  /** A stretch of tunnel from z0 back to z1 (z0 < z1): half width w, floor f thick, ceiling at h. */
  const tunnel = (z0, z1, w, f, h, bay, cap = 0.2) => {
    const L = z1 - z0, m = (z0 + z1) / 2, sill = glassy ? 0.16 : 0.94, head = glassy ? 2.24 : 2.02;
    frame(); S.box(0, -f / 2 - 0.02, m, w * 2, f, L, 0.03); S.box(0, h + cap / 2, m, w * 2 + 0.08, cap, L, 0.05); trim(); for (const s of [-1, 1]) { S.box(s * (w + 0.012), -0.06, m, 0.06, 0.18, L, 0.012); S.box(s * (w + 0.03), h + 0.03, m, 0.05, 0.10, L, 0.012); }
    S.look('#8f9396', MAT.ribbed, 0.5, 0.2).flag(0); S.box(0, h + cap + 0.012, m, w * 1.84, 0.03, L - 0.1, 0.01); // the roof's sheets
    inside('#2c3846', MAT.floor, 0.9); S.face([[-w + 0.05, 0.005, z1], [w - 0.05, 0.005, z1], [w - 0.05, 0.005, z0], [-w + 0.05, 0.005, z0]]); inside('#c9c8c2'); S.face([[-w + 0.05, h - 0.012, z0], [w - 0.05, h - 0.012, z0], [w - 0.05, h - 0.012, z1], [-w + 0.05, h - 0.012, z1]]);
    S.look('#fff3dc', MAT.white, 0.4).flag(1); for (const x of [-0.34, 0.34]) S.box(x * w * 1.3, h - 0.035, m, 0.10, 0.03, L - 0.5, 0.006);
    const n = Math.max(1, Math.round(L / bay)), step = L / n;
    for (const s of [-1, 1]) {
      if (!glassy) { S.look('#c9cac6', MAT.ribbed, 0.45).flag(2); S.box(s * w, sill / 2 + 0.02, m, 0.05, sill - 0.04, L, 0.01); S.box(s * w, (head + h) / 2, m, 0.05, h - head, L, 0.01); inside('#b9b6ad'); S.box(s * (w - 0.035), sill / 2, m, 0.02, sill, L, 0.004); }
      else { frame(); S.box(s * w, sill / 2 + 0.02, m, 0.055, sill - 0.02, L, 0.012); S.box(s * w, (head + h) / 2, m, 0.055, h - head, L, 0.012); }
      const out = (q) => (s > 0 ? q : [...q].reverse());
      for (let i = 0; i < n; i++) { const a = z0 + i * step, b = a + step; if (!glassy && i % 3 === 2) { S.look('#c9cac6', MAT.ribbed, 0.45).flag(2); S.box(s * w, (sill + head) / 2, (a + b) / 2, 0.05, head - sill, step, 0.01); continue; } glass(S); S.face(out([[s * w, sill, b], [s * w, sill, a], [s * w, head, a], [s * w, head, b]])); }
      if (glassy) frame(); else trim(); for (let i = 0; i <= n; i++) S.box(s * w, (sill + head) / 2, Math.min(z1 - 0.04, Math.max(z0 + 0.04, z0 + i * step)), glassy ? 0.07 : 0.06, head - sill, glassy ? 0.05 : 0.07, 0.01); if (glassy) { trim(); S.box(s * w, 1.18, m, 0.045, 0.035, L, 0.006); }
      S.look('#b9bcbe', MAT.metal, 0.3, 0.8).flag(1); S.pipe([[s * (w - 0.13), 0.94, z0 + 0.15], [s * (w - 0.13), 0.94, z1 - 0.15]], 0.022, 7); S.pipe([[s * (w - 0.13), 0.66, z0 + 0.15], [s * (w - 0.13), 0.66, z1 - 0.15]], 0.014, 6); for (let z = z0 + 0.4; z < z1; z += 1.6) S.pipe([[s * (w - 0.13), 0.02, z], [s * (w - 0.13), 0.94, z]], 0.014, 5);
    }
    frame(); for (const z of [z0 + 0.05, z1 - 0.05]) { for (const s of [-1, 1]) S.box(s * (w + 0.005), h / 2, z, 0.10, h + 0.1, 0.11, 0.02); }
  };
  const { R, A, B, aw, bw } = BRIDGE;
  // Rotunda: a drum of slats that lets the tunnel swing, its roof a flat cone.
  S.as(BRIDGE.base); frame(); S.lathe(0, 0, 0, [[0, -0.42], [R + 0.05, -0.42], [R + 0.10, -0.36], [R + 0.10, -0.04], [R, 0.02]], 36, { soft: 30 }); S.look('#b4b7b8', MAT.ribbed, 0.45, 0.1).flag(2); S.lathe(0, 0.0, 0, [[R, 0.0], [R, 2.50]], 36, { arc: 0.30, from: -0.15 }); S.lathe(0, 0.0, 0, [[R, 0.0], [R, 2.50]], 36, { arc: 0.30, from: 0.35 }); frame(); S.lathe(0, 0, 0, [[R, 2.46], [R + 0.16, 2.48], [R + 0.18, 2.70], [R + 0.06, 2.80], [1.44, 2.86], [1.12, 2.92], [0.8, 2.98], [0.5, 3.04], [0.30, 3.06], [0, 3.06]], 36, { soft: 30 }); trim(); S.lathe(0, 0, 0, [[R + 0.185, 2.52], [R + 0.195, 2.55], [R + 0.195, 2.62], [R + 0.185, 2.65]], 36);
  inside('#c9c8c2'); for (const from of [-0.15, 0.35]) S.lathe(0, 0, 0, [[R - 0.04, 2.46], [R - 0.04, 0.0]], 36, { arc: 0.30, from }); // seen through the gap beside the tunnel
  inside('#2c3846', MAT.floor, 0.9); S.lathe(0, 0.006, 0, [[R - 0.05, 0], [0, 0]], 30); inside('#c9c8c2'); S.lathe(0, 2.44, 0, [[0, 0], [R - 0.05, 0]], 30); S.look('#fff3dc', MAT.white, 0.4).flag(1); S.lathe(0, 2.42, 0, [[0.42, 0], [0.60, 0], [0.60, 0.02], [0.42, 0.02]], 26);
  // The gate's number on a box over the rotunda.
  trim(); S.pipe([[0, 3.05, 0], [0, 3.30, 0]], 0.09, 10); S.box(0, 3.92, 0, 1.34, 1.30, 1.34, 0.05, { s: 2 }); S.look('#101418', MAT.sign, 0.3).flag(0); for (let k = 0; k < 4; k++) { S.put(0, 3.92, 0, (k * Math.PI) / 2); S.face([[-0.60, -0.58, 0.676], [0.60, -0.58, 0.676], [0.60, 0.58, 0.676], [-0.60, 0.58, 0.676]], [[0, 0], [1, 0], [1, 1], [0, 1]]); S.done(); }
  // Its column, one metre tall here.
  S.as(BRIDGE.column); frame(); S.lathe(0, 0, 0, [[0.46, 0], [0.46, 1]], 28); trim(); S.lathe(0, 0, 0, [[0.86, 0.0], [0.86, 0.012], [0.60, 0.02], [0.47, 0.05]], 28); S.look(YELLOW, MAT.hazard, 0.5).flag(0); S.lathe(0, 0, 0, [[0.468, 0.05], [0.468, 0.30]], 28);
  // One metre of the fixed way to the hall.
  S.as(BRIDGE.link); tunnel(0, 1, 1.30, 0.40, 2.46, 0.5);
  S.as(BRIDGE.inner); tunnel(-R - A + 0.35, -R + 0.42, aw, 0.22, 2.26, 1.32, 0.13);
  S.as(BRIDGE.outer); tunnel(0, B, bw, 0.40, 2.70, 1.37); // its far end is z = 0
  trim(); for (const s of [-1, 1]) { S.box(s * (bw + 0.06), -0.28, B / 2, 0.10, 0.30, B, 0.02); for (const z of [0.6, B - 0.5]) S.box(s * (bw - 0.10), -0.52, z, 0.22, 0.20, 0.30, 0.03); } // the beams it runs on
  S.look('#1c1d1f', MAT.rubber, 0.85).flag(0); S.pipe([[bw + 0.14, -0.10, 0.6], [bw + 0.16, -0.55, 2.4], [bw + 0.16, -0.62, 4.6], [bw + 0.16, -0.48, 6.6], [bw + 0.14, -0.10, 8.2]], 0.05, 7, { bend: 5 }); // the cable that follows it
  plain(S, '#d8d9d5'); S.box(-bw * 0.35, -0.86, 4.6, 1.5, 0.62, 2.2, 0.06, { s: 2 }); grille(S, -bw * 0.35, -0.86, 3.49, 1.2, 0.42); grille(S, -bw * 0.35 - 0.76, -0.86, 4.6, 1.6, 0.42, 'x'); // conditioned air for the cabin
  // The door to the service stairs, on the right near the far end, and its landing.
  frame(); S.box(bw + 0.02, 1.04, 1.55, 0.09, 2.08, 0.92, 0.02); plain(S, '#8d9498'); S.box(bw + 0.06, 1.02, 1.55, 0.04, 1.96, 0.80, 0.01); glass(S); S.face([[bw + 0.083, 1.15, 1.75], [bw + 0.083, 1.15, 1.35], [bw + 0.083, 1.70, 1.35], [bw + 0.083, 1.70, 1.75]]); S.look('#7b7f82', MAT.floor, 0.6, 0.4).flag(0); S.box(bw + 0.62, -0.06, 1.55, 1.10, 0.06, 1.10, 0.01); steel(S); rail(S, [[bw + 1.14, -0.04, 1.02], [bw + 1.14, 1.0, 1.02], [bw + 1.14, 1.0, 2.08]]); rail(S, [[bw + 0.1, 1.0, 1.02], [bw + 1.14, 1.0, 1.02]]); rail(S, [[bw + 0.1, 0.5, 1.02], [bw + 1.14, 0.5, 1.02], [bw + 1.14, 0.5, 2.08]], 0.015);
  // Cab: round behind, where it turns in the tunnel's end, square before the aircraft.
  S.as(BRIDGE.cab); frame(); S.box(0, -0.24, -0.95, 3.30, 0.42, 3.10, 0.05); S.box(0, 2.76, -0.95, 3.46, 0.24, 3.24, 0.07, { s: 2 }); trim(); S.box(0, 2.62, -2.60, 3.40, 0.10, 0.06, 0.02);
  S.look('#b4b7b8', MAT.ribbed, 0.45, 0.1).flag(2); S.lathe(0, 0, 0, [[1.70, -0.02], [1.70, 2.66]], 22, { arc: 0.24, from: 0.02 }); S.lathe(0, 0, 0, [[1.70, -0.02], [1.70, 2.66]], 22, { arc: 0.24, from: 0.26 }); inside('#c9c8c2'); S.lathe(0, 0, 0, [[1.665, 2.6], [1.665, 0]], 40, { arc: 0.48, from: 0.02 });
  for (const s of [-1, 1]) { S.look('#c9cac6', MAT.ribbed, 0.45).flag(2); S.box(s * 1.62, 0.44, -1.15, 0.06, 0.90, 2.60, 0.012); S.box(s * 1.62, 2.40, -1.15, 0.06, 0.48, 2.60, 0.012); frame(); for (const z of [-2.42, -1.15, 0.12]) S.box(s * 1.62, 1.52, z, 0.08, 1.30, 0.08, 0.015); const o = (q) => (s > 0 ? q : [...q].reverse()); glass(S); for (const [a, b] of [[-2.42, -1.15], [-1.15, 0.12]]) S.face(o([[s * 1.62, 0.89, b], [s * 1.62, 0.89, a], [s * 1.62, 2.16, a], [s * 1.62, 2.16, b]])); }
  inside('#2c3846', MAT.floor, 0.9); S.face([[-1.58, 0.005, 0.7], [1.58, 0.005, 0.7], [1.58, 0.005, -2.52], [-1.58, 0.005, -2.52]]); inside('#c9c8c2'); S.face([[-1.58, 2.60, -2.52], [1.58, 2.60, -2.52], [1.58, 2.60, 0.7], [-1.58, 2.60, 0.7]]); S.look('#fff3dc', MAT.white, 0.4).flag(1); S.box(0, 2.58, -1.2, 1.4, 0.03, 0.22, 0.006); S.box(0, 2.58, -2.1, 1.4, 0.03, 0.12, 0.006);
  inside('#3f4549'); S.box(-1.20, 0.52, -2.14, 0.62, 1.04, 0.42, 0.04); S.look('#0d1a22', MAT.board, 0.2).flag(1); S.put(-1.20, 1.14, -2.14, 0, -0.5); S.box(0, 0, 0, 0.52, 0.03, 0.34, 0.01); S.done();
  S.look('#1f2022', MAT.rubber, 0.9).flag(0); S.box(0, -0.12, -2.62, 2.9, 0.26, 0.20, 0.09, { s: 3 }); S.look(YELLOW, MAT.hazard, 0.5); S.box(0, -0.32, -2.50, 3.30, 0.13, 0.03, 0.008);
  const work = [-1.1, 1.1].map((x) => { S.put(x, -0.50, -2.2, 0, -0.9); const p = headlamp(S, 0, 0, 0, 0.09); S.done(); return p && [x, -0.52, -2.3]; }); const flash = beacon(S, 1.35, 2.88, -2.2);
  // The hood that closes round the door: six folds of black cloth over the opening, on arms.
  S.as(BRIDGE.hood); for (let k = 0; k < 6; k++) { const z = -k * 0.16, d = k % 2 ? 0.07 : 0, w = 1.42 + d, h = 2.66 + d; S.look(k % 2 ? '#3a3b3d' : '#2e2f31', MAT.folds, 0.92).flag(0); for (const s of [-1, 1]) S.box(s * w, h / 2 - 0.10, z, 0.09, h, 0.15, 0.04, { s: 2 }); S.box(0, h - 0.10, z, w * 2 + 0.09, 0.09, 0.15, 0.04, { s: 2 }); } S.look('#222325', MAT.rubber, 0.9); for (const s of [-1, 1]) S.box(s * 1.40, 1.25, -0.94, 0.17, 2.60, 0.13, 0.06, { s: 2 }); S.box(0, 2.56, -0.94, 2.9, 0.17, 0.13, 0.06, { s: 2 });
  // Legs, one metre tall here, and the wheels they stand on.
  S.as(BRIDGE.ram); frame(); for (const s of [-1, 1]) { S.box(s * 1.72, 0.70, 0, 0.36, 0.60, 0.36, 0.03); } steel(S); for (const s of [-1, 1]) S.box(s * 1.72, 0.25, 0, 0.26, 0.50, 0.26, 0.02);
  S.as(BRIDGE.bogie); frame(); S.box(0, 0.86, 0, 3.90, 0.34, 0.46, 0.05); trim(); S.lathe(0, 0.30, 0, [[0.34, 0], [0.34, 0.42]], 20); S.box(0, 0.48, 0, 1.30, 0.22, 0.50, 0.04); for (const x of [-0.52, 0.52]) S.wheel(x, 0.46, 0, 0.46, 0.40, { rim: '#dcdcd6', n: 28 }); S.look(YELLOW, MAT.hazard, 0.5).flag(0); for (const z of [-0.62, 0.62]) S.box(0, 0.40, z, 1.9, 0.12, 0.05, 0.015); for (const x of [-0.95, 0.95]) S.box(x, 0.40, 0, 0.05, 0.12, 1.24, 0.015); steel(S); for (const s of [-1, 1]) S.pipe([[s * 0.95, 0.40, 0], [s * 1.2, 0.72, 0]], 0.03, 6);
  // Stairs, one metre up and one along here: treads stay level however far they are drawn out.
  S.as(BRIDGE.stairs); const N = 15; S.look('#7b7f82', MAT.floor, 0.6, 0.4).flag(0); for (let i = 0; i < N; i++) S.box(0, (i + 0.5) / N, 1 - (i + 0.5) / N, 0.86, 0.012, 1.25 / N, 0.002); steel(S); for (const s of [-1, 1]) { S.face((s > 0 ? (q) => q : (q) => [...q].reverse())([[s * 0.45, -0.05, 1], [s * 0.45, 0.95, 0], [s * 0.45, 1.03, 0], [s * 0.45, 0.03, 1]])); S.face((s < 0 ? (q) => q : (q) => [...q].reverse())([[s * 0.44, -0.05, 1], [s * 0.44, 0.95, 0], [s * 0.44, 1.03, 0], [s * 0.44, 0.03, 1]])); S.pipe([[s * 0.45, 0.32, 1], [s * 0.45, 1.32, 0]], 0.013, 6); S.pipe([[s * 0.45, 0.17, 1], [s * 0.45, 1.17, 0]], 0.009, 5); for (const t of [0.02, 0.25, 0.5, 0.75, 0.98]) S.pipe([[s * 0.45, t, 1 - t], [s * 0.45, t + 0.32, 1 - t]], 0.009, 5); }
  S.as(0);
  return { parts: Object.fromEntries(['base', 'column', 'link', 'inner', 'outer', 'cab', 'hood', 'ram', 'bogie', 'stairs'].map((k) => [k, [BRIDGE[k], [0, 0, 0]]])), lights: { work, beacon: [flash] } };
}

/** The same bridge for whoever is farther off than a stone's throw: the same parts, a two-hundredth of the triangles. */
export function bridgeFar(S) {
  const body = () => plain(S, '#cdcfcd', 0.45).flag(2), lit = () => S.look('#12181c', MAT.lit, 0.12).flag(0), run = (z0, z1, w, f, h) => { body(); S.box(0, (h + 0.2 - f) / 2, (z0 + z1) / 2, w * 2, h + f + 0.2, z1 - z0, 0); lit(); for (const s of [-1, 1]) S.box(s * (w + 0.01), 1.25, (z0 + z1) / 2, 0.02, 1.7, z1 - z0 - 0.3, 0, { skip: 'yYzZ' }); }, fine = S.fine;
  S.fine = 30; const { R, A, B, aw, bw } = BRIDGE;
  S.as(BRIDGE.base); body(); S.lathe(0, 0, 0, [[0, -0.42], [R + 0.1, -0.42], [R, 0], [R, 2.5], [R + 0.17, 2.6], [0.4, 3.04], [0, 3.05]], 12); S.box(0, 3.92, 0, 1.3, 1.3, 1.3, 0, { skip: 'y' }); S.look('#101418', MAT.sign, 0.3).flag(0); for (let k = 0; k < 4; k++) { S.put(0, 3.92, 0, (k * Math.PI) / 2); S.face([[-0.60, -0.58, 0.676], [0.60, -0.58, 0.676], [0.60, 0.58, 0.676], [-0.60, 0.58, 0.676]], [[0, 0], [1, 0], [1, 1], [0, 1]]); S.done(); }
  S.as(BRIDGE.column); body(); S.lathe(0, 0, 0, [[0.46, 0], [0.46, 1]], 8); S.as(BRIDGE.link); run(0, 1, 1.3, 0.4, 2.46); S.as(BRIDGE.inner); run(-R - A + 0.35, -R + 0.42, aw, 0.22, 2.26); S.as(BRIDGE.outer); run(0, B, bw, 0.4, 2.7);
  S.as(BRIDGE.cab); body(); S.box(0, 1.2, -0.95, 3.3, 3.3, 3.1, 0); lit(); for (const s of [-1, 1]) S.box(s * 1.66, 1.5, -1.1, 0.02, 1.25, 2.4, 0, { skip: 'yYzZ' }); S.as(BRIDGE.hood); black(S); S.box(0, 1.2, -0.45, 2.95, 2.75, 1.0, 0);
  S.as(BRIDGE.ram); body(); for (const s of [-1, 1]) S.box(s * 1.72, 0.5, 0, 0.34, 1, 0.34, 0); S.as(BRIDGE.bogie); S.box(0, 0.86, 0, 3.9, 0.34, 0.46, 0); black(S); for (const x of [-0.52, 0.52]) S.box(x, 0.46, 0, 0.4, 0.86, 0.86, 0); S.as(BRIDGE.stairs); S.look('#7b7f82', MAT.metal, 0.6, 0.4); S.face([[-0.45, 0, 1], [0.45, 0, 1], [0.45, 1, 0], [-0.45, 1, 0]]); for (const s of [-1, 1]) S.face([[s * 0.45, 0, 1], [s * 0.45, 1, 0], [s * 0.45, 1.32, 0], [s * 0.45, 0.32, 1]]);
  S.as(0); S.fine = fine; return { parts: {} };
}
/** Cones and chocks where an aircraft of this size wants them, laid from its nose back. */
const gear = (S, span, len) => { const put = (f, x, z) => { S.put(x, 0, z); f(S); S.done(); }; for (const s of [-1, 1]) { put(cone, s * (span / 2 + 0.4), len * 0.58); put(cone, s * (span * 0.17 + 0.6), len * 0.27); put(chocks, s * span * 0.106, len * 0.45); } put(cone, 0, len + 1.2); put(chocks, 0, len * 0.145); return { parts: {} }; };

export const MODELS = {
  'bridge-far': bridgeFar, 'gear-regional': (S) => gear(S, 28, 33), 'gear-narrow': (S) => gear(S, 36, 41), 'gear-wide': (S) => gear(S, 63, 66),
  'bridge-glass': (S) => bridge(S), 'bridge-steel': (S) => bridge(S, { glassy: false }),
  pushback: (S) => pushback(S), 'pushback-heavy': (S) => pushback(S, { big: true }), tractor, cart: (S) => cart(S), 'cart-shut': (S) => cart(S, { open: false, full: 0 }), 'cart-empty': (S) => cart(S, { full: 0.25 }), 'belt-loader': beltLoader, gpu, catering,
  crew: (S) => person(S, { pose: 'hips' }), talker: (S) => person(S, { vest: 'lime', pose: 'radio', cap: true, skin: '#b98265' }), loader: (S) => person(S, { vest: 'lime', pose: 'push', trousers: '#262a30' }), marshal: (S) => person(S, { pose: 'up', wands: true, cap: true }), walker: (S) => person(S, { vest: 'lime', pose: 'walk', cap: true, skin: '#6b4330' }), walker2: (S) => person(S, { pose: 'walk', skin: '#c08d6f', trousers: '#2b2f3a' }),
  'pax-a': (S) => person(S, { vest: null, pose: 'walk', skin: '#c89b80', trousers: '#23283a', bagged: true }), 'pax-b': (S) => person(S, { vest: null, pose: 'walk', skin: '#7a4f3a', trousers: '#4a4038' }), 'pax-c': (S) => person(S, { vest: null, pose: 'walk', skin: '#e0b79c', trousers: '#161a20', cap: true, bagged: true }),
  cone, chocks, 'bag-a': (S) => suitcase(S, 0), 'bag-b': (S) => suitcase(S, 2), 'bag-c': (S) => suitcase(S, 5), 'bag-d': (S) => suitcase(S, 8),
};
