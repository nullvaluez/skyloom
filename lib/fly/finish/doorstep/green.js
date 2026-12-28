import { SLOT } from './slots.js';
import { cross, unit } from './solid.js';

/**
 * Shrubs, grasses and small trees as they stand before a house: cards with the picture of a spray or of a whole shoot on them (art/finish/doorstep/twig.py), and in
 * what is clipped or evergreen a dark body behind them, so that nobody looks through. Pure.
 *
 *   { green: kind, at: [x, z], r, h, foot, seed, tone, clipped: [half its length, turn] }    kind: one of GREENS; r: half its width, h: its height, foot: of its bed; tone: its paint (TONES)
 */
/** The sixteen pictures of the sheet: how much of its cell each fills, [from, to, height]. */
const CELLS = { box: [0, 0.02, 0.98, 0.98], yew: [1, 0.02, 0.98, 0.98], holly: [2, 0.12, 0.94, 0.97], laurel: [3, 0.03, 0.9, 0.97], cedar: [4, 0, 0.94, 0.65], juniper: [5, 0.03, 1, 0.8], leafy: [6, 0, 0.95, 0.8], leafy2: [7, 0, 0.98, 0.7], bare: [8, 0, 0.88, 0.74], bare2: [9, 0, 0.92, 0.92], heads: [10, 0, 0.98, 0.95], crown: [11, 0.02, 1, 0.78], grass: [12, 0.05, 0.95, 0.75], tuft: [13, 0.03, 0.94, 0.55], branch: [14, 0.1, 0.92, 0.72], green: [15, 0.08, 0.95, 0.56] };
/** Paints of what grows, sRGB as under a grey sky; the first is the slot's own. The shader has them as a list (doorstep-glsl.js). */
export const TONES = { own: [60, 74, 42], box: [66, 82, 44], yew: [46, 62, 40], holly: [54, 74, 46], blue: [80, 100, 88], cedar: [78, 96, 50], gold: [146, 142, 66], summer: [92, 116, 54], wine: [112, 46, 40], rust: [156, 92, 48], twig: [116, 96, 82], dogwood: [130, 54, 46], straw: [190, 160, 110], dry: [166, 132, 96], grass: [100, 120, 58], bark: [128, 116, 104] };
const TONE = Object.fromEntries(Object.keys(TONES).map((k, i) => [k, i]));
/**
 * How each kind is made. shell: cards lie on the round of a clipped body, of this size (m); fan: whole shoots stand up out of the ground, so many, leaning out between two
 * heights (0 flat, 1 upright); body: how large the dark inside is; two: a second picture among the first.
 */
export const GREENS = {
  box: { cell: 'box', tone: 'box', shell: 0.27, body: 0.93 }, yew: { cell: 'yew', tone: 'yew', shell: 0.34, body: 0.92 }, holly: { cell: 'holly', two: 'laurel', tone: 'holly', fan: 22, lean: [0.05, 0.95], body: 0.62 }, laurel: { cell: 'laurel', two: 'holly', tone: 'holly', fan: 24, lean: [0, 0.95], body: 0.62 },
  juniper: { cell: 'juniper', two: 'cedar', tone: 'blue', fan: 22, lean: [0.02, 0.5], body: 0.55 }, cedar: { cell: 'cedar', two: 'juniper', tone: 'cedar', fan: 20, lean: [0.1, 1], body: 0.6 }, spire: { cell: 'cedar', two: 'juniper', tone: 'cedar', spire: true, body: 0.8 },
  leafy: { cell: 'leafy', two: 'leafy2', tone: 'summer', fan: 20, lean: [0.1, 1], body: 0.5 }, bare: { cell: 'bare', two: 'bare2', tone: 'twig', fan: 11, lean: [0.35, 1] }, heads: { cell: 'heads', two: 'bare2', tone: 'dry', fan: 9, lean: [0.55, 1] },
  grass: { cell: 'grass', two: 'tuft', tone: 'straw', fan: 8, lean: [0.82, 1] }, tuft: { cell: 'green', two: 'tuft', tone: 'grass', fan: 6, lean: [0.75, 1] }, tree: { cell: 'branch', tone: 'bark', tree: true }, crown: { cell: 'crown', tone: 'summer', tree: true },
};
const roll = (seed) => { let s = Math.floor(Math.abs(seed) * 2147483) % 2147483646 + 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };

