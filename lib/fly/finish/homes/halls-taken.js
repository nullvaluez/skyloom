import { classifyRingsSat, clipRing } from '../../toy-world/worker/geom.js';
import { boxOf, holds, nameOf, parkAt, rectangle, takenHomes } from './taken.js';
import { takenTowers } from './towers/which.js';

/**
 * Which mapped buildings that are no homes HOMES draws: the shops, schools,
 * churches, offices, sheds and flats of suburbs, small towns and the country.
 * Dense quarters and towers stay CITY's. Asked by both workers, so pure.
 */
const EQUATOR = 2 * Math.PI * 6378137, CELLS = 24, WINDOW = 2, DENSE = 0.29, TALL = 18, HIGHEST = 17.5, WIDE_M2 = 3500, MOST = 1500, PAVILION_M2 = 1600;
/** False: CITY draws these buildings as before, and no playing fields or golf courses are painted. Read by both workers. */
export const HALLS_ON = true;
/** Where all low buildings are ours. Elsewhere the map's old towns are not of this kind. */
const inReach = (lat, lon) => (lat > 24 && lat < 72 && lon < -50) || (lat < -10 && lat > -48 && lon > 112);

export const latOf = (y) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** 14))) * 180) / Math.PI;
export const metresOf = (y, extent = 4096) => (EQUATOR / 2 ** 14 / extent) * Math.cos((latOf(y) * Math.PI) / 180);
const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j].x * r[i].y - r[i].x * r[j].y; return Math.abs(a) / 2; };

/** Map(name -> { outer, holes, area (m2), high (m, 0 unknown), park, R: { x, y, w, d, turn } }), all in units of the z14 tile x, y. homes: takenHomes of the same tile. */
export function takenHalls(vt, x14, y14, homes = takenHomes(vt, x14, y14)) {
  const layer = vt?.layers.building, out = new Map();
  if (!HALLS_ON || !layer || !inReach(latOf(y14), ((x14 + 0.5) / 2 ** 14) * 360 - 180)) return out;
  const extent = layer.extent ?? 4096, m = metresOf(y14, extent), unit = extent / CELLS, all = [], cover = new Float64Array(CELLS * CELLS), tall = new Float64Array(CELLS * CELLS);
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i), p = f.properties; if (f.type !== 3 || p.hide_3d) continue;
    const high = p.render_height === 5 && p.height == null ? 0 : (p.render_height ?? p.height ?? 0), up = (p.render_min_height ?? 0) > 0.5;
    for (const { outer, holes } of classifyRingsSat(f.loadGeometry().map((r) => clipRing(r, extent)).filter((r) => r.length >= 3))) {
      const a = (area(outer) - holes.reduce((s, h) => s + area(h), 0)) * m * m, b = boxOf(outer), X = Math.min(CELLS - 1, Math.floor((b[0] + b[2]) / 2 / unit)), Y = Math.min(CELLS - 1, Math.floor((b[1] + b[3]) / 2 / unit)), c = Math.max(0, Y) * CELLS + Math.max(0, X);
      cover[c] += Math.min(a, WIDE_M2); if (high > TALL) tall[c] += Math.min(a, WIDE_M2);
      if (!up) all.push({ outer, holes, area: a, high, X, Y });
    }
  }
  const fields = []; const l = vt.layers.aeroway; for (let i = 0; i < (l?.length ?? 0); i++) { const f = l.feature(i); if (f.type === 3 && (f.properties.class === 'aerodrome' || f.properties.class === 'heliport')) for (const r of f.loadGeometry()) fields.push([boxOf(r), r]); }
  const towers = takenTowers(vt, x14, y14).names, cell = (unit * m) ** 2, inPark = parkAt(vt, m); let packed = 0;
  for (const h of all) {
    if (h.area < 22 || h.high > HIGHEST) continue;
    let sum = 0, high = 0, n = 0; for (let j = Math.max(0, h.Y - WINDOW); j <= Math.min(CELLS - 1, h.Y + WINDOW); j++) for (let i = Math.max(0, h.X - WINDOW); i <= Math.min(CELLS - 1, h.X + WINDOW); i++) { sum += cover[j * CELLS + i]; high += tall[j * CELLS + i]; n++; }
    const R = rectangle(h.outer), park = h.area < PAVILION_M2 && inPark(R.x, R.y); // however near the towers stand
    if (!park && (sum / n / cell > DENSE || high > 0.3 * sum)) { packed++; continue; }
    const name = nameOf(h.outer); if (homes.has(name)) continue;
    if (fields.some(([b, r]) => R.x > b[0] && R.x < b[2] && R.y > b[1] && R.y < b[3] && holds(r, R.x, R.y))) continue; // AIRPORTS builds inside its fence
    out.set(name, { outer: h.outer, holes: h.holes, area: h.area, high: h.high, park, R, tower: towers.has(name) }); // tower: towers/ builds it, near and far; its lawn, its sign and its lamps are the hall's
  }
  return out.size > MOST || packed > 0.45 * all.length ? new Map([...out].filter(([, h]) => h.park)) : out; // a city with a park in it is still a city: only what stands in the park is ours
}

/** The mapped homes of a tile that far-homes.js draws from two kilometres on: HOMES' own, and in a dense old quarter of small houses, whose near side is CITY's, those as well: { homes, dense }. */
export function farTaken(vt, x14, y14) {
  const homes = takenHomes(vt, x14, y14); if (homes.size || !inReach(latOf(y14), ((x14 + 0.5) / 2 ** 14) * 360 - 180)) return { homes, dense: false };
  const all = takenHomes(vt, x14, y14, true); return { homes: all, dense: all.size > 0 };
}

/** CITY's side: the admitted footprints without what HOMES draws. tile: the building worker's context. Halls leave its detailed ring only; its far boxes of them are marked and give way where the halls stand (hall-cover.js). */
export function dropHomes(items, { vt, z, x, y, detail }) {
  if (z !== 14) return;
  const near = detail === 'sat-buildings', homes = near ? takenHomes(vt, x, y) : farTaken(vt, x, y).homes, halls = takenHalls(vt, x, y, homes), towers = takenTowers(vt, x, y).names;
  if (homes.size || halls.size || towers.size) for (let i = items.length - 1; i >= 0; i--) { const name = nameOf(items[i].polys[0].outer); if (homes.has(name) || towers.has(name) || (near && halls.has(name))) items.splice(i, 1); else if (halls.has(name)) items[i].hall = true; }
}
