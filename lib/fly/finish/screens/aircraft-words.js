import { getAircraftTypeName } from '../../../aircraft-type-names.js';
import { airlineFor } from '../../airport-watch-board.mjs';
import { M_TO_FT, MPS_TO_KT } from '../../coords.js';
import { thousands } from './hud-layout.js';

/** What there is to say about a real aircraft, as one would tell it. Pure; numbers come as text, the page sets them in the runway figures. */
const BRAND = { 'JetBlue Airways': 'JetBlue', 'Republic Airways': 'Republic', 'Envoy Air': 'Envoy', 'Endeavor Air': 'Endeavor', 'Allegiant Air': 'Allegiant', 'Frontier Airlines Inc': 'Frontier' };
/** "Delta Air Lines" is Delta to everybody; "British Airways" and "Air India" keep their names. */
const short = (airline) => BRAND[airline] ?? airline.replace(/ (Air Lines|Airlines)$/, '');
const an = (word) => (/^[AEIO]/i.test(word) || /^(MD|F-|H\d|S-|RJ)/.test(word) ? 'an' : 'a');
const miles = (nm) => (nm < 10 ? nm.toFixed(1) : thousands(nm));

/** The name it goes by: "Delta 1432", or its call sign, or its registration. */
export function aircraftName(meta, hex) {
  if (meta?.told) return meta.told.name; // AIRCRAFT: Santa
  const sign = meta?.flight?.trim().toUpperCase(), airline = airlineFor(sign), number = airline && /^[A-Z]{3}0*(\w+)$/.exec(sign)?.[1];
  if (number) return `${short(airline)} ${number}`;
  return sign || meta?.r || String(hex ?? '').toUpperCase();
}
/** A type in words, or null: the tables' weight classes are no types. */
export function aircraftType(meta, info) {
  if (meta?.told) return meta.told.type;
  const named = getAircraftTypeName(meta?.t || info?.typeCode || null, null);
  if (named) return named;
  const thin = !info?.model || /^\d{1,4}$/.test(info.model);
  return thin ? meta?.t || info?.typeCode || null : [info.manufacturer, info.model].filter(Boolean).join(' ');
}
export const operatorOf = (meta, route, info) => airlineFor(meta?.flight) ?? route?.airline?.name ?? info?.owner ?? null;

const RAD = Math.PI / 180;
const nmBetween = (a, b) => { const x = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2; return 6880 * Math.asin(Math.min(1, Math.sqrt(x))); };
/** A call sign's route is often last season's: one that this aircraft cannot be on is no news and is not told. */
export function believable(route, at) {
  const { origin: a, destination: b } = route ?? {};
  if (!a && !b) return null;
  if (!Number.isFinite(at?.lat)) return route;
  const on = Number.isFinite(a?.lat) && Number.isFinite(b?.lat) ? nmBetween(a, at) + nmBetween(at, b) < nmBetween(a, b) * 1.25 + 120 : true;
  return on ? route : null;
}
const city = (ap) => ap?.city || ap?.name || ap?.iata || ap?.icao || null;
/** "from Atlanta to New York", what is known of it. */
export function wayWords(route) {
  const from = city(route?.origin), to = city(route?.destination);
  return from && to ? `${from} to ${to}` : to ? `on its way to ${to}` : from ? `from ${from}` : null;
}

/** Up, down or level, with its rate. */
export function climbWords(vsFpm) {
  const v = Math.round(Math.abs(vsFpm) / 100) * 100;
  return v < 200 ? 'level' : `${vsFpm > 0 ? 'climbing' : 'coming down'} ${thousands(v)} feet a minute`;
}
const heightWords = (ft) => `${thousands(ft < 1000 ? Math.round(ft / 10) * 10 : Math.round(ft / 100) * 100)} feet`;

