import { BufferAttribute, CustomBlending, DataTexture, DoubleSide, DynamicDrawUsage, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, NearestFilter, OneFactor, RGBAFormat, ShaderMaterial, ZeroFactor } from 'three';
import '../image/chunk.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { fetchAgain } from '../fetch-again.js';
import { BULBS, TILES } from './house-shader.js';
import { WRAP_WORDS } from './wrap-kinds.js';

/**
 * Trees wound with small lights: the maple before the house, those round the
 * square and along the paths of a zoo, the tall spruce. The bulbs hang on the branches NATURE draws
 * (art/finish/homes/bulbs.mjs took them from its models), so by night one sees
 * the tree itself. Farther off fewer and larger ones carry the same light.
 * One draw, at night only.
 */
/** The numbers of a tree (props.js): slot + place east in the tile, place south, its row of bulbs + 8 * which part of the row, heading; crown radius and height (m), colours, dice. */
const ROW = 768, PART = 256;

const VERTEX = /* glsl */ `
#include <common>
#include <fly_image>
uniform vec2 uBendCenter; uniform float uBendK;
uniform vec4 uHomeTile[${TILES}]; uniform vec3 uHomeEye; uniform vec4 uHomeNight; uniform float uHomeK; uniform sampler2D uBulbs;
attribute vec4 aWrap, aTree; // slot + east, south, row + 8 * part, heading; radius, height, colours, dice
${GROUND_GLSL}
${BULBS}
float lh(float n) { return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
varying vec2 vAt; varying vec3 vLight;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vAt = position.yz; vLight = vec3(0.);
  float slot = floor(aWrap.x); vec4 T = uHomeTile[min(${TILES - 1}, int(slot))]; if (T.w <= 0.) return;
  vec2 p = T.xy + vec2(aWrap.x - slot, aWrap.y) * T.z; float flat_ = distance(p, uHomeEye.xz); if (flat_ > 3100. * uHomeK) return;
  int row = int(aWrap.z) & 7, part = int(aWrap.z) >> 3; float i = position.x, away = length(vec2(flat_ / uHomeK, 60.)), share = clamp(95. / away, .10, 1.); if (i >= share * ${PART}.) return;
  if (i < -.5) { // the light under the tree
    if (part > 0 || away > 1100.) return; bool tall = aTree.y > 10.; vec2 g = p + vAt * aTree.x * (tall ? 3.4 : 1.7) * uHomeK; float h = wfHeight(g, flat_); if (h < -9e3) return; vec3 to = vec3((uHomeEye.x - g.x) / uHomeK, uHomeEye.y - h, (uHomeEye.z - g.y) / uHomeK); float d = distance(p, uBendCenter), far = length(to);
    vLight = mean(aTree.z) * (tall ? vec3(.60, .54, .42) : vec3(.32, .30, .20)) * (1. - smoothstep(700., 1100., away)) * uHomeNight.x * T.w; vAt *= .82; to *= (.5 + .004 * far) / far; gl_Position = projectionMatrix * viewMatrix * vec4(g.x + to.x * uHomeK, h - d * d * uBendK + to.y, g.y + to.z * uHomeK, 1.); return;
  }
  float y = wfHeight(p, flat_); if (y < -9e3) return;
  bool star = i < .5 && part == 0 && row == 3 && aTree.y > 10.; // on the tall one
  vec4 b = texelFetch(uBulbs, ivec2(part * ${PART} + int(i + .5), row), 0); vec3 q = star ? vec3(0., aTree.y * 1.01 + .35, 0.) : b.xyz * vec3(aTree.x, aTree.y, aTree.x);
  float turn = aWrap.w, c = cos(turn), s = sin(turn), d1 = distance(p, uBendCenter); // the model stands a hand deep in the ground: tree-material.js
  vec3 at = vec3(p.x + (q.x * c + q.z * s) * uHomeK, y - .25 + q.y - d1 * d1 * uBendK, p.y + (q.z * c - q.x * s) * uHomeK), eye = vec3((uHomeEye.x - at.x) / uHomeK, uHomeEye.y - at.y, (uHomeEye.z - at.z) / uHomeK); float far = length(eye); eye /= far;
  float px = flyPx(far) / flyRenderPx(), r = max(star ? .34 : .042, .80 * px), quad = r * 2.4; vec3 right = normalize(cross(vec3(0., 1., 0.), eye)), up = cross(eye, right);
  at += vec3((right.x * vAt.x + up.x * vAt.y) * uHomeK, right.y * vAt.x + up.y * vAt.y, (right.z * vAt.x + up.z * vAt.y) * uHomeK) * quad + vec3(eye.x * uHomeK, eye.y, eye.z * uHomeK) * (.04 + .5 * px);
  float own = lh(b.w * 91. + aTree.w), slow = .88 + .12 * sin(uHomeNight.w * (.7 + own) + own * 40.); // they breathe, no more
  vLight = bulb(aTree.z, fract(b.w * 7. + aTree.w)) * 15. * pow(.042 / r, 1.75) / share * mix(.7, 1.3, own) * slow * (1. - smoothstep(2300., 3000., away)) * uHomeNight.x * T.w;
  if (star) vLight = vec3(1., .80, .42) * 7. * pow(.34 / r, 1.5) * uHomeNight.x * T.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`;
