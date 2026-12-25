import { circle } from '../kit.mjs';

/**
 * The STRAT, Gary Wilson and Ned Baldwin, 1996: 1,149 ft (350.2 m), the tallest observation tower of the country. Three curved legs of white concrete meet
 * 80 m up and rise as one three-lobed shaft; the pod of twelve storeys, 52 m across, from 236 to 283 m; the mast that carries the
 * Big Shot (Wikipedia). Place and pod: the map's outlines.
 */
const WHITE = { sheet: 'concrete', tint: '#e4ddd0' }, GLASS = { sheet: 'panes', tint: '#5d6a74', crown: 0.42 }, BAND = { sheet: 'metal', tint: '#b9b2a4' }, RED = { sheet: 'steel', tint: '#a5352c' };
const LEG = [[24, -4], [17.4, 13], [12.4, 30], [9, 50], [7.1, 74], [6.3, 105], [6.2, 150], [6.6, 190], [7.7, 218], [9.4, 237]];
export default (k) => {
  const near = k.lod === 0, W = { ...WHITE, lit: [0.12, 0, 90] }, n = [36, 18, 12][k.lod];
  k.solid('shaft', () => {
    for (let i = 0; i < 3; i++) k.at([0, 0, 0], i * 120 + 30, () => { // a leg: its back curved outward, flat flanks
      const pts = k.lod > 1 ? LEG.filter((_, j) => j % 3 === 0) : LEG, half = (y) => (y < 80 ? 4.6 - y * 0.014 : 3.5), sec = pts.map(([r, y]) => [[r, y, half(y)], [r + 1.5, y, half(y) * 0.6], [r + 1.5, y, -half(y) * 0.6], [r, y, -half(y)], [r - 4.4, y, -half(y) * 0.8], [r - 4.4, y, half(y) * 0.8]]);
      k.use(W); for (let j = 0; j + 1 < sec.length; j++) for (let c = 0; c < 6; c++) { const d = (c + 1) % 6; k.face([sec[j][c], sec[j][d], sec[j + 1][d], sec[j + 1][c]]); }
    });
    k.use({ ...WHITE, tint: '#cfc7b8', lit: 0.05 }).lathe([[4.4, 0], [4.4, 237]], { sides: near ? 18 : 8 });
  });
  k.solid('pod', () => {
    const cone = (s, ...p) => k.use(s).lathe(p, { sides: n }); cone(W, [8.6, 233], [11, 238], [17.5, 245.4], [23.4, 249.4]); cone(BAND, [23.4, 249.4], [25.8, 250.4], [25.8, 251.6]); cone(GLASS, [25.4, 251.6], [24.8, 255.6]); cone(BAND, [25.6, 255.6], [25.6, 256.8], [23.4, 257]);
    cone(GLASS, [23, 257], [23.6, 261.4]); cone(BAND, [24.6, 261.4], [24.6, 262.6], [22.8, 262.8]); cone({ ...GLASS, crown: 0.25 }, [22.2, 262.8], [22.2, 266.4]); cone(BAND, [23, 266.4], [23, 267], [19, 267.2]); cone(W, [18.4, 267.2], [18.4, 272.6], [12.6, 275.4], [12.6, 280], [6, 283.4]);
  });
  k.solid('mast', () => { // the needle and the four rails of the ride round it
    k.use(W).lathe([[3, 282], [2.4, 296], [1.7, 318], [1.1, 334], [0.45, 336], [0.2, 350.2]], { sides: near ? 12 : 6, hard: false }); if (k.lod > 1) return; k.use(RED);
    for (let i = 0; i < 4; i++) { const spot = (j) => (y, r = 3.5) => { const t = ((j + 0.5) / 4) * 2 * Math.PI; return [r * Math.cos(t), y, r * Math.sin(t)]; }, p = spot(i), q = spot(i + 1); k.beam(p(283), p(331, 2.6), 0.42); for (let y = 286; y < 330; y += near ? 5 : 12) k.beam(p(y, 3.5 - (y - 283) * 0.019), q(y, 3.5 - (y - 283) * 0.019), 0.24); }
    k.lathe([[2.9, 331], [2.9, 332.6]], { sides: 12 });
  });
  k.solid('base', () => k.use({ sheet: 'concrete', tint: '#a79d8e' }).prism(circle(27, n), -2, 9));
  if (k.lod) return;
  for (let i = 0; i < 6; i++) { const t = (i * 60 + 30) * (Math.PI / 180), p = (r, y) => [r * Math.cos(t), y, r * Math.sin(t)]; k.lamp(p(31, 10), p(6, 74), { angle: 24, power: 34, size: 1.8 }); k.lamp(p(13, 85), p(7, 200), { angle: 16, power: 26, size: 1.6 }); k.lamp(p(12, 170), p(16, 246), { angle: 26, power: 20, size: 1.6 }); }
  for (let i = 0; i < 48; i++) { const t = (i / 48) * 2 * Math.PI; k.point([26.2 * Math.cos(t), 251.1, 26.2 * Math.sin(t)], '#ffd9a0', { power: 0.9, size: 0.34, kind: 4 }); k.point([25 * Math.cos(t), 262.1, 25 * Math.sin(t)], '#ffd9a0', { power: 0.7, size: 0.3, kind: 4 }); }
  for (let y = 290; y < 332; y += 6) for (const s of [1, -1]) k.point([0, y, s * 3.1], '#ff4a3a', { power: 0.8, size: 0.3 });
  k.point([0, 350.4, 0], '#ff2a12', { power: 2, kind: 1, size: 0.6 }); k.point([0, 334, 0], '#ff2a12', { power: 1.4, kind: 1 });
};
