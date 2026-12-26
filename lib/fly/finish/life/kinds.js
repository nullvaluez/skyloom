import { EARTH_SURFACE as L } from '../../stylized-earth.js';
import { MODE } from './modes.js';

/**
 * The kinds of living and moving things: the model of each (public/finish/life),
 * how it moves, how many, how high and how fast, and under `where` the ground,
 * the months, the height of the sun and the weather it wants. Which of them live
 * in a region says ../atlas/life.js. A new kind is one row here, its name there
 * and one model.
 *
 *   often  groups on a cell of two kilometres; n how many are in one; wide how far they stand apart (m)
 *   reach  how far off a group is still drawn (m); high metres over the ground (fliers), or over the group's place
 *   clips  [clip, seconds a loop, or metres of ground a loop where it walks] of the film: A, then B
 *   silent it lives where the map says nothing too: most savanna, steppe and desert is on no map
 *   trail  [kind, how many] goes the same way with it; with: [[kind, how many, how far from it (m)], ...] stand round it
 *   size   birds, dolphins and skiers stand here half as large again as they are: one sees them from a cockpit, not from a hide
 *   runs   how fast it bolts when a jet comes in low (m/s); leap: metres of ground a loop of its gallop
 *   p      numbers of its mode (table.js); tilt half its length, for the slope it stands on
 */
const DRY = [L.grass, L.farmland, L.scrub, L.bare, L.sand, L.rock], GRASS = [L.grass, L.farmland, L.scrub], WILD = [L.grass, L.scrub, L.bare, L.wood], SAVANNA = [L.grass, L.farmland, L.scrub, L.wood, L.bare], /* the map calls much of the Serengeti a wood */ SAND = [L.sand, L.bare, L.scrub, L.rock], OPEN = [...DRY, L.developed, L.wood, L.wetland], WET = [L.water, L.tidal, L.wetland], WATER = [L.water, L.tidal];
const herd = (model, often, n, wide, v, stride, where, more = {}) => ({ model, mode: MODE.herd, often, n, wide, v, reach: 2700, clips: ['walk', stride, 'eat', 5.5], size: [0.9, 1.06], p: [26, 0, 0, 0], tilt: 0.5, ...more, where: { sun: [-9, 90], flat: 0.42, ...where } });
const boat = (model, often, n, wide, v, lap, where, more = {}) => ({ model, mode: MODE.sail, often, n, wide, v, reach: 5200, clips: ['still', 1, 'still', 1], size: [0.9, 1.1], p: [lap[0], lap[1], 0.5, 1], heel: 0, ...more, where: { land: WATER, sun: [-3, 90], wind: [0, 16], ...where } });
const whale = (months) => ({ model: 'whale', mode: MODE.whale, often: 0.8, n: [2, 5], wide: 420, v: 1.9, reach: 4200, clips: ['swim', 7, 'breach', 4], size: [0.88, 1.08], p: [500, 160, 0, 0.55], where: { land: WATER, sea: true, months } });

