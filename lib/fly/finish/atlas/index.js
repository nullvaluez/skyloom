import { BORDERS } from './borders.js';
import { CITIES, FAMILIES, REGIONS } from './regions.js';

/**
 * THE ATLAS: where on Earth is this, and what is it like there?
 *
 *   const place = placeOf(lat, lon);           // { country, region, climate, city, chain }
 *   const roads = factsOf(ROADS, place);       // ROADS from './roads.js'
 *
 * Plain data without network, the same in the page, in a worker and in Node. Ask
 * once a tile. A subject has one file of its own (houses, towers, blocks, roads,
 * earth, trees, life, water, air, sound); import only those you need, a worker
 * carries what it imports. A table names facts under `world`, a climate
 * (`~desert`), a family, a country (`GBR`), a region or a city, and a place gets
 * all that hold it, the narrower ones on top. all.js puts every subject together
 * for tools.
 *
 * What the photograph and the map say is always right. The atlas only answers
 * where both are silent.
 */
const { step, wide, top, digits, base } = BORDERS;
const VALUE = new Uint8Array(128); for (let i = 0; i < digits.length; i++) VALUE[digits.charCodeAt(i)] = i;
const KEYS = Object.keys(REGIONS), PAIRS = BORDERS.pairs.split(' ').map((s) => { const region = s.replace(/^[A-Z]{3}/, ''); return { country: s.slice(0, s.length - region.length) || null, region: KEYS[region] }; });

let rows = null;
const read = new Map(); // a row's runs: [end, pair, end, pair, ...]
function rowOf(y) {
  if (read.has(y)) return read.get(y);
  rows ??= BORDERS.rows.split(',');
  let t = y; while (t > 0 && !rows[t]) t--; // an empty row is the one above it
  const out = [], text = rows[t]; let v = -1, pair = -1, end = 0;
  for (let i = 0; i < text.length; i++) {
    const d = VALUE[text.charCodeAt(i)];
    if (d >= base) { v = v < 0 ? d - base + 1 : v * base + d - base + 1; continue; }
    const n = v < 0 ? d : v * base + d; v = -1;
    if (pair < 0) pair = n; else { end += n; out.push(end, pair); pair = -1; }
  }
  read.set(y, out);
  return out;
}
function cellAt(lat, lon) {
  if (lat < top - step * rows0()) return null;
  const y = Math.max(0, Math.floor((top - lat) / step)), x = Math.floor((((lon + 180) % 360) + 360) % 360 / step) % wide, runs = rowOf(y);
  let a = 0, b = runs.length / 2 - 1; while (a < b) { const m = (a + b) >> 1; if (x < runs[m * 2]) b = m; else a = m + 1; }
  return PAIRS[runs[a * 2 + 1]];
}
let count = 0; const rows0 = () => (count ||= BORDERS.rows.split(',').length);

const chains = new Map();
/** From the widest to the narrowest name that holds a place. */
function chainOf(country, region, city) {
  const name = `${country}|${region}|${city}`; if (chains.has(name)) return chains.get(name);
  const up = []; for (let k = REGIONS[region][0]; k && k !== 'world'; k = REGIONS[k]?.[0] ?? FAMILIES[k]) up.unshift(k);
  const chain = ['world', `~${REGIONS[region][1]}`, ...up, ...(country ? [country] : []), region, ...(city ? [city] : [])];
  chains.set(name, chain);
  return chain;
}
const KM = 111.2, unit = (seed, n) => { let h = Math.imul(seed ^ (n * 0x9e3779b1), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/**
 * The place at a point: { lat, lon, country (three letters, null at sea), region, climate, city (or null), chain }.
 *
 * `seed` (a whole number, of a tile or a house) softens the borders inside a country: up to some 30 km from one, a share of the seeds falls
 * on the other side. The border of a country stays where it is. Leave it out where neighbours must agree, for the side of the road, say.
 */
export function placeOf(lat, lon, seed = null) {
  const own = cellAt(lat, lon) ?? { country: 'ATA', region: 'antarctica' }; let { country, region } = own, city = null;
  const near = seed === null ? 1 : 0.88 + 0.24 * unit(seed, 3);
  for (const [key, [la, lo, km, of]] of Object.entries(CITIES)) {
    if (key === 'manhattan' ? inManhattan(lat, lon) : Math.abs(lat - la) * KM < km * near && Math.hypot(lat - la, (lon - lo) * Math.cos(la * Math.PI / 180)) * KM < km * near) { city = key; region = of; break; }
  }
  if (seed !== null && !city) {
    const r = 0.27 * Math.sqrt(unit(seed, 1)), a = unit(seed, 2) * 2 * Math.PI, other = cellAt(lat + r * Math.cos(a), lon + (r * Math.sin(a)) / Math.max(0.2, Math.cos(lat * Math.PI / 180)));
    if (other && other.country === country) region = other.region;
  }
  return { lat, lon, country, region, climate: REGIONS[region][1], city, chain: chainOf(country, region, city) };
}
/** Manhattan's shoreline as two lines of longitude against latitude. */
function inManhattan(lat, lon) {
  if (lat < 40.7 || lat > 40.88) return false;
  const t = (lat - 40.7) / 0.18;
  return lon > -74.02 + t * 0.08 && lon < -73.972 + t * 0.06;
}

const merged = new WeakMap();
/** What a subject's table says about a place: one frozen record. The same record for the same region, so it may serve as a key. */
export function factsOf(table, place) {
  if (!merged.has(table)) merged.set(table, new Map());
  const known = merged.get(table); let facts = known.get(place.chain);
  if (!facts) { facts = Object.freeze(Object.assign({}, ...place.chain.map((k) => table[k]))); known.set(place.chain, facts); }
  return facts;
}
/** Is `name` (a region, family, country, city or `~climate`) one of those that hold the place? */
export const isIn = (place, name) => place.chain.includes(name);
