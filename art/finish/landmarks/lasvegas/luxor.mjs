import { ball, face, limb, melt, place, pleat, shape } from '../figure.mjs';
import { rect } from '../kit.mjs';
import { range } from '../span.mjs';

/**
 * Luxor, Las Vegas, Veldon Simpson, 1993: a pyramid of dark bronze glass, 350 ft (107 m) high over a square of 183 m, the Sky Beam of 39 xenon lamps out of its tip, the
 * strongest light on Earth when it was lit; before it a sphinx of 110 ft, larger than the one at Giza, and an obelisk of 140 ft (Wikipedia). Outline and bearing: the map.
 * x east towards the Strip, z south.
 */
const TIP = 106.6, HALF = 91.6, SAND = { sheet: 'limestone', tint: '#d6bb8b' }, BLUE = { sheet: 'plain', tint: '#28559c' }, GOLD = { sheet: 'plain', tint: '#d8a63a' }, HEAD = 25.4, SIZE = 2.35;

/** The lion lies with its paws towards +z: rump, back, haunches, forelegs, four toes. */
function lion(x, y, z) {
  const ax = Math.abs(x); let d = melt(limb(x, y, z, [0, 8.4, -30], [0, 9.6, -2], 7.6, 7.2), ball(x, y - 12.5, z - 1.5, 6.6, 9.5, 5.6), 4);
  d = melt(d, ball(ax - 7.4, y - 6.2, z + 27, 4.2, 7.2, 9.4), 2.2); d = melt(d, ball(ax - 5.9, y - 8.6, z + 0.5, 3.3, 7.4, 4.8), 2);
  d = melt(d, limb(ax, y, z, [5.4, 2.7, -1], [5.4, 2.5, 26], 3.1, 2.7), 1.4); d = melt(d, ball(ax - 5.4, y - 2.1, z - 27.5, 3.3, 2.6, 4) - 0.35 * pleat((ax - 5.4) / 1.65 + 0.5), 0.8);
  return Math.max(melt(d, limb(ax, y, z, [9.4, 1.7, -30], [10.2, 1.5, -14], 1.9, 1.7), 0.8), -y);
}
/** A king's face, chin 4.8 m below the brow: the canon of the Statue of Liberty's, with a straight beard. */
function king(x, y, z) {
  const hx = x / SIZE, hy = (y - HEAD) / SIZE, hz = z / SIZE - 0.4; let h = face(hx, hy, hz);
  h = melt(h, limb(hx, hy, hz, [0, 0.95, 1.5], [0, 1.75, 1.95], 0.16, 0.2), 0.1); // the cobra on its brow
  return melt(h, limb(hx, hy, hz, [0, -2.1, 1.35], [0, -3.7, 1.6], 0.3, 0.42) - 0.03 * pleat(hy / 0.3), 0.05) * SIZE;
}
/** The cloth over head and shoulders, in level stripes: half its outline at a height, from the edge of the face round to the back. */
const cloth = (y) => { const t = Math.min(1, Math.max(0, (30.6 - y) / 13)), w = 4.5 + 4.6 * Math.sin(t * 1.9), top = y > 30.6 ? Math.sqrt(Math.max(0.0004, 1 - ((y - 30.6) / 3.1) ** 2)) : 1; return y > 29.4 ? [[0, 4.7], [2.4, 4.3], [4, 2.7], [4.6, 0.4], [4.1, -2.4], [2.5, -4.3], [0, -4.9]].map((p) => p.map((v) => v * top)) : [[3.05, 2.5], [w * 0.72, 2.3], [w, 1], [w * 0.98, -0.9], [w * 0.8, -3.3], [w * 0.46, -4.9], [0, -5.4]]; };
function sphinx(k) {
  const near = k.lod === 0; k.use(SAND); place(k, shape('lion', lion, [-13, -0.5, -40], [13, 24, 33], 0.62, [9000, 1500, 260][k.lod]));
  const mask = shape('king', king, [-4, 14, -4], [4, 31, 8.4], 0.17, [12000, 1200, 160][k.lod]), of = (test) => { const I = []; for (let i = 0; i < mask.I.length; i += 3) { const [a, b, c] = [0, 1, 2].map((v) => (mask.P[mask.I[i] * 3 + v] + mask.P[mask.I[i + 1] * 3 + v] + mask.P[mask.I[i + 2] * 3 + v]) / 3); if (test(Math.abs(a) / SIZE, (b - HEAD) / SIZE, c / SIZE - 0.4)) I.push(...mask.I.slice(i, i + 3)); } return { ...mask, I }; };
  const eye = (x, y) => Math.hypot((x - 0.6) / 0.36, (y - 0.08) / 0.155), beard = (x, y) => y < -2.0 && x < 0.6, lips = (x, y, z) => x < 0.45 && y < -1.08 && y > -1.5 && z > 1.45, paint = near ? (x, y, z) => (beard(x, y) || (x < 0.4 && y > 0.85 && z > 1.2) ? 1 : z > 0.9 && eye(x, y) < 0.36 ? 2 : z > 0.9 && eye(x, y) < 0.8 ? 3 : z > 0.7 && eye(x, y) < 1.12 ? 2 : lips(x, y, z) ? 4 : 0) : (x, y) => (beard(x, y) ? 1 : 0);
  [SAND, BLUE, { sheet: 'plain', tint: '#191512' }, { sheet: 'plain', tint: '#efe6d4' }, { sheet: 'plain', tint: '#a9553c' }].forEach((s, i) => { const m = of((x, y, z) => paint(x, y, z) === i); if (m.I.length) { k.use(s); place(k, m); } });
  const high = [...range(17, 29.41, near ? 0.775 : 1.55), 30.6, 31.6, 32.5, 33.2, 33.65]; if (k.lod > 1) high.splice(0, high.length, 17, 21, 26, 29.4, 32, 33.65);
  for (let i = 0; i + 1 < high.length; i++) { const row = (y, form) => { const h = cloth(form); return [...h.map(([x, z]) => [-x, y, z]), ...h.slice(0, -1).reverse().map(([x, z]) => [x, y, z])]; }, f = (y) => (high[i] < 29.39 ? Math.min(y, 29.39) : Math.max(y, 29.41)); k.use(i % 2 ? GOLD : BLUE).sheet([row(high[i], f(high[i])), row(high[i + 1], f(high[i + 1]))]); }
  const chest = (x, y) => 1.75 + 5.6 * Math.sqrt(Math.max(0, 1 - ((y - 12.5) / 9.5) ** 2 - (x / 6.6) ** 2)); // its two ends fall over the chest
  for (const s of [1, -1]) for (let i = 0; i < (near ? 12 : 4); i++) { const q = near ? 1 : 3, y = 19.4 - (i + 1) * 0.86 * q; k.use(i % 2 ? GOLD : BLUE).box(3.3, 0.86 * q, 2.6, [s * (4.8 - i * 0.12 * q), y, chest(3.6, y + 0.4) - 0.9], { bottom: true }); }
  if (k.lod < 2) for (let i = 0; i < 3; i++) k.use([GOLD, BLUE, GOLD][i]).box(6.2, 0.7, 0.7, [0, 16.2 - i * 0.7, 6.6 + i * 0.14], { bottom: true });
}
export default (k) => {
  const near = k.lod === 0, w = (y) => 2 * HALF * (1 - y / (TIP + 1.2));
  k.solid('pyramid', () => {
    k.use({ facade: 'curtain', tint: '#2b231c', seed: 20, storey: 3.4, bay: 3.05, raised: true }); // one skin from the ground to the glass tip, its storeys counted to the point so that no trim shows
    for (let i = 0; i < 4; i++) for (let r = 0; r < (near ? 8 : 1); r++) { const [y0, y1] = near ? [r * 12.125, (r + 1) * 12.125] : [0, 97], a = rect(w(y0), w(y0)), b = rect(w(y1), w(y1)), j = (i + 1) % 4, at = ([x, z], y) => [x, y, z]; k.facet([at(a[i], y0), at(a[j], y0), at(b[j], y1), at(b[i], y1)], [0, 108.8], { middle: [0, 0, 0] }); }
    k.use({ sheet: 'lampglass', tint: '#3a332c', crown: 0.5 }).taper(rect(w(97), w(97)), 97, rect(0.6, 0.6), TIP); k.use({ sheet: 'steel', tint: '#4a4036' }); for (const a of [1, -1]) for (const b of [1, -1]) k.beam([a * HALF, 0, b * HALF], [a * 0.4, TIP, b * 0.4], 1.1, 1.1, { up: [a, 1, b] });
  });
  k.solid('sphinx', () => k.at([132, 0, 0], -90, () => sphinx(k))); // it lies before the entrance and looks at the Strip
  k.solid('obelisk', () => { k.use(SAND).box(7, 2.4, 7, [176, 0, 0]).taper(rect(4, 4, 0, 176, 0), 2.4, rect(2.7, 2.7, 0, 176, 0), 39).taper(rect(2.7, 2.7, 0, 176, 0), 39, rect(0.1, 0.1, 0, 176, 0), 42.7); });
  if (!near) return;
  k.point([0, TIP, 0], '#dfe9ff', { power: 3.4, size: 2.2, kind: 11 }); k.point([0, TIP + 0.6, 0], '#eef3ff', { power: 5, size: 1.4 });
  for (const a of [1, -1]) for (const b of [1, -1]) for (const t of range(0.02, 0.97, 0.034)) k.point([a * HALF * (1 - t), TIP * t + 0.8, b * HALF * (1 - t)], '#fff2dc', { power: 0.9, size: 0.34 });
  for (const s of [1, -1]) { k.lamp([166, 1, s * 20], [138, 25, 0], { angle: 30, power: 17, size: 1.4 }); k.lamp([122, 1, s * 34], [116, 12, 0], { angle: 40, power: 10, size: 1.4 }); k.lamp([182, 0.8, s * 6], [176, 24, 0], { angle: 26, power: 6 }); }
};
