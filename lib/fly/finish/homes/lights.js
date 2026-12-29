import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, OneFactor, ShaderMaterial, ZeroFactor } from 'three';
import '../image/chunk.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { FINISH_DOORSTEP_ON, FINISH_XMAS_ON as YULE } from '../../finish-line.js';
import { SEASON_GLSL } from '../nature/season.js';
import { FIGURE as F, FIGURES, SHEET_ROWS } from './garland-kinds.js';
import { BULBS, HOUSE_VERTEX, ROUND } from './house-shader.js';
import { ROW_W, TEXELS, XMAS } from './row.js';

/**
 * Christmas at a home: strings along eaves, gables and porch, nets on the
 * shrubs, the tree and the lit figures on the lawn, a wreath in the gable, and
 * what all of it throws on the grass. Strings are ribbons never thinner than a
 * pixel and a half whose light does not depend on that width, so a street
 * glitters from a mile away and does not crawl. Close by one sees the single
 * bulbs. Two draws, at night only.
 */
/** Pieces and the bits of a home they need. */
const PIECES = { eave: XMAS.eaves, left: XMAS.gables, right: XMAS.gables, ridge: XMAS.ridge, back: XMAS.eaves, backLeft: XMAS.gables, backRight: XMAS.gables, porch: XMAS.porch, shrub: XMAS.shrubs, tree: XMAS.tree, figure: XMAS.figures, wreath: XMAS.gables, cane: XMAS.figures, lawn: 255 };
const AT = Object.fromEntries(Object.keys(PIECES).map((k, i) => [k, i]));
/** What stands together on a lawn; styles.js picks one by number. The last number is the row of candy canes along the kerb. */
export const SCENES = [[F.buck, F.doe, F.fawn, 0], [F.doe, F.buck, -1, 0], [F.sleigh, F.buck, F.buck, 0], [F.snowman, -1, -1, 1], [F.santa, F.gifts, -1, 1], [F.stable, -1, -1, 0], [F.star, F.angel, -1, 0], [F.penguin, F.snowman, -1, 1], [F.joy, F.buck, -1, 0], [F.peace, F.fawn, F.doe, 0]];
const CANES = 7, SHRUBS = 6;

/** position = (piece, a, b), aPart = body or number of its kind. near: what one sees up to a kilometre away; else the strings on the roofs and the tree, which show from everywhere. */
export function buildLights(near) {
  const pos = [], part = [], idx = [];
  const quad = (piece, n) => { const o = pos.length / 3; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(AT[piece], a, b); part.push(n, 0, 0, 0); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const many = (piece, n) => { for (let i = 0; i < n; i++) quad(piece, i); };
  if (near) { many('lawn', 3); quad('porch', 0); many('shrub', SHRUBS); many('figure', 3); quad('wreath', 0); many('cane', CANES); } // the lawn first, so that all the rest lies over it
  else { for (const piece of ['eave', 'left', 'right']) many(piece, 3); for (const piece of ['ridge', 'back', 'backLeft', 'backRight', 'tree']) quad(piece, 0); if (YULE) quad('lawn', 3); } // from a kilometre on the light on the lawn in one piece: from the air it is what makes a street glow
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 4)); g.setIndex(new BufferAttribute(new Uint16Array(idx), 1));
  return g;
}

