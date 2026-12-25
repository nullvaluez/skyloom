import { along, ball, carve, ease, limb, melt, place, pleat, shape } from '../figure.mjs';
import { ccw, circle, inset, rect, unit } from '../kit.mjs';

/**
 * Statue of Liberty, Frederic Auguste Bartholdi and Gustave Eiffel, 1886; pedestal by Richard Morris Hunt.
 * Sources: National Park Service "Statue Statistics": base to torch 151 ft 1 in (46.05 m), heel to top of head 111 ft
 * 1 in (33.86 m), head 17 ft 3 in by 10 ft, right arm 42 ft long and 12 ft thick, hand 16 ft 5 in, waist 35 ft,
 * tablet 23 ft 7 in x 13 ft 7 in x 2 ft, 25 windows in the crown, seven rays of up to 9 ft, torch gilded with 24 carat
 * gold, pedestal and foundation 154 ft (46.94 m). Copper of 3/32 in, green since about 1906. Star, foundation and
 * steps of the pedestal, their heights and bearing: the map's own outlines, metres from the point.
 * Frame: x to the right of who looks at her, y up from the ground, z the way she looks (south-east, 147 degrees).
 */
const FOOT = 46.94, COPPER = { sheet: 'copper', tint: '#a9c6b2', metal: 0.25 }, GOLD = { sheet: 'metal', tint: '#f0b94a', metal: 1.2, rough: 0.8 }, GRANITE = { sheet: 'ashlar', tint: '#b9ac92' }, FORT = { sheet: 'ashlar', tint: '#94897a' };
const STAR = [[-42.5, 3.2], [-51.1, -10.8], [-36.6, -19], [-39.3, -33.5], [-27.5, -30.8], [-23, -34.4], [-21.2, -45.7], [-8, -38.5], [6, -47.1], [14.6, -33.5], [28.2, -35.7], [25.9, -20.3], [41.8, -17.6], [34.1, -4], [45.4, 12.7], [30.4, 18.1], [25.5, 44], [-0.4, 38.1], [-12.6, 49.4], [-23, 33.5], [-38.4, 35.4], [-34.8, 20], [-51.1, 15.9]].map(([x, z]) => [x + 2.7, z + 0.2]);

// Her body from the feet up: middle, half width, half depth of the gown.
const gown = along([[0, 0.1, -0.1, 5.5, 4.7], [3, 0.1, 0, 5.0, 4.2], [9, 0.1, 0.1, 4.75, 3.85], [14, 0.1, 0.1, 4.75, 3.65], [18.5, 0.15, 0, 4.5, 3.3], [21.5, 0.15, 0.1, 4.2, 3.05], [24.4, 0.05, 0, 4.15, 2.6], [26.2, 0.1, -0.15, 2.9, 1.9], [27.6, 0.15, 0, 1.5, 1.35]]);
const SHOULDER = [-3.5, 25.0, -0.2], ELBOW = [-5.0, 31.6, 0.1], WRIST = [-4.75, 37.0, 0.6], HAND = [-4.7, 38.8, 0.75];
const LEFT = [3.5, 25.0, -0.2], CROOK = [5.6, 19.4, 0.1], PALM = [4.6, 18.7, 3.7], HEAD = [0.25, 31.1, 0.55];

