import { AddEquation, BufferAttribute, CustomBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, MaxEquation, Mesh, OneFactor, ShaderMaterial, ZeroFactor } from 'three';
import '../image/api.js';
import { WET_GROUND, WET_UNIFORMS } from '../light/wet-ground.js';
import { HUE, LAMP } from './lamps.js';
import { LAMP_LAW, lampHues } from './lamps-shader.js';

/**
 * What the lamps of an airfield do to the ground they stand on. Their light on it: a short bright wedge before each, seen
 * in any weather (pools, in the world). And in the wet their image: from under the lamp a streak runs toward the eye, the
 * light that a rough mirror throws back at each of its points, broken where water stands (mirrors, over the finished picture,
 * as the lamps are). LIGHT's mirror (light/wet.js) shows everything else in the same water.
 */
const STEPS = 7; // cuts of a streak along its length
const COMMON = /* glsl */ `
#include <fly_image>
${LAMP_LAW}
attribute float aFoot; // the ground under it
uniform vec2 uBendCenter, uPull; uniform float uBendK; uniform vec3 uEye;
vec4 onGround(vec2 at, float high, float pull) {
  vec4 w = modelMatrix * vec4(at.x, high + .02, at.y, 1.); float far = distance(w.xz, uBendCenter); w.y -= far * far * uBendK;
  vec4 p = projectionMatrix * viewMatrix * w; p.z += pull * p.z; return p;
}`;

const POOL_VERTEX = /* glsl */ `
${COMMON}
varying vec2 vOn; flat varying vec4 vHow, vFore, vBack;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); float ground; vec2 shines; vec3 at = lampPlace(aFoot, ground, shines); int hue = int(aHue.x + .5), kind = int(aAt.w + .5);
  float h = max(at.y - ground, .12), far = distance(at.xz, uEye.xz); bool wall = hue == ${HUE.flood}; if (kind == ${LAMP.beacon} || kind == ${LAMP.pulse} || h > 12. || far > (wall ? 900. : 420.)) return;
  if (dot(shines, shines) < .5) shines = vec2(1., 0.);
  vec3 fore, back; float a = lampSends(shines, vec3(shines.x, 0., shines.y), fore), b = lampSends(shines, vec3(-shines.x, 0., -shines.y), back); // before it and behind it
  if (max(a, b) < .5) return;
  float least = wall ? .5 : .25, long_ = min(pow(max(a, b) * h / least, .3333) , wall ? 22. : 14.), wide = wall ? long_ : min(long_, max(pow(max(a, b) * .012 * h / least, .3333), long_ * .45)); // m: where it has fallen to so many lux
  vOn = position.xy * vec2(long_, wide); vHow = vec4(h, kind == ${LAMP.all} ? 0. : aBeam.z, long_, wide); vFore = vec4(fore, a); vBack = vec4(back, b);
  gl_Position = onGround(at.xz + shines * vOn.x + vec2(-shines.y, shines.x) * vOn.y, ground, uPull.x * 1.7 + .0008);
}`;
const POOL_FRAGMENT = /* glsl */ `
#include <fly_image>
varying vec2 vOn; flat varying vec4 vHow, vFore, vBack; uniform vec4 uWeather;
void main() {
  float r2 = dot(vOn, vOn), lamp2 = r2 + vHow.x * vHow.x, facing = vOn.x / sqrt(r2 + 1e-4); vec2 edge = 1. - vOn * vOn / (vHow.zw * vHow.zw); if (min(edge.x, edge.y) <= 0.) discard;
  vec4 on = facing > 0. ? vFore : vBack; float beam = vHow.y < .01 ? 1. : mix(.012, 1., pow(abs(facing), vHow.y)), lux = on.w * beam * vHow.x / (lamp2 * sqrt(lamp2));
  float grain = .13 * mix(1., .45, uWeather.x); // what the ground gives back; wet stone keeps most of it
  gl_FragColor = vec4(on.rgb * min(lux * .011 * grain, 1.2) * edge.x * edge.y, 1.);
}`;

