import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector4 } from 'three';
import { CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { EARTH_UNIFORMS } from '../../earth-surface-material.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { cloudVeil } from '../image/api.js';
import { AIR_GLSL } from '../landmarks/air.js';
import { LAYER, SEA_UNIFORMS } from '../land/sea-field.js';
import { swellGlsl } from './bed-glsl.js';

/**
 * What the wind tears off a wave that breaks. Every square of 25.6 m round the
 * eye owns a few puffs; whether a crest goes over just now is asked of the same
 * bed the sea is drawn from, in the vertex shader, so nothing is kept and
 * nothing is sent. A puff is born on the crest, thrown up, carried off by the
 * wind and gone after three seconds. One draw.
 */
export const REACH_M = 1400;
const CELL = 4096 / 160, SIDE = 96, EACH = 2; // squares a side of the field that follows the eye, puffs a square

const VERTEX = /* glsl */ `
precision highp sampler2DArray;
#include <common>
#include <fly_image>
${AIR_GLSL}${cloudVeil.glsl}
uniform float uBendK; uniform vec2 uBendCenter; uniform vec4 uSeaWind; uniform vec3 uEarthPattern; uniform vec2 uEarthMaterialPhase; uniform sampler2DArray uSeaField;
${swellGlsl(LAYER.noise)}
attribute vec3 aCell; // its square, which puff of it
varying vec4 vP; varying vec3 vTo, vAir, vThrough; varying float vShow;
float dice(vec3 q) { uvec3 u = uvec3(q) * uvec3(1597334677u, 3812015801u, 2798796415u); uint n = (u.x ^ u.y ^ u.z) * 1597334677u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; return float(n & 65535u) / 65535.; }
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vShow = 0.; vP = vec4(0.); vTo = vAir = vThrough = vec3(0.);
  float k = max(1., uEarthPattern.z); vec2 eye = cameraPosition.xz / k + uEarthMaterialPhase, id = aCell.xy + ${SIDE}. * floor((eye / ${CELL.toFixed(1)} - aCell.xy) / ${SIDE}. + .5), own = mod(id, 160.);
  float a = dice(vec3(own, aCell.z)), b = dice(vec3(own, aCell.z + 7.)), c = dice(vec3(own, aCell.z + 13.));
  vec2 m = (id + vec2(a, b)) * ${CELL.toFixed(1)}, p = (m - uEarthMaterialPhase) * k; float far_ = distance(p, cameraPosition.xz) / k; if (far_ > ${REACH_M.toFixed(1)}) return;
  bedRead(p); Swell w = swellAt(p, m); if (w.H < .7 || w.broke < .05) return;
  // It leaves where the crest goes over, not where the white water has long been running.
  float life = 1.9 + 2.2 * c, age = w.f * bedSea.z - .25 * b, fresh = smoothstep(1.02, 1.25, w.u) * (1. - smoothstep(.35, .95, bedWave.w)); if (age <= 0. || age > life || fresh < .02) return;
  vec2 wind = uSeaWind.xy * uSeaWind.z; float against = clamp(-dot(uSeaWind.xy, w.way), 0., 1.), old = age / life, H = w.H;
  vec2 off = wind * .62 * (age - .8 * (1. - exp(-age / .8))) + w.way * w.c * .55 * (1. - exp(-age / .5)); float up = H * (.75 + (.55 + .9 * against + .5 * a) * (1. - exp(-age / .45))) - .55 * age * age * (.35 + .4 * b);
  float r = H * (.45 + .4 * c) + (1.5 + .16 * uSeaWind.z) * age; if (up < -r) return;
  vec4 at = vec4(p.x + off.x * k, max(up, .15 * r), p.y + off.y * k, 1.); at = modelMatrix * at; vec3 to_ = (cameraPosition - at.xyz) / vec3(k, 1., k); float d = length(to_); to_ /= max(d, 1.);
  vec3 side = normalize(cross(vec3(0., 1., 0.), to_)), over = cross(to_, side); at.xyz += (side * position.x * (1. + .35 * old) + over * position.y * .8) * r * vec3(k, 1., k);
  float bent = distance(at.xz, uBendCenter); at.y -= bent * bent * uBendK; vec4 view = viewMatrix * at; vec4 clip = projectionMatrix * view;
  vShow = fresh * smoothstep(.7, 1.7, H) * smoothstep(0., .22, age) * (1. - old) * (1. - old) * smoothstep(${REACH_M.toFixed(1)}, ${(REACH_M * 0.6).toFixed(1)}, far_) * smoothstep(3., 14., d); vShow *= flyVeil(clip, d); if (vShow < .004) return;
  gl_Position = clip; vP = vec4(position.xy, a * 37. + b * 11., old); vTo = to_; lmAir(-to_, d, vAir, vThrough);
}`;

const FRAGMENT = /* glsl */ `
precision highp sampler2DArray;
#include <common>
#include <fly_image>
uniform sampler2DArray uSeaField; uniform vec3 uCinemaKey, uCinemaKeyColor;
varying vec4 vP; varying vec3 vTo, vAir, vThrough; varying float vShow;
void main() {
  vec2 q = vP.xy; float r2 = dot(q, q); if (r2 > 1.) discard;
  vec4 n = texture(uSeaField, vec3(q * .045 + vP.z, ${LAYER.noise}.)), f = texture(uSeaField, vec3(q.yx * .14 + vP.z * 1.7, ${LAYER.noise}.));
  float body = clamp((1. - r2) * 1.25 + .9 * n.a + .45 * f.a - .30 - .55 * vP.w, 0., 1.), cover = body * body * (3. - 2. * body) * vShow; if (cover < .004) discard;
#ifdef FLY_IMAGE
  vec3 sun = flyF.sunE.rgb, sky = flyF.amb[0].rgb, ground = flyF.amb[1].rgb;
#else
  vec3 sun = uCinemaKeyColor, sky = vec3(.6, .8, 1.2), ground = sky * .4;
#endif
  float c = -dot(vTo, uCinemaKey), against = max(c, 0.); against *= against; against *= against;
  vec3 light = sun * (.42 + .20 * q.y + 1.9 * against * (1. - .6 * body)) + mix(ground, sky, .62 + .25 * q.y);
  // With the sun behind the eye each cloud of drops holds its piece of the bow, 42 degrees round the point opposite the sun.
  float bow = degrees(acos(clamp(-c, -1., 1.))); vec3 off_ = (vec3(42.2, 41.4, 40.5) - bow) / vec3(.55, .55, .60), ring = exp(-.5 * off_ * off_);
  gl_FragColor = vec4((vec3(.88, .90, .92) * light + sun * ring * .55) * RECIPROCAL_PI * vThrough + vAir, .80 * cover);
}`;

export class Spindrift {
  constructor() {
    const g = new InstancedBufferGeometry(), cells = new Float32Array(SIDE * SIDE * EACH * 3); let o = 0; for (let e = 0; e < EACH; e++) for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) { cells[o++] = x; cells[o++] = y; cells[o++] = e; }
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aCell', new InstancedBufferAttribute(cells, 3)); g.instanceCount = SIDE * SIDE * EACH;
    this.uniforms = { ...CINEMA_UNIFORMS, ...cloudVeil.uniforms, ...SEA_UNIFORMS, ...shareBendUniforms({}), uEarthPattern: EARTH_UNIFORMS.uEarthPattern, uEarthMaterialPhase: EARTH_UNIFORMS.uEarthMaterialPhase, uSkyLight: { value: new Vector4() } };
    this.mesh = new Mesh(g, new ShaderMaterial({ name: 'sea-spindrift', uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false }));
    this.mesh.name = 'sea-spindrift'; this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  /** Only over a coast with surf on it, and not from high up. */
  update({ high }) { this.mesh.visible = high < 1500 && !!SEA_UNIFORMS.uSeaField.value && SEA_UNIFORMS.uSeaBedAt.value[0].w > 0; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
