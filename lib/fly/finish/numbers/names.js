/**
 * Names of streets as registers write them, for the eye and to find the same street on the map. Registers shout and shorten: "MAPLE RIDGE CT" is Maple
 * Ridge Court. The game's own map does neither: what it says stays as it is. Pure.
 */
const SHORT = { ALY: 'ALLEY', AVE: 'AVENUE', AV: 'AVENUE', BLVD: 'BOULEVARD', BND: 'BEND', CIR: 'CIRCLE', CRES: 'CRESCENT', CRK: 'CREEK', CRST: 'CREST', CT: 'COURT', CV: 'COVE', CTR: 'CENTER', DR: 'DRIVE', EST: 'ESTATE', EXPY: 'EXPRESSWAY', EXT: 'EXTENSION', FWY: 'FREEWAY', GDNS: 'GARDENS', GLN: 'GLEN', GRN: 'GREEN', GRV: 'GROVE', HL: 'HILL', HLS: 'HILLS', HOLW: 'HOLLOW', HTS: 'HEIGHTS', HWY: 'HIGHWAY', JCT: 'JUNCTION', LN: 'LANE', LNDG: 'LANDING', MDWS: 'MEADOWS', MNR: 'MANOR', PKWY: 'PARKWAY', PKY: 'PARKWAY', PL: 'PLACE', PLZ: 'PLAZA', PSGE: 'PASSAGE', PT: 'POINT', RD: 'ROAD', RDG: 'RIDGE', RT: 'ROUTE', RTE: 'ROUTE', SQ: 'SQUARE', ST: 'STREET', STA: 'STATION', TER: 'TERRACE', TERR: 'TERRACE', TRCE: 'TRACE', TRL: 'TRAIL', TR: 'TRAIL', VIS: 'VISTA', VW: 'VIEW', XING: 'CROSSING' };
const COMPASS = { N: 'NORTH', S: 'SOUTH', E: 'EAST', W: 'WEST', NE: 'NORTHEAST', NW: 'NORTHWEST', SE: 'SOUTHEAST', SW: 'SOUTHWEST' }, POINTS = new Set(Object.values(COMPASS)), KINDS = new Set(Object.entries(SHORT).flat());
/** What the same letters mean before a name: "N ST CLAIR AVE", "MT VERNON AVE"; before a road with a number: "ST RT 37", "CO RD 12". */
const BEFORE_NAME = { ST: 'SAINT', MT: 'MOUNT', FT: 'FORT', CTR: 'CENTER' }, BEFORE_ROAD = { ST: 'STATE', CO: 'COUNTY', TWP: 'TOWNSHIP' }, ROAD = /^(RD|ROAD|RTE?|ROUTE|HWY|HIGHWAY)$/;
const LITTLE = new Set(['of', 'the', 'and', 'de', 'du', 'des', 'la', 'le', 'les', 'van', 'der', 'den', 'het', 'aan', 'op', 'ter', 'ten', 'von', 'zu', 'zum', 'zur', 'am', 'an', 'im', 'in', 'del', 'della', 'delle', 'dello', 'dei', 'degli', 'di', 'da', 'do', 'dos', 'das', 'y', 'e', 'et', 'en', 'sur', 'sous', 'aux', 'au', 'a', '\u00e0', 'l', 'd']);
/** XIV stays XIV, as far as anybody counts popes, kings and centuries: longer ones are words as often (MIX, DIX). */
const ROMAN = /^(?=.)X{0,3}(IX|IV|V?I{0,3})$/;

