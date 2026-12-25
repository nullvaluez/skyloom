import { ccw, circle } from '../kit.mjs';
import { along, latticeTower, smoothly } from '../lattice.mjs';

/**
 * Tokyo Tower, Tachu Naito 1958: 332.9 m, 4,000 t of steel in seven bands of international orange and white.
 * Sources: Wikipedia (332.9 m, main deck of two storeys at 150 m, top deck at 249.6 m, 90 m of antenna, FootTown of five
 * storeys under the legs, 176 floodlights inside the frame: orange from October to July, white in summer). Feet 81 m
 * apart, the sides at each height, the outlines of deck and FootTown and the bearing (33.7): the map.
 */
const half = smoothly([[0, 40.6], [20, 33.4], [40, 26.8], [60, 20.8], [80, 16.4], [100, 13.5], [120, 11.5], [145, 10], [165, 9], [190, 7.5], [217, 5.9], [241, 4.4], [252, 3.8]]);
const leg = along([[0, 8.6], [45, 6.6], [80, 5], [120, 3.8], [150, 3.0], [200, 2.2], [252, 1.4]]), BANDS = 332.9 / 7;
/** Orange at the foot and at the tip, white between, all lit from inside after dark. */
const paint = (y) => ({ tint: Math.floor(y / BANDS) % 2 ? '#f1efe9' : '#e2501c', lit: [0.95, -60, 420] });
const DECK = [[15, 5], [5, 15], [-5, 15], [-15, 5], [-15, -5], [-5, -15], [5, -15], [15, -5]];

export default function build(k) {
  const near = k.lod === 0, levels = [0, 9, 18, 27, 36, 45, 54, 62, 70, 78, 86, 94, 102, 110, 118, 125, 132, 138, 144, 151, 158, 165, 172, 179, 186, 193, 200, 207, 214, 221, 228, 235, 241, 247];
  k.solid('lattice', () => latticeTower(k, { levels, half, leg, paint, bar: along([[0, 0.95], [120, 0.6], [250, 0.34]]), tie: along([[0, 0.6], [120, 0.42], [250, 0.24]]), brace: (y) => (y < 36 ? null : 'x'), girder: (y) => (y === 45 ? 4 : 0) }));
  k.solid('shaft', () => k.use({ sheet: 'louvres', tint: '#c4c6c8', lit: 0.3 }).box(6.6, 145, 6.6, [0, 20, 0], { top: false }));
  // the main deck: two storeys of glass in a white hull
  const ring = (g) => ccw(DECK.map(([x, z]) => [x * (1 + g / 15), z * (1 + g / 15)])), glass = { sheet: 'panes', tint: '#ffe9c8', glow: 0.55, group: 1 }, hull = { sheet: 'metal', tint: '#eef0f1', lit: 0.28 };
  k.solid('deck', () => {
    k.use(hull).taper(ring(-3.4), 142.4, ring(0), 145.4); k.cap(ring(-3.4), 142.4, { down: true });
    for (const [a, b, s] of [[145.4, 146.3, hull], [146.3, 149.0, glass], [149.0, 150.9, hull], [150.9, 153.8, glass], [153.8, 156.4, hull]]) k.use(s).walls(ring(s === glass ? -0.25 : 0), a, b);
    k.use({ sheet: 'roof_membrane', tint: '#9a9d9f' }).cap(ring(0), 156.4);
  });
  k.solid('top', () => { const o = (r) => circle(r, near ? 20 : 8); k.use(hull).taper(o(4.2), 245.6, o(6.2), 247.8); k.cap(o(4.2), 245.6, { down: true }); k.use(glass).taper(o(6.2), 247.8, o(6.4), 250.6); k.use(hull).taper(o(6.4), 250.6, o(5.4), 252.6); k.cap(o(5.4), 252.6); });
  // the antennas: a square mast of panels, then poles
  k.solid('antenna', () => {
    const mast = (r, y0, y1) => { for (const [a, b] of [[y0, Math.min(y1, 285.4)], [Math.max(y0, 285.4), y1]]) if (b > a) k.use({ sheet: 'steelwork', ...paint((a + b) / 2) }).walls(circle(r, near ? 10 : 6), a, b, { rows: near ? 3 : 1 }), k.cap(circle(r, near ? 10 : 6), b); };
    mast(1.9, 252.6, 268); mast(1.35, 268, 292); mast(0.95, 292, 312); mast(0.4, 312, 332.9);
    if (near) for (let y = 254; y < 310; y += 2.4) for (let a = 0; a < 4; a++) k.at([0, y, 0], a * 90, () => k.use({ sheet: 'steel', ...paint(y) }).box(0.7, 1.7, 0.3, [0, 0, (y < 268 ? 1.9 : y < 292 ? 1.35 : 0.95) + 0.55]));
  });
  k.solid('foottown', () => { const ft = ccw([[45.2, 1.3], [16.1, 45], [1.1, 35.3], [-0.4, 30.9], [1.5, 28], [-44.1, -3], [-17.9, -40.9]].map(([x, z]) => { const c = Math.cos(33.7 * Math.PI / 180), s = Math.sin(33.7 * Math.PI / 180); x -= 1.1; z += 1; return [x * c + z * s, -x * s + z * c]; })); k.use({ facade: 'curtain', tint: '#b9a89c', seed: 7, storey: 4.2, bay: 3.2 }).prism(ft, -2, 20.4, { roof: { sheet: 'roof_membrane', tint: '#8c8f90' } }); });
  k.solid('feet', () => { for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.use({ sheet: 'concrete', tint: '#a8a59e' }).box(11, 5, 11, [x * 37, -3, z * 37]); });
  if (k.lod) return;
  k.point([0, 333.3, 0], '#ff2a12', { power: 2, kind: 1, size: 0.4 });
  for (const y of [158, 241]) for (const [x, z] of [[1, 1], [-1, -1]]) k.point([x * half(y), y, z * half(y)], '#ff2a12', { power: 1.1, kind: 1 });
}
