import { add, cross, mix, sub, unit } from '../kit.mjs';

/**
 * The Dublin Link, Endrestudio with T.Y. Lin 2020: a footbridge of 760 ft in an S over the Scioto, 14 ft wide, hung along its inner
 * edge from one tower of 169 ft (51.5 m) whose eye it runs through (dublinohiousa.gov, tylin.com). Line and banks: the map.
 * x east, z south, y above the river (231 m).
 */
const LINE = [[-143, 19], [-125, 26], [-112, 29], [-88, 32], [-73, 32], [-53, 28], [-34, 22], [-13, 10.5], [0, 0], [25, -25], [35, -32], [43, -36], [55, -41], [73, -47]], N = LINE.length - 1, T = 8 / N;
/** A point of the walk: t from 0 in the west to 1 in the east. */
function walk(t) {
  const s = Math.min(N - 1e-6, Math.max(0, t * N)), i = Math.floor(s), u = s - i, p = [-1, 0, 1, 2].map((d) => LINE[Math.min(N, Math.max(0, i + d))]);
  const at = (c) => 0.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * u + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * u * u + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * u ** 3);
  return [at(0), 18.4 - 3.6 * t + 4.8 * t * (1 - t), at(1)];
}
const right = (t) => unit(cross(sub(walk(Math.min(1, t + 0.004)), walk(Math.max(0, t - 0.004))), [0, 1, 0]));
const PALE = { sheet: 'concrete', tint: '#dedbd2', lit: [0.3, 16, 26] }, STEEL = { sheet: 'stainless', tint: '#cfd3d5', lit: 0.2 };

export default function build(k) {
  const near = k.lod === 0, n = [70, 30, 12][k.lod], ts = Array.from({ length: n + 1 }, (_, i) => i / n), path = ts.map(walk), rights = ts.map((t) => { const [x, , z] = right(t); return unit([x, 0, z]); });
  k.solid('walk', () => {
    k.use({ sheet: 'concrete', tint: '#cfccc3' }).sweep([[-2.15, 0], [-1.2, -0.75], [1.2, -0.75], [2.15, 0]], path, { rights, caps: true });
    if (k.lod < 2) for (const s of [-2.1, 2.1]) { k.use({ ...STEEL, glow: 0.16, group: 0 }).sweep([[s - 0.05, 1.02], [s + 0.05, 1.02], [s + 0.05, 1.12], [s - 0.05, 1.12]], path, { rights }); if (near) k.use(STEEL).sweep([[s - 0.03, 0.45], [s + 0.03, 0.45], [s + 0.03, 0.5], [s - 0.03, 0.5]], path, { rights }); }
    if (near) ts.forEach((t, i) => { if (i % 2 === 0) for (const s of [-2.1, 2.1]) { const p = add(path[i], rights[i], s); k.use(STEEL).box(0.08, 1.05, 0.08, p, { top: false }); } });
  });
  // the needle: two legs that part for the walk and join above it
  k.solid('tower', () => {
    const r = right(T), leg = (s) => [[1.3, -4], [2.6, 5], [3.9, 12], [4.5, 18], [4.0, 24], [2.6, 30], [1.0, 35], [0.2, 38]].map(([a, y]) => add([0, y, 0], r, a * s));
    for (const s of [-1, 1]) k.use(PALE).tube(leg(s), (u) => 1.7 - 0.55 * u, { sides: near ? 14 : 7 });
    k.use(PALE).tube([[0, 35, 0], [0, 42, 0], [0, 48, 0], [0, 51.5, 0]], (u) => 1.45 - 1.15 * u, { sides: near ? 14 : 7, caps: true });
    k.use({ sheet: 'concrete', tint: '#c9c6bd' }).box(12, 5, 8, [0, -6.4, 0]);
  });
  if (k.lod > 1) return;
  // one cable to each end over the inner edge of its curve, thin rods down to the walk
  const step = near ? 4 : 1, m = 15 * step;
  for (const [end, side] of [[0.015, -1], [0.985, 1]]) {
    const edge = (u) => add(walk(T + (end - T) * u), right(T + (end - T) * u), 2.15 * side), rope = Array.from({ length: m + 1 }, (_, i) => { const u = i / m, e = edge(u), flat = mix([0, 0, 0], edge(1), u), w = (1 - u) ** 1.6 * 0.55; return [e[0] + (flat[0] - e[0]) * w, e[1] + 0.9 + 31 * (1 - u) ** 2, e[2] + (flat[2] - e[2]) * w]; });
    k.cable(rope, 0.09, '#d5d8d9');
    for (let i = step; i < m; i += near ? 2 : 1) if (i > step) k.wire(rope[i], edge(i / m), 0.025, '#c4c8ca');
  }
  if (k.lod) return;
  for (const s of [-1, 1]) for (const e of [-1, 1]) { const p = add(walk(T + e * 0.035), right(T), 2.6 * s); k.lamp(p, [0, 48, 0], { angle: 34, power: 1.6 }); }
  ts.forEach((t, i) => { if (i % 3 === 0) k.point(add(add(path[i], rights[i], i % 2 ? 2.1 : -2.1), [0, 1.2, 0]), '#ffe9c8', { power: 0.35, size: 0.18 }); });
  k.point([0, 52, 0], '#ff2a12', { power: 0.8, kind: 1 });
}
