/**
 * What the calendar does to the land. A small climate: the mean temperature of
 * the season at sea level from latitude, continent and day, 6 K colder a
 * kilometre up, and from that the leaves, the grass and the snow. No weather,
 * no memory: the same day at the same place always looks the same.
 */
import { EARTH } from '../atlas/earth.js';
import { factsOf, placeOf } from '../atlas/index.js';
import { soft } from '../atlas/soft.js';

export const LAPSE = 0.006;
const DAY = 86400000, RAD = Math.PI / 180;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Seas and continents: [lat, lon, reach lat, reach lon, warmer by, swing times].
const REGIONS = [
  [54, 2, 14, 16, 5, 0.46], [64, 8, 8, 13, 6.5, 0.6], [53, 32, 9, 13, 3.4, 0.86], // western Europe, Norway, eastern Europe
  [47, -96, 12, 17, -2, 1.1], [45, -124, 16, 9, 2.4, 0.48], // the American interior, its west coast
  [40, 14, 7, 24, 3.6, 0.92], [38.5, -6, 5, 7, 3.2, 0.86], // the Mediterranean and its western shore: green in winter
  [62, 125, 14, 32, -5, 1.35], [42, 117, 9, 14, -1.5, 1.2], [25, 76, 10, 24, 3.5, 1], // Siberia, northern China, India
];

/** Mean and half swing of the year at sea level (C), and the day of the year it is warmest. */
export function climate(lat, lon) {
  const a = Math.abs(lat), south = ss(5, -5, lat); // the equator is no line either
  let mean = 27 - 0.008 * a * a - 1.5 * south, swing = 19 * (1 - Math.exp(-((a / 38) ** 2))) * (1 - 0.54 * south);
  for (const [la, lo, h, w, warm, k] of REGIONS) {
    const d = ((lon - lo + 540) % 360) - 180, near = Math.exp(-(((lat - la) / h) ** 2) - (d / w) ** 2);
    mean += warm * near; swing *= 1 + (k - 1) * near;
  }
  return { mean, swing, peak: lat < 0 ? 18 : 200 };
}

/** Which way the year goes, from the days since midsummer (-182 to 182): the turn from one law to the other takes three weeks, no single night. */
const falling = (phase) => ss(-12, 12, Math.sign(phase) * Math.min(Math.abs(phase), 182.625 - Math.abs(phase)));

function dayLength(lat, day) {
  const decl = -23.44 * RAD * Math.cos(((day + 10) / 365.25) * 2 * Math.PI), c = -Math.tan(Math.max(-66, Math.min(66, lat)) * RAD) * Math.tan(decl);
  return (24 / Math.PI) * Math.acos(Math.min(1, Math.max(-1, c)));
}

/**
 * The season of a place, for the shaders and for seasonAt():
 *   now, peak  mean temperature today and at the height of summer, at sea level
 *   fall       1 on the falling side of the year, 0 on the rising one, and between the two around midsummer, midwinter and the equator
 *   turn, drop how far autumn has come by the light alone, whatever the height
 *   gate       cold turns no leaf before the days grow short (earlier in the north)
 *   dry, from  how much of the snow never falls here, and the height from which it lies all the same (../atlas/earth.js)
 *   by         how much warmer (or colder) the snow behaves today than the climate has it, in K: what the weather report saw (reported)
 */
