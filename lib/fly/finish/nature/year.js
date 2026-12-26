/**
 * What the rains and the farmers make of open land through the year, and where: the new green after the rains, straw in the dry months, rice
 * under water (../atlas/earth.js). It belongs to the land and not to whoever flies over it. The atlas has borders; here each of them is some sixty
 * kilometres wide, and no number jumps from one second to the next. How high the land lies plays no part: the shader knows that at each point.
 */
import { EARTH } from '../atlas/earth.js';
import { factsOf, placeOf } from '../atlas/index.js';
import { soft } from '../atlas/soft.js';
import { monthly, rainsAt } from './season.js';

/** [new green, dry straw, share of the fields under water] at a point, each 0..1. */
const byHour = soft((lat, lon, hour) => {
  const { rains, grass, rice } = factsOf(EARTH, placeOf(lat, lon)), ms = hour * 3600000, rained = rainsAt(rains, ms);
  return [rained, grass * (1 - 0.92 * rained), monthly(rice, ms) / 10];
});
export const yearAt = (lat, lon, ms) => byHour(lat, lon, Math.floor(ms / 3600000));

/** The shader gets four points round the eye, this many metres apart, and draws the land between them (natYearAt in ground-materials.js). */
export const PATCH_M = 70000;
export const YEAR_AT = 8; // the first of its twelve numbers in uNatRock: new green, straw and rice, each north-west, north-east, south-west, south-east
/** Writes them into `out`, and the most rice of the four as out[5]: where there is none, the shader does not ask. */
export function writeYear(out, lat, lon, ms) {
  const up = PATCH_M / 2 / 111200, side = up / Math.max(0.1, Math.cos((lat * Math.PI) / 180));
  for (let c = 0; c < 4; c++) { const at = yearAt(lat + (c < 2 ? up : -up), lon + (c % 2 ? side : -side), ms); for (let n = 0; n < 3; n++) out[YEAR_AT + n * 4 + c] = at[n]; }
  out[5] = Math.max(...out.slice(YEAR_AT + 8, YEAR_AT + 12));
}
/** What the shader reads there, for whoever wants to know it here: metres east and south of the eye. */
export function readYear(from, east, south) {
  const x = Math.min(1, Math.max(0, east / PATCH_M + 0.5)), y = Math.min(1, Math.max(0, south / PATCH_M + 0.5)), w = [(1 - x) * (1 - y), x * (1 - y), (1 - x) * y, x * y];
  return [0, 1, 2].map((n) => w.reduce((sum, k, c) => sum + k * from[YEAR_AT + n * 4 + c], 0));
}