export const KINDS = {
  hawk: { model: 'hawk', mode: MODE.soar, often: 1.9, n: [1, 3], wide: 62, v: 11, reach: 950, high: [170, 560], clips: ['flap', 0.62, 'glide', 7], size: [1.7, 2.1], p: [30, 1.6, 0.86, 0],
    where: { lat: [-55, 68], land: OPEN, sun: [9, 90], wind: [0, 15], temp: [-14, 45], dry: true, elev: [-50, 3400] } },
  gull: { model: 'gull', mode: MODE.soar, often: 0.9, n: [18, 60], wide: 70, v: 10.5, reach: 2600, high: [12, 55], clips: ['flap', 0.44, 'glide', 5], size: [1.4, 1.75], p: [36, 2.2, 0.55, 0],
    where: { land: WET, sun: [-3, 90], wind: [0, 20], elev: [-50, 1400] } },
  goose: { model: 'goose', mode: MODE.wedge, often: 0.26, n: [15, 43], wide: 60, v: 17, reach: 3600, high: [240, 820], clips: ['flap', 0.30, 'flap', 1], size: [1.7, 1.95], p: [3.6, 3.4, 0, 0],
    where: { lat: [26, 66], land: [...OPEN, L.water], months: [9, 10, 11, 12, 1, 2, 3], sun: [-5, 60], wind: [0, 17], dry: true, elev: [-50, 1600] } },
  // Drawn as large as crows: nobody sees a starling from a cockpit, one sees what fifteen hundred of them do.
  starlings: { model: 'starling', mode: MODE.flock, often: 0, n: [1300, 1600], wide: 105, v: 15, reach: 4200, high: [90, 170], clips: ['flap', 0.13, 'flap', 1], size: [0.42, 0.56], p: [0, 0, 0, 0],
    where: { lat: [30, 60], land: [...OPEN, L.water], months: [10, 11, 12, 1, 2, 3], sun: [-6.5, 6], wind: [0, 10], dry: true, elev: [-50, 1500] } },
  lightplane: { model: 'lightplane', mode: MODE.cruise, often: 0.075, n: [1, 1], wide: 20, v: 54, reach: 6500, high: [260, 760], clips: ['fly', 1, 'fly', 1], size: [1, 1], p: [190, 0, 0, 0],
    where: { lat: [-47, 62], land: [...GRASS, L.developed, L.wood, L.water], sun: [2, 90], wind: [0, 13], temp: [-18, 42], dry: true, elev: [-50, 1900] } },
  // p: how far it winds about its course (m), how its nose hangs (rad).
  helicopter: { model: 'helicopter', mode: MODE.cruise, often: 0.03, n: [1, 1], wide: 20, v: 60, reach: 6500, high: [170, 430], clips: ['fly', 1, 'fly', 1], size: [1.1, 1.1], p: [110, -0.09, 0, 0],
    where: { lat: [-47, 66], land: [...GRASS, L.developed, L.wood, L.water], sun: [-60, 90], wind: [0, 16], temp: [-22, 42], dry: true, elev: [-50, 1900] } },
  // Once in a long while, on a quiet day: sixty metres of silver cloth that hardly move.
  airship: { model: 'airship', mode: MODE.cruise, often: 0, n: [1, 1], wide: 40, v: 15, reach: 15000, high: [300, 420], clips: ['fly', 1, 'fly', 1], size: [1, 1], p: [60, 0.01, 0, 0],
    where: { lat: [24, 60], land: [...GRASS, L.developed, L.wood, L.water], sun: [-12, 90], wind: [0, 8.5], temp: [-8, 36], dry: true, elev: [-50, 900] } },

  elephant: herd('elephant', 0.30, [5, 14], 38, 1.0, 3.6, { silent: true, land: WILD, elev: [0, 2400] }, { size: [0.7, 1.28], tilt: 0.88, reach: 3600 }),
  giraffe: herd('giraffe', 0.34, [3, 9], 46, 1.1, 3.6, { silent: true, land: WILD, elev: [0, 2400] }, { runs: 9, leap: 6.5, size: [0.72, 1.04], reach: 3600 }),
  zebra: herd('zebra', 1.5, [16, 60], 42, 1.1, 1.6, { silent: true, land: SAVANNA, elev: [0, 2600] }, { runs: 11.5, leap: 3.75 }),
  wildebeest: herd('wildebeest', 1.9, [50, 150], 74, 1.1, 1.6, { silent: true, land: SAVANNA, elev: [0, 2400] }, { runs: 11.5, leap: 3.85 }),
  bison: herd('bison', 0.22, [14, 60], 50, 0.9, 1.9, { silent: true, land: [L.grass, L.scrub], elev: [250, 2900] }, { runs: 9.5, leap: 4.4, size: [0.66, 1.05] }),
  horse: herd('horse', 0.30, [3, 11], 24, 1.2, 1.9, { land: [L.grass, L.farmland], elev: [-5, 3200] }, { runs: 11, leap: 4.3, size: [0.88, 1.06] }),
  sheep: herd('sheep', 0.75, [16, 60], 26, 0.7, 0.85, { land: [L.grass, L.scrub, L.farmland], elev: [-5, 3600] }, { runs: 6, leap: 1.9, size: [0.82, 1.08], reach: 2000 }),
  camel: herd('camel', 0.25, [5, 20], 34, 1.0, 2.6, { silent: true, land: SAND, elev: [-60, 2600] }, { runs: 8, leap: 4.6, size: [0.7, 1.05], reach: 3000 }),
  llama: herd('llama', 0.45, [8, 30], 28, 0.9, 1.25, { silent: true, land: [L.grass, L.scrub, L.bare, L.rock], elev: [700, 5200] }, { runs: 8, leap: 2.9 }),
  yak: herd('yak', 0.45, [6, 26], 34, 0.8, 1.7, { silent: true, land: [L.grass, L.scrub, L.bare, L.rock], elev: [2600, 5600] }, { runs: 7, leap: 3.6, size: [0.7, 1.05] }),
  buffalo: herd('buffalo', 0.45, [2, 8], 17, 0.7, 1.6, { land: [L.grass, L.farmland, L.wetland], elev: [-5, 1900] }, { runs: 7, leap: 3.7, size: [0.75, 1.05] }),
  reindeer: herd('reindeer', 0.40, [14, 70], 46, 1.1, 1.35, { silent: true, land: [L.grass, L.scrub, L.bare, L.wetland, L.wood], sun: [-20, 90], elev: [-5, 1800] }, { runs: 10, leap: 3.2 }),
  kangaroo: herd('kangaroo', 0.45, [6, 24], 34, 5.6, 3.4, { silent: true, land: [L.grass, L.scrub, L.farmland], elev: [-5, 1500] }, { size: [0.6, 1.05], p: [70, 0, 0, 0] }),
  caravan: { model: 'camelrider', mode: MODE.trek, often: 0.13, n: [7, 22], wide: 1.6, v: 1.25, reach: 3600, clips: ['walk', 2.6, 'walk', 1], size: [0.94, 1.05], p: [6.5, 1500, 34, 0], tilt: 0.55, where: { silent: true, land: SAND, sun: [1, 90], temp: [4, 44], flat: 0.25, elev: [-60, 2200] } },

  // A march: the first bunch, and behind and before it as many again as the month and the place have (director.js `_march`). p: how far along, files, how broad (m), how long the bunch (m).
  migration: { model: 'wildebeest', mode: MODE.stream, often: 0, /* only where the player meets it: director.js `_meet` */ n: [130, 190], wide: 130, v: 1.7, reach: 5200, bunches: 26, runs: 11.5, clips: ['walk', 1.6, 'run', 3.85], size: [1.2, 1.42], p: [0, 6, 78, 150], tilt: 0.5, where: { silent: true, land: SAVANNA, sun: [-9, 90], flat: 0.42, elev: [0, 2400] } },
  zebramarch: { model: 'zebra', mode: MODE.stream, often: 0, n: [12, 30], wide: 150, v: 1.7, reach: 5200, runs: 11.5, clips: ['walk', 1.6, 'run', 3.75], size: [1.16, 1.34], p: [0, 7, 96, 150], tilt: 0.5, where: {} },
  marchdust: { model: 'dust', mode: MODE.stream, often: 0, n: [20, 26], wide: 150, v: 1.7, reach: 5600, runs: 10.5, clips: ['still', 1, 'still', 1], size: [0.7, 1.25], p: [0, 8, 150, 150], tilt: 0, where: {} },

  dust: { model: 'dust', mode: MODE.trek, often: 0, n: [1, 1], wide: 30, v: 1.9, reach: 4200, clips: ['still', 1, 'still', 1], size: [0.7, 1.2], p: [13, 1200, 60, 0], tilt: 0, where: {} },
  // Over the craters of sites.js, by the real wind.
  ...Object.fromEntries([['steam', 112], ['ash', 112], ['geyser', 104], ['sparks', 104]].map(([model, n]) => [model, { model, mode: MODE.perch, often: 0, n: [n, n], wide: 0, v: 0, reach: 50000, clips: ['still', 1, 'still', 1], size: [1, 1], p: [0, 0, 0, 0], tilt: 0, where: {} }])),
  lava: { model: 'lava', mode: MODE.perch, often: 0, n: [1, 1], wide: 0, v: 0, reach: 30000, clips: ['still', 1, 'still', 1], size: [1, 1], p: [0, 6.28, 0, 0], tilt: 40, where: {} },
  signal: { model: 'signal', mode: MODE.signal, often: 0, n: [1, 1], wide: 0, v: 0, reach: 5000, clips: ['still', 1, 'still', 1], size: [1, 1], p: [0, 1, 0, 0], tilt: 0, where: {} }, // answer.js
  waterhole: { model: 'waterhole', mode: MODE.perch, often: 0.16, n: [1, 1], wide: 0, v: 0, reach: 6000, clips: ['still', 1, 'still', 1], size: [0.8, 1.3], p: [0, 6.28, 0, 0], tilt: 12, with: [['elephant', 9, 34], ['zebra', 14, 52], ['wildebeest', 18, 64]], where: { silent: true, land: SAVANNA, sun: [-20, 90], flat: 0.05, elev: [0, 2400] } },

  trawler: boat('trawler', 0.10, [1, 2], 500, 3.4, [900, 160], { sea: true, sun: [-90, 90] }),
  dhow: boat('dhow', 0.28, [1, 4], 460, 2.6, [700, 130], { sea: true }, { heel: 0.10 }),
  felucca: boat('felucca', 0.9, [2, 6], 130, 2.1, [230, 34], {}, { heel: 0.14 }),
  longtail: boat('longtail', 0.8, [2, 7], 320, 6.5, [420, 70], {}),
  junk: boat('junk', 0.30, [1, 3], 420, 2.2, [600, 130], { sea: true }, { heel: 0.05 }),
  outrigger: boat('outrigger', 0.7, [2, 7], 300, 3.2, [360, 60], {}, { heel: 0.10 }),
  narrowboat: boat('narrowboat', 0.5, [1, 2], 30, 1.4, [160, 9], { fresh: true }),
  whale: whale([12, 1, 2, 3, 4]), whaleNorth: whale([4, 5, 6, 7, 8, 9, 10]), whaleSouth: whale([6, 7, 8, 9, 10, 11]),
  dolphin: { model: 'dolphin', mode: MODE.leap, often: 0.30, n: [9, 28], wide: 42, v: 5.2, reach: 2300, clips: ['swim', 1, 'swim', 1], size: [1.15, 1.45], p: [600, 170, 0, 0], where: { land: WATER, sea: true, lat: [-52, 62], sun: [0, 90], wind: [0, 14] } },

  // Cappadocia's tuff: where stands.js puts it. p: first of its places, how rose it is, how deep it stands in the ground.
  ...Object.fromEntries([['tuffcrowd', 1.2, 12], ['tuffrow', 1.0, 12], ['tuffwall', 2.2, 15], ['tuffstep', 1.6, 11], ['tuffcaps', 0.9, 8], ['tuffhouse', 1.0, 9], ['uchisar', 3, 30], ['ortahisar', 3, 24]].map(([model, deep, tilt]) => [model, { model, mode: MODE.set, v: 0, reach: 16000, wide: 0, clips: ['still', 1, 'still', 1], size: [1, 1], p: [0, 0, deep, 0], tilt, where: {} }])),
  turbine: { model: 'turbine', mode: MODE.farm, often: 0.013, n: [6, 21], wide: 900, v: 0, reach: 14000, clips: ['spin', 1.55, 'spin', 1], size: [0.86, 1.1], p: [430, 560, 7, 0], tilt: 0, where: { not: [38, -86, 42.2, -74], land: [L.farmland, L.grass, L.scrub, L.water], wind: [2.5, 24], elev: [-50, 2100] } },

  // Put where the map or a list says, never thrown (lifts.js, sites.js).
  chair: { model: 'chair', mode: MODE.line, v: 4.6, reach: 3200, wide: 0, clips: ['still', 1, 'still', 1], size: [1, 1], p: [0, 0, 0, 0], heel: 3.5, where: { sun: [2, 90], wind: [0, 20] } },
  cabin: { model: 'cabin', mode: MODE.line, v: 6, reach: 3800, wide: 0, clips: ['still', 1, 'still', 1], size: [1, 1], p: [0, 0, 0, 0], heel: 3.5, where: { sun: [-3, 90], wind: [0, 22] } },
  pylon: { model: 'pylon', mode: MODE.line, v: 0, reach: 4200, wide: 0, clips: ['still', 1, 'still', 1], size: [1, 1], p: [0, 0, 0, 0], heel: 0, where: {} },
  station: { model: 'station', mode: MODE.perch, v: 0, reach: 5000, wide: 0, clips: ['still', 1, 'still', 1], size: [1, 1], p: [0, 0, 0, 0], where: {} },
  skier: { model: 'skier', mode: MODE.ski, v: 9.5, reach: 1900, wide: 60, clips: ['ski', 1, 'ski', 1], size: [1.2, 1.4], p: [0, 0, 0, 0], heel: 26, where: { sun: [2, 90], wind: [0, 18] } },
  groomer: { model: 'groomer', mode: MODE.ski, v: 3.4, reach: 5000, wide: 60, clips: ['still', 1, 'still', 1], size: [1, 1], p: [0, 0, 0, 0], heel: 22, where: { sun: [-90, -2] } },
  balloon: { model: 'balloon', mode: MODE.balloon, v: 2.4, reach: 14000, wide: 900, clips: ['sway', 9, 'sway', 9], size: [0.92, 1.1], p: [420, 420, 0, 0], where: { wind: [0, 5.2], dry: true } },
  greatballoon: { model: 'greatballoon', mode: MODE.balloon, v: 2.4, reach: 16000, wide: 1100, clips: ['sway', 9, 'sway', 9], size: [0.94, 1.06], p: [460, 560, 0, 0], where: { wind: [0, 5.2], dry: true } },
};
for (const [name, row] of Object.entries(KINDS)) row.kind = name;

const within = (v, r) => !r || (v >= r[0] && v <= r[1]);
/** Does this kind want the season and the latitude? */
export const belongs = ({ where: w }, { lat, lon, month }) => within(lat, w.lat) && (!w.months || w.months.includes(month)) && (!w.only || (lat > w.only[0] - 0.1 && lon > w.only[1] - 0.12 && lat < w.only[2] + 0.1 && lon < w.only[3] + 0.12)) && !(w.not && lat > w.not[0] && lon > w.not[1] && lat < w.not[2] && lon < w.not[3]);
/** now: { sun: true height of the sun (degrees), wind (m/s), temp (C), wet: rain or snow falls }. */
export const belongsNow = ({ where: w }, { sun, wind, temp, wet }) => within(sun, w.sun) && within(wind, w.wind) && within(temp, w.temp) && !(w.dry && wet);
/** at: { land: class of the ground (0: the map says nothing), elev (m) }. */
export const belongsHere = ({ where: w }, { land, elev }) => (!w.land || w.land.includes(land) || (land === 0 && (w.silent || w.land.includes(L.developed)))) && within(elev, w.elev) && (!w.sea || Math.abs(elev) < 4) && (!w.fresh || elev > 1);