function figure(x, y, z) {
  const [cx, cz, rx, rz] = gown(y), px = x - cx, pz = z - cz, around = Math.atan2(px / rx, pz / rz), front = Math.cos(around), side = Math.sin(around), arc = around * 4.6;
  // The gown hangs in long pleats. The cloak lies over it, thrown across her left shoulder: its folds fan out from there,
  // and its hem climbs from her left ankle to her right hip, so that side shows the gown from the armpit down.
  const hem = 9.6 - 6.9 * side - 1.2 * front + 0.35 * Math.sin(arc * 1.9), over = ease(-0.35, 0.35, y - hem), chest = ease(19.5, 25, y);
  const v = arc / 1.75 + 0.2 * Math.sin(y * 0.24 + around * 2.3) + 0.13 * Math.sin(arc * 1.9 + 1), pleats = pleat(v) * (0.95 - 0.028 * y) + pleat(v * 2.31 + 0.2) * 0.16;
  const u = arc - 3.6, w = 26.2 - y, far = Math.hypot(u, w), fan = Math.atan2(w, -u) + 0.055 * Math.sin(far * 0.62 + arc * 0.5) + 0.010 * far, turned = ease(-0.45, 0.25, front);
  const across = pleat(fan * 4.6 + 0.3) * (0.72 + 0.28 * Math.sin(fan * 7.3 + 0.8)) * Math.min(0.85, 0.075 * far) + pleat(fan * 10.7) * 0.13, down = pleat(arc / 2.3 + 0.12 * Math.sin(y * 0.3)) * 0.6;
  const cloak = 0.55 * (1 - 0.7 * chest) + across * turned + down * (1 - turned), grow = over * cloak + (1 - over) * pleats * (1 - 0.6 * chest) - 0.35;
  let d = (Math.hypot(px / rx, pz / rz) - 1) * Math.min(rx, rz) * (0.86 + 0.14 * Math.abs(front)) - grow;
  d = Math.max(d * 0.8, -y, y - 27.8);
  // her left knee under the cloth as she steps forward, and the breast
  d = melt(d, ball(x - 1.9, y - 10.4, z - 3.1, 1.6, 4.0, 1.4) - 0.3 * across - 0.5 * pleat(v * 1.6 + 0.02 * y * y), 1.5);
  for (const q of [-1, 1]) d = melt(d, ball(x - 0.1 - q * 1.55, y - 23.1, z - 1.85, 1.35, 1.4, 1.0) - 0.16 * pleat((y + Math.abs(x) * 0.5) / 0.9), 1.1);
  // The raised arm in its sleeve; the cloth slips back from the elbow and falls to the waist.
  d = melt(d, limb(x, y, z, SHOULDER, [-4.6, 29.6, 0], 1.95, 1.8) - 0.38 * pleat((y + x * 0.9 + 0.5 * z) / 1.25 + 0.2 * Math.sin(z * 1.3)), 1.1);
  d = melt(d, limb(x, y, z, [-4.55, 29.2, -0.2], [-3.9, 18.4, -0.5], 1.4, 1.2, 1.3) - pleat(z * 0.62 + x * 0.35 + 0.25 * Math.sin(y * 0.45)) * 0.5, 0.9);
  d = melt(d, limb(x, y, z, ELBOW, WRIST, 1.34, 0.86), 0.35);
  d = melt(d, limb(x, y, z, [-4.72, 30.4, 0], ELBOW, 1.42, 1.36), 0.5);
  d = melt(d, limb(x, y, z, WRIST, HAND, 0.9, 1.05, 0.9), 0.5);
  for (let f = 0; f < 4; f++) d = melt(d, limb(x, y, z, [-5.6, 38.0 + f * 0.6, 1.25], [-3.95, 38.25 + f * 0.6, 1.6], 0.33, 0.29), 0.16); // fingers round the torch
  d = melt(d, limb(x, y, z, [-3.95, 38.0, 0.7], [-4.3, 40.3, 1.5], 0.42, 0.32), 0.2);
  // The left arm bends round the tablet, a long fall of cloth under it.
  d = melt(d, limb(x, y, z, LEFT, CROOK, 2.0, 1.75) - 0.36 * pleat((y - x * 0.9) / 1.35 + 0.15 * Math.sin(z * 1.7)), 1.1);
  d = melt(d, limb(x, y, z, CROOK, [4.95, 18.8, 2.7], 1.5, 1.05) - 0.2 * pleat(z / 0.9), 0.7);
  d = melt(d, Math.max(limb(x, y, z, [5.45, 18.6, 0.3], [5.2, 5.6, 0.1], 1.4, 1.65, 1.5) - pleat((x * 0.55 + z) / 1.15 + 0.2 * Math.sin(y * 0.4)) * 0.62, 5.0 + 0.4 * z - y), 0.9);
  d = melt(d, limb(x, y, z, [4.95, 18.8, 2.7], PALM, 0.85, 0.85, 1), 0.4);
  for (let f = 0; f < 4; f++) d = melt(d, limb(x, y, z, [4.2 + f * 0.42, 18.4 + f * 0.1, 4.3], [4.0 + f * 0.42, 19.9 + f * 0.1, 4.55], 0.27, 0.22), 0.1);
  d = melt(d, limb(x, y, z, [0.15, 26.4, -0.15], [0.22, 28.6, 0.1], 1.45, 1.22), 0.8);
  // sandals under the hem, the right heel lifted behind her
  d = melt(d, ball(x - 1.9, y - 0.5, z - 4.9, 0.95, 0.75, 1.9), 0.3);
  return melt(d, ball(x + 2.2, y - 0.8, z + 1.8, 0.95, 0.9, 2.4), 0.3);
}
/**
 * Neck and head by the classical canon: hairline, brow, foot of the nose and chin a third apart; nose 4 ft 6 in, mouth 3 ft, eye
 * 2 ft 6 in (National Park Service). The brow overhangs, the nose falls straight from the forehead, the jaw is broad; the hair
 * is parted in the middle, waves over the temples and the ears, and is tied behind.
 */
