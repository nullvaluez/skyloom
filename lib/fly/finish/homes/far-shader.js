import { BufferAttribute, BufferGeometry } from 'three';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { PAGE } from './far-rows.js';
import { BULBS } from './house-shader.js';

/**
 * A home from two kilometres on, for house-material.js: two slopes that take the sun differently, the eave wall
 * and the gable that face the eye. Nine triangles, every one of them seen.
 */
const SLOPE = 0, WALL = 2, GABLE = 3, TOP = 4;
export function buildFarHouse() {
  const pos = [], idx = [], quad = (piece) => { const o = pos.length / 3; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) pos.push(piece, a, b); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  quad(SLOPE); quad(SLOPE + 1); quad(WALL); quad(GABLE);
  const o = pos.length / 3; pos.push(TOP, 0, 0, TOP, 1, 0, TOP, 0, 1); idx.push(o, o + 1, o + 2);
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(new BufferAttribute(new Uint16Array(idx), 1));
  return g;
}

/** uFarBand: where the first and the last home change places with the near one; from where they thin out, where the last is gone. True metres. */
const VERTEX = /* glsl */ `
precision highp usampler2D;
uniform highp usampler2D uFarRows; uniform float uFarSpan; uniform vec4 uFarBand;
uniform vec3 uHomeEye; uniform vec4 uHomeBand; uniform float uHomeK;
attribute vec4 aPage; // west and north edge of its tile (scene), its first row, how much of it has come + 256 x how much stands there of the tile's homes near by, + 65536: these are CITY's and end where they like
${GROUND_GLSL}
varying vec4 vFar;  // roof or wall, dice, place on the wall: along it and up, metres
varying vec4 vFarWall; // its half length and its height, evening, colours of its lights + 1 and how much of them shows, for the near ones fade out there (lights.js)
varying vec3 vFarPaint;
vec3 hmRoot, hP, hN; float hmH, hmDist; vec4 fAt, fWall; vec3 fPaint;
vec3 fRgb(uint v) { return pow(vec3(v >> 11 & 31u, v >> 5 & 63u, v & 31u) / vec3(31., 63., 31.), vec3(2.2)); }
bool farVertex(vec3 q) {
  hP = vec3(0.); hN = vec3(0., 1., 0.); hmRoot = vec3(0.); hmH = 3.; hmDist = 1e9; fAt = fWall = vec4(0.); fPaint = vec3(0.);
  int i = int(aPage.z + .5) + gl_InstanceID % ${PAGE};
  uvec4 R = texelFetch(uFarRows, ivec2(i & 1023, i >> 10), 0); if ((R.y >> 30 & 1u) == 0u) return false;
  vec2 p = aPage.xy + vec2(R.x & 65535u, R.x >> 16) / 65536. * uFarSpan; float flat_ = distance(p, uHomeEye.xz); if (flat_ > uFarBand.w * uHomeK) return false;
  float dice = float(R.w >> 4 & 4095u) / 4096., dense = step(65535.5, aPage.w), state = aPage.w - dense * 65536., come = mod(state, 256.) / 255., own = floor(state / 256.) / 255.;
  float y = wfHeight(p, flat_); if (y < -9e3) return false;
  float bend = distance(p, uBendCenter); hmDist = length(vec3((p.x - uHomeEye.x) / uHomeK, y - bend * bend * uBendK - uHomeEye.y, (p.y - uHomeEye.z) / uHomeK));
  float swap = mix(uFarBand.x, uFarBand.y, dice); // as house-shader.js counts
#ifdef HM_SUN
  own = 0.; // the near home and its far picture throw one shadow
#endif
  float up = smoothstep(dice * .7, dice * .7 + .3, come) * (dense > .5 || hmDist < swap ? 1. - own : 1.) * (1. - smoothstep(-.06, .0, hmDist / mix(uFarBand.z, uFarBand.w, dice) - 1.));
  if (up <= .01) return false;
  float turn = float(R.y & 511u) / 512. * 6.2831853, w = float(R.y >> 9 & 127u) * .25, d = float(R.y >> 16 & 127u) * .25, H = 2. + float(R.y >> 23 & 31u) * .25, pitch = .2 + float(R.w & 15u) * .06;
  bool back = (R.y >> 28 & 1u) != 0u, hip = (R.y >> 29 & 1u) != 0u; if (hip) back = d > w;
  vec2 f = vec2(sin(turn), cos(turn)), side = vec2(f.y, -f.x), along = back ? f : side, across = back ? side : f; // plan axes, scene directions
  float L = (back ? d : w) * .5, B = (back ? w : d) * .5; 
#ifdef HM_SUN
  vec2 eye = vec2(viewMatrix[0][2], viewMatrix[2][2]); // the walls the light sees, for its map
#else
  vec2 eye = uHomeEye.xz - p;
#endif
  float sB = dot(eye, across) < 0. ? -1. : 1., sL = dot(eye, along) < 0. ? -1. : 1.;
  int e = int(q.x + .5); float a = q.y * 2. - 1., top = H + B * pitch, in_ = hip ? min(B, L) : -.28; vec3 at; vec3 n; // along the ridge, up, across
  if (e < ${WALL}) { float s = e == 0 ? 1. : -1.; at = q.z < .5 ? vec3(a * (L + (hip ? .42 : .28)), H - .42 * pitch, s * (B + .42)) : vec3(a * (L - in_), top, 0.); n = vec3(0., 1., s * pitch); fAt.x = 1.; }
  else if (e == ${WALL}) { at = vec3(a * L, q.z < .5 ? -2. : H, sB * B); n = vec3(0., 0., sB); }
  else if (e == ${GABLE}) { at = vec3(sL * L, q.z < .5 ? -2. : H, a * B); n = vec3(sL, 0., 0.); }
  else { at = q.z > .5 ? vec3(sL * (L - max(in_, 0.)), top, 0.) : vec3(sL * L, H, a * B); n = hip ? vec3(sL * pitch, 1., 0.) : vec3(sL, 0., 0.); fAt.x = hip ? 1. : 0.; }
  float half_ = e == ${GABLE} || e == ${TOP} ? B : L; fAt.yzw = vec3(dice, e == ${TOP} ? 99. : a * half_, at.y); fWall = vec4(half_, H, float(R.w >> 16 & 255u) / 255., (R.w >> 27 & 1u) == 0u ? 0. : float(R.w >> 24 & 7u) + 1. + .99 * smoothstep(.9 * uFarBand.x, uFarBand.y, hmDist)); fPaint = fRgb(fAt.x > .5 ? R.z & 65535u : R.z >> 16);
  // One wall in six is as light as its paint. The others stand behind a porch, a fir, a car, the neighbour's shadow: from two kilometres on that is no longer seen, only that they are darker.
  float away = smoothstep(uFarBand.x, 1.6 * uFarBand.y, hmDist), light = step(.83, fract(dice * 7.31));
  fPaint *= fAt.x > .5 ? mix(1., .66, away) : mix(1., mix(.48 + .22 * fract(dice * 13.7), .92, light), away);
  at.y = (at.y + 2.) * up - 2.; vec2 plan = along * at.x + across * at.z, way = along * n.x + across * n.z;
  hP = vec3(plan.x * uHomeK, at.y, plan.y * uHomeK); hN = normalize(vec3(way.x / uHomeK, n.y, way.y / uHomeK)); hmRoot = vec3(p.x, y + .3, p.y); hmH = H;
  return true;
}
void hmPass() { vFar = fAt; vFarWall = fWall; vFarPaint = fPaint; }`;

