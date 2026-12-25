import { circle } from '../kit.mjs';

/**
 * Sydney Tower, Donald Crone 1981: 309 m, a shaft of 6.7 m held by 56 cables that twist round it into a waist, a golden turret of
 * nine storeys with its deck at 250.5 m (Wikipedia). Place, the turret's 28.8 m and the roof of 44 m it stands on: the map.
 */
const GOLD = { sheet: 'metal', tint: '#d9a441', metal: 0.75, rough: 0.9, lit: 0.28 }, PALE = { sheet: 'steel', tint: '#e3e4e0', lit: 0.12 }, BAND = { sheet: 'panes', tint: '#ffdf9e', glow: 0.5, group: 1 };
export default function build(k) {
  const near = k.lod === 0, sides = [40, 20, 10][k.lod];
  k.solid('shaft', () => k.use({ sheet: 'concrete', tint: '#d9d6cc', lit: 0.1 }).lathe([[3.35, 40], [3.35, 238]], { sides: near ? 20 : 8 }));
  k.solid('turret', () => { for (const [s, p] of [[GOLD, [[3.4, 234], [11.4, 241.6]]], [BAND, [[11.4, 241.6], [12.2, 244]]], [GOLD, [[12.2, 244], [12.9, 246]]], [BAND, [[12.9, 246], [13.6, 248.6]]], [GOLD, [[13.6, 248.6], [14.2, 250.4]]], [BAND, [[14.2, 250.4], [14.4, 253]]], [GOLD, [[14.4, 253], [14.4, 255.4], [11.6, 256.2]]], [BAND, [[11.6, 256.2], [11.6, 258.4]]], [GOLD, [[11.6, 258.4], [11.9, 263.4], [9.6, 264.2], [9.6, 268], [2.6, 268.6]]]]) k.use(s).lathe(p, { sides }); });
  k.solid('mast', () => k.use(PALE).lathe([[2.5, 268], [2.5, 279], [1.5, 280], [1.5, 294], [0.6, 295], [0.6, 308], [0.1, 309]], { sides: near ? 10 : 6 }));
  if (k.lod) return;
  k.use(PALE); for (const [x, z] of circle(9.3, 24)) k.box(0.12, 1.3, 0.12, [x, 268, z], { top: false }); // the rail of the roof walk
  for (let i = 0; i < 28; i++) for (const t of [-1, 1]) { const a = (i / 28) * 2 * Math.PI, b = a + t * 1.25; k.wire([3.9 * Math.cos(a), 235, 3.9 * Math.sin(a)], [8.4 * Math.cos(b), 44, 8.4 * Math.sin(b)], 0.055, '#a9acac'); }
  k.point([0, 309.6, 0], '#ff2a12', { power: 2, kind: 1 });
  for (const [x, z] of circle(14.6, 4)) k.point([x, 254.6, z], '#ff2a12', { power: 1.2, kind: 1 });
}
