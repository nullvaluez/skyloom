import { DESTINATIONS } from '../../destinations.js';
import { sunElevationDeg } from '../../title-start.js';

/**
 * Where something can be seen now: by the light of the hour there and the sky that is reported over it. The title opens on
 * such a place and its tour leaves the others out. Pure but for skyOverPlaces(); small, for the title loads it before the engine.
 */
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const CITY_LIGHTS = new Set(['manhattan', 'tokyo', 'dubai', 'sydney', 'rio']); // the dark is their best hour, not their end
export const SEEN = 0.45; // from here on a place is worth opening on

/** The hour's share, 0..1: low sun best, noon flat, night only where a city burns. */
export function lightScore(id, el) {
  const night = CITY_LIGHTS.has(id) ? 0.78 : 0;
  if (el < -8) return night;
  if (el < 0) return Math.max(night, 0.95 * smooth(-7, -1, el));
  return 1 - 0.42 * smooth(14, 62, el);
}

/** The sky's share, 0..1. `wx`: { low, mid, high percent, visM, rainMm, code } or nothing known. Heaps of low cloud are a sight, a lid of it is not. */
export function skyScore(wx) {
  if (!wx) return 0.75;
  const lid = smooth(62, 96, wx.low ?? 0);
  const veil = smooth(70, 100, Math.max(wx.mid ?? 0, 0.6 * (wx.high ?? 0)));
  const clear = 1 - 0.72 * lid - 0.2 * (1 - lid) * veil;
  const air = Number.isFinite(wx.visM) ? 0.25 + 0.75 * smooth(2500, 14000, wx.visM) : 1;
  const wet = wx.rainMm > 0 || (wx.code >= 45 && wx.code < 50) ? 0.62 : 1; // rain, snow, fog
  return clear * air * wet;
}

/** Every featured place with its score, the best first; places that score alike keep the order of the list. */
export function rankPlaces(now, report = {}) {
  return DESTINATIONS.filter((d) => d.id !== 'columbus-practice')
    .map((d, i) => ({ d, score: lightScore(d.id, sunElevationDeg(d, now)) * skyScore(report[d.id]) - i * 0.004 }))
    .sort((a, b) => b.score - a.score);
}

/** Stay where the player was if that can be seen, else go where it is good. `last` may be a place that is not featured. */
export function openingPlace(last, now, report) {
  const ranked = rankPlaces(now, report);
  const here = last && ranked.find((r) => r.d.id === last.id);
  if (last && (!here || here.score >= SEEN)) return last;
  return ranked[0].d;
}

let asked = null;
/** The report for all places, { id: wx }: asked once a visit, and never waited for longer than `waitMs`. */
export function skyOverPlaces(waitMs = 1500) {
  asked ??= fetch('/api/weather/places').then((r) => (r.ok ? r.json() : null)).then((j) => j?.places ?? {}, () => ({}));
  return Promise.race([asked, new Promise((done) => { setTimeout(done, waitMs, null); })]);
}
