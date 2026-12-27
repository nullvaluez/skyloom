/**
 * The lines there are, by featured place (../../destinations.js), and the heart of each place: the thing a new
 * pilot's first minute flies to. lat and lon of a line are its first ring, so that one is found without loading it.
 * craft: who can fly it. Where a line climbs walls or goes under bridges, the others have one of their own: every
 * aircraft has a line at every place that has any. far: it ends so far from its start that another try is an arrival, not a cut:
 * home lies twenty kilometres from the bend of the river. mist: how much of the hour's valley mist is left while it is flown,
 * where the walls stand so close that one would see nothing else.
 */
import { AIRLINER_IDS } from '../aircraft/airliners.js';

const JETS = ['fighter', 'military', 'warbird-jet', 'f35', 'shrike'];
const LIGHT = ['warbird-prop', 'prop', 'glider', 'bizjet'];
const WIDE = ['airliner', 'cargo', 'flying-wing', 'c17', 'concorde', 'bane', ...AIRLINER_IDS];
/**
 * Ids of lines and landings that are built and proven in node, and that nobody has flown to their end in the running game
 * yet: no list offers them. An aircraft whose line is in here has none at that place.
 */
export const UNSEEN = Object.freeze([]);
const seen = (l) => !UNSEEN.includes(l.id);
export const ALL_LINES = Object.freeze([
  { id: 'manhattan', place: 'manhattan', name: 'Three Bridges', km: 23.2, lat: 40.6755, lon: -74.0532, craft: [...JETS, ...LIGHT], load: () => import('./courses/manhattan.json') },
  { id: 'lap', place: 'manhattan', name: 'Round Manhattan', km: 29.3, lat: 40.673, lon: -74.0425, craft: WIDE, load: () => import('./courses/lap.json') },
  { id: 'rio', place: 'rio', name: 'Up to Corcovado', km: 22.6, lat: -22.902, lon: -43.1655, craft: [...JETS, ...LIGHT], load: () => import('./courses/rio.json') },
  { id: 'rio-bay', place: 'rio', name: 'Round the Sugarloaf', km: 23.2, lat: -22.911, lon: -43.142, craft: WIDE, load: () => import('./courses/rio-bay.json') },
  { id: 'canyon', place: 'grand-canyon', name: 'Granite Gorge', km: 25.5, lat: 36.036, lon: -112.072, mist: 0.35, craft: [...JETS, ...LIGHT], load: () => import('./courses/canyon.json') },
  { id: 'canyon-wide', place: 'grand-canyon', name: 'Below the Rim', km: 19.7, lat: 36.031, lon: -112.0705, mist: 0.6, craft: WIDE, load: () => import('./courses/canyon-wide.json') },
  { id: 'yosemite', place: 'yosemite', name: 'Over El Capitan', km: 24.1, lat: 37.7249, lon: -119.5532, mist: 0.25, craft: JETS, load: () => import('./courses/yosemite.json') },
  { id: 'merced', place: 'yosemite', name: 'Down the Merced', km: 16, lat: 37.7302, lon: -119.5124, mist: 0.25, craft: [...LIGHT, ...WIDE], load: () => import('./courses/merced.json') },
  { id: 'falls', place: 'swiss-alps', name: 'Seventy-two Falls', km: 22.8, lat: 46.643, lon: 7.887, mist: 0.2, craft: JETS, load: () => import('./courses/falls.json') },
  { id: 'eiger', place: 'swiss-alps', name: 'Down from the Eiger', km: 24.6, lat: 46.606, lon: 8.04, mist: 0.35, craft: [...LIGHT, ...WIDE], load: () => import('./courses/eiger.json') },
  { id: 'sydney', place: 'sydney', name: 'Under the Arch', km: 23, lat: -33.7998, lon: 151.3121, craft: [...JETS, ...LIGHT], load: () => import('./courses/sydney.json') },
  { id: 'sydney-wide', place: 'sydney', name: 'Through the Heads', km: 24.5, lat: -33.8245, lon: 151.3151, craft: WIDE, load: () => import('./courses/sydney-wide.json') },
  { id: 'dubai', place: 'dubai', name: 'Through the Frame', km: 24.1, lat: 25.2687, lon: 55.3145, far: true, craft: [...JETS, ...LIGHT], load: () => import('./courses/dubai.json') },
  { id: 'dubai-wide', place: 'dubai', name: 'Round the Burj', km: 27.6, lat: 25.1274, lon: 55.1532, craft: WIDE, load: () => import('./courses/dubai-wide.json') },
  { id: 'tokyo', place: 'tokyo', name: 'Rainbow to Skytree', km: 19.2, lat: 35.6060, lon: 139.7748, craft: [...JETS, ...LIGHT], load: () => import('./courses/tokyo.json') },
  { id: 'tokyo-wide', place: 'tokyo', name: 'Over the Bay', km: 26.8, lat: 35.6058, lon: 139.7898, craft: WIDE, load: () => import('./courses/tokyo-wide.json') },
  { id: 'columbus', place: 'columbus-practice', name: 'Homecoming', km: 32.6, lat: 39.9824, lon: -83.0732, far: true, craft: [...JETS, ...LIGHT], load: () => import('./courses/columbus.json') },
  { id: 'columbus-wide', place: 'columbus-practice', name: 'Down the Scioto', km: 30, lat: 40.13, lon: -83.1155, far: true, craft: WIDE, load: () => import('./courses/columbus-wide.json') },
]);
export const LINES = Object.freeze(ALL_LINES.filter(seen));
const ALL = [...JETS, ...LIGHT, ...WIDE];
const but = (...no) => ALL.filter((c) => !no.includes(c));
/**
 * Landings with a story (landing.js): a way in over the land, and a runway. lat, lon: its landing threshold. craft: who
 * can stop there. after: the lines whose gold leads on to it. course: its heading, deg. local: false where the weather of
 * the place is not the runway's. A place that is no destination yet stands on its own.
 */