export function seasonOf(lat, lon, ms) {
  const { mean, swing, peak } = climate(lat, lon), year = new Date(ms).getUTCFullYear(), day = (ms - Date.UTC(year, 0, 0)) / DAY;
  const phase = ((day - peak + 547.875) % 365.25) - 182.625, wave = Math.cos((phase / 365.25) * 2 * Math.PI); // -182 to 182 days from midsummer
  const cold = mean - swing, down = (1 - wave) / 2, late = 0.5 - 0.006 * Math.max(0, Math.abs(lat) - 35), temperate = ss(12, 9, cold), light = dayLength(lat, day);
  const fall = falling(phase), other = 1 - fall, south = ss(5, -5, lat); // six months apart the two halves of the Earth are each other's opposite
  return {
    now: mean + swing * wave, peak: mean + swing, fall: lat < 0 ? fall * south + other * (1 - south) : other * south + fall * (1 - south),
    turn: temperate * Math.max(ss(0.46, 0.72, down), ss(10.2, 9, light)), // these two count as far as the year is falling
    drop: temperate * Math.max(ss(0.68, 0.84, down), ss(9.2, 8.3, light)),
    gate: ss(late - 0.16, late, down), ...drought(lat, lon), by: 0,
  };
}

/**
 * The climate knows what is usual, the report what lies there today: Stockholm is bare in a mild December, and Goreme white after a
 * night of snow. depthM of snow at groundM above the sea; from there the line climbs and falls with the hills as before.
 */
export function reported(s, depthM, groundM) {
  if (!Number.isFinite(depthM) || !Number.isFinite(groundM)) return s;
  const none = 2.5 - 3.5 * s.fall, full = -3.5 - 2.5 * s.fall, t = s.now - LAPSE * groundM, want = depthM < 0.01 ? (s.fall < 1 ? 3 : -0.5) : none - 0.5 + (full - none) * (0.45 + 0.55 * Math.min(1, depthM / 0.08));
  return { ...s, by: depthM < 0.01 ? Math.max(0, want - t) : depthM < 0.08 ? want - t : Math.min(0, want - t), dry: depthM < 0.01 ? s.dry : 0 };
}

/** A year of twelve digits (../atlas/earth.js) on this day: each month's stands in its middle, and between two of them it goes over from day to day. */
export function monthly(digits, ms) {
  if (!digits) return 0; const d = new Date(ms), m = d.getUTCMonth() + (d.getUTCDate() - 15 + d.getUTCHours() / 24) / 30.5, i = Math.floor(m), f = m - i, of = (k) => Number(digits[(k + 12) % 12]);
  return of(i) * (1 - f) + of(i + 1) * f;
}
/** 0..1, how green open land stands on this day where the rain makes the year. */
export const rainsAt = (digits, ms) => monthly(digits, ms) / 9;

/** Over some sixty kilometres: no white plain ends along a border, and nobody who flies over one sees the snow on all mountains change at once. */
const drylands = soft((lat, lon) => { const [d, f] = factsOf(EARTH, placeOf(lat, lon)).dry; return [d, d * f]; });
function drought(lat, lon) { const [dry, from] = drylands(lat, lon); return { dry, from: dry > 1e-6 ? from / dry : 0 }; }
const lies = (s, altM) => 1 - s.dry * (1 - ss(s.from, s.from + 900, altM));
/** The same sums as SEASON_GLSL, for one height above the sea. */
export function seasonAt(s, altM) {
  const t = s.now - LAPSE * altM, top = s.peak - LAPSE * altM, hi = Math.min(13, top - 1.5), lo = Math.min(8.5, top - 5);
  const mix = (rising, fall) => rising + (fall - rising) * s.fall, turn = mix(0, Math.max(ss(hi, lo, t) * s.gate, s.turn));
  const drop = mix(1 - ss(Math.min(9.5, top - 7), Math.min(14.5, top - 2.5), t), Math.max(ss(Math.min(8.2, top - 5.5), Math.min(4.8, top - 9), t) * s.gate, s.drop));
  return { leaf: 1 - drop, autumn: turn * (1 - drop * 0.4), green: ss(1.5, 9, t), snow: mix(ss(2.5, -3.5, t + s.by), ss(-1, -6, t + s.by)) * lies(s, altM), tempC: t };
}
/** The height where half the ground is white. */
export const snowLine = (s) => Math.max(0, (s.now + s.by + 0.5 + 3 * s.fall) / LAPSE, s.dry > 0.5 ? s.from + 450 : 0);
/** Lakes close where the season is well below freezing, and not where a mild winter has left the ground bare. */
export const iceAt = (s, altM) => ss(-4, -8, s.now + Math.max(0, s.by) - LAPSE * altM);