const list = (type, name, rows) => `const ${type} ${name}[${rows.length}] = ${type}[${rows.length}](${rows.join(', ')});`;
const VERTEX = /* glsl */ `
#include <common>
#include <fly_image>
uniform vec2 uBendCenter; uniform float uBendK;
attribute float aHome; attribute vec4 aPart;
${FINISH_DOORSTEP_ON ? '#define HM_HANGS\n' : ''}${HOUSE_VERTEX}
${ROUND}
${SEASON_GLSL}
${Object.entries(AT).map(([k, v]) => `#define E_${k.toUpperCase()} ${v}`).join('\n')}
${list('uint', 'NEEDS', Object.values(PIECES).map((v) => `${v}u`))}
${list('ivec4', 'SCENE', SCENES.map((s) => `ivec4(${s.join(', ')})`))}
${list('float', 'WIDE', Object.values(FIGURES).map((v) => v.toFixed(2)))}
varying vec4 vString; // metres along, across -1..1, half width in metres, what: 0 string, 1 icicles, 2 ball of bulbs, 3 tree, 4 light on the lawn, 5 figure
varying vec4 vGlow;   // strength, colours, seed, metres a pixel
varying vec4 vLawn;   // on the lawn: where the tree and the figures stand, metres in the home's frame
varying float vSnow;  // how white it is there
vec3 hmWorld(vec3 p) { return vec3((p.x * hmFront.y + p.z * hmFront.x) * uHomeK, p.y, (-p.x * hmFront.x + p.z * hmFront.y) * uHomeK) + hmRoot; }
/** A place on the lawn: the drawn ground there, or as high as the home's own. */
vec3 hmLawn(vec2 p) { vec3 P = hmWorld(vec3(p.x, -hmFloor, p.y)); float y = wfHeight(P.xz, distance(P.xz, uHomeEye.xz)); if (y > -9e3 && abs(y - P.y) < 6.) P.y = y; return P; }
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vString = vGlow = vLawn = vec4(0.); vSnow = 0.;
  int id = int(aHome + .5), e = int(position.x + .5), n = int(aPart.x + .5); float a = position.y, b = position.z * 2. - 1.;
  // Most homes have a few of the pieces: asked before anything is read about the place.
  uint light = texelFetch(uHomeRows, ivec2((id * ${TEXELS}) & ${ROW_W - 1}, (id * ${TEXELS}) / ${ROW_W}) + ivec2(3, 0), 0).z, bits = light >> 8 & 255u;
  if ((bits & NEEDS[e]) == 0u) return; ivec4 scene = SCENE[min(${SCENES.length - 1}, int(light >> 19 & ${YULE ? 15 : 31}u))];
  if (e == E_FIGURE && scene[n] < 0 || e == E_CANE && scene.w == 0) return;
  if (!hmRead(id) || hmDist > uHomeBand.w || hmRise < .5 || e == E_CANE && hmDist > 420.) return;
