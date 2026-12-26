import { MathUtils, Vector3 } from 'three';

/**
 * The street lamps of a town do not come on by a dimmer: at dusk, when three degrees of sun are gone, one district after
 * the other is switched on, all of them within a minute or two, and at dawn they go out the same way. Everything that
 * draws a street lamp or its light multiplies by lampWave(place): pools and grass (ground-shader.js, turf.js), walls
 * (light/lamps.js), lamp heads (traffic.js), the points of far towns (carpet-shader.js), their images in the water
 * (quay-lamps.js). Windows and cars keep the slower hour of night-palette.js, lampsLit.
 */
/** False: the lamps come on as before, all together with the falling light (night-palette.js, lampsLit). Nobody has seen the wave in the game yet. */
export const WAVE_ON = false;
const FROM = Math.sin((2.8 * Math.PI) / 180), OVER = Math.sin((3 * Math.PI) / 180) - FROM, DISTRICT = 190, WRAP = DISTRICT * 4096;
/** How far the lamps have come on, 0 (none) to 1 (all). e: cinemaEnvironment. */
export const lampWaveOf = ({ sunDir }) => MathUtils.clamp((-sunDir[1] - FROM) / OVER, 0, 1);
export const LAMP_WAVE = { value: new Vector3(1, 0, 0) }; // how far; the scene's place on the map of districts
/** Once a frame. anchor: the scene's place on the map. */
export function setLampWave(e, anchor) { LAMP_WAVE.value.set(lampWaveOf(e), anchor.x % WRAP, anchor.z % WRAP); return LAMP_WAVE.value.x; }

export const LAMP_WAVE_GLSL = /* glsl */ `
#ifndef LAND_LAMP_WAVE
#define LAND_LAMP_WAVE
uniform vec3 uLampWave;
// 1 where the street lamps burn. p: a place in the scene.
float lampWave(vec2 p) {
  if (uLampWave.x >= 1.) return 1.; if (uLampWave.x <= 0.) return 0.;
  vec2 q = (p + uLampWave.yz) / ${DISTRICT}.; q += .33 * sin(q.yx * 2.3 + vec2(.7, 2.9)) + .16 * sin(q * 5.1 + 1.7);
  ivec2 c = ivec2(floor(q)); uint h = uint(c.x) * 0x9e3779b1u ^ uint(c.y) * 0x85ebca77u; h = (h ^ (h >> 15u)) * 0x2c1b3c6du; h ^= h >> 13u;
  float s = (uLampWave.x - float(h & 0xffffu) / 65536. * .98) / .02; if (s <= 0.) return 0.; if (s >= 1.) return 1.;
  return s < .45 ? .55 * step(.4, fract(s * 9.7 + float(h >> 24u) * .11)) : mix(.6, 1., (s - .45) / .55); // two or three starts, then they warm up
}
#endif
`;
