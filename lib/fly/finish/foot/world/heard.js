import { clamp, mix, smooth } from '../calc.js';

/**
 * What one hears of a place while one stands in it, by hour, season, weather and what is round one: how often each voice calls, how loud each bed
 * lies, how much the walls answer. The flight hears the land from above (flight/audio/places.js) and goes on doing so; this is what is nearer: a
 * crow in that tree, a dog behind that fence, chimes on a porch when the wind takes them. Pure.
 *
 * here: { lat, lon, day 0..1, hour, date (day of the year), airC, wind m/s, gust 0..1, rain 0..1, snows 0..1, snow 0..1 on the ground, wet 0..1,
 *         wood, field, town, dense, shore, high (m over the sea), trees 0..1 within some 60 m, roof 0..1 one stands on one, walls 0..1 how much one stands between houses }
 */
const inside = (v, a, b, soft) => smooth(a - soft, a, v) * smooth(b + soft, b, v);
/** Of the year as birds count it: 0 in winter, 1 while they sing, 0 again after midsummer. */
export const singing = (date, lat) => { const d = ((date + (lat < 0 ? 182.5 : 0)) % 365.25); return smooth(48, 92, d) * smooth(214, 184, d); };
/** Leaves on the trees, 0..1. */
export const leafy = (date, lat) => { if (Math.abs(lat) < 24) return 1; const d = ((date + (lat < 0 ? 182.5 : 0)) % 365.25); return smooth(100, 132, d) * smooth(322, 296, d); };

/** Calls a minute. */
export function callsNear(h, out = {}) {
  for (const k in out) out[k] = 0;
  const { lat, lon, day, hour, date, airC, wind, rain, snows, snow, town, dense, wood, field, trees, roof } = h;
  const still = (1 - 0.85 * rain) * smooth(17, 9, wind), low = 1 - 0.9 * roof, homes = town * (1 - 0.8 * dense), green = clamp(Math.max(trees, wood, 0.35 * field), 0, 1), awake = day * still * low;
  const america = inside(lon, -168, -52, 4), east = inside(lon, -106, -58, 3), europe = inside(lon, -12, 42, 4) * inside(lat, 35, 68, 3), temperate = inside(Math.abs(lat), 26, 62, 6), song = singing(date, lat), dawn = smooth(2.6, 0.7, Math.abs(hour - 6.6)), dusk = smooth(1.6, 0.4, Math.abs(hour - 18.6)), frost = smooth(-18, -4, airC);
  out.crow = 1.3 * awake * temperate * (0.35 + 0.65 * Math.max(field, homes, 0.6 * wood)) * (h.high > 2600 ? 0 : 1);
  out.raven = 0.8 * awake * smooth(1500, 2300, h.high) * inside(Math.abs(lat), 28, 68, 5);
  out.chickadee = 1.1 * awake * green * frost * america * inside(lat, 36, 61, 3) * (h.high > 3300 ? 0 : 1);
  out.feebee = 1.2 * awake * green * america * inside(lat, 37, 61, 3) * smooth(20, 62, date) * smooth(180, 140, date) * (0.3 + 0.7 * dawn);
  out.cardinal = 2 * awake * green * east * inside(lat, 24, 45, 2) * Math.max(song, 0.5 * smooth(28, 50, date) * smooth(200, 150, date)) * (0.4 + 0.6 * dawn);
  out.robin = 2.6 * awake * green * america * inside(lat, 26, 64, 4) * song * (0.25 + 0.75 * Math.max(dawn, dusk));
  out.blackbird = 2.4 * awake * green * europe * song * (0.25 + 0.75 * Math.max(dawn, dusk));
  out.tit = 1.3 * awake * green * europe * smooth(8, 40, date) * smooth(190, 150, date);
  out.magpie = 0.5 * awake * Math.max(homes, field) * (1 - america) * temperate;
  out.sparrow = 1.5 * awake * Math.max(homes, 0.5 * dense) * (0.5 + 0.5 * smooth(-8, 6, airC));
  out.dove = 0.9 * awake * homes * america * inside(lat, 15, 49, 3) * smooth(6, 14, airC) * (0.4 + 0.6 * dawn);
  out.pigeon = 0.8 * day * still * dense;
  out.drum = 0.35 * awake * wood * temperate * (0.35 + 0.65 * smooth(20, 70, date) * smooth(170, 130, date));
  out.scolds = 0.25 * awake * trees * temperate * america * smooth(-12, 2, airC);
  out.dog = 0.75 * homes * low * (0.3 + 0.7 * day) * smooth(24.5, 21.5, hour) * smooth(5.2, 7, hour);
  out.chimes = homes * low * 3.2 * smooth(1.6, 5.5, wind) * (0.35 + 0.65 * h.gust);
  out.halyard = 1.6 * smooth(0.15, 0.4, town) * low * smooth(3.5, 8, wind) * (0.3 + 0.7 * h.gust);
  out.door = 0.22 * homes * low * (0.25 + 0.75 * day); out.starts = 0.11 * homes * low * Math.max(day, 0.5 * dusk) * (1 + 1.4 * smooth(1.2, 0.3, Math.abs(hour - 7.6)));
  out.garage = 0.09 * homes * low * Math.max(day, dusk);
  out.drips = 1.4 * h.wet * (1 - rain) * smooth(0, 3, airC) * Math.max(homes, 0.6 * trees, 0.5 * dense) * low + 1.1 * snow * smooth(0.5, 4, airC) * homes * low;
  out.groan = 0.35 * trees * smooth(6, 12, wind) * low; out.snap = 0.22 * Math.max(wood, 0.3 * trees) * (0.4 + 0.6 * smooth(4, 10, wind)) * low * (1 - 0.5 * snow);
  if (snows > 0) for (const k in out) out[k] *= 1 - 0.55 * snows; // while it snows nobody has much to say
  return out;
}