function head(x, y, z) {
  const a = 0.06, hx = (x - HEAD[0]) * Math.cos(a) - (z - HEAD[2]) * Math.sin(a), hy = y - HEAD[1], hz = (x - HEAD[0]) * Math.sin(a) + (z - HEAD[2]) * Math.cos(a), ax = Math.abs(hx);
  // skull and jaw
  let h = melt(ball(hx, hy - 0.55, hz - 0.0, 1.40, 1.92, 1.72), ball(hx, hy + 0.86, hz - 0.42, 1.18, 1.50, 1.22), 0.7);
  h = melt(h, ball(hx, hy + 1.98, hz - 1.22, 0.58, 0.40, 0.46), 0.5); // chin
  h = melt(h, ball(ax - 0.74, hy + 0.42, hz - 1.06, 0.50, 0.60, 0.44), 0.5); // cheeks
  // the eyes lie deep under a level brow
  h = carve(h, ball(ax - 0.60, hy - 0.10, hz - 1.86, 0.48, 0.30, 0.50), 0.24);
  h = melt(h, limb(ax, hy, hz, [0.10, 0.57, 1.68], [1.04, 0.60, 1.18], 0.20, 0.16), 0.16);
  h = melt(h, ball(ax - 0.60, hy - 0.10, hz - 1.30, 0.34, 0.20, 0.26), 0.04);
  h = melt(h, limb(ax, hy, hz, [0.30, 0.20, 1.52], [0.90, 0.18, 1.32], 0.075, 0.06), 0.05); // upper lid
  h = melt(h, limb(ax, hy, hz, [0.32, -0.08, 1.50], [0.86, -0.04, 1.33], 0.05, 0.04), 0.05); // lower lid
  // the nose
  h = melt(h, limb(hx, hy, hz, [0, 0.66, 1.62], [0, -0.66, 2.02], 0.17, 0.20), 0.14);
  h = melt(h, ball(ax - 0.17, hy + 0.70, hz - 1.80, 0.17, 0.15, 0.22), 0.09);
  // the mouth, closed and full, its corners a little down
  h = carve(h, limb(ax, hy, hz, [0, -1.24, 1.80], [0.46, -1.29, 1.58], 0.045, 0.03), 0.07);
  h = melt(h, limb(ax, hy, hz, [0, -1.13, 1.71], [0.45, -1.23, 1.52], 0.12, 0.055), 0.06);
  h = melt(h, limb(ax, hy, hz, [0, -1.41, 1.68], [0.32, -1.36, 1.54], 0.135, 0.06), 0.08);
  h = melt(h, limb(x, y, z, [0.18, 26.6, -0.1], [0.24, 29.7, 0.15], 1.26, 1.02), 0.4); // neck
  // hair: everything outside an arch over the forehead, in waves that run beside its edge
  const arch = 1.30 * Math.sqrt(Math.max(0, 1 - Math.max(0, (hy + 0.2) / 2.0) ** 1.7)), off = ax - arch, wave = 0.15 * pleat((off + 0.10 * Math.sin(hy * 4 + hz * 2)) / 0.44) + 0.05 * pleat((off + 0.2 * hz) / 0.17);
  const bulk = ball(hx, hy - 0.42, hz - 0.02, 1.74, 2.06, 1.96) - wave + 0.06, open = -off * 0.85 - 0.9 * Math.max(0, 0.55 - hz), under = -(hy + 0.95) - 0.35 * Math.max(0, -hz) * 1.0;
  h = melt(h, Math.max(bulk, open, under), 0.07);
  h = melt(h, limb(ax, hy, hz, [1.25, -0.55, 0.05], [0.55, -0.75, -1.7], 0.50, 0.55) - wave * 0.8, 0.2); // swept back over the ears
  return melt(h, ball(hx, hy + 0.55, hz + 2.05, 0.92, 0.95, 0.85) - 0.14 * pleat((hx + hy) / 0.4), 0.35); // the knot
}
/** The gilded flame, twisting as it rises. */
function flame(x, y, z) {
  const t = y / 3.75, r = 1.42 * Math.max(0, 1 - t) ** 0.62 * (0.62 + 0.62 * Math.min(1, t * 3.2)), a = Math.atan2(z, x) + t * 2.4;
  return Math.max((Math.hypot(x - 0.16 * Math.sin(t * 5), z - 0.12 * Math.cos(t * 4)) - r - 0.26 * r * pleat((a * 5) / (2 * Math.PI)) + 0.12) * 0.8, -y, y - 3.8);
}

