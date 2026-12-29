import { WILD_FOREST_CFG, WILD_FOREST_ON } from '../wild-earth.js';
import { worldPassTierAllowed } from '../world-pass.js';

/** The resolved WILD_FOREST tunables (fly-constants.js, with any page pin). */
export const FOREST = WILD_FOREST_CFG;
/** Does this page grow the wild forest? The flag, and the World Pass (latched). Without it no height maps are made, and nothing that stands on them is drawn. */
export const wildForestActive = () => WILD_FOREST_ON && worldPassTierAllowed();
/** 'ultra' | 'high' distances for the boot preset; a governor step never rebuilds the forest. */
export const forestTier = (preset) => FOREST[preset === 'ultra' ? 'ultra' : 'high'];
