import { ASIA } from './asia.js';
import { CIVIC } from './civic.js';
import { INDIA } from './india.js';
import { ISLAM } from './islam.js';
import { Mason } from './mason.js';
import { ORTHODOX } from './orthodox.js';
import { WEST } from './west.js';
import { hash } from '../../land/streets.js';

export const FORMS = { ...WEST, ...ORTHODOX, ...ISLAM, ...INDIA, ...ASIA, ...CIVIC };
const SPAN = (2 * Math.PI * 6378137) / 2 ** 14, N = 2 ** 14;

/** The towers of a tile (which.js) as geometry for store.js: { n, bytes, mass, fine, list }, places in map metres from `base`, or null. */
export function buildTowers(list, x14, y14, [bx, bz]) {
  if (!list.length) return null;
  const m = new Mason(), ox = (x14 - N / 2) * SPAN - bx, oz = (y14 - N / 2) * SPAN - bz;
  for (const q of list) { m.site(ox + (q.x / 4096) * SPAN, oz + (q.y / 4096) * SPAN, q.turn, q.seed, Math.hypot(q.W, q.D) / 2); FORMS[q.form](m, { ...q.more, W: q.W, D: q.D, area: q.area, high: q.high, big: q.big, r: (n) => hash(q.seed, n * 7919 + 13) }); m.done(); }
  return m.arrays();
}
