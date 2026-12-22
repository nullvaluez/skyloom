// One optical response for the ground and cloud passes. Cloud coverage
// still controls the deck, sky radiance, shadows and direct illumination.
import { WEATHER_VISIBILITY } from './fly-constants.js';
import { pinned } from './fly-pins.js';
import { PHOTO_LIGHT_ON } from './photo-flags.js';
import { WILD_MIST_ON } from './wild-earth.js';

const policy = pinned(WEATHER_VISIBILITY, '__flyWeatherVisibilityOverride');
const enabled = policy.enabled && !PHOTO_LIGHT_ON;

// Keep the existing unobserved-weather fallback while a report arrives.
export function visibilityWeight(weather) {
  if (!enabled) return 0;
  return Math.max(0, Math.min(1, weather?.visibilityT ?? 0));
}

// WILD_MIST draws reported fog as banks on low ground, so the air above them keeps two fifths of the veil.
const FOG = WILD_MIST_ON ? .000096 : .00024;

// Preserve the previous dense-fog limit. In observed clear air only the
// physical atmosphere and local boundary layer remain, even under a deck.
export function weatherExtinction(env, base = 0) {
  const fog = env?.fog ?? 0, cover = env?.overcast ?? 0;
  const w = env?.visibilityWeight ?? 0;
  return base + ((1 - w) * cover + w * fog) * .000051 + fog * FOG;
}

export function boundaryLayerScale(env, fallback) {
  const w = env?.visibilityWeight ?? 0;
  if (!w) return fallback;
  const observed = policy.clearLayer + (policy.fogLayer - policy.clearLayer) * env.fog;
  return (1 - w) * fallback + w * observed;
}
