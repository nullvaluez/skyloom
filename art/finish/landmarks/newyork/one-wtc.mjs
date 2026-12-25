import { circle, rect } from '../kit.mjs';

/**
 * One World Trade Center, SOM (David Childs), 2014.
 * Sources: Wikipedia "One World Trade Center" after SOM and the CTBUH: base 205 ft square (62.5 m), podium 185 ft
 * (56.4 m) behind 4 m fins of glass, edges cut back from the 20th floor so that eight tall triangles rise to a square
 * turned by 45 degrees (145 ft, 44.2 m, its corners over the middles of the base's sides), parapet 1,368 ft (417 m),
 * mast to 1,776 ft (541.3 m), panels 13 ft 4 in high. Deck floors 100 to 102 at 1,268 ft; plant above floor 90.
 * Ring platforms at the foot of the mast (417 to 432 m, 21.9 and 17.3 m) are measured on the map.
 */
const B = 31.25, FOOT = 56.4, TOP = 417;
/** The plan at height y: each corner of the base opens into a side. */
const plan = (y) => { const c = B * (1 - Math.min(1, Math.max(0, (y - FOOT) / (TOP - FOOT)))); return [[-c, B], [c, B], [B, c], [B, -c], [c, -B], [-c, -B], [-B, -c], [-B, c]]; };

export default function build(k) {
  const near = k.lod === 0, GLASS = { facade: 'owtc', tint: '#86a0b0', seed: 23, storey: 4.063, bay: 3.05, raised: true }, STEEL = { sheet: 'stainless', tint: '#c4c8cb' };
  k.solid('podium', () => {
    k.use({ facade: 'owtcbase', tint: '#b9c4ca', seed: 7, storey: 4.4, bay: 3.05 }).walls(rect(64.4, 64.4), -3, FOOT, { rows: k.lod > 1 ? 1 : 6 });
    k.use(STEEL).taper(rect(64.4, 64.4), FOOT, rect(62.6, 62.6), FOOT + 0.8);
    if (near) for (const [w, h] of [[65, 1.0], [65, 20.5]]) k.walls(rect(w, w), h, h + 0.5);
  });
  k.solid('tower', () => {
    const cuts = k.lod > 1 ? [FOOT, TOP] : [FOOT, 366, 382.5, 407, TOP], facade = [GLASS, { ...GLASS, tint: '#4b5a64', seed: 7 }, GLASS, { ...GLASS, tint: '#7d94a2' }];
    for (let i = 0; i + 1 < cuts.length; i++) k.use(facade[i]).taper(plan(cuts[i]), cuts[i], plan(cuts[i + 1]), cuts[i + 1], { rows: i ? 1 : k.lod > 1 ? 1 : 6 });
    k.use({ sheet: 'roof_membrane', tint: '#5d6164' }).cap(plan(TOP - 0.3), TOP - 0.3);
    if (k.lod < 2) { // the bright edges between the triangles
      k.use(STEEL);
      const lo = [[-B, B], [B, B], [B, -B], [-B, -B]], hi = [[0, B], [B, 0], [0, -B], [-B, 0]], p = ([x, z], y) => [x * 1.0015, y, z * 1.0015];
      for (let i = 0; i < 4; i++) { k.beam(p(lo[i], FOOT), p(hi[i], TOP), 0.55, 0.55); k.beam(p(lo[i], FOOT), p(hi[(i + 3) % 4], TOP), 0.55, 0.55); k.beam(p(hi[i], TOP), p(hi[(i + 1) % 4], TOP), 0.5, 0.9); }
    }
  });
  k.solid('mast', () => {
    k.use({ sheet: 'metal', tint: '#8f9498' });
    const sides = near ? 40 : 16;
    if (k.lod < 2) for (const y of [417.4, 423.4, 429.4]) k.lathe([[17.3, y], [21.9, y], [21.9, y + 0.7], [17.3, y + 0.7], [17.3, y]], { sides });
    else k.walls(circle(21, 8), 417, 432), k.cap(circle(21, 8), 432);
    if (near) for (const [r, n] of [[21.4, 24], [17.6, 24]]) for (const [i, [x, z]] of circle(r, n).entries()) { const [u, w] = circle(r, n)[(i + 1) % n]; k.beam([x, 417.4, z], [x, 430, z], 0.22); k.beam([x, 418, z], [u, 423.4, w], 0.14); k.beam([x, 424, z], [u, 429.4, w], 0.14); }
    k.use({ sheet: 'metal', tint: '#c9ccd0' }).lathe([[3.6, 410], [3.4, 420], [2.5, 433], [2.35, 452], [2.0, 453], [1.85, 476], [1.5, 477], [1.3, 500], [0.95, 501], [0.75, 521], [0.4, 522], [0.25, 541.3]], { sides: near ? 16 : 6 });
    if (near) for (let y = 438; y < 520; y += 5.5) { const r = y < 452 ? 3.1 : y < 476 ? 2.6 : y < 500 ? 2.0 : 1.5; k.lathe([[r - 0.6, y], [r, y], [r, y + 0.35], [r - 0.6, y + 0.35]], { sides: 16 }); }
  });
  if (k.lod) return;
  for (const [x, z] of circle(21.6, 8)) k.wire([x, 430, z], [x * 0.09, 474, z * 0.09], 0.05, '#9a9da0');
  for (const [i, [x, z]] of rect(78, 78).entries()) { const [u, w] = rect(78, 78)[(i + 1) % 4]; for (let t = 0.1; t < 1; t += 0.2) k.lamp([x + (u - x) * t, 1, z + (w - z) * t], [(x + (u - x) * t) * 0.8, 40, (z + (w - z) * t) * 0.8], { group: 1, angle: 46, power: 1.5 }); }
  for (const [x, z] of circle(15, 8)) k.lamp([x, 418, z], [0, 480, 0], { group: 1, angle: 22, power: 14 });
  k.point([0, 542.4, 0], '#eef4ff', { power: 6, kind: 0, size: 0.9, group: 1 });
  for (const [x, z] of circle(21.9, 4)) k.point([x, 431, z], '#ff2a12', { power: 1.6, kind: 1 });
}
