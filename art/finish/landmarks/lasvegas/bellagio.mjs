import { range } from '../span.mjs';

/**
 * Fountains of Bellagio, WET Design, 1998: 1,214 jets in a lake of 3.4 hectares, in a line of 1,000 ft along the Strip and in circles, the highest 460 ft; they
 * dance every quarter of an hour in the evening, here all the time (Wikipedia). The lake is the map's; x east, z south of 36.1130, -115.1742.
 * Every jet is one point of kind 12 (shows.js).
 */
export default (k) => {
  k.solid('nozzles', () => { k.use({ sheet: 'plain', tint: '#20262b' }); for (const z of range(-90, 145, k.lod ? 40 : 11)) k.box(1.2, 0.3, 1.2, [62 - 14 * (1 - ((z - 27) / 125) ** 2), -0.4, z]); });
  if (k.lod) return;
  const jet = (x, z, h, power = 1) => k.point([x, -0.2, z], '#f3f7ff', { power, size: h, kind: 12 });
  range(-92, 146, 2.6).forEach((z, i) => jet(62 - 14 * (1 - ((z - 27) / 125) ** 2), z, i % 9 === 4 ? 74 : 30, i % 9 === 4 ? 1.3 : 1));
  for (const [cx, cz, r, n, h] of [[14, 27, 24, 44, 24], [14, 27, 9, 14, 46], [12, -38, 15, 28, 20], [10, 92, 15, 28, 20]]) for (let i = 0; i < n; i++) { const t = (i / n) * 2 * Math.PI; jet(cx + r * Math.cos(t), cz + r * Math.sin(t), h); }
  jet(14, 27, 120, 1.6); jet(12, -38, 64, 1.3); jet(10, 92, 64, 1.3);
};