/** How likely a machine or children are at it now, 0..1 each: they last for minutes (sound.js keeps them where they are). weekday: 0 is Sunday. */
export function workNear({ day, hour, date, lat, airC, rain, snows, snow, town, dense, roof, weekday = 3 }, out = {}) {
  const homes = town * (1 - dense) * (1 - roof), dry = 1 - Math.min(1, 1.5 * rain + snows), free = weekday === 0 || weekday === 6, grows = leafy(date, lat), d = (date + (lat < 0 ? 182.5 : 0)) % 365.25;
  out.mower = 0.5 * homes * day * dry * grows * smooth(9, 15, airC) * smooth(8.5, 10, hour) * smooth(20, 18, hour) * (free ? 1 : 0.6);
  out.blower = 0.42 * homes * day * dry * smooth(285, 300, d) * smooth(352, 335, d) * smooth(8.5, 9.5, hour) * smooth(18, 16.5, hour);
  out.plough = 0.75 * homes * smooth(0.25, 0.6, snow) * smooth(3, 0, airC) * smooth(6, 7.5, hour) * smooth(21, 19, hour) * (0.4 + 0.6 * snows);
  out.play = 0.6 * homes * dry * smooth(-2, 9, airC) * day * (free ? smooth(9.5, 11, hour) * smooth(20, 18, hour) : smooth(15, 15.8, hour) * smooth(20, 18, hour));
  return out;
}

/** What lies over the place, 0..1 each. */
export function bedsNear(h, out = {}) {
  const { wind, gust, trees, wood, town, dense, day, hour, rain, roof, high, snow } = h, leaves = leafy(h.date, h.lat), blows = smooth(0.8, 9, wind) * (0.55 + 0.75 * gust), needles = clamp(wood * smooth(900, 2200, high) + 0.6 * wood * smooth(48, 58, Math.abs(h.lat)), 0, 1), broad = Math.max(trees, wood) * (1 - needles);
  out.twigs = broad * (1 - leaves) * blows + 0.55 * roof * smooth(2, 10, wind); out.leaves = broad * leaves * blows; out.needles = needles * blows + 0.5 * smooth(1800, 3000, high) * smooth(1, 9, wind);
  out.street = 0.55 * town * (1 - 0.5 * dense) * (0.3 + 0.7 * Math.max(day, smooth(23, 20, hour) * smooth(5, 6.5, hour))) * mix(1, 0.45, snow);
  out.rain = rain * (1 - 0.3 * wood); out.hush = 0.35 + 0.65 * smooth(0.5, 5, wind); out.fans = roof * smooth(0.3, 0.8, dense + 0.4 * town);
  return out;
}

