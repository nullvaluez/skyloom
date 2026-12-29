import { WORLD_PLACES, WORLD_SITES } from './world-sites.js';

/**
 * Every landmark: where it stands and what it replaces. Pure data, read by the building workers, the engine and
 * the shape scripts (art/finish/landmarks/<place>/<id>.mjs).
 *
 * lat, lon   its own point; positions and bearings are measured on the map's outlines (measure.mjs)
 * foot       'ground': stands on the drawn terrain at its point; 'sea': metres above the water
 * bend       'line': follows the Earth's curve along its length; else it drops as one body
 * poi        names in lib/fly/poi/landmarks.js whose old model or archetype goes
 * drop       mapped outlines that go: [east, south, radius] discs in metres, by the outline's centre
 * clear      discs where no tree stands, if they differ from drop
 * town       a tower among towers: seen as far as the city's own are
 * hand       'hour' or 'minute': it turns with the local time about its own point, one hand on each of the four sides
 * ride       it travels: to [east, south, up] metres and back, `sag` below the straight line, one way in `seconds`,
 *            starting `phase` of a round trip along; `right`: metres beside the line
 * line       a bridge's centre line in metres [[east, south], ...] and half width: no lights on the water under it,
 *            no other deck, and mapped outlines on it (piers, towers) go; loose: discs whose decks go too, ramps left hanging in the air;
 *            lane: how far its road lies beside the line, where two decks leave a gap in the middle
 */
const axis = (yaw, ...along) => along.map((x) => [x * Math.cos((yaw * Math.PI) / 180), x * Math.sin((yaw * Math.PI) / 180)]);
/** A line that bends: [along, to the right] of a bearing. */
const bent = (yaw, points) => points.map(([x, z]) => { const c = Math.cos((yaw * Math.PI) / 180), s = Math.sin((yaw * Math.PI) / 180); return [x * c - z * s, x * s + z * c]; });
/** off: built, but nobody has seen it in the game yet: the map and the old models stand there. moored: what the map draws on water there are boats, not houses. */
export const PLACES = {
  ...WORLD_PLACES,
  kl: { name: 'Kuala Lumpur', lat: 3.15792, lon: 101.71179, radiusM: 1500 },
  beijing: { name: 'Beijing', lat: 39.88225, lon: 116.40662, radiusM: 1500 },
  brasilia: { name: 'Brasília', lat: -15.79835, lon: -47.87555, radiusM: 1500 },
  pisa: { name: 'Pisa', lat: 43.72301, lon: 10.39663, radiusM: 1500 },
  chichen: { name: 'Chichén Itzá', lat: 20.68299, lon: -88.56864, radiusM: 1500 },
  giza: { name: 'Giza', lat: 29.9761, lon: 31.1307, radiusM: 1800 },
  singapore: { name: 'Singapore', lat: 1.28363, lon: 103.8615, radiusM: 1800 },
  newyork: { name: 'New York', lat: 40.72, lon: -73.99, radiusM: 16000 },
  rio: { name: 'Rio de Janeiro', lat: -22.935, lon: -43.19, radiusM: 9000 },
  sydney: { name: 'Sydney', lat: -33.856, lon: 151.213, radiusM: 6000 },
  dubai: { name: 'Dubai', lat: 25.17, lon: 55.23, radiusM: 12000 },
  tokyo: { name: 'Tokyo', lat: 35.675, lon: 139.775, radiusM: 9000 },
  columbus: { name: 'Columbus', lat: 39.98, lon: -83.008, radiusM: 18000 },
  paris: { name: 'Paris', lat: 48.862, lon: 2.325, radiusM: 9000, moored: true },
  london: { name: 'London', lat: 51.507, lon: -0.1, radiusM: 9000, moored: true },
  sanfrancisco: { name: 'San Francisco', lat: 37.805, lon: -122.42, radiusM: 9000 },
  agra: { name: 'Agra', lat: 27.1735, lon: 78.0421, radiusM: 1500 },
  rome: { name: 'Rome', lat: 41.8950, lon: 12.4850, radiusM: 4000 },
  lasvegas: { name: 'Las Vegas', lat: 36.1200, lon: -115.1680, radiusM: 5000, off: true },
  chicago: { name: 'Chicago', lat: 41.885, lon: -87.627, radiusM: 5000, off: true },
};
// Metres east and south of the grove's survey point, then height.
const GROVE = [[4.8,-35.9,50],[30.2,-78.7,45],[-17.6,3.9,40],[-33.5,-75,41],[48.5,-42.5,41],[65.2,-63.8,41],
  [-47.3,-42.3,41],[-5.3,-90.3,41],[58.5,-14.7,41],[26.6,-4.1,41],[56.5,-97.2,41],[-25.5,35.3,36]];
