/**
 * ATLAS, the look of a city (team GREAT CITIES): what tells one great city from
 * another when none of its landmarks is in sight. The mapped footprints, heights
 * and colours always stand; this says what the map leaves open.
 *
 *   fronts  facade families (city/families.js) of its houses by height, to 22 m |
 *           to 62 m | above: home (houses and rows), flat (blocks of flats, old and
 *           new), office. A name given twice is twice as likely
 *   walls   paints of the houses the map gives no colour, one as likely as the other
 *   brick   the same for walls nobody ever plastered (family raw_brick)
 *   flat    no pitched roofs at all
 *   bare    the family of walls that look over a lower neighbour's roof
 *   roof    how the houses of its blocks are roofed (city/blocks/folded.js):
 *           cover 'zinc' | 'slate' | 'clay' | 'sheet'; steep [run, rise] of a lower,
 *           steep part; pitch: rise a metre above it; most, drop, over, cap: folded.js;
 *           share of houses that have it, tall: up to this height;
 *           stack: the kit piece of its chimneys, every: metres of party wall to one,
 *           stacks: how many of these are there, long: share of `stack` among them, the
 *           others are short; dormers: metres from one to the next
 *   top     what stands on its flat roofs: piece (city/kit.js): [share of the roofs that
 *           have it, square metres to one more, least height, greatest height]
 *   lined   [metres between the walls, share]: streets as wide as that have their rows of
 *           trees, whatever class of road they are (nature/street-trees.js); false: none
 *   streets what drives there: taxi, taxis (their share), bus, band, asphalt, walk, as in
 *           ../land/region.js, linear
 *   grow    how its blocks are filled where the map has the streets but no houses
 *           (city/blocks/grow.js); the survey of built heights says how much and how high
 */
