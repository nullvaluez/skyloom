import { ccw, circle, rect } from '../kit.mjs';
import { along } from '../lattice.mjs';
import { laced, range } from '../span.mjs';

/**
 * Towers of San Francisco from short recipes, one function each; sites.js names them with make: 'towers'. Heights: Wikipedia's articles;
 * plans, bearings and the steps by height: the map's building parts (notes/sf.txt).
 */
const ROOF = { sheet: 'roof_membrane', tint: '#7b7e80' };

/** Transamerica Pyramid, William Pereira 1972: 853 ft (260 m), white quartz, 48 floors, two wings from the 29th floor for lifts and stairs, 212 ft of louvred aluminium at its point, a skirt of leaning struts at its foot. */
function transamerica(k) {
  const near = k.lod === 0, W = 53, w = (y) => W * (1 - y / 262), skin = { facade: 'huntington', tint: '#e9e4d8', seed: 26, storey: 3.95, bay: 2.9 }, WHITE = { sheet: 'concrete', tint: '#e9e4d8' };
  k.solid('body', () => { for (const [a, b] of k.lod > 1 ? [[14, 195]] : [[14, 74], [74, 134], [134, 195]]) k.use({ ...skin, raised: true }).taper(rect(w(a), w(a)), a, rect(w(b), w(b)), b, { rows: 1 }); k.use({ facade: 'curtain', tint: '#4c5254', seed: 7, storey: 6 }).walls(rect(w(0) - 7, w(0) - 7), -2, 14); k.use(WHITE).cap(rect(w(14), w(14)), 14, { down: true }); });
  if (k.lod < 2) k.solid('foot', () => { k.use(WHITE); for (let s = 0; s < 4; s++) k.at([0, 0, 0], s * 90, () => { const n = 5, h = W / 2 - 0.6; for (let i = 0; i < n; i++) { const c = -h + ((i + 0.5) * 2 * h) / n, d = h / n; for (const t of [-1, 1]) k.beam([c + t * d, 14, w(14) / 2 - 0.6], [c, -1, h], 1.1, 1.1); } }); });
  k.solid('wings', () => { k.use(WHITE).box(27.3, 110, 6.7, [0, 105, 0], { top: true }); if (near) for (const s of [-1, 1]) for (const x of [-11.5, 11.5]) k.use({ sheet: 'louvres', tint: '#c9c6bd' }).face(s > 0 ? [[x - 1, 110, 3.4], [x + 1, 110, 3.4], [x + 1, 213, 3.4], [x - 1, 213, 3.4]] : [[x + 1, 110, -3.4], [x - 1, 110, -3.4], [x - 1, 213, -3.4], [x + 1, 213, -3.4]]); });
  k.solid('point', () => { k.use({ sheet: 'louvres', tint: '#d5d6d4', crown: [0.75, 236, 40] }).taper(rect(w(195), w(195)), 195, rect(w(236), w(236)), 236, { rows: 1 }); k.use({ sheet: 'panes', tint: '#fff3d8', glow: 1.1, group: 1 }).taper(rect(w(236), w(236)), 236, rect(0.4, 0.4), 260); });
  if (near) k.point([0, 261, 0], '#ff2a12', { power: 1.2, kind: 1 });
}
/** Salesforce Tower, Cesar Pelli 2018: 1,070 ft (326 m), a rounded square that draws in to its head, shaded by ledges of pearl-white metal; its open crown glows. */
function salesforce(k) {
  const half = along([[0, 26.4], [90, 26.2], [150, 25.4], [200, 23.8], [240, 21.6], [275, 18.9], [300, 16.4], [326, 13.4]]), n = [32, 16, 8][k.lod], cuts = k.lod > 1 ? [-2, 150, 240, 326] : [-2, 45, 90, 125, 150, 175, 200, 220, 240, 258, 275, 288, 300, 313, 326];
  const ring = (y) => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), h = half(y), e = 0.5; return [h * Math.sign(c) * Math.abs(c) ** e, -h * Math.sign(s) * Math.abs(s) ** e]; });
  k.solid('body', () => { for (let i = 0; i + 1 < cuts.length; i++) { const [a, b] = [cuts[i], cuts[i + 1]]; k.use({ facade: 'citi', tint: '#e8ecee', seed: a >= 288 ? 7 : 44, storey: 4.4, bay: 3, raised: a > 0, ...(a >= 288 ? { crown: 0.55 } : {}) }).taper(ring(a), a, ring(b), b, { rows: 1 }); } k.use(ROOF).cap(ring(326), 322); });
  if (k.lod === 0) for (const y of range(294, 326, 4)) { k.use({ sheet: 'panes', tint: '#dfe9ff', glow: 0.5, group: 1 }); const o = ring(y).map(([x, z]) => [x * 0.985, z * 0.985]), q = ring(Math.min(326, y + 1.6)).map(([x, z]) => [x * 1.006, z * 1.006]); k.taper(o.map(([x, z]) => [x * 1.02, z * 1.02]), y, q.map(([x, z]) => [x * 1.02, z * 1.02]), Math.min(326, y + 1.6), { rows: 1 }); }
  if (k.lod === 0) k.point([0, 327.5, 0], '#ff2a12', { power: 1.2, kind: 1 });
}
/** Coit Tower, Arthur Brown and Henry Howard 1933: 210 ft (64 m) of fluted concrete on Telegraph Hill, arches at its head. */
function coit(k) {
  const near = k.lod === 0, C = { sheet: 'concrete', tint: '#e6e2d6', lit: [0.32, 8, 60] }, n = [24, 12, 8][k.lod], flute = (r) => circle(r, n * (near ? 2 : 1)).map(([x, z], i) => (near && i % 2 ? [x * 0.94, z * 0.94] : [x, z]));
  k.solid('base', () => { k.use(C).prism(circle(11, near ? 16 : 8), -3, 5.5, { roof: ROOF }); k.prism(rect(14, 14), 5.5, 9.5, { roof: ROOF }); });
  k.solid('shaft', () => { k.use(C).walls(flute(5.4), 5, 50); k.cap(flute(5.4), 50); k.use({ sheet: 'lampglass', tint: '#2a2c2e' }).walls(circle(3.9, 12), 50, 56); k.use(C); if (k.lod < 2) for (let i = 0; i < 12; i++) k.at([0, 0, 0], (i + 0.5) * 30, () => k.box(1.2, 6, 1.2, [0, 50, 4.5], { top: false })); k.prism(circle(5.3, near ? 24 : 8), 55.4, 57.6, { roof: ROOF }).cap(circle(5.3, near ? 24 : 8), 55.4, { down: true }); k.prism(circle(4.3, near ? 24 : 8), 57.6, 64, { roof: ROOF }); if (near) for (let i = 0; i < 12; i++) k.at([0, 0, 0], i * 30, () => k.use({ sheet: 'lampglass', tint: '#2a2c2e' }).face([[-0.5, 58.6, 4.32], [0.5, 58.6, 4.32], [0.5, 62.6, 4.32], [-0.5, 62.6, 4.32]])); });
}
/** Sutro Tower, 1973: 977 ft (298 m), three legs of red and white steel that draw in to a waist and open again, three masts on top. */
function sutro(k) {
  const r = along([[0, 28], [55, 23.2], [115, 17.6], [168, 12.4], [199, 15.8], [231, 16.1]]), A = [180, 300, 60].map((d) => (d * Math.PI) / 180), at = (i, y, q = r(y)) => [q * Math.cos(A[i % 3]), y, -q * Math.sin(A[i % 3])], RED = '#c0482f', PALE = '#e9e7dd', levels = [0, 28, 55, 85, 115, 141.5, 168, 199, 231];
  k.solid('legs', () => { for (let j = 0; j + 1 < levels.length; j++) { const [a, b] = [levels[j], levels[j + 1]], paint = j % 2 ? PALE : RED; for (let i = 0; i < 3; i++) laced(k, at(i, a), at(i, b), 4.2 - 1.4 * (a / 231), undefined, { paint }); if (k.lod < 2 && j) for (let i = 0; i < 3; i++) { laced(k, at(i, a), at(i + 1, a), 2.4, 3.2, { paint: RED }); if (k.lod === 0) for (const [p, q] of [[at(i, a), at(i + 1, b)], [at(i + 1, a), at(i, b)]]) k.wire(p, q, 0.09, '#8d8f90'); } } for (let i = 0; i < 3; i++) laced(k, at(i, 231, 21), at(i + 1, 231, 21), 3, 3.4, { paint: RED }); });
  k.solid('masts', () => { for (let i = 0; i < 3; i++) { const [x, , z] = at(i, 231); for (const [a, b, w, c] of [[231, 254, 2.0, PALE], [254, 277, 1.6, RED], [277, 298 - (i ? 7 : 0), 0.8, PALE]]) k.use({ sheet: 'steel', tint: c }).box(w, b - a, w, [x, a, z]); } });
  if (k.lod) return; for (const y of [115, 199, 233]) for (let i = 0; i < 3; i++) k.point(at(i, y, r(Math.min(231, y)) + 1.6), '#ff2a12', { power: 1.6, kind: 1 }); for (let i = 0; i < 3; i++) { const [x, , z] = at(i, 231); k.point([x, i ? 292 : 299, z], '#ff2a12', { power: 2, kind: 1 }); }
}
const MAKE = { transamerica, salesforce, 'coit-tower': coit, 'sutro-tower': sutro };
export default function build(k, site) { MAKE[site.id](k); }
