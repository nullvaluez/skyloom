import { add, circle, rect } from '../kit.mjs';
import { letters } from '../letters.mjs';

/**
 * Ohio Stadium, "the Shoe", Howard Dwight Smith 1922, enlarged 2001: a horseshoe of concrete open to the south.
 * Sources: Ohio State athletics and alumni magazine: 919 by 679 ft, 136 ft high, 78 arches, four towers, a rotunda on
 * the north side 85 ft high and 70 ft across after the Pantheon, press box 183 ft over the field, which was lowered by
 * 14.5 ft; scoreboard 124 by 42 ft (Wikipedia); odd sections in the west, even ones in the east, 1 and 2 in the north
 * (rateyourseats.com). Outline of facade and field and the bearing of 7.3 degrees: the map.
 * Frame: the middle of the field, z south along it, y up from the street; west and east are mirrored.
 */
const CONCRETE = { sheet: 'concrete', tint: '#bbb3a5' }, PALE = { sheet: 'limestone', tint: '#c6bdad' }, SEATS = { sheet: 'seats', tint: '#a7aaad' }, DARK = { sheet: 'plain', tint: '#33302c' }, FIELD = -4.3, SECTIONS = 30;
const INNER = [[-31, 77], [-36.4, 40], [-37.4, 5], [-36.2, -25], [-33.6, -38], [-29.4, -51], [-24, -60], [-16, -66], [-7, -68.6], [0, -69]];
const OUTER = [[-97, 90], [-103, 46], [-104.4, 15], [-103.4, -15], [-100.5, -45], [-94, -75], [-84, -95], [-70, -112], [-54, -124], [-38, -130.5], [-19, -133], [0, -133]];
/** A line through points by its length, 0 to 1, then mirrored back: 0 at the south-west end, 0.5 north, 1 south-east. */
function shoe(points) {
  const p = []; for (let i = 0; i + 1 < points.length; i++) { const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[i + 2] ?? [-points[i][0], points[i][1]]]; for (let s = 0; s < 8; s++) { const t = s / 8, f = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3); p.push([f(0), f(1)]); } }
  p.push(points[points.length - 1]); const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const at = (s) => { const l = s * L[L.length - 1]; let i = 1; while (i < L.length - 1 && L[i] < l) i++; const t = (l - L[i - 1]) / (L[i] - L[i - 1] || 1); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]; };
  return (t) => { const [x, z] = at(Math.min(1, t < 0.5 ? 2 * t : 2 - 2 * t)); return [t < 0.5 ? x : -x, z]; };
}
const field = shoe(INNER), wall = shoe(OUTER), at = (t, u, y) => { const a = field(t), b = wall(t); return [a[0] + (b[0] - a[0]) * u, y, a[1] + (b[1] - a[1]) * u]; };
/** Between two lines of the section, [share of the way out, height], all the way round. */
function ribbon(k, n, [u0, y0], [u1, y1], { out = false, from = 0, to = 1, run = 6 } = {}) {
  const rows = [[u0, y0], [u1, y1]].map(([u, y]) => Array.from({ length: n + 1 }, (_, i) => at(from + ((to - from) * i) / n, u, y))), long = 520 * (to - from), high = Math.hypot((u1 - u0) * 66, y1 - y0);
  k.sheet(rows, { flip: out, uv: (_, r, c) => [(c / n) * (to - from === 1 ? 3 * SECTIONS : Math.round(long / run)), (r * high) / run] });
}
function turf(k) {
  const near = k.lod === 0, y = FIELD + 0.05, X = 24.4, edge = k.lod > 1 ? 24 : 60, flat = (x0, z0, x1, z1, h = 0.1) => k.cap([[x0, z1], [x1, z1], [x1, z0], [x0, z0]], y + h);
  k.use({ sheet: 'pitch', tint: '#7f8a6c' }).cap(Array.from({ length: edge }, (_, i) => field(1 - i / (edge - 1))), y - 0.05);
  k.use({ sheet: 'plain', tint: '#a3121f' }); flat(-X, -54.9, X, -45.7); flat(-X, 45.7, X, 54.9);
  if (k.lod > 1) return;
  k.use({ sheet: 'plain', tint: '#e9ece6' }); const w = 0.28;
  for (const s of [-1, 1]) flat(s * X - (s > 0 ? 0 : 1.4), -56.3, s * X + (s > 0 ? 1.4 : 0), 56.3), flat(-X, s * 55.6 - 0.7, X, s * 55.6 + 0.7), flat(-X, s * 45.7 - w / 2, X, s * 45.7 + w / 2, 0.13);
  for (let i = -9; i <= 9; i++) flat(-X, i * 4.572 - w / 2, X, i * 4.572 + w / 2);
  if (!near) return;
  // the O in the middle, OHIO STATE and BUCKEYES in the end zones
  const ring = (a, b, c) => [[-a + c, b], [a - c, b], [a, b - c], [a, -b + c], [a - c, -b], [-a + c, -b], [-a, -b + c], [-a, b - c]];
  k.use({ sheet: 'plain', tint: '#e9ece6' }).cap(ring(6.6, 8.6, 2.6), y + 0.16, { holes: [ring(1.9, 3.9, 0.8)] }); k.use({ sheet: 'plain', tint: '#a3121f' }).cap(ring(6.1, 8.1, 2.4), y + 0.2, { holes: [ring(2.4, 4.4, 1)] });
  k.use({ sheet: 'plain', tint: '#e9ece6' });
  for (const [text, z, up] of [['OHIO STATE', -50.3, 1], ['BUCKEYES', 50.3, -1]]) letters(text, 6.4, (a, b, p, q) => { const [z0, z1] = up > 0 ? [z + 3.2 - q, z + 3.2 - b] : [z - 3.2 + b, z - 3.2 + q]; flat(up > 0 ? a : -p, z0, up > 0 ? p : -a, z1, 0.2); }, 0.8);
  for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) letters(`${50 - 10 * Math.abs(i)}`, 2, (a, b, p, q) => { const x0 = s * (X - 9.1 + b), x1 = s * (X - 9.1 + q), zz = i * 9.144; flat(Math.min(x0, x1), Math.min(zz - s * a, zz - s * p), Math.max(x0, x1), Math.max(zz - s * a, zz - s * p), 0.14); }, 1.1);
  for (let i = -49; i <= 49; i++) if (i % 5) for (const x of [-X + 0.3, -6.1, 6.1, X - 0.9]) flat(x, i * 0.9144 - 0.06, x + 0.6, i * 0.9144 + 0.06, 0.13);
  for (const s of [-1, 1]) { const g = (a, b) => k.use({ sheet: 'steel', tint: '#e8c21c' }).beam(a, b, 0.16), z = s * 54.9, h = y + 3.05; g([0, y, z + s * 1.8], [0, h, z + s * 1.8]); g([0, h, z + s * 1.8], [0, h, z]); g([-2.82, h, z], [2.82, h, z]); for (const x of [-2.82, 2.82]) g([x, h, z], [x, h + 9.1, z]); }
}
/** The board over the south stands: the cheer Ohio answers to. Lit every night, dimmer than on a Saturday. */
function board(k) {
  const z = 130.05, quad = (x0, y0, x1, y1, d) => k.face([[-x0, y0, z - d], [-x1, y0, z - d], [-x1, y1, z - d], [-x0, y1, z - d]]);
  k.use({ sheet: 'plain', tint: '#8c1220', glow: 0.16, group: 1 }); quad(-18.9, 22.6, 18.9, 35.4, 0);
  if (k.lod > 1) return;
  k.use({ sheet: 'plain', tint: '#f4f2ee', glow: 0.7, group: 1 }); letters('O-H I-O', 6.6, (x0, y0, x1, y1) => quad(x0, 25.7 + y0, x1, 25.7 + y1, 0.1), 0.86);
  quad(-18.3, 23.1, 18.3, 23.35, 0.1); quad(-18.3, 34.6, 18.3, 34.85, 0.1);
}
/** What says how big it is: number plates over every section, ways in to the upper deck, rails along both. */
function people(k) {
  for (let i = 0; i < SECTIONS; i++) {
    const t = (i + 0.5) / SECTIONS, number = i < SECTIONS / 2 ? SECTIONS - 1 - 2 * i : 2 * (i - SECTIONS / 2) + 2, a = at(t - 0.004, 0.419, 0), b = at(t + 0.004, 0.419, 0), l = Math.hypot(b[0] - a[0], b[2] - a[2]), right = [(b[0] - a[0]) / l, 0, (b[2] - a[2]) / l], out = [-right[2], 0, right[0]], c = at(t, 0.418, 15.9);
    const quad = (x0, y0, x1, y1, d) => k.face([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, h]) => add(add(add(c, right, x), out, d), [0, 1, 0], h)));
    k.use({ sheet: 'plain', tint: '#8f1420' }); quad(-1.5, 0, 1.5, 1.5, 0.12); k.use({ sheet: 'plain', tint: '#f2f1ec' }); letters(`${number}`, 1.1, (x0, y0, x1, y1) => quad(x0, 0.2 + y0, x1, 0.2 + y1, 0.16));
    // a way in: a dark door in a small house of concrete, eleven rows up
    const p = at(t, 0.63, 0), y = 17.1 + ((0.63 - 0.42) / 0.51) * 22.5, yaw = (Math.atan2(right[2], right[0]) * 180) / Math.PI;
    k.at([p[0], y, p[2]], yaw, () => { k.use(CONCRETE).box(3.4, 3.1, 3.2, [0, -1.2, -1.2], {}); k.use(DARK).face([[-1.1, -0.6, 0.42], [1.1, -0.6, 0.42], [1.1, 1.6, 0.42], [-1.1, 1.6, 0.42]]); });
  }
  const steel = { sheet: 'steel', tint: '#c9ccce' }, line = (u, y, m = 120) => Array.from({ length: m + 1 }, (_, i) => at(i / m, u, y));
  k.use(steel).tube(line(0.425, 18.3), 0.05, { sides: 3 }).tube(line(0.004, -1.9), 0.04, { sides: 3 }).tube(line(0.945, 42.3, 80), 0.05, { sides: 3 });
}
export default function build(k) {
  const near = k.lod === 0, n = [156, 78, 26][k.lod], TOP = 30.5;
  k.solid('field', () => turf(k));
  k.solid('bowl', () => {
    k.use(CONCRETE); ribbon(k, n, [0, FIELD - 0.5], [0, -2.9]);
    k.use(SEATS); ribbon(k, n, [0, -2.9], [0.47, 11.6]); // A deck
    k.use(CONCRETE); ribbon(k, n, [0.47, 11.6], [0.52, 11.6]); ribbon(k, n, [0.52, 11.6], [0.52, 12.8]); k.use(SEATS); ribbon(k, n, [0.52, 12.8], [0.66, 17.2]); // B deck, in the shade
    k.use(DARK); ribbon(k, n, [0.66, 17.2], [0.66, 24]);
  });
  k.solid('upper', () => {
    k.use(CONCRETE); ribbon(k, n, [0.42, 15.6], [0.42, 17.6]); k.use(SEATS); ribbon(k, n, [0.42, 17.1], [0.93, 39.6]); // C deck over the back of A
    k.use(CONCRETE); ribbon(k, n, [0.42, 15.6], [0.955, 38], { out: true }); ribbon(k, n, [0.93, 39.6], [0.955, 39.6]); ribbon(k, n, [0.955, TOP - 1], [0.955, 41.4], { out: true }); ribbon(k, n, [0.945, 41.4], [0.945, 39.6], { out: true }); ribbon(k, n, [0.945, 41.4], [0.955, 41.4]);
  });
  if (near) { people(k); k.use(CONCRETE); ribbon(k, n, [0.424, 17.1], [0.424, 17.6], { out: true }); ribbon(k, n, [0.42, 17.6], [0.424, 17.6]); }
  // the wall outside: a round arch to every bay, a cornice, a walk behind the parapet
  k.solid('facade', () => {
    const bays = 78, gap = (t) => Math.abs(t - 0.5) < 0.031; // the rotunda takes four of them
    for (let i = 0; i < bays; i++) {
      const t0 = i / bays, t1 = (i + 1) / bays; if (gap((t0 + t1) / 2)) continue; const a = wall(t0), b = wall(t1), l = Math.hypot(b[0] - a[0], b[1] - a[1]), dir = [(a[0] - b[0]) / l, 0, (a[1] - b[1]) / l], arch = [], w = l * 0.36, m = near ? 9 : 4;
      if (k.lod < 2) { arch.push([-w, 0.2], [w, 0.2]); for (let j = 0; j <= m; j++) { const q = (Math.PI * j) / m; arch.push([w * Math.cos(q), 15.5 + w * Math.sin(q)]); } }
      const small = near ? [[-w * 0.8, 21.6], [w * 0.8, 21.6], [w * 0.8, 24.6], [-w * 0.8, 24.6]] : null;
      k.use({ ...CONCRETE, lit: [0.12, 0, 14] }).plate([[-l / 2, -3], [l / 2, -3], [l / 2, TOP], [-l / 2, TOP]], [arch, small].filter((h) => h?.length), 1.3, { origin: [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2], right: dir, back: false, rim: false });
      if (near) { k.use(PALE).box(0.9, TOP - 2, 0.6, [a[0], 0, a[1]], { yaw: (Math.atan2(dir[2], dir[0]) * 180) / Math.PI, top: false }); }
    }
    for (const [from, to] of [[0, 0.4687], [0.5313, 1]]) { const m = Math.round(n / 2.1); k.use(DARK); if (k.lod < 2) ribbon(k, m, [0.965, -1], [0.965, TOP - 3], { out: true, from, to }); k.use(PALE); ribbon(k, m, [1.012, TOP - 1.6], [1.012, TOP + 0.4], { out: true, from, to }); ribbon(k, m, [0.95, TOP + 0.4], [1.012, TOP + 0.4], { from, to }); }
    k.use(CONCRETE); ribbon(k, n, [0.955, TOP - 0.6], [1, TOP - 0.6]);
  });
  // the cut through both decks at the two open ends
  k.solid('ends', () => { for (const t of [0, 1]) { const a = field(t), b = wall(t), W = Math.hypot(b[0] - a[0], b[1] - a[1]), o = { origin: [a[0], 0, a[1]], right: [(b[0] - a[0]) / W, 0, (b[1] - a[1]) / W] }; k.use(CONCRETE); for (const line of [[[0, -5], [1, -5], [1, TOP], [0.955, TOP], [0.955, 37.6], [0.66, 25], [0.66, 17.2], [0.52, 12.8], [0.47, 11.6], [0, -2.9]], [[0.42, 15.6], [0.955, 38], [0.955, 41.4], [0.93, 39.6], [0.42, 17.1]]]) k.plate(line.map(([u, y]) => [u * W, y]), [], 0.8, o); } });
  // the four towers, and the rotunda between the two in the north
  const tower = (x, z, w, h, yaw = 0) => { k.at([x, 0, z], yaw, () => { k.use({ ...CONCRETE, lit: [0.2, 0, 18] }).prism(rect(w, w), -3, h); k.use(PALE); for (const y of [TOP - 1.4, h - 1.6]) k.box(w + 1, 1.4, w + 1, [0, y, 0], { bottom: true }); if (near) for (let i = 0; i < 4; i++) k.at([0, 0, 0], i * 90, () => { for (const u of [-w / 4, w / 4]) k.use(DARK).face([[u - 0.8, 4, w / 2 + 0.03], [u + 0.8, 4, w / 2 + 0.03], [u + 0.8, 24, w / 2 + 0.03], [u - 0.8, 24, w / 2 + 0.03]]); }); }); };
  k.solid('towers', () => { for (const s of [-1, 1]) { tower(s * 31, -127, 13.5, 36); tower(s * 90, 91, 13, 35, s * -7); } });
  k.solid('rotunda', () => {
    const R = 10.7, H = 25.9, Z = -134, m = near ? 18 : 7, arc = Array.from({ length: m + 1 }, (_, i) => { const t = (Math.PI * i) / m; return [R * Math.cos(t), H - R + R * Math.sin(t)]; });
    k.use({ ...CONCRETE, lit: [0.35, 0, 20] }).plate([[-24.5, -3], [24.5, -3], [24.5, 33], [-24.5, 33]], [[[-R, 0], [R, 0], ...arc]], 1.4, { origin: [0, 0, Z], right: [-1, 0, 0], back: false, smoothHoles: true });
    // the niche: half a drum under half a coffered dome
    const rib = (y, r) => Array.from({ length: m + 1 }, (_, i) => { const t = (Math.PI * i) / m; return [r * Math.cos(t), y, Z + 0.7 + r * Math.sin(t)]; }), shell = near ? 7 : 3;
    k.use({ ...PALE, lit: [0.9, 0, 26] }).sheet([rib(0, R), rib(H - R, R)]); k.use({ sheet: 'panes', tint: '#cbb48c', glow: 0.25, group: 0 }).sheet(Array.from({ length: shell + 1 }, (_, i) => { const q = (Math.PI / 2) * (i / shell); return rib(H - R + R * Math.sin(q), Math.max(0.05, R * Math.cos(q))); }));
    k.use({ sheet: 'granite', tint: '#a59a8a' }).cap(circle(R, 24, 0, Z + 0.7), 0.06); k.use(CONCRETE).box(49, 1.2, 16, [0, 33, Z + 7.5], { bottom: true }); for (const s of [1, -1]) k.wall(s > 0 ? [24.5, Z] : [-24.5, Z + 15], s > 0 ? [24.5, Z + 15] : [-24.5, Z], -3, 33);
  });
  // the south stands and the board over them
  k.solid('south', () => {
    const arc = (r, y, m = near ? 24 : 8) => Array.from({ length: m + 1 }, (_, i) => { const t = -1 + (2 * i) / m; return [t * (36 + (r - 76) * 0.62), y, r - 7 * t * t * ((r - 60) / 60)]; });
    const flip = true, rail = (r, lo, hi) => k.use(CONCRETE).sheet([arc(r, lo), arc(r, hi)], { flip });
    rail(79, FIELD - 0.5, -2.8); k.use(SEATS).sheet([arc(79, -2.8), arc(118, 13.4)], { flip, uv: (_, r, c) => [c * 0.6, r * 7] }); k.use(CONCRETE).sheet([arc(118, 13.4), arc(124, 13.4)], { flip }); rail(124, 13.4, 15.6); k.use({ sheet: 'roof_membrane', tint: '#a7a9a8' }).sheet([arc(124, 15.6), arc(143, 11)], { flip }); k.use(CONCRETE).sheet([arc(143, -3), arc(143, 11)]);
    for (const s of [-1, 1]) k.use(CONCRETE).face([[s * 62, -3, 116], [s * 62, 13, 116], [s * 78, 13, 137], [s * 78, -3, 137]][s > 0 ? 'reverse' : 'slice']());
    for (const x of [-15, -5, 5, 15]) k.use({ sheet: 'steel', tint: '#6d7072' }).box(1.4, 24, 1.8, [x, 11, 133]); k.use({ sheet: 'steel', tint: '#4a4c4e' }).box(41, 17.5, 3, [0, 21, 131.6], { bottom: true }); board(k); k.use({ sheet: 'steel', tint: '#a3121f' }).box(41, 2, 3.2, [0, 38.5, 131.6]);
  });
  // press box over the west side, lamps on its roof and on masts at the eastern corners
  k.solid('press', () => { for (const [y0, y1, dx, tint] of [[38, 51.5, 0, '#8fa0a8']]) { k.use({ facade: 'curtain', tint, seed: 7, storey: 3.4 }).prism([[-109.5, 58], [-96, 58], [-96, -58], [-109.5, -58]].map(([x, z]) => [x + dx, z]), y0, y1, { roof: { sheet: 'roof_membrane', tint: '#b9bbba' } }); k.use(CONCRETE).cap([[-109.5, 58], [-96, 58], [-96, -58], [-109.5, -58]], y0, { down: true }); } for (let z = -50; z <= 50; z += 12.5) k.use(CONCRETE).box(1.6, 41, 1.6, [-108.4, -3, z], { top: false }); });
  const MASTS = [[93, -86, 0, 62], [101, 74, 0, 62], [-103, -40, 51, 60], [-103, 40, 51, 60]];
  k.solid('masts', () => { for (const [x, z, y0, y1] of MASTS) { k.use({ sheet: 'steel', tint: '#9b9ea0' }).lathe([[0.7, y0], [0.45, y1]], { sides: 6, cx: x, cz: z }); k.at([x, y1 - 4, z], (Math.atan2(-z, -x) * 180) / Math.PI - 90, () => { k.use({ sheet: 'steel', tint: '#5b5f62' }).box(9, 5, 0.6, [0, 0, 0], { bottom: true }); if (near) { k.use({ sheet: 'plain', tint: '#f4f7ff', glow: 3, group: 2 }); for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const u = -3.75 + i * 1.5, h = 0.9 + j * 1.6; k.face([[u - 0.5, h - 0.5, 0.34], [u + 0.5, h - 0.5, 0.34], [u + 0.5, h + 0.5, 0.34], [u - 0.5, h + 0.5, 0.34]]); } } }); } });
  if (k.lod) return;
  for (const [x, z, y] of [[93, -86, 62.5], [101, 74, 62.5]]) k.point([x, y, z], '#ff2a12', { power: 1.1, kind: 1 });
  for (const [x, z, , y] of MASTS) { k.lamp([x * 0.97, y - 1, z * 0.97], [0, FIELD, 0], { angle: 60, power: 34, group: 2 }); for (const u of [-3, -1, 1, 3]) k.point([x - (u * z) / 128, y - 1.5, z + (u * x) / 128], '#eef3ff', { power: 3.5, kind: 5, size: 1.4 }); }
  for (const s of [-1, 1]) k.lamp([s * 6, 1, -140], [s * 3, 22, -128], { angle: 40, power: 1.3 }), k.lamp([s * 38, 1, -142], [s * 31, 26, -133], { angle: 30, power: 2.2 });
  for (let i = 4; i < 74; i += 5) { const t = (i + 0.5) / 78, a = wall(t), f = field(t), l = Math.hypot(a[0] - f[0], a[1] - f[1]), p = [a[0] + ((a[0] - f[0]) / l) * 9, 5.2, a[1] + ((a[1] - f[1]) / l) * 9]; k.point(p, '#ffd9a6', { power: 0.9 }); k.lamp(p, [a[0], 3, a[1]], { angle: 62, power: 1.1 }); }
}