export default function build(k) {
  const near = k.lod === 0;
  k.solid('fort', () => {
    const star = ccw(STAR.map(([x, z]) => { const c = Math.cos(-33 * Math.PI / 180), s = Math.sin(-33 * Math.PI / 180); return [x * c + z * s, -x * s + z * c]; })); // the map's metres into her frame
    k.use(FORT).walls(star, -5, 8.6, { rows: near ? 3 : 1 }); k.use({ sheet: 'limestone', tint: '#a99d88' });
    const rim = inset(star, -0.35), inner = inset(star, 1.1); k.walls(rim, 8.6, 9.3); k.cap(rim, 8.6, { down: true }); k.use(FORT).walls(star, 9.3, 10.2); k.cap(star, 10.2, { holes: [inner] });
    if (k.lod < 2) k.walls(inner.slice().reverse(), 9.1, 10.2);
    k.use({ sheet: 'concrete', tint: '#8f8a7c' }).cap(inner, 9.1);
  });
  k.solid('pedestal', () => {
    const block = (w0, y0, w1, y1, rows = 1) => { const a = rect(w0, w0), b = rect(w1, w1); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, n = near ? rows : 1; for (let r = 0; r < n; r++) { const at = (p, q, t) => [p[0] + (q[0] - p[0]) * t, y0 + (y1 - y0) * t, p[1] + (q[1] - p[1]) * t]; k.face([at(a[i], b[i], r / n), at(a[j], b[j], r / n), at(a[j], b[j], (r + 1) / n), at(a[i], b[i], (r + 1) / n)]); } } };
    const step = (w, y) => k.cap(rect(w, w), y);
    k.use({ sheet: 'concrete', tint: '#a59b87' }); block(44.7, 9, 40, 13.6); step(40, 13.6);
    k.use(GRANITE); for (let i = 0; i < (k.lod ? 1 : 4); i++) { const n = k.lod ? 1 : 4; block(27.5 - (i * 6) / n, 13.6 + (i * 4.4) / n, 27.5 - (i * 6) / n, 13.6 + ((i + 1) * 4.4) / n); step(27.5 - (i * 6) / n, 13.6 + ((i + 1) * 4.4) / n); }
    block(19.2, 18, 18.2, 25.2, 3); block(18.8, 25.2, 18.8, 26.1); step(18.8, 26.1); if (near) k.cap(rect(18.8, 18.8), 25.2, { down: true });
    // four equal fronts: a loggia of three openings behind square pillars between rough corners
    for (let s = 0; s < 4; s++) k.at([0, 0, 0], s * 90, () => {
      const y0 = 26.1, y1 = 44.6, w0 = 16.4, w1 = 15.1, half = (y) => (w0 + ((w1 - w0) * (y - y0)) / (y1 - y0)) / 2, z = 7.85, holes = k.lod > 1 ? [] : [[[-4.6, 29.6], [4.6, 29.6], [4.6, 39.2], [-4.6, 39.2]]];
      k.use(GRANITE).plate([[-half(y0), y0], [half(y0), y0], [half(y1), y1], [-half(y1), y1]], holes, 0.9, { origin: [0, 0, z - 0.2], back: false });
      if (!holes.length) return;
      k.use({ sheet: 'limestone', tint: '#8d816b' }).wall([-4.6, z - 2.6], [4.6, z - 2.6], 29.6, 39.2, near ? { rows: 6, cols: 9 } : {}); k.cap([[-4.6, z + 0.2], [4.6, z + 0.2], [4.6, z - 2.6], [-4.6, z - 2.6]], 29.6);
      for (const side of [1, -1]) k.wall([side * 4.6, side > 0 ? z - 2.6 : z], [side * 4.6, side > 0 ? z : z - 2.6], 29.6, 39.2);
      k.cap([[-4.6, z + 0.2], [4.6, z + 0.2], [4.6, z - 2.6], [-4.6, z - 2.6]], 39.2, { down: true });
      k.use(GRANITE); for (const x of [-1.65, 1.65]) { k.box(1.15, 9.6, 1.15, [x, 29.6, z - 0.6], { top: false }); if (near) k.box(1.6, 0.7, 1.6, [x, 38.5, z - 0.6], { bottom: true }), k.box(1.5, 0.6, 1.5, [x, 29.6, z - 0.6]); }
      if (near) { for (const y of [27, 40.4]) k.box(half(y) * 2 + 0.5, 0.55, 0.7, [0, y, z + 0.15], { bottom: true }); for (const side of [1, -1]) for (let y = 27.8; y < 40; y += 1.7) k.box(1.6, 1.5, 0.4, [side * (half(y) - 0.85), y, z + 0.32], { bottom: true }); }
    });
    k.use(GRANITE); for (const [w, a, b] of [[16.2, 44.6, 45.3], [17.3, 45.3, 46.2], [15.6, 46.2, FOOT]]) { k.walls(rect(w, w), a, b); k.cap(rect(w, w), a, { down: true }); k.cap(rect(w, w), b); }
    if (near) for (let s = 0; s < 4; s++) k.at([0, 0, 0], s * 90, () => { for (let i = 0; i < 9; i++) k.box(0.5, 0.9, 0.5, [-7.6 + i * 1.9, 46.2, 8.2]); k.box(17, 0.2, 0.3, [0, 47.1, 8.25], { bottom: true }); });
  });
  k.solid('statue', () => k.at([0, FOOT, 0], 0, () => {
    k.use(COPPER); place(k, shape('figure', figure, [-7.6, -0.2, -6.4], [8.0, 41.4, 7.2], 0.16, [30000, 4600, 800][k.lod])); place(k, shape('head', head, [-2.4, 26.7, -3.4], [2.8, 33.9, 3.6], 0.07, [14000, 1400, 180][k.lod]));
    // the tablet: JULY IV MDCCLXXVI
    const n = unit([0.5, 0.14, 0.86]), up = unit([0.12, 0.96, -0.22]), a = [4.55, 18.3, 4.0], b = a.map((v, i) => v + up[i] * 7.19); k.use(COPPER).beam(a, b, 4.14, 0.61, { up: n, ends: true });
    if (near) for (const [t, w] of [[4.9, 2.2], [4.2, 0.9], [3.3, 2.9], [2.6, 1.7]]) { const r = unit([n[2], 0, -n[0]]), m = a.map((v, i) => v + up[i] * t + n[i] * 0.33); k.beam(m.map((v, i) => v - (r[i] * w) / 2), m.map((v, i) => v + (r[i] * w) / 2), 0.42, 0.09, { up: n }); }
    // diadem and rays, in a plane that rises towards her forehead
    const T = 50 * Math.PI / 180, C = [HEAD[0], HEAD[1] + 1.25, HEAD[2] - 0.35], dir = (p) => [Math.sin(p), Math.cos(p) * Math.sin(T), Math.cos(p) * Math.cos(T)], up2 = [0, Math.cos(T), -Math.sin(T)], ring = (r, h, m) => Array.from({ length: m + 1 }, (_, i) => { const q = dir((-1.75 + (3.5 * i) / m)); return C.map((v, c) => v + q[c] * r + up2[c] * h); });
    const m = near ? 26 : 8; k.use(COPPER).sheet([ring(1.95, -0.5, m), ring(2.3, -0.35, m)]); k.sheet([ring(2.3, -0.35, m), ring(2.42, 0.45, m)]); k.sheet([ring(2.42, 0.45, m), ring(1.8, 0.62, m)]); k.sheet([ring(1.8, 0.62, m), ring(1.95, -0.5, m)]);
    if (k.lod < 2) { k.use({ sheet: 'panes', tint: '#ffe9bd', glow: 1.1, group: 1 }); const lo = ring(2.36, -0.12, m), hi = ring(2.425, 0.24, m); for (let i = 0; i < m; i += 1) { const q = (u, v, s) => u.map((c, j) => c + (v[j] - c) * s); k.face([q(lo[i], lo[i + 1], 0.2), q(lo[i], lo[i + 1], 0.8), q(hi[i], hi[i + 1], 0.8), q(hi[i], hi[i + 1], 0.2)]); } }
    k.use(COPPER); for (let i = 0; i < 7; i++) { const q = dir(((i - 3) * 26 * Math.PI) / 180), s = unit([q[1] * up2[2] - q[2] * up2[1], q[2] * up2[0] - q[0] * up2[2], q[0] * up2[1] - q[1] * up2[0]]), base = C.map((v, c) => v + q[c] * 2.2), tip = C.map((v, c) => v + q[c] * (5.0 + 0.25 * Math.cos(i - 3))), corner = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([u, w]) => base.map((v, c) => v + s[c] * u * 0.34 + up2[c] * w * 0.2)); for (let j = 0; j < 4; j++) k.face([corner[(j + 1) % 4], corner[j], tip]); }
    // the torch: a horn, a gallery with a railing, the flame
    const [tx, , tz] = HAND, sides = [24, 10, 6][k.lod]; k.use(COPPER).lathe([[0.1, 35.4], [0.42, 36.1], [0.5, 37.4], [0.62, 40.4], [1.0, 41.0], [1.9, 41.35], [2.05, 41.6]], { sides, cx: tx, cz: tz, hard: false }); k.lathe([[2.05, 41.6], [2.05, 41.8], [0.6, 41.8]], { sides, cx: tx, cz: tz });
    if (near) { for (const y of [42.3, 42.75]) k.tube(circle(1.95, 24, tx, tz).concat([[tx + 1.95, tz]]).map(([x, z]) => [x, y, z]), 0.045, { sides: 4 }); for (const [x, z] of circle(1.95, 20, tx, tz)) k.beam([x, 41.8, z], [x, 42.75, z], 0.06); }
    k.lathe([[0.9, 41.8], [0.8, 42.15], [1.35, 42.35]], { sides, cx: tx, cz: tz });
    k.use({ ...GOLD, lit: 0.9 }); k.at([tx, 42.3, tz], 0, () => place(k, shape('flame', flame, [-1.9, -0.2, -1.9], [1.9, 3.95, 1.9], 0.08, [2400, 500, 80][k.lod])));
  }));
  if (k.lod) return;
  // Light: white lamps on the points of the star, strong before her torch side, a third of it on the other, little behind,
  // so that her folds stand in light and shade; four close ones at her feet reach the face from below.
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * Math.PI, key = Math.cos(a - 0.62), way = 0.07 + 0.93 * Math.max(0, key) ** 2.2 + 0.12 * Math.max(0, -key) ** 2, x = -34 * Math.sin(a), z = 34 * Math.cos(a); k.lamp([x, 10.6, z], [x * 0.05, 74, z * 0.05], { angle: 14, power: 26 * way }); }
  for (const [x, z, power] of [[-9, 14, 4.2], [6, 15, 0.9]]) k.lamp([x, 18.6, z], [0.2, FOOT + 30, 1.5], { angle: 13, power });
  for (const [x, z, power] of [[-7.6, 7.6, 0.7], [7.6, 7.6, 0.12], [-7.6, -7.6, 0.24], [7.6, -7.6, 0.08]]) k.lamp([x, FOOT + 0.6, z], [x * 0.35, FOOT + 20, z * 0.35], { angle: 40, power, size: 1 }), k.lamp([x * 1.02, FOOT + 0.3, z * 1.02], [x * 0.5, FOOT + 3.5, z * 0.5], { angle: 70, power: power * 0.3, size: 1.2 });
  for (let s = 0; s < 4; s++) k.at([0, 0, 0], s * 90, () => { for (const x of [-3.2, 0, 3.2]) k.lamp([x, 30, 6.9], [x, 39, 5.6], { angle: 74, power: 0.16, size: 0.8 }); });
  for (const [x, z] of circle(26, 12)) k.lamp([x, 10.4, z], [x * 0.35, 38, z * 0.35], { angle: 36, power: 1.0 }); // the pedestal
  for (const [x, z] of circle(1.8, 6, HAND[0], HAND[2])) k.lamp([x, FOOT + 41.95, z], [HAND[0], FOOT + 45, HAND[2]], { angle: 62, power: 0.1, size: 0.3 });
  k.point([HAND[0], FOOT + 43.6, HAND[2] + 0.1], '#ffc766', { power: 0.7, size: 0.7 });
  for (const [x, z] of circle(62, 14)) k.point([x, 5, z], '#ffd2a0', { power: 0.9 }), k.lamp([x, 4.6, z], [x * 0.7, 3, z * 0.7], { angle: 70, power: 0.8 });
}
