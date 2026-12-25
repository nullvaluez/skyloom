import { ccw, circle, rect } from '../kit.mjs';
import { along } from '../lattice.mjs';
import { range } from '../span.mjs';

/**
 * Glass towers of London from short recipes, one function each; sites.js names them with make: 'towers'. Heights: Wikipedia's articles;
 * plans, bearings and the widths of 30 St Mary Axe by height: the map's building parts (east and south of each site's point).
 */
const ROOF = { sheet: 'roof_membrane', tint: '#6a6e71' };

/** The Shard, Renzo Piano 2012: 309.6 m, eight leaning sheets of extra-white glass that never meet, open steel over the 72nd floor. */
function shard(k) {
  const skin = { facade: 'owtc', tint: '#e2eaec', seed: 48, storey: 3.95, bay: 1.5, raised: true }, crown = { ...skin, crown: 0.5 }, APEX = [0, 352, 2.5], lean = ([x, z], y) => { const t = y / APEX[1]; return [x + (APEX[0] - x) * t, y, z + (APEX[2] - z) * t]; };
  const sheets = [[[-26.1, -12.1], [-2.7, -32.9], 309], [[-2, -31.4], [15, -20.6], 246], [[15.9, -19.6], [32.3, -5.1], 306], [[31.4, -3], [30.4, 7.4], 250], [[29.7, 8.3], [21.6, 28], 290], [[20.4, 29.1], [3.8, 39.6], 254], [[2.8, 39.4], [-17, 26.2], 304], [[-18, 25.4], [-33.6, 13.2], 250], [[-34.7, 12.2], [-25.2, -10.6], 262]];
  k.solid('core', () => { const ring = ccw(sheets.flatMap(([a, b]) => [a, b]).map(([x, z]) => [x * 0.94, z * 0.94])), at = (y) => ring.map((p) => { const q = lean(p, y); return [q[0], q[2]]; }), cuts = k.lod > 1 ? [-2, 244] : [-2, 82, 164, 244]; for (let i = 0; i + 1 < cuts.length; i++) k.use({ facade: 'curtain', tint: '#8fa1a8', seed: 1, storey: 3.95, bay: 3, raised: true }).taper(at(cuts[i]), cuts[i], at(cuts[i + 1]), cuts[i + 1]); k.use(ROOF).cap(at(244), 244); });
  sheets.forEach(([a, b, top], i) => k.solid(`sheet${i}`, () => {
    const cuts = [-2, ...(k.lod > 1 ? [] : [82, 164]), 244, ...(top > 246 ? [top] : [])]; for (let j = 0; j + 1 < cuts.length; j++) { const [y0, y1] = [cuts[j], cuts[j + 1]], q = [lean(a, y0), lean(b, y0), lean(b, y1), lean(a, y1)], f = q.slice().reverse(); k.use(y0 >= 244 ? crown : skin).facet(f, [y0, y1]); if (y0 >= 244) k.facet([f[1], f[0], f[3], f[2]], [y0, y1]); }
  }));
  if (k.lod < 2) { k.use({ sheet: 'steel', tint: '#d8dee0', crown: 0.6 }); for (const y of range(250, 292, k.lod ? 14 : 4.6)) { const r = 9.2 * (1 - (y - 244) / 80); k.box(r * 1.7, 0.35, r * 1.7, [lean([0, 0], y)[0], y, 2.4], { yaw: 40, bottom: true }); } for (const s of [-1, 1]) k.beam([s * 3.4, 244, 2.4], [s * 0.6, 300, 2.4], 0.5); }
}
/** 30 St Mary Axe, Norman Foster 2004, the Gherkin: 180 m, 56.5 m at its widest, lozenges of glass in a net of steel, six dark spirals that turn 5 degrees a floor. */
function gherkin(k) {
  const radius = along([[0, 24.8], [8, 25.9], [20, 27], [37, 27.7], [54, 28.1], [70, 28.25], [87, 27.8], [103, 26.7], [120, 24.8], [136, 21.9], [149, 18.4], [159, 14.4], [166, 10.6], [172, 6.6], [176, 3.6], [179, 1.2], [180, 0.1]]), n = [36, 36, 18][k.lod], step = [8.3, 8.3, 16.6][k.lod], C = [-0.6, -3.1], per = 36 / n;
  const p = (i, y) => { const a = (i / n) * 2 * Math.PI, r = radius(y); return [C[0] + r * Math.cos(a), y, C[1] - r * Math.sin(a)]; }, normal = (i, y) => { const a = (i / n) * 2 * Math.PI, s = (radius(y + 1) - radius(y - 1)) / 2, l = Math.hypot(1, s); return [Math.cos(a) / l, -s / l, -Math.sin(a) / l]; };
  k.solid('body', () => { for (let y = 0, j = 0; y < 166; y += step, j++) for (let i = 0; i < n; i++) {
    const top = Math.min(y + step, 166), dark = ((i * per - j * (step / 8.3)) % 6 + 6) % 6 < 2;
    k.use({ facade: dark ? 'diagriddark' : 'diagrid', tint: dark ? '#8d989c' : '#e7ebec', seed: dark ? 25 : 2, raised: y > 0 });
    const ids = [[i, y], [i + 1, y], [i + 1, top], [i, top]].map(([q, h]) => k.vertex(p(q, h), normal(q, h), [q * per * 2, h / 4.15], [40, 2.5, 4.15, 2])); k.tri(ids[0], ids[1], ids[2]); k.tri(ids[0], ids[2], ids[3]);
  } });
  k.solid('lens', () => { k.use({ sheet: 'panes', tint: '#cfdfe6', glow: 0.35, group: 1 }).lathe([166, 170, 173.5, 176.5, 179, 180].map((y) => [radius(y), y]), { sides: k.lod ? 12 : 36, cx: C[0], cz: C[1], hard: false }); });
}
/** 122 Leadenhall Street, Richard Rogers 2014, the Cheesegrater: 225 m, a south face that leans back ten degrees, a yellow and blue ladder of steel, the lifts behind it. */
function leadenhall(k) {
  const W = 48.6, deep = 37.4, z0 = 29.9, back = -7.4, H = 224, slope = (y) => z0 - (y / H) * (deep - 6), x0 = -29.3, x1 = x0 + W, skin = { facade: 'curtain', tint: '#9fb4bd', seed: 49, storey: 4, bay: 3, raised: true };
  k.solid('wedge', () => {
    k.use(skin).facet([[x0, 28, slope(28)], [x1, 28, slope(28)], [x1, H, slope(H)], [x0, H, slope(H)]], [28, H]); for (const s of [1, -1]) { const x = s > 0 ? x1 : x0, q = [[x, 28, slope(28)], [x, 28, back], [x, H, back], [x, H, slope(H)]]; k.use(skin).facet(s > 0 ? q : [q[1], q[0], q[3], q[2]], [28, H]); } k.use(skin).wall([x1, back], [x0, back], 0, H); k.use(ROOF).cap(ccw([[x0, back], [x1, back], [x1, slope(H)], [x0, slope(H)]]), H).cap(ccw([[x0, back], [x1, back], [x1, slope(28)], [x0, slope(28)]]), 28, { down: true });
    if (k.lod < 2) { k.use({ sheet: 'steel', tint: '#c9ced0' }); const lift = 0.35, g = (u, y) => [x0 + u * W, y, slope(y) + lift]; for (let y = 0; y < 217; y += 28) { const t = Math.min(H, y + 28); for (const u of [0, 1 / 3, 2 / 3, 1]) k.beam(g(u, y), g(u, t), 0.9, 0.5, { up: [0, 0, 1] }); k.beam(g(0, t), g(1, t), 0.9, 0.5, { up: [0, 0, 1] }); for (const [u, v] of [[0, 1 / 3], [1, 2 / 3]]) { k.beam(g(u, y), g(v, t), 0.6, 0.4, { up: [0, 0, 1] }); } for (const x of [x0 - 0.3, x1 + 0.3]) { k.beam([x, y, back], [x, t, slope(t)], 0.7); k.beam([x, y, slope(y)], [x, t, back], 0.7); } } }
  });
  k.solid('lifts', () => { k.use({ facade: 'curtain', tint: '#c9b45a', seed: 33, storey: 4, bay: 3, raised: false }).prism(rect(43, 8, 0, (x0 + x1) / 2 - 1.5, back - 4.2), -2, 214, { roof: ROOF }); k.use({ ...skin, tint: '#b7c3c8' }).prism(rect(27, 9, 0, -6, back - 13), -2, 196, { roof: ROOF }); });
}
/** 20 Fenchurch Street, Rafael Vinoly 2014, the Walkie-Talkie: 160 m, wider at every floor, its glass hollow to the south under a roof garden, white fins east and west. */
function fenchurch(k) {
  const L = (y) => 27 + 5.5 * (y / 160) ** 1.6, D = (y) => 16 + 6.5 * (y / 160) ** 1.4, n = k.lod ? 5 : 10, cuts = k.lod > 1 ? [0, 80, 150] : [0, 25, 50, 75, 100, 125, 150], plan = (y, s) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n - 0.5; return [t * 2 * L(y), s * (D(y) - 5.5 * (2 * t) ** 2)]; });
  k.solid('body', () => { for (let j = 0; j + 1 < cuts.length; j++) { const [a, b] = [cuts[j], cuts[j + 1]]; for (const s of [1, -1]) { const p = plan(a, s), q = plan(b, s); for (let i = 0; i < n; i++) { const f = [[p[i][0], a, p[i][1]], [p[i + 1][0], a, p[i + 1][1]], [q[i + 1][0], b, q[i + 1][1]], [q[i][0], b, q[i][1]]]; k.use({ facade: 'curtain', tint: '#93a9b3', seed: 53, storey: 3.9, bay: 3, raised: true }).facet(s > 0 ? f : [f[1], f[0], f[3], f[2]], [a, b]); }
      const e = s > 0 ? [[plan(a, 1)[n], plan(a, -1)[n]], [plan(b, 1)[n], plan(b, -1)[n]]] : [[plan(a, -1)[0], plan(a, 1)[0]], [plan(b, -1)[0], plan(b, 1)[0]]]; k.use({ facade: 'deco', tint: '#d9dedf', seed: 55, storey: 3.9, bay: 1.5, raised: true }).facet([[e[0][0][0], a, e[0][0][1]], [e[0][1][0], a, e[0][1][1]], [e[1][1][0], b, e[1][1][1]], [e[1][0][0], b, e[1][0][1]]], [a, b]); } } });
  k.solid('garden', () => { const r = (y) => ccw([...plan(y, 1), ...plan(y, -1).reverse()]), a = r(150), b = r(150).map(([x, z]) => [x * 0.9, z * 0.72]); k.use({ sheet: 'panes', tint: '#d3e0e4', glow: 0.4, group: 1 }).taper(a, 150, b, 158.6); k.use({ sheet: 'metal', tint: '#cfd5d7' }).cap(b, 158.6); });
}
const MAKE = { shard, gherkin, leadenhall, fenchurch };
export default function build(k, site) { MAKE[site.id](k); }
