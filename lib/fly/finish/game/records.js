import { COURSES } from './catalog.js';
import * as now from './now.js';
import { bestRow, betterMedal, subscribeRuns, tellRuns } from './saves.js';

/** What the title, the globe and the journal ask GAME (SCREENS's shapes). Cheap enough to call when a screen opens. */

/** Every line and every landing there is, with what the player holds on it. runtime.run.start(id) begins it. */
export const courses = () => COURSES.map(({ id, place, name, km, kind = 'line', lat, lon }) => {
  const best = bestRow(id);
  return { id, placeId: place, name, kind, lat, lon, lenKm: km, medal: best?.medal ?? null, bestMs: best?.ms ?? null, bestScore: best?.score ?? null };
});
/** The best medal of each place that has a line: how brightly it shines on the globe. */
export function medals() {
  const out = {};
  for (const c of courses()) out[c.placeId] = betterMedal(out[c.placeId] ?? null, c.medal);
  return out;
}
/** What the real sun and weather offer this minute, three lines at most: [{ placeId, text, untilMs, start }]. Subscribers hear of new weather. */
export const nowOnEarth = () => now.nowOnEarth(tellRuns);
export const subscribeRecords = subscribeRuns;
