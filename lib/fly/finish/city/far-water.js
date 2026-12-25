import { EARTH_SURFACE } from '../../stylized-earth.js';

/**
 * Where a tile of the height survey (z11) is water, by the map's own water (earth-surface-engine.js holds it in
 * three bands round the player). The survey smears houses over the shore, so without this whole blocks stand in
 * the harbour of Sydney. The horizon's worker drops every block whose footprint touches one of these cells.
 */
export const WET_N = 256; // cells across a tile, two for one of the survey
const mod = (n, d) => ((n % d) + d) % d;
const slotOf = (band, x, y) => { const s = band.slots[mod(y, 4) * 4 + mod(x, 4)]; return s?.state === 'ready' && s.mask && s.tx === x && s.ty === y ? s : null; };

/** How much is known of a tile: -1 it lies beyond the map's bands, 0 nothing yet, 1 roughly, 2 closely. */
export function waterKnown(bands, tx, ty) {
  const [wide, mid] = bands;
  if (wide.minX === Infinity) return 0;
  let close = 0;
  for (let i = 0; i < 4; i++) if (slotOf(mid, tx * 2 + (i & 1), ty * 2 + (i >> 1))) close++;
  if (close === 4) return 2;
  if (slotOf(wide, tx, ty)) return 1;
  return tx < wide.minX || ty < wide.minY || tx > wide.minX + 3 || ty > wide.minY + 3 ? -1 : 0;
}

/** One byte a cell, 1: water. */
export function waterCells(bands, tx, ty) {
  const [wide, mid, near] = bands, out = new Uint8Array(WET_N * WET_N), W = EARTH_SURFACE.water;
  const paint = (slot, size, x0, y0, side) => { for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) out[(y0 + y) * WET_N + x0 + x] = slot.mask.classes[Math.floor((y * size) / side) * size + Math.floor((x * size) / side)] === W ? 1 : 0; };
  const base = slotOf(wide, tx, ty);
  if (base) paint(base, wide.size, 0, 0, WET_N);
  for (let i = 0; i < 4; i++) { const s = slotOf(mid, tx * 2 + (i & 1), ty * 2 + (i >> 1)); if (s) paint(s, mid.size, (i & 1) * 128, (i >> 1) * 128, 128); }
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const s = slotOf(near, tx * 8 + i, ty * 8 + j);
    if (!s) continue;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { // 8 x 8 texels a cell: some of them wet is wet
      let wet = 0;
      for (let q = 0; q < 64; q += 3) wet += s.mask.classes[(y * 8 + (q >> 3)) * near.size + x * 8 + (q & 7)] === W;
      out[(j * 32 + y) * WET_N + i * 32 + x] = wet > 2 ? 1 : 0;
    }
  }
  return out;
}