/** Live figures of a contact: { ft, kt, vs, hdg, nm, clock, over, closing, grounded }. rel: relativeTo() of escort.js. */
export function readings(track, rel) {
  const f = track?.fix1;
  if (!f) return null;
  return {
    ft: Math.max(0, Math.round(track.ry * M_TO_FT)), kt: Math.round(Math.hypot(f.vE, f.vN) * MPS_TO_KT), vs: Math.round(f.vUp * M_TO_FT * 60),
    hdg: Math.round((((track.yaw * 180) / Math.PI) % 360 + 360) % 360) % 360, nm: track.distM / 1852, grounded: !!(track.flags & 1),
    clock: rel?.clock ?? null, over: rel ? Math.round(rel.relAltM * M_TO_FT) : null,
  };
}

/** Where it is from here: "12 nm away at 2 o'clock, 28,000 feet above you". */
export function fromHere(r) {
  if (!r) return null;
  const up = r.over == null ? '' : Math.abs(r.over) < 300 ? ', at your height' : `, ${heightWords(Math.abs(r.over))} ${r.over > 0 ? 'above' : 'below'} you`;
  return `${miles(r.nm)} nm away${r.clock ? ` at ${r.clock} o’clock` : ''}${up}`;
}

/**
 * The page itself, two sentences: what it is and whose, where it comes from and where it goes.
 */
export function story({ meta, route, info, live }) {
  if (meta?.told) return meta.told.story;
  const type = aircraftType(meta, info), of = operatorOf(meta, route, info), reg = meta?.r || info?.registration, land = info?.country;
  const what = type ? `${an(type)} ${type}` : 'an aircraft that does not say its type';
  const papers = [reg && `registered${land ? ` in ${/^(United|Netherlands|Philippines|Bahamas|Czech)/.test(land) ? 'the ' : ''}${land}` : ''} as ${reg}`].filter(Boolean).join('');
  const first = `${what[0].toUpperCase()}${what.slice(1)}${of ? ` of ${of}` : ''}${papers ? `, ${papers}` : ''}.`;
  const from = city(route?.origin), to = city(route?.destination), left = route?.distanceRemainingNm, pct = route?.progressPercent;
  let way = null;
  if (from && to) {
    const go = left > 8 ? ` with ${thousands(left)} nm${route.timeRemaining ? ` and ${spoken(route.timeRemaining)}` : ''} to go` : '';
    way = left != null && left <= 25 && live && !live.grounded ? `It comes from ${from} and is about to land in ${to}.` : pct != null && pct <= 2 ? `It has just left ${from} for ${to}${go}.` : `It is on its way from ${from} to ${to}${go}.`;
  } else if (to) way = `It is on its way to ${to}.`;
  else if (from) way = `It comes from ${from}.`;
  return [first, way].filter(Boolean);
}
/** Where it is this minute, as short facts: "34,000 feet over Allentown", "level", "452 knots". */
export function nowWords(live, place) {
  if (!live) return [];
  if (live.grounded) return [`On the ground${place ? ` at ${place}` : ''}`, live.kt > 3 ? `${live.kt} knots` : 'standing still'];
  return [`${heightWords(live.ft)}${place ? ` over ${place}` : ''}`, climbWords(live.vs), `${live.kt} knots`, `heading ${String(live.hdg).padStart(3, '0')}`];
}
/** "2h 5m" as it is said. */
export function spoken(left) {
  const m = /^(?:(\d+)h ?)?(?:(\d+)m)?$/.exec(left.trim());
  if (!m) return left;
  const h = Number(m[1] ?? 0), min = Number(m[2] ?? 0);
  return [h && `${h} ${h === 1 ? 'hour' : 'hours'}`, min && `${min} ${min === 1 ? 'minute' : 'minutes'}`].filter(Boolean).join(' ') || 'less than a minute';
}

const TIER = { common: 'an everyday sight', uncommon: 'not an everyday sight', rare: 'a rare sight', epic: 'a very rare sight', legendary: 'a sight one tells of', mythic: 'a sight nobody believes' };
/** "You see it for the first time, a rare sight." seen: { isNew, count, firstAt }. */
export function metBefore(seen, tier, day) {
  const how = tier && tier !== 'common' ? `, ${TIER[tier] ?? tier}` : '';
  return seen.isNew ? `You see it for the first time${how}.` : `You have met it ${seen.count === 1 ? 'once' : `${seen.count} times`}${seen.firstAt ? `, first ${/^\d/.test(day) ? `on ${day}` : day}` : ''}${how}.`;
}
