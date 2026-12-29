import { BufferAttribute, BufferGeometry } from 'three';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { PAGE } from './far-rows.js';
import { FINISH_XMAS_ON as YULE } from '../../finish-line.js';
import { BULBS } from './house-shader.js';
import { YULE_GLSL } from './yule.js';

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
${YULE ? `${YULE_GLSL}\n` : ''}varying vec4 vFar;  // roof or wall, dice, place on the wall: along it and up, metres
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
  if (R.y >> 31 == 1u) { // flat: two halves of a deck behind a parapet
    if (e < ${WALL}) { at = vec3(a * L, H + .1, q.z < .5 ? (e == 0 ? B : -B) : 0.); n = vec3(0., 1., 0.); } else if (e == ${TOP}) at = vec3(sL * L, H, 0.); else if (q.z > .5) at.y = H + .6; }
  float half_ = e == ${GABLE} || e == ${TOP} ? B : L; fAt.yzw = vec3(dice, e == ${TOP} ? 99. : a * half_, at.y); fWall = vec4(half_, H, float(R.w >> 16 & 255u) / 255., (R.w >> 27 & 1u) == 0u ? 0. : float(R.w >> 24 & 7u) + 1. + .99 * smoothstep(.9 * uFarBand.x, uFarBand.y, hmDist)${YULE ? ' * yuleOn(float(R.w >> 28), fract(dice * 53.))' : ''}); fPaint = fRgb(fAt.x > .5 ? R.z & 65535u : R.z >> 16);
