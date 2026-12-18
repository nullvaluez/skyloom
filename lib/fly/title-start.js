// Shared between the lightweight title and the simulation. No aircraft,
// runway, scenery or UI stores are needed to pick the first view.
import { DESTINATIONS, destinationById } from './destinations.js';
import { FLIGHT_PLAN } from './fly-constants.js';
import { computeSun } from './sun-model.js';

const DEG = Math.PI / 180;

/** Sun elevation in degrees at a destination (raw, unclamped). */
export function sunElevationDeg(d, tMs) {
  const s = computeSun(d.lon, d.lat, tMs);
  return Math.asin(Math.max(-1, Math.min(1, s.sinEl))) / DEG;
}

/**
 * First-time title spot: the featured spot in good daylight right now — sun
 * elevation in [minSunElDeg, 50]° (flat overhead light scores out), preferring
 * ~30° and with a golden-hour bonus below 18° — else the fallback (Grand
 * Canyon). The toy world has no live sun: it always opens on Manhattan.
 */
export function selectTitleSpot(stops, cfg, style, elevation) {
  const fallback = stops.find(d => d.id === cfg.fallbackId) ?? stops[0];
  if (style === 'toy') return stops.find(d => d.id === cfg.toyId) ?? fallback;
  if (cfg.preferDaylight === false) return fallback;
  let best = null;
  let bestScore = -Infinity;
  for (const d of stops) {
    if (d.id === 'columbus-practice') continue; // the practice field is not a showpiece
    const el = elevation(d);
    if (!(el >= cfg.minSunElDeg && el <= 50)) continue;
    const score = 1 - Math.abs(el - 30) / 50 + (el <= 18 ? 0.5 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best ?? fallback;
}

export function pickTitleSpot({ now = Date.now(), style = 'satellite' } = {}) {
  return selectTitleSpot(DESTINATIONS, FLIGHT_PLAN.titleSpot, style, d => sunElevationDeg(d, now));
}

export function titleSeed() {
  const now = globalThis.window?.__flySunOverride ?? Date.now();
  let last = null;
  try {
    const saved = JSON.parse(localStorage.getItem(FLIGHT_PLAN.lastSetupKey));
    if (saved?.v === 1 && typeof saved.aircraftId === 'string' && ['free', 'ops'].includes(saved.flightMode)) last = saved;
  } catch { /* Start on the daylight tour when storage is unavailable. */ }
  const dest = last?.dest;
  const featured = destinationById(typeof dest === 'string' ? dest : dest?.id);
  const place = featured ?? (typeof dest?.name === 'string' && Number.isFinite(dest.lat) && Number.isFinite(dest.lon) ? dest : null);
  return { last, now, place: place ?? (last?.flightMode === 'ops' ? null : pickTitleSpot({ now })) };
}
