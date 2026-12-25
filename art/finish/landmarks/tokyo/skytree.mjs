import { circle } from '../kit.mjs';
import { along, smoothly } from '../lattice.mjs';

/**
 * Tokyo Skytree, Nikken Sekkei 2012: 634 m, the tallest tower of the world. A triangle at the ground that becomes a circle at
 * 320 m, a cage of steel tubes round a concrete pillar, painted a bluish white.
 * Sources: Wikipedia (634 m, roof 495.2 m, decks at 350 and 450 m, triangle to circle, pillar of 375 m free from the
 * frame, lit in blue "Iki" and purple "Miyabi" on alternate days); corners of the triangle, outlines of the decks and
 * of the top: the map. Frame: a corner of the triangle points along -z.
 */
const corner = smoothly([[0, 38], [50, 31.4], [100, 25.6], [150, 20.9], [200, 17.2], [250, 14.2], [300, 11.7], [335, 10.6]]), face = smoothly([[0, 19], [50, 18.5], [100, 17.6], [150, 16.3], [200, 14.8], [250, 13], [300, 11.4], [335, 10.6]]);
/** A point of the plan at height y: a triangle rounded by a circle, u from 0 to 1 round it, starting at a corner. */
function plan(y, u) {
  const a = Math.max(0, 2 * (corner(y) - face(y))), b = Math.max(0.01, 2 * face(y) - corner(y)), side = a * Math.sqrt(3), arc = (2 * Math.PI * b) / 3, third = side + arc; let s = ((u % 1) + 1) % 1 * 3 * third + arc / 2;
  const i = Math.floor(s / third) % 3; s -= Math.floor(s / third) * third; const t0 = -Math.PI / 2 + (i * 2 * Math.PI) / 3, C = [a * Math.cos(t0), a * Math.sin(t0)];
  if (s < arc) { const t = t0 - Math.PI / 3 + s / b; return [C[0] + b * Math.cos(t), y, C[1] + b * Math.sin(t)]; }
  const t = t0 + Math.PI / 3, e = t + Math.PI / 2, d = s - arc; return [C[0] + b * Math.cos(t) + d * Math.cos(e), y, C[1] + b * Math.sin(t) + d * Math.sin(e)];
}
const PAINT = '#e4ebef', STEEL = { sheet: 'steel', tint: PAINT, lit: [0.9, 0, 600] }, HULL = { sheet: 'metal', tint: '#dfe5e8', lit: 0.4 }, PANES = { sheet: 'panes', tint: '#fff1d8', glow: 0.5, group: 2 };

/** A cage of tubes on m columns between heights: posts, rings, and bars that cross. */
function cage(k, at, levels, m, r) {
  if (k.lod) { // one skin with holes
    const step = k.lod > 1 ? 4 : 1, n = k.lod > 1 ? 9 : m, L = levels.filter((_, i) => i % step === 0 || i === levels.length - 1);
    for (const flip of [false, true]) k.use({ ...STEEL, sheet: k.lod > 1 ? 'lattice' : 'xbrace' }).sheet(L.map((y) => Array.from({ length: n + 1 }, (_, c) => at(y, 1 - c / n))), { flip, uv: (_, row, c) => [(c * m) / n / (k.lod > 1 ? 2 : 1), (row * step) / (k.lod > 1 ? 2 : 1)] });
    return;
  }
  k.use(STEEL);
  for (let i = 0; i + 1 < levels.length; i++) for (let c = 0; c < m; c++) {
    const [y0, y1] = [levels[i], levels[i + 1]], t = r((y0 + y1) / 2), post = Math.min(c % (m / 3), (m / 3) - (c % (m / 3))) < 2 ? 1.5 : 1, a = at(y0, c / m), b = at(y1, c / m), d = at(y1, (c + 1) / m), e = at(y0, (c + 1) / m), up = [a[0], 0, a[2]];
    k.beam(a, b, t * post, t * post, { up }).beam(b, d, t * 0.7, t * 0.7); if ((i + c) % 2) k.beam(a, d, t * 0.62, t * 0.62, { up }); else k.beam(e, b, t * 0.62, t * 0.62, { up });
  }
}

