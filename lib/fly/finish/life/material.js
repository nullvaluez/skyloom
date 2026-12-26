import { CustomBlending, DstColorFactor, LessDepth, MeshStandardMaterial, OneFactor, ShaderMaterial, Vector2, Vector4, ZeroFactor } from 'three';
import { hdrGuardSurface } from '../../hdr-guard.js';
import { applyBendAnchor, shareBendUniforms } from '../../toy-world/world-bend.js';
import { AIR_GLSL } from '../landmarks/air.js';
import { CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import '../image/chunk.js';
import { cloudVeil } from '../image/veil.js';
import { TEXELS } from './table.js';

/** From the state table and the model's film to a vertex: lP (metres from its own place, x and z in scene units), lN, lRoot, lFar. */
const VERTEX = /* glsl */ `
attribute float aWho; attribute vec4 aBent, aCoat, aBone;
uniform highp sampler2D uLife, uFilm; uniform vec4 uLifeOf, uLifeBand; uniform vec3 uLifeEye; uniform float uLifeK; // what its numbers are measured in, least width in pixels, length of the thing itself, - | from, to (m)
vec3 lP, lN, lRoot, lMove, lTint = vec3(1.); float lFar, lSeen, lDice, lGone; uniform vec2 uLifeHow; // 1: hangs, only its rope follows the slope, 2: rock, laid over it | gores and mouth of a balloon
vec4 lState(int i) { int who = int(aWho + .5); return texelFetch(uLife, ivec2((who & 63) * ${TEXELS} + i, who >> 6), 0); }
mat3x4 lBone(int b, float row) { int y = int(row + .5); return mat3x4(texelFetch(uFilm, ivec2(b * 3, y), 0), texelFetch(uFilm, ivec2(b * 3 + 1, y), 0), texelFetch(uFilm, ivec2(b * 3 + 2, y), 0)); }
mat3x4 lPose(vec4 clip) { float f = clip.z * clip.y, i = floor(f), j = i + 1. >= clip.y ? 0. : i + 1.; f -= i; float w = aBone.z / 255.; int a = int(aBone.x + .5), b = int(aBone.y + .5); mat3x4 m = lBone(a, clip.x + i) * ((1. - f) * w) + lBone(a, clip.x + j) * (f * w); if (w < .996) m += lBone(b, clip.x + i) * ((1. - f) * (1. - w)) + lBone(b, clip.x + j) * (f * (1. - w)); return m; }
bool lifeVertex() {
  vec4 at = lState(0), turn = lState(1), A = lState(2), B = lState(3); lRoot = at.xyz; lSeen = at.w; lDice = B.w; if (lSeen <= 0.) return false;
  lFar = length((lRoot - uLifeEye) / vec3(uLifeK, 1., uLifeK)); if (lFar < uLifeBand.x || lFar >= uLifeBand.y) return false; vec4 went = lState(4); lMove = went.xyz; lGone = went.w; if (uLifeHow.x > 1.5) { lTint = went.xyz * 2.; lMove = vec3(0.); } float kind = floor(aBent.w * 127. + .5);
  float mixed = A.w; mat3x4 m = mixed < .999 ? lPose(vec4(A.xyz, 0.)) * (1. - mixed) : mat3x4(0.); if (mixed > .001) m += lPose(vec4(B.xyz, 0.)) * mixed;
  vec4 p = vec4(position * uLifeOf.x, 1.); vec3 q = p * m, n = vec4(aBent.xyz, 0.) * m;
  float px = uLifeOf.y * flyPx(lFar) / (uLifeOf.z * turn.w), grow = clamp(px, 1., 2.2); lSeen *= clamp(3.2 - px, 0., 1.); if (kind == 12.) { float w = flyPx(lFar); grow = 1.; if (uLifeHow.y > .5) { lSeen *= smoothstep(.17, .09, w); if (lSeen <= 0.) return false; q += normalize(n + 1e-6) * max(0., .45 * w - .013); } else q.xy *= max(1., .9 * w / .06); } if (kind == 19.) { q *= max(1., 1.9 * flyPx(lFar) / uLifeOf.x); grow = 1.; lSeen = 1.; } /* never thinner than a pixel: a lift's rope runs through its own zero, a balloon's lines do not */ q *= turn.w * grow; if (uLifeHow.x > .5 && kind != 12.) { if (uLifeHow.x > 1.5) { q.y -= q.z * tan(turn.y) + q.x * tan(turn.z); turn.z = 0.; } turn.y = 0.; } // rock is laid over a slope, it does not lean
  float sy = sin(turn.x), cy = cos(turn.x), sp = sin(turn.y), cp = cos(turn.y), sr = sin(turn.z), cr = cos(turn.z); // roll about the nose, pitch about the wings, then the way it looks
  q = vec3(cr * q.x + sr * q.y, -sr * q.x + cr * q.y, q.z); n = vec3(cr * n.x + sr * n.y, -sr * n.x + cr * n.y, n.z);
  q = vec3(q.x, cp * q.y - sp * q.z, sp * q.y + cp * q.z); n = vec3(n.x, cp * n.y - sp * n.z, sp * n.y + cp * n.z);
  lP = vec3(cy * q.x - sy * q.z, q.y, sy * q.x + cy * q.z) * vec3(uLifeK, 1., uLifeK); lN = normalize(vec3(cy * n.x - sy * n.z, n.y, sy * n.x + cy * n.z)); return true;
}`;

const FRAGMENT = /* glsl */ `
varying vec4 vCoat; varying vec3 vRest, vLifeN; varying vec4 vOwn; uniform vec4 uLifeOf; uniform vec2 uLifeHow; uniform vec3 uLifeAir; uniform float uLifeNight; // colour and open sky | place in the model | flag, dice, seen, how far its wake has run
vec3 lThrough = vec3(0.); // what shines through a cloth
const vec3 SILK[12] = vec3[12](vec3(.55, .02, .02), vec3(.80, .20, .01), vec3(.85, .52, .02), vec3(.80, .74, .60), vec3(.02, .20, .06), vec3(.02, .33, .36), vec3(.01, .07, .32), vec3(.10, .02, .22), vec3(.50, .02, .16), vec3(.03, .03, .035), vec3(.28, .50, .03), vec3(.16, .38, .66));
float lh(vec3 p) { p = fract(p * vec3(.1031, .103, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float lCells(vec3 p, out float edge) { vec3 i = floor(p), f = p - i; float a = 9., b = 9., id = 0.; for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 o = vec3(x, y, z), q = i + o; vec3 c = o + .5 + .38 * (vec3(lh(q), lh(q + 7.7), lh(q + 3.1)) * 2. - 1.) - f; float d = dot(c, c); if (d < a) { b = a; a = d; id = lh(q + 1.3); } else if (d < b) b = d; } edge = sqrt(b) - sqrt(a); return id; }
float lNoise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(lh(vec3(i, 1.)), lh(vec3(i + vec2(1., 0.), 1.)), f.x), mix(lh(vec3(i + vec2(0., 1.), 1.)), lh(vec3(i + 1., 1.)), f.x), f.y); }
/** A balloon's cloth: a pattern by rule out of its number, no two alike; load tapes between the gores and seams across them. */
vec3 lSilk(float d, float px, out float tape) {
  float n = floor(uLifeHow.y), mouth = fract(uLifeHow.y), y = (vRest.y / uLifeOf.x - mouth) / (1. - mouth), u = atan(vRest.z, vRest.x) * .15915494 + .5, gore = floor(u * n), q = u * n - gore, r = length(vRest.xz);
  float h = fract(d * 13.17), kind = floor(fract(d * 7.31) * 9.), many = 2. + floor(fract(d * 3.7) * 2.), k; int a = int(fract(d * 5.77) * 12.), b = (a + 1 + int(fract(d * 9.13) * 10.)) % 12, c = (b + 3 + int(h * 7.)) % 12; if (c == a) c = (c + 1) % 12;
  if (kind < 1.) k = mod(gore, many); else if (kind < 2.) k = mod(floor(y * (7. + 5. * h)), many); else if (kind < 3.) k = mod(gore + floor(y * n * .55), 3. + floor(h * 2.) * 3.) < 2. ? 0. : 1.; else if (kind < 4.) k = mod(floor(y * 10. + abs(mod(gore, 4.) + q - 2.) * .9), many);
  else if (kind < 5.) k = y > .58 ? mod(gore, 2.) : y > .50 ? 2. : 0.; else if (kind < 6.) k = mod(gore + floor(y * 12.), 2.); else if (kind < 7.) k = y > .38 && y < .62 ? 1. + step(abs(y - .5), .035) : 0.; else if (kind < 8.) k = mod(floor(y * 9. + gore * .5) + floor(y * 9. - gore * .5), 2.); else k = -1.;
  vec3 s = k < -.5 ? SILK[int(mod(gore, 6.) * 1.99) % 12] : k < .5 ? SILK[a] : k < 1.5 ? SILK[b] : SILK[c]; if (y > .955) s = SILK[b]; if (y < .035) s = vec3(.05);
  float w = r * 6.2831853 / n, e = min(q, 1. - q) * w; tape = (1. - smoothstep(.03, .06 + px, e)) * smoothstep(.5, .08, px); float across = abs(fract(vRest.y / 1.35) - .5) * 1.35; tape = max(tape, .35 * (1. - smoothstep(.02, .04 + px, .675 - across)) * smoothstep(.3, .05, px)); return s;
}
vec3 lHue(float h, float dark) { vec3 c = clamp(abs(fract(h + vec3(0., .667, .333)) * 6. - 3.) - 1., 0., 1.); return mix(vec3(.5), c * c, .85) * dark; }
vec3 lifeCoat(int flag, out float rough, out vec3 glow) {
  vec3 c = vCoat.rgb; rough = .88; glow = vec3(0.); float px = max(length(dFdx(vRest)), length(dFdy(vRest)));
  if (flag == 1) rough = .34; else if (flag == 8) rough = .06; else if (flag == 3) { glow = c * 6.; }
  else if (flag == 4) { float legs = smoothstep(.95, .7, vRest.y), s = mix(vRest.z * 9.5 + 1.6 * sin(vRest.y * 5.) * vRest.z, vRest.y * 17., legs) + .5 * sin(vRest.x * 7. + vRest.y * 3.), w = 9.5 * px; c = mix(mix(vec3(.54, .515, .46), vec3(.022, .019, .018), smoothstep(-.18 - w, .18 + w, sin(s * 3.1416) + .08)), vec3(.19, .175, .155), smoothstep(.25, .8, w)); }
  else if (flag == 5) { float e; float id = lCells(vRest * 4.1, e), w = 4.1 * px; c = mix(vec3(.62, .47, .28), mix(vec3(.24, .105, .035), vec3(.33, .15, .05), id), smoothstep(.07 - w, .13 + w, e) * smoothstep(1.2, .3, w)); c = mix(c, vec3(.36, .22, .11), smoothstep(.4, 1.2, w)); }
  else if (flag == 14) { float tape; c = lSilk(vOwn.y, px, tape); c *= 1. - .62 * tape; rough = .55; float y = vRest.y / uLifeOf.x; lThrough = c * (1. - .5 * tape); glow = mix(c, vec3(.55, .42, .26), .22) * vec3(1.7, .86, .34) * vOwn.w * (.42 + 2.6 * exp(-4.2 * max(0., y - .06))) * 1.5; } // a burner makes a lantern of it, brightest round the mouth
  else if (flag == 2) { lThrough = c; rough = .8; }
  else if (flag == 9) { if (vOwn.w < .05) discard; glow = mix(vec3(34., 15., 3.6), vec3(2.4, 5., 18.), smoothstep(.9, .2, fract(vRest.y))) * vOwn.w; c = vec3(0.); }
  else if (flag == 13) { glow = c * uLifeNight * (vRest.y < .2 ? .16 * exp(vRest.z * .10) : 7.); if (vRest.y < .2) { flyHashed(); if (uLifeNight < .02 || flyDither() > .6 * exp(vRest.z * .10 + .4)) discard; } }
  else if (flag == 11) { float back = max(0., vRest.z), n = .6 * lNoise(vec2(vRest.x * 1.1, vRest.z * .55 + vOwn.w * .55)) + .4 * lNoise(vec2(vRest.x * 2.9, vRest.z * 1.7 + vOwn.w * 1.7)); flyHashed(); if (flyDither() > smoothstep(.28, .75, n) * exp(-back / uLifeOf.x * 2.6) * .9) discard; rough = .7; }
  else if (flag == 15) { float n = lNoise(vRest.xz * 1.4 + vRest.y); flyHashed(); if (flyDither() > vOwn.w * (.25 + .5 * n)) discard; }
  else if (flag == 16) { // tuff: beds that run through all of it, the rain's streaks, the holes of doves
    float n = lNoise(vRest.xz * .16), bed = lNoise(vec2(vRest.y * .85 + n * 2.4, 3.7)), fine = lNoise(vec2(vRest.y * 5.3 + n * 6., 9.1)); vec3 rn = normalize(cross(dFdx(vRest), dFdy(vRest)) + 1e-6); float az = floor(atan(rn.z, rn.x) * 1.27324 + .5) * .785398, u = dot(vRest.xz, vec2(-sin(az), cos(az)));
    c *= mix(vec3(1.02, .985, .95), vec3(1.), bed) * (.84 + .27 * bed) * mix(1., .86 + .28 * fine, smoothstep(.7, .1, px)) * (.84 + .32 * lNoise(vec2(u * .8 + az * 9., vRest.y * .10)));
    if (px < .5 && abs(rn.y) < .6 && vRest.y > 2.) { vec2 q = vec2(u / 1.1, vRest.y / 1.25), i = floor(q), f = abs(q - i - .5) * vec2(1.1, 1.25); float there = step(lh(vec3(i, az)), .72 * smoothstep(.76, .80, lNoise(vec2(u * .24 + az * 5.1, floor(vRest.y / 3.75) * 2.7 + vOwn.y))) * step(fract(vRest.y / 3.75), .667)); c *= 1. - .88 * there * (1. - smoothstep(.17, .17 + px, f.x)) * (1. - smoothstep(.22, .22 + px, f.y)) * smoothstep(.5, .15, px); }
    rough = .96; }
  else if (flag == 18 && uLifeHow.x > 2.5) { // a lake of lava: a black skin in plates that drift apart, and what shines between them
    float t = uLifeAir.z, a = atan(vRest.z, vRest.x), r = length(vRest.xz / vec2(1., .72)) / uLifeOf.x + .11 * lNoise(vec2(a * 2. + vOwn.y, 3.)) + .04 * lNoise(vRest.xz * .6); flyHashed(); if (flyDither() > smoothstep(1., .94, r)) discard;
    vec2 q = vRest.xz * .26 + vec2(t * .011, -t * .007) + .8 * vec2(lNoise(vRest.xz * .16 + t * .013), lNoise(vRest.zx * .16 - t * .010)); float e, id = lCells(vec3(q, t * .010), e), seam = smoothstep(.15 + .26 * px, .015, e), hot = lNoise(q * .55 + 9.), edge = smoothstep(.80, .92, r) * lNoise(vec2(a * 9., t * .4));
    c = vec3(.021, .018, .017) * (.6 + .8 * id); rough = .55; glow = vec3(1.1, .075, .008) * (.35 + .65 * id) * hot + mix(vec3(2.6, .20, .018), vec3(17., 4.8, .62), seam * hot) * (seam * (.25 + .75 * hot) + .8 * edge); }
  else if (flag == 18) { // a waterhole: brown water that holds the sky, mud trodden round it, grass running into the mud
    float a = atan(vRest.z, vRest.x), r = length(vRest.xz / vec2(1., .72)) / uLifeOf.x + .34 * (lNoise(vec2(cos(a), sin(a)) * 1.7 + vOwn.y * 9.) - .35) + .10 * lNoise(vRest.xz * .5 + vOwn.y) + .04 * lNoise(vRest.xz * 1.9), wet = smoothstep(.56, .53, r); flyHashed(); if (flyDither() > smoothstep(1.02, .66, r + .22 * lNoise(vRest.xz * .9 + 5.))) discard;
    c = mix(mix(vec3(.090, .062, .036), vec3(.20, .142, .082), smoothstep(.55, .92, r)) * (.72 + .5 * lNoise(vRest.xz * 2.3)), vec3(.105, .080, .048), wet); rough = mix(mix(.42, .96, smoothstep(.55, .70, r)), .21, wet); }
  else if (flag == 19) { if (vOwn.w < .02) discard; c = vec3(0.); // somebody answers: by day a mirror that catches the sun, by night a warm lamp
#ifdef FLY_IMAGE
    glow = mix(flyF.sunE.rgb * 7., vec3(95., 56., 24.), uLifeNight) * vOwn.w;
#else
    glow = vec3(20.) * vOwn.w;
#endif
  }
  else if (flag == 6) c *= lHue(fract(vOwn.y * 7.13), .7); else if (flag == 7) c *= lHue(fract(vOwn.y * 13.7 + .4), .35);
  return c;
}`;

/** Thin cloth: its shaded side is lit from behind, and glows most where one looks through it at the sun. */
const THROUGH = /* glsl */ `
#ifdef FLY_IMAGE
if (lThrough.g + lThrough.r > 0.) {
  float tall = length(viewMatrix[1].xyz); vec3 toSun = normalize((viewMatrix * vec4(flyF.sunDir.x, flyF.sunDir.y / tall, flyF.sunDir.z, 0.)).xyz), eye = normalize(vViewPosition), face = normalize(vLifeN); face *= dot(face, eye) < 0. ? -1. : 1.;
  float back = max(0., dot(face, -toSun)), at = max(0., dot(-eye, toSun)); at *= at; totalEmissiveRadiance += pow(lThrough, vec3(1.25)) * flyF.sunE.rgb * RECIPROCAL_PI * (.30 * back + .08 + .75 * at * at * at * smoothstep(-.1, .5, back));
}
#endif
`;

const HIDE = 'gl_Position = vec4(2., 2., 2., 1.); return;';
const once = (text, from, to) => { if (text.split(from).length !== 2) throw new Error(`life: anchor ${from}`); return text.replace(from, () => to); };

/** The one material of everything that lives. own: the model's film, size and band of distances. */
export function createLifeMaterial(own) {
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0, side: 2 }); m.name = 'life'; m.defines.FLY_MOVES = ''; applyBendAnchor(m); const before = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer); Object.assign(shader.uniforms, own);
    let v = once(shader.vertexShader, '#include <batching_pars_vertex>', `#include <fly_image>\n${VERTEX}\nvarying vec4 vCoat, vOwn; varying vec3 vRest, vLifeN;`).replace('#include <batching_vertex>', '');
    v = once(v, '#include <uv_vertex>', `#include <uv_vertex>\nmat4 instanceMatrix = mat4(1.); if (!lifeVertex()) { ${HIDE} } instanceMatrix[3].xyz = lRoot; vCoat = vec4(aCoat.rgb * aCoat.rgb * (aBent.w * 127. > 15.5 && aBent.w * 127. < 16.5 ? lTint : vec3(1.)), aCoat.a); vRest = position * uLifeOf.x; vOwn = vec4(floor(aBent.w * 127. + .5), lDice, lSeen, lGone); vLifeN = normalize(normalMatrix * lN);`);
    v = v.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = lN;').replace('#include <begin_vertex>', 'vec3 transformed = lP;'); shader.vertexShader = `#undef USE_BATCHING\n#define USE_INSTANCING\n${once(v, '#include <worldpos_vertex>', 'flyMoved(lMove);\n#include <worldpos_vertex>')}`;
    let f = once(shader.fragmentShader, '#include <common>', `#include <common>\n#include <fly_image>\n${FRAGMENT}`);
    f = once(f, '#include <color_fragment>', 'int flag = int(vOwn.x + .5); float lRough; vec3 lGlow; if (flag == 10) { flyHashed(); if (flyDither() >= .16) discard; } if (vOwn.z < .999) { flyHashed(); if (flyDither() >= vOwn.z) discard; } diffuseColor.rgb = max(lifeCoat(flag, lRough, lGlow), vec3(.003)); flySkyShare = mix(.45, 1., vCoat.a);');
    f = once(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = lRough;');
    f = once(f, '#include <normal_fragment_begin>', 'float faceDirection = 1.;\nvec3 normal = normalize(vLifeN); if (dot(normal, normalize(vViewPosition)) < -.12) normal = -normal;\nvec3 nonPerturbedNormal = normal;');
    f = once(f, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lGlow;' + THROUGH); shader.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'finish-life-5'; return hdrGuardSurface(m);
}

/** What each throws on the ground: itself, laid down along the sun's rays. A pixel's depth comes from the pixel and the ground's own plane there, the same for every triangle of one shadow: so nothing darkens twice. */
export function createLifeShadow(own, ground, reversed) {
  const uniforms = { ...ground, ...own }; shareBendUniforms(uniforms); // ground: the height maps' uniforms
  return new ShaderMaterial({
    name: 'life-shadow', uniforms, transparent: true, depthFunc: LessDepth, side: 2, blending: CustomBlending, blendSrc: DstColorFactor, blendDst: ZeroFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    vertexShader: /* glsl */ `
#include <common>
#include <fly_image>
uniform vec2 uBendCenter; uniform float uBendK; uniform vec3 uLifeSun; flat varying vec3 vPlane; varying vec4 vShade;
${GROUND_GLSL}${VERTEX}
vec3 laid(vec3 p, float g) { vec2 s = uLifeSun.xz / max(uLifeSun.y, .05) * uLifeK; float far_ = distance(p.xz, uLifeEye.xz); for (int i = 0; i < 2; i++) { float h = wfHeight(p.xz - s * max(p.y - g, 0.), far_); if (h > -9e3) g = h; } return vec3(p.xz - s * max(p.y - g, 0.), g).xzy; }
vec4 clip(vec3 p, float up) { float d = distance(p.xz, uBendCenter); p.y += up - d * d * uBendK; return projectionMatrix * viewMatrix * vec4(p, 1.); }
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vPlane = vec3(0.); vShade = vec4(0.); if (uLifeSun.y < .035 || (aBent.w * 127. > 8.5 && aBent.w * 127. < 13.5) || (aBent.w * 127. > 14.5 && aBent.w * 127. < 15.5) || aBent.w * 127. > 16.5 || !lifeVertex()) return; float g = wfHeight(lRoot.xz, lFar); if (g < -9e3) return;
  float high = max(lRoot.y - g, 0.), wide = uLifeOf.x * 1.1, up = (uLifeHow.x > 1.5 ? .10 : .12 + min(.03 * wide, .45)) + lFar * .0018; vec3 m = laid(lRoot + vec3(0., .45 * uLifeOf.x, 0.), g), e = m + vec3(wide * uLifeK, 0., 0.), s = m + vec3(0., 0., wide * uLifeK); float he = wfHeight(e.xz, lFar), hs = wfHeight(s.xz, lFar); if (he > -9e3) e.y = he; if (hs > -9e3) s.y = hs;
  vec4 a = clip(m, up), b = clip(e, up), c = clip(s, up); if (min(a.w, min(b.w, c.w)) <= 0.) return; a.xyz /= a.w; b.xyz /= b.w; c.xyz /= c.w; vec3 u = b.xyz - a.xyz, w = c.xyz - a.xyz; float det = u.x * w.y - u.y * w.x; if (abs(det) < 1e-9) return;
  vec2 slope = vec2(u.z * w.y - w.z * u.y, w.z * u.x - u.z * w.x) / det; vPlane = vec3(slope, a.z - dot(slope, a.xy))${reversed ? '' : ' * .5 + vec3(0., 0., .5)'}; if (uLifeHow.x > 1.5) lP.xz -= normalize(lN.xz + 1e-5) * 1.9 * uLifeK * (1. - smoothstep(0., 4., lP.y)); /* a rock runs out into the ground: its foot throws no rim */ gl_Position = clip(laid(lRoot + lP, g), .04);
#ifdef FLY_IMAGE
  vec3 sun = flyF.sunE.rgb * max(uLifeSun.y, .02), sky = flyF.amb[0].rgb * .82; vShade.rgb = sky / max(sky + sun, vec3(1e-4));
#else
  vShade.rgb = vec3(.32, .36, .44);
#endif
  vShade.rgb = mix(vShade.rgb, vec3(1.), 1. - lSeen * smoothstep(.035, .09, uLifeSun.y) * wide / (wide + .0093 * high)); // the sun is a disc: what stands high throws a pale shadow
}`,
    fragmentShader: /* glsl */ `
#include <common>
#include <fly_image>
flat varying vec3 vPlane; varying vec4 vShade; uniform vec2 uLifeRes;
void main() {
#ifdef FLY_IMAGE
  vec2 size = flyF.res.xy;
#else
  vec2 size = uLifeRes;
#endif
  gl_FragDepth = dot(vPlane, vec3(gl_FragCoord.xy / size * 2. - 1., 1.)); gl_FragColor = vec4(vShade.rgb, 1.);
}`,
  });
}

/**
 * What a thousand hooves throw up: puffs that rise where the herd walks (the same way in the table), drift off with the wind,
 * open and are gone. Against the sun they glow. The same puffs, a hundred times as large, stand over volcanoes and geysers
 * (uLifeHow.y: 1 steam, 2 ash, 3 a geyser, 4 lava thrown up in bursts): they climb until the wind has them, and by night the fire below shines on
 * the lowest. Drawn after the clouds (LifeLayer.jsx, toNative), or the sky would wipe out whatever stands against it.
 */
export function createLifeDust(own) {
  const uniforms = { ...CINEMA_UNIFORMS, ...cloudVeil.uniforms, ...own }; shareBendUniforms(uniforms);
  return new ShaderMaterial({
    name: 'life-dust', uniforms, transparent: true, depthWrite: false, side: 2,
    vertexShader: /* glsl */ `
#include <common>
#include <fly_image>
${AIR_GLSL}${cloudVeil.glsl}uniform vec2 uBendCenter; uniform float uBendK; attribute float aWho; uniform highp sampler2D uLife; uniform vec3 uLifeEye, uLifeAir; uniform float uLifeK, uLifeNight; uniform vec2 uLifeHow;
varying vec4 vPuff; varying vec3 vTo, vRight, vAir, vThrough, vField; varying float vFire; // Field: where in the plume, carried along with it: all its puffs are cut out of one cloud
vec4 lState(int i) { int who = int(aWho + .5); return texelFetch(uLife, ivec2((who & 63) * ${TEXELS} + i, who >> 6), 0); }
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vPuff = vec4(0.); vTo = vRight = vAir = vThrough = vField = vec3(0.); vFire = 0.; vec4 at = lState(0); if (at.w <= 0.) return; float dice = lState(3).w, large = lState(1).w, fire = lState(1).x, wild = lState(2).w, long_ = 11. + 5. * fract(dice * 3.7), age = fract(dice * 7.13 + uLifeAir.z / long_), r = large * (4.6 + 19. * age) * (1. + .55 * wild);
  vec3 air = vec3(uLifeAir.x, 0., uLifeAir.y) * uLifeK, p = at.xyz + air * age * long_ * .8 + vec3(0., (.16 + .10 * wild) * r + 2.2 * age, 0.); float seen = pow(1. - age, 1.3) * smoothstep(0., .12, age) * (1. + 1.8 * wild);
  if (uLifeHow.y > .5) air *= 1. + clamp(at.y / 1400., 0., 2.2); // a summit stands in more wind than a valley
  float beat = 27. + 5. * fract(at.x * .0137), since = mod(uLifeAir.z + at.z * .37, beat); // a volcano's breath: one burst every half minute
  if (uLifeHow.y > 3.5) { // lava, each piece on its own arc, yellow, then red, then gone
    float n = floor((uLifeAir.z + at.z * .37) / beat), run = fire > 1.5 ? mod(uLifeAir.z + dice * 17., 8.) : since - 2.6 * pow(fract(dice * 5.1), 2.); if (run < 0. || run > 12.) return; if (fire > 1.5) n = floor((uLifeAir.z + dice * 17.) / 8.);
    float side = 6.283 * fract(dice * 9.1 + n * .37), up_ = 22. + 46. * pow(fract(dice * 7.7 + n * .23), 1.4), out_ = 3. + 15. * fract(dice * 3.3 + n * .61); vec3 way = vec3(cos(side) * out_ * run, up_ * run - 4.905 * run * run, sin(side) * out_ * run) * large; if (way.y < -70. * large) return;
    p = at.xyz + way * vec3(uLifeK, 1., uLifeK); vFire = exp(-run * .26); float far0 = length((uLifeEye - p) / vec3(uLifeK, 1., uLifeK)); r = max(large * (.7 + 1.5 * fract(dice * 2.9)), .9 * flyPx(far0)); seen = 3.7; age = 0.; }
  else if (uLifeHow.y > 2.5) { long_ = 5.5; age = fract(dice * 7.13 + uLifeAir.z / long_); r = large * (1.6 + 5. * age); p = at.xyz + air * age * age * 6. + vec3(1.8 * sin(dice * 40.) * age * uLifeK, large * (6. + 26. * fract(dice * 5.3)) * 3.6 * age * (1. - .62 * age) * 1.6, 1.8 * cos(dice * 40.) * age * uLifeK); seen = 1.4 * pow(1. - age, .8) * smoothstep(0., .03, age); }
  else if (uLifeHow.y > .5) { // up on its own heat, then along with a wind that is stronger up there
    long_ = 130. + 60. * fract(dice * 3.7); age = fract(dice * 7.13 + uLifeAir.z / long_); r = large * (34. + 205. * pow(age, .72)); float up_ = 1. - exp(-4.2 * age), side = 6.283 * fract(dice * 9.1);
    p = at.xyz + air * long_ * age * (.55 + .9 * up_) + vec3(cos(side) * uLifeK, 0., sin(side) * uLifeK) * large * (10. + 70. * age) + vec3(0., large * (30. + 520. * up_ * (.75 + .5 * fract(dice * 2.3))), 0.); seen = 1.55 * pow(1. - age, 1.05) * smoothstep(0., .02, age); vFire = uLifeNight * fire * exp(-age * 9.) * (.55 + .12 * sin(uLifeAir.z * 1.7) + 1.3 * exp(-since * .45)); }
  vField = (p - at.xyz) / vec3(uLifeK, 1., uLifeK); vTo = (uLifeEye - p) / vec3(uLifeK, 1., uLifeK); float far_ = length(vTo); vTo /= max(far_, 1.);
  vRight = normalize(vec3(vTo.z, 0., -vTo.x)); vec3 up = cross(vTo, vRight); vField = (vField + (vRight * position.x + up * position.y) * r - vec3(uLifeAir.x, 1.6, uLifeAir.y) * uLifeAir.z * .8) / (62. * large); p += (vRight * position.x * (uLifeHow.y < .5 ? 1.5 : 1.) + up * position.y * (uLifeHow.y < .5 ? .54 : 1.)) * r * vec3(uLifeK, 1., uLifeK); float d = distance(p.xz, uBendCenter); p.y -= d * d * uBendK;
  vPuff = vec4(position.xy, dice * 31., at.w * seen * smoothstep(20., 90., far_) * (uLifeHow.y > .5 ? smoothstep(52000., 40000., far_) : smoothstep(4200., 3000., far_))); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); vPuff.w *= flyVeil(gl_Position, far_); lmAir(-vTo, far_, vAir, vThrough);
}`,
    fragmentShader: /* glsl */ `
#include <common>
#include <fly_image>
varying vec4 vPuff; varying vec3 vTo, vRight, vAir, vThrough, vField; varying float vFire; uniform vec3 uLifeSun; uniform vec2 uLifeHow;
float sh(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float sn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(sh(i), sh(i + vec2(1., 0.)), f.x), mix(sh(i + vec2(0., 1.)), sh(i + 1.), f.x), f.y); }
void main() {
  if (uLifeHow.y > 3.5) { float d = 1. - dot(vPuff.xy, vPuff.xy); if (d < 0.) discard; gl_FragColor = vec4(mix(vec3(1.9, .12, .015), vec3(19., 7.2, 1.7), vFire * vFire) * vThrough, min(1., d * 2.2) * clamp(vPuff.w, 0., 1.)); return; }
  bool plume = uLifeHow.y > .5 && uLifeHow.y < 2.5; float r = dot(vPuff.xy, vPuff.xy), n = .6 * sn(vPuff.xy * 1.7 + vPuff.z) + .4 * sn(vPuff.xy * 4.1 - vPuff.z);
  if (plume) { vec2 u = vField.xy + vField.z * vec2(.37, .61); n = .46 * sn(u * .8 + .5 * vField.zx) + .33 * sn(u.yx * 1.9 + vField.z * .7) + .21 * sn(u * 4.3 - vField.z); }
  float cover = plume ? pow(max(0., 1. - r), 1.2) * smoothstep(.24, .66, n + .30 * (.62 - r)) * vPuff.w * .30 : uLifeHow.y < .5 ? .33 * vPuff.w * pow(max(0., 1. - r), 1.6) * smoothstep(.10, .75, n + .25 * (1. - r)) : smoothstep(1., .10, r + .9 * (n - .5)) * smoothstep(-.95, -.35, vPuff.y) * vPuff.w * .27; /* dust is a low veil one sees the herd through, not a cloud */ if (cover < .004) discard;
#ifdef FLY_IMAGE
  vec3 sun = flyF.sunE.rgb, sky = flyF.amb[0].rgb;
#else
  vec3 sun = vec3(4.2, 3.6, 2.8), sky = vec3(.6, .8, 1.2);
#endif
  vec3 out_ = plume ? normalize(vRight * vPuff.x * .55 + vec3(0., .55 * vPuff.y + .28 + 1.5 * (n - .5), 0.) + vTo * .75) : normalize(vRight * vPuff.x + vec3(0., vPuff.y + .3, 0.) + vTo * sqrt(max(0., 1. - r))); float against = max(0., -dot(vTo, uLifeSun)); against *= against; against *= against;
  vec3 own = uLifeHow.y > 2.5 ? vec3(.93, .95, .97) : uLifeHow.y > 1.5 ? vec3(.40, .37, .345) : uLifeHow.y > .5 ? vec3(.90, .905, .91) : vec3(.70, .55, .385);
  gl_FragColor = vec4(vec3(2.6, .62, .10) * vFire * (1.2 - .5 * vPuff.y) + own * RECIPROCAL_PI * (sun * (.22 + .40 * max(0., dot(out_, uLifeSun)) + 1.3 * against) + sky * .8) * vThrough + vAir, cover);
}`,
  });
}

/** Uniforms of one model. shared: uLife, uLifeEye, uLifeK, uLifeSun, uLifeNight, uLifeRes (pixels, for a page without IMAGE). */
export const ownUniforms = (shared, model, pixels, band) => ({ ...shared, uFilm: { value: model.film }, uLifeOf: { value: new Vector4(model.size, pixels, model.body ?? model.size * 1.6, 0) }, uLifeBand: { value: new Vector4(...band, 0, 0) }, uLifeHow: { value: new Vector2(model.hang ?? 0, (model.gores ?? 0) + (model.mouth ?? 0)) } });
