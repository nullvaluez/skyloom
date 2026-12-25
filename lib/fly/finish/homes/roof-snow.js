import { SEASON_GLSL } from '../nature/season.js';

/**
 * Snow on roofs, as much of it as the season has laid on the ground there
 * (nature/season.js). A flat roof keeps all of it, a slope loses it in patches,
 * first where the noon sun or a warm attic gets at it; no two roofs alike.
 */
export const SNOW_VERTEX = `${SEASON_GLSL}\nvarying float vRoofSnow;`;
/** much: vRoofSnow, up: height of the surface's normal, south: 1 where it looks at the noon sun, n: noise of the place, 0..1, own: a number of the building's. Returns the share under snow. */
export const SNOW_GLSL = /* glsl */ `
float roofSnow(float much, float up, float south, float n, float own) {
  float keeps = mix(much * 1.35 - .30 - .42 * south - .50 * (fract(own * 777.) - .35), much * 2.2, smoothstep(.93, .985, up));
  return smoothstep(n - .10, n + .12, keeps) * .97 * step(.12, much) * step(.3, up);
}`;
/** What snow reflects: a shade blue, for it is old by the time one flies over it. */
export const SNOW = 'vec3(.74, .77, .81)';