export const ALL_LANDINGS = Object.freeze([
  { id: 'home', kind: 'landing', place: 'columbus-practice', name: 'Home field', runway: 'KOSU 27L', course: 267, km: 9, lat: 40.0778, lon: -83.0637, craft: but('cargo', 'concorde', 'a220', 'a320', 'b767', 'b777', 'b787'), after: ['columbus', 'columbus-wide'], load: () => import('./approaches/home.json') },
  { id: 'canarsie', kind: 'landing', place: 'manhattan', name: 'Canarsie', runway: 'Kennedy 13L', course: 121, km: 7.4, lat: 40.6565, lon: -73.7874, craft: ALL, after: ['manhattan', 'lap'], load: () => import('./approaches/canarsie.json') },
  { id: 'sugarloaf', kind: 'landing', place: 'rio', name: 'Past the Sugarloaf', runway: 'Santos Dumont 02R', course: 356, km: 7.4, lat: -22.9164, lon: -43.1625, craft: but('airliner', 'cargo', 'flying-wing', 'bane', 'concorde', 'a320', 'a330', 'a350', 'b737', 'b767', 'b777', 'b787'), after: ['rio', 'rio-bay'], load: () => import('./approaches/sugarloaf.json') },
  { id: 'innsbruck', kind: 'landing', place: 'swiss-alps', name: 'Between the walls', runway: 'Innsbruck 08', course: 81, local: false, km: 10.3, lat: 47.2589, lon: 11.3323, craft: but('concorde', 'a320', 'b777', 'b787'), after: ['falls', 'eiger'], load: () => import('./approaches/innsbruck.json') },
  { id: 'queenstown', kind: 'landing', place: 'queenstown', name: 'The Remarkables', runway: 'Queenstown 05', course: 77, km: 7.9, lat: -45.02, lon: 168.7357, craft: but('concorde', 'b777'), after: [], load: () => import('./approaches/queenstown.json') },
]);
export const LANDINGS = Object.freeze(ALL_LANDINGS.filter(seen));
/** Everything that can be started by its id. */
export const COURSES = Object.freeze([...LINES, ...LANDINGS]);

/**
 * What a first minute may fly to, by place; the one that suits the moment is taken, the first of the list if it can be.
 * lat, lon: the thing itself, or the free air in front of it when `by` is 0. by: metres beside it the last ring stands,
 * at: its height above the sea, from: headings that show it well (null: any), deg.
 */
