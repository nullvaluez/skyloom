import { AdditiveBlending, Color, ShaderMaterial } from 'three';
import { cloudVeil } from '../image/api.js';
import { HUE, LAMP } from './lamps.js';
import { LIFE_GLSL } from './life-shader.js';

const COLOURS = { [HUE.white]: [1, 0.9, 0.74], [HUE.amber]: [1, 0.56, 0.1], [HUE.green]: [0.1, 1, 0.42], [HUE.red]: [1, 0.07, 0.035], [HUE.blue]: [0.1, 0.24, 1], [HUE.taxi]: [0.16, 1, 0.3], [HUE.flood]: [1, 0.86, 0.66], [HUE.flash]: [0.86, 0.93, 1] };
export const lampHues = () => ({ value: Array.from({ length: 8 }, (_, i) => new Color(...COLOURS[i])) });

/** What a lamp sends toward somebody, for its point (here) and for its light on the ground (lamp-ground.js). A vertex shader's. */
export const LAMP_LAW = /* glsl */ `
attribute vec4 aAt, aBeam, aHue; // lamps.js
uniform vec3 uHues[8]; uniform float uTime, uDark, uStep;
#ifdef LIFE
attribute vec4 iA, iB; // the vehicle that carries it
${LIFE_GLSL}
#endif
// Where it is (field metres), where it stands on the ground, which way it shines.
vec3 lampPlace(float foot, out float ground, out vec2 shines) {
#ifdef LIFE
  vec2 look; vec3 stands = lifeAt(iA, iB, look); ground = stands.y; shines = vec2(-look.y * aBeam.x - look.x * aBeam.y, look.x * aBeam.x - look.y * aBeam.y);
  return stands + vec3(-look.y * aAt.x - look.x * aAt.z, aAt.y, look.x * aAt.x - look.y * aAt.z);
#else
  ground = foot; shines = aBeam.xy; return aAt.xyz;
#endif
}
// Candela toward 'to' (true metres from the lamp, y up) at the step the field runs at, and their colour.
float lampSends(vec2 shines, vec3 to, out vec3 colour) {
  float flat_ = max(length(to.xz), .01), up = degrees(atan(to.y, flat_)), cd = aHue.z, beam = 1., facing = dot(shines, to.xz / flat_);
  int kind = int(aAt.w + .5), hue = int(aHue.x + .5);
  if (kind == ${LAMP.two} && facing < 0.) { hue = int(aHue.y + .5); cd = aHue.w; facing = -facing; }
  if (kind != ${LAMP.all} && kind != ${LAMP.beacon} && kind != ${LAMP.pulse}) beam = mix(.012, 1., pow(max(facing, 0.), aBeam.z)) * mix(.015, 1., exp(-pow(max(0., up - 9.) / 11., 2.)));
  colour = uHues[hue];
  if (kind == ${LAMP.papi}) { float red = smoothstep(aBeam.w + .025, aBeam.w - .025, up); colour = mix(colour, uHues[int(aHue.y + .5)], red); cd = mix(aHue.z, aHue.w, red); }
  else if (kind == ${LAMP.rabbit}) beam *= step(abs(fract(uTime * 2. - aBeam.w + .5) - .5), .035);
  else if (kind == ${LAMP.strobe}) beam *= step(fract(uTime * 1.6), .05);
  else if (kind == ${LAMP.pulse}) beam = smoothstep(.16, .0, abs(fract(uTime * .75 + aBeam.w) - .5)); // a turning red lamp
  else if (kind == ${LAMP.wink}) beam *= .15 + .85 * smoothstep(-.2, .4, sin(6.2831853 * (uTime * .8 + aBeam.w)));
  else if (kind == ${LAMP.beacon}) { // two lenses back to back on one turning head, 12 turns a minute; a military field splits the white
    float a = atan(to.x, -to.z) - uTime * 1.2566, one = pow(max(cos(a), 0.), 900.), two = pow(max(-cos(a), 0.), 900.);
    if (aBeam.w > .5) one = pow(max(cos(a - .07), 0.), 900.) + pow(max(cos(a + .07), 0.), 900.);
    beam = max(one, two) * exp(-pow(max(0., up - 14.) / 9., 2.)) + .0004; if (two > one) colour = uHues[int(aHue.y + .5)];
  }
  return cd * beam * (kind == ${LAMP.all} || kind == ${LAMP.beacon} || hue == ${HUE.flood} || hue == ${HUE.taxi} ? smoothstep(.12, .5, uDark) : mix(1., uStep, uDark));
}
// The eye's root of the light that reaches it: by day a lamp is a spark, at night a glare. lux: at the eye.
float lampSeen(float lux) { return mix(.018, .40, uDark) * sqrt(lux * 1e6); }
`;

