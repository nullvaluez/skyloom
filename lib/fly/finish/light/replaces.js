import { SUN_MAPS_ON } from './gate.js';

/** Names from LEGACY (../replaced.js) that FINISH_LIGHT takes over. Not mounted while the switch is on. */
export default SUN_MAPS_ON ? ['CinemaShadowRig', 'TerrainShadowRig', 'SatDepthRig', 'PlayerGroundShadow'] : [];