${YULE ? '  if (fAt.x > .5) fWall.y = R.y >> 31 == 1u ? -99. : H - .42 * pitch; // the edge from which its string hangs, as one sees it from above\n' : ''}  // One wall in six is as light as its paint. The others stand behind a porch, a fir, a car, the neighbour's shadow: from two kilometres on that is no longer seen, only that they are darker.
  float away = smoothstep(uFarBand.x, 1.6 * uFarBand.y, hmDist), light = step(.83, fract(dice * 7.31));
  fPaint *= fAt.x > .5 ? mix(1., .66, away) : mix(1., mix(.48 + .22 * fract(dice * 13.7), .92, light), away);
  at.y = (at.y + 2.) * up - 2.; vec2 plan = along * at.x + across * at.z, way = along * n.x + across * n.z;
  hP = vec3(plan.x * uHomeK, at.y, plan.y * uHomeK); hN = normalize(vec3(way.x / uHomeK, n.y, way.y / uHomeK)); hmRoot = vec3(p.x, y + .3, p.y); hmH = H;
  return true;
}
void hmPass() { vFar = fAt; vFarWall = fWall; vFarPaint = fPaint; }`;

/** With FINISH_XMAS: the string along an edge of the roof, `off` metres from it, w: metres a pixel. Its colours stand in runs of some metres, for from afar many of them together are brown. */
const STRINGS = /* glsl */ `uniform vec4 uHomeYule;
vec3 farString(float off, float w) {
  float held = vFarWall.w + .002, set = floor(held) - 1., much = fract(held) - .003; if (held < 1. || much <= 0.) return vec3(0.); // what comes between the corners is a hair off: a home that is dark sends a whole number
  return mix(mean(set), bulb(set, fract(sin(floor(vFar.z / 4.) * 12.9898 + floor(vFar.y * 4096. + .5) * .0759) * 43758.5453)), .7) * 5. * much * hSpan(off, .18, w) * min(uHomeFestive, 1.) * uHomeYule.z;
}
`;
const FRAGMENT = /* glsl */ `
varying vec4 vFar, vFarWall; varying vec3 vFarPaint; uniform vec4 uHomeNight; uniform float uHomeFestive;
${BULBS}
float hSpan(float x, float half_, float w) { return clamp((min(x + w * .5, half_) - max(x - w * .5, -half_)) / w, 0., 1.); }
${YULE ? STRINGS : ''}float hRough = .85, hGlass = 0.; vec3 hLamp = vec3(0.);
vec3 hSurface() {
  if (vFar.x > .5) { hRough = .9;${YULE ? ' hLamp = farString(vFar.w - vFarWall.y, max(fwidth(vFar.w), 1e-3));' : ''} return vFarPaint; }
  if (uHomeNight.x > 0.) { // the windows of the near house, as many of them lit, each over the pixels it covers; and its string of lights
    float wide = vFarWall.x * 2., n = max(1., floor(wide / 3.1)), x = (vFar.z / wide + .5) * n, s = floor(vFar.w / 2.8), each = floor(x) + 7. * s + (vFarWall.x > 5. ? 31. : 0.); vec2 w = max(fwidth(vFar.zw), 1e-3);
    float r = fract(sin((each + vFar.y * 311.) * 12.9898) * 43758.5453), busy = uHomeNight.y * (.25 + 1.5 * vFarWall.z);
    if (r < busy && s >= 0. && s * 2.8 + 2.3 < vFarWall.y) hLamp = mix(vec3(1., .60, .27), vec3(1., .74, .46), fract(r * 37.)) * (.5 + .9 * fract(r * 91.)) * 1.3 * hSpan((fract(x) - .5) * wide / n, .62, w.x) * hSpan(vFar.w - s * 2.8 - 1.5, .66, w.y);
${YULE ? '' : '    if (vFarWall.w > .5) hLamp += mean(floor(vFarWall.w) - 1.) * 5. * fract(vFarWall.w) * hSpan(vFar.w - vFarWall.y + .1, .18, w.y) * min(uHomeFestive, 1.);\n'}    hLamp *= uHomeNight.x;
  }${YULE ? '\n  hLamp += farString(vFar.w - vFarWall.y + .1, max(fwidth(vFar.w), 1e-3));' : ''}
  // Windows by day, each over the pixels it covers: from two kilometres on they are a shade on the wall, from two hundred metres one can count them.
  float wide = vFarWall.x * 2., n = max(1., floor(wide / 3.1)), s = floor(vFar.w / 2.8); vec2 w = max(fwidth(vFar.zw), 1e-3);
  float pane = s >= 0. && s * 2.8 + 2.3 < vFarWall.y ? hSpan((fract((vFar.z / wide + .5) * n) - .5) * wide / n, 1.05, w.x) * hSpan(vFar.w - s * 2.8 - 1.5, 1.3, w.y) : 0.;
  return mix(vFarPaint * (vFar.w > vFarWall.y - .3 ? .7 : .97), vec3(.035, .042, .052), pane * .9);
}`;

export const FAR_HOUSE = { key: 'homes-far-3', vertex: VERTEX, call: 'farVertex(position)', fragment: FRAGMENT, noise: 'vFar.y', own: 'vFar.y' };

/** Trees of a home by its row alone, where NATURE's have not come yet: one behind the house, one at the street, lumps of six sides. */
const SIDES = 6, RINGS = 4;
export function buildFarCrowns() {
  const pos = [], idx = [];
  for (let tree = 0; tree < 2; tree++) {
    const at = (ring, side) => { pos.push(ring, side, tree); return pos.length / 3 - 1; }, rows = [[at(0, 0)], ...[1, 2].map((r) => Array.from({ length: SIDES }, (_, i) => at(r, i))), [at(RINGS - 1, 0)]];
    for (let i = 0; i < SIDES; i++) { const j = (i + 1) % SIDES, [[low], a, b, [top]] = rows; idx.push(low, a[j], a[i], a[i], a[j], b[j], a[i], b[j], b[i], b[i], b[j], top); }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(new BufferAttribute(new Uint16Array(idx), 1));
  return g;
}
const CROWN_VERTEX = /* glsl */ `
precision highp usampler2D;
uniform highp usampler2D uFarRows; uniform float uFarSpan; uniform vec4 uFarBand, uFarCrown; uniform vec2 uFarFir; // share of homes with a tree behind and at the street, radius, height; share of firs, how bare the others are
uniform vec3 uHomeEye; uniform vec4 uHomeBand; uniform float uHomeK;
attribute vec4 aPage; // as for the houses; what stands is that of NATURE's trees
${GROUND_GLSL}
varying vec4 vCrown; // dice, how high in the crown, fir, bare
varying vec3 vCrownAt;
vec3 hmRoot, hP, hN; float hmH, hmDist; vec4 cAt; vec3 cIn;
float cDice(float a, float b) { return fract(sin(a * 91.7 + b * 47.3) * 9631.7); }
bool crownVertex(vec3 q) {
  hP = vec3(0.); hN = vec3(0., 1., 0.); hmRoot = vec3(0.); hmH = 6.; hmDist = 1e9; cAt = vec4(0.); cIn = vec3(0.);
  int i = int(aPage.z + .5) + gl_InstanceID % ${PAGE};
  uvec4 R = texelFetch(uFarRows, ivec2(i & 1023, i >> 10), 0); if ((R.y >> 30 & 1u) == 0u) return false;
  float dice = float(R.w >> 4 & 4095u) / 4096., back = 1. - q.z, own = cDice(dice, q.z + 1.); if (own > (back > .5 ? uFarCrown.x : uFarCrown.y)) return false;
  float turn = float(R.y & 511u) / 512. * 6.2831853, w = float(R.y >> 9 & 127u) * .25, d = float(R.y >> 16 & 127u) * .25; vec2 f = vec2(sin(turn), cos(turn)), side = vec2(f.y, -f.x);
  float r1 = cDice(dice, 3. + q.z), r2 = cDice(dice, 5. + q.z), r3 = cDice(dice, 7. + q.z), size = .62 + .76 * r3;
  vec2 off = back > .5 ? -f * (d * .5 + 3.5 + 5. * r1) + side * (r2 - .5) * (w + 3.) : f * (d * .5 + 4. + 2.5 * r1) + side * (r2 < .5 ? -1. : 1.) * (w * .5 + .8);
  vec2 p = aPage.xy + vec2(R.x & 65535u, R.x >> 16) / 65536. * uFarSpan + off * uHomeK; float flat_ = distance(p, uHomeEye.xz); if (flat_ > uFarBand.w * uHomeK) return false;
  float y = wfHeight(p, flat_); if (y < -9e3) return false;
  float bend = distance(p, uBendCenter); hmDist = length(vec3((p.x - uHomeEye.x) / uHomeK, y - bend * bend * uBendK - uHomeEye.y, (p.y - uHomeEye.z) / uHomeK));
  float come = mod(aPage.w, 256.) / 255., there = floor(aPage.w / 256.) / 255., up = smoothstep(r1 * .7, r1 * .7 + .3, come) * (1. - smoothstep(r2 * .7, r2 * .7 + .3, there)) * smoothstep(260., 420., hmDist) * (1. - smoothstep(-.06, .0, hmDist / mix(uFarBand.z, uFarBand.w, dice) - 1.));
  if (up <= .01) return false;
  float fir = step(cDice(dice, 11. + q.z), uFarFir.x), bare = (1. - fir) * uFarFir.y, ring = q.x, a = (q.y + .5 * mod(ring, 2.)) / ${SIDES}. * 6.2831853 + dice * 40., bump = .8 + .4 * cDice(q.y + ring * 7., dice);
  float r = (ring < .5 || ring > 2.5 ? 0. : ring < 1.5 ? mix(mix(1., .92, fir), .62, bare) : mix(mix(.8, .5, fir), 1.02, bare)) * bump * uFarCrown.z * size * mix(1., .62, fir) * up, h = (ring < .5 ? mix(.2, .06, fir) : ring < 1.5 ? mix(.46, .16, fir) : ring < 2.5 ? mix(mix(.8, .56, fir), .76, bare) : 1.) * uFarCrown.w * (.8 + .4 * r1) * mix(1., 1.1, fir) * up;
  vec2 out_ = vec2(cos(a), sin(a)); hP = vec3(out_.x * r * uHomeK, h, out_.y * r * uHomeK); hN = normalize(vec3(out_.x * step(.01, r), ring < .5 ? -1. : ring < 1.5 ? .15 : ring < 2.5 ? .75 : 1.6, out_.y * step(.01, r)));
  hmRoot = vec3(p.x, y, p.y); hmH = h; cAt = vec4(cDice(dice, 13. + q.z), clamp(h / uFarCrown.w, 0., 1.), fir, bare); cIn = vec3(out_ * r, h).xzy + vec3(dice * 90.);
  return true;
}
void hmPass() { vCrown = cAt; vCrownAt = cIn; }`;
const CROWN_FRAGMENT = /* glsl */ `
varying vec4 vCrown; varying vec3 vCrownAt; uniform vec3 uFarLeaf; uniform vec4 uHomeNight;
float hRough = .95, hGlass = 0.; vec3 hLamp = vec3(0.);
float cNoise(vec3 p) { return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
vec3 hSurface() {
  // One sees through a bare crown: boughs and twigs go up, so what is there lies in upright strokes, closer below than at the rim.
  float grain = cNoise(vCrownAt * 1.7); if (vCrown.w > .5) { float twigs = .5 * cNoise(vCrownAt * vec3(3.1, .9, 3.1)) + .5 * cNoise(vCrownAt * vec3(7.3, 1.9, 7.3) + 5.); if (twigs < mix(.34, .62, vCrown.y) * vCrown.w) discard; }
  vec3 leaf = mix(uFarLeaf, vec3(.022, .036, .02), vCrown.z) * (.72 + .56 * vCrown.x); leaf = mix(leaf, leaf * vec3(1.25, 1.02, .8), fract(vCrown.x * 7.3) * .5);
  return mix(leaf * mix(.42, 1.12, vCrown.y), mix(leaf, vec3(.092, .078, .066), .65) * mix(.8, 1.05, vCrown.y), vCrown.w) * (.8 + .4 * grain);
}`;
export const FAR_CROWN = { key: 'homes-far-crowns-2', vertex: CROWN_VERTEX, call: 'crownVertex(position)', fragment: CROWN_FRAGMENT, noise: 'vCrown.x', own: 'vCrown.x' };
