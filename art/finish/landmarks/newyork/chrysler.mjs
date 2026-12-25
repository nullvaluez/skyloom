import { ccw, circle, inset, rect } from '../kit.mjs';

/**
 * Chrysler Building, William Van Alen, 1930.
 * Sources: Wikipedia "Chrysler Building": roof 925 ft (282 m), tip 1,046 ft (318.9 m), 77 floors, setbacks at 16, 18, 23,
 * 28 and 31, shaft without setback to the 60th floor, a crown of seven terraced arches in ribbed Nirosta steel with
 * triangular windows (some 120 openings edged with light), needle 185 ft long and 8 ft square at its foot, eagles on
 * the 61st floor; white brick with grey. Outlines and heights of the lower masses, the shaft and the crown's steps are
 * measured on the map, metres from the point.
 */
const CX = 1.5, CZ = 5.3, TURN = 29.2, BRICK = '#d6d2c6', GREY = '#9d9b95';
const MASSES = [ // [top, ring]
  [199, [[18, -5.4], [16.2, -0.9], [17.5, 3.2], [18.4, 4.1], [9.4, 20.8], [8, 20.3], [3.9, 20.8], [1.2, 25.3], [-15.5, 16.3], [-13.2, 11.8], [-14.1, 7.7], [-15.5, 6.8], [-6.5, -10], [-5.1, -9.5], [-1, -10.4], [1.2, -14.5]]],
  [185, [[1.2, 25.3], [3.9, 20.8], [8, 20.3], [9.4, 20.8], [5.3, 28]]], [185, [[18, -5.4], [22.5, -2.7], [18.4, 4.1], [17.5, 3.2], [16.2, -0.9]]],
  [185, [[-2.4, -16.7], [1.2, -14.5], [-1, -10.4], [-5.1, -9.5], [-6.5, -10]]], [185, [[-19.6, 14], [-15.5, 6.8], [-14.1, 7.7], [-13.2, 11.8], [-15.5, 16.3]]],
  [90, [[-2.4, -16.7], [-1.5, -18.1], [23.4, -4.5], [22.5, -2.7]]], [90, [[-19.6, 14], [5.3, 28], [3.9, 30.3], [-20.9, 16.3]]],
  [80, [[-8.3, -25.3], [32.4, -2.7], [27.5, 6.3], [19.8, 1.8], [23.4, -4.5], [-1.5, -18.1], [-5.1, -12.2], [-13.2, -16.7]]], [80, [[-25.5, 5.9], [-17.8, 10.4], [-20.9, 16.3], [3.9, 30.3], [7.6, 24], [14.8, 28], [8.9, 35.7], [-30.4, 14.5]]],
  [70, [[7.1, 38.4], [-34.1, 15.4], [-28.2, 4.5], [-25.5, 5.9], [-30.4, 14.5], [8.9, 35.7]]], [70, [[-16, -18.1], [-9.6, -29.4], [36.1, -3.6], [29.7, 7.2], [27.5, 6.3], [32.4, -2.7], [-8.3, -25.3], [-13.2, -16.7]]],
  [50, [[-13.2, -16.7], [-20.9, -20.8], [-11.9, -37.1], [44.2, -5.9], [39.7, 1.8], [32.4, 9], [27.5, 6.3], [32.4, -2.7], [-8.3, -25.3]]], [50, [[-33.1, 1.8], [-25.5, 5.9], [-30.4, 14.5], [8.9, 35.7], [3, 43.4], [-42.2, 18.1]]],
  [15, [[19.8, 1.8], [32.4, 9], [18.9, 22.6], [14.8, 28], [7.6, 24]]], [15, [[-17.8, 10.4], [-33.1, 1.8], [-20.9, -20.8], [-5.1, -12.2]]], [11, [[22, 19.4], [30.6, 23.5], [17.1, 47.9], [4.9, 41.2], [18.9, 22.6]]],
];
// The seven arches, from below: half width, top, how far their faces stand from the middle, windows a face.
const ARCHES = [[9.6, 228.5, 14.4, 7], [8.8, 235.5, 11.6, 6], [8.0, 242.5, 10.4, 5], [7.0, 249.5, 9.0, 5], [5.8, 256.5, 7.3, 4], [4.6, 263, 5.6, 3], [3.4, 268.5, 4.2, 1]];
const RISE = 1.75; // height of an arch over its half width
const arch = ([w, top], n, grow = 0) => Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI * (i / n), c = Math.cos(t); return [(w + grow) * c, top + grow - RISE * w * (1 - Math.sin(t) ** 0.82)]; });

