import { BufferAttribute, CustomBlending, DataTexture, DoubleSide, FloatType, InstancedBufferGeometry, NearestFilter, OneFactor, RGBAFormat, ShaderMaterial, ZeroFactor } from 'three';
import '../image/chunk.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { FINISH_XMAS_ON as YULE } from '../../finish-line.js';
import { SEASON_GLSL } from '../nature/season.js';
import { fetchAgain } from '../fetch-again.js';
import { BULBS, TILES } from './house-shader.js';
import { instanceRows } from './instance-rows.js';
import { WRAP_WORDS } from './wrap-kinds.js';
import { YULE_GLSL } from './yule.js';

/**
 * Trees wound with small lights: the maple before the house, those round the
 * square and along the paths of a zoo, the tall spruce. The bulbs hang on the branches NATURE draws
 * (art/finish/homes/bulbs.mjs took them from its models), so by night one sees
 * the tree itself. Farther off fewer and larger ones carry the same light.
 * One draw, at night only.
 */
/** The numbers of a tree (props.js): slot + place east in the tile, place south, its row of bulbs + 8 * which part of the row, heading; crown radius and height (m), colours, dice (with FINISH_XMAS + when they come on, treeDice in yule.js). */
const ROW = 768, PART = 256, DICE = YULE ? 'fract(aTree.w)' : 'aTree.w', LIT = YULE ? 'yule' : 'uHomeNight.x', SHARE = YULE ? 'length(vec2(flat_ / uHomeK, uWrapHigh))' : 'away', UNDER = YULE ? [1500, 2300] : [700, 1100]; // UNDER: metres over which the light under a tree goes out

const VERTEX = /* glsl */ `
#include <common>
#include <fly_image>
uniform vec2 uBendCenter; uniform float uBendK;
uniform vec4 uHomeTile[${TILES}]; uniform vec3 uHomeEye; uniform vec4 uHomeNight; uniform float uHomeK; uniform sampler2D uBulbs;
attribute vec4 aWrap, aTree; // slot + east, south, row + 8 * part, heading; radius, height, colours, dice
${GROUND_GLSL}
${SEASON_GLSL}
${BULBS}
${YULE ? `${YULE_GLSL}\nuniform float uWrapHigh;\n` : ''}float lh(float n) { return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
varying vec2 vAt; varying vec3 vLight;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vAt = position.yz; vLight = vec3(0.);
  float slot = floor(aWrap.x); vec4 T = uHomeTile[min(${TILES - 1}, int(slot))]; if (T.w <= 0.) return;
  vec2 p = T.xy + vec2(aWrap.x - slot, aWrap.y) * T.z; float flat_ = distance(p, uHomeEye.xz); if (flat_ > 3100. * uHomeK) return;
${YULE ? '  float code = floor(aTree.w), yule = yuleOn(mod(code, 16.), yuleOwn(fract(aTree.w))) * uHomeYule.z; if (yule <= 0.) return; if (code > 15.5) yule *= yuleWave(vec2(aWrap.x - slot, aWrap.y));\n' : ''}  int row = int(aWrap.z) & 7, part = int(aWrap.z) >> 3; float i = position.x, away = length(vec2(flat_ / uHomeK, 60.)), share = clamp(95. / ${SHARE}, .10, 1.); if (i >= share * ${PART}.) return;
  if (i < -.5) { // the light under the tree
    if (part > 0 || away > ${UNDER[1]}.) return; bool tall = aTree.y > 10.; vec2 g = p + vAt * aTree.x * (tall ? 3.4 : 1.7) * uHomeK; float h = wfHeight(g, flat_); if (h < -9e3) return; vec3 to = vec3((uHomeEye.x - g.x) / uHomeK, uHomeEye.y - h, (uHomeEye.z - g.y) / uHomeK); float d = distance(p, uBendCenter), far = length(to);
    vLight = mean(aTree.z) * (tall ? 1.8 : 1.) * mix(vec3(.32, .30, .20), vec3(.95), smoothstep(.25, .6, natSeason(h).w)) * (1. - smoothstep(${UNDER[0]}., ${UNDER[1]}., away)) * ${LIT} * T.w; vAt *= .82; to *= (.5 + .004 * far) / far; gl_Position = projectionMatrix * viewMatrix * vec4(g.x + to.x * uHomeK, h - d * d * uBendK + to.y, g.y + to.z * uHomeK, 1.); return;
  }
  float y = wfHeight(p, flat_); if (y < -9e3) return;
  bool star = i < .5 && part == 0 && row == 3 && aTree.y > 10.; // on the tall one
  vec4 b = texelFetch(uBulbs, ivec2(part * ${PART} + int(i + .5), row), 0); vec3 q = star ? vec3(0., aTree.y * 1.01 + .35, 0.) : b.xyz * vec3(aTree.x, aTree.y, aTree.x);
  float turn = aWrap.w, c = cos(turn), s = sin(turn), d1 = distance(p, uBendCenter); // the model stands a hand deep in the ground: tree-material.js
  vec3 at = vec3(p.x + (q.x * c + q.z * s) * uHomeK, y - .25 + q.y - d1 * d1 * uBendK, p.y + (q.z * c - q.x * s) * uHomeK), eye = vec3((uHomeEye.x - at.x) / uHomeK, uHomeEye.y - at.y, (uHomeEye.z - at.z) / uHomeK); float far = length(eye); eye /= far;
  float px = flyPx(far) / flyRenderPx(), r = max(star ? .34 : .042, .80 * px), quad = r * 2.4; vec3 right = normalize(cross(vec3(0., 1., 0.), eye)), up = cross(eye, right);
  at += vec3((right.x * vAt.x + up.x * vAt.y) * uHomeK, right.y * vAt.x + up.y * vAt.y, (right.z * vAt.x + up.z * vAt.y) * uHomeK) * quad + vec3(eye.x * uHomeK, eye.y, eye.z * uHomeK) * (.04 + .5 * px);
  float own = lh(b.w * 91. + ${DICE}), slow = .88 + .12 * sin(uHomeNight.w * (.7 + own) + own * 40.); // they breathe, no more
  vLight = bulb(aTree.z, fract(b.w * 7. + ${DICE})) * 11. * pow(.042 / r, 1.7) / share * mix(.7, 1.3, own) * slow * (1. - smoothstep(2300., 3000., away)) * ${LIT} * T.w;
  if (star) vLight = vec3(1., .80, .42) * 7. * pow(.34 / r, 1.5) * ${LIT} * T.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`;
