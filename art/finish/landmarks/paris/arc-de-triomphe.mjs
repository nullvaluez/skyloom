import { carving, place, shape } from '../figure.mjs';
import { rect } from '../kit.mjs';
import { round } from '../span.mjs';

/**
 * Arc de Triomphe, Chalgrin 1836: 49.54 m high, 44.82 m wide, 22.21 m deep; the great vault 29.19 by 14.62 m, the small one through
 * its sides 18.68 by 8.44 m; four groups on the piers (Rude's Marseillaise and three more), a frieze round the entablature, thirty
 * shields on the attic (Wikipedia). Bearing 25.4 degrees and the edge of the cornice: the map. x runs along the wide front.
 */
const STONE = { sheet: 'limestone', tint: '#d6cab2', lit: [0.10, 0, 60] }, CARVED = { sheet: 'plain', tint: '#d2c5ab', lit: [0.10, 0, 60] }, W = 44.82, D = 22.21, C = 31.6;
const GROUP = carving([{ at: [0, 3.4, 0.5], h: 7.2, arms: [[1, 0.9, 0.4], [-1, 0.5, 0.8]], wings: 1, lean: 0.03 }, { at: [-1.5, 0, 1.0], h: 5.2, turn: 0.4, arms: [[-1, 0.3, 0.6], [1, 0.7, 0.4]] }, { at: [1.4, 0, 1.0], h: 5.0, turn: -0.3, arms: [[1, 0.2, 0.7], [-1, 0.8, 0.3]] }, { at: [0, 0, 1.5], h: 4.7, turn: 0.1, arms: [[1, 0.5, 0.8], [-1, 0.4, 0.8]] }, { at: [-2.5, 0, 0.5], h: 4.4, turn: 0.8, arms: [[-1, 0.7, 0.2]] }, { at: [2.5, 0, 0.5], h: 4.5, turn: -0.8, arms: [[1, 0.6, 0.2]] }]);
const MARCH = carving(Array.from({ length: 7 }, (_, i) => ({ at: [-4.6 + i * 1.53, 0, 0], h: 2.05 + 0.12 * (i % 3), turn: 0.5 - (i % 4) * 0.3, arms: [[i % 2 ? 1 : -1, 0.2 + 0.2 * (i % 3), 0.5]] })), 0.06);