export default function build(k) {
  const near = k.lod === 0, steel = { sheet: 'stainless', tint: '#ccd0d2' }, roof = { sheet: 'roof_gravel', tint: '#7d7a74' };
  MASSES.forEach(([top, ring], i) => k.solid(`mass${i}`, () => {
    ring = ccw(ring);
    for (let j = 0; j < ring.length; j++) { const a = ring[j], b = ring[(j + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); k.use(L < 1.9 ? { sheet: 'limestone', tint: BRICK } : { facade: 'chrysler', tint: BRICK, seed: 45, storey: 3.55, bay: 2.55 }).wall(a, b, -3, top, { rows: i === 0 && k.lod < 2 ? 3 : 1 }); }
    k.use(roof).cap(ring, top);
    if (near && top > 40) { const rim = inset(ring, -0.12); k.use({ sheet: 'limestone', tint: top > 180 ? GREY : BRICK }).walls(rim, top - 0.7, top + 0.8); k.cap(rim, top + 0.8, { holes: [inset(ring, 0.35)] }); k.walls(inset(ring, 0.35).reverse(), top, top + 0.8); }
  }));
  k.solid('crown', () => k.at([CX, 0, CZ], TURN, () => {
    for (const [w, d] of [[19, 28.5], [28.5, 19]]) k.use({ facade: 'chrysler', tint: BRICK, seed: 45, storey: 3.55, bay: 2.55, raised: true }).walls(rect(w, d), 198, 212.4); // brick up to where the first arch springs
    const n = [20, 10, 6][k.lod];
    for (let q = 0; q < 2; q++) k.at([0, 0, 0], q * 90, () => ARCHES.forEach((a, i) => {
      const [w, top, reach] = a, foot = i ? ARCHES[i - 1][1] - RISE * ARCHES[i - 1][0] - 2 : 210, line = arch(a, n);
      k.use(steel).plate([[-w, foot], [w, foot], ...line], [], reach * 2, { smoothHoles: false });
      if (k.lod > 1) return;
      const next = ARCHES[i + 1] ?? [2.2, 273, 2.6, 0], inner = arch(next, n);
      for (const side of [1, -1]) k.at([0, 0, 0], side > 0 ? 0 : 180, () => {
        const z = reach + 0.05, mid = (t, s) => { const p = arch(a, 1000)[Math.round(t * 1000)], r = arch(next, 1000)[Math.round(t * 1000)]; return [p[0] + (r[0] * 1.02 - p[0]) * s, p[1] + (Math.min(r[1], p[1] - 1.2 - w * 0.10) - p[1]) * s]; };
        // Triangular windows between this arch and the next, their edges the lines of light; ribs like rays between them.
        const inside = (t, d) => { const c = [0, top - RISE * w], p = mid(t, 0), l = Math.hypot(p[0] - c[0], p[1] - c[1]); return [p[0] + ((c[0] - p[0]) * d) / l, p[1] + ((c[1] - p[1]) * d) / l]; };
        const deep = Math.min(4.6, 1.2 + w * 0.34), lo = i === 6 ? 0.36 : 0.10, m = a[3];
        for (let j = 0; j < m; j++) {
          const t = lo + ((1 - 2 * lo) * (j + 0.5)) / m, half = ((1 - 2 * lo) / m) * 0.36, tip = inside(t, 0.55), l = inside(t - half, deep), r = inside(t + half, deep), P = ([x, y], d = 0) => [x, y, z + d];
          k.use({ sheet: 'lampglass', tint: near ? '#6d6a62' : '#cfc8b8', glow: near ? 0.5 : 1.5, group: 1 }).face([P(tip), P(r), P(l)], null, [0, 0, 1]);
          k.use({ sheet: 'stainless', tint: '#f6f1e2', glow: 2.6, group: 1 }); if (near) { k.beam(P(l, 0.12), P(tip, 0.12), 0.26, 0.2, { up: [0, 0, 1] }); k.beam(P(r, 0.12), P(tip, 0.12), 0.26, 0.2, { up: [0, 0, 1] }); }
        }
        if (near) { k.use(steel); for (let j = 0; j <= m * 2; j++) { const t = 0.05 + (0.9 * j) / (m * 2), p = inside(t, 0.2), r = inside(t, deep + 1.4); k.beam([...p, z + 0.02], [...r, z + 0.02], 0.10, 0.16, { up: [0, 0, 1] }); } k.sweep([[-0.18, -0.14], [0.18, -0.14], [0.18, 0.14], [-0.18, 0.14]], line.map(([x, y]) => [x, y, z])); }
      });
    }));
    k.use(steel);
    const spire = [[2.9, 262], [2.7, 271], [1.9, 276], [1.25, 283], [0.8, 294], [0.4, 307], [0.1, 318.9]];
    for (let i = 0; i + 1 < spire.length; i++) k.taper(rect(spire[i][0] * 2, spire[i][0] * 2, 0), spire[i][1], rect(spire[i + 1][0] * 2, spire[i + 1][0] * 2, 0), spire[i + 1][1]);
    if (near) for (const s of [0, 90, 180, 270]) k.at([0, 0, 0], s, () => { // the eagles, looking out over the corners of the 61st floor
      for (const x of [-1, 1]) k.at([x * 11.2, 199.6, 14.2], x * -38, () => { k.use(steel).sweep([[-0.7, -0.5], [0.7, -0.5], [0.45, 0.6], [-0.45, 0.6]], [[0, -0.3, -1], [0, 0.2, 1.2], [0, 0.55, 2.5]], { caps: true }); k.sweep([[-0.42, -0.35], [0.42, -0.35], [0.3, 0.4], [-0.3, 0.4]], [[0, 0.6, 2.4], [0, 0.35, 3.3], [0, -0.1, 3.75]], { caps: true }); });
    });
  }));
  if (k.lod) return;
  for (const [x, z] of circle(17, 8)) k.lamp([CX + x, 201, CZ + z], [CX, 246, CZ], { angle: 34, power: 3.4 });
  k.point([CX, 319.4, CZ], '#ff2a12', { power: 1.4, kind: 1 });
}
