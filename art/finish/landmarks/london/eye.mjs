import { circle, rect } from '../kit.mjs';
import { range } from '../span.mjs';

/**
 * London Eye, Marks and Barfield 2000: 443 ft (135 m) high, a wheel of 120 m, 32 capsules of 8 by 4 m, once round in 30 minutes; spokes
 * like a bicycle's, 64 of them, and 16 that turn the hub; one A-frame on the land side leans out over the river, held back by four cables
 * (Wikipedia). Bearing of the wheel and the circle of its capsules (64 m): the map. x along the wheel, z to the river.
 * `eye-wheel` is the part that turns (sites.js `turn`); its y counts from the hub.
 */
export const HUB = 69.3;
const WHITE = { sheet: 'steel', tint: '#e9edef', lit: 0.4 }, GLASS = { sheet: 'panes', tint: '#cfe2ec', glow: 0.42, group: 1 };
const at = (r, a, z) => [r * Math.sin(a), r * Math.cos(a), z];

function wheel(k) {
  const near = k.lod === 0, n = [64, 32, 32][k.lod], OUT = 60, IN = 56.8, Z = 2.9, node = (i, r, z) => at(r, (i / n) * 2 * Math.PI, z);
  k.solid('rim', () => {
    if (k.lod > 1) { k.use({ sheet: 'xbrace', tint: '#e9edef', lit: 0.5 }); for (let i = 0; i < n; i++) for (const s of [1, -1]) { const q = [node(i, IN, 0), node(i + 1, IN, 0), node(i + 1, OUT, 0), node(i, OUT, 0)], uv = [[0, 0], [1, 0], [1, 1], [0, 1]]; k.face(s > 0 ? q.slice().reverse() : q, s > 0 ? uv.slice().reverse() : uv); } } else {
      k.use(WHITE); for (let i = 0; i < n; i++) {
        for (const [r, z, w] of [[OUT, Z, 0.55], [OUT, -Z, 0.55], [IN, 0, 0.6]]) k.beam(node(i, r, z), node(i + 1, r, z), w, w);
        k.beam(node(i, OUT, Z), node(i, OUT, -Z), 0.26); for (const z of [Z, -Z]) { k.beam(node(i, IN, 0), node(i, OUT, z), 0.26); if (near) k.beam(node(i + (i % 2), IN, 0), node(i + 1 - (i % 2), OUT, z), 0.2); }
        if (near) k.beam(node(i, OUT, Z), node(i + 1, OUT, -Z), 0.16);
      }
    }
  });
  k.solid('hub', () => k.at([0, 0, 0], 0, () => { const m = k.lod ? 8 : 16, tube = (r, a, b) => { const c = circle(r, m); k.use(WHITE); for (let i = 0; i < m; i++) { const p = c[i], q = c[(i + 1) % m]; k.face([[p[0], p[1], b], [q[0], q[1], b], [q[0], q[1], a], [p[0], p[1], a]]); } k.face(c.map(([x, y]) => [x, y, b]).reverse()); k.face(c.map(([x, y]) => [x, y, a])); }; tube(1.5, -7, 6.2); if (k.lod < 2) for (const z of [-4.9, 4.4]) tube(3.2, z, z + 0.5); }));
  // the capsules, on the outside of the rim
  k.solid('capsules', () => { for (let i = 0; i < 32; i++) {
    const [cx, cy] = at(63.6, (i / 32) * 2 * Math.PI, 0), m = [12, 7, 4][k.lod], prof = k.lod > 1 ? [[0.1, -4], [2, 0], [0.1, 4]] : k.lod ? [[0.2, -4], [1.7, -2.4], [2, 0], [1.7, 2.4], [0.2, 4]] : [[0.12, -4], [1.05, -3.6], [1.72, -2.6], [2, -1.1], [2, 1.1], [1.72, 2.6], [1.05, 3.6], [0.12, 4]];
    k.use(GLASS).sheet(prof.map(([r, z]) => Array.from({ length: m + 1 }, (_, j) => { const a = (j / m) * 2 * Math.PI; return [cx + r * Math.cos(a), cy + r * Math.sin(a), z]; })), { uv: (p, r, c) => [c / 2, prof[r][1] / 3], normal: (p) => { const d = [p[0] - cx, p[1] - cy, p[2] * 0.25], l = Math.hypot(...d); return d.map((v) => v / l); } });
    if (k.lod > 1) continue; k.use(WHITE);
    for (const z of [-1.9, 1.9]) for (let j = 0; j < m; j++) { const a = (j / m) * 2 * Math.PI, b = ((j + 1) / m) * 2 * Math.PI, R = 2.0; k.beam([cx + R * Math.cos(a), cy + R * Math.sin(a), z], [cx + R * Math.cos(b), cy + R * Math.sin(b), z], 0.26, 0.2); }
    for (const z of [-1.9, 1.9]) k.beam([cx * 0.975, cy * 0.975, z], node((i * n) / 32, OUT, Math.sign(z) * Z), 0.4);
  } });
  if (!near) return;
  for (let i = 0; i < 64; i++) k.wire(at(3.1, (i / 64) * 2 * Math.PI + (i % 2 ? 0.02 : -0.02), i % 2 ? 4.6 : -4.6), node(i, IN, 0), 0.04, '#cfd5d8');
  for (let i = 0; i < 16; i++) k.wire(at(3.1, (i / 16) * 2 * Math.PI, 0), at(IN, (i / 16) * 2 * Math.PI + (i % 2 ? 0.42 : -0.42), 0), 0.035, '#cfd5d8');
  for (let i = 0; i < 128; i++) k.point(at(OUT + 0.4, ((i + 0.5) / 128) * 2 * Math.PI, i % 2 ? Z + 0.35 : -Z - 0.35), '#ff5a9a', { power: 0.9, size: 0.4, kind: 4 });
}
export default function build(k, site) {
  if (site.turn) return wheel(k);
  const near = k.lod === 0, top = [0, HUB + 0.4, -8.6];
  k.solid('frame', () => {
    for (const s of [-1, 1]) { const foot = [s * 11.5, 0, -41], p = (t) => [foot[0] + (top[0] + s * 1.5 - foot[0]) * t, foot[1] + (top[1] - foot[1]) * t, foot[2] + (top[2] - foot[2]) * t], m = [10, 4, 1][k.lod], r = (t) => 0.75 + 1.0 * Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.03)); k.use(WHITE); for (let i = 0; i < m; i++) { const a = p(i / m), b = p((i + 1) / m), ra = r(i / m), rb = r((i + 1) / m); if (k.lod) k.beam(a, b, ra + rb, ra + rb); else k.tube([a, b], (ra + rb) / 2, { sides: 12 }); } k.use({ sheet: 'concrete', tint: '#b9b7b0' }).box(5, 1.8, 6, [foot[0], -0.6, foot[2]]); }
    k.use(WHITE).box(5.4, 3.2, 4, [0, HUB - 1.4, -9.6], { bottom: true }); if (near) k.beam([-8, 15, -34.5], [8, 15, -34.5], 0.9);
  });
  k.solid('pier', () => { // where one boards: a deck over the water under the wheel
    k.use({ sheet: 'concrete', tint: '#c4c5c2' }).box(64, 0.7, 13, [0, 2.6, 0.5], { bottom: true }); k.use({ sheet: 'steel', tint: '#dfe3e5' }); if (k.lod < 2) { for (const x of range(-30, 30, 7.5)) for (const z of [-5, 6]) k.box(0.6, 9.5, 0.6, [x, -6.4, z], { top: false }); for (const z of [-6, 7]) for (const y of [3.9, 4.4]) k.box(64, 0.07, 0.07, [0, y, z]); k.use({ sheet: 'panes', tint: '#cfdde4' }).box(20, 3, 5, [22, 3.3, -9]); }
  });
  if (!near) return;
  for (const [x, z] of [[-9, -78], [-3, -80], [3, -80], [9, -78]]) k.wire(top, [x, 0, z], 0.11, '#dfe3e5');
  for (const s of [-1, 1]) { k.lamp([s * 14, 2, -30], [s * 5, 45, -20], { angle: 30, power: 5 }); k.lamp([s * 30, 4, 12], [s * 8, 60, 0], { angle: 34, power: 6 }); }
}
