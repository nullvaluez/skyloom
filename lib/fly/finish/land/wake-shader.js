import { CINEMA_GLSL } from '../../cinema-sky.js';
import { FLEET } from './fleet.js';
import { LAYER } from './sea-field.js';
import { waterDecl } from './water-shader.js';

/**
 * A wake is the same water once more, shaded by the same function with the
 * ship's own waves added to its slopes and its foam to the white: at its edges
 * it is the sea again, so it needs no blend of colours.
 */
export const WAKE = {
  vertexShader: /* glsl */ `
attribute vec4 aPoint; attribute vec4 aRow; // a place it passed (x z), how far it had sailed, open water beside it; course there x z, side -1 0 1, vessel; row 0 is the bow, 1 the middle
attribute float aFirst;
uniform vec2 uBendCenter; uniform float uBendK, uScale; uniform vec4 uHead[${FLEET}], uShip[${FLEET}], uWay[${FLEET}]; // x z sailed there; speed beam length wake; course x z, height
varying vec4 vWake, vShip; varying vec2 vCourse, vAt; varying float vWater;
void main() {
  int i = int(aRow.w); vec4 h = uHead[i], w = uWay[i]; vShip = uShip[i]; vWater = w.z;
  vec2 at = aPoint.xy, way = aRow.xy; float s = aPoint.z, room = aPoint.w;
  if (aFirst > .5) { float ahead = aFirst > 1.5 ? .5 * vShip.z : 0.; at = h.xy + w.xy * ahead * uScale; way = w.xy; s = h.z + ahead; room = 999.; }
  float behind = h.z - s, side = aRow.z * (.46 * (behind + vShip.z * .5) + 1.6 * vShip.y + 10.);
  vWake = vec4(behind - vShip.z * .5, side, h.w, room); vCourse = way;
  vec4 p = modelMatrix * vec4(at.x - way.y * side * uScale, vWater + .4, at.y + way.x * side * uScale, 1.); vAt = p.xz;
  float d = distance(p.xz, uBendCenter); p.y -= d * d * uBendK; gl_Position = projectionMatrix * viewMatrix * p;
}`,
  fragmentShader: /* glsl */ `
precision highp sampler2DArray;
uniform vec3 uEarthPattern; uniform vec2 uEarthMaterialPhase; uniform float uNight;
varying vec4 vWake, vShip; varying vec2 vCourse, vAt; varying float vWater;
${CINEMA_GLSL}
${waterDecl('')}
void main() {
  float s = vWake.x, a = abs(vWake.y), U = vShip.x, beam = vShip.y, bow = s + vShip.z, there = vWake.z, k = max(1., uEarthPattern.z);
  vec2 at = vAt / k + uEarthMaterialPhase, dx = dFdx(at), dy = dFdy(at), ahead = normalize(vCourse), side = vec2(-ahead.y, ahead.x) * sign(vWake.y);
  if (bow < 0. || there <= 0.) discard;
  // Kelvin's waves: they stand still beside the ship, highest along two arms 19.5 degrees off its course.
  float k0 = 9.81 / (U * U), arm = .3536 * bow + beam * .35, wide = .15 * pow(bow * 39.5 / (k0 * k0) , .3333) + .35 * beam, steep = .02 + .115 * smoothstep(1.5, 11., U), fade = 1. / (1. + bow / (12. * U)) * smoothstep(.95, .45, bow / (vShip.w + vShip.z));
  float pixel = max(length(dx), length(dy)), kc = 1.5 * k0, phase = kc * (-.8165 * bow + .5774 * a), seen = 1. - smoothstep(.25, .8, pixel * kc / 3.14);
  float e = (a - arm) / wide; float ragged = .55 + .75 * smoothstep(-.5, .6, textureLod(uSeaField, vec3(at / 210., 3.), 0.).a); fade *= ragged;
  vec2 push = -steep * sin(phase) * exp(-e * e) * fade * seen * (.8165 * ahead + .5774 * side) * 1.6;
  float k2 = min(6.2 * k0, 2.4), p2 = k2 * (-.40 * bow + .9165 * a), e2 = (a - .20 * bow - beam * .4) / (.10 * bow + beam * .5); push += -.7 * steep * sin(p2) * exp(-e2 * e2) * fade * (1. - smoothstep(.25, .8, pixel * k2 / 3.14)) * (.4 * ahead + .9165 * side);
  // The churned water behind the screw, and what the bow throws up along the hull.
  vec2 q = vec2(dot(at, ahead), dot(at, side)); vec4 n = textureGrad(uSeaField, vec3(at / 46., ${LAYER.noise}.), dx / 46., dy / 46.), m = textureGrad(uSeaField, vec3(at / 13., ${LAYER.noise}.), dx / 13., dy / 13.);
  float grown = sqrt(max(s, 0.) * beam) * .16, strip = beam * .40 + grown + (beam * .12 + grown * .5) * n.a, inside_ = (1. - smoothstep(strip * .45, strip * 1.15, a)) * smoothstep(-2., 3., s), life = U * 15.;
  float churn = inside_ * (.95 * exp(-s / (life * .32)) + .52 * exp(-s / life));
  float edge = inside_ * smoothstep(strip * .35, strip * .7, a) * .22 * exp(-s / life);
  float off = (a - beam * .5 * smoothstep(-.02, .22, bow / vShip.z) - .06 * bow) / (.7 + .035 * bow), hull = exp(-off * off) * exp(-bow / (U * 9.)) * smoothstep(3., 8., U + 1.) * .9;
  float crest = exp(-e * e * 1.6) * smoothstep(.55, 1., cos(phase)) * fade * smoothstep(5., 12., U) * .5;
  float lace = mix(.62, mix(n.b, m.b, .55), 1. - smoothstep(.4, 2.5, pixel)), foam = clamp((churn + edge) * (.45 + .9 * lace) + (hull + crest) * (.35 + .8 * lace), 0., 1.);
  foam = smoothstep(.06, .85, foam) * .92;
  seaPush = push * there; seaFoam = foam * there; float track = inside_ * exp(-s / (life * 2.4)) * (.7 + .5 * n.r) * smoothstep(1., .7, s / vShip.w); seaCalm = 1. - .55 * clamp(track, 0., 1.) * there;
  float weight = clamp(max(max(foam * 6., length(push) * 90.), track * 3.), 0., 1.) * there * smoothstep(0., 45., vWake.w); if (weight < .01) discard;
  seaDx = dx; seaDy = dy;
  vec3 c = landSea(vAt, vWater, at, dx, dy, k, 1e3, 1e3, uNight, 1.);
  gl_FragColor = vec4(c, weight);
}`,
};
