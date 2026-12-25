import { BufferAttribute, DoubleSide, InstancedBufferGeometry, ShaderMaterial, Vector3, Vector4 } from 'three';
import { CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { cloudVeil } from '../image/api.js';
import '../image/chunk.js';
import { AIR_GLSL } from '../landmarks/air.js';
import { HOUSE_VERTEX } from './house-shader.js';

/**
 * Wood smoke from chimneys in the cold months. A home's own row says where its
 * chimney stands and whether there is a fire; a thin blue veil climbs from it,
 * bends over with the wind, spreads and is gone behind the next roof. After
 * ../land/steam.js, whose towers breathe a hundred times as much. One draw.
 */
const LONG = 12, REACH_M = 1500;

const VERTEX = /* glsl */ `
#include <common>
#include <fly_image>
${AIR_GLSL}${cloudVeil.glsl}
uniform vec2 uBendCenter; uniform float uBendK;
attribute float aHome;
${HOUSE_VERTEX}
uniform vec4 uSmoke; // wind to x and z near the ground (m/s), seconds, share of fires that burn
varying vec4 vS; varying vec3 vSide, vTo, vAir, vThrough; varying vec2 vShow; // vS: across, seconds old, left at, half as wide
vec3 way(float t, float dice) {
  vec2 wind = uSmoke.xy; float u = max(length(wind), .5), off = (.05 + .035 * u) * t * sin(.50 * t - .42 * uSmoke.z + 40. * dice);
  return vec3(wind.x * t - wind.y / u * off, 1.1 * (1. - exp(-1.6 * t)) + 1.7 * pow(u, -.33) * pow(t, .67), wind.y * t + wind.x / u * off);
}
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vS = vec4(0.); vSide = vTo = vAir = vThrough = vec3(0.); vShow = vec2(0.);
  if (!hmRead(int(aHome + .5)) || hmDist > ${REACH_M}. || hmRise < .9 || fract(hmSeed * 47.) > uSmoke.w) return;
  vec3 half_, mid; float foot, top; if (!hmStack(half_, mid, foot, top)) return; float dice = fract(hmSeed * 91.);
  float wind = length(uSmoke.xy), age = position.y * position.y * clamp(30. / max(wind, .1), 7., 22.) * mix(.7, 1.15, dice); vec3 p = way(age, dice), along = normalize(way(age + .4, dice) - p);
  vec3 at = hmRoot + vec3((mid.x * hmFront.y + mid.z * hmFront.x + p.x) * uHomeK, top + p.y, (-mid.x * hmFront.x + mid.z * hmFront.y + p.z) * uHomeK);
  float d = distance(at.xz, uBendCenter); at.y -= d * d * uBendK; vTo = vec3((uHomeEye.x - at.x) / uHomeK, uHomeEye.y - at.y, (uHomeEye.z - at.z) / uHomeK); float far_ = length(vTo); vTo /= max(far_, 1.);
  vSide = cross(along, vTo); float flat_ = length(vSide); vSide /= max(flat_, .02); float r = max(.15 + (.10 * wind + .13) * age, far_ * .0009);
  at += vSide * position.x * r * vec3(uHomeK, 1., uHomeK);
  vS = vec4(position.x, age, uSmoke.z - age, r); vShow = vec2((1. - smoothstep(.6, 1., far_ / ${REACH_M}.)) * smoothstep(0., .02, position.y + .004) * pow(1. - position.y, 1.3) / (1. + .09 * age * (1. + wind)) * smoothstep(.0, .25, flat_), dice);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); vShow.x *= flyVeil(gl_Position, far_); lmAir(-vTo, far_, vAir, vThrough);
  if (vShow.x <= 0.) gl_Position = vec4(2., 2., 2., 1.);
}`;
const FRAGMENT = /* glsl */ `
#include <common>
#include <fly_image>
uniform vec3 uCinemaKey, uCinemaKeyColor, uGlow; uniform vec4 uSmoke;
varying vec4 vS; varying vec3 vSide, vTo, vAir, vThrough; varying vec2 vShow;
float sh(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float sn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(sh(i), sh(i + vec2(1., 0.)), f.x), mix(sh(i + vec2(0., 1.)), sh(i + 1.), f.x), f.y); }
void main() {
  // Puffs keep their shape while they are carried on; only the edge frays.
  float x = vS.x, speed = max(length(uSmoke.xy), .8); vec2 at = vec2(x * vS.w + 31. * vShow.y, vS.z * speed); float n = .62 * sn(at * vec2(1.3, .55)) + .38 * sn(at * vec2(3.1, 1.6) + 7.), old = clamp(vS.y / 14., 0., 1.);
  float body = smoothstep(.0, mix(.75, 1.25, old), 1. - x * x + 1.1 * (n - .5) - .12), cover = body * mix(.35, 1., n) * vShow.x; if (cover < .004) discard;
  vec3 out_ = normalize(vSide * x + vTo * sqrt(max(0., 1. - x * x)) + vec3(0., .4 * (n - .5), 0.));
#ifdef FLY_IMAGE
  vec3 sun = flyF.sunE.rgb, sky = flyF.amb[0].rgb, ground = flyF.amb[1].rgb;
#else
  vec3 sun = uCinemaKeyColor, sky = vec3(.6, .8, 1.2), ground = sky * .4;
#endif
  // Fine smoke throws back blue and lets the low sun through golden.
  float toward = .5 + .5 * dot(out_, uCinemaKey), against = max(0., -dot(vTo, uCinemaKey)); against *= against; against *= against;
  vec3 light = sun * (vec3(.92, .97, 1.06) * (.18 + .55 * toward * toward) + vec3(1.2, .95, .66) * 1.6 * against * (1. - .7 * body)) + mix(ground, sky, .5 + .4 * out_.y) + uGlow * smoothstep(12., 0., vS.y) * (.7 - .3 * out_.y);
  gl_FragColor = vec4(vec3(.60, .65, .72) * RECIPROCAL_PI * light * vThrough + vAir, .55 * cover);
}`;

export function createSmoke(uniforms) {
  const g = new InstancedBufferGeometry(), at = [], index = [], shared = { ...CINEMA_UNIFORMS, ...cloudVeil.uniforms, ...uniforms, uSmoke: { value: new Vector4(1, 0.4, 0, 0) }, uGlow: { value: new Vector3() }, uHomeBand: { value: new Vector4(0, REACH_M, 1e6, 2e6) } }; shareBendUniforms(shared);
  for (let i = 0; i <= LONG; i++) { at.push(-1, i / LONG, 0, 1, i / LONG, 0); if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
  g.setIndex(index); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.instanceCount = 0;
  return { geometry: g, uniforms: shared, material: new ShaderMaterial({ name: 'homes-smoke', uniforms: shared, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide }) };
}