export default function build(k) {
  const near = k.lod === 0, m = near ? 22 : 9, big = round(0, 14.62, -1, 29.19, m), small = round(0, 8.44, -1, 18.68, m), deep = { sheet: 'limestone', tint: '#c6b99f', lit: [0.16, 0, 60] };
  k.solid('arch', () => {
    // two fronts and two sides with their vaults, one wall thick each; the vaults run on to the middle
    for (const s of [1, -1]) {
      k.use(STONE).plate([[-W / 2, -2], [W / 2, -2], [W / 2, C], [-W / 2, C]], k.lod > 1 ? [] : [big], 0.1, { origin: [0, 0, s * D / 2], right: [s, 0, 0], back: false, rim: false });
      k.plate([[-D / 2, -2], [D / 2, -2], [D / 2, C], [-D / 2, C]], k.lod > 1 ? [] : [small], 0.1, { origin: [s * W / 2, 0, 0], right: [0, 0, -s], back: false, rim: false });
    }
    if (k.lod > 1) return void k.use({ sheet: 'lampglass', tint: '#4a4438' }).box(14.6, 28, D + 0.3, [0, -1, 0]).box(W + 0.3, 17, 8.4, [0, -1, 0]);
    // inside: the great vault with coffers, the small one across it, both open to the ground
    const run = (hole, len, axis) => { for (let i = 0; i < hole.length; i++) { const a = hole[i], b = hole[(i + 1) % hole.length]; if (a[1] < 0 && b[1] < 0) continue; for (const [u0, u1] of axis === 'z' ? [[-len / 2, -4.22], [-4.22, 4.22], [4.22, len / 2]] : [[-len / 2, -7.31], [7.31, len / 2]]) { const lowest = axis === 'z' && u0 > -5 && u0 < 0 && Math.min(a[1], b[1]) < 18.6; if (lowest) continue; const P = (q, u) => (axis === 'z' ? [q[0], q[1], u] : [u, q[1], -q[0]]); k.use(deep).face([P(b, u1), P(b, u0), P(a, u0), P(a, u1)]); } } };
    run(big, D, 'z'); run(small, W, 'x');
    for (const s of [1, -1]) k.use(deep).plate([[-4.22, 14.4], [4.22, 14.4], [4.22, 21], [-4.22, 21]], [[[-4.2, 14.5], ...small.filter(([, y]) => y > 14.45), [4.2, 14.5]].reverse()], 0.1, { origin: [s * 7.3, 0, 0], right: [0, 0, s], back: false, rim: false });
  });
  k.solid('top', () => {
    const band = (g, y0, y1, s = STONE) => { const r = rect(W + 2 * g, D + 2 * g); k.use(s).walls(r, y0, y1); k.cap(r, y1); k.cap(r, y0, { down: true }); };
    band(0.5, 29.9, 31.6); band(0.2, C, 34.2, CARVED); band(2.7, 34.2, 35.6); if (k.lod < 2) band(1.6, 33.7, 34.2); band(0.3, 35.6, 44.8); band(1.5, 44.8, 45.9); band(0.6, 45.9, 49.54);
    if (near) for (let q = 0; q < 4; q++) k.at([0, 0, 0], q * 90, () => { const L = q % 2 ? D : W, Z = (q % 2 ? W : D) / 2, n = q % 2 ? 5 : 10; k.use(CARVED); for (let i = 0; i < n; i++) { const x = -L / 2 + ((i + 0.5) * L) / n; k.at([x, 40.2, Z + 0.3], 0, () => k.plate(Array.from({ length: 14 }, (_, j) => [1.35 * Math.cos((j / 14) * 2 * Math.PI), 1.7 * Math.sin((j / 14) * 2 * Math.PI)]), [], 0.5, { back: false })); k.box(0.9, 9, 0.5, [-L / 2 + (i * L) / n, 35.7, Z + 0.4]); } for (let x = -L / 2 - 2; x < L / 2 + 2.2; x += 1.1) k.box(0.55, 0.6, 0.7, [x, 33.6, Z + 2.1], { bottom: true }); });
  });
  if (k.lod > 1) return;
  // The four groups on their pedestals, a relief over each, and the marchers of the frieze.
  k.solid('groups', () => { for (const s of [1, -1]) for (const x of [-15, 15]) k.at([x, 0, s * D / 2], s > 0 ? 0 : 180, () => {
    k.use(STONE).box(9, 6.2, 1.6, [0, 0, 0.6]); k.at([0, 6.2, 0], 0, () => place(k.use(CARVED), shape('arc-group', GROUP, [-4.6, -0.2, -0.6], [4.6, 11.6, 2.9], near ? 0.13 : 0.3, [5200, 420][k.lod])));
    if (near) { k.use(STONE).box(9.4, 0.7, 1.2, [0, 18.8, 0.4], { bottom: true }).box(9.4, 0.7, 1.2, [0, 24.6, 0.4], { bottom: true }); k.at([0, 19.7, 0.15], 0, () => k.at([0, 0, 0], 0, () => { for (const u of [0]) k.at([u, 0, 0], 0, () => place(k.use(CARVED), shape('arc-march', (a, b, c) => MARCH(a * 1.15, b / 1.9, c) * 0.9, [-4.4, -0.1, -0.5], [4.4, 4.9, 0.9], 0.12, [1600][k.lod]))); })); }
  }); });
  if (!near) return;
  k.at([0, 31.75, 0], 0, () => { for (let q = 0; q < 4; q++) k.at([0, 0, 0], q * 90, () => { const L = q % 2 ? D : W, Z = (q % 2 ? W : D) / 2, n = q % 2 ? 2 : 4; for (let i = 0; i < n; i++) k.at([-L / 2 + ((i + 0.5) * L) / n, 0, Z + 0.15], 0, () => place(k.use(CARVED), shape('arc-frieze', (a, b, c) => MARCH(a, b, c), [-5.4, -0.1, -0.3], [5.4, 2.2, 0.8], 0.1, [900][k.lod]))); }); });
  // Warm floodlight from the ground on all four piers and up the vaults.
  for (const [x, z] of [[-16, 24], [16, 24], [-16, -24], [16, -24], [34, 0], [-34, 0]]) k.lamp([x, 0.6, z], [x * 0.7, 30, z * 0.35], { angle: 34, power: 5.5 }); for (const z of [-7, 7]) for (const x of [-5.6, 5.6]) k.lamp([x, 0.5, z], [x * 0.4, 27, z * 0.6], { angle: 46, power: 1.5 });
  k.point([0, 0.9, 6], '#ff9a3c', { power: 0.5, size: 0.35 }); // the eternal flame
}
