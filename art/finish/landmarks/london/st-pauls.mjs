import { column, cornice, dome, portico, quarter, ring, turned, windows } from '../classical.mjs';
import { ccw, rect } from '../kit.mjs';
import { range } from '../span.mjs';

/**
 * St Paul's Cathedral, Christopher Wren 1710: 365 ft (111 m) to the cross, 518 ft long, 246 ft across the transepts, a west front of 177 ft
 * between towers of 221 ft (67 m), Portland stone, two orders of coupled columns; 32 columns round the drum, every fourth gap walled, a lead
 * dome on ribs (Wikipedia). Widths and heights of drum, gallery, dome and towers, and the bearing: the map's building parts.
 * x east along the nave from under the dome, z south.
 */
const LIT = [0.5, 0, 60], STONE = { sheet: 'limestone', tint: '#d6d1c4', lit: LIT }, SMOOTH = { sheet: 'plain', tint: '#d6d1c4', lit: LIT }, LEAD = { sheet: 'metal', tint: '#7d8a93', lit: 0.2, crown: 0.25 }, GOLD = { sheet: 'metal', tint: '#e6b445', metal: 1, rough: 0.8, crown: 0.9 }, GLASS = { sheet: 'lampglass', tint: '#262a2e' };
const BODY = ccw([[-70, -18.5], [-19, -18.5], [-19, -37.5], [19, -37.5], [19, -18.5], [58, -18.5], [58, -11.5], [66, -10], [71.5, -5], [73, 0], [71.5, 5], [66, 10], [58, 11.5], [58, 18.5], [19, 18.5], [19, 37.5], [-19, 37.5], [-19, 18.5], [-70, 18.5]]);

