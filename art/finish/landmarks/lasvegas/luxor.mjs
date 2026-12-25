import { rect } from '../kit.mjs';
import { range } from '../span.mjs';

/**
 * Luxor, Las Vegas, Veldon Simpson, 1993: a pyramid of dark bronze glass, 350 ft (107 m) high over a square of 183 m, the Sky Beam of 39 xenon lamps out of its tip, the
 * strongest light on Earth when it was lit; before it a sphinx of 110 ft and an obelisk of 140 ft (Wikipedia). Outline and bearing: the map.
 * x east towards the Strip, z south.
 */
const TIP = 106.6, HALF = 91.6, SAND = { sheet: 'limestone', tint: '#d2b98c' }, BLUE = { sheet: 'plain', tint: '#2f5fa0' }, GOLD = { sheet: 'plain', tint: '#c89a3c' };
export default (k) => {
  const near = k.lod === 0, w = (y) => 2 * HALF * (1 - y / (TIP + 1.2)), cuts = [0, 34, 68, 96];
  k.solid('pyramid', () => {
    for (let i = 0; i + 1 < cuts.length; i++) k.use({ facade: 'curtain', tint: '#2b231c', seed: 20, storey: 3.4, bay: 3.05 }).taper(rect(w(cuts[i]), w(cuts[i])), cuts[i], rect(w(cuts[i + 1]), w(cuts[i + 1])), cuts[i + 1], { rows: near ? 3 : 1 });
    k.use({ sheet: 'lampglass', tint: '#3a332c', crown: 0.5 }).taper(rect(w(96), w(96)), 96, rect(0.6, 0.6), TIP); k.use({ sheet: 'steel', tint: '#4a4036' }); for (const a of [1, -1]) for (const b of [1, -1]) k.beam([a * HALF, 0, b * HALF], [a * 0.4, TIP, b * 0.4], 1.1, 1.1, { up: [a, 1, b] });
  });
  k.solid('sphinx', () => k.at([128, 0, 0], 0, () => { // it lies before the entrance and looks at the Strip
    const n = near ? 14 : 8; k.use(SAND).box(52, 13, 15, [-6, 0, 0]).box(26, 17.5, 13.4, [-16, 0, 0]); for (const s of [1, -1]) { k.box(30, 5.2, 4.6, [26, 0, s * 6]); k.box(16, 9, 5, [-20, 0, s * 9.4]); }
    if (k.lod > 1) return void k.box(9, 20, 10, [15, 12, 0]); k.box(9, 11, 11, [15, 8, 0]); k.lathe([[4.2, 17], [4.9, 21], [4.9, 26], [4, 30.5], [2, 32.6], [0.05, 33.4]], { sides: n, cx: 16, cz: 0, hard: false }); // the head, the striped cloth over it
    for (const s of [1, -1]) for (let i = 0; i < (near ? 6 : 3); i++) { const q = near ? 1 : 2; k.use(i % 2 ? GOLD : BLUE).box(4.6, 2.2 * q, 3.4, [13.4, 14 + i * 2.2 * q, s * (6.9 - i * 0.32 * q)], { bottom: true }); } for (let i = 0; i < (near ? 4 : 2); i++) k.use(i % 2 ? GOLD : BLUE).box(8.4 - i * 0.7, 1.7, 11 - i * 1.6, [13.6, 26.6 + i * 1.7, 0], { bottom: true });
  }));
  k.solid('obelisk', () => { k.use(SAND).box(7, 2.4, 7, [164, 0, 0]).taper(rect(4, 4, 0, 164, 0), 2.4, rect(2.7, 2.7, 0, 164, 0), 39).taper(rect(2.7, 2.7, 0, 164, 0), 39, rect(0.1, 0.1, 0, 164, 0), 42.7); });
  if (!near) return;
  k.point([0, TIP, 0], '#dfe9ff', { power: 3.4, size: 2.2, kind: 11 }); k.point([0, TIP + 0.6, 0], '#eef3ff', { power: 5, size: 1.4 });
  for (const a of [1, -1]) for (const b of [1, -1]) for (const t of range(0.02, 0.97, 0.034)) k.point([a * HALF * (1 - t), TIP * t + 0.8, b * HALF * (1 - t)], '#fff2dc', { power: 0.9, size: 0.34 });
  for (const s of [1, -1]) { k.lamp([158, 1, s * 20], [142, 22, 0], { angle: 34, power: 16, size: 1.4 }); k.lamp([120, 1, s * 34], [122, 10, 0], { angle: 40, power: 10, size: 1.4 }); k.lamp([170, 0.8, s * 6], [164, 24, 0], { angle: 26, power: 6 }); }
};
