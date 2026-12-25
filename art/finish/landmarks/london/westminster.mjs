import { ccw, circle, rect } from '../kit.mjs';
import { box } from '../measure.mjs';
import { pointed, range } from '../span.mjs';
import { PARTS } from './westminster-plan.mjs';

/**
 * The Palace of Westminster, Charles Barry and A. W. N. Pugin, 1840 to 1876: Perpendicular Gothic in honey-coloured Anston limestone,
 * 266 m of river front, roofs of cast-iron tiles. Elizabeth Tower 316 ft (96.3 m), 40 ft square, dials of 23 ft (6.9 m) 180 ft over
 * the ground, hands of 14 and 9 ft; Victoria Tower 323 ft (98.5 m), 75 ft square; Central Tower 300 ft (91.4 m), an octagon
 * (Wikipedia; parliament.uk). Plan and height of every range: the map (westminster-plan.mjs). x to the river, z south.
 */
const HONEY = '#cbb285', GLOW = [0.5, 2, 34], WALL = { facade: 'gothic', tint: HONEY, seed: 33, bay: 4.0, storey: 5.6, lit: GLOW }, STONE = { sheet: 'limestone', tint: HONEY, lit: GLOW }, IRON = { sheet: 'metal', tint: '#5c5a54', lit: 0.05 }, DARK = { sheet: 'lampglass', tint: '#22262a' }, GOLD = { sheet: 'metal', tint: '#dba83c', metal: 1, rough: 0.9, crown: 0.8 }, BLUE = { sheet: 'plain', tint: '#1b2440' };

const within = (r, x, z) => { let odd = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd; return odd; };
/** A spike on a parapet: a shaft and its little spire. */
function pinnacle(k, x, z, y, h, w = 0.7) { const s = rect(w, w, 0, x, z); if (!k.lod) k.walls(s, y, y + h * 0.4); k.taper(rect(w * 1.15, w * 1.15, 0, x, z), y + (k.lod ? 0 : h * 0.4), rect(0.06, 0.06, 0, x, z), y + h); }
/** An eight-sided turret with a string course, a crown of panels and a spire. */
function turret(k, x, z, r, y0, y1, top, tint = STONE) {
  const n = k.lod > 1 ? 4 : 8, o = (q) => circle(q, n, x, z); k.use(tint).walls(o(r), y0, y1); if (k.lod > 1) return void k.taper(o(r), y1, o(0.08), top);
  for (const y of range(y0, y1, k.lod ? 14 : 5.6).slice(1)) k.walls(o(r + 0.22), y - 0.45, y).cap(o(r + 0.22), y).cap(o(r + 0.22), y - 0.45, { down: true });
  if (!k.lod) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * 2 * Math.PI, d = r * Math.cos(Math.PI / 8); k.at([x + d * Math.cos(a), 0, z - d * Math.sin(a)], -90 - (a * 180) / Math.PI, () => k.use(DARK).face(pointed(0, r * 0.34, y1 - 4.6, y1 - 1.1, { steps: 3 }).map(([u, v]) => [u, v, 0.05]))); }
  k.use(tint).taper(o(r * 0.9), y1, o(r * 0.16), y1 + (top - y1) * 0.82); k.use(GOLD).taper(o(r * 0.26), y1 + (top - y1) * 0.8, o(0.04), top);
}
/** A hipped roof of iron tiles over the box [long, wide, bearing, x, z]. */
function roof(k, [L, W, b, x, z], y, rise) { k.use(IRON); k.at([x, 0, z], b - 90, () => { const e = rect(L - 1.2, W - 1.2), r = rect(Math.max(0.5, L - W * 0.9), 0.35); k.taper(e, y, r, y + rise); if (k.lod < 2) k.cap(r, y + rise); }); }

