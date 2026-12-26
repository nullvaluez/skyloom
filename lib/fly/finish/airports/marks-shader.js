import { CustomBlending, DoubleSide, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, SrcAlphaFactor, ZeroFactor } from 'three';
import '../image/api.js';
import { applyBend } from '../../toy-world/world-bend.js';
import { dullGlance, OWN_WET } from './sheet-shader.js';

/**
 * The painted marks of marks.js: one instanced strip each. A strip is widened to cover the pixels its edge touches and
 * weighs each by the share the paint has in it, so a line of 15 cm neither crawls nor breaks up from any height.
 */
export function createMarksMaterial(uniforms) {
  const m = new MeshStandardMaterial({ color: '#fff', roughness: 0.8, metalness: 0, side: DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
  applyBend(m);
  const bend = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    bend(s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */ `#include <common>
#include <fly_image>
uniform vec2 uPull; uniform vec3 uEye; // field metres
attribute vec4 aLine, aLook, aMore; attribute vec2 aRise;
varying vec4 vMark; flat varying vec4 vKind; flat varying vec4 vMore; varying vec2 vField;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <begin_vertex>', /* glsl */ `
vec2 dir = aLine.zw - aLine.xy; float len = max(length(dir), 1e-4); dir /= len;
vec2 side = vec2(-dir.y, dir.x), mid = aLine.xy + dir * len * (position.x + .5); float h = mix(aRise.x, aRise.y, position.x + .5);
vec3 to = vec3(mid.x, h, mid.y) - uEye; float away = max(length(to), .5), low = max(abs(to.y) / away, .004);
float px = flyPx(away) / flyRenderPx(); vec2 look = normalize(to.xz + vec2(1e-5));
vec2 reach = px * vec2(length(vec2(dot(look, dir) / low, dot(vec2(-look.y, look.x), dir))), length(vec2(dot(look, side) / low, dot(vec2(-look.y, look.x), side)))); // a pixel on the ground, along and across
float half_ = aLook.x + reach.y * .8, s = position.x * (len + (aLook.y == 2. ? 0. : .04)), over = position.y * 2. * half_;
vec2 at = mid + side * over + dir * (s - position.x * len);
vec3 transformed = vec3(at.x, h, at.y);
if (away * low > 40000. || aLook.x * 2. < reach.y * .03) transformed = vec3(0., -1e5, 0.);
vMark = vec4(over, aLook.w + len * .5 + s, reach.y, reach.x); vKind = aLook; vMore = vec4(aMore.xyz, len); vField = at;`)
      .replace('#include <fog_vertex>', '#include <fog_vertex>\ngl_Position.z += (uPull.x * 1.7 + .0008) * gl_Position.z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
#include <fly_image>
precision highp sampler2DArray;
uniform sampler2DArray uKit; uniform vec4 uWeather; uniform float uShow; uniform sampler2D uTone; uniform vec4 uBox, uBox2; uniform vec3 uFlood; varying vec4 vMark; flat varying vec4 vKind; flat varying vec4 vMore; varying vec2 vField;
float box1(float v, float half_, float w) { return clamp((clamp(v + half_, -w * .5, w * .5) - clamp(v - half_, -w * .5, w * .5)) / w, 0., 1.); }
float dashes(float s, float on, float off, float w) { float p = on + off; return w > p * .7 ? on / p : box1(mod(s, p) - on * .5, on * .5, w); }`)
      .replace('#include <map_fragment>', /* glsl */ `{
  float half_ = vKind.x, x = vMark.x, s = vMark.y, wx = max(vMark.z, .003), ws = max(vMark.w, .003), a = 0.; int kind = int(vKind.y + .5), hue = int(vKind.z + .5);
  vec3 c = hue == 0 ? vec3(.60, .60, .57) : hue == 1 ? vec3(.62, .36, .035) : hue == 2 ? vec3(.40, .045, .035) : vec3(.045);
  vec4 chip = texture(uKit, vec3(x * .25, s * .25, 0.)), old = texture(uKit, vec3(x / 23., s / 23., 2.));
  if (kind == 0) a = box1(x, half_, wx);
  else if (kind == 1) a = box1(x, half_, wx) * dashes(s, vMore.x, vMore.y, ws);
  else if (kind == 2) { // two solid lines on the side one waits, two broken ones toward the runway
    float y = x + half_; // 0 at the taxiway, 2.1 m at the runway
    a = max(box1(y - .15, .15, wx), box1(y - .75, .15, wx)); a = max(a, max(box1(y - 1.35, .15, wx), box1(y - 1.95, .15, wx)) * dashes(s, .9, .9, ws));
  } else if (kind == 5) a = box1(x, half_, wx) * dashes(s + (x > 0. ? vMore.x : 0.), vMore.x, vMore.y, ws);
  else if (kind == 3) { // two tracks of tyres and the dirt between them
    float r = x / half_; a = (.30 * exp(-pow((abs(r) - .42) / .20, 2.)) + .16 * exp(-r * r * 3.)) * smoothstep(1., .75, abs(r)) * (.55 + .9 * old.b);
  } else if (kind == 7) { float soft = max(wx, .18); a = box1(x, half_ * mix(1., vMore.y, clamp(s / vMore.w, 0., 1.)), soft) * uWeather.z * 1.25; c = vec3(0.);
  } else if (kind == 6) { // oil: an ink blot with fingers, darkest where it drips
    vec2 q = vec2(x / half_, (s - vMore.w * .5) / (vMore.w * .5)); float e = length(q) + 1.15 * (texture(uKit, vec3(vField / 23., 2.)).b - .5) + .55 * (texture(uKit, vec3(vField.yx / 6.1, 2.)).b - .5);
    a = smoothstep(1., .62, e) * .30 + smoothstep(.72, .20, e) * .45; c = vec3(.040, .036, .031); }
  if (kind < 3 || kind == 5) a *= (.72 + .28 * smoothstep(.12, .5, chip.a + .25)) * (.80 + .30 * old.b);
  a *= vMore.z;
  if (a < .004) discard;
  diffuseColor = vec4(c * mix(1., .62, ${OWN_WET}), a * uShow);
}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(.84, .16, ${OWN_WET});`)
      .replace('#include <emissivemap_fragment>', 'float mast = texture2D(uTone, (vField - uBox.xy) * uBox2.xy).r; totalEmissiveRadiance += diffuseColor.rgb * uFlood * mast * mast * uWeather.z * 1.2;');
    s.fragmentShader = dullGlance(s.fragmentShader);
  };
  m.customProgramCacheKey = () => `finish-airport-marks-4|${key}`;
  return m;
}