const FRAGMENT = /* glsl */ `
varying vec4 vFar, vFarWall; varying vec3 vFarPaint; uniform vec4 uHomeNight; uniform float uHomeFestive;
${BULBS}
float hSpan(float x, float half_, float w) { return clamp((min(x + w * .5, half_) - max(x - w * .5, -half_)) / w, 0., 1.); }
float hRough = .85, hGlass = 0.; vec3 hLamp = vec3(0.);
vec3 hSurface() {
  if (vFar.x > .5) { hRough = .9; return vFarPaint; }
  if (uHomeNight.x > 0.) { // the windows of the near house, as many of them lit, each over the pixels it covers; and its string of lights
    float wide = vFarWall.x * 2., n = max(1., floor(wide / 3.1)), x = (vFar.z / wide + .5) * n, s = floor(vFar.w / 2.8), each = floor(x) + 7. * s + (vFarWall.x > 5. ? 31. : 0.); vec2 w = max(fwidth(vFar.zw), 1e-3);
    float r = fract(sin((each + vFar.y * 311.) * 12.9898) * 43758.5453), busy = uHomeNight.y * (.25 + 1.5 * vFarWall.z);
    if (r < busy && s >= 0. && s * 2.8 + 2.3 < vFarWall.y) hLamp = mix(vec3(1., .60, .27), vec3(1., .74, .46), fract(r * 37.)) * (.5 + .9 * fract(r * 91.)) * 1.3 * hSpan((fract(x) - .5) * wide / n, .62, w.x) * hSpan(vFar.w - s * 2.8 - 1.5, .66, w.y);
    if (vFarWall.w > .5) hLamp += mean(floor(vFarWall.w) - 1.) * 5. * fract(vFarWall.w) * hSpan(vFar.w - vFarWall.y + .1, .18, w.y) * min(uHomeFestive, 1.);
    hLamp *= uHomeNight.x;
  }
  return vFarPaint * .82; // windows, doors and the shade of the eaves, together
}`;

export const FAR_HOUSE = { key: 'homes-far-1', vertex: VERTEX, call: 'farVertex(position)', fragment: FRAGMENT, noise: 'vFar.y', own: 'vFar.y' };