const FRAGMENT = /* glsl */ `varying vec2 vAt; varying vec3 vLight;
void main() { float r2 = dot(vAt, vAt); if (r2 > 1.) discard; gl_FragColor = vec4(vLight * (exp(-r2 * 9.) + .05 * (1. - r2)), 0.); }`;

export function createWraps(uniforms) {
  const g = new InstancedBufferGeometry(), pos = new Float32Array(PART * 12), index = new Uint16Array(PART * 6), table = new DataTexture(new Float32Array(ROW * 4 * 4), ROW, 4, RGBAFormat, FloatType), shared = { ...uniforms, uBulbs: { value: table }, ...(YULE && { uWrapHigh: { value: 60 } }) }; shareBendUniforms(shared);
  for (let i = 0; i < PART; i++) { [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y], c) => pos.set([i - 1, x, y], (i * 4 + c) * 3)); index.set([0, 1, 2, 0, 2, 3].map((q) => q + i * 4), i * 6); }
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setIndex(new BufferAttribute(index, 1)); g.instanceCount = 0; table.minFilter = table.magFilter = NearestFilter;
  let here = false, gone = false;
  fetchAgain('/finish/homes/bulbs.bin', 'arrayBuffer').then((b) => { if (gone) return; const from = new Int16Array(b), to = table.image.data; for (let i = 0; i < to.length; i++) to[i] = (from[i] / 32767) * ((i & 3) === 3 ? 1 : 1.3); table.needsUpdate = true; here = true; }).catch(() => {});
  const material = new ShaderMaterial({ name: 'homes-wraps', uniforms: shared, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, toneMapped: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
  /** m: the eye over the ground. From up there fewer bulbs carry the light of a tree: the card is not even told of the others. */
  const high = (m) => { if (!YULE) return; const h = Math.max(60, m || 0); shared.uWrapHigh.value = h; g.setDrawRange(0, 6 * (1 + Math.ceil(PART * Math.min(1, Math.max(0.1, 95 / h))))); };
  return { high, geometry: g, material, write: instanceRows(g, 'wraps', WRAP_WORDS, ['aWrap', 'aTree']), get ready() { return here; }, dispose() { gone = true; g.dispose(); material.dispose(); table.dispose(); } };
}
