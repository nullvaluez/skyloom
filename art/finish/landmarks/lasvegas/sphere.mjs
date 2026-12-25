import { circle } from '../kit.mjs';

/**
 * Sphere, Las Vegas, Populous, 2023: 366 ft high and 516 ft wide, 580,000 sq ft of lamps on a steel dome about the house
 * (Wikipedia, Populous). The steel is here, dark as it is without a picture; the pictures are one point of the lamps (kind 10, shows.js).
 */
const R = 78.6, MID = 33.4;
export default (k) => {
  const n = [72, 36, 20][k.lod], rows = [36, 18, 10][k.lod], a0 = -Math.asin(MID / R), DARK = { sheet: 'metal', tint: '#26272b' };
  k.solid('dome', () => k.use(DARK).lathe(Array.from({ length: rows + 1 }, (_, i) => { const a = a0 + ((Math.PI / 2 - a0) * i) / rows; return [Math.max(0.02, R * Math.cos(a)), MID + R * Math.sin(a)]; }), { sides: n, hard: false }));
  k.solid('podium', () => { k.use({ sheet: 'concrete', tint: '#8d8a84' }).prism(circle(87, n), 0, 7.4); if (k.lod < 2) k.use({ sheet: 'lampglass', tint: '#2a2d31', crown: 0.5 }).walls(circle(87.2, n), 1, 4.6); });
  if (k.lod) return;
  k.point([0, MID, 0], '#ffffff', { power: 1.7, size: R + 0.35, kind: 10 }); k.point([0, MID + R + 1, 0], '#ff2a12', { power: 1, kind: 1 });
};