/**
 * The lamps of lamps.js as points: candela over distance squared, and the eye's root of it, the same law as the
 * aircraft's lamps (finish/effects/lamps.js). A point is never larger than its glass and never smaller than a pixel;
 * only its light falls. In rain and mist the air round it glows.
 */
const vertexShader = /* glsl */ `
#include <common>
#include <fly_image>
${cloudVeil.glsl}
${LAMP_LAW}
uniform vec2 uBendCenter, uSize; // pixels of the canvas
uniform float uBendK, uMist, uRain;
flat varying vec4 vLamp; flat varying vec3 vShape;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; float ground; vec2 shines; vec3 lampAt = lampPlace(0., ground, shines);
  vec4 w = modelMatrix * vec4(lampAt, 1.); float far = distance(w.xz, uBendCenter); w.y -= far * far * uBendK;
  vec4 mv = viewMatrix * w; if (mv.z > -.3) return;
  float true_ = length(viewMatrix[1].xyz), dist = length(mv.xyz), metres = dist / true_;
  vec3 to = (cameraPosition - w.xyz) * vec3(1., true_, 1.), colour; float lux = lampSends(shines, to, colour) / (metres * metres);
  float bright = lampSeen(lux) * exp(-metres * uMist) * flyVeil(projectionMatrix * mv, metres); if (bright < .012) return;
  float px = 2. / (projectionMatrix[1][1] * uSize.y) * -mv.z; // the scene's units under a pixel
  float lens = clamp((int(aHue.x + .5) == ${HUE.flood} ? .16 : .045) * true_ / px, .8, 24.);
  bright = min(bright, mix(1.6, 60., uDark)) * pow(.8 / lens, .8); // near by the same light comes from more of the picture: a glass that glows, not a white disc
  float air = min(1., uRain * 1.4) * smoothstep(1.5, 14., bright) * smoothstep(900., 200., metres), R = clamp(2. + lens * 1.7 * pow(bright, .36), 2.2, 46.) + 26. * air;
  vShape = vec3(lens, R, air); vLamp = vec4(colour, bright);
  // The ground before a lamp is nearer than the lamp: the lower half of its glare must not end there.
  float down = max(to.y / dist, .02) , reach = R * px / dist; mv.xyz *= max(.45, min(1. - .5 * true_ / dist, down / (down + reach) * .98));
  gl_Position = projectionMatrix * mv; gl_PointSize = 2. * R;
}`;
const fragmentShader = /* glsl */ `
flat varying vec4 vLamp; flat varying vec3 vShape; uniform float uShut;
void main() {
  float r = length((gl_PointCoord - .5) * 2. * vShape.y), edge = 1. - r * r / (vShape.y * vShape.y); if (edge <= 0.) discard;
  float q = r / vShape.x, light = vLamp.a * (exp(-q * q * .9) + .028 * pow(1. + .35 * q * q, -1.15) * edge + .0022 * vShape.z / (1. + .02 * r * r)) * edge;
  gl_FragColor = vec4(mix(vLamp.rgb, vec3(1., .97, .93), smoothstep(2.5, 22., light) * .6) * min(light, 40.) * uShut, 1.);
}`;

/** life: they ride on the vehicles of life.js, whose uniforms come with them. */
export function createLampsMaterial(uniforms, life = false) {
  return new ShaderMaterial({ name: life ? 'airport-life-lamps' : 'airport-lamps', defines: life ? { LIFE: '' } : {}, uniforms: { ...uniforms, ...cloudVeil.uniforms, uHues: lampHues() }, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: AdditiveBlending });
}