/** The words of a name written out: "N MAPLE ST" -> NORTH MAPLE STREET. A kind of street stands at the end, before a point of the compass or a number at most; streets named by a letter keep it: "N ST NW", "AVENUE W". */
function whole(name) {
  const w = String(name).normalize('NFC').toUpperCase().replace(/\./g, '').split(/\s+/).filter(Boolean), end = w.length - 1, kind = (i) => i > 0 && KINDS.has(w[i]) && w.slice(i + 1).every((v) => COMPASS[v] || POINTS.has(v) || /^\d/.test(v) || v === 'EXT' || v === SHORT[w[i]]);
  return w.map((v, i) => {
    if (BEFORE_ROAD[v] && ROAD.test(w[i + 1]) && /^\d/.test(w[i + 2])) return BEFORE_ROAD[v];
    if (COMPASS[v] && end > 0 && (i === 0 ? !kind(1) : i === end && !(i === 1 && (KINDS.has(w[0]) || w[0] === 'AVENUE')))) return COMPASS[v];
    if (kind(i) || (i === 0 && /^AVE?$/.test(v) && (w[1]?.length === 1 || w[1] === 'OF')) || (ROAD.test(v) && /^\d/.test(w[i + 1]))) return SHORT[v] ?? v;
    return (i < end && BEFORE_NAME[v]) || v;
  }).filter((v, i, all) => i === 0 || v !== all[i - 1] || !KINDS.has(v)); // "EASTCHESTER DR Drive"
}
const key = (words) => words.join('').normalize('NFD').replace(/[^0-9A-Z\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF]/g, '').replace(/STRASSE/g, 'STR');
/** One key for all spellings of a street. */
export const sameStreet = (name) => key(whole(name));
/** The key without its points of the compass: "West Mill Road" of the register is "Mill Road" on the map. */
export const bareStreet = (name) => key(whole(name).filter((v, i, all) => all.length < 3 || !POINTS.has(v)));
/** The key without the kind of street either, for whoever types "55 Main" (address/look.js). */
export const coreStreet = (name) => key(whole(name).filter((v, i, all) => all.length < 2 || (!POINTS.has(v) && !(i > 0 && KINDS.has(v)))));

/** Its points of the compass, wherever they stand: "S 5th Street" is "5th Street South", and never "N 5th Street" (address/look.js). */
export const compassOf = (name) => whole(name).filter((v) => POINTS.has(v)).sort().join('');

/** Of the little words English has only these: Chicago's street is La Salle. */
const SMALL = new Set(['of', 'the', 'and', 'at', 'in', 'on', 'by']);
const soft = (v, i, english) => { // "CARL L BROWN" is no Frenchman
  const low = v.toLocaleLowerCase(); if (/^\d+(st|nd|rd|th)$/.test(low) || (i && (english ? SMALL : LITTLE).has(low))) return low; if (/\d/.test(v) || v === 'US' || ROMAN.test(v)) return v;
  return low.replace(/(^|[-/]|['\u2019](?=\p{L}{2}))(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase()).replace(/^Mc(\p{L})/u, (_, b) => `Mc${b.toLocaleUpperCase()}`);
};
const loud = (v) => v === v.toLocaleUpperCase() && /\p{Lu}/u.test(v), shouts = (v) => loud(v) && v.replace(/[^\p{L}]/gu, '').length > 2 && !ROMAN.test(v);
/** For the eye. A word that is shouted is said, a shortened one spelled out where English is spoken; everything else stays as it is written. */
export function say(name, english = true) {
  const raw = String(name).trim().split(/\s+/), all = raw.every((v) => v === v.toLocaleUpperCase()) || raw.some(shouts), words = english ? whole(name) : raw, plain = (v) => v.toLocaleUpperCase().replace(/\./g, '');
  return words.map((v, i) => {
    const was = raw.length === words.length ? raw[i] : v; if (/^\d+(ST|ND|RD|TH)$/.test(was)) return soft(was, i);
    return !(loud(was) && all) && (plain(was) === plain(v) || BEFORE_NAME[plain(was)] === v) ? was : soft(v, i, english);
  }).join(' ');
}
/** The same for a name of the game's own map: well written already, but for a kind of street that somebody has shortened ("Glendale Dr"). */
export function written(name, english = true) {
  const raw = String(name).trim().split(/\s+/), words = english ? whole(name) : raw; if (raw.length !== words.length) return raw.join(' ');
  return raw.map((v, i) => { const short = v.toUpperCase().replace(/\./g, ''); return i > 0 && SHORT[short] && SHORT[short] === words[i] ? soft(words[i], i) : v; }).join(' ');
}

export const ENGLISH = new Set(['US', 'CA', 'AU', 'NZ', 'GB', 'IE', 'ZA']);
/** Where the number stands before the street. Elsewhere behind it. */
const BEFORE = new Set([...ENGLISH, 'FR', 'LU', 'SG', 'HK', 'IL']);
/** The line under one: "14 Elm Street, Powell"; without a number the street alone. Names as they are to be read. */
export function address({ number, street = '', town, country = 'US' }) {
  const first = number ? (BEFORE.has(country) ? `${number} ${street}` : `${street} ${number}`).trim() : street;
  return [first, town].filter(Boolean).join(', ');
}