export default function build(k) {
  const boxes = PARTS.map(([, , r]) => box([...r, r[0]])), high = (x, z, y, own) => PARTS.some(([y0, y1, r], i) => i !== own && y1 >= y && y0 < y - 3 && within(r, x, z)), hall = PARTS.findIndex(([, , r], i) => boxes[i][0] > 70 && r.every(([x]) => x < -26));
  PARTS.forEach(([y0, y1, plan], i) => {
    if (k.lod > 1 && (y1 < 20 || boxes[i][0] * boxes[i][1] < 90)) return;
    if (i === hall) return;
    const ring = ccw(plan), tall = y1 >= 33;
    k.solid(`range${i}`, () => {
      const lo = y0 ? y0 : -2; k.use(WALL);
      ring.forEach((a, j) => { const b = ring[(j + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), o = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], m = [0.2, 0.5, 0.8].map((t) => [a[0] + (b[0] - a[0]) * t - o[0] * 0.8, a[1] + (b[1] - a[1]) * t - o[1] * 0.8]); if (l < 0.3 || m.every(([x, z]) => high(x, z, y1 - 0.5, i))) return; k.use(WALL).wall(a, b, lo, y1); });
      k.use(IRON).cap(ring, y1 - 0.02);
    });
    const [L, W] = boxes[i], full = Math.abs(ring.reduce((s, p, j) => { const q = ring[(j + 1) % ring.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2 / (L * W);
    if (full > 0.8 && W > 4 && y1 > 21) roof(k, boxes[i], y1, tall ? W * 1.05 : Math.min(6.5, W * 0.55));
    if (k.lod > 1 || y1 < 21) return;
    // a pinnacle on every buttress of a wall that stands free, turrets on the corners of the pavilions
    k.use(STONE);
    if (tall) { for (const [x, z] of ring) turret(k, x * 1, z * 1, 1.15, y1 - 9, y1 + 1.5, y1 + 6.5); return; }
    ring.forEach((a, j) => { const b = ring[(j + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 5) return; const n = Math.max(1, Math.round(l / (k.lod ? 8 : 4))), o = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; for (let q = 0; q < n; q++) { const t = (q + 0.5 * (q > 0 ? 0 : 0)) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; if (!high(x - o[0] * 0.9, z - o[1] * 0.9, y1 - 0.5, i)) pinnacle(k, x + o[0] * 0.2, z + o[1] * 0.2, y1 - 0.4, 4.4); } });
  });
  // Westminster Hall, 1097 and 1399: low walls, the great roof, its north gable between two towers
  k.solid('hall', () => { const [L, W, b, x, z] = boxes[hall]; k.at([x, 0, z], b - 90, () => { k.use(STONE).walls(rect(L, W), -2, 15); const h = W / 2 + 0.4, l = L / 2; for (const s of [1, -1]) k.use({ sheet: 'metal', tint: '#6b6f70' }).face(s > 0 ? [[-l, 15, h], [l, 15, h], [l, 28, 0], [-l, 28, 0]] : [[l, 15, -h], [-l, 15, -h], [-l, 28, 0], [l, 28, 0]]); for (const s of [1, -1]) { k.use(STONE).face(s > 0 ? [[l, 15, W / 2], [l, 15, -W / 2], [l, 28, 0]] : [[-l, 15, -W / 2], [-l, 15, W / 2], [-l, 28, 0]]); if (k.lod < 2) k.at([s * l, 0, 0], s * -90, () => k.use(DARK).face(pointed(0, 9, 7, 21.5, { steps: 6 }).map(([u, v]) => [u, v, 0.06]))); } if (k.lod < 2) { k.use(STONE); for (const u of range(-l, l, 9.3)) for (const s of [1, -1]) k.box(1.2, 14.5, 2.6, [u, -1, s * (h + 0.6)]); turret(k, 0, 0, 1.5, 27, 33, 41, IRON); } }); });
  if (k.lod < 2) { turret(k, 3.7, -26.4, 3.2, 20, 36, 46.5); turret(k, 46.3, -61.6, 2.4, 20, 38, 47.5); }
  k.solid('victoria tower', () => k.at([-17.6, 0, 61], 0.2, () => {
    const W = 22.4, h = W / 2, t = { ...WALL, seed: 1, lit: [0.62, 8, 62] }, S = { ...STONE, lit: [0.62, 8, 62] };
    k.use({ ...t, bay: W / 3, storey: 8.2, raised: true }).walls(rect(W, W), 16.4, 82); k.use(S).walls(rect(W, W), -2, 16.4).cap(rect(W, W), 82);
    for (let s = 0; s < 4; s++) k.at([0, 0, 0], s * 90, () => { // the Sovereign's Entrance and its three brothers
      if (k.lod > 1) return; k.use(DARK).face(pointed(0, 9.4, -1, 14.6, { steps: k.lod ? 4 : 8 }).map(([u, v]) => [u, v, h + 0.07])); k.use(S); for (const y of [16.2, 40.6, 65.2, 81.6]) k.box(W + 0.9, 1.0, 0.9, [0, y, h + 0.1], { bottom: true }); for (const x of [-W / 6, W / 6]) k.box(1.0, 66, 0.7, [x, 16.4, h + 0.2]);
      if (!k.lod) for (const x of range(-h + 3, h - 3, 1.65)) { k.box(0.5, 2.6, 0.4, [x, 82, h - 0.1]); } for (const x of [-W / 6, W / 6]) pinnacle(k, x, h, 82, 6.5, 1);
    });
    k.use(IRON).taper(rect(W - 3, W - 3), 82, rect(5, 5), 90.5); k.cap(rect(5, 5), 90.5); k.use({ sheet: 'steel', tint: '#e4e2da' }).lathe([[0.22, 90], [0.1, 120.4]], { sides: 5 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) turret(k, x * (h - 0.2), z * (h - 0.2), 2.9, -2, 86, 98.5, S);
  }));
  k.solid('central tower', () => k.at([11.5, 0, -61.7], 0, () => {
    const o = (r, y) => circle(r / Math.cos(Math.PI / 8), 8).map(([x, z]) => { const a = Math.PI / 8, c = Math.cos(a), s = Math.sin(a); return [x * c - z * s, x * s + z * c]; }), t = { ...STONE, lit: [0.5, 24, 50] };
    k.use({ ...WALL, seed: 48, bay: 7.5, storey: 11, raised: true, lit: [0.5, 24, 50] }).walls(o(9), 24, 46); k.use(t).cap(o(9), 46); k.taper(o(8.6), 46, o(5), 51.5); k.use({ ...WALL, seed: 48, bay: 4, storey: 8, raised: true, lit: [0.5, 24, 50] }).walls(o(4.8), 50, 59); k.use(t).taper(o(5.1), 59, o(0.12), 91.4);
    if (k.lod < 2) for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI; pinnacle(k, 9.4 * Math.cos(a), 9.4 * Math.sin(a), 44, 12, 1.5); pinnacle(k, 5.2 * Math.cos(a), 5.2 * Math.sin(a), 58, 7.5, 0.8); }
  }));
  if (k.lod) return;
  // Lamps on the terrace wash the river front; its wall is too long for a beam each.
  k.point([-17.6, 99, 61], '#ff2a12', { power: 0.7, kind: 1 }); k.point([11.5, 92, -61.7], '#ff2a12', { power: 0.5, kind: 1 });
  for (const z of range(-190, 66, 11)) k.point([62, 5.5, z], '#ffe2a6', { power: 0.8, size: 0.3 });
}
