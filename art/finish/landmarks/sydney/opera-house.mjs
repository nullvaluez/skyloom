import { add, ccw, cross, dot, rect, sub, unit } from '../kit.mjs';

/**
 * Sydney Opera House, Jorn Utzon with Ove Arup and Peter Hall, 1973.
 * Sources: Wikipedia "Sydney Opera House" and sydneyoperahouse.com "The spherical solution": every sail is cut from one
 * sphere of 75.2 m radius, 67 m above the sea at the highest, 183 x 120 m, 1,056,006 tiles in glossy white and matt
 * cream, podium of pink granite, glass walls hung in the mouths. Plan of podium, pedestals, tips and ridges: the map's
 * own outlines, metres from the point. The heights follow from sphere and plan (each edge is a great circle), the tallest
 * set to the published 67 m. East, up, south; heights above the sea.
 */
const R = 75.2, BASE = 13.4, QUAY = 3.2;
const PODIUM = [[-80.8, 105.9], [3, 125.8], [8.9, 103.5], [18.3, 105.4], [38.2, 23.1], [47.6, 10.2], [54.5, -18.5], [51.1, -22.5], [43.6, -27.5], [33.7, -31.4], [27.3, -32.9], [19.8, -33.9], [4.5, -14.1], [0, -15.1], [-1.5, -29.4], [2, -29.9], [-1, -48.8], [-8.9, -51.8], [-19.3, -54.2], [-25.3, -54.7], [-38.7, -54.7], [-51.1, -52.3], [-55.5, -50.8], [-59.5, -32.4], [-54.6, -31.4], [-59, -12.6], [-56, 2.8]];
/** Halls: where the ridge line starts and its heading; shells along it: pedestal (along, aside), tip and back end of the ridge (along, height), which way the mouth looks. */
const HALLS = [
  { at: [-31.2, 72.7], heading: 1.6, shells: [{ p: [105.7, 23.8], tip: [124.5, 49], back: [97.7, 45.5] }, { p: [85.4, 26.4], tip: [100.7, 57], back: [76.9, 49.5] }, { p: [65.1, 24.7], tip: [82.8, 67], back: [39.2, 46.5] }, { p: [15, 15.8], tip: [0, 45], back: [34.7, 43] }] },
  { at: [-1.2, 61], heading: 24.5, shells: [{ p: [81.7, 18.2], tip: [97.5, 44], back: [78, 42] }, { p: [66.7, 20.6], tip: [78.1, 50], back: [61.5, 47] }, { p: [50.2, 19], tip: [64.3, 57], back: [29.9, 41.5] }, { p: [10.5, 12.6], tip: [0, 39.5], back: [29.2, 38.5] }] },
  { at: [-61.7, 101.7], heading: 13, shells: [{ p: [18.8, 8.7], tip: [0, 28.5], back: [26.9, 26] }, { p: [32.4, 10], tip: [42.8, 26.5], back: [26.8, 25] }] },
];
/** Centre of the sphere through three points, on the side `inner` points to. */
function centre(P, T, B, inner) {
  const a = sub(T, P), b = sub(B, P), n = cross(a, b), n2 = dot(n, n), u = cross(n, a), v = cross(b, n), c = P.map((p, i) => p + (dot(b, b) * u[i] + dot(a, a) * v[i]) / (2 * n2)), h = Math.sqrt(Math.max(0, R * R - dot(sub(c, P), sub(c, P))) / n2);
  return dot(n, inner) > 0 ? add(c, n, h) : add(c, n, -h);
}
const greatArc = (C, P, Q, t) => { const a = sub(P, C), b = sub(Q, C), w = Math.acos(Math.min(1, dot(a, b) / (R * R))), s = Math.sin(w); return C.map((c, i) => c + (a[i] * Math.sin((1 - t) * w) + b[i] * Math.sin(t * w)) / s); };

