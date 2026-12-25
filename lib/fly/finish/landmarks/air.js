import { CINEMA_GLSL, CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { PSKY_AERIAL_LOOKUP_GLSL } from '../../sky-lite.js';
import { cloudVeil } from '../image/api.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { SLOTS, TURN_GLSL } from './material.js';

/** What cables and lamps share: they are drawn after the sky, so they take the land's air by themselves. */
export const nativeUniforms = (place) => { const u = { ...place.uniforms, ...CINEMA_UNIFORMS, ...cloudVeil.uniforms, uNight: { value: 0 }, uTime: { value: 0 } }; shareBendUniforms(u); return u; };
export const NATIVE_VERTEX = /* glsl */ `
#include <common>
#include <fly_image>${cloudVeil.glsl}
uniform vec4 uLmSite[${SLOTS}];
uniform vec4 uLmLamp[${SLOTS}];
uniform float uLmK, uBendK, uNight, uTime;
uniform vec2 uBendCenter;
${TURN_GLSL}
// A landmark's metres to the bent scene, as its body is placed (material.js).
vec4 lmPlace(vec3 p, int base) {
  p = lmTurned(p, base);
  vec4 s = uLmSite[base];
  vec4 w = modelMatrix * vec4(p.x * uLmK + s.x, p.y + s.y, p.z * uLmK + s.z, 1.);
  vec4 at = uLmLamp[base].w > .5 ? w : modelMatrix * vec4(s.x, 0., s.z, 1.);
  float d = distance(at.xz, uBendCenter);
  w.y -= d * d * uBendK;
  return w;
}
float lmMetres(vec4 view) { return length(view.xyz) / length(viewMatrix[1].xyz); } // true metres from the eye
`;
export const AIR_GLSL = PSKY_AERIAL_LOOKUP_GLSL ? /* glsl */ `
${CINEMA_GLSL}${PSKY_AERIAL_LOOKUP_GLSL}
void lmAir(vec3 dir, float metres, out vec3 light, out vec3 through) { vec3 S, T; pskyAerial(dir, metres * .001, S, T); light = S * uPskySunIllum + pskyNightAir(dir) * (1. - T); through = T; }
` : /* glsl */ `
${CINEMA_GLSL}
void lmAir(vec3 dir, float metres, out vec3 light, out vec3 through) { float t = exp(-metres * uCinemaAir.x); through = vec3(t); light = uCinemaHorizon * (1. - t); }
`;
