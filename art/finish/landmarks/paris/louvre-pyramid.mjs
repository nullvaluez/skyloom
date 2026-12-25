/**
 * The Louvre's pyramid, I. M. Pei 1989: 21.6 m high on a square of 34 m, 673 panes in lozenges on a web of steel, with three small ones
 * of 5 m round it (Wikipedia). Place and bearing: the map. Lit from below through the glass.
 */
const GLASS = { sheet: 'glassweb', tint: '#ffe3b4', glow: 0.42, group: 1, metal: 0.6 }, BASIN = { sheet: 'granite', tint: '#6d6a66' };
export default function build(k) {
  const near = k.lod === 0, pyramid = (half, high, [x, z], n) => k.at([x, 0, z], 0, () => { for (let i = 0; i < 4; i++) k.at([0, 0, 0], i * 90, () => k.use(GLASS).face([[-half, 0.4, half], [half, 0.4, half], [0, high, 0]], [[0, 0], [n, 0], [n / 2, n / 2]])); if (near) for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.use({ sheet: 'stainless', tint: '#c9ced2' }).beam([a * half, 0.4, b * half], [0, high, 0], 0.16); });
  k.solid('pyramid', () => pyramid(17.7, 21.6, [0, 0], 9));
  k.solid('small', () => { for (const p of [[-27, 0], [0, 27], [0, -27]]) pyramid(3.9, 5, p, 2.4); k.use(BASIN).box(36.6, 0.42, 36.6, [0, 0, 0]); for (const [x, z, yaw] of [[-23, 23, 0], [-23, -23, 0], [23, 24, 0], [23, -24, 0]]) k.box(15, 0.4, 15, [x, 0, z], { yaw: yaw + 45 }); });
  if (!near) return;
  for (const [x, z] of [[-30, -30], [30, -30], [30, 30], [-30, 30], [0, 38], [0, -38]]) k.point([x, 3.4, z], '#ffd9a2', { power: 0.8 }), k.lamp([x, 3.2, z], [x * 0.8, 0, z * 0.8], { angle: 64, power: 0.8 });
}