export default function build(k) {
  const near = k.lod === 0, steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n), sides = [40, 18, 9][k.lod];
  k.solid('cage', () => cage(k, plan, steps(0, 337, 27), 24, along([[0, 1.15], [120, 0.8], [340, 0.5]])));
  k.solid('pillar', () => k.use({ sheet: 'concrete', tint: '#d3d9dc', crown: [0.9, 0, 500] }).lathe([[4.6, 0], [4.6, 336]], { sides: near ? 20 : 8 }));
  // the lower deck: a bowl of three storeys, its glass leaning out
  k.solid('deck350', () => { for (const [s, p] of [[HULL, [[10.4, 330], [15.4, 338.5]]], [PANES, [[15.4, 338.5], [16.6, 343.4]]], [HULL, [[16.6, 343.4], [16.8, 344.4]]], [PANES, [[16.8, 344.4], [17.5, 350.4]]], [HULL, [[17.5, 350.4], [17.6, 352.6], [15.4, 354.4], [11, 356]]]]) k.use(s).lathe(p, { sides }); });
  k.solid('upper', () => cage(k, (y, u) => { const t = (u - 0.25) * 2 * Math.PI, r = 9.3 - (y - 355) * 0.006; return [r * Math.cos(t), y, r * Math.sin(t)]; }, steps(355, 441, 9), 18, () => 0.55));
  k.solid('core', () => k.use({ sheet: 'metal', tint: '#d3d9dc', crown: 0.5 }).lathe([[6.4, 355], [6.4, 441]], { sides: near ? 20 : 8 }));
  // the upper deck with the glass tube that winds round it
  k.solid('deck450', () => {
    for (const [s, p] of [[HULL, [[9, 438], [12.1, 443.6]]], [PANES, [[12.1, 443.6], [12.8, 448.6]]], [HULL, [[12.8, 448.6], [12.9, 450], [11, 451]]], [HULL, [[10.4, 451], [10.4, 455.4], [8.6, 457]]]]) k.use(s).lathe(p, { sides });
    if (near) k.use({ ...PANES, glow: 0.7 }).tube(Array.from({ length: 34 }, (_, i) => { const t = (i / 33) * 1.86 * Math.PI; return [12.1 * Math.cos(t), 450.6 + (i / 33) * 5, 12.1 * Math.sin(t)]; }), 1.35, { sides: 8 });
  });
  k.solid('head', () => { cage(k, (y, u) => { const t = (u - 0.25) * 2 * Math.PI; return [8.4 * Math.cos(t), y, 8.4 * Math.sin(t)]; }, steps(457, 496, 5), 15, () => 0.5); k.use({ sheet: 'metal', tint: '#cfd6da', crown: 0.4 }).lathe([[5.6, 457], [5.6, 494]], { sides: near ? 18 : 8 }); k.use(HULL).lathe([[8.8, 495], [8.8, 497.4], [3.2, 498]], { sides }); });
  k.solid('gain', () => { k.use({ sheet: 'steelwork', tint: PAINT, lit: [0.8, 497, 200] }).lathe([[3.1, 497], [3.1, 534], [2.7, 536], [2.7, 585], [2.3, 587], [2.3, 620], [2.9, 621], [2.9, 632], [1.2, 634]], { sides: near ? 16 : 7 }); if (near) for (let y = 500; y < 618; y += 3.4) for (let a = 0; a < 6; a++) k.at([0, y, 0], a * 60, () => k.use(STEEL).box(1.3, 2.5, 0.3, [0, 0, y < 535 ? 3.5 : y < 586 ? 3.1 : 2.7])); });
  if (k.lod) return;
  k.point([0, 634.6, 0], '#ffffff', { power: 2.2, kind: 2, size: 0.5 });
  for (const [r, y] of [[17.9, 352], [13.2, 450], [9, 497.8]]) for (const [x, z] of circle(r, 3)) k.point([x, y, z], '#ffffff', { power: 1.6, kind: 2, size: 0.45 });
  for (const [x, z] of circle(17.7, 36)) k.point([x, 351.6, z], '#fff3dc', { power: 0.35, size: 0.2 });
}
