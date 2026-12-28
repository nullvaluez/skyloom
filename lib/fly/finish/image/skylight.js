import { flushFrameBlock, frameData } from './frame-block.js';
import { townAhead, wallsAhead } from './town.js';

/**
 * Light in the shade and the exposure of the picture (audit/image.md 4.8). The
 * sky and the lit ground light every surface from one place, `flyAmbient(n)`,
 * in the unit of the key light. The hemisphere light, the diffuse part of the
 * environment map and all that multiplied them are off.
 */
// Degrees of sun; clear sky on level ground (the sun is 5.4 at 25 degrees); its colour at luminance 1; the share of it that is let in; exposure with the sun behind and ahead.
const HOURS = [
  [-12, 0, 0.66, 0.95, 1.9, 1, 3.3, 3.3],
  [-9, 0.06, 0.66, 0.95, 1.9, 1, 3.2, 3.1],
  [-6, 0.18, 0.66, 0.95, 1.9, 1, 3, 2.6],
  [-3, 0.32, 0.68, 0.96, 1.8, 1, 2.6, 2],
  [0, 0.36, 0.68, 0.96, 1.8, 0.95, 2.4, 1.3],
  [3, 0.40, 0.72, 0.97, 1.68, 0.9, 2.25, 1.2],
  [7, 0.49, 0.74, 0.98, 1.62, 0.87, 2.05, 1.35],
  [12, 0.62, 0.78, 0.99, 1.54, 0.8, 1.7, 1.2],
  [26, 0.87, 0.84, 1, 1.43, 0.7, 1.2, 1.12],
  [45, 1.09, 0.84, 1, 1.43, 0.6, 1.12, 1.12],
  [65, 1.22, 0.84, 1, 1.43, 0.6, 1.1, 1.1],
];
// A closed deck as SKY draws it, integrated over its dome in SKY's lab: what it sends down on level ground, what is left of that under a second sheet higher up, its colour. The land has to be lit by the sky one sees, or it lies brown and black under white cloud.
const DECK = [
  [-12, 0, 0, 0.6, 1, 2.1],
  [-6, 0.04, 0.04, 0.62, 1.02, 2.1],
  [-3, 0.09, 0.08, 0.75, 1, 1.7],
  [0, 0.3, 0.2, 1.15, 0.935, 1.2], // drawn, a low sun's deck is half again as red: its shade is held cooler, or winter land turns brown
  [3, 0.6, 0.28, 1.08, 0.96, 1.15],
  [7, 1.1, 0.45, 1, 0.985, 1.12],
  [14, 1.35, 0.62, 0.94, 1, 1.16],
  [30, 1.5, 0.76, 0.9, 1.01, 1.2], // drawn, a thick deck at noon sends a quarter more: held back, or the land turns milky
  [60, 1.8, 0.95, 0.9, 1.01, 1.2],
];
// How golden the sun itself is, 0 white to 1 = 4,700 K: daylight through as much air as lies before it at that height. What the older
// passes hand over loses its gold between 16 and 23 degrees, and with it every winter noon its warm side and its cool shade.
const BEAM = [[14, 1.08], [18, 0.93], [23, 0.73], [30, 0.585], [45, 0.445], [60, 0.37], [90, 0.34]], GOLD = [0.228, -0.033, -0.344], DEEP = [0.02, -0.004, -0.045];
const SHADE = [0.03, 0.06, 0.115]; // sky light at night on level ground, where SKY does not say it by the real moon
/** By night the picture opens by what lights the land. reads: so much light on level ground reads at the hour's own exposure; follow: how far the exposure follows below that, in stops, most: at the utmost. moon: how much of the moon is lost on an eye among a city's lamps; glow: what the sky over a city sends down, all of it under a closed deck. full: of the light a high full moon gives to open country what is above this counts a fifth, or a clear midnight is as bright as a dull noon. */
export const NIGHT = { reads: 0.55, follow: 0.4, most: 0.75, moon: 0.75, glow: [0.1, 0.075, 0.05], full: 0.3 };
/** Under two or three sheets the land gets a third of the light. The picture opens by so much of the difference, in stops, at the utmost: a grey morning is softer than a bright one, not black. */
export const MURK = { follow: 0.5, most: 1.15 };
/** How much of what one meters with the sun behind is walls, in a town and of that in open country, and how far the exposure follows them. */
export const WALLS = { share: 0.5, country: 0.1, most: 0.33 };
const CITY = [0.17, 0.105, 0.05]; // what a lit city sends up into the air above it
const GROUND = [0.17, 0.16, 0.15], SNOW = [0.52, 0.55, 0.60]; // how much of the light the land sends back, and how much under snow: shade is full of light there
let snowy = 0;
const HERO = 1.9, SOFT_HERO = 1.2; // the aircraft one looks at all day is lit like an actor: its shaded side reads, against the sun too. Soft light needs little of that

