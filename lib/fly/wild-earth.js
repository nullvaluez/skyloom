import { Vector4 } from 'three';
import { isMobileGraphicsClass } from './device-class.js';
import { WILD_AIR, WILD_FOREST, WILD_TERRAIN } from './fly-constants.js';
import { pinned } from './fly-pins.js';
import { lookTierAllowed } from './look-tier.js';

/**
 * WILD EARTH (FLY_WILD_EARTH.md): the one reader of the three owner blocks.
 *
 * Each `_ON` is fixed for the page: it decides shader text, workers and
 * buffers, and is false on the touch graphics class. Which quality rung draws
 * the result is a live question: `wildWeight(profile)` is 1 on the High and
 * Ultra effect profiles and 0 elsewhere, and belongs in a uniform or a mesh's
 * visibility, never in a program key.
 */
export const WILD_TERRAIN_CFG = pinned(WILD_TERRAIN, '__flyWildTerrainOverride');
export const WILD_FOREST_CFG = pinned(WILD_FOREST, '__flyWildForestOverride');
export const WILD_AIR_CFG = pinned(WILD_AIR, '__flyWildAirOverride');

const desktop = !!globalThis.window && !isMobileGraphicsClass();
export const WILD_TERRAIN_ON = desktop && WILD_TERRAIN_CFG.enabled === true;
export const WILD_FOREST_ON = desktop && WILD_FOREST_CFG.enabled === true;
export const WILD_AIR_ON = desktop && WILD_AIR_CFG.enabled === true;

export const wildWeight = (profile) => (lookTierAllowed(profile) ? 1 : 0);

/**
 * The seam between the forest and the ground it stands on.
 * uWildCanopy: x, y = the distance (true metres from the eye) over which drawn
 * trees thin out to nothing; z = 1 while the forest layer is drawing; w spare.
 * FOREST writes it each frame. TERRAIN reads it: canopy relief on the ground
 * rises over the same range, and the forest floor darkens inside it.
 * With no forest layer it stays at (0, 1, 0, 0): canopy relief everywhere.
 */
export const WILD_UNIFORMS = {
  uWildCanopy: { value: new Vector4(0, 1, 0, 0) },
};