function sail(k, { p, tip, back }) {
  const near = k.lod === 0, ribs = near ? Math.max(6, Math.round(Math.abs(tip[0] - back[0]) / 3.6)) : k.lod === 1 ? 5 : 3, rows = [12, 6, 3][k.lod], deep = 1.5, out = [], mouth = Math.sign(tip[0] - back[0]);
  for (const s of [1, -1]) {
    const P = [p[0], BASE, s * p[1]], T = [tip[0], tip[1], 0], B = [back[0], back[1], 0], C = centre(P, T, B, [0, -1, -s]), r = Math.sqrt(R * R - C[2] * C[2]);
    const angle = (Q) => Math.atan2(Q[1] - C[1], Q[0] - C[0]), a0 = angle(B), a1 = angle(T), ridge = (t) => { const w = a0 + (a1 - a0) * t; return [C[0] + r * Math.cos(w), C[1] + r * Math.sin(w), 0]; };
    const at = (i, j, d = 0) => { const q = greatArc(C, P, ridge(i / ribs), (j / rows) * 0.985 + 0.015), n = unit(sub(q, C)); return add(q, n, -d); }, away = (q) => unit(sub(q, C));
    const grid = (d) => Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: ribs + 1 }, (_, i) => at(i, j, d))), long = Math.hypot(...sub(at(ribs, rows), P));
    // tiles outside, a lid a rib wide; the ribs themselves inside
    const turned = s * mouth > 0;
    k.use({ sheet: 'sails', tint: '#d8d3c6', lit: 0.1 }).sheet(grid(0), { flip: !turned, normal: (q) => away(q), uv: (_, j, i) => [i, (j / rows) * (long / 7)] });
    k.use({ sheet: 'shellribs', tint: '#b8ab98' }).sheet(grid(deep), { flip: turned, normal: (q) => away(q).map((v) => -v), uv: (_, j, i) => [i, (j / rows) * (long / 7)] });
    for (const i of [0, ribs]) for (let j = 0; j < rows; j++) { const q = [at(i, j), at(i, j + 1), at(i, j + 1, deep), at(i, j, deep)]; k.use({ sheet: 'concrete', tint: '#cfc6b4' }).face((i === 0) === turned ? q : q.reverse()); }
    if (k.lod < 2) k.use({ sheet: 'concrete', tint: '#c9bda8' }).taper(rect(3.4, 2.4, 0, P[0], P[2]), BASE - 0.4, rect(2.2, 1.4, 0, P[0], P[2] - s * 0.8), BASE + 3.2); // the pedestal all ribs rise from
    if (s > 0) { const m = near ? 14 : 5, w = k.lod > 1 ? 2.2 : 1.1; k.use({ sheet: 'concrete', tint: '#ddd5c4', lit: 0.12 }); for (let i = 0; i < m; i++) k.beam(ridge(i / m), ridge((i + 1) / m), w, 1.0); } // the ridge beam
    out.push({ at, ribs, rows });
  }
  // The glass wall hangs in the mouth, set back, and kicks out over the foyer at its foot.
  if (k.lod > 1) { const y = tip[1] * 0.8; k.use({ sheet: 'panes', tint: '#ffd9a4', glow: [0.46, BASE, 11], group: 1 }); const x = tip[0] - mouth * 7, w = p[1] * 0.75, q = [[x, BASE, w], [x, BASE, -w], [x, y, 0]]; k.face(mouth > 0 ? q : q.slice().reverse()); return; }
  const n = rowsOf(near), arch = [...Array.from({ length: n + 1 }, (_, j) => out[0].at(out[0].ribs, (j / n) * out[0].rows, deep)), ...Array.from({ length: n }, (_, j) => out[1].at(out[1].ribs, ((n - 1 - j) / n) * out[1].rows, deep))].map(([x, y, z]) => [x - mouth * Math.min(6, 1.5 + (y - BASE) * 0.16), Math.max(BASE, y - 0.4), z * 0.985]);
  const floor = arch.map(([x, y, z]) => [p[0] + mouth * (2.5 + (Math.abs(tip[0] - p[0]) - 6) * (1 - (z / p[1]) ** 2) * 0.72), BASE, z]), knee = arch.map(([x, y], i) => [x + (floor[i][0] - x) * 0.12, Math.min(y, BASE + 9), arch[i][2]]);
  k.use({ sheet: 'panes', tint: '#ffd9a4', glow: [0.46, BASE, 11], group: 1 });
  for (const [lo, hi] of [[knee, arch], [floor, knee]]) for (let i = 0; i + 1 < lo.length; i++) { const q = [lo[i], lo[i + 1], hi[i + 1], hi[i]]; if (Math.hypot(...sub(hi[i], lo[i])) + Math.hypot(...sub(hi[i + 1], lo[i + 1])) < 0.2) continue; const v = (a, b) => [a[2] / 3, b / 3], uv = [v(lo[i], 0), v(lo[i + 1], 0), v(hi[i + 1], hi[i + 1][1] - lo[i + 1][1]), v(hi[i], hi[i][1] - lo[i][1])]; k.face(mouth > 0 ? q : q.slice().reverse(), mouth > 0 ? uv : uv.slice().reverse()); }
}
const rowsOf = (near) => (near ? 9 : 4);

