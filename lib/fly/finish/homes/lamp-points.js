import { BufferAttribute, CustomBlending, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, OneFactor, ShaderMaterial, Vector3, ZeroFactor } from 'three';
import '../image/chunk.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { LAND_UNIFORMS } from '../land/canvas.js';
import { TILES } from './house-shader.js';
import { LAMP_WORDS } from './lamps.js';

/**
 * The street lamps of the tiles with homes, as one sees them from the air: a
 * small bright head with a glow round it, never smaller than a pixel and a
 * half, losing in light what it gains in size. One draw, at night only. Their
 * light on the ground lies in LAND's canvas (paint.js).
 */
const VERTEX = /* glsl */ `
#include <common>
#include <fly_image>
uniform vec2 uBendCenter; uniform float uBendK;
uniform vec4 uHomeTile[${TILES}]; uniform vec3 uHomeEye; uniform vec4 uHomeNight; uniform float uHomeK, uHomeFestive; uniform vec3 uLampTint; uniform vec4 uLandMix;
attribute vec4 aLamp; // place in the tile 0..1; slot * 8 + kind; height (dm) + seed
${GROUND_GLSL}
varying vec2 vAt; varying vec4 vLight; // light, and the share of the quad its head fills
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vAt = vec2(0.); vLight = vec4(0.);
  int slot = int(aLamp.z) >> 3, kind = int(aLamp.z) & 7; vec4 T = uHomeTile[min(${TILES - 1}, slot)]; if (T.w <= 0.) return;
  vec2 p = T.xy + aLamp.xy * T.z; float flat_ = distance(p, uHomeEye.xz), y = wfHeight(p, flat_); if (y < -9e3) return;
  float d1 = distance(p, uBendCenter), high = floor(aLamp.w) * .1, seed = fract(aLamp.w);
  bool candle = kind == 4; if (seed > .985 || candle && (uHomeFestive < 1.5 || flat_ > 1500. * uHomeK)) return; // some are broken; candles burn on two nights a year
  vec3 at = vec3(p.x, y + high - d1 * d1 * uBendK, p.y), eye = vec3((uHomeEye.x - at.x) / uHomeK, uHomeEye.y - at.y, (uHomeEye.z - at.z) / uHomeK); float far = length(eye); eye /= far;
  float wide = kind == 0 ? .30 : kind == 1 ? .42 : kind == 2 ? .62 : candle ? .12 : 1.6, px = flyPx(far) / flyRenderPx(), head = max(wide, (candle ? .8 : 1.5) * px), quad = max(head * 2.2, candle ? .8 : 0.); // the glow round it
  vec3 right = normalize(cross(vec3(0., 1., 0.), eye)), up = cross(eye, right); vec2 c = position.xy;
  at += vec3((right.x * c.x + up.x * c.y) * uHomeK, right.y * c.x + up.y * c.y, (right.z * c.x + up.z * c.y) * uHomeK) * quad;
  float white = kind > 1 ? .8 : seed < .16 ? .85 : 0.; // a few have been changed for white ones
  if (candle) { vAt = c; vLight = vec4(vec3(1., .50, .15) * 6. * pow(wide / head, 1.2) * (.86 + .14 * sin(uHomeNight.w * (1.4 + seed) + seed * 90.)) * (1. - smoothstep(1100., 1500., far)) * uHomeNight.x * T.w, head / quad); at += vec3(eye.x * uHomeK, eye.y, eye.z * uHomeK) * (.1 + px); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); return; }
  vAt = c; vLight = vec4(mix(uLampTint, vec3(1., .88, .70), white) * (kind == 0 ? 5.5 : kind == 1 ? 8. : kind == 2 ? 11. : 14.) * pow(wide / head, 1.35) * mix(.8, 1.2, fract(seed * 7.)) * uHomeNight.x * T.w * (1. - min(1., uLandMix.w * 1.25) * smoothstep(1500., 2500., far)), head / quad); // farther out each lamp is a point of the carpet (finish/land/carpet.js)
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`;
const FRAGMENT = /* glsl */ `varying vec2 vAt; varying vec4 vLight;
void main() { float d = length(vAt); if (d > 1.) discard; float head = 1. - smoothstep(vLight.w * .55, vLight.w, d), glow = pow(1. - d, 3.) * (vLight.w > .4 ? .10 : .055); gl_FragColor = vec4(vLight.rgb * (head + glow), 0.); }`;

/** Geometry and material. write(tiles) fills it from the lamps of tiles, which know their slot by now. */
export function createLampPoints(uniforms) {
  const g = new InstancedBufferGeometry(), tint = new Vector3(1, 0.49, 0.15), shared = { ...uniforms, uLampTint: { value: tint }, uLandMix: LAND_UNIFORMS.uLandMix }; shareBendUniforms(shared);
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0;
  const material = new ShaderMaterial({ name: 'homes-lamps', uniforms: shared, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, toneMapped: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
  const write = (tiles) => {
    const n = tiles.reduce((s, t) => s + t.lamps.length, 0) / LAMP_WORDS;
    if (!g.attributes.aLamp || g.attributes.aLamp.count < n) { g.dispose(); g.setAttribute('aLamp', new InstancedBufferAttribute(new Float32Array(Math.ceil(n * 1.3 + 256) * LAMP_WORDS), LAMP_WORDS).setUsage(DynamicDrawUsage)); }
    const a = g.attributes.aLamp; let o = 0;
    for (const t of tiles) { a.array.set(t.lamps, o); o += t.lamps.length; }
    g.instanceCount = n; a.clearUpdateRanges(); a.addUpdateRange(0, n * LAMP_WORDS); a.needsUpdate = true;
  };
  return { geometry: g, material, tint, write };
}
