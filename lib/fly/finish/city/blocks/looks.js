import { factsOf, placeOf } from '../../atlas/index.js';
import { CITY_LOOK } from '../../atlas/city-look.js';
import { FAMILIES, FAMILY } from '../families.js';

/**
 * The look of a great city (atlas/city-look.js) for the workers and the library.
 * lookAt(x, y) takes Web Mercator metres, y to the north. Neighbours in a block
 * get the same facts, and the border of a city runs from block to block.
 */
const CELL = 150, HALF = 20037508.343, KEEP = 40000, known = new Map();
export function lookAt(x, y) {
  const i = Math.floor(x / CELL), j = Math.floor(y / CELL), key = i * 2097152 + j; let facts = known.get(key);
  if (facts === undefined) {
    if (known.size > KEEP) known.clear();
    const lat = (Math.atan(Math.sinh(((j + 0.5) * CELL * Math.PI) / HALF)) * 180) / Math.PI, lon = ((i + 0.5) * CELL * 180) / HALF;
    facts = factsOf(CITY_LOOK, placeOf(lat, lon, (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0)); known.set(key, facts);
  }
  return facts;
}
/** The same by latitude and longitude, without the soft border: for the player. */
export const lookNear = (lat, lon) => factsOf(CITY_LOOK, placeOf(lat, lon));

const parsed = new Map(), HOME = 'home', FLAT = 'flat', OFFICE = 'office', KINDS = [HOME, FLAT, FLAT, OFFICE, null, null, HOME, null]; // building-profiles.js family
const read = (text) => { if (!parsed.has(text)) parsed.set(text, text.split('|').map((band) => band.trim().split(/\s+/).map((n) => { if (FAMILY[n] === undefined) throw new Error(`city look: no family ${n}`); return FAMILY[n]; }))); return parsed.get(text); };
/** The fronts a look names for a kind of building and a height band, or null: then its region says. */
export const frontsOf = (look, kind, band) => { const text = look?.fronts?.[KINDS[kind]]; return text ? read(text)[band] : null; };
/** Every facade family a look can show. */
export const familiesOfLook = (look) => [...new Set([...Object.values(look?.fronts ?? {}).flatMap((t) => read(t).flat()), ...(look?.bare ? [FAMILY[look.bare]] : [])])];
export const isRaw = (family) => FAMILIES[family].name === 'raw_brick';

/** [piece, how many] on a flat roof as the look wants it: `top` { piece: [share of roofs, square metres to one more, least height, greatest height] }. */
export function topOf(top, { H, area }, r, PIECE) {
  const list = []; let k = 40;
  for (const [name, [share, per = 1e9, low = 0, high = 1e9]] of Object.entries(top)) { k += 3; if (H >= low && H < high && r(k) < share) list.push([PIECE[name], Math.min(40, 1 + Math.floor((area / per) * (0.6 + 0.8 * r(k + 1))))]); }
  return list;
}
