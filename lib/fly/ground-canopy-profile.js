import { TERRAIN_FOREST } from './fly-constants.js';
import { TERRAIN_FOREST_ON } from './world-clarity.js';
import { worldPassConfig, worldPassRequest, worldPassState } from './world-pass.js';

/** Resolve the one visible canopy producer using the latched device preset.
 * The compact renderer asks the vegetation worker for trees independently of
 * the desktop World Pass. Other scenery streams keep their own tier budgets. */
export function canopyRenderProfile() {
  const ground = worldPassConfig('ground'), request = worldPassRequest(), cfg = ground.canopy;
  if (request.ground.trees) {
    const tc = request.tier === 'ultra' ? cfg.ultra : cfg.high;
    return { cfg, tc, gridSegments: cfg.gridSegments };
  }
  const state = worldPassState();
  if (!TERRAIN_FOREST_ON || state.allowed || state.forced === false || !ground.enabled || !ground.trees) return null;
  const tc = state.mobile || state.phone || state.preset === 'low' ? TERRAIN_FOREST.low : TERRAIN_FOREST.medium;
  return { cfg, tc, gridSegments: tc.gridSegments, spacingM: tc.spacingM };
}
