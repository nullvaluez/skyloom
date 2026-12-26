import { CITY_HEIGHT_BYTES, CITY_HEIGHT_PAD, CITY_HEIGHT_SIZE, decodeCityHeight } from '../../../city-height-grid.mjs';
import { factsOf, placeOf } from '../../atlas/index.js';
import { CITY_LOOK } from '../../atlas/city-look.js';
import { settleRuins } from '../../homes/ruins/find.js';
import { slowLane } from '../../../slow-lane.js';
import { grow } from './grow.js';

/**
 * A decoded z14 tile as the map would be if it knew every house (grow.js). For
 * every worker that reads buildings: the same tile grows the same houses in each.
 * Ruins among its buildings are taken out first (homes/ruins/find.js).
 * Waits for the survey of heights, WAIT_MS at most; without it the look's own height counts. Its source is an ocean away: when it does not
 * answer, nobody asks again for AGAIN_MS, or tile after tile of a city would wait as long.
 */
const WAIT_MS = 6000, AGAIN_MS = 60000, KEEP = 24, surveys = new Map();
function surveyOf(X, Y) {
  const key = `${X},${Y}`, had = surveys.get(key);
  if (had && !(performance.now() - had.failed > AGAIN_MS)) return had.bytes;
  const one = { failed: NaN }, ask = () => fetch(`/api/city-height?v=1&x=${X}&y=${Y}`, { signal: stop.signal }).then(async (r) => (r.ok ? new Uint8Array(await r.arrayBuffer()) : null)), stop = new AbortController();
  one.bytes = Promise.race([slowLane(ask, 'height').catch(() => null), new Promise((go) => { setTimeout(() => { stop.abort(); go(null); }, WAIT_MS); })])
    .then((b) => { if (b?.length === CITY_HEIGHT_BYTES) return b; one.failed = performance.now(); return null; });
  surveys.set(key, one);
  if (surveys.size > KEEP) surveys.delete(surveys.keys().next().value);
  return one.bytes;
}
export async function completeTile(vt, z, x, y) {
  if (z !== 14) return vt;
  settleRuins(vt, x, y);
  const n = 2 ** z, side = (40075016.686 / n) * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n)))), known = new Map();
  /** Facts by the 300 m: a border between two ways of building is soft enough so. */
  const lookAt = (px, py) => {
    const i = Math.floor(px / 300), j = Math.floor(py / 300), key = i * 64 + j; let facts = known.get(key);
    if (!facts) { const u = (x + ((i + 0.5) * 300) / side) / n, v = (y + ((j + 0.5) * 300) / side) / n; facts = factsOf(CITY_LOOK, placeOf((Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180) / Math.PI, u * 360 - 180, Math.imul(x * 64 + i, 73856093) ^ Math.imul(y * 64 + j, 19349663))); known.set(key, facts); }
    return facts;
  };
  if (![[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].some(([a, b]) => lookAt(a * side, b * side)?.grow)) return vt;
  const bytes = await surveyOf(x >> 3, y >> 3), S = CITY_HEIGHT_SIZE / 8;
  const survey = (px, py) => {
    if (!bytes) return null;
    const a = Math.max(0, ((x & 7) + px / side) * S + 0.5), b = Math.max(0, ((y & 7) + py / side) * S + 0.5), i = Math.floor(a), j = Math.floor(b), s = a - i, t = b - j, h = (q, r) => decodeCityHeight(bytes[Math.min(CITY_HEIGHT_PAD - 1, r) * CITY_HEIGHT_PAD + Math.min(CITY_HEIGHT_PAD - 1, q)]);
    return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t;
  };
  vt.grown = grow(vt, { m: side / 4096, seed0: x * 31 + y, lookAt, survey });
  return vt;
}
