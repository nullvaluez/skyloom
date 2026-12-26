import { MODE } from './modes.js';

/** How far from a group's place its members can stand, m. */
const wideOf = (g) => {
  const { mode, p, wide } = g.row; if (mode === MODE.line || mode === MODE.ski) return g.p[2] / 2; if (mode === MODE.stream) return g.p[2] * 0.8 + g.p[3] / 2;
  return (g.wide ?? wide) * 1.7 + (mode === MODE.balloon || mode === MODE.sail || mode === MODE.leap || mode === MODE.whale || mode === MODE.trek ? p[0] + p[1] / 2 : 0);
};
/**
 * Can one of this group be so far from the eye that a level of [from, to] metres draws it? px, pz: where the group is on the map; eye: x, z on
 * the map, y over the sea; k: map metres a true metre. Heights count from the sea on both sides: a herd on a plain at 1,500 m once counted as a
 * kilometre farther off than it was, and nothing nearer than four hundred metres was ever drawn.
 */
export function inBand(g, px, pz, x, y, z, k, [from, to]) {
  const { mode } = g.row, d = Math.hypot(px - x, pz - z) / k, r = wideOf(g) + g.v * 0.5 + 60, tall = mode === MODE.line || mode === MODE.ski || mode === MODE.balloon || g.level === undefined ? 1e6 : 120, up = tall > 1e5 ? 0 : Math.abs(y - g.level);
  return Math.hypot(Math.max(0, d - r), Math.max(0, up - tall)) <= to && Math.hypot(d + r, up + tall) >= from;
}
