import '../image/chunk.js';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { STUFF } from './props-model.js';
import { TILES } from './house-shader.js';
import { FAIR } from './thing-kinds.js';

/** The things round homes for house-material.js: boxes put in place from a table (props-model.js) and an instance's four floats (props.js). */
const NAMES = Object.entries(STUFF).map(([k, v]) => `#define T_${k.toUpperCase()} ${v}.`).join('\n');
const VERTEX = /* glsl */ `
${NAMES}
#define P_BOX_TOP 4
uniform sampler2D uThings; // two texels a box, a row a kind
uniform vec4 uHomeTile[${TILES}]; uniform vec3 uHomeEye; uniform vec4 uHomeBand; uniform float uHomeK, uHomeFestive;
attribute vec4 aThing; // slot + place east, place south, kind + 32 colour + turn, length and depth
${GROUND_GLSL}
varying vec4 vThAt; // place on the face (m), stuff, seed
varying vec2 vThMore; // colour, which face
vec3 hmRoot, hP, hN; float hmH, hmDist; vec4 thAt; vec2 thMore;
bool thVertex(vec4 t, vec3 q) {
  hP = vec3(0.); hN = vec3(0., 1., 0.); hmRoot = vec3(0.); hmH = 1.5; hmDist = 1e9; thAt = vec4(0.); thMore = vec2(0.);
  float slot = floor(t.x); vec4 T = uHomeTile[min(${TILES - 1}, int(slot))]; if (T.w <= 0.) return false;
  vec2 p = T.xy + vec2(t.x - slot, t.y) * T.z; float flat_ = distance(p, uHomeEye.xz); if (flat_ > uHomeBand.y * uHomeK * 1.02) return false;
  int kind = int(mod(floor(t.z), 32.)), box = int(q.x + .5), face = int(q.y + .5), corner = int(q.z + .5);
  vec4 a = texelFetch(uThings, ivec2(box * 2, kind), 0), b = texelFetch(uThings, ivec2(box * 2 + 1, kind), 0); if (a.w < .5 || kind == ${FAIR} && uHomeFestive < .5) return false;
  float y = wfHeight(p, flat_); if (y < -9e3) return false;
  float bend = distance(p, uBendCenter); hmDist = length(vec3((p.x - uHomeEye.x) / uHomeK, y - bend * bend * uBendK - uHomeEye.y, (p.y - uHomeEye.z) / uHomeK));
  float turn = fract(t.z) / .999 * 6.2831853, long_ = floor(t.w / 1024.) * .1, deep = mod(t.w, 1024.) * .1; vec2 f = vec2(sin(turn), cos(turn)); int shape = int(b.w + .5); vec3 mid = a.xyz, half_ = b.xyz;
  if (shape == 4) half_.x *= long_; if (shape == 4 || shape == 5) mid.x *= long_; if (shape == 6 || shape == 7) half_ = vec3(half_.x * long_, half_.y, half_.z * deep) + (shape == 6 ? vec3(.38, 0., .38) : vec3(-.02, 0., -.02));
  bool ring = shape > 7; if (ring) { mid.xz *= long_; half_.x *= long_; }
  vec2 c = vec2(corner == 1 || corner == 2 ? 1. : -1., corner > 1 ? 1. : -1.); vec3 at; float s = (face & 1) == 1 ? 1. : -1.;
  if (face < 2) { at = vec3(c.x, c.y, s); hN = vec3(0., 0., s); thAt.xy = (c + 1.) * half_.xy; } else if (face < 4) { at = vec3(s, c.y, c.x); hN = vec3(s, 0., 0.); thAt.xy = (c + 1.) * half_.zy; } else { at = vec3(c.x, 1., c.y); hN = vec3(0., 1., 0.); thAt.xy = (c + 1.) * half_.xz; }
  if (shape == 1) { if (at.y > 0.) at.z = 0.; if (face < 2) hN = normalize(vec3(0., half_.z, s * 2. * half_.y)); }
  at *= half_;
  if (shape == 2 || shape == 3) { float g = (half_.y < half_.z ? .72 : .24) * (shape == 2 ? 1. : -1.), co = cos(g), si = sin(g); at.yz = vec2(at.y * co - at.z * si, at.y * si + at.z * co); hN.yz = vec2(hN.y * co - hN.z * si, hN.y * si + hN.z * co); }
  if (ring) { float g = float(box) * .5235988, co = cos(g), si = sin(g); at.xz = vec2(at.x * co + at.z * si, -at.x * si + at.z * co); hN.xz = vec2(hN.x * co + hN.z * si, -hN.x * si + hN.z * co); }
  at += mid;
  vec2 way = vec2(at.x * f.y + at.z * f.x, -at.x * f.x + at.z * f.y); // to the right of who looks at it, and towards its front
  if (long_ > 2. && (shape == 4 || shape == 5 || ring)) y = wfHeight(p + way * uHomeK, flat_); // a fence follows the ground
  hP = vec3(way.x * uHomeK, y + at.y, way.y * uHomeK); hN = normalize(vec3((hN.x * f.y + hN.z * f.x) / uHomeK, hN.y, (-hN.x * f.x + hN.z * f.y) / uHomeK)); hmRoot = vec3(p.x, 0., p.y); hmH = y + 1.5;
  float seed = fract(sin(dot(floor(t.xy * 65536.), vec2(12.9898, 78.233))) * 43758.5453);
  thAt.zw = vec2(a.w - 1., a.w - 1. == T_LINEN ? fract(seed + float(box) * .37) : seed); thMore = vec2(floor(t.z / 32.) + .5, float(face));
  return true;
}
void hmPass() { vThAt = thAt; vThMore = thMore; }`;