export const HEARTS = Object.freeze({
  manhattan: [
    { name: 'Statue of Liberty', lat: 40.68925, lon: -74.0445, by: 150, at: 110 },
    { name: 'One World Trade Center', lat: 40.7127, lon: -74.0134, by: 260, at: 430, from: [20, 200] },
    { name: 'Empire State Building', lat: 40.7484, lon: -73.9857, by: 230, at: 470 },
  ],
  rio: [
    { name: 'Sugarloaf', lat: -22.94885, lon: -43.15665, by: 190, at: 400 },
    { name: 'Christ the Redeemer', lat: -22.95192, lon: -43.21049, by: 140, at: 775 },
  ],
  tokyo: [
    { name: 'Tokyo Tower', lat: 35.65858, lon: 139.74543, by: 140, at: 280 },
    { name: 'Rainbow Bridge', lat: 35.6365, lon: 139.7630, by: 0, at: 210 },
  ],
  sydney: [
    { name: 'Opera House', lat: -33.85678, lon: 151.21527, by: 170, at: 130 },
    { name: 'Sydney Heads', lat: -33.8300, lon: 151.2850, by: 0, at: 190 },
  ],
  dubai: [
    { name: 'Burj Khalifa', lat: 25.19714, lon: 55.27411, by: 170, at: 560 },
    { name: 'Burj Al Arab', lat: 25.14130, lon: 55.18530, by: 180, at: 240 },
  ],
  yosemite: [
    { name: 'El Capitan', lat: 37.7277, lon: -119.6330, by: 0, at: 2260, from: [75, 255] },
    { name: 'Half Dome', lat: 37.7460, lon: -119.5332, by: 420, at: 2760 },
  ],
  'grand-canyon': [
    { name: 'Vishnu Temple', lat: 36.0875, lon: -111.9467, by: 260, at: 2350 },
    { name: 'Zoroaster Temple', lat: 36.1186, lon: -112.0606, by: 260, at: 2230 },
    { name: 'Isis Temple', lat: 36.1340, lon: -112.1530, by: 260, at: 2220 },
  ],
  'swiss-alps': [
    { name: 'Eiger', lat: 46.5850, lon: 7.9930, by: 0, at: 3300, from: [70, 250] },
    { name: 'Schilthorn', lat: 46.5573, lon: 7.8346, by: 260, at: 3060 },
  ],
  napali: [
    { name: 'Cathedral Cliffs', lat: 22.1800, lon: -159.6500, by: 0, at: 420 },
    { name: 'Honopu Arch', lat: 22.1850, lon: -159.6700, by: 0, at: 220 },
  ],
  geirangerfjord: [
    { name: 'Seven Sisters', lat: 62.1065, lon: 7.0960, by: 0, at: 380 },
    { name: 'Geiranger', lat: 62.1010, lon: 7.2000, by: 0, at: 520 },
  ],
  'columbus-practice': [
    { name: 'Powell', lat: 40.15784, lon: -83.07519, by: 0, at: 430 },
    { name: 'Ohio Stadium', lat: 40.0017, lon: -83.0197, by: 0, at: 420 },
    { name: 'Downtown Columbus', lat: 39.9620, lon: -82.9990, by: 260, at: 470 },
  ],
});

const km = (a, b, lat, lon) => Math.hypot((lat - a) * 111.32, (lon - b) * 111.32 * Math.cos((a * Math.PI) / 180));
/** The line for this aircraft whose first ring is nearest, within `within` km; of LANDINGS, the runway. */
export function lineNear(lat, lon, craft, within = 30, list = LINES) {
  let best = null;
  let least = within;
  for (const l of list) {
    if (!l.craft.includes(craft)) continue;
    const d = km(lat, lon, l.lat, l.lon);
    if (d < least) { least = d; best = l; }
  }
  return best && { entry: best, km: least };
}
/** The hearts of the place at hand, or none. */
export function heartsNear(lat, lon, within = 16) {
  let best = [];
  let least = within;
  for (const list of Object.values(HEARTS)) {
    const d = Math.min(...list.map((h) => km(lat, lon, h.lat, h.lon)));
    if (d < least) { least = d; best = list; }
  }
  return best;
}
