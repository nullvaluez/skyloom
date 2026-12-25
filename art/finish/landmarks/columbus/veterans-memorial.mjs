import { ccw, circle, inset } from '../kit.mjs';

/**
 * National Veterans Memorial and Museum, Allied Works 2018, on the west bank of the Scioto: three concentric free-form rings of
 * site-cast concrete, up to 60 ft high and 300 ft across (ENR, CRSI), that rise and dip round a glass wall and cross as arches;
 * a ramp winds along the north side to an amphitheatre with a lawn on the roof (Architectural Record). Plan of body and ramp:
 * the map's outline, metres from its middle. How high each ring runs where is drawn to fit those words, not measured.
 */
const BODY = [[-2.8, -28.6], [6.5, -24.6], [12.3, -18.2], [16.9, -12.7], [20.4, -5.4], [22.4, 1.5], [23.3, 12.5], [21.4, 18.5], [16.4, 26.7], [6.8, 33.1], [-5, 35.6], [-18.4, 33.1], [-28.9, 24.9], [-33.9, 11.6], [-33.9, 4.3], [-32.6, -3.1], [-28, -14.5], [-19.7, -24.6], [-11.5, -28.9]];
const RAMP = [[40, 14, 0.2], [39.4, 6, 0.9], [37.2, -1.6, 1.9], [34.6, -8, 2.9], [30, -15.4, 4.2], [24.6, -21.6, 5.6], [18.4, -26.6, 7], [10.4, -30.1, 8.6], [2.4, -31.2, 10], [-5.4, -30.4, 11.2], [-12, -26.6, 12.1]];
const WALL = { sheet: 'plain', tint: '#d2cec5', lit: [0.5, 1, 9] }, GLASS = { sheet: 'panes', tint: '#ffe0b4', glow: 0.32, group: 1 }, FLOOR = { sheet: 'concrete', tint: '#b9b4a8' }, LAWN = { sheet: 'plain', tint: '#6d7450' };
const RINGS = [[0, 13.6, 3.1, 35, 2.8], [1.1, 8.4, 5.0, 95, 2.7], [2.3, 5.0, 5.4, 150, 2.6]]; // metres outside the glass, mean height, swing, where it peaks, width of the band

export default function build(k) {
  const near = k.lod === 0, n = [96, 40, 16][k.lod], body = ccw(BODY), M = [-5, 3.5];
  /** The body's outline as a smooth curve, `out` metres outside it. */
  const at = (t, out) => { const N = body.length, s = ((t % 1) + 1) % 1 * N, i = Math.floor(s), f = s - i, p = [-1, 0, 1, 2].map((j) => body[(i + j + N) % N]), q = [0, 1].map((c) => 0.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * f + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * f * f + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * f ** 3)), l = Math.hypot(q[0] - M[0], q[1] - M[1]); return [q[0] + ((q[0] - M[0]) / l) * out, q[1] + ((q[1] - M[1]) / l) * out]; };
  /** The ramp's middle line, n + 1 points along a smooth curve. */
  const way = (m) => Array.from({ length: m + 1 }, (_, i) => { const s = (i / m) * (RAMP.length - 1), j = Math.min(RAMP.length - 2, Math.floor(s)), f = s - j, p = [-1, 0, 1, 2].map((q) => RAMP[Math.min(RAMP.length - 1, Math.max(0, j + q))]), c = (q) => 0.5 * (2 * p[1][q] + (p[2][q] - p[0][q]) * f + (2 * p[0][q] - 5 * p[1][q] + 4 * p[2][q] - p[3][q]) * f * f + (3 * p[1][q] - p[0][q] - 3 * p[2][q] + p[3][q]) * f ** 3); return [c(0), c(2), c(1)]; });
  const loop = (out, m = n) => Array.from({ length: m }, (_, i) => at(i / m, out)), drum = loop(-2.2);
  k.solid('house', () => {
    k.use(GLASS).walls(drum, 0.3, 11.4); k.use(FLOOR).walls(loop(-2), -4, 0.4); k.cap(loop(1.5), 0.4); k.walls(loop(-1.6), 11.4, 12.9);
    // the roof: a lawn round a bowl of steps
    const bowl = (r) => circle(r, k.lod > 1 ? 12 : 36, M[0] - 1, M[1] + 2);
    k.cap(loop(-1.6), 12.9, { holes: [bowl(15)] }); k.use(LAWN).cap(loop(-3.4), 12.96, { holes: [bowl(17)] });
    for (let i = 0; i < 5; i++) { const r = 15 - i * 2; k.use(FLOOR).walls(bowl(r).reverse(), 12.4 - i * 0.5, 12.9 - i * 0.5); k.use(i % 2 || i === 4 ? FLOOR : LAWN).cap(bowl(r), 12.4 - i * 0.5, i < 4 ? { holes: [bowl(r - 2)] } : {}); }
  });
  k.solid('rings', () => {
    for (const [out, mean, swing, peak, high] of RINGS) {
      const path = Array.from({ length: n + 1 }, (_, i) => { const [x, z] = at(i / n, out), a = Math.atan2(x - M[0], -(z - M[1])); return [x, mean + swing * Math.cos(2 * (a - (peak * Math.PI) / 180)), z]; });
      const rights = path.map(([x, , z]) => { const l = Math.hypot(x - M[0], z - M[1]); return [(x - M[0]) / l, 0, (z - M[1]) / l]; });
      k.use(WALL).sweep([[-0.3, -high / 2], [0.3, -high / 2], [0.3, high / 2], [-0.3, high / 2]], path, { rights, smooth: true });
    }
  });
  k.solid('ramp', () => {
    k.use({ ...WALL, lit: [0.12, 1, 9] }).sweep([[-2.9, -0.7], [2.9, -0.7], [2.9, 1.0], [2.6, 1.0], [2.6, 0], [-2.6, 0], [-2.6, 1.0], [-2.9, 1.0]], way([36, 12, 5][k.lod]), { smooth: true, caps: true });
    if (k.lod < 2) for (const [x, z, y] of RAMP.slice(3, 10)) k.use(FLOOR).box(0.8, y + 3, 0.8, [x, -4, z], { top: false });
  });
  if (!near) return;
  for (let i = 0; i < 18; i++) { const [x, z] = at((i + 0.5) / 18, 4.6), [u, w] = at((i + 0.5) / 18, 1.2); k.lamp([x, 0.6, z], [u, 9, w], { angle: 46, power: 0.8 }); }
  for (const [x, z] of circle(14, 12, M[0] - 1, M[1] + 2)) k.point([x, 13.4, z], '#ffe2b6', { power: 0.35, size: 0.14 });
}
