import { CAPE_CANAVERAL, DESTINATIONS } from '../../destinations.js';
import { FINISH_NEWYEAR_CFG, FINISH_ROCKET_ON } from '../../finish-line.js';
import { moonEphemeris, solarPosition } from '../../sun-model.js';
import { sinceMidnight, zoneAt } from '../newyear/when.js';
import { skyScore } from '../screens/good-view.js';
import { LANDINGS } from './catalog.js';

/**
 * What the planet offers this minute: golden hour in Rio with fourteen minutes left, a thunderstorm over Tokyo, twenty
 * knots across the runway in Columbus. Read from the real sun and moon, and from the weather once it has been asked
 * for. The list is another one every evening because the evening is. Pure but for the weather, one question for all
 * places, asked when somebody first looks at the list.
 */
const MIN = 60e3;
const DEG = 180 / Math.PI;
const OLD = 15 * MIN; // weather is asked for again after this
const SHOWN = 3;
const SEEN = 0.45; // the share of a sky (good-view.js) under which nobody would see the light
const ACROSS_KT = 12; // of wind over a runway: enough to be felt
/** How one speaks of a place, by destination id: what is on its ground, and (over) what is in its sky. */
const SAY = Object.freeze({
  'grand-canyon': 'at the Grand Canyon', manhattan: 'in Manhattan', yosemite: 'in Yosemite', rio: 'in Rio', tokyo: 'in Tokyo', dubai: 'in Dubai', sydney: 'in Sydney',
  'swiss-alps': 'in Lauterbrunnen', napali: 'on the Nāpali coast', geirangerfjord: 'in Geiranger', 'columbus-practice': 'in Columbus',
});
const over = (place) => SAY[place.id].replace(/^\w+/, 'over');

const CITIES = ['manhattan', 'tokyo', 'dubai', 'sydney', 'rio'];
const NORTH = ['geirangerfjord']; // under the oval where the sky draws them (../sky/sky-pass.js aurora)
const SNOW = new Set([71, 73, 75, 77, 85, 86]); // WMO codes

const height = ({ lat, lon }, t) => Math.asin(solarPosition(lon, lat, t).sinEl) * DEG;
/** Minutes until the sun of a place crosses `deg`, or null within the next two hours and a half. */
function until(place, deg, t) {
  const now = Math.sign(height(place, t) - deg);
  for (let m = 1; m <= 150; m++) if (Math.sign(height(place, t + m * MIN) - deg) !== now) return m;
  return null;
}

/** What its light is worth now: { kind, text, untilMs, worth } or null. */
export function lightAt(place, t) {
  const h = height(place, t);
  const rising = height(place, t + 5 * MIN) > h;
  const where = SAY[place.id];
  const last = (deg, words, worth) => {
    const left = until(place, deg, t);
    return left == null || left < 3 ? null : { kind: words, text: `${words} ${where}, ${left} minutes left`, untilMs: t + left * MIN, worth };
  };
  if (!rising && h > -0.8 && h < 7) return last(-0.8, 'Golden hour', 4.5);
  if (rising && h > -1.5 && h < 6) return last(6, 'First light', 3.6);
  if (!rising && h <= -0.8 && h > -7) return last(-7, 'Blue hour', 2.6);
  const stands = (words, worth, at = where) => ({ kind: words, text: `${words} ${at}`, untilMs: t + 60 * MIN, worth });
  if (h < -9) {
    if (NORTH.includes(place.id)) return stands('Northern lights', 4, over(place));
    const moon = moonEphemeris(t, place.lat, place.lon);
    const city = CITIES.includes(place.id); // the moon is best over lights and water
    if (moon.illum > 0.94 && moon.altDeg > 18) return stands('Full moon', city ? 3 : 2.8, over(place));
    if (city) return stands('City lights', 1.4);
  }
  return h > 0 && h < 15 ? stands('Low sun', 1.2) : null;
}

