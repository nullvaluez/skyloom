/**
 * Where each aircraft ends: nose, wing tip, tail tip and top of the fin in metres from the origin of its model (x right,
 * y up, z aft; the left side is the same), wheels up. For cameras that keep all of it in the picture. Measured from the
 * models; verify-flight.mjs holds them to it.
 */
import { airlinerRows } from '../../aircraft/airliners.js';
const ENDS = {
  bane: [[0,0,-13],[25.8,.56,9.74],[25.3,.48,11.98],[0,0,13],[0,2.34,-6.7]],
  shrike: [[0,-.3,-10.4],[7.6,-.04,4.05],[5.08,-.138,9.04],[3.89,2.68,7.26],[0,.11,10.4]],
  ...airlinerRows((r, f) => f.outline),
  fighter: [[0, -0.3, -10.5], [7, 0, 4], [4.9, -0.1, 10], [3.3, 2.8, 6.7]],
  military: [[0, -0.3, -8.9], [6.8, 0, 4.7], [4.3, 0, 8.4], [3.8, 2.2, 6.8]],
  'warbird-jet': [[0, -0.5, -6.5], [4.3, -0.2, 4.3], [4.3, -0.2, 4.5], [0, 2.4, 6]],
  'warbird-prop': [[0, 0, -4.4], [5.7, -0.1, -0.9], [2, 0.2, 4.5], [0, 1.2, 5.3]],
  prop: [[0, 0, -4], [5.5, 1.3, -0.6], [1.7, 0.3, 4.6], [0, 1.8, 4.8]],
  glider: [[0, -0.1, -2.7], [9, 1.4, 0.1], [1.3, 1.3, 4.9], [0, 1.3, 5]],
  bizjet: [[0, -0.4, -10], [9.5, 1, 3.5], [3.4, 4, 9.9], [0, 4.3, 7.4]],
  airliner: [[0, -0.7, -28.4], [30.1, 2.1, 12], [9.9, 1.9, 28.5], [0, 12.1, 26]],
  cargo: [[0, -1, -35.3], [32.2, 2.8, 14.2], [11.1, 2.8, 34.2], [0, 13.9, 29.9]],
  'flying-wing': [[0, 0.1, -9], [22, 0.4, 5.7], [22, 0.3, 8.9], [0, 1.7, -3.1]],
  f35: [[0, -0.2, -8.1], [5.4, 0, 1.8], [3.4, 0, 7.4], [2.4, 2.3, 4.4]],
  c17: [[0, -1, -26.5], [25.9, 4.8, 6.1], [9.9, 11.6, 26.4], [0, 12.4, 19.3]],
  concorde: [[0, -1, -31.9], [12.8, -1.5, 19.4], [0, 0.9, 29.8], [0, 6.8, 26.3]],
};
const both = (ends) => ends.flatMap(([x, y, z]) => (x ? [[-x, y, z], [x, y, z]] : [[x, y, z]]));
const OUTLINES = Object.fromEntries(Object.entries(ENDS).map(([id, ends]) => [id, both(ends)]));
export const outlineOf = (id) => OUTLINES[id] ?? OUTLINES.fighter;
