import { workshop } from '../pace/workshop.js';
import { mapPlaces } from '../screens/map-places.js';
import { hoursAhead } from '../newyear/when.js';
import { onSphere } from '../screens/globe.js';
import { ENGLISH, address, say } from '../numbers/names.js';
import { Vector3 } from 'three';
import { readAsk } from './ask.js';
import { STATES, townKey } from './places.js';

/** The page's side of the search: who is asked, and what comes of it as a place of the map. The work is done beside the page (find.jobs.js). */
const hand = () => workshop.kind('address', { most: 1, restMs: 45000, patienceMs: 60000, open: () => new Worker(new URL('./find.hand.js', import.meta.url), { type: 'module' }) });
const TABLE = '/finish/address/us.bin';

/** ask: readAsk(text). near: { lat, lon } the globe shows; said, signal: workshop.js. */
export function findAddress(ask, { near = null, said, signal } = {}) {
  const key = ask.town && townKey(ask.town), world = key && !ask.state ? mapPlaces().filter((p) => p.kind === 'city' && townKey(p.name) === key).map(({ name, lat, lon }) => ({ name, lat, lon })) : [];
  return hand().ask('address', 'find', { ask, near: near && { lat: near.lat, lon: near.lon }, world, table: TABLE }, { said, signal });
}
export const roofAt = (lat, lon, reach) => hand().ask('address', 'roof', { lat, lon, reach });
export const roofsOf = (x, y) => hand().ask('address', 'roofs', { x, y });
export const groundAt = (lat, lon) => hand().ask('address', 'ground', { lat, lon });

/** The names of a find, as they are to be read. */
export function namesOf({ number = '', street = '', town = '', zip = '', state = '', country = 'US' }) {
  const english = ENGLISH.has(country), road = street ? say(street, english) : '', city = town ? say(town, false) : '';
  return { name: address({ number, street: road, country }), street: road, town: city, region: STATES[state] ?? '', sub: [city, STATES[state] ?? ''].filter(Boolean).join(', ') || zip };
}
/** A find, or a place somebody pointed at, as a place of the map: { ..., kind: 'house', house: what pin.js keeps }. `start`: where a flight to it begins, 3 km off, 1,000 feet over the ground, the sun behind. */
export function housePlace(h) {
  const n = namesOf(h), called = h.name === 'This place' && h.ring ? 'This house' : h.name, name = called || n.name || (h.ring ? 'This house' : 'This place'), { lat, lon } = h, ground = Number.isFinite(h.ground) ? h.ground : null, south = lat >= 0 ? -1 : 1;
  const house = { lat, lon, ground, ring: h.ring ?? null, on: h.on ?? 'point', number: h.number ?? '', street: n.street || h.street || '', town: n.town || h.town || '', region: n.region || h.region || '', country: h.country || 'US', name };
  return { key: `house:${lat.toFixed(5)},${lon.toFixed(5)}`, name, sub: [house.town, house.region].filter(Boolean).join(', ') || n.sub || null, kind: 'house', lat, lon, tz: hoursAhead(lat, lon), dest: null, at: onSphere(lat, lon, new Vector3()), rank: 1, house, start: { id: `house:${lat.toFixed(5)},${lon.toFixed(5)}`, poiKey: null, kind: 'house', name, region: house.town || null, lat: lat + (south * 3000) / 111320, lon, centerLat: lat, centerLon: lon, altM: (ground ?? 300) + 305, headingDeg: south < 0 ? 0 : 180, groundM: null, clearM: null, tz: hoursAhead(lat, lon) } };
}
export { readAsk };