const each = (names, facts) => Object.fromEntries(names.split(' ').map((n) => [n, facts]));
const INDIA = { type: 'dense', wide: [8, 14], deep: [11, 17], apart: 0.7, gross: 3.5, times: 1.9, uneven: 2, floors: [1, 5], minor: 2.8, slum: 12000 };
const DUST = ['#cdbb9c', '#c2b091', '#b9a88c', '#d6c7ab', '#a89a83', '#c7a983', '#dccfb6', '#b59d7d', '#cab79a', '#9f9280'], BRICK = ['#9c6a50', '#8d5c46', '#a3745a', '#86604e', '#a06d51', '#94705c'];
/** What somebody has looked at in the game and judged right. Every other look below waits for its name here; ALL_LOOKS shows them all, in a build made for looking (NEXT_PUBLIC_FLY_ALL_LOOKS=1). */
const SEEN = ['world', 'manhattan', 'paris', 'EGY', 'CHN', ...'RUS UKR BLR KAZ KGZ UZB MDA LVA LTU EST'.split(' '), 'andes', 'medellin', 'saopaulo', 'london', 'tokyo', 'barcelona', 'rio'], ALL_LOOKS = typeof process !== 'undefined' && process.env.NEXT_PUBLIC_FLY_ALL_LOOKS === '1';
const LOOKS = {
  world: {},
  manhattan: { lined: false }, // stays as it was judged right
  // Cairo: a frame of concrete, brick between it, a plastered front at best; iron and dishes on every roof.
  EGY: {
    streets: { taxi: [0.55, 0.55, 0.53], taxis: 0.22, bus: [0.5, 0.5, 0.47], band: [0.42, 0.06, 0.04], asphalt: [0.118, 0.110, 0.099], walk: [0.3, 0.27, 0.22] },
    fronts: { home: 'raw_brick raw_brick med_render | raw_brick raw_brick gulf | raw_brick', flat: 'raw_brick med_render gulf | raw_brick raw_brick med_render latam_tower | latam_tower postwar' }, walls: DUST, brick: BRICK, bare: 'raw_brick',
    flat: true, top: { starters: [0.42, 260], hut: [0.4, 300], dishes: [0.75, 110], stairs: [0.8], blacktanks: [0.12], washing: [0.35, 200], units: [0.2] },
    grow: { type: 'dense', wide: [12, 21], deep: [12, 16], gross: 6, times: 2.9, uneven: 4, floors: [3, 13], minor: 2.5 },
  },
  ...each('SAU KWT QAT ARE BHR OMN', { streets: { taxi: [0.5, 0.44, 0.34], taxis: 0.1, bus: [0.45, 0.04, 0.04], band: [0.5, 0.5, 0.49] }, grow: { type: 'villas', wide: [19, 26], deep: [24, 30], gross: 4, times: 1.6, floors: [1, 3], minor: 5 } }),
  // The towns of India, Pakistan, Bangladesh: small houses close together, a black tank on each.
  ...each('IND PAK BGD NPL', { top: { blacktanks: [0.55, 200], stairs: [0.6, 300, 5], starters: [0.25, 260, 0, 14], washing: [0.3, 260, 0, 16], dishes: [0.3, 300], units: [0.12, 400], lift: [0.9, 600, 26], hut: [0.15, 400] }, streets: { taxi: [0.5, 0.36, 0.03], taxis: 0.16, asphalt: [0.108, 0.102, 0.094] }, grow: INDIA }),
  // China: rows that face the noon sun, all of one height, water heaters on the low ones.
  CHN: {
    streets: { taxi: [0.03, 0.2, 0.36], taxis: 0.12, bus: [0.1, 0.34, 0.16], band: [0.5, 0.5, 0.49] },
    fronts: { home: 'flat_cn | flat_cn | hk_tower flat_cn', flat: 'flat_cn | flat_cn flat_cn hk_tower | hk_tower flat_cn flat_cn postwar' }, walls: ['#e2ddd0', '#d9cdb8', '#e6e2da', '#cfc4b4', '#d8b9a4', '#c9a28a', '#e0d2b6', '#b9bdb9', '#d9d5cb', '#c58f74', '#dcd6c4', '#c8bfae'],
    flat: true, top: { heater: [0.7, 42, 0, 40], stairs: [0.9, 220, 9, 40], lift: [0.9, 500, 40], panels: [0.6, 400, 40], units: [0.3, 300], redlamp: [0.7, 1e9, 75] },
    grow: { type: 'slabs', gross: 0, minor: 4 },
  },
  // The cities of the Soviet plan: panels, bitumen roofs, aerials, nothing else.
  ...each('RUS UKR BLR KAZ KGZ UZB MDA LVA LTU EST', {
    streets: { taxi: [0.62, 0.42, 0.02], taxis: 0.12, bus: [0.05, 0.15, 0.36], band: [0.5, 0.5, 0.5] },
    fronts: { flat: 'panel slab_brick | panel panel panel slab_brick | panel panel latam_tower' }, walls: ['#cfc8ba', '#bfb7a8', '#d8d2c6', '#a9b3b5', '#c9b79a', '#b08d78', '#dcd8ce', '#9fa8a4', '#d0bfa6', '#b7b2a8'],
    top: { lift: [0.9, 420, 24], stairs: [0.8, 300, 9, 24], vents: [0.9, 90], mast: [0.35, 700], units: [0.05] },
  }),
  // Raw brick up the slopes: Medellin, Bogota, La Paz, the hills of Rio and Sao Paulo.
  ...each('andes medellin', {
    streets: { taxi: [0.62, 0.42, 0.02], taxis: 0.26, bus: [0.5, 0.5, 0.49], band: [0.06, 0.3, 0.12] },
    fronts: { home: 'raw_brick raw_brick raw_brick med_render | raw_brick latam_tower | latam_tower', flat: 'raw_brick raw_brick med_render | raw_brick latam_tower latam_tower | latam_tower' }, brick: ['#b0603f', '#a4573a', '#bd6f49', '#9c5138', '#c27a52', '#ad6547'], bare: 'raw_brick',
    top: { starters: [0.3, 200, 0, 20], cistern: [0.3], washing: [0.3], hut: [0.2, 400, 0, 24], units: [0.05], lift: [0.9, 500, 30] },
  }),
  // London: stock brick and stucco, slate behind the parapets, a block of brick with eight pots on every party wall.
  london: {
    lined: [21, 0.7], roof: { cover: 'slate', steep: null, pitch: 0.62, most: 3.6, drop: 2.7, over: 0.12, cap: 7, share: 0.93, tall: 21, stack: 'stackblock', long: 1, every: 7.5, stacks: 0.94 },
    walls: ['#a48d6c', '#9a8163', '#b29c7a', '#8f7757', '#a87a58', '#8f5745', '#e4e0d6', '#ddd8cb', '#b09a78', '#7f6a52', '#c9bda3', '#86503f', '#9f8b6d', '#957a5c'],
  },
  // Tokyo: every roof is a machine room, a water tank and a line of washing; a red lamp on what stands high.
  tokyo: { top: { panels: [0.45, 500, 9], stairs: [0.7, 400, 7], lift: [0.7, 900, 18], units: [0.85, 75], handler: [0.3, 500, 15], washing: [0.25, 1e9, 0, 16], vents: [0.4, 200], mast: [0.12, 1e9, 30], redlamp: [1, 1200, 58], dish: [0.12] } },
  osaka: { top: { panels: [0.45, 500, 9], stairs: [0.7, 400, 7], lift: [0.7, 900, 18], units: [0.85, 75], handler: [0.3, 500, 15], washing: [0.25, 1e9, 0, 16], redlamp: [1, 1200, 58] } },
  // Sao Paulo: thin pale towers with a room for the lifts and a tank, and more helipads than any other city.
  saopaulo: {
    walls: ['#ece9e0', '#e0dccf', '#d4cfc2', '#f0eee8', '#cfc4ae', '#c3beb2', '#d9c9b0', '#b8b4aa', '#e6dfd0', '#c9a98c', '#dfd6c4', '#a9a59b'], streets: { taxi: [0.56, 0.56, 0.55], taxis: 0.1, bus: [0.4, 0.05, 0.04], band: [0.5, 0.5, 0.49] },
    top: { helipad: [0.34, 1e9, 62], lift: [1, 520, 20], cistern: [0.35, 500, 0, 14], units: [0.3, 300], terrace: [0.15, 1e9, 20], redlamp: [0.8, 1e9, 60], solar: [0.12, 200, 0, 14] },
  },
  rio: { brick: ['#b0603f', '#a4573a', '#bd6f49', '#9c5138', '#c27a52', '#ad6547'], bare: 'raw_brick', streets: { taxi: [0.62, 0.42, 0.02], taxis: 0.22, bus: [0.5, 0.5, 0.48], band: [0.05, 0.12, 0.3] }, fronts: { home: 'raw_brick raw_brick med_render | latam_tower raw_brick | latam_tower' }, top: { cistern: [0.6, 260, 0, 16], starters: [0.2, 300, 0, 14], washing: [0.25, 1e9, 0, 16], lift: [1, 600, 20], units: [0.25, 300], redlamp: [0.5, 1e9, 60] } },
  // Mumbai: stained concrete and black tanks, and between the towers whole quarters under tin and blue tarpaulin.
  mumbai: {
    walls: ['#cfc4ae', '#b9ad98', '#d8cdb6', '#a89c86', '#c2a98a', '#a3aea6', '#c9b5a5', '#b7a58f', '#8f8674', '#d0b99a'], streets: { taxi: [0.045, 0.04, 0.03], taxis: 0.22, bus: [0.44, 0.03, 0.03], band: [0.44, 0.03, 0.03], asphalt: [0.105, 0.1, 0.092] },
    top: { blacktanks: [0.7, 220], tarp: [0.3, 70, 0, 9.5], hut: [0.2, 400, 6, 24], units: [0.3, 220], dishes: [0.35, 260], washing: [0.3, 300], heater: [0.08], lift: [0.9, 600, 26], redlamp: [0.8, 1e9, 70] },
    grow: { type: 'dense', wide: [11, 17], deep: [12, 17], apart: 1.3, gross: 4, times: 2.6, uneven: 3, floors: [3, 9], minor: 3, slum: 6500 },
  },
  barcelona: {
    lined: [17, 0.93], streets: { taxi: [0.6, 0.4, 0.02], taxis: 0.14, bus: [0.46, 0.04, 0.045], band: [0.5, 0.5, 0.49] },
    fronts: { home: 'eixample med_render | eixample eixample med_render | postwar', flat: 'eixample med_render | eixample eixample eixample eixample postwar | postwar latam_tower' }, walls: ['#d9bf94', '#cfae80', '#e3d3b3', '#c99f74', '#d8c7a6', '#b98f6c', '#e6dcc6', '#cda684', '#c7b698', '#d3a98c', '#dfc9a8', '#bfa88a'],
    flat: true, top: { stairs: [0.95, 260], lift: [0.6, 900, 20], terrace: [0.3], washing: [0.35], units: [0.5, 260], skylight: [0.5, 200], dishes: [0.12], cistern: [0.06] },
  },
  paris: {
    lined: [23, 0.94], streets: { bus: [0.085, 0.38, 0.29], band: [0.55, 0.57, 0.56] },
    roof: { cover: 'zinc', steep: [1.15, 2.5], pitch: 0.36, most: 5.2, drop: 3.7, cap: 7.6, share: 0.95, tall: 36, stack: 'stackwall', long: 0.5, every: 8.2, stacks: 0.88, dormers: 2.65 },
    top: { stairs: [0.5, 700], lift: [0.45, 900, 20], skylight: [0.45, 260], units: [0.18, 420], handler: [0.25, 900, 20], garden: [0.07, 500], vents: [0.6, 260] },
    // Limestone from white to grey, the plaster of the old faubourgs, the brick of the outer belt.
    walls: ['#e6dfd0', '#d9ceb6', '#cfc1a4', '#e9e4d8', '#c9bda6', '#b9b1a2', '#d8c49c', '#dcd3c1', '#c6bba9', '#e2d7be', '#a9a297', '#cdb58c', '#d3c8b2', '#ece7dc', '#b48a6c', '#c2b69d', '#dfd6c6', '#9c6a52'],
  },
};
export const CITY_LOOK = ALL_LOOKS ? LOOKS : Object.fromEntries(Object.entries(LOOKS).filter(([name]) => SEEN.includes(name)));