/**
 * Hoarfrost, 0..1. It grows through a cold, clear, still night, by sunrise every twig is white, and before noon it is gone. hour: by the
 * sun, 0..24. The one thing here that asks the weather: under cloud, in wind and in rain there is little or none.
 */
export function frostAt(tempC, hour, { overcast = 0, windMps = 3, wet = 0 } = {}) {
  const night = ss(19.5, 26, hour < 12 ? hour + 24 : hour) * (hour < 12 ? ss(11, 8.8, hour) : 1);
  return ss(3.5, -1.5, tempC) * night * (1 - 0.8 * ss(0.5, 0.9, overcast)) * ss(11, 6, windMps) * (1 - Math.min(1, wet));
}
export const FROST_UNIFORMS = { uNatFrost: { value: 0 } };
/** What it is made of: ice needles, a little bluer than snow and never as bright, because one sees between them. */
export const RIME = 'vec3(.54, .585, .65)';

export const SEASON_UNIFORMS = {
  uNatSeason: { value: [20, 24, 0, 0, 0, 0, 0, 0, 0] }, // now, peak, fall, turn, drop, gate, dry, from, by
  uNatLeafy: { value: 1 }, // how many of the trees round here lose their leaves, 0..1 (ForestLayer): of the woods beyond them the map only says that they are woods
};
/** The share of leafy trees over the forest's live tiles, or null while there are too few to say. Tiles of planted guests carry no such count. */
export function leafyShare(tiles) {
  let leafy = 0, trees = 0;
  for (const { state, stats: s } of tiles) if (state === 'live' && s?.trees > 0 && Number.isFinite(s.deciduous)) { leafy += s.deciduous * s.trees; trees += s.trees; }
  return trees > 500 ? leafy / trees : null;
}
export function writeSeason(s) {
  const u = SEASON_UNIFORMS.uNatSeason.value;
  u[0] = s.now; u[1] = s.peak; u[2] = s.fall; u[3] = s.turn; u[4] = s.drop; u[5] = s.gate; u[6] = s.dry; u[7] = s.from; u[8] = s.by;
}

/** How much of an inland water is under ice. For whoever draws water: the sea never freezes here. */
export const ICE_GLSL = `float natIce(float alt) { return (1. - smoothstep(-6.3, -5.7, uNatSeason[0] + max(0., uNatSeason[8]) - ${LAPSE} * alt)) * smoothstep(1.5, 4., alt); }`;

export const SEASON_GLSL = /* glsl */ `
uniform float uNatSeason[9];
${ICE_GLSL}
// x how far the leaves have turned, y how many have fallen, z green of the grass, w snow. By height above the sea.
vec4 natSeason(float alt) {
  float t = uNatSeason[0] - ${LAPSE} * alt, top = uNatSeason[1] - ${LAPSE} * alt;
  float turn = max((1. - smoothstep(min(8.5, top - 5.), min(13., top - 1.5), t)) * uNatSeason[5], uNatSeason[3]);
  float drop = max((1. - smoothstep(min(4.8, top - 9.), min(8.2, top - 5.5), t)) * uNatSeason[5], uNatSeason[4]);
  float spring = 1. - smoothstep(min(9.5, top - 7.), min(14.5, top - 2.5), t);
  float lies = 1. - uNatSeason[6] * (1. - smoothstep(uNatSeason[7], uNatSeason[7] + 900., alt)); // where it hardly ever snows the cold alone lays none
  return mix(vec4(0., spring, smoothstep(1.5, 9., t), (1. - smoothstep(-3.5, 2.5, t + uNatSeason[8])) * lies), vec4(turn, drop, smoothstep(1.5, 9., t), (1. - smoothstep(-6., -1., t + uNatSeason[8])) * lies), uNatSeason[2]);
}
`;
