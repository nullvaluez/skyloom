import { ccw, circle, inset, rect } from '../kit.mjs';

/**
 * Ohio Statehouse, 1839 to 1861: a Greek Doric temple of Columbus limestone, recessed porches on all four sides, a drum
 * with a low conical roof where a dome was never built, "the Chinese hat". To the east an atrium of glass (1993) and the
 * Senate Building (1901). Sources: Wikipedia (cupola two storeys, 70 ft tall and 64 ft wide); plans, heights and bearing:
 * the map's building parts. Frame: the middle of the rotunda, x along Broad Street to the east, z south.
 */
const STONE = { sheet: 'limestone', tint: '#d8cfbd', lit: 0.02 }, SMOOTH = { sheet: 'plain', tint: '#d8cfbd', lit: 0.02 }, ROOF = { sheet: 'metal', tint: '#8f9691' }, DARK = { sheet: 'lampglass', tint: '#23262a' }, WARM = { sheet: 'panes', tint: '#ffdca8', glow: 0.35, group: 1 };

/** One face of the temple, w wide, looking along +z: pilasters, two rows of windows, and a porch of n columns in its middle. */
function face(k, w, z, columns, porch) {
  const near = k.lod === 0, hi = 12.6, top = 16.8, p = columns ? porch / 2 : 0, deep = 5;
  for (const s of columns ? [-1, 1] : [0]) {
    const x0 = s < 0 ? -w / 2 : columns ? p : -w / 2, x1 = s < 0 ? -p : w / 2, n = Math.max(1, Math.round((x1 - x0) / 5.4)), b = (x1 - x0) / n, holes = [];
    if (near) for (let i = 0; i < n; i++) { const c = x0 + (i + 0.5) * b; holes.push([[c - 0.95, 2.6], [c + 0.95, 2.6], [c + 0.95, 6.2], [c - 0.95, 6.2]], [[c - 0.95, 7.8], [c + 0.95, 7.8], [c + 0.95, 11], [c - 0.95, 11]]); }
    k.use(STONE).plate([[x0, 0], [x1, 0], [x1, hi], [x0, hi]], holes, 0.7, { origin: [0, 0, z - 0.35], back: false });
    if (near) { k.use(DARK).face([[x0, 1, z - 0.6], [x1, 1, z - 0.6], [x1, hi, z - 0.6], [x0, hi, z - 0.6]]); for (const [x, y, i] of holes.map((h, i) => [h[0][0], h[0][1], i])) if (i % 5 < 2) k.use(WARM).face([[x, y, z - 0.58], [x + 1.9, y, z - 0.58], [x + 1.9, y + 3.4, z - 0.58], [x, y + 3.4, z - 0.58]]); }
    if (k.lod < 2) for (let i = 0; i <= n; i++) k.use(SMOOTH).box(1.35, hi, 0.55, [Math.min(x1 - 0.67, Math.max(x0 + 0.67, x0 + i * b)), 0, z + 0.2]);
  }
  if (columns) {
    const back = z - deep; k.use(STONE).wall([-p, back], [p, back], 0, hi); k.wall([-p, z], [-p, back], 0, hi); k.wall([p, back], [p, z], 0, hi); k.use(SMOOTH).cap([[-p, z], [p, z], [p, back], [-p, back]], 1.2); k.cap([[-p, z], [p, z], [p, back], [-p, back]], hi, { down: true });
    if (k.lod < 2) for (let i = 0; i < 3; i++) k.use(DARK).face([[-1.1 + (i - 1) * p * 0.6, 1.2, back + 0.06], [1.1 + (i - 1) * p * 0.6, 1.2, back + 0.06], [1.1 + (i - 1) * p * 0.6, 6.4, back + 0.06], [-1.1 + (i - 1) * p * 0.6, 6.4, back + 0.06]]);
    for (let i = 0; i < columns; i++) { const x = -p + ((i + 0.5) * 2 * p) / columns; k.use(SMOOTH).lathe([[0.98, 1.2], [0.95, 5], [0.78, 11.5], [1.12, 12.0], [1.12, 12.6]], { sides: [16, 8, 4][k.lod], cx: x, cz: z - 0.9 }); }
    if (near) for (let i = 0; i < 6; i++) k.use(SMOOTH).box(2 * p + 1, 0.2 * (6 - i), 0.42, [0, 0, z + 0.2 + i * 0.42]);
  }
  // entablature and cornice; over a porch the attic rises a little
  k.use(SMOOTH).face([[-w / 2, hi, z + 0.3], [w / 2, hi, z + 0.3], [w / 2, 15.6, z + 0.3], [-w / 2, 15.6, z + 0.3]]); k.cap([[-w / 2, z + 0.3], [w / 2, z + 0.3], [w / 2, z - 0.4], [-w / 2, z - 0.4]], hi, { down: true });
  if (near) for (let x = -w / 2 + 0.9; x < w / 2; x += 1.8) k.box(0.75, 1.25, 0.16, [x, 13.9, z + 0.36], { bottom: true });
  k.box(w + 1.6, 1.2, 1.2, [0, 15.6, z + 0.5], { bottom: true });
  if (columns) { const a = p + 2.4; k.use(STONE).plate([[-a, top], [a, top], [a, top + 1.6], [0, top + 4], [-a, top + 1.6]], [], 1.4, { origin: [0, 0, z - 0.6] }); k.use(ROOF).face([[-a, top + 1.6, z - 1.3], [0, top + 4, z - 1.3], [0, top + 4, z - 13], [-a, top + 1.6, z - 13]]); k.face([[0, top + 4, z - 1.3], [a, top + 1.6, z - 1.3], [a, top + 1.6, z - 13], [0, top + 4, z - 13]]); }
}
export default function build(k) {
  const near = k.lod === 0, X = 28.5, Z = 46.8;
  k.solid('temple', () => {
    k.use({ sheet: 'granite', tint: '#b8ae9d' }).prism(rect(2 * X + 5, 2 * Z + 5), -3, 0);
    k.at([0, 0, 0], 90, () => face(k, 2 * Z, X, 8, 30)); k.at([0, 0, 0], -90, () => face(k, 2 * Z, X, 8, 30)); face(k, 2 * X, Z, 4, 15); k.at([0, 0, 0], 180, () => face(k, 2 * X, Z, 4, 15));
    k.use(ROOF).cap(rect(2 * X, 2 * Z), 16.6); k.taper(rect(2 * X - 8, 2 * Z - 8), 16.6, rect(12, 54), 20.4); k.cap(rect(12, 54), 20.4);
  });
  k.solid('cupola', () => {
    const sides = [40, 20, 10][k.lod], R = 9.75;
    k.use(STONE).prism(rect(22.7, 22.7), 16, 22.5, { roof: ROOF }); k.use(SMOOTH).box(23.6, 0.7, 23.6, [0, 22.3, 0], { bottom: true });
    k.use({ ...STONE, crown: [0.5, 23, 12] }).lathe([[R + 0.7, 23], [R + 0.7, 24.6], [R, 24.8], [R, 35.4]], { sides });
    if (k.lod < 2) for (let i = 0; i < 20; i++) k.at([0, 0, 0], i * 18, () => { k.use({ ...SMOOTH, crown: [0.6, 23, 12] }).box(1.05, 10.6, 0.55, [0, 24.8, R + 0.15]); if (near) k.at([0, 0, 0], 9, () => k.use({ ...WARM, glow: 0.7 }).face([[-0.75, 27, R + 0.03], [0.75, 27, R + 0.03], [0.75, 33.6, R + 0.03], [-0.75, 33.6, R + 0.03]])); });
    k.use({ ...SMOOTH, crown: 0.3 }).lathe([[R + 0.5, 35.4], [R + 0.5, 36.6], [R + 1.2, 36.9], [R + 1.2, 37.7]], { sides }); k.use(ROOF).lathe([[R + 1.2, 37.7], [3.4, 40.2], [3.4, 41], [0, 41.3]], { sides });
  });
  k.solid('atrium', () => { k.use({ facade: 'curtain', tint: '#b9c7c9', seed: 7, storey: 4 }).prism(rect(17, 35, 0, 37.2, 0), -1, 13.5, { roof: null }); k.use({ sheet: 'panes', tint: '#dfeef0', glow: 0.25, group: 1 }).face([[28.7, 13.5, 17.5], [37.2, 17.5, 17.5], [37.2, 17.5, -17.5], [28.7, 13.5, -17.5]]); k.face([[37.2, 17.5, 17.5], [45.7, 13.5, 17.5], [45.7, 13.5, -17.5], [37.2, 17.5, -17.5]]); });
  k.solid('senate', () => k.at([60.2, 0, -0.5], 0, () => {
    const w = 28.7, d = 67.7; k.use({ sheet: 'granite', tint: '#b8ae9d' }).prism(rect(w + 1.6, d + 1.6), -3, 0.05); k.at([0, 0, 0], 90, () => face(k, d, w / 2, 6, 22)); k.at([0, 0, 0], -90, () => face(k, d, w / 2, 0, 0)); face(k, w, d / 2, 0, 0); k.at([0, 0, 0], 180, () => face(k, w, d / 2, 0, 0)); k.use(ROOF).cap(rect(w, d), 16.6); k.use(STONE).prism(rect(w - 7, 34), 16.6, 20.6, { roof: ROOF });
  }));
  if (k.lod) return;
  for (const [a, b, s] of [[X + 9, Z, 8], [Z + 9, X, 5]]) for (const t of [1, -1]) for (let i = 0; i < s; i++) { const u = (-1 + (2 * (i + 0.5)) / s) * b, p = a > Z ? [u, 0.6, t * a] : [t * a, 0.6, u]; k.lamp(p, a > Z ? [u, 11, t * Z] : [t * X, 11, u], { angle: 44, power: 0.9 }); }
  for (const [x, z] of circle(17, 8)) k.lamp([x, 17.6, z], [x * 0.5, 33, z * 0.5], { angle: 40, power: 0.9, group: 1 });
  for (const [x, z] of [[-60, -40], [-60, 0], [-60, 40], [90, -30], [90, 30]]) k.point([x, 4.6, z], '#ffd9a6', { power: 0.8 });
}
