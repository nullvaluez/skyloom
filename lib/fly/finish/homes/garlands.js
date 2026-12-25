import { BufferAttribute, CustomBlending, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, OneFactor, ShaderMaterial, ZeroFactor } from 'three';
import '../image/chunk.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { GARLAND_WORDS, SHEET_ROWS } from './garland-kinds.js';
import { TILES } from './house-shader.js';
import { STRING_GLSL } from './lights.js';

/**
 * Christmas in a town's own streets: strings along the roofs of shops and
 * offices, garlands across the main street and from the tall tree to the
 * lanterns round it, wreaths and flakes on the lamp posts, the stable before a
 * church. Drawn like the strings of a home (lights.js). One draw, at night only.
 */
const STEPS = 8, FIELDS = ['aAnchor', 'aEndA', 'aEndB'];

const VERTEX = /* glsl */ `
#include <common>
#include <fly_image>
uniform vec2 uBendCenter; uniform float uBendK;
uniform vec4 uHomeTile[${TILES}]; uniform vec3 uHomeEye; uniform vec4 uHomeNight; uniform float uHomeK;
attribute vec4 aAnchor, aEndA, aEndB; // garland-kinds.js
${GROUND_GLSL}
varying vec4 vString, vGlow; // as in lights.js
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vString = vGlow = vec4(0.);
  float slot = floor(aAnchor.x); vec4 T = uHomeTile[min(${TILES - 1}, int(slot))]; if (T.w <= 0.) return;
  vec2 p = T.xy + vec2(aAnchor.x - slot, aAnchor.y) * T.z; float flat_ = distance(p, uHomeEye.xz), away = flat_ / uHomeK; int kind = int(aAnchor.w) & 7; if (away > (kind > 0 ? 900. : 2300.)) return;
  float y = wfHeight(p, flat_); if (y < -9e3) return;
  if (aAnchor.z > .5) { float e = aAnchor.z * .55 * uHomeK, up = max(max(wfHeight(p + vec2(e, 0.), flat_), wfHeight(p - vec2(e, 0.), flat_)), max(wfHeight(p + vec2(0., e), flat_), wfHeight(p - vec2(0., e), flat_))); y = mix(y, max(y, min(up, y + 2.4)), .8); } // a hall's floor: hall-shader.js
  float d1 = distance(p, uBendCenter), t = position.x, set = floor(aAnchor.w / 8.); y -= d1 * d1 * uBendK;
  vec3 A = aEndA.xyz, B = aEndB.xyz, P = kind > 0 ? A : mix(A, B, t); if (kind == 0) P.y -= 4. * aEndA.w * t * (1. - t);
  vec3 eye = vec3((uHomeEye.x - p.x) / uHomeK - P.x, uHomeEye.y - y - P.y, (uHomeEye.z - p.y) / uHomeK - P.z); float far = length(eye), px = max(flyPx(far) / flyRenderPx(), 1e-4); eye /= far;
  if (kind == 0) {
    vec3 way = B - A; float len = length(way); way.y -= 4. * aEndA.w * (1. - 2. * t); float w = max(.15, .8 * px); P += normalize(cross(normalize(way), eye)) * w * position.y; vString = vec4(t * len, position.y, w, 0.);
  } else { // a picture that looks at the eye, or (2) the way B points
    float wide = aEndB.y, figure = set; vec3 right = kind == 1 ? normalize(cross(vec3(0., 1., 0.), eye)) : vec3(aEndB.z, 0., -aEndB.x); P += right * (t - .5) * wide; P.y += (position.y * .5 + .5) * wide;
    vString = vec4((mod(figure, 8.) + mix(.01, .99, t)) / 8., (floor(figure / 8.) + mix(.99, .01, position.y * .5 + .5)) / ${SHEET_ROWS}., 0., 5.);
  }
  P += eye * (.12 + 1.1 * px);
  vGlow = vec4((1. - smoothstep(kind > 0 ? 700. : 1900., kind > 0 ? 900. : 2300., away)) * uHomeNight.x * T.w, set, aEndB.w, px);
  gl_Position = projectionMatrix * viewMatrix * vec4(p.x + P.x * uHomeK, y + P.y, p.y + P.z * uHomeK, 1.);
}`;
const FRAGMENT = /* glsl */ `
uniform vec4 uHomeNight; uniform sampler2D uFigures;
varying vec4 vString, vGlow;
${STRING_GLSL}
void main() {
  vec3 lit = texture2D(uFigures, vString.xy).rgb;
  gl_FragColor = vec4((vString.w > 4.5 ? lit * mix(3.4, 2.4, smoothstep(.03, .3, vGlow.w)) : hmString(floor(vGlow.y + .5), vString.x, vString.y, vString.z, vGlow.w, floor(vGlow.z * 60.), 1.)) * vGlow.x, 0.);
}`;

export function createGarlands(uniforms) {
  const g = new InstancedBufferGeometry(), pos = [], index = [], shared = { ...uniforms }; shareBendUniforms(shared);
  for (let i = 0; i <= STEPS; i++) { pos.push(i / STEPS, -1, 0, i / STEPS, 1, 0); if (i) index.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1); }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(index); g.instanceCount = 0;
  const material = new ShaderMaterial({ name: 'homes-garlands', uniforms: shared, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
  const write = (tiles) => {
    const n = tiles.reduce((s, t) => s + (t.garlands?.length ?? 0), 0) / GARLAND_WORDS;
    if (!g.attributes.aAnchor || g.attributes.aAnchor.count < n) { g.dispose(); for (const f of FIELDS) g.setAttribute(f, new InstancedBufferAttribute(new Float32Array(Math.ceil(n * 1.3 + 64) * 4), 4).setUsage(DynamicDrawUsage)); }
    let o = 0; for (const { garlands: q } of tiles) for (let i = 0; i < (q?.length ?? 0); i += GARLAND_WORDS, o += 4) FIELDS.forEach((f, k) => g.attributes[f].array.set(q.subarray(i + k * 4, i + k * 4 + 4), o));
    g.instanceCount = n; for (const f of FIELDS) { const a = g.attributes[f]; a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  };
  return { geometry: g, material, write };
}