/** A table's row for a sun this high, without the first column. */
const rows = new Map([HOURS, DECK, BEAM].map((table) => [table, new Array(table[0].length - 1)]));
function hour(table, deg) {
  const row = rows.get(table);
  let i = 1;
  while (i < table.length - 1 && table[i][0] < deg) i++;
  const a = table[i - 1], b = table[i], t = Math.min(1, Math.max(0, (deg - a[0]) / (b[0] - a[0])));
  for (let j = 0; j < row.length; j++) row[j] = a[j + 1] + (b[j + 1] - a[j + 1]) * t;
  return row;
}

/** exposure: what the display pass multiplies scene light by, before the photo slider. town: 1 among a city's towers, 0 in the country. facing: how far the view turns towards the sun, 0..1. blind: 1 inside a cloud at night. used: how far the eye takes the light of the shade for white, 0..1: one who stands in it sees a grey pavement and a brown roof there, not blue and mauve (foot/service.js). sun: the disc in the sky, its light on the eye. foot: the eyes of whoever stands on the ground, null in the air (foot/world/sees.js). */
export const picture = { exposure: 1, sunDeg: 45, town: 0, facing: 0, blind: 0, used: 0, foot: null, sun: { dir: [0, 1, 0], light: [0, 0, 0], deg: -90 } };
/** Neutral: a style without the cinema environment keeps its own lights. */
export function skylightOff() {
  frameData.amb.fill(0);
  frameData.flags[0] = 1;
  picture.exposure = 1; picture.sunDeg = 45; picture.town = picture.facing = picture.blind = 0; picture.sun.deg = -90;
}

const LUM = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const held = new Float32Array(frameData.amb.length);
/** Draw something that brings its own lights, such as an old cockpit: nothing from here reaches it. */
export function withOwnLight(draw) {
  const { amb, flags, mist } = frameData, share = flags[0], inside = mist[3];
  held.set(amb); amb.fill(0); flags[0] = 1; mist[3] = 0;
  flushFrameBlock();
  try { draw(); } finally { amb.set(held); flags[0] = share; mist[3] = inside; flushFrameBlock(); }
}

/** What this hour asks for with the sun behind and ahead. */
const meter = { behind: 1, ahead: 1 };
/** Once the camera stands where this picture is taken from: a camera meters the way it looks. It follows like an eye, and jumps with a cut. */
export function expose(camera, dt, cut) {
  if (frameData.flags[0]) return; // a style with its own lights
  const m = camera.matrixWorld.elements, [x, , z] = picture.sun.dir;
  const c = -(m[8] * x + m[10] * z) / Math.max(1e-4, Math.hypot(m[8], m[10]) * Math.hypot(x, z)), t = Math.min(1, Math.max(0, (c - 0.1) / 0.8)), want = t * t * (3 - 2 * t);
  picture.facing += (want - picture.facing) * (cut ? 1 : 1 - Math.exp(-dt / 0.5));
  picture.exposure = frameData.sunE[3] = meter.behind * (meter.ahead / meter.behind) ** picture.facing;
}