/** How the place answers: how much of a sound comes back, how long, and how much of its high notes; snow takes most of it. */
export function answerOf({ walls = 0, dense = 0, wood = 0, snow = 0, roof = 0 }) {
  const open = 1 - 0.8 * roof;
  return { wet: clamp((0.34 * walls + 0.42 * walls * dense + 0.1 * wood) * open, 0, 0.6) * mix(1, 0.3, snow), sec: mix(0.45, 1.7, dense) , bright: mix(4200, 1500, Math.max(snow, 0.6 * wood)) };
}

/** Of a voice: [files, m it is off at least and at most, m over the ground, loudness, how far its pitch may stray]. */
export const VOICES = {
  crow: [['crow-1', 'crow-2', 'crow-3'], 45, 190, 14, 1.25, 0.05], raven: [['raven-1', 'raven-2'], 50, 260, 40, 1.35, 0.05], chickadee: [['chickadee-1', 'chickadee-2'], 9, 42, 6, 0.5, 0.05], feebee: [['feebee'], 18, 80, 9, 0.6, 0.03], cardinal: [['cardinal'], 18, 90, 10, 0.75, 0.04],
  robin: [['robin'], 16, 80, 9, 0.7, 0.04], blackbird: [['blackbird'], 16, 90, 9, 0.75, 0.05], tit: [['tit'], 12, 60, 7, 0.55, 0.05], magpie: [['magpie'], 25, 110, 10, 0.8, 0.06], sparrow: [['sparrow-1', 'sparrow-2'], 7, 34, 3.5, 0.42, 0.08], dove: [['dove'], 22, 90, 8, 0.6, 0.03], pigeon: [['pigeon'], 7, 26, 9, 0.4, 0.05],
  drum: [['drum'], 45, 190, 10, 1, 0.08], scolds: [['scolds'], 10, 32, 6, 0.55, 0.06], dog: [['dog-1', 'dog-2', 'dog-3'], 35, 150, 0.5, 1.15, 0.12], chimes: [['chimes-1', 'chimes-2', 'chimes-3'], 14, 45, 2.3, 0.42, 0], halyard: [['halyard-1', 'halyard-2'], 35, 120, 5, 0.55, 0.05], door: [['door'], 25, 110, 1, 0.8, 0.08],
  starts: [['starts'], 40, 130, 0.6, 0.95, 0.06], garage: [['garage'], 35, 110, 1.5, 0.6, 0.05], drips: [['drips'], 3, 14, 2.4, 0.22, 0.2], groan: [['groan-1', 'groan-2'], 9, 30, 6, 0.4, 0.12], wings: [['wings-1'], 4, 20, 0.3, 0.8, 0.1], bigwings: [['wings-2'], 8, 30, 0.3, 0.9, 0.1], jingle: [['jingle'], 1, 9, 0.5, 0.16, 0.05], snap: [['snap'], 9, 45, 1, 0.5, 0.15],
};
/** Who stays where he is and calls again from there: [s at least, s at most]. */
export const STAYS = { crow: [20, 70], raven: [15, 50], chickadee: [12, 45], feebee: [40, 120], cardinal: [50, 160], robin: [50, 180], blackbird: [60, 200], tit: [30, 90], magpie: [10, 40], sparrow: [20, 80], dove: [60, 200], pigeon: [30, 90], drum: [60, 200], scolds: [15, 40], dog: [40, 140], chimes: [1e9, 1e9], halyard: [1e9, 1e9], drips: [60, 200] };
/** What one hears of something so far off: loudness 0..1 and the highest note that comes through, Hz. */
export const overThere = (m, snow = 0) => ({ loud: (9 / (9 + m)) ** 0.92 * mix(1, 0.7, snow * smooth(10, 60, m)), dull: clamp(17000 / (1 + m / mix(150, 80, snow)), 500, 17000) });