${YULE ? '  float yule = yuleOn(float(light >> 28), yuleOwn(hmSeed)); if (yule <= 0.) return; if ((light >> 23 & 1u) != 0u) yule *= yuleWave(vec2(float(hR0.x & 65535u), float(hR0.x >> 16)) / 65536.);\n' : ''}  float fade = e >= E_PORCH && e != E_TREE ? 1. - smoothstep(880., 1060., hmDist) : 1.;${YULE ? ' if (e == E_LAWN && n > 2) fade = 1. - fade;' : ''} if (fade <= 0.) return; // the list of homes near by ends behind it
  vec3 A = vec3(0.), B = vec3(0.); vec2 lawn = vec2(1e4); float dim = 0., what = 0., set = float(light >> 16 & 7u), figure = -1.;
  float x0 = s0(hR1.z) * .1, x1 = s1(hR1.z) * .1, deep = b2(hR1.z) * .02, z = hmD * .5, off = s0(hR1.x) > 0. ? -1. : 1.; int kind = int(hR1.z >> 24 & 7u); // off: the side of the yard without the drive
  vec2 tree = vec2(off * hmW * (.18 + .3 * fract(hmSeed * 19.)), z + 5. + 4. * fract(hmSeed * 7.)), herd = vec2(off * hmW * (.02 + .10 * fract(hmSeed * 29.)), z + 2.7 + 1.4 * fract(hmSeed * 23.));
  bool gabled = e == E_WREATH; if (gabled) { // the foremost gable that looks at the street
    if (fract(hmSeed * 37.) > .45) return; n = (hR3.x >> 24 & (F_ON | F_BACK | F_HIP)) == (F_ON | F_BACK) ? 2 : (hR3.x >> 16 & (F_ON | F_BACK | F_HIP)) == (F_ON | F_BACK) ? 1 : 0;
  }
  if (e < E_PORCH || gabled) hmPrism(n);
  if (gabled) {
    if (pX || pHip > 0. || pB < 1.6) return; figure = fract(hmSeed * 43.) < .72 ? ${F.wreath}. : ${F.flake}.; A = B = hmWorld(vec3(pC.x, pY1 + pB * pS * .16, pC.y + pL + .16));
  } else if (e < E_PORCH) {
    float way = 1.; if (e >= E_BACK) { if (!hmRound(hmSeed)) return; way = -1.; e = e == E_BACK ? E_EAVE : e == E_BACKLEFT ? E_LEFT : E_RIGHT; } // many go all the way round the house
    if (!pOn) return;
    float T = .13, eaveY = pY1 - pOver * pS + T + .03, ridgeY = pY1 + pB * pS + T + .05, end = pL + (pHip > 0. ? pOver : pVerge) + .06, q = pB + pOver + .07; // the bulbs stand on the edge of the roof, where one sees them from above too
    if (e == E_EAVE) { // the eave that looks at the street
      if (pX) { A = vec3(-end, eaveY, q); B = vec3(end, eaveY, q); } else if (pHip > 0.) { A = vec3(-q, eaveY, end); B = vec3(q, eaveY, end); } else return;
      if (n == 0 && !pX) return;
      if ((bits & ${XMAS.icicles}u) != 0u) what = 1.;
    } else if (e != E_RIDGE) { // the front gable, or the two gables beside the street front
      if (pHip > 0.) return; float s = e == E_LEFT ? -1. : 1.;
      if (!pX) { A = vec3(s * q, eaveY, end); B = vec3(0., ridgeY, end); } else { A = vec3(s * end, eaveY, q); B = vec3(s * end, ridgeY, 0.); }
    } else { if (n > 0) return; float r = pHip > 0. ? pL - pB : end; A = pX ? vec3(-r, ridgeY + .05, 0.) : vec3(0., ridgeY + .05, -r); B = -A; B.y = A.y; }
    A.z *= way; B.z *= way; A.xz += pC; B.xz += pC; A = hmWorld(A); B = hmWorld(B);
  } else if (e == E_PORCH) {
    if (kind != PORCH_SHED && kind != PORCH_WIDE) return; vec3 door = hmDoor(); float ya = min(door.y + .16, 3.1), yb = ya - (door.y < 3.6 ? deep * door.z * .5 : .16 * deep + .06); z = door.x; A = hmWorld(vec3(x0 - .22, yb + .06, z + deep + .38)); B = hmWorld(vec3(x1 + .22, yb + .06, z + deep + .38));
  } else if (e == E_SHRUB) {${FINISH_DOORSTEP_ON ? ' if (hmOut(hmAt)) return;' : ''}
    float t = (float(n) + .5) / ${SHRUBS}., x = mix(-hmW * .5, hmW * .5, t); if (x > x0 - .7 && x < x1 + .7) return;
    if ((hR3.x >> 16 & 8u) != 0u && abs(x - s0(hR1.x) * (hmTold ? hmUnit : .1)) < b1(hR1.x) * (hmTold ? hmUnit * .5 : .03) + .4) return;
    what = 2.; lawn = vec2(x, z + .95);
  } else if (e == E_TREE) { what = 3.; lawn = tree; }
  else if (e == E_LAWN) { // in three pieces, for it lies on the ground
    float out_ = min(b3(hR3.w) * .25 + 1., 13.); dim = ${YULE ? 'n > 2 ? b * .5 + .5 : ' : ''}(float(n) + b * .5 + .5) / 3.; what = 4.;
    vString.xyz = vec3((a * 2. - 1.) * (hmW * .5 + 4.), dim * out_ - .3, a * 2. - 1.); lawn = vec2(vString.x, vString.y + z); vLawn = vec4(tree, herd) - vec4(0., z, 0., z);
  } else if (e == E_CANE) {
    float x = mix(-.5, .5, (float(n) + .5) / ${CANES}.) * (hmW + 2.), reach = b3(hR3.w) * .25; if (reach < 5. || (hR3.x >> 16 & 8u) != 0u && abs(x - s0(hR1.x) * (hmTold ? hmUnit : .1)) < b1(hR1.x) * (hmTold ? hmUnit * .5 : .03) + .7) return;
    figure = ${F.cane}.; lawn = vec2(x, z + reach * .82);
  } else { figure = float(scene[n]); float i = float(n), k = scene.x == ${F.sleigh} ? 2.3 : 1.7; lawn = herd + vec2(off * i * k, 1.3 * (fract(hmSeed * 61. + i * .37) - .3)); }
  if (lawn.x < 9e3) A = B = hmLawn(lawn);
  float d1 = distance(hmRoot.xz, uBendCenter), drop = d1 * d1 * uBendK; A.y -= drop; B.y -= drop;
  vec3 P = mix(A, B, a), eye = vec3((uHomeEye.x - P.x) / uHomeK, uHomeEye.y - P.y, (uHomeEye.z - P.z) / uHomeK); float far = length(eye), px = max(flyPx(far) / flyRenderPx(), 1e-4), close_ = .10 + 1.1 * px; eye /= far;
  float len = length(vec3((B.x - A.x) / uHomeK, B.y - A.y, (B.z - A.z) / uHomeK));
  if (figure >= 0.) {
    float wide = WIDE[int(figure + .5)]; bool flat_ = e == E_WREATH; vec3 right = flat_ ? vec3(hmFront.y, 0., -hmFront.x) : normalize(cross(vec3(0., 1., 0.), eye)); if (fract(hmSeed * 71. + float(n) * .31) < .5 && figure < 4.) a = 1. - a; // deer look both ways
    P = A + vec3(right.x * uHomeK, 0., right.z * uHomeK) * (position.y - .5) * wide; P.y += (b * .5 + (flat_ ? 0. : .47)) * wide;
    vString = vec4((mod(figure, 8.) + mix(.01, .99, a)) / 8., (floor(figure / 8.) + mix(.99, .01, b * .5 + .5)) / ${SHEET_ROWS}., 0., 5.);
  } else if (what > 3.5) { vString.w = 4.; close_ = .5 + far * .004; }
  else if (what > .5 && what < 1.5) {
    float w = max(.26, .8 * px); P.y += (b - 1.) * w + .02; vString = vec4(a * len, b, w, 1.);
  } else if (what < .5) {
    vec3 dir = vec3((B.x - A.x) / uHomeK, B.y - A.y, (B.z - A.z) / uHomeK) / max(len, .01), side = normalize(cross(dir, eye)); float w = max(.15, .8 * px);
    side *= w * b; P += vec3(side.x * uHomeK, side.y, side.z * uHomeK); vString = vec4(a * len, b, w, 0.);
  } else {
    vec3 right = normalize(cross(vec3(0., 1., 0.), eye)); float h = what > 2.5 ? 3.4 + 2.8 * fract(hmSeed * 31.) : .95, r = what > 2.5 ? h * .38 : .55, wide = max(r, 1.1 * px), tall = max(h, 1.6 * px);
    P = A + vec3(right.x * uHomeK, 0., right.z * uHomeK) * (a * 2. - 1.) * wide; P.y += (b * .5 + .5) * (tall + .3) ; vString = vec4((a * 2. - 1.) * wide, (b * .5 + .5) * (tall + .3), what > 2.5 ? h : r, what);
  }
  P += vec3(eye.x * uHomeK, eye.y, eye.z * uHomeK) * close_; // clear of the gutter or the wall it hangs on, which would cut it into dashes
  vGlow = vec4((1. - smoothstep(uHomeBand.z * .9, uHomeBand.w, hmDist)) * (1. - dim * dim) * fade${YULE ? ' * yule' : ''}, set, hmSeed + float(n + e * 7) * .013, px);
  if (what > 3.5) vSnow = smoothstep(.25, .6, natSeason(hmRoot.y).w);
  if (what > 3.5) vGlow.z = ((bits & ${XMAS.eaves | XMAS.gables | XMAS.shrubs}u) != 0u ? 1. : 0.) + ((bits & ${XMAS.tree}u) != 0u ? 2. : 0.) + ((bits & ${XMAS.figures}u) != 0u ? 4. : 0.);
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
}`;

/** A string of bulbs: x metres along it, v across (-1..1) a ribbon of half width w, px metres a pixel; alive under a third: it glimmers. Needs uHomeNight. */
export const STRING_GLSL = /* glsl */ `
float lh(float n) { return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
float lh2(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
${BULBS}
/** Bulbs of one colour stand together in runs that grow with the distance, so a string of many colours never melts into white. */
vec3 runs(float set, float x, float px, float seed) {
  float n = max(0., log2(px * 3.4 / .30)), k = floor(n), a = .30 * exp2(k);
  return mix(mix(bulb(set, lh(floor(x / a) * 1.7 + seed)), bulb(set, lh(floor(x / a * .5) * 1.7 + seed)), smoothstep(.25, .75, n - k)), mean(set) * 1.5, .30 * smoothstep(.10, .30, px)); // and a little of all of them, or the blue ones would read as gaps
}
// Some strings glimmer, bulb by bulb and slowly; none goes dark.
#define GLIMMER(i) (alive < .34 ? .82 + .18 * sin(uHomeNight.w * (.9 + 1.1 * lh((i) + 5.)) + lh(i) * 6.28) : 1.)
vec3 hmString(float set, float x, float v, float w, float px, float seed, float alive) {
  const float GAP = .30; float i = floor(x / GAP), u = (fract(x / GAP) - .5) * GAP, one = 1. - smoothstep(.07, .16, px), r2 = u * u + v * v * w * w, soft = .0012 + px * px * .16;
  float dot_ = exp(-r2 / soft) * 15. * .0012 / soft + exp(-r2 / .012) * 1.1, line = .34 / w * max(0., 1. - v * v); // the bulb and its halo; the same light spread over the ribbon
  return mix(runs(set, x, px, seed) * line, bulb(set, lh(i * 1.7 + seed)) * dot_, one) * GLIMMER(floor(x / max(GAP, px * 5.)));
}`;

const FRAGMENT = /* glsl */ `
${YULE ? 'uniform vec4 uHomeYule; ' : ''}uniform vec4 uHomeNight; uniform sampler2D uFigures;
varying vec4 vString, vGlow, vLawn; varying float vSnow;
${STRING_GLSL}
void main() {
  float set = floor(vGlow.y + .5), px = vGlow.w, seed = floor(vGlow.z * 60.), alive = lh(floor(vGlow.z * 40.) + 3.); vec3 c;
  vec3 lit = texture2D(uFigures, vString.xy).rgb; // asked here for all: a picture needs its neighbours' places
  if (vString.w > 4.5) c = lit * mix(3.4, 2.4, smoothstep(.03, .3, px));
  else if (vString.w > 3.5) { // on the grass: from the strings above, from the tree, from the figures
    float on = floor(vGlow.z + .5), z = vString.y; vec2 p = vString.xy, t = p - vLawn.xy, f = (p - vLawn.zw) * vec2(.6, 1.); vec3 hue = mean(set);
    float eaves = mod(on, 2.) * .95 / (1. + z * z * .10) * smoothstep(-.3, 1.2, z), tree = step(1.5, mod(on, 4.)) * 1.5 * exp(-dot(t, t) / 9.), herd = step(3.5, on) * 1.1 * exp(-dot(f, f) / 7.);
    float blades = mix(1., .72 + .56 * lh2(floor(p * 5.)), 1. - smoothstep(.03, .12, px));
    c = mix(vec3(.21, .22, .13) * blades, vec3(.80), vSnow) * (hue * (eaves + tree) + vec3(1., .62, .30) * herd) * (1. - smoothstep(.5, 1., abs(vString.z)));
  } else if (vString.w < .5) c = hmString(set, vString.x, vString.y, vString.z, px, seed, alive);
  else if (vString.w < 1.5) { // icicles hang from the eave, long and short by turns
    const float GAP = .17; float i = floor(vString.x / GAP), u = (fract(vString.x / GAP) - .5) * GAP, down = (.5 - .5 * vString.y) * 2. * vString.z, len_ = mix(.25, 1., lh(i * 3.1 + seed)) * 2. * vString.z, one = 1. - smoothstep(.05, .12, px);
    float bead = exp(-(u * u + pow((fract(down / .11) - .5) * .11, 2.)) / .0007) * 7. + exp(-u * u / .0022) * .5, far_ = .9 * smoothstep(1., .1, down / (2. * vString.z));
    c = runs(set, vString.x, px, seed) * mix(far_, bead * step(down, len_), one) * GLIMMER(i);
  } else {
    vec2 p = vString.xy; bool tree = vString.w > 2.5; float h = tree ? vString.z : vString.z * 1.7, up = clamp(p.y / h, 0., 1.);
    float w = tree ? h * .33 * (1. - up) * (1. + .16 * sin(up * 34. + 1.3 * sign(p.x))) + .05 : sqrt(max(0., 1. - pow(up * 2. - 1., 2.))) * vString.z;
    float inside = smoothstep(w + px, w - .02, abs(p.x)) * step(0., p.y) * step(p.y, h + px), one = 1. - smoothstep(.08, .26, px), cell = max(.24, px * 3.2);
    vec2 q = p / cell, id = floor(q), f = (fract(q) - .5 - (vec2(lh2(id + vGlow.z * 31.), lh2(id + 7.)) - .5) * .6) * cell; float r2 = dot(f, f), s2 = pow(cell / .24, 2.);
    float core = exp(-pow(p.x / max(w, .05), 2.) * 2.2) * mix(1.15, .55, up); // strings lie close round the trunk and light the needles from within
    vec3 hue = bulb(set, lh2(id + 3.)), wash = mix(mean(set), vec3(1., .60, .24), .35);
    c = (hue * (exp(-r2 / (.0010 * s2)) * mix(1.6, 12., one) + exp(-r2 / (.009 * s2)) * 1.0) * GLIMMER(lh2(id) * 91.) + wash * core * mix(1.05, .42, one) + vec3(.004, .014, .006)) * inside;
    if (tree) { vec2 a = abs(p - vec2(0., h)); float r = max(.16, px); c += vec3(1., .82, .45) * (exp(-dot(a, a) / (r * r * .5)) * 5. + .5 * exp(-min(a.x, a.y) / (r * .18)) * exp(-(a.x + a.y) / (r * 1.6))); } // the star
  }
  gl_FragColor = vec4(c * vGlow.x * ${YULE ? 'uHomeYule.z' : 'uHomeNight.x'}, 0.);
}`;

export function createLightsMaterial(uniforms, band) {
  const shared = { ...uniforms, uHomeBand: band };
  shareBendUniforms(shared);
  const m = new ShaderMaterial({ name: 'homes-lights', uniforms: shared, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, toneMapped: false });
  Object.assign(m, { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
  return m;
}
