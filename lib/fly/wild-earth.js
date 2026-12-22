import { Vector4 } from 'three';
import { isMobileGraphicsClass } from './device-class.js';
import { WILD_AIR, WILD_CITY, WILD_COVER, WILD_FOREST, WILD_MIST, WILD_MOOD, WILD_TERRAIN } from './fly-constants.js';
import { pinned } from './fly-pins.js';
import { lookTierAllowed } from './look-tier.js';

/**
 * WILD EARTH (FLY_WILD_EARTH.md): the one reader of its owner blocks.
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
export const WILD_MOOD_CFG = pinned(WILD_MOOD, '__flyWildMoodOverride');
export const WILD_MIST_CFG = pinned(WILD_MIST, '__flyWildMistOverride');
export const WILD_CITY_CFG = pinned(WILD_CITY, '__flyWildCityOverride');
export const WILD_COVER_CFG = pinned(WILD_COVER, '__flyWildCoverOverride');

const desktop = !!globalThis.window && !isMobileGraphicsClass();
export const WILD_TERRAIN_ON = desktop && WILD_TERRAIN_CFG.enabled === true;
export const WILD_FOREST_ON = desktop && WILD_FOREST_CFG.enabled === true;
export const WILD_AIR_ON = desktop && WILD_AIR_CFG.enabled === true;
// Second round. The mood and the mist are written into WILD_AIR's program.
export const WILD_MOOD_ON = WILD_AIR_ON && WILD_MOOD_CFG.enabled === true;
export const WILD_MIST_ON = WILD_AIR_ON && WILD_MIST_CFG.enabled === true;
export const WILD_CITY_ON = desktop && WILD_CITY_CFG.enabled === true;
// Delivery only, so every device. A worker has no pins: send it the answer.
export const WILD_COVER_ON = !!globalThis.window && WILD_COVER_CFG.enabled === true;

export const wildWeight = (profile) => (lookTierAllowed(profile) ? 1 : 0);

/** The weather settings with WILD_MIST on: a station in fog does not fog the air a pilot flies through. Its report only feeds the mist on wild valley floors. */
export const wildWeather = (cfg) => (WILD_MIST_ON ? { ...cfg, vis: { ...cfg.vis, fogInAir: false } } : cfg);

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