/** One of the two west towers: a square stage with its clock, two round ones of columns, a curved cap with a pineapple. */
function tower(k) {
  const near = k.lod === 0; k.use(STONE).prism(rect(13.4, 13.4), -2, 40, { roof: LEAD }); for (const y of [16.4, 33, 39]) k.use(SMOOTH).walls(rect(14.6, 14.6), y, y + 1.2).cap(rect(14.6, 14.6), y + 1.2).cap(rect(14.6, 14.6), y, { down: true });
  if (k.lod < 2) for (let i = 0; i < 4; i++) k.at([0, 0, 0], i * 90, () => { for (const x of [-5.6, -4, 4, 5.6]) for (const [a, b] of [[1.5, 16.4], [17.8, 33]]) k.use(SMOOTH).box(1.1, b - a, 0.6, [x, a, 6.8], { top: false }); for (const [y, h] of [[4, 8.5], [20, 8.5]]) windowed(k, 0, y, 3, h, 6.75); });
  turned(k, STONE, [[5.4, 40], [5.4, 42], [4.2, 42], [4.2, 51]], { sides: 24 }); ring(k, SMOOTH, 8, 5.2, 42, 50.4, 0.8, { pairs: 1.4 }); cornice(k, SMOOTH, 5.2, 50.4, 1.2, 0.8, 24); if (near) windows(k, 8, 4.2, 43, 1.7, 6, { turn: 0 });
  turned(k, STONE, [[4.3, 51.6], [4.3, 52.2], [3.2, 52.2], [3.2, 57.6]], { sides: 20 }); ring(k, SMOOTH, 8, 3.8, 52.2, 57, 0.5); cornice(k, SMOOTH, 3.8, 57, 0.8, 0.5, 20); turned(k, LEAD, [[3.5, 57.8], [3.3, 59.5], [2.2, 61], [1.6, 62.6], [1.5, 64], [0.7, 64.6]], { sides: 16, hard: false }); turned(k, GOLD, [[0.3, 64.4], [0.95, 65.4], [0.8, 66.4], [0.1, 67.3]], { sides: 8, hard: false });
}
/** A round-headed window with its frame on a wall at z. */
function windowed(k, x, y, w, h, z) { const m = k.lod ? 3 : 7, head = Array.from({ length: m + 1 }, (_, j) => [x + (w / 2) * Math.cos((j * Math.PI) / m), y + h - w / 2 + (w / 2) * Math.sin((j * Math.PI) / m), z]); k.use(GLASS).face([[x - w / 2, y, z], [x + w / 2, y, z], ...head]); if (!k.lod) { k.use(SMOOTH); for (const s of [-1, 1]) k.box(0.4, h + 0.6, 0.4, [x + s * (w / 2 + 0.25), y - 0.3, z]); k.box(w + 1.4, 0.45, 0.6, [x, y + h + 0.2, z], { bottom: true }); } }
export default function build(k) {
  const near = k.lod === 0;
  k.solid('church', () => {
    k.use(STONE).prism(BODY, -2, 33.5, { roof: LEAD }); const grown = (d) => BODY.map(([x, z]) => [x + Math.sign(x) * d, z + Math.sign(z) * d]); if (k.lod < 2) for (const [y, h, d] of [[-1.5, 3, 0.7], [16.2, 1.4, 0.9], [30.6, 1.5, 1.2], [33.2, 1.5, 0.5]]) k.use(SMOOTH).walls(grown(d), y, y + h).cap(grown(d), y + h, { holes: y > 33 ? [grown(d - 0.6)] : [] }).cap(grown(d), y, { down: true });
    if (k.lod < 2) BODY.forEach((a, i) => { // coupled pilasters and a window in every bay, a niche with its pediment above
      const b = BODY[(i + 1) % BODY.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 7) return; const n = Math.max(1, Math.round(l / 9)), w = l / n;
      k.at([(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2], (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, () => { for (let q = 0; q <= n; q++) for (const s of q === 0 ? [0.9, 2.3] : q === n ? [-2.3, -0.9] : [-1.6, 1.6]) for (const [y0, y1] of [[1.5, 16.2], [17.6, 30.6]]) k.use(SMOOTH).box(1.05, y1 - y0, 0.5, [-l / 2 + q * w + s, y0, 0.2], { top: false }); for (let q = 0; q < n; q++) { const x = -l / 2 + (q + 0.5) * w; windowed(k, x, 4.4, 3.1, 8.6, 0.06); if (near) { windowed(k, x, 20.2, 1.9, 5.4, 0.06); k.use(SMOOTH).box(4.2, 0.4, 1, [x, 19, 0.4], { bottom: true }); } } });
    });
    for (const [L, W, x] of [[52, 15, -45], [40, 15, 40]]) k.use(LEAD).taper(rect(L, W, 0, x, 0), 33.5, rect(L, 0.4, 0, x, 0), 38.5); k.taper(rect(14, 72), 33.5, rect(0.4, 72), 38.5);
  });
  // The west front: a double temple between two towers, on its flight of steps.
  k.solid('front', () => k.at([-70, 0, 0], 90, () => {
    k.use(STONE).prism(rect(28, 13, 0, 0, 3), -2, 33.5, { roof: LEAD }); for (let i = 0; i < (k.lod ? 1 : 7); i++) k.use(STONE).box(34 + i * 1.4, k.lod ? 3.4 : 0.55, 7 + i * 1.6, [0, k.lod ? -1.6 : 1.6 - i * 0.55 - 0.3, 15.5]);
    k.at([0, 0, 9.5], 0, () => { portico(k, SMOOTH, { n: 2, w: 27, y0: 1.8, h: 13.2, d: 1.5, deep: 5.6, rise: 0.2, roof: LEAD, beam: 1.5 }); if (k.lod < 2) for (const x of [-9.4, -7.5, -3.6, -1.75, 1.75, 3.6, 7.5, 9.4, -12.4, 12.4]) column(k, SMOOTH, x, 4.4, 1.8, 15, 1.5); portico(k, SMOOTH, { n: 2, w: 21, y0: 17.6, h: 11.6, d: 1.3, deep: 5, rise: 6.4, roof: LEAD, beam: 1.4 }); if (k.lod < 2) for (const x of [-7.6, -3.7, -2, 2, 3.7, 7.6]) column(k, SMOOTH, x, 4, 17.6, 29.2, 1.3); windowed(k, 0, 2, 4, 9.5, 0.1); for (const x of [-7.5, 7.5]) windowed(k, x, 2, 2.6, 7.5, 0.1); });
  }));
  for (const s of [-1, 1]) k.solid(`tower${s}`, () => k.at([-77.4, 0, s * 20.6], 0, () => tower(k)));
  // the porches of the transepts, half round
  for (const s of [-1, 1]) k.solid(`porch${s}`, () => k.at([0, 0, s * 37.5], s > 0 ? 0 : 180, () => { if (k.lod < 2) { for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6 - 0.5) * Math.PI; column(k, SMOOTH, 7.4 * Math.sin(a), 7.4 * Math.cos(a), 1, 13.4, 1.3); } } k.use(SMOOTH).lathe([[8.4, 13.4], [8.4, 15.2], [0.2, 15.6]], { sides: k.lod ? 8 : 24 }); k.use(STONE).lathe([[9.6, -2], [9.6, 1], [0.2, 1]], { sides: k.lod ? 8 : 24 }); }));
  k.solid('drum', () => {
    turned(k, STONE, [[20.4, 32], [20.4, 41]]); cornice(k, SMOOTH, 20.4, 40.2, 1.2, 0.8); turned(k, STONE, [[16.6, 41], [16.6, 53]]); if (near) for (let i = 0; i < 8; i++) k.at([0, 0, 0], i * 45, () => k.use(STONE).box(3.0, 11, 2.6, [0, 41.4, 18.4], { top: false })); ring(k, SMOOTH, 32, 19.6, 41.4, 52, 1.05); windows(k, 24, 16.6, 43, 2.0, 6.8, { frame: SMOOTH }); cornice(k, SMOOTH, 19.9, 52, 1.6, 0.9);
    turned(k, SMOOTH, [[20.4, 53.6], [20.4, 55], [19.9, 55], [19.9, 53.6]]); k.use(LEAD).lathe([[20, 53.7], [16.2, 53.9]], { sides: 32 }); turned(k, STONE, [[16.4, 53.6], [16.4, 63]]); windows(k, 32, 16.4, 56, 1.5, 3.6, { frame: SMOOTH, arched: false }); cornice(k, SMOOTH, 16.4, 62.4, 1.6, 0.9);
  });
  k.solid('dome', () => {
    dome(k, LEAD, quarter(16.1, 64, 4.4, 84.5, k.lod ? 7 : 12, 0.94), { ribs: 32, wide: 0.75, proud: 0.32 }); turned(k, GOLD, [[4.7, 84.4], [4.7, 85.4]], { sides: 24 }); turned(k, STONE, [[4.2, 84.8], [4.2, 86.4], [2.6, 86.4], [2.6, 95]], { sides: 20 }); ring(k, SMOOTH, 4, 3.5, 86.6, 94.2, 0.75, { pairs: 1.3 }); cornice(k, SMOOTH, 3.4, 94.2, 0.9, 0.6, 20); turned(k, STONE, [[2.6, 95], [2.6, 98.4], [2.9, 98.8]], { sides: 16 }); turned(k, LEAD, [[2.7, 98.8], [2.2, 100.6], [0.9, 102], [0.6, 103.6]], { sides: 16, hard: false });
    turned(k, GOLD, [[0.3, 103.4], [0.95, 104.4], [0.95, 105.2], [0.3, 106.2]], { sides: 12, hard: false }); k.use(GOLD).box(0.35, 5, 0.35, [0, 106, 0]).box(0.35, 0.35, 2.8, [0, 108.6, 0], { bottom: true });
  });
  if (!near) return;
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * Math.PI; k.lamp([20.2 * Math.sin(a), 53.9, 20.2 * Math.cos(a)], [9 * Math.sin(a), 80, 9 * Math.cos(a)], { group: 1, angle: 44, power: 2.2 }); k.lamp([24 * Math.sin(a), 35, 24 * Math.cos(a)], [18 * Math.sin(a), 48, 18 * Math.cos(a)], { angle: 44, power: 1.6 }); }
  for (const z of range(-26, 26, 13)) k.lamp([-104, 1, z], [-80, 22, z * 0.8], { angle: 38, power: 5 });
}
