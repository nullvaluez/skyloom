import { rect } from '../kit.mjs';
import { range } from '../span.mjs';

/**
 * High Roller, Las Vegas, Arup, 2014: 550 ft (167.6 m) high, a wheel of 520 ft (158.5 m), 28 round cabins, once round in thirty minutes; a single tube for a
 * rim, 112 cables to the hub, four legs and a brace, 2,000 lamps that change their colour (Wikipedia). Place and bearing: the map.
 * x along the wheel, z across it. `high-roller-wheel` turns (sites.js), its y counts from the hub.
 */
export const HUB = 88.3;
const WHITE = { sheet: 'steel', tint: '#e8eaeb', lit: 0.3 }, GLASS = { sheet: 'panes', tint: '#cfdfe8', glow: 0.3, group: 1 }, at = (r, a, z) => [r * Math.sin(a), r * Math.cos(a), z];
function wheel(k) {
  const near = k.lod === 0, n = [112, 56, 28][k.lod], RIM = 74.6, step = (2 * Math.PI) / n;
  k.solid('rim', () => { k.use(WHITE); const ring = Array.from({ length: n + 1 }, (_, i) => at(RIM, i * step, 0)); k.tube(ring, 1.05, { sides: near ? 10 : 6 }); });
  k.solid('hub', () => { const m = near ? 16 : 8; k.use(WHITE).tube([[0, 0, -7], [0, 0, 7]], 2.6, { sides: m, caps: true }); });
  k.solid('cabins', () => { for (let i = 0; i < 28; i++) { // round, on the outer side of the rim
    const a = ((i + 0.5) / 28) * 2 * Math.PI, c = at(RIM + 0.4, a, 0), m = [14, 8, 5][k.lod], Z = k.lod > 1 ? 0 : 4.6, ring = (r, y) => Array.from({ length: m + 1 }, (_, j) => { const t = (j / m) * 2 * Math.PI; return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t), Z + y]; });
    const prof = near ? [[0.15, -3.3], [1.7, -2.85], [2.85, -1.65], [3.3, 0], [2.85, 1.65], [1.7, 2.85], [0.15, 3.3]] : [[0.2, -3.3], [3.3, 0], [0.2, 3.3]];
    k.use(GLASS).sheet(prof.map(([r, y]) => ring(r, y)), { uv: (p, r, q) => [q / 2, r / 2], normal: (p) => { const d = [p[0] - c[0], p[1] - c[1], p[2] - Z], l = Math.hypot(...d) || 1; return d.map((v) => v / l); } }); if (near) k.use(WHITE).tube(ring(3.34, 0), 0.16, { sides: 5 });
    if (k.lod < 2) k.use(WHITE).beam([c[0], c[1], 0.8], [c[0], c[1], 2], 1.6);
  } });
  if (!near) return;
  for (let i = 0; i < 112; i++) { const a = (i / 112) * 2 * Math.PI, o = i % 2 ? 0.05 : -0.05; k.wire(at(2.8, a + o, i % 2 ? 5.8 : -5.8), at(RIM - 1, a, 0), 0.05, '#cfd4d6'); }
  for (let i = 0; i < 224; i++) { const a = ((i + 0.5) / 224) * 2 * Math.PI; k.point(at(RIM - 1.3, a, i % 2 ? 0.9 : -0.9), '#8f6bff', { power: 1.15, size: 0.5, kind: 4 }); }
}
export default (k, site) => {
  if (site.turn) return wheel(k);
  const near = k.lod === 0;
  k.solid('legs', () => { // two pairs lean in along the wheel, one brace holds them from the side
    k.use(WHITE); const top = (s) => [0, HUB - 1, s * 8.2], leg = (a, b, r0, r1) => { const m = near ? 8 : k.lod ? 2 : 4, p = Array.from({ length: m + 1 }, (_, i) => a.map((v, c) => v + ((b[c] - v) * i) / m)); k.tube(p, (t) => r0 + (r1 - r0) * t, { sides: near ? 12 : 6 }); };
    for (const s of [1, -1]) for (const x of [-30, 30]) leg([x, 0, s * 11], top(s), 1.7, 1.2); leg([0, 0, -39], [0, HUB - 3, -9.4], 1.9, 1.3); k.box(5, 5.4, 5, [0, HUB - 2.7, 9.3], { bottom: true }).box(5, 5.4, 5, [0, HUB - 2.7, -9.3], { bottom: true });
  });
  k.solid('station', () => { k.use({ sheet: 'concrete', tint: '#b8b3a9' }).prism(rect(42, 14, 0, 0, -16), 0, 9.6); k.use({ sheet: 'lampglass', tint: '#33393d', crown: 0.5 }); if (k.lod < 2) k.walls(rect(42.2, 14.2, 0, 0, -16), 1.2, 4.4); k.use({ sheet: 'concrete', tint: '#c9c4b9' }).box(30, 1, 12, [0, 6.4, -3], { bottom: true }); });
  if (!near) return;
  for (const s of [1, -1]) for (const x of [-30, 30]) k.lamp([x * 1.05, 1, s * 17], [x * 0.4, 55, s * 9], { angle: 26, power: 14, size: 1.2 }); for (const x of range(-18, 18, 9)) k.point([x, 5.4, -23.4], '#ffd6a0', { power: 0.8, size: 0.24 }); k.point([0, HUB + 1, 12.4], '#ff2a12', { power: 1, kind: 1 });
};
