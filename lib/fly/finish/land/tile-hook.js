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
