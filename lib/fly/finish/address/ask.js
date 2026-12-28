import { STATES, townKey } from './places.js';

/**
 * What somebody typed into the one field of the game: a place on earth, an address, or neither (then it is the map's own business). Nothing is asked of anybody
 * here, nothing kept. Pure.
 *
 *   { point: [lat, lon] }                                       two numbers, or a link of a map with them in it
 *   { number, street, town, state, zip, post, or, after }      street, town: as typed. Without a comma nobody knows where the street ends: town is '' and street holds all words
 *                                                              or: [town, state] where the last words name both a town and a state ("5th Avenue New York")
 */
const CODE = new Map(Object.entries(STATES).flatMap(([code, name]) => [[code, code], [townKey(name), code]]).concat([['WASHINGTONDC', 'DC']]));
/** Flats, floors and offices: a house has one roof. */
const UNIT = /[,\s]+(?:(?:apt|apartment|unit|suite|ste|room|rm|bldg|building|lot|trlr|trailer|spc|penthouse|ph|floor|flr)\b\.?\s*#?\s*(?=\S*\d|[a-z]\b)[\w-]+|\d{1,2}(?:st|nd|rd|th)\s+(?:floor|fl)\b\.?|#\s*[\w-]+)(?=\s|,|$)/gi;
/** What a street is called by at its end; and in one word with its name. */
const KIND = /^(?:st|street|ave?|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|ct|court|pl|place|way|wy|ter|terrace|cir|circle|hwy|highway|pkwy|parkway|sq|square|aly|alley|loop|trl|trail|row|pike|run|path|walk|plz|plaza|expy|cv|cove|xing|broadway)\.?$/i;
const ONE = /(?:str\.?|stra\u00dfe|strasse|straat|weg|gasse|platz|plein|laan|vej|v\u00e4gen|gatan|gata|katu|tie|ulica|damm|allee|ufer|ring|markt|br\u00fccke|chaussee|stieg|steig|gracht|kade|singel|dijk|dreef|plassen|plass|plads|torget|torg|gaten|veien|gade|str\u00e6de|gr\u00e4nd|kuja|tori)$/i;
/** A number and one of these is no house. */
const COUNTS = /^(?:hours?|hrs?|days?|weeks?|months?|years?|minutes?|mins?|seconds?|secs?|miles?|feet|foot|ft|meters?|metres?|km|knots?|kts?|mph|percent|people|degrees?|am|pm)$/i;
/** A house number: 12, 12B, 12-14, 34-12 (Queens), 12 1/2, 12 bis (Paris), N56W12345 (Wisconsin), 1S234 (Illinois). */
const NUMBER = String.raw`(?:[NSEW]\d+[NSEW]?\d*|\d+[NSEW]\d+|\d+(?:[-/]\d+)?(?:\s?(?:bis|ter|quater)\b|[A-Z])?(?:\s\d\/\d)?)`, FIRST = new RegExp(`^(${NUMBER})\\s+(\\S.*)$`, 'i'), LAST = new RegExp(`^(\\D{3,}?)\\s+(\\d+\\s?[a-z]?(?:[-/]\\d+\\s?[a-z]?)?)$`, 'i');
const inside = (lat, lon) => (Math.abs(lat) <= 85 && Math.abs(lon) <= 180 ? [lat, lon] : null);

/** Two numbers, as people copy them out of any map. */
export function readPoint(text) {
  const t = String(text).trim(); let m = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(t) ?? /[?&]mlat=(-?\d+\.\d+)&mlon=(-?\d+\.\d+)/.exec(t) ?? /#map=[\d.]+\/(-?\d+\.\d+)\/(-?\d+\.\d+)/.exec(t) ?? /[?&]cp=(-?\d+\.\d+)(?:~|%7e)(-?\d+\.\d+)/i.exec(t) ?? (/^https?:/i.test(t) ? /[@=/](-?\d{1,2}\.\d{3,}),(?:%20|\s)*(-?\d{1,3}\.\d{3,})/.exec(t) : null);
  if (m) return inside(Number(m[1]), Number(m[2]));
  m = /^(\d{1,2})\s*\u00b0\s*(\d{1,2})\s*['\u2032\u2019]\s*([\d.]+)\s*["\u2033\u201d]?\s*([NS])[\s,]+(\d{1,3})\s*\u00b0\s*(\d{1,2})\s*['\u2032\u2019]\s*([\d.]+)\s*["\u2033\u201d]?\s*([EWO])$/i.exec(t);
  if (m) { const [, a, b, c, ns, d, e, f, ew] = m; return inside((/s/i.test(ns) ? -1 : 1) * (Number(a) + b / 60 + c / 3600), (/[wo]/i.test(ew) ? -1 : 1) * (Number(d) + e / 60 + f / 3600)); }
  m = /^\(?\s*([+-]?\d{1,2}\.\d{2,})\s*\u00b0?\s*([NS])?\s*[,;\s]\s*([+-]?\d{1,3}\.\d{2,})\s*\u00b0?\s*([EWO])?\s*\)?$/i.exec(t);
  if (m) return inside(Number(m[1]) * (/s/i.test(m[2] ?? '') ? -1 : 1), Number(m[3]) * (/[wo]/i.test(m[4] ?? '') ? -1 : 1));
  m = /^([NS])\s*(\d{1,2}\.\d{2,})\s*\u00b0?\s*[,;\s]\s*([EWO])\s*(\d{1,3}\.\d{2,})\s*\u00b0?$/i.exec(t); // the letters first
  return m && inside(Number(m[2]) * (/s/i.test(m[1]) ? -1 : 1), Number(m[4]) * (/[wo]/i.test(m[3]) ? -1 : 1));
}

/** The state a text ends with: [code, what stands before it] or null. Two words are tried first: "West Virginia" is not Virginia. And in "Peachtree St NE" and "Oak Ct" stands none. */
function endsWithState(text) {
  const words = text.split(/\s+/), end = words.at(-1).toUpperCase(); if ((end === 'NE' && KIND.test(words.at(-2) ?? '')) || (/^(CT|WY)$/.test(end) && !words.slice(0, -1).some((w, i) => i > 0 && KIND.test(w)) && !text.includes(','))) return null; for (const n of [3, 2, 1]) if (words.length > n) { const last = words.slice(-n).join(' '), code = CODE.get(last.toUpperCase()) ?? CODE.get(townKey(last)); if (code) return [code, words.slice(0, -n).join(' ')]; }
  return null;
}

export function readAsk(text) {
  const point = readPoint(text); if (point) return { point };
  let t = String(text).normalize('NFC').replace(/[\n;]+/g, ', ').replace(/\s+/g, ' ').trim().replace(/[,\s]+(?:usa|u\.s\.a\.|us|united states(?: of america)?)\.?$/i, ''); if (t.length > 160) return null;
  t = t.replace(UNIT, ' ').replace(/\s+,/g, ',').replace(/\s+/g, ' ').trim();
  const run = /^(\D{3,}?)\s+(\d+\s?[a-z]?)\s+(\d{4,5}(?:\s?[A-Z]{2})?)\s+(\D{2,})$/.exec(t); if (run && !t.includes(',')) t = `${run[1]} ${run[2]}, ${run[3]} ${run[4]}`; // "Marienplatz 8 80331 M\u00fcnchen"
  const parts = t.split(',').map((p) => p.trim()).filter(Boolean); if (!parts.length) return null;
  let first = FIRST.exec(parts[0]), after = false; const last = first ? null : LAST.exec(parts[0]);
  if (last && (parts.length > 1 || /\s/.test(last[1]) || ONE.test(last[1]))) { first = [null, last[2], last[1]]; after = true; }
  if (!first) return null;
  const number = first[1].replace(/\s+(?=[a-z]$)/i, '').toUpperCase(); let street = first[2].trim(), town = parts.slice(1).join(', '), zip = '', state = '', post = '', or = null;
  if (!/\p{L}{2}|\d+(st|nd|rd|th)\b|^[a-z]\b/iu.test(street)) return null; // "747 8" is an aircraft
  if (parts.length === 1 && COUNTS.test(street)) return null;
  /** Takes post code and state off the end of a text. */
  const tail = (s) => {
    let rest = s; const z = /(?:^|[\s,])(\d{5})(?:-\d{4})?$/.exec(rest); if (z) { zip = z[1]; rest = rest.slice(0, z.index).replace(/[,\s]+$/, ''); }
    const only = CODE.get(rest.toUpperCase()) ?? CODE.get(townKey(rest)); if (only && rest !== street && (rest.length === 2 || !/^(new york|washington)$/i.test(rest))) { state = only; return ''; } // "Main St, Ohio"
    const said = endsWithState(rest.replace(/,/g, ' , ').replace(/\s+/g, ' ')); if (said) { [state] = said; rest = said[1].replace(/[\s,]+$/, '').replace(/ ,/g, ','); if (/new york$/i.test(s)) or = ['New York', 'NY']; else if (/washington$/i.test(s)) or = ['Washington', 'DC']; }
    return rest;
  };
  if (town) { town = tail(town); const p = /^((?:[A-Z]{1,2}-)?\d{4,5}(?:\s?[A-Z]{2})?|\d{3}\s?\d{2})\s+(\D.*)$/.exec(town); if (p) { [, post, town] = p; } } else street = tail(street);
  if (/^(washington)$/i.test(town) && !state) state = 'DC'; if (/^(d\.?c\.?)$/i.test(town) || (state === 'DC' && !town)) { state = 'DC'; town = 'Washington'; }
  if (/^(nyc|new york city)$/i.test(town)) { town = 'New York'; state ||= 'NY'; }
  return street ? { number, street, town, state, zip, post, or, after } : null;
}

/** Is it worth a question while somebody is still typing? A number and a word of three letters, or a place. */
export const looksLike = (text) => { const a = readAsk(text); return !!a && (!!a.point || /\p{L}{3}|\d(st|nd|rd|th)\b/iu.test(a.street) || !!a.town || !!a.zip); };

/** What the US Census reads best: one line, as typed, without what is none of its business. */
export const forCensus = (a) => [`${a.number} ${a.street}`, a.town, [a.state, a.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
