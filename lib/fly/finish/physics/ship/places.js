import { mercatorScale } from '../../../coords.js';

/** Where a ship is always to be found: open water near places one flies to anyway. `clear`: true metres round the place without land or shallows; `shore`: where the city lies from there, deg. */
export const WATERS = Object.freeze([
  { id: 'san-francisco', name: 'Off the Golden Gate', lat: 37.735, lon: -122.655, clear: 8000, shore: 75, tz: 'America/Los_Angeles' },
  { id: 'rio', name: 'Off Copacabana', lat: -23.14, lon: -43.1, clear: 8500, shore: 335, tz: 'America/Sao_Paulo' },
  { id: 'new-york', name: 'Off Long Beach', lat: 40.445, lon: -73.7, clear: 9000, shore: 317, tz: 'America/New_York' },
  { id: 'oahu', name: 'Off Diamond Head', lat: 21.15, lon: -157.83, clear: 8500, shore: 5, tz: 'Pacific/Honolulu' },
  { id: 'sydney', name: 'Off Sydney Heads', lat: -33.87, lon: 151.4, clear: 9000, shore: 273, tz: 'Australia/Sydney' },
]);
const SEEN = 32000; // m from which the ship is there
const R = 6378137;
const RAD = Math.PI / 180;

export const placeOf = ({ lat, lon }) => [R * lon * RAD, -R * Math.asinh(Math.tan(lat * RAD))];
export const geoOf = (x, z) => ({ lat: Math.atan(Math.sinh(-z / R)) / RAD, lon: x / R / RAD });
/** Where a flight to one begins: 4 km off on the side of the city, the ship ahead. */
export const startAt = ({ lat, lon, shore }) => ({ lat: lat + (4000 * Math.cos(shore * RAD)) / 111320, lon: lon + (4000 * Math.sin(shore * RAD)) / (111320 * Math.cos(lat * RAD)), altM: 300, headingDeg: (shore + 180) % 360 });
/** The water nearest to a scene position and how far it is, m. */
export function nearestWater({ x, z }) {
  let best = null;
  for (const water of WATERS) { const [wx, wz] = placeOf(water), metres = Math.hypot(wx - x, wz - z) / mercatorScale(water.lat); if (!best || metres < best.metres) best = { water, metres }; }
  return best;
}
export const shipNear = (pos) => nearestWater(pos).metres < SEEN;