/** A shrub that light and sun do not get through, as a solid: what is bare or thin throws none. */
export function solidOfGreen({ green, at: [x, z], r = 0.4, h = 0.8, foot = 0, clipped = null }) {
  const G = GREENS[green]; if (!G?.body) return null; const k = G.shell ? 0.95 : 0.74, top = foot + h * (G.shell ? 0.97 : 0.8);
  if (clipped) { const [l, a] = clipped, c = Math.cos(a), s = Math.sin(a), n = [c, 0, -s], m = [s, 0, c], u = n[0] * x + n[2] * z, v = m[0] * x + m[2] * z; return [[...n, u + l], [-n[0], 0, -n[2], l - u], [...m, v + r * k], [-m[0], 0, -m[2], r * k - v], [0, 1, 0, top], [0, -1, 0, -foot]]; }
  if (G.spire) return [...Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 3, l = Math.hypot(1, r / h), n = [Math.cos(a) / l, r / h / l, Math.sin(a) / l]; return [...n, n[0] * x + n[2] * z + (r * 0.8 + (r / h) * foot) / l]; }), [0, -1, 0, -foot]];
  return [...Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 3; return [Math.cos(a), 0, Math.sin(a), Math.cos(a) * x + Math.sin(a) * z + r * k]; }), ...Array.from({ length: 4 }, (_, i) => { const a = (i * Math.PI) / 2 + 0.4, n = [Math.cos(a) * 0.66, 0.75, Math.sin(a) * 0.66]; return [...n, n[0] * x + n[2] * z + 0.66 * r * k * 0.9 + 0.75 * (foot + (top - foot) * 0.74)]; }), [0, 1, 0, top], [0, -1, 0, -foot]];
}

/**
 * One card: its foot, up along it (as long as the picture is high), side across it (as long as half the picture is wide), the way light takes it to look, which picture, its
 * paint, how light it is at its foot and at its top, and from where one asks what light there is. One sees it from both sides.
 */
function card(M, foot, up, side, n, cell, tone, low, high, ask, slot, tint) {
  const [k, x0, x1, y1] = CELLS[cell], from = M.n, X = [x0 * 2 - 1, x1 * 2 - 1], at = (x, y) => [0, 1, 2].map((c) => foot[c] + side[c] * x + up[c] * y), u = (x) => ((k % 4) + (x + 1) / 2) / 4, v = (y) => (Math.floor(k / 4) + y) / 4;
  for (const [x, y] of [[X[0], 0], [X[1], 0], [X[1], y1], [X[0], y1]]) { const s = low + (high - low) * Math.min(1, y * 1.15), i = M.corner(at(x, y), n, slot, u(x), v(y === 0 ? 0.004 : y), 0, s, s, 255, tint); M.asks[i] = ask; }
  M.tri(from, from + 1, from + 2); M.tri(from, from + 2, from + 3); M.tri(from, from + 2, from + 1); M.tri(from, from + 3, from + 2); M.card(from, 1 + tone);
}
/** What of the light round about one asks for: eight ways round a shrub and one from above, for all cards that look that way. */
function askers([x, z], r, h, foot) { const by = Array.from({ length: 9 }, (_, i) => { const a = (i * Math.PI) / 4, n = i === 8 ? [0, 1, 0] : unit([Math.sin(a), 0.45, Math.cos(a)]); return { p: i === 8 ? [x, foot + h + 0.05, z] : [x + Math.sin(a) * (r + 0.06), foot + h * 0.55, z + Math.cos(a) * (r + 0.06)], n }; }); return (n) => (n[1] > 0.86 ? by[8] : by[(Math.round(Math.atan2(n[0], n[2]) / (Math.PI / 4)) + 8) % 8]); }