/** Where the people or the city fire at midnight (newyear/customs.js, great-cities.js). In Tokyo there are bells: to send somebody there for the minute itself would be a promise the sky does not keep. */
export const FIRES = ['sydney', 'manhattan', 'rio', 'swiss-alps', 'columbus-practice', ...(FINISH_NEWYEAR_CFG.cities ? ['dubai'] : [])];
const zones = new Map();
/** The last three hours of its year, and the first ten minutes of the next: nothing on Earth is worth more. */
export function midnightAt(place, t) {
  if (!FIRES.includes(place.id)) return null;
  if (!zones.has(place.id)) zones.set(place.id, zoneAt(place.lat, place.lon));
  const s = sinceMidnight(t, zones.get(place.id));
  if (s < -3 * 3600 || s > 600) return null;
  const where = SAY[place.id];
  const min = Math.ceil(-s / 60);
  const text = s >= 0 ? `The new year has begun ${where}` : min > 90 ? `Midnight ${where} in ${Math.round(min / 60)} hours` : `Midnight ${where} in ${min === 1 ? 'a minute' : `${min} minutes`}`;
  return { kind: 'midnight', text, untilMs: s < 0 ? t + 60e3 : t + (600 - s) * 1000, worth: 9 + (s < 0 ? 1 / (1 + min / 30) : 0.9) };
}

/** And its weather. wx: { code, windMps, windDeg } of /api/weather/places. start: the landing it is worth. */
export function weatherAt(place, wx, t) {
  if (!wx) return null;
  const day = height(place, t) > 0 ? 0.6 : 0;
  const where = SAY[place.id];
  const make = (kind, text, worth, start) => ({ kind, text, untilMs: t + 30 * MIN, worth: worth + day, start });
  if (wx.code >= 95) return make('storm', `Thunderstorm ${over(place)}`, 4.6);
  if (SNOW.has(wx.code)) return make('snow', `Snow ${where}`, 4.2);
  const field = LANDINGS.find((l) => l.place === place.id && l.local !== false);
  const across = field && Math.abs(Math.sin(((wx.windDeg - field.course) * Math.PI) / 180)) * wx.windMps * 1.944;
  return across >= ACROSS_KT ? make('wind', `${Math.round(across)} knots across the runway ${where}`, 2.9, field.id) : null;
}

const OFFERED = FINISH_ROCKET_ON ? [...DESTINATIONS, CAPE_CANAVERAL] : DESTINATIONS;
let report = {}; // place id -> its weather
let asking = null;
const ask = (told) => fetch('/api/weather/places').then((r) => r.json()).then((j) => { report = j?.places ?? report; told(); }, () => {});
/** The best of it, one line of a kind and one a place: [{ placeId, text, untilMs, start }]. `told` is called when the weather has come. but: a place to leave out. */
export function nowOnEarth(told = null, { t = Date.now(), but = null, most = SHOWN } = {}) {
  if (told && !asking) { asking = ask(told); setTimeout(() => { asking = null; }, OLD); }
  const all = OFFERED.filter((p) => p.id !== but).flatMap((p) => {
    if (p === CAPE_CANAVERAL) return [{ placeId: p.id, kind: 'launch', text: 'A rocket waits for you at Cape Canaveral', untilMs: t + 30 * MIN, worth: 3.2 }]; // FINISH_ROCKET
    const wx = report[p.id];
    const light = skyScore(wx) >= SEEN ? lightAt(p, t) : null;
    return [midnightAt(p, t), light, weatherAt(p, wx, t)].filter(Boolean).map((e) => ({ placeId: p.id, ...e }));
  });
  const out = [];
  for (const e of all.sort((a, b) => b.worth - a.worth)) if (out.length < most && !out.some((o) => o.kind === e.kind || o.placeId === e.placeId)) out.push(e);
  return out.map(({ placeId, text, untilMs, start = null }) => ({ placeId, text, untilMs, start }));
}

/** What a player went somewhere for, from the list: the landing the wind is worth. The game offers it there (service.js). */
let wish = null;
export const wishFor = (start) => { wish = start; };
export const wished = () => wish;
