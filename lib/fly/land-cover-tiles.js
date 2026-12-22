/**
 * WILD_COVER: the block of land cover tiles both ends of /api/land-cover agree
 * on. A block is 4 x 4 of the 256 px Web Mercator tiles the game reads, so one
 * cached answer serves a whole neighbourhood and its URL is the same for every
 * player. No window, no flags, no three: the route and the workers share it.
 *
 *   GET /api/land-cover?v=1&z=14&x=1102&y=1547   (x, y count blocks)
 *   bytes 0-3 'LCB1', 4 z, 5-6 x, 7-8 y (little endian), then a zlib stream of
 *   1024 x 1024 ESA class codes, north row first. 0 is no data.
 */
export const LAND_COVER_SIZE = 256, LAND_COVER_SIDE = 4, LAND_COVER_PX = LAND_COVER_SIZE * LAND_COVER_SIDE;
export const LAND_COVER_ZOOMS = [11, 12, 13, 14];
const HEAD = [0x4c, 0x43, 0x42, 0x31];

export const landCoverURL = (z, bx, by) => `/api/land-cover?v=1&z=${z}&x=${bx}&y=${by}`;

/** Tile -> its block, and where the tile sits in it. Null outside the grid. */
export function landCoverBlock(z, x, y) {
  const n = 2 ** z;
  if (!LAND_COVER_ZOOMS.includes(z) || !Number.isInteger(x) || !Number.isInteger(y) || y < 0 || y >= n) return null;
  const wx = ((x % n) + n) % n, bx = Math.floor(wx / LAND_COVER_SIDE), by = Math.floor(y / LAND_COVER_SIDE);
  return { z, bx, by, i: wx % LAND_COVER_SIDE, j: y % LAND_COVER_SIDE, url: landCoverURL(z, bx, by) };
}

/** Only the exact canonical query, so one block has one cache entry and nothing else is ever fetched. */
export function parseLandCoverQuery(search) {
  const m = /^\?v=1&z=(\d{2})&x=(0|[1-9]\d{0,3})&y=(0|[1-9]\d{0,3})$/.exec(search);
  if (!m) return null;
  const z = +m[1], bx = +m[2], by = +m[3], n = 2 ** z / LAND_COVER_SIDE;
  return LAND_COVER_ZOOMS.includes(z) && bx < n && by < n ? { z, bx, by } : null;
}

export function landCoverHead(z, bx, by) {
  return Uint8Array.from([...HEAD, z, bx & 255, bx >> 8, by & 255, by >> 8]);
}

/** Is this body the block that was asked for? */
export function isLandCoverBody(bytes, { z, bx, by }) {
  const head = landCoverHead(z, bx, by);
  return bytes.length > head.length && head.every((b, i) => bytes[i] === b);
}
export const LAND_COVER_HEAD = HEAD.length + 5;

/** One 256 px tile out of a decoded block. */
export function landCoverTile(block, i, j) {
  const out = new Uint8Array(LAND_COVER_SIZE * LAND_COVER_SIZE);
  for (let r = 0; r < LAND_COVER_SIZE; r++) {
    const at = ((j * LAND_COVER_SIZE + r) * LAND_COVER_SIDE + i) * LAND_COVER_SIZE;
    out.set(block.subarray(at, at + LAND_COVER_SIZE), r * LAND_COVER_SIZE);
  }
  return out;
}
