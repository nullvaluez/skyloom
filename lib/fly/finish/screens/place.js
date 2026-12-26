import { nearestFeatured } from '../../flight-plan.js';
import { OPERATIONS_AIRPORTS } from '../../operations-airports.js';
import { airportLabel } from '../../ops-labels.mjs';
import { CITIES } from '../../poi';
import { hoursAhead } from '../newyear/when.js';

const RAD = Math.PI / 180;
export function km(lat1, lon1, lat2, lon2) {
  const x = (lon2 - lon1) * 111.32 * Math.cos(((lat1 + lat2) / 2) * RAD);
  return Math.hypot((lat2 - lat1) * 111.32, x);
}

/** The time of day at a place, in hours: 13.5 is half past one. */
export function hoursAt({ tz, lat, lon }) {
  const ms = globalThis.window?.__flySunOverride ?? Date.now(), now = ms / 36e5 + (Number.isFinite(lat) ? hoursAhead(lat, lon, ms) : Number.isFinite(tz) ? tz : Math.round(lon / 15));
  return ((now % 24) + 24) % 24;
}

/** The place a position belongs to: a featured destination, an airfield, or the nearest known city. tz: hours ahead of Greenwich there today, summer time included. */
export function placeAt(lat, lon) {
  const tz = hoursAhead(lat, lon);
  const d = nearestFeatured(lat, lon, 25);
  if (d) return { key: d.id, destId: d.id, name: d.name, region: d.region, blurb: d.blurb, tz };
  for (const a of OPERATIONS_AIRPORTS) {
    const p = a.a;
    if (p && km(lat, lon, p.lat, p.lon) < 8) {
      const l = airportLabel(a);
      return { key: `airport:${a.id}`, destId: null, name: l?.name || a.name, region: `${l?.code || a.id} · Airfield`, blurb: null, tz };
    }
  }
  let best = null;
  let bestD = Infinity;
  for (const c of CITIES) {
    const q = km(lat, lon, c[1], c[2]);
    if (q < bestD) { bestD = q; best = c; }
  }
  if (!best) return { key: 'earth', destId: null, name: 'Somewhere on Earth', region: null, blurb: null, tz };
  const near = bestD < 30;
  return {
    key: `city:${best[0]}`, destId: null, name: near ? best[0] : `Near ${best[0]}`,
    region: near ? null : `${Math.round(bestD)} km out`, blurb: null, tz,
  };
}