/** The dark inside of a shrub: a round or a box with soft shoulders, plain, in the shade of its own leaves. */
function core(M, [x, z], r, h, foot, tone, ask, slot, { long = null, spire = false } = {}) {
  const U = M.level === 2 ? 5 : M.level ? 6 : long ? 10 : 8, rings = spire ? [[1, 0.03], [0.62, 0.42], [0.04, 0.96]] : M.level ? [[0.86, 0], [1, 0.45], [0.5, 0.96]] : [[0.72, 0], [1, 0.34], [0.86, 0.78], [0.34, 1]], from = M.n, [l, a] = long ?? [0, 0], c = Math.cos(a), s = Math.sin(a);
  const put = (p, y, n, light) => { const i = M.corner([p[0], foot + y * h, p[1]], n, slot, 0.985, 0.985, 0, light, light, 255, 0); M.asks[i] = ask(n); return i; };
  const grid = rings.map(([k, y]) => Array.from({ length: U }, (_, i) => { const t = ((i + 0.5) / U) * 2 * Math.PI, e = 0.55, u = Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** (long ? e : 1), v = Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** (long ? e : 1), X = u * (long ? l - r * (1 - k) : r * k), Z = v * r * k, n = unit([u * c + v * s, spire ? 0.35 : y * 1.4 - 0.25, -u * s + v * c]); return put([x + X * c + Z * s, z - X * s + Z * c], y, n, 0.16 + 0.24 * y); }));
  for (let k = 0; k < grid.length - 1; k++) for (let i = 0; i < U; i++) { const p = grid[k][i], q = grid[k][(i + 1) % U], o = grid[k + 1][i], w = grid[k + 1][(i + 1) % U]; M.tri(p, o, q); M.tri(q, o, w); }
  const top = put([x, z], rings[rings.length - 1][1], [0, 1, 0], 0.4); for (let i = 0; i < U; i++) M.tri(grid[grid.length - 1][i], top, grid[grid.length - 1][(i + 1) % U]); M.card(from, 1 + tone + 16);
}

