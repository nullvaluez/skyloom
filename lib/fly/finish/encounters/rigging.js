import { CustomBlending, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, OneFactor, ShaderMaterial, Vector4, ZeroFactor } from 'three';
import '../image/chunk.js';
import { CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { STRING_GLSL } from '../homes/lights.js';
import { cloudVeil, toNative } from '../image/api.js';
import { AIR_GLSL } from '../landmarks/air.js';

/**
 * Strings of light on the boats of the parade: bow to mast to stern, along the rails, a star at the mast head; the bulbs, colours and distances are those
 * of the homes (homes/lights.js). Drawn once on the boats and once more on the water below them, broken by the waves. Two draws for all boats.
 */
/** In a boat, metres, x to the bow, z to starboard: from, to, how far it hangs through, which of the boat's three kinds of bulbs. */
const STRINGS = [], add = (...row) => STRINGS.push(row);
for (const s of [-1, 1]) {
  add([-13.6, 3, 3.1 * s], [-1.85, 12.35, 0], 1.24, 0); add([-1.85, 12.35, 0], [14.6, 4, 0.65 * s], 1.44, 1);
  add([-12.9, 2.94, 3.25 * s], [-6, 3.01, 3.98 * s], 0.34, 2); add([-6, 3.01, 3.98 * s], [1, 3.15, 4 * s], 0.39, 2); add([1, 3.15, 4 * s], [8, 3.31, 3.85 * s], 0.3, 2); add([8, 3.31, 3.85 * s], [14.6, 4, 0.65 * s], 0.38, 2); add([-3.26, 7.23, 3 * s], [5.25, 7.23, 3 * s], 0, 0);
}
for (let j = 0; j < 5; j++) { const p = (k) => [Math.sin((k * 2 * Math.PI) / 5) * 1.18 - 1.85, 13.56 + Math.cos((k * 2 * Math.PI) / 5) * 1.18, 0]; add(p(j), p(j + 2), 0, 3); }
/** Bulbs of each boat (BULBS in homes/house-shader.js): stays aft, stays forward, rails, star. */
const DRESS = [[6, 0, 2, 12], [3, 4, 5, 4], [1, 1, 0, 0]];
export const BOATS = DRESS.length;

const VERTEX = (mirror) => `
#include <common>
#include <fly_image>
${AIR_GLSL}${cloudVeil.glsl}
attribute vec3 aAlong; attribute vec4 aBulb; attribute float aBoat; uniform mat4 uBoats[${BOATS}]; uniform vec4 uShow; uniform float uLevel;
varying vec4 vAt; varying vec3 vSet; varying float vGlow; varying vec2 vWater;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vAt = vec4(0.); vSet = vec3(0.); vGlow = 0.; vWater = vec2(0.); mat4 boat = uBoats[int(aBoat + .5)]; if (uShow.z < .002 || boat[3][3] < .5) return;
  float k = uShow.y; vec4 world = modelMatrix * boat * vec4(position, 1.); vec3 along = mat3(boat) * aAlong, to = (cameraPosition - world.xyz) / vec3(k, 1., k); float d = length(to), px = 2. / (projectionMatrix[1][1] * uShow.x) * d, wide = max(.18, px * 1.1), glow = 1.;
${mirror ? `
  float base = (modelMatrix * vec4(0., uLevel, 0., 1.)).y, h = world.y - base, high = cameraPosition.y - base; if (h < .1 || high < 1.) return; // where a mirror would show it
  world.xyz = mix(world.xyz, vec3(cameraPosition.x, base, cameraPosition.z), h / (h + high)); world.y = base; to = (cameraPosition - world.xyz) / vec3(k, 1., k); d = length(to); float slant = to.y / d; glow = (.03 + .97 * pow(max(1. - slant, 0.), 5.)) * .6; wide *= 2.2; along.y *= .2; world.xyz += to / d * vec3(k, 1., k) * (1.2 + .006 * d); vWater = world.xz / k;` : ''}
  vec3 side = cross(along, to); side /= max(length(side), 1e-3); world.xyz += side * aBulb.y * wide * vec3(k, 1., k); vec4 view = viewMatrix * world; gl_Position = projectionMatrix * view;
  vec3 air, through; lmAir(normalize(-to), d, air, through); vGlow = uShow.z * through.g * flyVeil(gl_Position, d) * glow; vAt = vec4(aBulb.x, aBulb.y, wide, px); vSet = vec3(aBulb.z, aBulb.w, aBoat);
}`;
const FRAGMENT = (mirror) => `uniform vec4 uHomeNight; varying vec4 vAt; varying vec3 vSet; varying float vGlow; varying vec2 vWater;
${STRING_GLSL}
void main() {
  if (vGlow < .002) discard; int boat = int(vSet.z + .5), kind = int(vSet.x + .5); vec4 dress = boat == 0 ? vec4(${DRESS[0].map((v) => `${v}.`)}) : boat == 1 ? vec4(${DRESS[1].map((v) => `${v}.`)}) : vec4(${DRESS[2].map((v) => `${v}.`)}); float set = kind == 0 ? dress.x : kind == 1 ? dress.y : kind == 2 ? dress.z : dress.w;
  ${mirror ? 'float w = max(fwidth(vWater.x) + fwidth(vWater.y), 1e-3), broken = 1.; for (int o = 0; o < 2; o++) { float s = o == 0 ? 1.3 : 4.; vec2 q = vWater / s + vec2(uHomeNight.w * .4, -uHomeNight.w * .25) + float(o) * 9., i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); float n = mix(mix(lh2(i), lh2(i + vec2(1., 0.)), f.x), mix(lh2(i + vec2(0., 1.)), lh2(i + 1.), f.x), f.y); broken *= mix(1., .15 + 2.6 * n * n, 1. - smoothstep(.2, .6, w / s)); }\n  vec3 c = runs(set, vAt.x, vAt.w, vSet.y) * .34 / vAt.z * exp(-2.2 * vAt.y * vAt.y) * broken;' : 'vec3 c = hmString(set, vAt.x, vAt.y, vAt.z, vAt.w, vSet.y, .27);'}
  gl_FragColor = vec4(c * vGlow, 0.);
}`;

export class Rigging {
  /** parent: a group that stands still. */
  constructor(parent) {
    const at = [], along = [], bulb = [], index = []; STRINGS.forEach(([a, b, sag, kind], s) => {
      const long = Math.hypot(...a.map((v, i) => b[i] - v)), base = at.length / 3; for (let i = 0; i <= 16; i++) { const t = i / 16; for (const side of [-1, 1]) { at.push(...a.map((v, n) => v + (b[n] - v) * t - (n === 1 ? 4 * sag * t * (1 - t) : 0))); along.push(...a.map((v, n) => b[n] - v - (n === 1 ? 4 * sag * (1 - 2 * t) : 0))); bulb.push(t * long, side, kind, (s * 7) % 41); } if (i) { const o = base + i * 2; index.push(o - 2, o - 1, o, o, o - 1, o + 1); } } });
    const g = (this.geometry = new InstancedBufferGeometry()); for (const [name, list, n] of [['position', at, 3], ['aAlong', along, 3], ['aBulb', bulb, 4]]) g.setAttribute(name, new Float32BufferAttribute(list, n)); g.setIndex(index); g.setAttribute('aBoat', new InstancedBufferAttribute(new Float32Array([0, 1, 2]), 1)); g.instanceCount = BOATS;
    this.boats = Array.from({ length: BOATS }, () => new Matrix4()); this.uniforms = { ...CINEMA_UNIFORMS, ...cloudVeil.uniforms, uBoats: { value: this.boats }, uShow: { value: new Vector4(1440, 1, 0, 0) }, uLevel: { value: 0 }, uHomeNight: { value: new Vector4(1, 0, 0, 0) } };
    const made = (name, mirror) => { const m = Object.assign(new Mesh(g, new ShaderMaterial({ name, uniforms: this.uniforms, vertexShader: VERTEX(mirror), fragmentShader: FRAGMENT(mirror), transparent: true, depthWrite: false, side: 2, forceSinglePass: true, toneMapped: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor })), { name, frustumCulled: false, visible: false, matrixAutoUpdate: false }); parent.add(m); return m; };
    this.meshes = [made('encounter-rigging-water', true), made('encounter-rigging', false)]; this.release = this.meshes.map((m) => toNative(m));
  }
  /** boats: matrices in the parent's space; level: of the drawn water; drop: how far the bent world lies under the plain one there; shines: 0 and more; seconds: for the glimmer. Null: nothing. */
  update(boats, { rows, k, level, drop = 0, shines, seconds } = {}) {
    const on = !!boats && shines > 0.002; for (const m of this.meshes) m.visible = on; if (!on) return; const [x, z] = [boats[0].elements[12], boats[0].elements[14]]; // the card keeps seven digits: it is told places beside the first boat, not on the map
    this.boats.forEach((m, i) => { if (!boats[i]) { m.elements.fill(0); return; } const e = m.copy(boats[i]).elements; e[12] -= x; e[13] -= drop; e[14] -= z; }); for (const m of this.meshes) { m.matrix.makeTranslation(x, 0, z); m.matrixWorldNeedsUpdate = true; }
    this.uniforms.uShow.value.set(rows, k, shines, 0); this.uniforms.uLevel.value = level; this.uniforms.uHomeNight.value.set(1, 0, 0, seconds % 3600);
  }
  dispose() { for (const off of this.release) off(); for (const m of this.meshes) { m.removeFromParent(); m.material.dispose(); } this.geometry.dispose(); }
}
