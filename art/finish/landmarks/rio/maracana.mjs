import { stadium, oval } from '../stadium.mjs';

/**
 * Maracana, 1950, rebuilt with a cloth roof for 2014 (Fernandes Arquitetos, schlaich bergermann partner).
 * Sources: Wikipedia "Maracana Stadium": pitch 105 x 68 m, PTFE roof over 95 % of the seats, seats in yellow, blue and
 * white; plan 317 x 279 m and 32 m high as on the map, whose outline gives the oval, its hole (160 x 120 m), the axis
 * (30.7 degrees) and the two monumental ramps. The facade is the listed one: sixty V-shaped columns of concrete.
 */
export default (k) => {
  stadium(k, { outer: [158.5, 139.5], inner: [80, 60], rim: 25, bays: 60, skin: '#b9b6ae', pitch: [105, 68], tiers: [[0.02, 0.36, 1.2, 9.5, '#2f62a8'], [0.40, 0.66, 13, 21, '#e8c23a'], [0.66, 0.94, 21, 30, '#3f74b8']], roof: { edge: 31, inner: 31.5, ridge: 3.2 } });
  const n = k.lod > 1 ? 30 : 60, foot = oval(152, 133, n), head = oval(159.5, 140.5, n);
  k.solid('ribs', () => { k.use({ sheet: 'concrete', tint: '#c7c4bc' }); foot.forEach(([x, z], i) => { for (const j of k.lod > 1 ? [i] : [i, (i + 1) % n]) k.beam([x, -1, z], [head[j][0], 25, head[j][1]], 1.5, 1.1, { up: [x, 0, z] }); }); if (k.lod < 2) { const a = oval(160.4, 141.4, 60), b = oval(156, 137, 60); for (let i = 0; i < 60; i++) { const j = (i + 1) % 60; k.face([[a[i][0], 24.4, a[i][1]], [a[j][0], 24.4, a[j][1]], [a[j][0], 25.8, a[j][1]], [a[i][0], 25.8, a[i][1]]]); k.face([[b[i][0], 25.8, b[i][1]], [a[i][0], 25.8, a[i][1]], [a[j][0], 25.8, a[j][1]], [b[j][0], 25.8, b[j][1]]]); } } });
  // the ramps, east and west
  k.solid('ramps', () => { for (const s of [1, -1]) k.at([0, 0, 0], s > 0 ? 90 : -90, () => { const L = 95, x0 = 137; k.use({ sheet: 'concrete', tint: '#a9a69e' }); const p = [[x0, 16.5], [x0 + 8, 16], [x0 + L, 3]]; for (const t of [8.6, -8.6]) { k.beam([p[0][0], p[0][1], t], [p[2][0], p[2][1], t], 0.5, 2.4); } k.face([[p[0][0], p[0][1], 8.6], [p[2][0], p[2][1], 8.6], [p[2][0], p[2][1], -8.6], [p[0][0], p[0][1], -8.6]]); k.face([[p[0][0], p[0][1] - 1, -8.6], [p[2][0], p[2][1] - 1, -8.6], [p[2][0], p[2][1] - 1, 8.6], [p[0][0], p[0][1] - 1, 8.6]]); if (k.lod < 2) for (let i = 1; i < 6; i++) for (const t of [-6, 6]) k.box(1.6, 17 - i * 2.4, 1.6, [x0 + i * 15, -1, t], { top: false }); }); });
  if (k.lod) return;
  for (const [x, z] of oval(74, 54, 24)) k.lamp([x, 29, z], [x * 0.3, 0, z * 0.3], { group: 1, angle: 64, power: 9, size: 6 });
  for (const [x, z] of oval(168, 149, 30)) k.lamp([x, 0.6, z], [x * 0.94, 24, z * 0.94], { angle: 50, power: 1.4 });
  for (const [x, z] of oval(158, 139, 20)) k.point([x, 33.4, z], '#e9f1ff', { power: 0.8 });
};