/** Last step of updateCinemaFrame: `e` is its environment. */
export function applySkylight(e, runtime, dt = 0.016) {
  const sin = Math.min(1, Math.max(-1, e.sunDir[1])), deg = (Math.asin(sin) * 180) / Math.PI;
  const [clear, r, g, b, share, behind, ahead] = hour(HOURS, deg), [deck, under, ...hue] = hour(DECK, deg), tint = [r, g, b], { amb, sunDir, sunE } = frameData;
  const night = e.night, agl = runtime.cinemaGeography?.aglM ?? 1100, high = Math.min(1, Math.max(0, (agl - 1500) / 4500));
  const town = (picture.town = townAhead(runtime, dt)), lamps = (0.2 * (e.cityBounce ?? 0) + 0.8 * town) * (1 - high) * night; // the satellite sees every suburb as a city
  const used = picture.used * (1 - night), even = LUM(tint);
  if (used) for (let i = 0; i < 3; i++) tint[i] += used * (even - tint[i]);
  const gold = Math.min(1, Math.max(0, (deg - 14) / 4)), own = LUM(e.keyColor), [golden] = hour(BEAM, deg);
  const deep = Math.min(1, Math.max(0, (deg - 2) / 4)) * Math.min(1, Math.max(0, (12 - deg) / 4)); // and round seven degrees, where it goes through seven times the air
  for (let i = 0; i < 3; i++) e.keyColor[i] = (e.keyColor[i] + gold * ((1 + golden * GOLD[i]) * own - e.keyColor[i])) * (1 + deep * DEEP[i]);
  const cover = e.overcast, moonlit = 1 - NIGHT.moon * town * (1 - high) * night, shade = e.nightSky ?? SHADE;
  e.sun *= moonlit;
  e.sunAloft = e.sun; // what the clouds get, whatever is held back from the land
  // The shade gives most of it, a clear night has deep shadows; under a deck, where there is nothing but shade, it keeps what it has.
  const beam = LUM(e.keyColor) * e.sun * Math.max(0, e.keyDir[1]), soft = LUM(shade) * moonlit * night, given = beam + LUM(shade);
  const less = given > NIGHT.full ? 0.8 * (1 - NIGHT.full / given) * night * (1 - town) : 0, direct = (1 - less) ** 0.6, dim = (1 - less * (1 - Math.min(1, cover / 0.7))) ** 1.55;
  const held = beam * (1 - direct) + soft * (1 - dim); // no reason for the picture to open
  e.sun *= direct;
  const sheet = runtime.sky?.field?.sheet ?? 0, lid = deck + (under - deck) * sheet;
  snowy += ((runtime.season?.snow ?? 0) - snowy) * (1 - Math.exp(-dt / 2)); // what the calendar has laid under the eye (nature/season.js)
  for (let i = 0; i < 3; i++) {
    const sun = e.keyColor[i] * e.sun, up = clear * tint[i] * share * (1 - cover) + lid * hue[i] * cover
      + shade[i] * moonlit * night * dim + NIGHT.glow[i] * lamps * (0.2 + 0.8 * cover);
    const down = (GROUND[i] + (SNOW[i] - GROUND[i]) * snowy) * 0.9 * (sun * Math.max(0, e.keyDir[1]) + up) + CITY[i] * lamps;
    // The sky is brighter round the sun than opposite it.
    amb[i] = up; amb[4 + i] = down;
    amb[8 + i] = 0.5 * (1.15 * up + down); amb[12 + i] = 0.5 * (0.9 * up + down); amb[16 + i] = 0.5 * (up + down);
    sunDir[i] = e.keyDir[i]; sunE[i] = sun; picture.sun.dir[i] = e.sunDir[i]; picture.sun.light[i] = sun;
  }
  amb[3] = HERO + (SOFT_HERO - HERO) * cover * (1 - night);
  const field = runtime.sky?.field, inside = runtime.sky?.air?.inCloud ?? 0;
  for (let i = 0; i < 3; i++) frameData.mist[i] = Math.PI * (field?.inner?.[i] ?? 0);
  frameData.mist[3] = field?.inner ? inside : 0;
  frameData.flags[0] = 0;
  picture.sunDeg = picture.sun.deg = deg;
  // Inside a cloud at night there is nothing to open up for: it would only turn the murk bright. In the lounge one sits in a lit room.
  picture.blind = night * (runtime.sky?.air?.inCloud ?? 0);
  const level = LUM(sunE) * Math.max(0, e.keyDir[1]), land = level * (1 - 0.8 * cover) + LUM(amb), open = Math.min(NIGHT.most, Math.max(0, NIGHT.follow * Math.log2(NIGHT.reads / Math.max(land + held, 1e-4))));
  // Close over a lit city its windows are the light to measure, not the sky.
  const low = 0.85 ** (night * town * Math.min(1, Math.max(0, (1100 - agl) / 800))) * 2 ** (open * night * (1 - town)) * (1 - 0.3 * picture.blind) * (runtime.airportWatch?.active ? 1 - 0.35 * night : 1);
  const fair = level / (1 - 0.7 * sheet) + LUM(tint) * clear * share, murk = 2 ** (Math.min(MURK.most, MURK.follow * Math.max(0, Math.log2(fair / Math.max(level * (1 - cover) + LUM(amb), 1e-4)))) * (1 - night) * Math.min(1, Math.max(0, (deg + 2) / 12))); // little while the sun is low: the colours of a dawn are strong enough
  // The table is set for level ground. A low sun gives that a tenth of its beam and all of it to a wall: with the sun behind one, a town is walls.
  const flat = level + LUM(amb), walls = Math.max(1, (LUM(sunE) * Math.sqrt(1 - Math.min(1, e.keyDir[1] ** 2)) + 0.6 * LUM(amb)) / Math.max(flat, 1e-3)), up3 = Math.min(1, Math.max(0, deg / 3));
  const upright = (1 + WALLS.share * (WALLS.country + (1 - WALLS.country) * Math.max(town, wallsAhead())) * (walls - 1) * up3) ** -WALLS.most, shut = 1 + (upright - 1) * (1 - night) * (1 - cover);
  // A sun that is not there does not dazzle either.
  meter.behind = behind * shut * low * murk; meter.ahead = behind * (ahead / behind) ** (1 - cover) * low * murk;
  e.fill = 0; e.environment = 1;
  e.exposureStops = 0; e.exposure = 1;
}
