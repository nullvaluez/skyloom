import { column, cornice, dome, portico, quarter, ring, turned, windows } from '../classical.mjs';
import { ccw, rect } from '../kit.mjs';

/**
 * Three domes of Paris. Plans and heights of the parts and the bearings: the map; the rest as named.
 * Invalides: Jules Hardouin-Mansart 1706, 107 m to the cross, the dome gilded in twelve ribs and trophies (Wikipedia).
 * Pantheon: Jacques-Germain Soufflot 1790, 83 m, a portico of 22 Corinthian columns, 32 round the drum (Wikipedia).
 * Sacre-Coeur: Paul Abadie 1914, 83 m, travertine that whitens in the rain, a bell tower of 84 m behind (Wikipedia).
 */
const STONE = { sheet: 'limestone', tint: '#d3c7ae', lit: [0.42, 0, 70] }, SMOOTH = { sheet: 'plain', tint: '#d3c7ae', lit: [0.42, 0, 70] }, LEAD = { sheet: 'metal', tint: '#7f8a92', lit: 0.12 }, GOLD = { sheet: 'metal', tint: '#eeb23c', metal: 1.1, rough: 0.8, crown: 0.75 }, DULL = { sheet: 'metal', tint: '#b99548', metal: 0.8, rough: 1.1, crown: 0.6 };

