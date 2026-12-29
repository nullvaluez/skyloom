import { LASTS } from './lights-show.js';

/** What goes on at a place, by the clock of the place. Pure. */
const HOUR = 3600e3;
/** One turn every so many seconds; some are left out, so that one also meets a quiet evening. */
export const EVERY = 1200;
/** Seconds before its first hour and after its last one in which the boat lies there already, and still. */
const LIES = [2400, 1500];
/** From the day after Christmas to New Year's Day, and the fourth of July: lights and salute whatever the weekday, and no turn is left out. */
const feast = (d) => (d.month === 12 && d.day >= 26) || (d.month === 1 && d.day === 1) || (d.month === 7 && d.day === 4);
/**
 * In the order in which they go before one another. days: of { day, month, weekday }, Sunday is 0; from, to: hours; sun: how high it may or must
 * stand as the turn begins, degrees; lasts: seconds; wind: m/s it bears; share: of the turns that are held; needs: what the site must have.
 */
export const SHOWS = {
  lights: { needs: 'air', days: (d) => d.weekday > 4 || feast(d), from: 20, to: 23, sun: (el) => el < -6, lasts: LASTS, wind: 8, share: 0.75 },
  parade: { needs: 'route', days: (d) => d.month === 12 && d.day >= 6 && d.day <= 30, from: 18, to: 21, sun: (el) => el < -3, lasts: 360, wind: 9, share: 0.6 },
  salute: { needs: 'route', days: (d) => d.weekday === 6 || d.weekday === 0 || feast(d), from: 11, to: 16, sun: (el) => el > 4, lasts: 210, wind: 9, share: 0.6 },
};
/** 0..1, the same for the same words. */
export const chance = (words) => { let h = 2166136261; for (let i = 0; i < words.length; i++) h = Math.imul(h ^ words.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

/** The date of a place at a moment, seconds since its midnight, and when a turn begins (ms). */
function clockOf(ms, ahead) { const here = new Date(ms + ahead * HOUR), midnight = Date.UTC(here.getUTCFullYear(), here.getUTCMonth(), here.getUTCDate()); return { day: { day: here.getUTCDate(), month: here.getUTCMonth() + 1, weekday: here.getUTCDay() }, s: (here.getTime() - midnight) / 1000, start: (slot) => midnight + slot * EVERY * 1000 - ahead * HOUR }; }
/** The turn that is on at a moment (UTC, ms): { kind, at: when it began (ms), lasts } or null. ahead: hours the place is before Greenwich; sunAt(ms): degrees over its horizon; can: which kinds are switched on; fires: fireworks or a launch go first. */
export function turnAt(site, ms, { ahead, sunAt, can = {}, fires = false }) {
  if (fires) return null; const { day, s, start } = clockOf(ms, ahead), slot = Math.floor(s / EVERY), at = start(slot);
  for (const [kind, e] of Object.entries(SHOWS)) {
    if (can[kind] === false || !site[e.needs] || !e.days(day) || slot * EVERY < e.from * 3600 || slot * EVERY >= e.to * 3600 || !e.sun(sunAt(at))) continue;
    if (chance(`${site.id} ${day.month}-${day.day} ${slot} ${kind}`) < e.share || feast(day)) return s - slot * EVERY < e.lasts ? { kind, at, lasts: e.lasts } : null; // the turn is its own to the end: nobody else comes in when it is over
  }
  return null;
}
/**
 * The boat of a place that has a track, for a moment: { kind, at: when its last turn began (ms; before the first one of the day: this moment, so it lies where that will begin), lasts, way: 1 along the heading of the place, -1 the other way: each turn
 * brings it back from where the last one ended }; null: it is not there. It steams in any weather, only its pumps wait. The rest as for turnAt().
 */
export function boatAt(site, ms, asks) {
  if (!site.route) return null; const { day, s, start } = clockOf(ms, asks.ahead);
  for (const kind of ['parade', 'salute']) {
    const e = SHOWS[kind]; if (asks.can?.[kind] === false || !e.days(day) || s < e.from * 3600 - LIES[0] || s >= e.to * 3600 + LIES[1]) continue;
    const held = []; for (let slot = (e.from * 3600) / EVERY; slot < (e.to * 3600) / EVERY; slot++) { const at = start(slot); if (turnAt(site, at + 1000, { ...asks, fires: false })?.kind === kind) held.push(at); }
    if (!held.length) continue; const gone = held.filter((at) => at <= ms).length, first = chance(`${site.id} ${day.month}-${day.day} way`) < 0.5 ? 1 : -1; return { kind, at: gone ? held[gone - 1] : ms, lasts: e.lasts, way: gone > 1 && gone % 2 === 0 ? -first : first };
  }
  return null;
}
/** Dry, clear and calm enough? Of an unknown sky nobody says so. wx: { wind m/s, sees: metres, wet }. */
export const fitFor = (kind, wx) => !!wx && wx.wet === false && wx.sees >= 5500 && wx.wind <= SHOWS[kind].wind;
const ease = (a, b, x) => { const v = Math.min(1, Math.max(0, (x - a) / (b - a))); return v * v * (3 - 2 * v); };
/** 0..1: from t = 0 and to the end within seconds, and with the distance. reach: [all of it, nothing] km. */
export const fadeOf = (t, lasts, km, reach) => ease(0, 3, t) * (1 - ease(lasts - 5, lasts, t)) * (1 - ease(reach[0], reach[1], km));
