import { Vector3 } from 'three';
import { DESTINATIONS } from '../../destinations.js';
import { FINISH_PHYSICS_CFG, FINISH_PHYSICS_ON } from '../../finish-line.js';
import { departureCatalog } from '../../scenic-places.js';
import { WATERS, startAt } from '../physics/ship/places.js';
import { onSphere } from './globe.js';

/**
 * Every place the map knows, once: { key, name, sub, kind, lat, lon, tz, dest, at, rank }. rank decides from how far a
 * place is seen and who gives way when names collide: 0 a featured place, 1 the player's own, 2 a great city, and so on.
 */
const GREAT = 303; // the first part of the list of cities is the capitals and the harbours of the world
export const SEEN_FROM = [Infinity, Infinity, 1.5e7, 5e6, 1.9e6, 9e5]; // metres, by rank
const KIND = { landmark: 3, hotspot: 3, military: 4, city: 4, airport: 5 };

let all = null;
export function mapPlaces() {
  if (all) return all;
  const catalog = departureCatalog();
  const featured = new Map(DESTINATIONS.map((d) => [catalog.entry(d)?.key, d]));
  let cities = 0;
  all = catalog.entries.map((e) => {
    const dest = featured.get(e.key) ?? null;
    const great = e.kind === 'city' && cities++ < GREAT;
    return { key: e.key, name: e.name, sub: dest?.region ?? e.sub ?? null, kind: e.kind, lat: e.lat, lon: e.lon, tz: dest?.tz ?? e.tz, search: e.search, dest, at: onSphere(e.lat, e.lon, new Vector3()), rank: dest ? 0 : great ? 2 : KIND[e.kind] ?? 4 };
  });
  if (FINISH_PHYSICS_ON && FINISH_PHYSICS_CFG.ship !== false) all.push(...WATERS.map((w) => ({ key: `ship:${w.id}`, name: 'Aircraft carrier', sub: w.name, kind: 'ship', lat: w.lat, lon: w.lon, tz: w.tz, search: `aircraft carrier ship ${w.name}`.toLowerCase(), dest: null, at: onSphere(w.lat, w.lon, new Vector3()), rank: 2, water: w }))); // PHYSICS
  return all;
}
export const placeByKey = (key) => mapPlaces().find((p) => p.key === key) ?? null;

/** Any point of the Earth as a place to go to. name: what lies near it. */
export const groundPlace = (lat, lon, name, tz) => ({ key: `ground:${lat.toFixed(3)},${lon.toFixed(3)}`, name, sub: null, kind: 'ground', lat, lon, tz, dest: null, at: onSphere(lat, lon, new Vector3()), rank: 1 });

/** Where a flight to it begins: the authored start of a featured place, else high enough beside it, looking at it. */
export function startOf(place) {
  if (place.kind === 'house') return place.start; // ADDRESS (address/finder.js)
  if (place.kind === 'ground') return { lat: place.lat, lon: place.lon, altM: 1200, headingDeg: 0 };
  return place.water ? startAt(place.water) : departureCatalog().destination(place.key);
}

const RAD = Math.PI / 180;
/** Great-circle distance in kilometres. */
export function kmBetween(a, b) {
  const s = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** The next of these places to the west (-1) or the east (1): near, and not far off to the north or south. */
export function hop(from, list, dir) {
  let best = null, least = Infinity;
  for (const p of list) {
    if (p.key === from.key) continue;
    const east = (((p.lon - from.lon) * dir) % 360 + 360) % 360, north = Math.abs(p.lat - from.lat);
    if (east < 0.05) continue;
    const cost = east + north * 0.6;
    if (cost < least) { least = cost; best = p; }
  }
  return best;
}