/** Draws one plant. */
export function greenery(M, t) {
  const G = GREENS[t.green], { at: [x, z], r = 0.4, h = 0.8, foot = 0 } = t, rnd = roll(t.seed ?? x * 3.71 + z * 5.13 + 0.7), slot = SLOT[t.slot ?? 'leaf'], tone = TONE[t.tone ?? G.tone] ?? 0, few = [1, 0.42, 0.2][M.level], large = [1, 1.35, 1.9][M.level], ask = askers([x, z], r, h, foot), tint = () => Math.round(60 + 140 * rnd()), all = tint() * 0.5; M.mark();
  const tinted = () => Math.min(255, Math.round(all + tint() * 0.5));
  if (G.tree) { tree(M, t, G, rnd, tone, few, large, slot, tinted); return; }
  if (G.body) core(M, [x, z], r * G.body, h * (G.body + 0.02), foot, tone, ask, slot, { long: t.clipped && [t.clipped[0] * G.body, t.clipped[1]], spire: !!G.spire });
  if (G.shell) { // sprays on the round of what is clipped, each a little askew
    const l = t.clipped ? t.clipped[0] : r, [c, s] = t.clipped ? [Math.cos(t.clipped[1]), Math.sin(t.clipped[1])] : [1, 0], size = G.shell * large, area = t.clipped ? 4 * (l + r) * h + 4 * l * r : 2 * Math.PI * r * h * 0.8 + Math.PI * r * r * 0.9, n = Math.max(6, Math.round((area / (size * size)) * 1.75));
    for (let i = 0; i < n; i++) {
      let p, m; if (t.clipped) { const side = 4 * (l + r) * h, q = ((i + 0.5) / n) * area; if (q < side) { let u = ((q / side) * 7.3 * (l + r) * 4) % (4 * (l + r)); const y = 0.1 + 0.86 * rnd(); [p, m] = u < 2 * l ? [[u - l, y, r], [0, 0.25, 1]] : (u -= 2 * l) < 2 * r ? [[l, y, u - r], [1, 0.25, 0]] : (u -= 2 * r) < 2 * l ? [[u - l, y, -r], [0, 0.25, -1]] : [[-l, y, u - 2 * l - r], [-1, 0.25, 0]]; } else { p = [(rnd() * 2 - 1) * l * 0.96, 1, (rnd() * 2 - 1) * r * 0.9]; m = [0, 1, 0]; } p = [p[0] * c + p[2] * s, p[1] * h, -p[0] * s + p[2] * c]; m = unit([m[0] * c + m[2] * s, m[1], -m[0] * s + m[2] * c]); } else {
        const y = 0.06 + 0.94 * ((i + 0.5) / n), a = i * 2.39996, w = y < 0.4 ? 0.80 + 0.5 * y : Math.sqrt(Math.max(0, 1 - ((y - 0.4) / 0.62) ** 2)); p = [Math.sin(a) * r * w, y * h, Math.cos(a) * r * w]; m = unit([Math.sin(a) * w * h, Math.max(-0.1, (y - 0.38) * 1.5) * r * 1.4, Math.cos(a) * w * h]);
      }
      const e = 0.55 * (rnd() - 0.5), f = 0.75 * (rnd() - 0.32), g = rnd() * 6.283, T = unit(Math.abs(m[1]) > 0.95 ? [1, 0, 0] : cross([0, 1, 0], m)), B = cross(m, T), N = unit([0, 1, 2].map((k) => m[k] + T[k] * e + B[k] * f)), T1 = unit(cross(N, B)), B1 = cross(N, T1), S = [0, 1, 2].map((k) => (T1[k] * Math.cos(g) + B1[k] * Math.sin(g)) * size * (0.85 + 0.3 * rnd())), U = cross(N, S), y = p[1] / h, out = 0.012 + 0.03 * rnd();
      card(M, [0, 1, 2].map((k) => [x, foot, z][k] + p[k] + m[k] * out - U[k] * 0.5), U, S.map((v) => v * 0.5), unit([m[0] * 0.9, m[1] * 0.9 + 0.12, m[2] * 0.9]), G.cell, tone, 0.45 + 0.55 * Math.min(1, y * 1.5), 0.5 + 0.5 * Math.min(1, y * 1.5 + 0.2), ask(m), slot, tinted());
    }
    return;
  }
  if (G.spire) { // a cone of fans that stand out and up, ring over ring
    const n = Math.max(10, Math.round(84 * few)); for (let i = 0; i < n; i++) { const y = ((i + 0.3) / n) ** 0.85, a = i * 2.39996 + rnd() * 0.4, w = (1 - y) * 0.92 + 0.05, d = [Math.sin(a), 0, Math.cos(a)], up = unit([d[0] * 0.62, 1, d[2] * 0.62]), l = Math.min(0.5, h * 0.22) * large * (1.1 - 0.4 * y), side = [d[2], 0, -d[0]], m = unit([d[0], 0.45, d[2]]); card(M, [x + d[0] * r * w * 0.52, foot + y * h * 0.86, z + d[2] * r * w * 0.52], up.map((v) => v * l * 1.5), side.map((v) => v * l * 0.85), m, rnd() < 0.7 ? G.cell : G.two, tone, 0.4 + 0.3 * y, 0.85 + 0.15 * y, ask(m), slot, tinted()); }
    return;
  }
  const n = Math.max(3, Math.round(G.fan * few)), flat = G.fan < 10 && !G.body; // whole shoots out of one root
  for (let i = 0; i < n; i++) {
    const e = G.lean[0] + (G.lean[1] - G.lean[0]) * ((i + 0.5) / n) ** 0.8, a = i * 2.39996 + rnd() * 0.5, b = (e * Math.PI) / 2, d = [Math.sin(a), 0, Math.cos(a)], up = [d[0] * Math.cos(b), Math.sin(b), d[2] * Math.cos(b)], long = (1 / Math.hypot(Math.cos(b) / (r * 1.12), Math.sin(b) / h)) * (0.86 + 0.24 * rnd()), cell = G.two && rnd() < 0.4 ? G.two : G.cell, high = CELLS[cell][3], wide = Math.min(long / high, (flat ? 2.1 : 1.3) * r * large) * (0.9 + 0.25 * rnd()), turn = (rnd() - 0.5) * 1.1, s = [d[2] * Math.cos(turn) + d[0] * Math.sin(turn) * 0.4, (rnd() - 0.5) * 0.25, -d[0] * Math.cos(turn) + d[2] * Math.sin(turn) * 0.4], side = unit(s), m = unit([up[0] * 0.8, up[1] * 0.5 + 0.35, up[2] * 0.8]);
    card(M, [x + d[0] * r * 0.05, foot, z + d[2] * r * 0.05], up.map((v) => (v * long) / high), side.map((v) => v * wide * 0.55), m, cell, tone, 0.42, 1, ask(m), slot, tinted());
  }
}