const FRAGMENT = /* glsl */ `
${NAMES}
#include <fly_image>
varying vec4 vThAt; varying vec2 vThMore;
uniform vec4 uHomeNight; uniform float uThingCold;
float hRough = .85, hGlass = 0.; vec3 hLamp = vec3(0.);
float hh(float n) { return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
float hLines(float x, float step_, float wide, float w) { x /= step_; w = max(w / step_, 1e-4); wide /= step_; float a = x - .5 * w + .5 * wide, b = x + .5 * w + .5 * wide; return clamp((min(fract(b), wide) + floor(b) * wide - min(fract(a), wide) - floor(a) * wide) / w, 0., 1.); }
vec3 hSurface() {
  vec2 p = vThAt.xy; float s = floor(vThAt.z + .5), seed = floor(vThAt.w * 4096. + .5) / 4096., tint = floor(vThMore.x), px = max(length(vec2(dFdx(p.x), dFdy(p.x))), 1e-4), k = hh(tint + 3.), fine = 1. - smoothstep(.04, .14, px);
  if (s == T_PAINT) { hRough = .7; vec3 c = k < .3 ? vec3(.44, .40, .32) : k < .5 ? vec3(.30, .30, .28) : k < .68 ? vec3(.26, .10, .07) : k < .84 ? vec3(.16, .20, .16) : vec3(.55, .54, .50); return c * (1. - .14 * fine * hLines(p.x, .2, .03, px)); }
  if (s == T_WOOD) { vec3 c = mix(mix(vec3(.30, .19, .10), vec3(.20, .165, .13), k), vec3(.24, .225, .20), hh(tint * 3.1)); float board = floor(p.x / .15); return c * mix(1., .80 + .4 * hh(board + seed * 91.), fine) * (1. - .5 * fine * hLines(p.x, .15, .012, px)); }
  if (s == T_WHITE) { hRough = .5; return vec3(.70, .69, .66); }
  if (s == T_BLACK) { hRough = .5; return vec3(.052, .053, .055); }
  if (s == T_GREEN) return vec3(.075, .155, .085);
  if (s == T_WATER) { // north of the frost a pool lies under a sheet from autumn to spring
    if (uThingCold > .5) { hRough = .75; vec3 c = hh(seed * 7.) < .5 ? vec3(.06, .11, .085) : hh(seed * 7.) < .8 ? vec3(.055, .085, .15) : vec3(.07, .07, .075); return c * (1. - .2 * hLines(p.x, 1.5, .05, px)); }
    hRough = .08; float wave = sin(p.x * 5.1 + uHomeNight.w * 1.1) * sin(p.y * 4.3 - uHomeNight.w * .9); vec3 c = mix(vec3(.05, .33, .38), vec3(.10, .42, .46), .5 + .5 * wave); hLamp += c * vec3(.5, .9, 1.) * 1.6 * step(hh(seed * 13.), .4) * uHomeNight.x; return c; }
  if (s == T_ROOF) { hRough = .9; return mix(vec3(.10, .095, .09), vec3(.13, .105, .085), k) * mix(1., .86 + .28 * hh(floor(p.y / .15) + floor(p.x / .3) * 7.), fine); }
  if (s == T_GLASS) { hRough = .3; hLamp += vec3(1., .56, .24) * 5. * uHomeNight.x; return vec3(.55, .54, .50); }
  if (s == T_METAL) { hRough = .45; return vec3(.34, .35, .35); }
  if (s == T_BLUE) { hRough = .5; return vec3(.055, .12, .30); }
  if (s == T_RED) { hRough = .6; return vec3(.34, .06, .05); }
  if (s == T_PICKET) { flyAlphaClip(hLines(p.x, .125, .075, px), .5); hRough = .5; return vThMore.x > 15.5 ? vec3(.055) : vec3(.70, .69, .66); }
  if (s == T_STONE) return vec3(.38, .365, .34);
  if (s == T_EARTH) { // the wall of a yard: plaster, mud or brick, darker where the rain runs down
    vec3 c = tint < 1. ? vec3(.68, .66, .61) : tint < 2. ? vec3(.60, .52, .39) : tint < 3. ? vec3(.54, .46, .33) : tint < 4. ? vec3(.52, .37, .22) : tint < 5. ? vec3(.33, .235, .145) : tint < 6. ? vec3(.30, .135, .070) : tint < 7. ? vec3(.30, .125, .075) : tint < 8. ? vec3(.44, .345, .215) : tint < 9. ? vec3(.34, .305, .245) : tint < 10. ? vec3(.36, .345, .315) : tint < 11. ? vec3(.115, .072, .042) : vec3(.20, .172, .138);
    hRough = .92; return c * mix(.80, 1.10, hh(floor(p.x * .7) + seed * 57.)) * mix(1., .78, hh(floor(p.x * 2.3) + seed * 13.) * smoothstep(1.4, 2.1, p.y)) * (1. - .22 * smoothstep(.5, 0., p.y)); }
  if (s == T_THORN) { float n = hh(floor(p.x * 9.) + floor(p.y * 7.) * 31. + seed * 77.); flyAlphaClip(mix(1.35 - .75 * p.y, n + .55 - .35 * p.y, fine), .5); return vec3(.165, .130, .092) * mix(.6, 1.25, n); }
  if (s == T_STRAW) { hRough = .95; return vec3(.40, .30, .135) * mix(.75, 1.15, hh(floor(p.y * 6.) + floor(p.x * 2.) * 7. + seed)); }
  if (s == T_LINEN) { hRough = .9; float q = hh(floor(seed * 90.)); return q < .34 ? vec3(.66, .65, .62) : q < .5 ? vec3(.34, .07, .06) : q < .66 ? vec3(.08, .17, .36) : q < .8 ? vec3(.46, .34, .09) : vec3(.60, .50, .42); }
  if (s == T_FUR) { hRough = .95; return k < .35 ? vec3(.21, .125, .062) : k < .6 ? vec3(.045, .040, .036) : k < .8 ? vec3(.46, .43, .37) : vec3(.31, .20, .10); }
  if (s == T_LOG) { vec2 q = fract(p / .17) - .5; float d = length(q); vec3 c = mix(vec3(.36, .235, .125), vec3(.20, .125, .070), smoothstep(.30, .46, d)) * mix(.75, 1.2, hh(dot(floor(p / .17), vec2(7., 31.)) + seed)); return mix(vec3(.225, .150, .085), c * mix(1., .35, step(.47, d)), fine); } // the ends of split logs
  if (s == T_CLAY) { hRough = .7; return vec3(.33, .155, .075); }
  if (s == T_YELLOW) { hRough = .4; return vec3(.55, .38, .07); }
  hRough = .8; return k < .3 ? vec3(.40, .37, .30) : k < .5 ? vec3(.07, .14, .10) : k < .7 ? vec3(.30, .07, .06) : k < .85 ? vec3(.07, .12, .25) : vec3(.58, .56, .50); // an umbrella
}`;

export const THINGS = { key: 'homes-things-1', vertex: VERTEX, call: 'thVertex(aThing, position)', fragment: FRAGMENT, noise: 'vThAt.w', own: 'vThAt.w' };