const FRAGMENT = /* glsl */ `varying vec2 vAt; varying vec3 vLight;
void main() { float r2 = dot(vAt, vAt); if (r2 > 1.) discard; gl_FragColor = vec4(vLight * (exp(-r2 * 9.) + .05 * (1. - r2)), 0.); }`;

export function createWraps(uniforms) {
  const g = new InstancedBufferGeometry(), pos = new Float32Array(PART * 12), index = new Uint16Array(PART * 6), table = new DataTexture(new Float32Array(ROW * 4 * 4), ROW, 4, RGBAFormat, FloatType), shared = { ...uniforms, uBulbs: { value: table } }; shareBendUniforms(shared);
  for (let i = 0; i < PART; i++) { [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y], c) => pos.set([i - 1, x, y], (i * 4 + c) * 3)); index.set([0, 1, 2, 0, 2, 3].map((q) => q + i * 4), i * 6); }
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setIndex(new BufferAttribute(index, 1)); g.instanceCount = 0; table.minFilter = table.magFilter = NearestFilter;
  let here = false, gone = false;
  fetchAgain('/finish/homes/bulbs.bin', 'arrayBuffer').then((b) => { if (gone) return; const from = new Int16Array(b), to = table.image.data; for (let i = 0; i < to.length; i++) to[i] = (from[i] / 32767) * ((i & 3) === 3 ? 1 : 1.3); table.needsUpdate = true; here = true; }).catch(() => {});
  const material = new ShaderMaterial({ name: 'homes-wraps', uniforms: shared, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
  const write = (tiles) => {
    const n = tiles.reduce((s, t) => s + (t.wraps?.length ?? 0), 0) / WRAP_WORDS;
    if (!g.attributes.aWrap || g.attributes.aWrap.count < n) { g.dispose(); for (const name of ['aWrap', 'aTree']) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(Math.ceil(n * 1.3 + 64) * 4), 4).setUsage(DynamicDrawUsage)); }
    const { aWrap: A, aTree: B } = g.attributes; let o = 0;
    for (const t of tiles) for (let i = 0; i < (t.wraps?.length ?? 0); i += WRAP_WORDS, o += 4) { A.array.set(t.wraps.subarray(i, i + 4), o); B.array.set(t.wraps.subarray(i + 4, i + 8), o); }
    g.instanceCount = n; for (const a of [A, B]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  };
  return { geometry: g, material, write, get ready() { return here; }, dispose() { gone = true; g.dispose(); material.dispose(); table.dispose(); } };
}