const MIRROR_VERTEX = /* glsl */ `
${COMMON}
uniform vec2 uSize; uniform float uMist;
varying vec4 vOn; varying vec2 vWorld; flat varying vec4 vLamp, vSee; flat varying vec2 vWay; varying vec2 vAcross;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); float ground; vec2 shines; vec3 at = lampPlace(aFoot, ground, shines); if (int(aAt.w + .5) == ${LAMP.beacon}) return;
  float h = max(at.y - ground, .05), H = max(uEye.y - ground, .6), D = distance(at.xz, uEye.xz); if (D < 4. || D > 2600.) return;
  vec2 way = (uEye.xz - at.xz) / D; vec3 colour; float cd = lampSends(shines, vec3(way.x, 0., way.y), colour); if (cd < .5) return;
  float px = 2. / (projectionMatrix[1][1] * uSize.y), seen = cd * exp(-D * uMist) * pow(mix(.05, 1., uDark), 1.55); // radians a pixel; candela, less in the haze and by day
  // As far toward the eye as the water's slopes reach, and as it is worth a glance.
  float s = .075, reach = D - min(D * .97, H / tan(min(1.4, 7. * s + h / D))), low = H / sqrt(H * H + D * D), far = sqrt(.159 / (s * s) * .8 / (4. * low) * seen / .2); reach = min(reach, max(far, h * 4.));
  if (reach * H / (D * max(D - reach, 1.)) < 1.5 * px) return;
  float x = max(.02, reach * position.y * position.y), q = max(D - x, 1.), wide = 3.4 * s * (h / x + H / q) / (1. / x + 1. / q) + 2. * px * length(vec2(q, H));
  vec2 on = at.xz + way * x + vec2(-way.y, way.x) * position.x * wide;
  vOn = vec4(x, position.x * wide, on); vWorld = (modelMatrix * vec4(on.x, 0., on.y, 1.)).xz; vLamp = vec4(colour, seen); vSee = vec4(h, H, D, px); vWay = way; vAcross = position.xy * vec2(1., position.y);
  gl_Position = onGround(on, ground, .02);
}`;
const MIRROR_FRAGMENT = /* glsl */ `
#include <fly_image>
${WET_GROUND}
varying vec4 vOn; varying vec2 vWorld; flat varying vec4 vLamp, vSee; flat varying vec2 vWay; varying vec2 vAcross; uniform float uShut; uniform sampler2D uEdge; uniform vec4 uBox, uField;
void main() {
  float paved = smoothstep(.3, -.3, texture2D(uEdge, (vOn.zw - uBox.xy) * uBox.zw).r - uField.y); if (paved < .01) discard;
  float x = max(vOn.x, .02), y = vOn.y, h = vSee.x, H = vSee.y, q = max(vSee.z - x, .5), eye = length(vec3(q, y, H)), px = vSee.w; vec2 side = vec2(-vWay.y, vWay.x), lamp = -vWay * x - side * y, to = vWay * q - side * y;
  // What a pixel covers is wider than the streak from a hundred metres on: as if the lamp were that large.
  float own = px * eye * (1. / x + 1. / q) / (h / x + H / q);
  float thrown = wetLamp(vec3(lamp.x, h, lamp.y), vec3(to.x, H, to.y), max(.06, 1.4 * own * length(vec3(x, y, h))), wetGround((vWorld + flyF.anchor.xy) / flyF.eye.w, px * eye * eye / H)), edge = 1. - vAcross.x * vAcross.x, end = 1. - pow(vAcross.y, 4.);
  gl_FragColor = vec4(vLamp.rgb * min(.06 * pow(vLamp.a * thrown, .65), 30.) * paved * edge * edge * end * uShut, 1.); // the eye's root again, a little steeper than that of the lamps: a streak has a middle
}`;

const strip = () => { // two corners a cut, x across -1..1, y along 0..1
  const p = new Float32Array((STEPS + 1) * 6), index = []; for (let i = 0; i <= STEPS; i++) { p.set([-1, i / STEPS, 0, 1, i / STEPS, 0], i * 6); if (i < STEPS) { const a = i * 2; index.push(a, a + 1, a + 3, a, a + 3, a + 2); } } return [p, index];
};
/** from: the lamps' own geometry (meshes.js), whose numbers are shared. foot: the ground under each, absent for lamps that ride. */
function shaped(from, names, position, index, foot) {
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(position, 3)); g.setIndex(index);
  for (const n of names) g.setAttribute(n, from.getAttribute(n)); if (foot) g.setAttribute('aFoot', foot);
  g.instanceCount = from.instanceCount; g.boundingSphere = from.boundingSphere; return g;
}
const LAMP_NAMES = ['aAt', 'aBeam', 'aHue'], RIDE_NAMES = [...LAMP_NAMES, 'iA', 'iB'];
/** [pools, mirrors] of a field's lamps. u: the field's uniforms and those of the lamps. */
export function lampGroundMeshes(lamps, foot, u) {
  const feet = foot && new InstancedBufferAttribute(foot, 1), names = foot ? LAMP_NAMES : RIDE_NAMES, defines = foot ? {} : { LIFE: '' }, own = { ...u, uHues: lampHues(), ...WET_UNIFORMS };
  const make = (name, geometry, vertexShader, fragmentShader, more) => Object.assign(new Mesh(geometry, new ShaderMaterial({ name: `airport-${foot ? '' : 'life-'}${name}`, defines, uniforms: own, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, ...more })), { frustumCulled: !!foot });
  return [
    make('lamp-pools', shaped(lamps, names, new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), [0, 1, 2, 0, 2, 3], feet), POOL_VERTEX, POOL_FRAGMENT, { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor }),
    make('lamp-mirrors', shaped(lamps, names, ...strip(), feet), MIRROR_VERTEX, MIRROR_FRAGMENT, { blending: CustomBlending, blendEquation: MaxEquation, blendEquationAlpha: AddEquation, blendSrc: OneFactor, blendDst: OneFactor }), // the brightest wins: each is the eye's root of its light, and roots do not add
  ];
}