/** A small tree: a stem or three, limbs, and on them the pictures of branches, bare or in leaf. */
function tree(M, t, G, rnd, tone, few, large, slot, tinted) {
  const { at: [x, z], r = 1.4, h = 3.6, foot = 0 } = t, stems = t.stems ?? 1, ends = [], wood = 0.022 + h * 0.006, ask = askers([x, z], r, h, foot);
  const limb = (p, q, a, b) => { const d = unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]]), u = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(d, u), N = M.level === 2 ? 3 : 6, from = M.n; for (const [c, w] of [[p, a], [q, b]]) for (let i = 0; i < N; i++) { const f = (i / N) * 2 * Math.PI, n = [0, 1, 2].map((k) => u[k] * Math.cos(f) + v[k] * Math.sin(f)), at = M.corner([0, 1, 2].map((k) => c[k] + n[k] * w), n, slot, 0.985, 0.985, 0, 0.75, 0.75, 255, 128); M.asks[at] = ask(n); } for (let i = 0; i < N; i++) { const j = (i + 1) % N; M.tri(from + i, from + N + i, from + j); M.tri(from + j, from + N + i, from + N + j); } M.card(from, 33 + TONE.bark); };
  for (let s = 0; s < stems; s++) {
    const a = (s / stems) * 6.283 + rnd() * 1.5, lean = stems > 1 ? 0.22 : 0.05, d = [Math.sin(a) * lean, 1, Math.cos(a) * lean], fork = h * (stems > 1 ? 0.30 : 0.34) * (0.9 + 0.25 * rnd()), base = [x + Math.sin(a) * 0.07 * (stems - 1), foot - 0.05, z + Math.cos(a) * 0.07 * (stems - 1)], top = [0, 1, 2].map((k) => base[k] + d[k] * fork), w = wood / Math.sqrt(stems); limb(base, top, w * 1.25, w);
    const n = stems > 1 ? 3 : 5; for (let i = 0; i < n; i++) { const b = a + i * (6.283 / n) + rnd() * 0.7, e = i === 0 ? 1.25 : 0.62 + 0.45 * rnd(), l = (h - fork) * (0.42 + 0.16 * rnd()), g = [Math.sin(b) * Math.cos(e), Math.sin(e), Math.cos(b) * Math.cos(e)], q = [0, 1, 2].map((k) => top[k] + g[k] * l); limb(top, q, w * 0.72, w * 0.34); ends.push([top, q, g]); }
  }
  const n = Math.max(6, Math.round((G.cell === 'crown' ? 46 : 26) * few)); for (let i = 0; i < n; i++) {
    const [p, q, g] = ends[i % ends.length], f = 0.35 + 0.65 * rnd(), c = [0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * f), b = rnd() * 6.283, v = unit([g[0] + Math.sin(b) * 0.75, g[1] * 0.55 + 0.30 + 0.5 * rnd(), g[2] + Math.cos(b) * 0.75]), room = Math.min(h - (c[1] - foot), 1.4 * r), l = Math.max(0.5, Math.min(1.35, room)) * (0.8 + 0.3 * rnd()) * Math.min(1.25, large), s = unit(cross(v, [Math.sin(b + 1.7), 0.2, Math.cos(b + 1.7)])), m = unit([c[0] - x + v[0] * 0.5, 0.5 + (c[1] - foot - h * 0.5) / h, c[2] - z + v[2] * 0.5]);
    card(M, c, v.map((k) => k * l * 1.35), s.map((k) => k * l * 0.7), m, G.cell, tone, 0.8, 1, ask(m), slot, tinted());
  }
}