const ALL = [
  ...WORLD_SITES,
  { id: 'marina-bay', place: 'singapore', lat: 1.28369, lon: 103.860665, yaw: -64.3, foot: 'ground', town: true, height: 212, poi: ['Marina Bay Sands'],
    drop: [[-54,113,37], [2,10,32], [35,-91,32], [-27,58,19], [17,-45,19]], clear: [[-54,113,42], [2,10,42], [35,-91,36]] },
  { id: 'artscience', place: 'singapore', lat: 1.286064, lon: 103.859242, foot: 'ground', height: 58, drop: [[0,0,39]], clear: [[0,0,40]], lamps: 'operaHouse', light: { reach: 12 } },
  { id: 'supertrees', place: 'singapore', lat: 1.28162, lon: 103.86389, foot: 'ground', height: 50, trees: GROVE, lamps: 'gardens',
    drop: GROVE.map(([x,z]) => [x,z,9]), clear: GROVE.map(([x,z]) => [x,z,14]), light: { reach: 8 } },
  // Terrain3D contains the pyramids. Stand on the plateau around each one, not its summit.
  { id: 'khufu', place: 'giza', make: 'pyramids', lat: 29.979172, lon: 31.134216, yaw: -.3, foot: 76, height: 138.5, poi: ['Giza Pyramids'], drop: [[0, 0, 113]], clear: [[0, 0, 148]] },
  // Keep the photographed funerary temple and subsidiary tombs clear of office extrusions.
  { id: 'khafre', place: 'giza', make: 'pyramids', lat: 29.975989, lon: 31.130734, yaw: -.1, foot: 83, height: 136.4, drop: [[0, 0, 105], [169, -2, 19]], clear: [[0, 0, 135]] },
  { id: 'menkaure', place: 'giza', make: 'pyramids', lat: 29.972508, lon: 31.128261, yaw: .3, foot: 74.6, height: 62, drop: [[0, 0, 51], [3, 97, 12], [-45, 99, 12]], clear: [[0, 0, 66]] },
  { id: 'leaning-tower', place: 'pisa', lat: 43.723006, lon: 10.396634, foot: 'ground', height: 57, poi: ['Leaning Tower of Pisa'], drop: [[0, 0, 10]], clear: [[0, 0, 12]], lamps: 'stoneTowers', light: { reach: 6 } },
  { id: 'el-castillo', place: 'chichen', lat: 20.682992, lon: -88.568642, yaw: 23.5, foot: 'ground', height: 30, poi: ['Chichén Itzá'], drop: [[0, 0, 31]], clear: [[0, 0, 40]], light: { reach: 9 } },
  { id: 'prayer-hall', place: 'beijing', lat: 39.88225, lon: 116.40662, yaw: -1.7, foot: 'ground', height: 38.2, drop: [[0, 0, 17]], clear: [[0, 0, 38]], light: { reach: 7 } },
  { id: 'brasilia-cathedral', place: 'brasilia', lat: -15.798345, lon: -47.875546, yaw: 5.8, foot: 'ground', height: 36.95, drop: [[0, 0, 29]], clear: [[0, 0, 36]], light: { reach: 10 } },
  { id: 'petronas', place: 'kl', lat: 3.15792, lon: 101.71179, yaw: -40.7, foot: 'ground', town: true, height: 451.9, poi: ['Petronas Towers'], lamps: 'white',
    drop: [[-41, 35, 20], [41, -35, 20], [-65, -1, 17], [8, -63, 17], [0, 0, 17]], clear: [[-41, 35, 30], [41, -35, 30], [-65, -1, 13], [8, -63, 13]] },

  { id: 'one-wtc', place: 'newyork', lat: 40.713000, lon: -74.013190, yaw: 27.4, foot: 'ground', poi: ['One World Trade'], drop: [[0, 0, 46]], town: true, height: 541 },
  { id: 'empire-state', place: 'newyork', lat: 40.748433, lon: -73.985656, foot: 'ground', poi: ['Empire State Building'], drop: [[0, 0, 40]], lamps: 'empireState', town: true, height: 443 },
  { id: 'chrysler', place: 'newyork', lat: 40.75165, lon: -73.97535, foot: 'ground', drop: [[1.5, 5.3, 33]], lamps: 'chrysler', town: true, height: 319 },
  { id: 'park-432', place: 'newyork', make: 'towers', lat: 40.761616, lon: -73.971843, yaw: 28.2, foot: 'ground', drop: [[0, 0, 17]], town: true, height: 425.5 },
  { id: 'steinway', place: 'newyork', make: 'towers', lat: 40.764800, lon: -73.977500, yaw: 28.2, foot: 'ground', drop: [[0, 0, 26]], town: true, height: 435 },
  { id: 'vanderbilt', place: 'newyork', make: 'towers', lat: 40.752971, lon: -73.978543, yaw: 28.6, foot: 'ground', drop: [[0, 0, 34]], town: true, height: 427 },
  { id: 'citigroup', place: 'newyork', make: 'towers', lat: 40.758406, lon: -73.970241, yaw: 29.2, foot: 'ground', drop: [[0, 0, 36]], town: true, height: 279 },
  { id: 'central-park-tower', place: 'newyork', make: 'towers', lat: 40.766378, lon: -73.980763, yaw: 28.6, foot: 'ground', drop: [[0, 0, 26]], town: true, height: 472.4 },
  { id: 'woolworth', place: 'newyork', make: 'towers', lat: 40.712388, lon: -74.008190, yaw: 29.7, foot: 'ground', drop: [[0, 0, 36]], town: true, height: 241.4 },
  { id: 'manhattan-square', place: 'newyork', make: 'towers', lat: 40.710425, lon: -73.991481, foot: 'ground', drop: [[0, 0, 30]], town: true, height: 258 },
  { id: 'hudson-30', place: 'newyork', make: 'towers', lat: 40.754026, lon: -74.000800, yaw: 28.9, foot: 'ground', drop: [[20, 12, 48]], town: true, height: 387 },
  { id: 'bryant-park', place: 'newyork', make: 'towers', lat: 40.755461, lon: -73.984437, yaw: 29.6, foot: 'ground', drop: [[-8, 0, 44]], lamps: 'spire', town: true, height: 366 },
  { id: 'yankee-stadium', place: 'newyork', make: 'stadiums', lat: 40.8296, lon: -73.9262, foot: 'ground', lift: 4.6, drop: [[-20, -6, 62], [-6, -100, 40]], clear: [[-20, -5, 128]], height: 43 },
  { id: 'metlife-stadium', place: 'newyork', make: 'stadiums', lat: 40.813455, lon: -74.074370, foot: 'ground', drop: [[0, 0, 128]], clear: [[0, 0, 140]], height: 46 },
  { id: 'liberty', place: 'newyork', lat: 40.689252, lon: -74.044532, yaw: -33, foot: 'ground', poi: ['Statue of Liberty'], drop: [[0, 0, 24]], clear: [[0, 0, 52]], lamps: 'liberty', height: 93 },
  { id: 'brooklyn-bridge', place: 'newyork', lat: 40.705684, lon: -73.996348, yaw: 46.4, foot: 0, bend: 'line', lamps: 'towers', poi: ['Brooklyn Bridge'],
    line: { points: [[-607, -637], [578, 607]], half: 24 }, light: { reach: 18 } },
  { id: 'verrazzano', place: 'newyork', lat: 40.606337, lon: -74.045442, yaw: -23.05, foot: 0, bend: 'line', lamps: 'towers', poi: ['Verrazzano Bridge'], height: 211.2,
    line: { points: axis(-23.05, -1500, 1500), half: 30 }, light: { reach: 30 } },
  { id: 'manhattan-bridge', place: 'newyork', lat: 40.706963, lon: -73.990469, yaw: 67.07, foot: 0, bend: 'line', lamps: 'blueTowers', height: 106.4,
    line: { points: axis(67.07, -885, 905), half: 24 }, light: { reach: 20 } },
  { id: 'williamsburg-bridge', place: 'newyork', lat: 40.713577, lon: -73.972140, yaw: 21.84, foot: 0, bend: 'line', lamps: 'paleTowers', height: 103.5,
    line: { points: axis(21.84, -1095, 985), half: 25 }, light: { reach: 20 } },
  { id: 'queensboro-bridge', place: 'newyork', lat: 40.756840, lon: -73.954434, yaw: 29.83, foot: 0, bend: 'line', lamps: 'paleTowers',
    line: { points: axis(29.83, -925, 1190), half: 24 }, light: { reach: 22 } },
  { id: 'george-washington-bridge', place: 'newyork', lat: 40.851670, lon: -73.952652, yaw: 14.54, foot: 0, bend: 'line', lamps: 'georgeWashington', poi: ['George Washington Bridge'], height: 184.6,
    line: { points: axis(14.54, -719, 900), half: 36 }, light: { reach: 26 } },

  { id: 'christ', place: 'rio', lat: -22.951916, lon: -43.210487, yaw: -95, foot: 704, poi: ['Christ the Redeemer'], clear: [[0, 0, 34]], lamps: 'white', height: 38.4 },
  { id: 'maracana', place: 'rio', lat: -22.912163, lon: -43.230152, yaw: -59.3, foot: 'ground', drop: [[0, 0, 175], [-181, -89, 12]], lamps: 'arena' },
  { id: 'cable-base', place: 'rio', make: 'cable-car', lat: -22.955705, lon: -43.166946, yaw: -66.34, foot: 9.5, drop: [[-33, -13, 14]], clear: [[-10, -4, 34]] },
  { id: 'cable-urca-west', place: 'rio', make: 'cable-car', lat: -22.951675, lon: -43.165029, yaw: 113.66, foot: 214.5, drop: [[-4, 9, 14]], clear: [[-3, 7, 24]] },
  { id: 'cable-urca-east', place: 'rio', make: 'cable-car', lat: -22.951116, lon: -43.163579, yaw: -13.9, foot: 207, drop: [[9, -4, 14]], clear: [[9, -3, 24], [-17, 8, 13]] },
  { id: 'cable-sugarloaf', place: 'rio', make: 'cable-car', lat: -22.949534, lon: -43.156635, yaw: 166.1, foot: 389, drop: [[26, -13, 18]], clear: [[14, -6, 30], [44, -14, 32]] },
  ...[[0, 3.4], [0.5, -3.4]].flatMap(([phase, right], i) => [
    { id: `cabin-urca-${i}`, place: 'rio', make: 'cable-car', lat: -22.955705, lon: -43.166946, yaw: -66.34, foot: 12.9, ride: { to: [196.3, -448, 205], sag: 16, seconds: 110, phase, right } },
    { id: `cabin-loaf-${i}`, place: 'rio', make: 'cable-car', lat: -22.951116, lon: -43.163579, yaw: -13.9, foot: 210, ride: { to: [711, -176, 181], sag: 26, seconds: 150, phase: phase + 0.13, right } },
  ]),

  { id: 'opera-house', place: 'sydney', lat: -33.8568, lon: 151.2153, foot: 0, poi: ['Sydney Opera House'], drop: [[-15, 30, 105]], lamps: 'operaHouse', height: 67 },
  { id: 'sydney-tower', place: 'sydney', lat: -33.870496, lon: 151.208943, foot: 'ground', drop: [[0, 0, 9]], lamps: 'stoneTowers', height: 309 },
  { id: 'harbour-bridge', place: 'sydney', lat: -33.852284, lon: 151.210676, yaw: -62.55, foot: 0, bend: 'line', poi: ['Sydney Harbour Bridge'], lamps: 'stoneTowers', height: 137,
    line: { points: axis(-62.55, -760, 740), half: 34 }, light: { reach: 22 } },

  { id: 'burj-khalifa', place: 'dubai', lat: 25.197232, lon: 55.274158, foot: 'ground', poi: ['Burj Khalifa'], drop: [[0, 0, 75]], lamps: 'burjKhalifa', height: 828, light: { reach: 30 } },
  { id: 'burj-al-arab', place: 'dubai', lat: 25.141687, lon: 55.184803, yaw: 37.6, foot: 'ground', drop: [[57, 28, 60]], lamps: 'burjAlArab', height: 321, light: { reach: 26 } },

  { id: 'tokyo-tower', place: 'tokyo', lat: 35.658590, lon: 139.745445, yaw: 33.7, foot: 'ground', poi: ['Tokyo Tower'], drop: [[0, 0, 62]], lamps: 'tokyoTower', height: 332.9, light: { reach: 14 } },
  { id: 'skytree', place: 'tokyo', lat: 35.710046, lon: 139.810713, yaw: -6.6, foot: 'ground', poi: ['Tokyo Skytree'], drop: [[0, -9, 46]], lamps: 'skytree', height: 634, light: { reach: 16 } },
  { id: 'rainbow-bridge', place: 'tokyo', lat: 35.636573, lon: 139.763158, yaw: 21.37, foot: 0, bend: 'line', lamps: 'rainbowBridge', height: 126,
    line: { points: axis(21.37, -463, 463), half: 27, on: 72 }, light: { reach: 20 } }, // on: its deck goes on to where the map's begins

  { id: 'eiffel-tower', place: 'paris', lat: 48.858259, lon: 2.294499, yaw: 45, foot: 'ground', poi: ['Eiffel Tower'], drop: [[0, 0, 76]], clear: [[0, 0, 66], [72, 0, 20], [-72, 0, 20], [0, 72, 20], [0, -72, 20]], lamps: 'eiffel', height: 330, light: { reach: 12 } },
  { id: 'arc-de-triomphe', place: 'paris', lat: 48.873778, lon: 2.295040, yaw: -64.6, foot: 'ground', poi: ['Arc de Triomphe'], drop: [[0, 0, 26]], clear: [[0, 0, 110]], lamps: 'stoneTowers', height: 49.5 },
  { id: 'louvre-pyramid', place: 'paris', lat: 48.861013, lon: 2.335850, yaw: 25.5, foot: 'ground', drop: [[0, 0, 40]], clear: [[0, 0, 70]], lamps: 'pyramid', height: 21.6 },
  { id: 'notre-dame', place: 'paris', lat: 48.852993, lon: 2.349920, yaw: 25.0, foot: 'ground', drop: [[-4, -5, 34], [-53, -23, 27], [38, 14, 12], [3, 3, 6]], clear: [[0, 0, 40], [-50, -25, 34], [44, 20, 26]], lamps: 'notreDame', height: 96 },
  { id: 'invalides', place: 'paris', make: 'domes', lat: 48.855028, lon: 2.312540, yaw: 4.3, foot: 'ground', drop: [[0, 0, 22], [5, -70, 40], [22, 0, 6], [-26, 0, 6], [-2, 30, 14], [-15, -18, 8], [-18, 16, 8]], clear: [[0, 0, 60]], lamps: 'dome', height: 107 },
  { id: 'pantheon', place: 'paris', make: 'domes', lat: 48.846187, lon: 2.346141, yaw: 18, foot: 'ground', drop: [[0, 0, 24], [-7, -3, 20], [-56, -19, 8], [-46, -17, 6], [13, -39, 8], [-12, 39, 8], [44, 14, 8], [31, 32, 8], [44, -8, 8]], clear: [[0, 0, 70]], lamps: 'dome', height: 83 },
  { id: 'sacre-coeur', place: 'paris', make: 'domes', lat: 48.886670, lon: 2.343031, yaw: -4.6, foot: 'ground', drop: [[0, 0, 60]], clear: [[0, -8, 56]], lamps: 'sacreCoeur', height: 84 },

  // the bridges of the Seine: name, middle, bearing, the water's height, length, width
  ...[
    ['bir-hakeim', 48.855687, 2.287573, 57.5, 26.4, 237, 24.7], ['iena', 48.859807, 2.292036, 44, 26.4, 155, 35], ['debilly', 48.862563, 2.296895, 62.5, 26.4, 125, 8],
    ['alma', 48.863467, 2.301732, 85.5, 26.4, 153, 42], ['invalides', 48.863579, 2.310380, 88.5, 26.5, 152, 18], ['alexandre', 48.863651, 2.313527, 91, 26.5, 150, 40],
    ['concorde', 48.863379, 2.319584, 115.5, 26.5, 153, 35], ['senghor', 48.861800, 2.324675, 115.5, 26.6, 126, 15], ['royal', 48.860127, 2.329925, 116.5, 26.7, 118, 17],
    ['carrousel', 48.859340, 2.332919, 110, 26.7, 126, 33], ['arts', 48.858444, 2.337577, 108.5, 26.7, 153, 11], ['neuf-n', 48.857773, 2.341947, 116, 26.8, 151, 21],
    ['neuf-s', 48.856523, 2.340856, 127.5, 26.8, 82, 21], ['change', 48.856697, 2.346820, 112, 26.8, 102, 30], ['notre-dame-bridge', 48.856165, 2.348639, 111, 26.9, 105, 20],
    ['arcole', 48.855510, 2.350612, 114.5, 26.9, 80, 20], ['michel', 48.854050, 2.344622, 124, 26.8, 60, 30], ['petit', 48.853295, 2.346954, 111, 26.9, 34, 20],
    ['archeveche', 48.851498, 2.351597, 115, 27, 54, 17], ['saint-louis', 48.852754, 2.352798, 163, 27, 62, 16], ['philippe', 48.853841, 2.354447, 122.5, 27, 100, 15.2],
    ['marie', 48.852841, 2.357426, 118.5, 27, 93, 22.6], ['tournelle', 48.850618, 2.355480, 120.5, 27, 117, 23], ['sully-s', 48.849758, 2.358007, 155.5, 27, 149, 20],
    ['sully-n', 48.850620, 2.360711, 156, 27, 82, 20], ['austerlitz', 48.844916, 2.366073, 139.5, 27, 173, 30], ['metro-austerlitz', 48.842788, 2.366629, 141, 27, 140, 8.5],
  ].map(([name, lat, lon, yaw, foot, long, wide]) => ({ id: `seine-${name}`, place: 'paris', make: 'seine', lat, lon, yaw, foot, bend: 'line', lamps: 'seine', line: { points: axis(yaw, -long / 2 - 16, long / 2 + 16), half: wide / 2 + 3 }, light: { reach: 14 } })),

  { id: 'tower-bridge', place: 'london', lat: 51.505516, lon: -0.075367, yaw: -67.3, foot: 1.2, bend: 'line', poi: ['Tower Bridge'], lamps: 'towerBridge', height: 65,
    line: { points: axis(-67.3, -200, 200), half: 34 }, light: { reach: 14 } },
  { id: 'westminster', place: 'london', lat: 51.49885, lon: -0.125, yaw: 7.1, foot: 'ground', drop: [-195, -150, -105, -60, -15, 30, 62].map((z) => [27 - 0.125 * (z + 60), z, 58]), clear: [[30, -150, 60], [22, -60, 60], [8, 30, 60]], lamps: 'westminster', light: { reach: 16 } },
  { id: 'elizabeth-tower', place: 'london', lat: 51.500703, lon: -0.124573, yaw: 6.3, foot: 'ground', poi: ['Big Ben'], drop: [[0, 0, 10]], lamps: 'elizabeth', height: 96.3, light: { reach: 14 } },
  ...['hour', 'minute'].map((hand) => ({ id: `elizabeth-${hand}`, place: 'london', make: 'elizabeth-tower', hand, lat: 51.500703, lon: -0.124573, yaw: 6.3, foot: 'ground', lift: 54.9, lamps: 'elizabeth' })),

  { id: 'london-eye', place: 'london', make: 'eye', lat: 51.503317, lon: -0.119680, yaw: 97.3, foot: 'ground', drop: [[0, 0, 40], [0, -30, 40], [0, 34, 40]], clear: [[36, 0, 50]], lamps: 'eye', light: { reach: 14 } },
  { id: 'eye-wheel', place: 'london', make: 'eye', lat: 51.503317, lon: -0.119680, yaw: 97.3, foot: 'ground', lift: 69.3, turn: 1800, lamps: 'eye' },
  { id: 'st-pauls', place: 'london', lat: 51.513787, lon: -0.098311, yaw: -6.1, foot: 'ground', drop: [[0, 0, 60], [-60, 8, 44], [48, -6, 40]], clear: [[-40, 4, 70], [40, -4, 60]], lamps: 'stPauls', height: 111, light: { reach: 18 } },
  { id: 'shard', place: 'london', make: 'towers', lat: 51.504500, lon: -0.086500, foot: 'ground', drop: [[0, 2, 32]], town: true, height: 309 },
  { id: 'gherkin', place: 'london', make: 'towers', lat: 51.514447, lon: -0.080323, foot: 'ground', drop: [[0, -3, 20]], town: true, height: 180 },
  { id: 'leadenhall', place: 'london', make: 'towers', lat: 51.513889, lon: -0.082222, foot: 'ground', drop: [[-5, 0, 32]], town: true, height: 224 },

  ...[
    ['westminster', 51.500844, -0.121795, 2.5, 250, 26.2], ['lambeth', 51.494547, -0.123026, 9, 239, 20], ['vauxhall', 51.487571, -0.127031, 36.5, 247, 24.4],
    ['blackfriars', 51.509837, -0.104386, 91, 281, 32], ['waterloo', 51.508470, -0.116870, 61, 378, 25], ['london', 51.507861, -0.087713, 102.5, 274, 32],
  ].map(([name, lat, lon, yaw, long, wide]) => ({ id: `thames-${name}`, place: 'london', make: 'thames', lat, lon, yaw, foot: 3.1, bend: 'line', lamps: 'seine', line: { points: axis(yaw, -long / 2 - 16, long / 2 + 16), half: wide / 2 + 3 }, light: { reach: 14 } })),

  { id: 'golden-gate', place: 'sanfrancisco', lat: 37.819759, lon: -122.478563, yaw: 84.73, foot: 0, bend: 'line', poi: ['Golden Gate Bridge'], lamps: 'goldenGate', height: 231,
    line: { points: axis(84.73, -1392, 1340), half: 26 }, light: { reach: 26 } },
  // the Bay Bridge in five pieces, each at its own level of detail: off Rincon Hill, two suspension bridges, the tunnel's end and the single tower, the skyway
  { id: 'bay-approach', place: 'sanfrancisco', make: 'bay-bridge', lat: 37.798189, lon: -122.377860, yaw: -49.76, foot: 0, bend: 'line', lamps: 'bayBridge', line: { points: bent(-49.76, [[-1888, -29], [-1851, -18], [-1810, -8.6], [-1750, -1.4], [-1438, 0]]), half: 18 }, light: { reach: 20 } },
  { id: 'bay-west', place: 'sanfrancisco', make: 'bay-bridge', lat: 37.798189, lon: -122.377860, yaw: -49.76, foot: 0, bend: 'line', lamps: 'bayBridge', height: 160, line: { points: axis(-49.76, -1438, 0), half: 22 }, light: { reach: 22 } },
  { id: 'bay-yerba-buena', place: 'sanfrancisco', make: 'bay-bridge', lat: 37.798189, lon: -122.377860, yaw: -49.76, foot: 0, bend: 'line', lamps: 'bayBridge', height: 160, line: { points: axis(-49.76, 0, 1572), half: 22 }, light: { reach: 22 } },
  { id: 'bay-tower', place: 'sanfrancisco', make: 'bay-bridge', lat: 37.815266, lon: -122.358507, yaw: -36.1, foot: 0, bend: 'line', lamps: 'white', height: 160, line: { points: bent(-36.1, [[-800, 121], [-634, 78], [-480, 32], [-366, 14], [-281, 3], [-195, 0.5], [385, 0.5]]), half: 42, lane: 22, loose: [[...bent(-36.1, [[-612, -18]])[0], 60]] }, light: { reach: 24 } },
  { id: 'bay-skyway', place: 'sanfrancisco', make: 'bay-bridge', lat: 37.820193, lon: -122.341945, yaw: -10.5, foot: 0, bend: 'line', lamps: 'white', line: { points: bent(-36.1, [[385, 0.5], [489, 7.5], [619, 27], [716, 53], [798, 84], [1323, 336], [2190, 752], [2412, 865], [2525, 928], [2645, 992]].map(([x, z]) => [x - 1500, z - 415])), half: 42, lane: 21 }, light: { reach: 20 } },
  { id: 'ferry-building', place: 'sanfrancisco', lat: 37.795442, lon: -122.393604, yaw: 53.8, foot: 'ground', drop: [[12, -8, 60], [36, -26, 20]], clear: [[12, -8, 60], [-40, -74, 40], [64, 56, 40]], lamps: 'stPauls', height: 75, light: { reach: 14 } },
  ...['hour', 'minute'].map((hand) => ({ id: `ferry-${hand}`, place: 'sanfrancisco', make: 'ferry-building', hand, lat: 37.795442, lon: -122.393604, yaw: 53.8, foot: 'ground', lift: 36.6 })),
  { id: 'alcatraz', place: 'sanfrancisco', lat: 37.8267, lon: -122.4230, foot: 0, poi: ['Alcatraz'], drop: [[-10, -10, 290]], clear: [[6, 8, 56], [-40, -34, 34], [-58, 0, 34], [113, 0, 46], [-145, -87, 34], [-160, -120, 34], [-206, -141, 32], [-141, -165, 34], [-97, -152, 24], [-82, -97, 13], [-18, -114, 20], [57, -62, 24], [24, -73, 14], [62, 44, 22], [96, 42, 14], [146, -20, 18]], lamps: 'stoneTowers', height: 68 },
  { id: 'transamerica', place: 'sanfrancisco', make: 'towers', lat: 37.795166, lon: -122.402785, yaw: -9.6, foot: 'ground', drop: [[0, 0, 22]], town: true, height: 260 },
  { id: 'salesforce', place: 'sanfrancisco', make: 'towers', lat: 37.789775, lon: -122.396930, yaw: 45, foot: 'ground', drop: [[0, 0, 32]], town: true, height: 326 },
  { id: 'coit-tower', place: 'sanfrancisco', make: 'towers', lat: 37.802375, lon: -122.405833, yaw: 8, foot: 'ground', drop: [[0, 0, 9]], clear: [[0, 0, 16]], lamps: 'white', height: 64 },
  { id: 'sutro-tower', place: 'sanfrancisco', make: 'towers', lat: 37.755241, lon: -122.452898, foot: 'ground', drop: [[0, 0, 24]], clear: [[0, 0, 44]], lamps: 'white', height: 299 },

  { id: 'sphere', place: 'lasvegas', lat: 36.121244, lon: -115.162068, foot: 'ground', drop: [[0, 0, 70]], clear: [[0, 0, 92]], lamps: 'white', height: 112 },
  { id: 'strat', place: 'lasvegas', lat: 36.147410, lon: -115.155520, foot: 'ground', drop: [[0, 0, 24]], lamps: 'strat', height: 350, light: { reach: 26 } },
  { id: 'high-roller', place: 'lasvegas', lat: 36.116675, lon: -115.168959, yaw: 90, foot: 'ground', drop: [[0, 0, 24]], clear: [[0, 0, 40], [0, 40, 30], [0, -40, 30]], lamps: 'highRoller', height: 168, light: { reach: 20 } },
  { id: 'high-roller-wheel', place: 'lasvegas', make: 'high-roller', lat: 36.116675, lon: -115.168959, yaw: 90, foot: 'ground', lift: 88.3, turn: 1800, lamps: 'highRoller' },
  { id: 'half-eiffel', place: 'lasvegas', lat: 36.112470, lon: -115.172170, yaw: 45, foot: 'ground', drop: [[0, 0, 24]], clear: [[0, 0, 44]], lamps: 'eiffel', height: 165, light: { reach: 12 } },
  { id: 'luxor', place: 'lasvegas', lat: 36.095470, lon: -115.175800, foot: 'ground', drop: [[0, 0, 20], [96, 0, 12]], clear: [[0, 0, 100], [120, 0, 40], [160, 0, 14]], lamps: 'white', height: 107, light: { reach: 26 } },
  { id: 'bellagio', place: 'lasvegas', lat: 36.1130, lon: -115.1742, foot: 'ground', clear: [[20, 20, 60]] },

  { id: 'willis', place: 'chicago', make: 'towers', lat: 41.878880, lon: -87.635910, yaw: -1, foot: 'ground', poi: ['Willis Tower'], drop: [[0, 0, 40]], town: true, height: 527 },
  { id: 'hancock', place: 'chicago', make: 'towers', lat: 41.898834, lon: -87.623088, yaw: -1, foot: 'ground', drop: [[0, 0, 36]], lamps: 'december', town: true, height: 457 },
  { id: 'aon-center', place: 'chicago', make: 'towers', lat: 41.885283, lon: -87.621543, yaw: -1, foot: 'ground', drop: [[0, 0, 20]], lamps: 'december', town: true, height: 346 },
  { id: 'trump-tower', place: 'chicago', make: 'towers', lat: 41.888930, lon: -87.626450, foot: 'ground', drop: [[-4, 6, 32]], town: true, height: 423 },
  { id: 'st-regis', place: 'chicago', make: 'towers', lat: 41.887230, lon: -87.617408, yaw: -1, foot: 'ground', drop: [[-26, -5, 6], [0, -2, 6], [27, 2, 6], [53, 6, 6]], town: true, height: 365 },
  { id: 'wacker-311', place: 'chicago', make: 'towers', lat: 41.877455, lon: -87.635608, yaw: -1, foot: 'ground', drop: [[0, 0, 28]], town: true, height: 293 },
  { id: 'franklin-center', place: 'chicago', make: 'towers', lat: 41.880366, lon: -87.634741, yaw: -1, foot: 'ground', drop: [[0, 0, 16]], town: true, height: 307 },
  { id: 'prudential', place: 'chicago', make: 'towers', lat: 41.885419, lon: -87.622715, yaw: -1, foot: 'ground', drop: [[0, 0, 16], [0, -28, 6], [-39, 55, 12]], town: true, height: 303 },

  { id: 'marina-east', place: 'chicago', make: 'river', lat: 41.888214, lon: -87.628495, foot: 'ground', drop: [[0, 0, 6]], lamps: 'stoneTowers', town: true, height: 180 },
  { id: 'marina-west', place: 'chicago', make: 'river', lat: 41.887962, lon: -87.629142, foot: 'ground', drop: [[0, 0, 6]], lamps: 'stoneTowers', town: true, height: 180 },
  { id: 'crain', place: 'chicago', make: 'river', lat: 41.884826, lon: -87.624969, foot: 'ground', drop: [[0, 0, 16]], town: true, height: 177.5 },
  { id: 'wrigley', place: 'chicago', make: 'river', lat: 41.889450, lon: -87.624700, foot: 'ground', drop: [[-10, -7, 5], [-16, -1, 5], [-7, -46, 6]], lamps: 'wrigley', town: true, height: 130 },
  { id: 'tribune', place: 'chicago', make: 'river', lat: 41.890389, lon: -87.623694, foot: 'ground', drop: [[0, 0, 10]], lamps: 'stoneTowers', town: true, height: 141 },
  { id: 'colosseum', place: 'rome', lat: 41.890192, lon: 12.492330, yaw: 21.5, foot: 'ground', poi: ['Colosseum'], drop: [[0, 0, 100]], clear: [[0, 0, 98]], lamps: 'colosseum', height: 48.5, light: { reach: 18 } },
  { id: 'taj-mahal', place: 'agra', lat: 27.175023, lon: 78.04209, foot: 159.2, poi: ['Taj Mahal'], drop: [[0, 0, 76], [-139, 0, 62], [140, 0, 62], [10, 372, 62], [-146, 210, 24], [150, 206, 24], [-146, 362, 24], [150, 359, 24], [-110, 404, 60], [110, 404, 60]], clear: [[0, 0, 80], [-90, 0, 66], [90, 0, 66], [-138, 0, 40], [140, 0, 40], [10, 372, 34], ...[70, 100, 130, 160, 190, 210, 240, 270, 300, 330].map((z) => [2 + z * 0.021, z, 24])], lamps: 'taj', height: 73, light: { reach: 22 } },

  { id: 'cmh-statehouse', place: 'columbus', make: 'statehouse', lat: 39.961319, lon: -82.999100, yaw: -8.3, foot: 'ground', drop: [[0, 0, 40], [42, -6, 20], [60, -9, 40]], clear: [[0, -30, 38], [0, 30, 38], [-20, 0, 42], [55, -8, 42]], lamps: 'statehouse', height: 41.3 },
  { id: 'cmh-main-street', place: 'columbus', make: 'bridges', lat: 39.956049, lon: -83.006528, yaw: 18.35, foot: 213, bend: 'line', lamps: 'white', line: { points: axis(18.35, -108, 108), half: 25 }, clear: [[0, 0, 60]] },
  { id: 'cmh-rich-street', place: 'columbus', make: 'bridges', lat: 39.957449, lon: -83.005003, yaw: 26.9, foot: 213, bend: 'line', lamps: 'white', line: { points: axis(26.9, -86, 86), half: 13 }, clear: [[0, 0, 50]] },
  { id: 'cmh-broad-street', place: 'columbus', make: 'bridges', lat: 39.961684, lon: -83.005231, yaw: -9.3, foot: 213, bend: 'line', line: { points: axis(-9.3, -104, 104), half: 16 }, clear: [[0, 0, 55]] },
  { id: 'dublin-link', place: 'columbus', lat: 40.101910, lon: -83.112064, foot: 231, bend: 'line', lamps: 'white', height: 51.5, clear: [[-128, 25, 11], [-108, 30, 11], [-86, 32, 11], [-66, 31, 11], [-46, 26, 11], [-24, 17, 11], [-12, 9, 12], [0, 0, 14], [24, -24, 11], [44, -36, 11], [64, -44, 11]], light: { reach: 14 } },
  { id: 'ohio-stadium', place: 'columbus', lat: 40.001703, lon: -83.019727, yaw: 7.3, foot: 'ground', lift: 4.3, drop: [[0, 8, 40]], clear: [[0, -40, 100], [0, 40, 108]], lamps: 'stadium' },
  { id: 'cmh-veterans', place: 'columbus', make: 'veterans-memorial', lat: 39.961988, lon: -83.008108, foot: 'ground', drop: [[0, 0, 30]], clear: [[0, 0, 48]], lamps: 'white', height: 18.3 },
  { id: 'cmh-leveque', place: 'columbus', make: 'towers', lat: 39.962332, lon: -83.002178, foot: 'ground', drop: [[13.5, -19, 45]], lamps: 'leveque', town: true, height: 169.3 },
  { id: 'cmh-rhodes', place: 'columbus', make: 'towers', lat: 39.962797, lon: -82.999436, foot: 'ground', drop: [[0, 0, 30]], town: true, height: 224 },
  { id: 'cmh-huntington', place: 'columbus', make: 'towers', lat: 39.961111, lon: -83.000945, foot: 'ground', drop: [[-8, -6, 34]], town: true, height: 156 },
  { id: 'cmh-riffe', place: 'columbus', make: 'towers', lat: 39.960328, lon: -83.001022, foot: 'ground', drop: [[8, -8, 36], [-38, 2, 20]], town: true, height: 153 },
  { id: 'cmh-green', place: 'columbus', make: 'towers', lat: 39.966529, lon: -83.002254, foot: 'ground', drop: [[-14, 4, 26]], town: true, height: 162 },
  { id: 'cmh-nationwide', place: 'columbus', make: 'towers', lat: 39.968418, lon: -83.002448, foot: 'ground', drop: [[0, -8, 26]], clear: [[0, -8, 26], [10, 34, 32]], lamps: 'nationwide', town: true, height: 148 },
  { id: 'cmh-aep', place: 'columbus', make: 'towers', lat: 39.965009, lon: -83.005511, foot: 'ground', drop: [[0, 0, 22]], town: true, height: 139 },
  { id: 'cmh-borden', place: 'columbus', make: 'towers', lat: 39.963231, lon: -82.995861, foot: 'ground', drop: [[0, 0, 24]], town: true, height: 134 },
  { id: 'cmh-one-columbus', place: 'columbus', make: 'towers', lat: 39.962482, lon: -83.001215, foot: 'ground', drop: [[0, 6, 32]], town: true, height: 111.6 },
  { id: 'cmh-courthouse', place: 'columbus', make: 'towers', lat: 39.953777, lon: -83.000303, foot: 'ground', drop: [[0, 0, 36]], town: true, height: 141 },
  { id: 'cmh-miranova', place: 'columbus', make: 'towers', lat: 39.954946, lon: -83.005370, foot: 'ground', drop: [[0, 2, 24]], clear: [[0, 2, 24], [-32, 0, 20]], town: true, height: 96 },
];

/** The places of FINISH_US. Their sites count only where that is on: engine.js asks the switch, a worker is told (outlines.js). */
export const US_PLACES = new Set(['dallas', 'knoxville', 'hatteras', 'losangeles', 'sanantonio', 'cincinnati', 'lincoln']);
export const SITES = ALL.map((s) => (PLACES[s.place].off ? { ...s, enabled: false } : US_PLACES.has(s.place) ? { ...s, us: true } : s));
