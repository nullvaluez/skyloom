import { add, ccw, circle, rect, unit } from '../kit.mjs';

/**
 * Burj Al Arab, Tom Wright (Atkins), 1999: 321 m, a sail on an island 280 m off Jumeirah beach. Two wings of rooms of two
 * storeys spread in a V from a mast on the side of the sea, twelve panels of white PTFE cloth close the V towards the land,
 * two steel bows run round the wings up to the mast, three trusses cross each side. Sources: Wikipedia (321 m, top floor
 * 197.5 m, atrium 180 m, helipad 210 m, restaurant at 200 m on a cantilever 27 m to either side of the mast); plan and
 * bearing: the map's outline. Frame: the mast, x towards the land, y up, z to the right.
 */
const HALF = (22.6 * Math.PI) / 180, ROOF = 197, FOOT = 1, MEET = 274;
/** How far the bow stands from the mast at a height. */
const reach = (y) => 100 * (1 - (Math.max(0, y) / MEET) ** 2.3) + 2.5 * Math.sin(Math.min(1, Math.max(0, y) / 110) * Math.PI);
const WHITE = { sheet: 'steel', tint: '#eceeee' }, PAD = 210;

export default function build(k) {
  const near = k.lod === 0, along = (s, l, y) => [Math.cos(HALF) * l, y, s * Math.sin(HALF) * l], n = near ? 40 : k.lod === 1 ? 16 : 7, ys = Array.from({ length: n + 1 }, (_, i) => FOOT + ((ROOF - FOOT) * i) / n);
  for (const s of [-1, 1]) k.solid(`wing${s}`, () => {
    // the outer wall of a wing, whole storeys from mast to bow
    const wall = [along(s, 3, FOOT), ...ys.map((y) => along(s, reach(y), y)), along(s, 3, ROOF)], middle = along(s, 0, 100); k.use({ facade: 'sailside', tint: '#cfdbe4', seed: 17, storey: 7 }).facet(s > 0 ? wall : wall.slice().reverse(), [FOOT, ROOF], { middle });
    // its thickness at the bow, white
    k.use(WHITE); for (let i = 0; i < n; i++) { const a = along(s, reach(ys[i]), ys[i]), b = along(s, reach(ys[i + 1]), ys[i + 1]), c = add(b, [0, 0, -s * 7]), d = add(a, [0, 0, -s * 7]); k.face(s > 0 ? [a, d, c, b] : [d, a, b, c]); }
  });
  // the cloth: twelve panels, each a sail of its own between two arched trusses
  k.solid('sail', () => {
    const panels = 12, rows = near ? 4 : 1, cols = [18, 8, 3][k.lod], point = (y, u) => { const l = reach(y) - 1.2, a = along(-1, l, y), b = along(1, l, y), w = u * 2 - 1, t = (((y - FOOT) / (ROOF - FOOT)) * panels) % 1, belly = Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * (near ? 1.7 : 0); return [a[0] + (1 - w * w) * ((b[2] - a[2]) * 0.10 + belly), y, a[2] + (b[2] - a[2]) * u]; };
    for (let p = 0; p < panels; p++) { const y0 = FOOT + ((ROOF - FOOT) * p) / panels, y1 = FOOT + ((ROOF - FOOT) * (p + 1)) / panels, grid = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: cols + 1 }, (_, c) => point(y0 + (y1 - y0) * (r / rows) * 0.9999, 1 - c / cols))); k.use({ sheet: 'cloth', tint: '#f3f3ef', glow: 0.30, group: 1 }).sheet(grid); }
    if (near) for (let p = 1; p < panels; p++) { const y = FOOT + ((ROOF - FOOT) * p) / panels; k.use(WHITE).tube(Array.from({ length: 19 }, (_, c) => add(point(y, c / 18), [0.5, 0, 0])), 0.45, { sides: 5 }); }
  });
  k.solid('roof', () => { const top = [along(1, 3, ROOF), along(1, reach(ROOF), ROOF), along(-1, reach(ROOF), ROOF), along(-1, 3, ROOF)]; k.use({ sheet: 'concrete', tint: '#c9ccca' }).cap(top.map(([x, , z]) => [x, z]), ROOF); });
  // the bows: white trusses from the island to the mast, and the three that cross each side
  k.solid('bows', () => {
    const girder = (path, wide, r) => { // two chords and the lacing between them
      const off = path.map((p, i) => { const d = unit(add(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)], -1)); return [-d[1] * wide, d[0] * wide, 0]; }), other = path.map((p, i) => add(p, off[i]));
      if (k.lod > 1) { k.use(WHITE).tube(path, wide * 0.4, { sides: 4 }); return; }
      k.use(WHITE).tube(path, r, { sides: near ? 7 : 4 }); k.tube(other, r, { sides: near ? 7 : 4 });
      if (near) for (let i = 0; i + 1 < path.length; i++) k.tube([i % 2 ? path[i] : other[i], i % 2 ? other[i + 1] : path[i + 1]], r * 0.55, { sides: 4 });
    };
    const m = near ? 44 : k.lod === 1 ? 18 : 8;
    for (const s of [-1, 1]) {
      const out = (l, y) => { const p = along(s, l, y); return [p[0], p[1], p[2] + s * 2.6]; };
      girder(Array.from({ length: m + 1 }, (_, i) => { const y = ((MEET - 6) * i) / m; return out(reach(y) + 1.5, y); }), 6.5, 0.95);
      const cross = [[[2, 8], [reach(78) - 2, 78]], [[reach(78) - 2, 78], [2, 140]], [[2, 140], [reach(186) - 2, 186]]];
      for (const [[l0, y0], [l1, y1]] of cross) girder(Array.from({ length: (near ? 14 : 4) + 1 }, (_, i) => { const t = i / (near ? 14 : 4); return out(l0 + (l1 - l0) * t, y0 + (y1 - y0) * t); }), 5, 0.8);
    }
  });
  k.solid('mast', () => {
    k.use({ sheet: 'steel', tint: '#e3e6e8' }).prism([[-5, 6.5], [7, 3.4], [7, -3.4], [-5, -6.5]], FOOT, 212, { roof: { sheet: 'steel', tint: '#d8dbdc' } });
    k.lathe([[3.1, 212], [2.7, 240], [2.0, 274], [1.1, 300], [0.35, 321]], { sides: [14, 8, 5][k.lod], cx: 0.5 });
    // the restaurant: a wing of glass on the sea side
    const wing = (r, y) => Array.from({ length: 25 }, (_, i) => { const t = (i / 24) * 2 * Math.PI; return [-9 + 9 * r * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.8, y, -27 * r * Math.sin(t)]; });
    if (k.lod < 2) { k.use(WHITE).sheet([wing(0.02, 193.2), wing(0.55, 194), wing(0.96, 197.4)]); k.use({ sheet: 'panes', tint: '#ffe6bd', glow: 0.8, group: 0 }).sheet([wing(0.96, 197.4), wing(1, 199.6), wing(0.97, 201.8)]); k.use(WHITE).sheet([wing(0.97, 201.8), wing(0.5, 204.4), wing(0.02, 205)]); } else k.use(WHITE).box(12, 8, 50, [-9, 196, 0]);
  });
  // the helipad over the cloth
  k.solid('helipad', () => {
    const x = reach(PAD) + 10, sides = [36, 16, 8][k.lod]; k.use({ sheet: 'concrete', tint: '#5f7a63' }).cap(circle(12, sides, x, 0), PAD); k.use(WHITE).walls(circle(12.4, sides, x, 0), PAD - 1.1, PAD + 0.25); k.cap(circle(12.4, sides, x, 0), PAD - 1.1, { down: true });
    if (near) { k.use({ sheet: 'plain', tint: '#f2f2f2' }).cap(circle(9, 36, x, 0), PAD + 0.04, { holes: [circle(8.5, 36, x, 0)] }); for (const [dx, dz, w, d] of [[-1.9, 0, 0.7, 6], [1.9, 0, 0.7, 6], [0, 0, 3.2, 0.7]]) k.cap(rect(w, d, 0, x + dx, dz), PAD + 0.05); }
    for (const z of [-7, 0, 7]) k.use(WHITE).beam([reach(ROOF) - 14, ROOF, z * 1.6], [x - 4, PAD - 1, z], 0.9), k.beam([x + 2, PAD - 1, z], [reach(ROOF) - 2, ROOF, z * 1.6], 0.9);
  });
  k.solid('podium', () => { const l = 116, ring = [along(-1, 8, 0), along(1, 8, 0), along(1, l, 0), [Math.cos(HALF) * l + 9, 0, 22], [Math.cos(HALF) * l + 9, 0, -22], along(-1, l, 0)].map(([x, , z]) => [x - (x < 12 ? 14 : 0), z * 1.05]); k.use({ sheet: 'granite', tint: '#b9b3a6' }).prism(ccw(ring), -5, 3.5); });
  if (k.lod) return;
  k.point([0.5, 321.4, 0], '#ff2a12', { power: 2, kind: 1, size: 0.45 });
  for (const [x, z] of circle(12.4, 16, reach(PAD) + 10, 0)) k.point([x, PAD + 0.5, z], '#7dff9a', { power: 0.5, size: 0.25 });
  for (const s of [-1, 1]) { for (const l of [20, 48, 76, 100]) k.lamp(add(along(s, l, 2), [0, 0, s * 16]), along(s, l * 0.92, 120), { angle: 22, power: 26, size: 2 }); for (const y of [30, 90, 150]) k.point(add(along(s, reach(y) + 2, y), [0, 0, s * 4]), '#e8f0ff', { power: 0.8 }); }
  for (const z of [-24, 0, 24]) k.lamp([118, 6, z], [70, 120, z * 0.4], { group: 0, angle: 34, power: 16, size: 2 });
}
