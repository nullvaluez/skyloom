/**
 * What the land worker hands to the page renderer (canvas.js). Everything is in
 * kit units: a seventh of a vector tile unit, 28,672 across a z14 tile, 6 to 8 cm.
 *
 * strips   10 int16 each: x0 z0 x1 z1, width (cm), along at the start (dm), kind, seed, aux, caps
 * polygons 4 int16 a vertex: x z, id | seed << 5, of a pier its DECK
 * walls    6 int16 each: x0 z0 x1 z1, shop light 0..127, its dice
 * lamps    4 int16 each: x z, reach (dm), strength 0..127
 * shores   6 int16 each: x0 z0 x1 z1, what meets the water there (SHORE), unused
 * quays    12 int16 each: x0 z0 x1 z1, the way toward the water at both ends (4096 = 1, longer where two pieces meet at an angle), along (dm), DECK, dice, unused
 * share    64 x 64 x 4 bytes: how built the ground is here and in the district, then the same of tall houses alone
 * quay     3 int16 each: x z, strength in hundredths, of the lamps near the water (lite kits)
 * berths   6 int16 each: a ship that lies at a quay: x z, the way of its bow (1000 = 1), KIND of boat-models.js or CRANE of ports.js, dice (1000 = 1) (lite kits)
 * ferries  int16: the lines of the ferries, each its number of points and then x z of every one (lite kits)
 * traffic  a function: the cars of the tile and what stands along its streets (traffic-lanes.js), sent after the kit
 * room     64 x 64 bytes: how far a boat is from the shore, in steps of 8 m; 0 is land
 * fresh    whether all the water of the tile is lakes and ponds: no ship of the sea and no ferry of the harbour gets there
 */
export const TILE_UNITS = 28672;
export const UNIT = 7;
export const STRIP = 10, POLY = 4, WALL = 6, LAMP = 4, QUAY = 12, SHARE = 64;
/** How far from a shore the canvas knows the distance (m): out over the water, and up a beach. */
export const SHORE_REACH = 110, SAND_REACH = 24;
/** Dry sand of a beach, linear: pale cream. The photographs show it as white paper; where one shows it clearly darker or of another colour, that is believed. */
export const SAND = [0.44, 0.39, 0.315];
/** What meets the water. joint: only two waters, no shore at all; weir: the foot of a dam. */
export const SHORE = { quay: 0, beach: 1, joint: 2, marsh: 3, rock: 4, bank: 5, weir: 6 };
/** What stands at the water's edge, and how high above it (m): a quay's wall, a pier, a floating dock, a pier on stilts off a beach. */
export const DECK = { wall: 0, pier: 1, dock: 2, stilts: 3 }, DECK_M = [1.3, 2.3, 0.65, 5.2];
/** Surface numbers from here on: over water what the nearest shore is, on land that this is still that shore. */
export const SHORE_ID = 16;
/** A full kit is cut in 4 x 4 cells, one z16 tile each, so a page draws only its own. A lite one is one cell. */
export const CELLS = 4;

/** Painter's order of a strip is its kind. */
export const KIND = { path: 0, rail: 1, walk: 2, service: 3, kerb: 4, road: 5, line: 6, dash: 7, double: 8, zebra: 9, stop: 10, car: 11 };
/** From here on a strip is thin paint on the road: blended, so that a line narrower than a sample keeps its weight. */
export const FIRST_MARK = KIND.line;

/** What a point of the canvas is made of; canvas-shaders.js paints it, ground-shader.js reads the roughness. */
export const GROUND = {
  asphalt: 1, concrete: 2, plaza: 3, lawn: 4, garden: 5, dirt: 6, pitch: 7, track: 8, sand: 9, gravel: 10, timber: 11, wood: 12, yard: 13, rail: 14, court: 15,
};

/**
 * A kit's shorts go to the card as shares of 32,767 (attributes `normalized`) and are whole numbers again under their own names
 * after this. Read as whole numbers they had every program compiled a second time at its first draw, while everything stood still.
 */
export const whole = (...names) => `\n${names.map((n) => `#define ${n} floor(${n} * 32767. + .5)`).join('\n')}\n`;

/** Packs rows of numbers into n x n cells: a strip lies in every cell its box touches. */
export function packCells(n, rows, size, boxOf, orderOf) {
  const cells = Array.from({ length: n * n }, () => []), step = TILE_UNITS / n;
  for (const r of rows) {
    const [x0, z0, x1, z1] = boxOf(r), lo = (v) => Math.max(0, Math.floor(v / step)), hi = (v) => Math.min(n - 1, Math.floor(v / step));
    for (let j = lo(z0); j <= hi(z1); j++) for (let i = lo(x0); i <= hi(x1); i++) cells[j * n + i].push(r);
  }
  const data = new Int16Array(cells.reduce((n, c) => n + c.length, 0) * size), at = new Uint32Array(n * n + 1);
  let row = 0;
  cells.forEach((c, i) => {
    at[i] = row;
    if (orderOf) c.sort((a, b) => orderOf(a) - orderOf(b));
    for (const r of c) data.set(r, row++ * size);
  });
  at[n * n] = row;
  return { data, at };
}