function invalides(k) {
  const near = k.lod === 0;
  k.solid('church', () => {
    k.use(STONE).prism(rect(54, 54), -2, 27, { roof: LEAD }); for (const y of [13.2, 26.2]) k.use(SMOOTH).walls(rect(55.6, 55.6), y, y + 1.1).cap(rect(55.6, 55.6), y + 1.1).cap(rect(55.6, 55.6), y, { down: true });
    k.use(STONE).prism(rect(42, 42), 27, 35.5, { roof: LEAD });
    if (k.lod < 2) for (let i = 0; i < 4; i++) k.at([0, 0, 0], i * 90, () => { for (const x of [-24, -18.5, 18.5, 24]) for (const [a, b] of [[1.5, 13.2], [14.3, 26.2]]) column(k, SMOOTH, x, 27.6, a, b, 1.3); for (const x of [-13, 13, -21, 21]) for (const y of [4, 16.5]) { k.use({ sheet: 'lampglass', tint: '#24282c' }).face([[x - 1.2, y, 27.06], [x + 1.2, y, 27.06], [x + 1.2, y + 5.4, 27.06], [x - 1.2, y + 5.4, 27.06]]); } });
    k.at([0, 0, 27], 0, () => { for (const [y0, h] of [[1.5, 11.7], [14.3, 11.9]]) if (k.lod < 2) for (const x of [-9, -5.4, 5.4, 9]) column(k, SMOOTH, x, 3.4, y0, y0 + h, 1.4); k.use(SMOOTH).box(22, 1.1, 5, [0, 13.2, 1.9], { bottom: true }); k.box(22, 1.1, 5, [0, 26.2, 1.9], { bottom: true }); });
    k.at([0, 27.3, 27], 0, () => portico(k, SMOOTH, { n: 2, w: 20, y0: -1, h: 0.2, d: 1.4, deep: 4.4, rise: 4.4, roof: LEAD, beam: 0.6 }));
  });
  k.solid('drum', () => {
    turned(k, STONE, [[15.6, 34], [15.6, 36.2], [13.4, 36.2], [13.4, 47]]); ring(k, SMOOTH, 20, 15.1, 36.2, 45.6, 1.15, { pairs: 2.1 }); cornice(k, SMOOTH, 13.6, 45.6, 1.6, 2.7); windows(k, 12, 13.4, 37.6, 2.3, 6.4, { frame: SMOOTH });
    turned(k, STONE, [[13.1, 47.2], [13.1, 53.6]]); windows(k, 12, 13.1, 48.2, 1.9, 3.8, { frame: SMOOTH }); cornice(k, SMOOTH, 13.1, 53.6, 1.1, 0.9);
    if (near) for (let i = 0; i < 12; i++) k.at([0, 0, 0], (i + 0.5) * 30, () => k.use(SMOOTH).plate([[0, 0], [2.2, 0], [1.6, 2.4], [0.4, 4.6], [0, 6]], [], 1.5, { origin: [0, 47.2, 13], right: [0, 0, 1] }));
  });
  k.solid('dome', () => {
    const shape = quarter(13.4, 54.7, 4.2, 71.6, k.lod ? 6 : 11); dome(k, DULL, shape, { ribs: 12, rib: GOLD, wide: 1.5, proud: 0.28 });
    if (near) for (let i = 0; i < 12; i++) for (const [t, w, h] of [[0.18, 2.3, 4.4], [0.42, 1.9, 3.6], [0.64, 1.4, 2.6]]) { const j = Math.round(t * 11), [r, y] = shape[j], [r2, y2] = shape[j + 2]; k.at([0, 0, 0], i * 30, () => k.use(GOLD).face([[-w / 2, y, r + 0.12], [w / 2, y, r + 0.12], [w * 0.36, y + (y2 - y) * h / 3.4, r2 + 0.35], [-w * 0.36, y + (y2 - y) * h / 3.4, r2 + 0.35]])); }
    turned(k, GOLD, [[4.4, 71.6], [4.4, 73], [3.1, 73], [3.1, 80], [3.7, 80.4], [3.7, 81.2]], { sides: 16 }); ring(k, GOLD, 4, 3.6, 73, 80, 0.8, { pairs: 1.2 }); turned(k, GOLD, [[3.0, 81.2], [2.3, 84.6], [1.4, 86.4], [1.0, 91], [0.35, 103], [0.12, 104.4]], { sides: 12 });
    k.use(GOLD).box(0.3, 3.4, 0.3, [0, 103.8, 0]).box(1.5, 0.3, 0.3, [0, 105.6, 0]);
  });
}
function pantheon(k) {
  const near = k.lod === 0, body = ccw([[-49, -14], [-16, -14], [-16, -37], [16, -37], [16, -14], [45, -14], [45, 14], [16, 14], [16, 37], [-16, 37], [-16, 14], [-49, 14]]);
  k.solid('church', () => {
    k.use(STONE).prism(body, -2, 24.5, { roof: LEAD }); k.use(SMOOTH); const rim = body.map(([x, z]) => [x + Math.sign(x) * 0.9, z + Math.sign(z) * 0.9]); k.walls(rim, 23, 24.5).cap(rim, 24.5, { holes: [body] }).cap(rim, 23, { down: true });
    for (const [w, d, x, z] of [[92, 14, -2, 0], [18, 70, 0, 0]]) k.use(LEAD).prism(rect(w, d, 0, x, z), 24.5, 28.5); k.use(STONE).prism(rect(35, 35), 24.5, 34.5, { roof: LEAD });
  });
  // the temple front looks west, six columns wide and three rows deep
  k.solid('portico', () => k.at([-49, 0, 0], 90, () => { portico(k, SMOOTH, { n: 6, w: 34, y0: 1.6, h: 19.4, d: 2, deep: 17, rise: 7.5, roof: LEAD }); k.use(STONE).box(38, 3.6, 21, [0, -2, 9.5]); if (k.lod < 2) for (const z of [9.6, 4]) for (const x of z > 5 ? [-15.6, -9.2, -3.1, 3.1, 9.2, 15.6] : [-15.6, 15.6]) column(k, SMOOTH, x, z, 1.6, 21, 2); if (near) for (let i = 0; i < 6; i++) k.use(STONE).box(38 + i * 0.6, 1.6 - i * 0.27, 0.7, [0, 0, 20.2 + i * 0.6]); }));
  k.solid('drum', () => {
    turned(k, STONE, [[17.4, 34], [17.4, 37], [12.8, 37], [12.8, 48.5]]); ring(k, SMOOTH, 32, 16.2, 37, 47.6, 1.1); cornice(k, SMOOTH, 16.4, 47.6, 1.9, 1.1); turned(k, STONE, [[17.2, 49.5], [17.2, 50.7], [16.8, 50.7], [16.8, 49.5]]); k.use(LEAD).lathe([[17.4, 49.5], [12.4, 49.6]], { sides: 32 });
    windows(k, 16, 12.8, 38.4, 2.2, 6.6); turned(k, STONE, [[12.4, 49.5], [12.4, 59.4]]); windows(k, 16, 12.4, 51.6, 2.1, 5.6, { frame: SMOOTH }); cornice(k, SMOOTH, 12.4, 59.4, 1.1, 0.9);
  });
  k.solid('dome', () => { dome(k, LEAD, quarter(12.3, 60.5, 3.3, 74.5, k.lod ? 6 : 10), { ribs: 16, wide: 0.7, proud: 0.2 }); turned(k, SMOOTH, [[3.6, 74.5], [3.6, 75.4], [2.2, 75.4], [2.2, 79.4], [2.8, 79.8], [2.8, 80.2]], { sides: 16 }); ring(k, SMOOTH, 8, 2.6, 75.4, 79.4, 0.45); turned(k, LEAD, [[2.5, 80.2], [1.5, 81.6], [0.3, 82.3]], { sides: 12 }); k.use({ sheet: 'steel', tint: '#c8a24a', crown: 0.6 }).box(0.25, 3, 0.25, [0, 82, 0]).box(1.3, 0.25, 0.25, [0, 83.8, 0]); });
}
function sacreCoeur(k) {
  const near = k.lod === 0, W = { sheet: 'limestone', tint: '#efeade', lit: [0.62, 0, 75] }, P = { sheet: 'plain', tint: '#efeade', lit: [0.62, 0, 75] }, SCALE = { sheet: 'limestone', tint: '#f1ede2', crown: 0.8 }, DARK = { sheet: 'lampglass', tint: '#2a2c2e' };
  /** An egg on a drum of arches, its lantern on top. */
  const egg = (r, y0, drum, y1, y2, n) => { turned(k, W, [[r + 0.5, y0], [r + 0.5, y0 + 1], [r, y0 + 1], [r, drum]], { sides: 32 }); windows(k, n, r, y0 + (drum - y0) * 0.24, (2 * Math.PI * r) / n * 0.5, (drum - y0) * 0.62, { glass: DARK }); ring(k, P, n, r + 0.25, y0 + 1, drum - 0.4, r * 0.075); cornice(k, P, r, drum - 0.4, r * 0.1, r * 0.09, 32);
    dome(k, SCALE, quarter(r * 0.98, drum + r * 0.05, r * 0.2, y1, k.lod ? 6 : 11, 0.78), { sides: 32, ribs: n, rib: P, wide: r * 0.05, proud: r * 0.012 }); turned(k, P, [[r * 0.26, y1 - 0.2], [r * 0.26, y1 + (y2 - y1) * 0.12], [r * 0.17, y1 + (y2 - y1) * 0.12], [r * 0.17, y1 + (y2 - y1) * 0.5], [r * 0.24, y1 + (y2 - y1) * 0.54], [r * 0.15, y1 + (y2 - y1) * 0.8], [0.12, y2 - 0.8]], { sides: 12 }); k.use(P).box(0.2, 1.8, 0.2, [0, y2 - 1.6, 0]).box(0.9, 0.2, 0.2, [0, y2 - 0.8, 0]); };
  // x east, z south, the front to the south; the map's metres from the middle of the great dome
  k.solid('church', () => {
    k.use(W).prism(rect(50, 21.5), -3, 26, { roof: SCALE }); k.prism(rect(21.5, 57), -3, 26, { roof: SCALE }); k.prism(rect(35.5, 34), -3, 16, { roof: SCALE }); k.prism(ccw([[-17.6, -14], [-17.6, -30], [-12, -42], [-4.4, -47.5], [4.4, -47.5], [12, -42], [17.6, -30], [17.6, -14]]), -3, 16.5, { roof: SCALE }); k.prism(ccw([[-10.4, -14], [-10.4, -33], [-5.4, -41.6], [5.4, -41.6], [10.4, -33], [10.4, -14]]), 16, 27, { roof: SCALE });
    for (const [w, d] of [[18, 57], [50, 18]]) { const along = w > d, L = (along ? w : d) / 2, g = 10.4; for (const s of [-1, 1]) { const q = along ? [[-L, 26, s * g], [L, 26, s * g], [L, 33, 0], [-L, 33, 0]] : [[s * g, 26, -L], [s * g, 26, L], [0, 33, L], [0, 33, -L]]; k.use(SCALE).face((along ? s > 0 : s < 0) ? q : q.slice().reverse()); const t = along ? [[s * L, 26, -g], [s * L, 26, g], [s * L, 33, 0]] : [[-g, 26, s * L], [g, 26, s * L], [0, 33, s * L]]; k.use(W).face((along ? s < 0 : s > 0) ? t : t.slice().reverse()); } }
    // the porch: three round arches, two riders of bronze on it
    k.at([0, 0, 28.5], 0, () => { const arch = (x, w, y) => [[x - w / 2, -2.9], [x + w / 2, -2.9], ...Array.from({ length: 9 }, (_, j) => [x + (w / 2) * Math.cos((j * Math.PI) / 8), y + (w / 2) * Math.sin((j * Math.PI) / 8)])]; k.use(W).plate([[-11, -3], [11, -3], [11, 13], [-11, 13]], k.lod > 1 ? [] : [arch(-6.6, 4.4, 6), arch(0, 5, 6), arch(6.6, 4.4, 6)], 1.4, { origin: [0, 0, 4.8], back: false }); k.use(DARK).wall([-11, 1.4], [11, 1.4], -3, 11); k.use(W).wall([11, 5.5], [11, 0], -3, 13).wall([-11, 0], [-11, 5.5], -3, 13).cap(rect(23, 7, 0, 0, 2.4), 13); if (k.lod < 2) { windows(k, 1, 0.1, 0, 0.1, 0.1); k.use(DARK).face([[-2.2, 15.5, 0.06], [2.2, 15.5, 0.06], [2.2, 21.5, 0.06], [0, 24, 0.06], [-2.2, 21.5, 0.06]]); for (const x of [-8.2, 8.2]) { k.use({ sheet: 'copper', tint: '#7fa893' }); k.box(1.1, 1.3, 3.2, [x, 14.9, 4], { bottom: true }); for (const [u, w] of [[-0.35, 2.8], [0.35, 2.8], [-0.35, 5.2], [0.35, 5.2]]) k.box(0.3, 1.9, 0.3, [x + u, 13, w]); k.box(0.7, 1.9, 0.6, [x, 16, 4]); k.box(0.45, 1.4, 1, [x, 15.8, 5.6]); k.box(0.12, 3.4, 0.12, [x + 0.5, 16.4, 4]); } } });
    if (k.lod < 2) for (const s of [-1, 1]) for (const z of [-22, 22]) k.use(DARK).face(s > 0 ? [[10.81, 6, z + 1.4], [10.81, 6, z - 1.4], [10.81, 20, z - 1.4], [10.81, 20, z + 1.4]] : [[-10.81, 6, z - 1.4], [-10.81, 6, z + 1.4], [-10.81, 20, z + 1.4], [-10.81, 20, z - 1.4]]);
  });
  k.solid('great dome', () => { k.use(W).prism(rect(22.5, 22.5), 26, 34.5, { roof: P }); egg(10.2, 34, 50.5, 73, 83, 16); });
  for (const [x, z] of [[12.9, -15], [14.3, 12.8], [-12.7, 14.6], [-15.6, -12.7]]) k.solid('small dome', () => k.at([x, 0, z], 0, () => { k.use(W).prism(rect(11.4, 11.4, -4.6), -3, 24.5, { roof: P }); egg(5.1, 24, 33, 43.6, 48.5, 10); }));
  k.solid('campanile', () => k.at([-4.2, 0, -54.6], 0, () => {
    k.use(W).prism(rect(12.9, 12.9, -4.6), -3, 62, { roof: P }); k.use(P); for (const y of [27, 41, 61]) k.walls(rect(14.2, 14.2, -4.6), y, y + 1.3).cap(rect(14.2, 14.2, -4.6), y + 1.3).cap(rect(14.2, 14.2, -4.6), y, { down: true });
    if (k.lod < 2) for (let i = 0; i < 4; i++) k.at([0, 0, 0], -4.6 + i * 90, () => { for (const x of [-3.4, 0, 3.4]) k.use(DARK).face([[x - 1.05, 44.5, 6.5], [x + 1.05, 44.5, 6.5], [x + 1.05, 56, 6.5], [x, 57.6, 6.5], [x - 1.05, 56, 6.5]]); if (near) for (const x of [-5.2, -1.7, 1.7, 5.2]) k.use(P).box(0.7, 18, 0.7, [x, 43, 6.6]); });
    egg(5.2, 62.3, 70, 79, 84, 10);
  }));
}
const MAKE = { invalides, pantheon, 'sacre-coeur': sacreCoeur };
export default function build(k, site) {
  MAKE[site.id](k);
  if (k.lod) return;
  const R = site.id === 'sacre-coeur' ? 40 : 46; for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * Math.PI; k.lamp([R * Math.sin(a), 1, R * Math.cos(a)], [0, site.height * 0.55, 0], { angle: 34, power: 9 }); }
  k.point([0, site.height + 0.6, 0], '#ff2a12', { power: 0.9, kind: 1 });
}