export default function build(k) {
  const near = k.lod === 0, GRANITE = { sheet: 'granite', tint: '#a78f80' };
  k.solid('podium', () => {
    const e = unit([83.8, 0, 19.9]), n = [e[2], -e[0]], run = 28, S0 = [-80.8, 105.9], S1 = [3, 125.8], in0 = [S0[0] + n[0] * run, S0[1] + n[1] * run], in1 = [S1[0] + n[0] * run, S1[1] + n[1] * run];
    const ring = ccw([in0, in1, ...PODIUM.slice(3)]);
    k.use(GRANITE).walls(ring, QUAY - 6, BASE, { rows: near ? 2 : 1 }); k.use({ sheet: 'granite', tint: '#b09c8d' }).cap(ring, BASE);
    if (near) { k.use({ sheet: 'louvres', tint: '#3d342e' }); for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 12 || (a[1] > 70 && b[1] > 70)) continue; const o = [-(b[1] - a[1]) / L * 0.05, (b[0] - a[0]) / L * 0.05], q = (t) => [a[0] + (b[0] - a[0]) * t + o[0], a[1] + (b[1] - a[1]) * t + o[1]]; k.wall(q(3 / L), q(1 - 3 / L), 7.6, 9.6); } }
    // the great stairs, as wide as the podium
    const m = near ? 18 : 1, P = (t, u) => [S0[0] + (S1[0] - S0[0]) * u + n[0] * run * t, S0[1] + (S1[1] - S0[1]) * u + n[1] * run * t], y = (t) => QUAY + 0.8 + (BASE - QUAY - 0.8) * t; k.use({ sheet: 'granite', tint: '#b8a596' });
    for (let i = 0; i < m; i++) { const a = P(i / m, 0), b = P(i / m, 1), c = P((i + 1) / m, 1), d = P((i + 1) / m, 0), y1 = y((i + 1) / m); if (near) { k.wall(a, b, y(i / m), y1); k.face([[a[0], y1, a[1]], [b[0], y1, b[1]], [c[0], y1, c[1]], [d[0], y1, d[1]]]); } else k.face([[a[0], y(0), a[1]], [b[0], y(0), b[1]], [c[0], y1, c[1]], [d[0], y1, d[1]]]); }
    for (const u of [0, 1]) { const a = P(0, u), b = P(1, u), q = [[a[0], QUAY - 6, a[1]], [b[0], QUAY - 6, b[1]], [b[0], BASE, b[1]], [a[0], y(0), a[1]]]; k.use(GRANITE).face(u ? q : q.reverse()); }
  });
  for (const [h, hall] of HALLS.entries()) hall.shells.forEach((s, i) => k.solid(`sail${h}${i}`, () => k.at([hall.at[0], 0, hall.at[1]], hall.heading - 90, () => sail(k, s))));
  if (k.lod) return;
  // Light: white on the sails from masts along both quays, warm out of the glass.
  for (const [h, hall] of HALLS.entries()) k.at([hall.at[0], 0, hall.at[1]], hall.heading - 90, () => { for (const { p, tip } of hall.shells) for (const s of [1, -1]) { const reach = h > 1 ? 30 : 62; k.lamp([p[0] + (tip[0] - p[0]) * 0.2, 9, s * (p[1] + reach)], [(p[0] + tip[0]) / 2, tip[1] * 0.62, s * p[1] * 0.4], { angle: 28, power: h > 1 ? 6 : 26, size: 2 }), k.lamp([p[0] + Math.sign(tip[0] - p[0]) * 34, 10, s * (p[1] + 8)], [(p[0] + tip[0]) / 2, tip[1] * 0.7, s * 3], { angle: 24, power: h > 1 ? 3 : 9, size: 2 }); } });
  for (let i = 0; i < PODIUM.length; i++) { const a = PODIUM[i], b = PODIUM[(i + 1) % PODIUM.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), c = Math.max(1, Math.round(L / 16)); for (let j = 0; j < c; j++) { const t = (j + 0.5) / c, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; k.point([x * 1.06, 6.4, z * 1.06], '#ffd9a6', { power: 0.7 }); } }
}
