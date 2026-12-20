import { ULTRA_CPU, ULTRA_SCENE, ULTRA_CITY, ULTRA_TERRAIN, ULTRA_CONTACTS, ULTRA_SHADOWS, ULTRA_TRAILS, ULTRA_MASK,
  ULTRA_PREFLIGHT, ULTRA_PLACE, ULTRA_GLSL, ULTRA_RASTER } from './fly-constants.js';
import { pinned } from './fly-pins.js';

// An explicit group pin overrides the shipped defaults in either direction.
// Individual pins still win, so -ULTRA_CPU,ULTRA_GLSL isolates one path.
const group = pinned(ULTRA_CPU, '__flyUltraCpuOverride');
function selected(block, override) {
  if (override !== block) return !!override.enabled;
  return group !== ULTRA_CPU || group.enabled ? !!group.enabled : !!block.enabled;
}
export const ultraPaths = Object.freeze({
  scene: selected(ULTRA_SCENE, pinned(ULTRA_SCENE, '__flyUltraSceneOverride')),
  city: selected(ULTRA_CITY, pinned(ULTRA_CITY, '__flyUltraCityOverride')),
  terrain: selected(ULTRA_TERRAIN, pinned(ULTRA_TERRAIN, '__flyUltraTerrainOverride')),
  contacts: selected(ULTRA_CONTACTS, pinned(ULTRA_CONTACTS, '__flyUltraContactsOverride')),
  shadows: selected(ULTRA_SHADOWS, pinned(ULTRA_SHADOWS, '__flyUltraShadowsOverride')),
  trails: selected(ULTRA_TRAILS, pinned(ULTRA_TRAILS, '__flyUltraTrailsOverride')),
  mask: selected(ULTRA_MASK, pinned(ULTRA_MASK, '__flyUltraMaskOverride')),
  preflight: selected(ULTRA_PREFLIGHT, pinned(ULTRA_PREFLIGHT, '__flyUltraPreflightOverride')),
  place: selected(ULTRA_PLACE, pinned(ULTRA_PLACE, '__flyUltraPlaceOverride')),
  glsl: selected(ULTRA_GLSL, pinned(ULTRA_GLSL, '__flyUltraGlslOverride')),
  raster: selected(ULTRA_RASTER, pinned(ULTRA_RASTER, '__flyUltraRasterOverride')),
});
export const ultraEnabled = Object.values(ultraPaths).some(Boolean);
export let ultraLive = ultraEnabled;
// Only review pages can isolate a subset of the installed paths.
export let ultraActive = ultraPaths;
const singles = new Map();
export function selectUltraReview(key) {
  if (key === 'all') { ultraActive = ultraPaths; return; }
  if (!Object.hasOwn(ultraPaths, key) || !ultraPaths[key]) throw Error('Uninstalled Ultra path');
  if (!singles.has(key)) singles.set(key, Object.freeze({ [key]: true }));
  ultraActive = singles.get(key);
}
export function setUltraReview(on) {
  ultraActive = ultraPaths;
  ultraLive = ultraEnabled && !!on;
  return ultraLive;
}
