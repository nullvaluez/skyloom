import { CITIES } from '../../poi/cities.js';

/** When the year turns, and where. Pure. */
const HOUR = 3600;

/**
 * Hours ahead of Greenwich on this night: those of the nearest city, one more where it is summer and clocks have been put
 * forward for it, which CITIES does not know.
 */
export function zoneAt(lat, lon) {
  let best = null, near = Infinity;
  for (const c of CITIES) { let dx = Math.abs(c[2] - lon); if (dx > 180) dx = 360 - dx; const d = (dx * Math.cos((lat * Math.PI) / 180)) ** 2 + (c[1] - lat) ** 2; if (d < near) { near = d; best = c; } }
  const z = near < 100 && Number.isFinite(best?.[3]) ? best[3] : Math.round(lon / 15);
  const summer = lat < -28.2 && lon > 129 && lon < 160 ? true // South Australia, New South Wales, Victoria, Tasmania; Queensland keeps its time
    : lat < -33 && lon > 165 ? true // New Zealand
    : lat < -17 && lat > -48 && lon > -76.5 && lon < -69 && z === -4; // Chile
  return z + (summer ? 1 : 0);
}

/** The moment, UTC in ms, at which the year nearest to now begins there. */
export function atMidnight(nowMs, zone) { const here = new Date(nowMs + zone * HOUR * 1000); return Date.UTC(here.getUTCFullYear() + (here.getUTCMonth() < 6 ? 0 : 1), 0, 1) - zone * HOUR * 1000; }
/** Seconds since then; below zero before it. */
export const sinceMidnight = (nowMs, zone) => (nowMs - atMidnight(nowMs, zone)) / 1000;
