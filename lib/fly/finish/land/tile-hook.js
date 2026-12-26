import { FINISH_LAND_ON } from '../../finish-line.js';
import { seaTile } from './sea-drawing.js';

/**
 * What LAND does to each satellite terrain tile. Called by FlyScene for every
 * tile material, by the prewarm and by the relief twin, so all three compile
 * the same program. LAND owns the file.
 */
/** True once the ground canvas carries lamp light: the 2 km night light map then leaves the terrain. */
export const LAND_LIGHTS_GROUND = FINISH_LAND_ON;

/** three-tile marks every tile as transparent, so it was blended and drawn back to front. Ground is opaque. model: the tile's mesh, where there is one: it may carry the sea. */
export function prepareLandTile(m, model) {
  if (!FINISH_LAND_ON) return;
  m.transparent = false;
  if (model) seaTile(model);
}

/** Does this square (Mercator metres, z south) hold water, a beach or a wet shore? From the class maps and the street kits in memory; false costs the sea there, true only a drawing. */
export const tileHoldsWater = (runtime, x0, z0, x1, z1) => !!(runtime.waterWithin?.(x0, z0, x1, z1) || runtime.land?.kits?.wet(x0, z0, x1, z1));

/**
 * The lowest ground of a tile, metres above the sea. A skirt hangs far below the rim, each of its vertices under one of the rim's and with the same
 * place in the photograph: of such a pair the upper one is ground. In flat land a tile has no other vertices at all.
 */
export function lowestGround({ geometry, matrixWorld: { elements: e } }) {
  const { position: p, uv } = geometry.attributes, rim = new Map(); let low = Infinity; if (!p || !uv) return -Infinity;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), v = uv.getY(i), high = e[1] * p.getX(i) + e[5] * p.getY(i) + e[9] * p.getZ(i);
    if (Math.min(u, v) > 0.001 && Math.max(u, v) < 0.999) low = Math.min(low, high);
    else { const at = Math.round(u * 8191) * 8192 + Math.round(v * 8191); rim.set(at, Math.max(rim.get(at) ?? -Infinity, high)); }
  }
  for (const high of rim.values()) low = Math.min(low, high);
  return low === Infinity ? -Infinity : low + e[13];
}
