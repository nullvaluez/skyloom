import { CITIES } from '../../poi/cities.js';
import { OWN_TIME } from './zones.js';

/** When the year turns, and where. Pure. */
const HOUR = 3600;

/** Is it summer time in the south: from the first Sunday of October to the first Sunday of April. */
const southernSummer = (ms) => { const d = new Date(ms), m = d.getUTCMonth(), past = d.getUTCDate() > 6 - new Date(Date.UTC(d.getUTCFullYear(), m, 7)).getUTCDay(); return m < 3 || m > 9 || (m === 3 && !past) || (m === 9 && past); };
/**
 * Hours ahead of Greenwich: those of the nearest city or of a place with a time of its own (zones.js), one more where it is
 * summer and clocks have been put forward for it, which CITIES does not know. nowMs: null means the night of the year.
 */
export function zoneAt(lat, lon, nowMs = null) {
  let best = null, own = null, near = Infinity; const cos = Math.cos((lat * Math.PI) / 180);
  const away = (a, o) => { let dx = Math.abs(o - lon); if (dx > 180) dx = 360 - dx; return (dx * cos) ** 2 + (a - lat) ** 2; };
  for (const c of CITIES) { const d = away(c[1], c[2]); if (d < near) { near = d; best = c; } }
  for (const o of OWN_TIME) { const d = away(o[0], o[1]); if (d < near && d < 100) { near = d; own = o; } }
  const warm = nowMs === null || southernSummer(nowMs);
  if (own) return own[2] - (own[3] && !warm ? 1 : 0);
  const z = near < 100 && Number.isFinite(best?.[3]) ? best[3] : Math.round(lon / 15);
  const summer = lat < -28.2 && lon > 129 && lon < 160 ? true // South Australia, New South Wales, Victoria, Tasmania; Queensland keeps its time
    : lat < -33 && lon > 165 ? true // New Zealand
    : lat < -17 && lat > -48 && lon > -76.5 && lon < -69 && z === -4; // Chile
  return z + (summer && warm ? 1 : 0);
}
const known = new Map();
/** The same for the clocks on the screen, today: asked in every picture, reckoned once for a place a kilometre wide. */
export function hoursAhead(lat, lon, nowMs = Date.now()) {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)},${southernSummer(nowMs)}`; let z = known.get(key);
  if (z === undefined) { if (known.size > 400) known.clear(); known.set(key, (z = zoneAt(lat, lon, nowMs))); }
  return z;
}

/** The moment, UTC in ms, at which the year nearest to now begins there. */
export function atMidnight(nowMs, zone) { const here = new Date(nowMs + zone * HOUR * 1000); return Date.UTC(here.getUTCFullYear() + (here.getUTCMonth() < 6 ? 0 : 1), 0, 1) - zone * HOUR * 1000; }
/** Seconds since then; below zero before it. */
export const sinceMidnight = (nowMs, zone) => (nowMs - atMidnight(nowMs, zone)) / 1000;
