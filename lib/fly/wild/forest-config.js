import { WILD_FOREST_CFG } from '../wild-earth.js';

/** The resolved WILD_FOREST tunables (fly-constants.js, with any page pin). */
export const FOREST = WILD_FOREST_CFG;
/** 'ultra' | 'high' distances for the boot preset; a governor step never rebuilds the forest. */
export const forestTier = (preset) => FOREST[preset === 'ultra' ? 'ultra' : 'high'];
