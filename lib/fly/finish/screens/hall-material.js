import { CustomBlending, FrontSide, Matrix3, Matrix4, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import '../image/api.js';
import { CINEMA_GLSL, CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { SKY_RADIANCE_GLSL, SKY_UNIFORMS } from '../sky/uniforms.js';
import { ROOM_GLSL, roomShape } from './hall-room.js';

/**
 * Everything the hall is made of, in one shader without a light of three's: baked light in four channels (lamps, the sky
 * through either door, the glazing), the real sun through doors and panes, and the sky as every polished surface sees it.
 * Lengths are metres in the stage frame (hall-room.js). `uGain` is the eye that has settled on the room: everything
 * inside is shown that much brighter than the open air, and half of the hour's tint is taken out.
 */
// Linear colour, roughness, metal, tile length (0: plain). Order: SURF of art/finish/screens/build-hangar.py.
const LOOK = [
  [1, 1, 1, 1, 0, 5.5], [1, 1, 1, 1, 0, 2.4], [1, 1, 1, 1, 0, 1.2], [1, 1, 1, 1, 0, 2.5], [1, 1, 1, 1, 0, 2.4], [1, 1, 1, 1, 0, 2.4],
  [0.76, 0.41, 0.02, 0.42, 0, 0], [0.4, 0.034, 0.02, 0.3, 0, 0], [0.03, 0.033, 0.036, 0.5, 0, 0], [0.022, 0.022, 0.022, 0.85, 0, 0], [0.62, 0.62, 0.61, 0.24, 1, 0],
  [0.33, 0.195, 0.1, 0.5, 0, 0], [0.58, 0.58, 0.555, 0.36, 0, 0], [1, 1, 1, 0.5, 0, 0], [0.62, 0.58, 0.48, 0.8, 0, 0], [0.9, 0.95, 0.95, 0.05, 0, 0],
];

/** One set of values for every hall mesh; the frame code writes them, the meshes only share them. */
export function hallUniforms(size, scale) {
  return {
    ...roomShape({ size }),
    uTiles: { value: null }, uTilesN: { value: null }, uLightMap: { value: null },
    uLightScale: { value: new Vector4(...scale) },
    uLook: { value: LOOK.map((l) => new Vector4(l[0], l[1], l[2], l[3])) },
    uLookB: { value: LOOK.map((l) => new Vector2(l[4], l[5])) },
    uStageInv: { value: new Matrix4() }, // scene coordinates -> stage frame
    uToTrue: { value: new Matrix3() }, // stage direction -> true direction
    uEye: { value: new Vector3() }, // the camera in the stage frame
    uLamp: { value: new Vector3() }, uRearSky: { value: new Vector3() }, uFrontSky: { value: new Vector3() }, uSkyDome: { value: new Vector3() },
    uSun: { value: new Vector3() }, uSunDir: { value: new Vector3(0, 1, 0) }, uSunBounce: { value: new Vector3() },
    uGain: { value: new Vector3(1, 1, 1) }, uSlide: { value: 0 },
    uMirror: { value: null }, uMirrorFar: { value: null }, uMirrorOn: { value: 0 }, uBelow: { value: 0 }, uScreen: { value: new Vector4(1, 1, 0, 0) },
    // The aircraft's shade (hall-cast.js): what it keeps from the floor, and its shadow in the sun.
    uUnder: { value: null }, uUnderR: { value: 0 }, uCast: { value: null }, uCastVP: { value: new Matrix4() }, uCastOn: { value: 0 },
    uLeaf: { value: new Float32Array(18) },
  };
}

const VERT = /* glsl */ `
attribute vec4 aNormal;
#ifdef LIGHT_UV
attribute vec2 aLightUv;
varying vec2 vLightUv;
#endif
#ifdef LIGHT_VERTEX
attribute vec4 aLight;
varying vec4 vLight;
#endif
#ifdef LEAF
attribute float aLeaf;
uniform float uLeaf[18];
#endif
uniform mat4 uStageInv;
varying vec3 vP;
varying vec3 vO;
varying vec3 vN;
flat varying int vSurf;
void main() {
  vec3 at = position;
  vO = position;
#ifdef LEAF
  at.x += uLeaf[int(aLeaf + .5)];
#endif
  vP = (uStageInv * (modelMatrix * vec4(at, 1.))).xyz;
  vN = normalize(aNormal.xyz);
  vSurf = int(floor(aNormal.w * 127. + .5));
#ifdef LIGHT_UV
  vLightUv = aLightUv;
#endif
#ifdef LIGHT_VERTEX
  vLight = aLight;
#endif
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.);
}`;

const FRAG = /* glsl */ `
precision highp sampler2DArray;
#include <fly_image>
varying vec3 vP;
varying vec3 vO;
varying vec3 vN;
flat varying int vSurf;
#ifdef LIGHT_UV
varying vec2 vLightUv;
uniform sampler2DArray uLightMap;
uniform sampler2D uUnder;
uniform float uUnderR;
#endif
#ifdef LIGHT_VERTEX
varying vec4 vLight;
#endif
uniform sampler2DArray uTiles, uTilesN;
uniform vec4 uLightScale, uLook[16];
uniform vec2 uLookB[16];
uniform mat3 uToTrue;
uniform vec3 uEye, uLamp, uRearSky, uFrontSky, uSkyDome, uSun, uSunDir, uSunBounce;
uniform vec3 uGain;
uniform float uSlide, uCastOn;
uniform sampler2D uMirror, uMirrorFar, uCast;
uniform mat4 uCastVP;
uniform vec4 uScreen;
uniform float uBelow; // 1: looking up through the floor
uniform float uMirrorOn; // half the picture's height at one metre, as a share of it; 0: no mirror
${CINEMA_GLSL}
${SKY_RADIANCE_GLSL}
${ROOM_GLSL}
vec2 split(vec3 p, vec3 n, out vec3 T, out vec3 B) { // the axis the face looks along carries the tile, as in the build script
  vec3 a = abs(n);
  if (a.x >= a.y && a.x >= a.z) { T = vec3(0., 0., -1.); B = vec3(0., 1., 0.); return vec2(-p.z, p.y); }
  if (a.z >= a.y) { T = vec3(1., 0., 0.); B = vec3(0., 1., 0.); return p.xy; }
  T = vec3(1., 0., 0.); B = vec3(0., 0., -1.); return vec2(p.x, -p.z);
}
// The sun past the aircraft. uCast holds metres along the ray, uCastOn one over the width of its square.
float pastAircraft(vec3 p) {
  vec3 c = (uCastVP * vec4(p.xy, p.z + uSlide, 1.)).xyz;
  vec2 uv = c.xy * .5 + .5;
  if (uCastOn <= 0. || max(abs(c.x), abs(c.y)) > .98) return 1.;
  float lit = 0., first = 1e3;
  for (int i = 0; i < 6; i++) first = min(first, textureLod(uCast, uv + vec2(cos(float(i) * 1.047), sin(float(i) * 1.047)) * .12 * uCastOn, 0.).r);
  float wide = clamp((c.z - first) * .0047, .02, .3) * uCastOn;
  for (int i = 0; i < 12; i++) {
    float r = sqrt((float(i) + .5) / 12.), a = float(i) * 2.399963;
    lit += step(c.z - .06, textureLod(uCast, uv + vec2(cos(a), sin(a)) * r * wide, 0.).r);
  }
  return lit / 12.;
}
void main() {
  if (uBelow > .5 && vP.y < .004) discard;
  vec3 N = normalize(gl_FrontFacing ? vN : -vN), flatN = N, V = normalize(uEye - vP);
#ifdef GLASS
  // A pane: what stands behind it, a little dimmed and dusty, and what it mirrors.
  float nvg = abs(dot(N, V)), fg = .04 + .96 * pow(1. - nvg, 5.);
  vec3 qg; float tg; vec3 Rg = reflect(-V, dot(N, V) < 0. ? -N : N);
  float openg = roomLeave(vP + Rg * .05, Rg, .02, qg, tg);
  vec3 roomg = .3 * (.4 * uLamp + (uRearSky + uFrontSky) * .05 + uSkyDome * .22), dust = (uSkyDome * .5 + uSun * max(uSunDir.y, .1) * .25) * .02;
  gl_FragColor = vec4((mix(roomg, openg > .001 ? skyRadiance(uToTrue * Rg, .05) : roomg, openg) * fg + dust) * uGain * uCinemaAir.z, 1. - .86 * (1. - fg));
  return;
#endif
  vec3 colour = uLook[vSurf].rgb;
  float rough = uLook[vSurf].a, metal = uLookB[vSurf].x;
  bool ground = N.y > .9 && vP.y < .03 && vP.y > -.01;
  if (uLookB[vSurf].y > 0.) {
    vec3 T, B;
    vec2 uv = split(vO, N, T, B) / uLookB[vSurf].y;
    vec4 c = flyTexArray(uTiles, vec3(uv, float(vSurf)));
    // The same surface again at another size, so that no eye finds the repeat.
    float wide = dot(flyTexArray(uTiles, vec3(uv.yx * .173 + .31, ground ? 0. : 3.)).rgb, vec3(.333)) / (ground ? .289 : .248);
    colour = c.rgb * mix(1., wide, ground ? .9 : .55);
    rough = c.a * mix(1., wide, ground ? -.9 : 0.);
    vec2 n = flyTexArray(uTilesN, vec3(uv, float(vSurf))).xy * 2. - 1.;
    N = normalize(N + (T * n.x + B * n.y) * (ground ? .35 : 1.));
    // Walls darken toward the floor and under the eaves, where hands and boots and rain leave their dirt.
    if (!ground && vSurf != 5) colour *= mix(.66, 1., smoothstep(0., 1.9, vP.y + .5 * (wide - 1.)));
  }
  rough = clamp(rough, ground ? .07 : .045, 1.);
#if defined(LIGHT_UV)
  vec4 L = texture(uLightMap, vec3(vLightUv.x, 1. - vLightUv.y, 0.));
#elif defined(LIGHT_VERTEX)
  vec4 L = vLight;
#else
  // The leaves are not in the bake: a face toward the room sees the far door and the glazing, one toward the open the sky.
  bool rear = vP.z > 0., inward = rear ? flatN.z < 0. : flatN.z > 0.;
  float low = smoothstep(-2., 8., vP.y);
  vec4 L = sqrt((inward ? vec4(.35, rear ? .01 : .05, rear ? .05 : .01, mix(.10, .20, low)) : vec4(0., rear ? .45 : 0., rear ? 0. : .45, .02)) / uLightScale);
#endif
  L *= L * uLightScale;
#ifdef LIGHT_UV
  if (ground) { // the aircraft stands between the floor and most of its light
    vec4 s = texture(uUnder, (vP.xz + vec2(0., uSlide)) / max(uUnderR, .1) * .5 + .5);
    if (uUnderR > 0.) L *= s;
  }
#endif
  vec3 E = L.r * uLamp + L.g * uRearSky + L.b * uFrontSky + L.a * uSkyDome + uSunBounce * (L.a + L.g + L.b);
  vec3 q; float t;
  float nl = dot(N, uSunDir), sun = 0.;
  if (nl > 0. && uSun.g > 0.) sun = roomLeave(vP + flatN * .02, uSunDir, .0094, q, t);
  if (sun > 0.) sun *= pastAircraft(vP);
  vec3 indirect = colour * (1. - metal) * E, direct = colour * (1. - metal) * uSun * sun * max(nl, 0.) / 3.14159;

  // What the surface mirrors: the sky through doors and panes, else the lit room.
  float nv = clamp(dot(N, V), .02, 1.);
  vec3 R = reflect(-V, N), F0 = mix(vec3(.04), colour, metal);
  vec3 F = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - nv, 5.);
  float open = roomLeave(vP + flatN * .02, R, rough * 1.1, q, t);
  vec3 room = .3 * (L.r * uLamp + (uRearSky + uFrontSky) * .05 + uSkyDome * .22 + uSunBounce * .3);
  vec3 seen = mix(room, open > .001 ? skyRadiance(uToTrue * R, rough) : room, open);
  float shut = clamp(dot(L, vec4(.4, 2.5, 2.5, 2.5)), 0., 1.); // corners mirror corners
#ifdef LIGHT_UV
  if (ground && uMirrorOn > 0.) {
    // The floor's own picture of the room (hall-mirror.js): wider the rougher the floor and the farther behind it the thing
    // lies, and drawn out toward the eye, as every grazing look at a floor is.
    vec2 at = (gl_FragCoord.xy + uScreen.zw) / uScreen.xy + N.xz * .006;
    at.x = 1. - at.x;
    float away = length(uEye - vP), beyond = clamp(1. / max(textureLod(uMirrorFar, at, 3.).r, .004) - away, .02, 60.);
    float tall = 3. * rough * rough * beyond / (beyond + away) * uMirrorOn, size = float(textureSize(uMirror, 0).y);
    float lod = clamp(log2(max(tall * max(nv, .12), tall * .22) * size + 1.), 0., 6.);
    vec4 s = vec4(0.);
    float all = 0.;
    for (int i = 0; i < 9; i++) {
      float f = (float(i) - 4.) * .25, w = exp(-1.8 * f * f);
      s += w * textureLod(uMirror, at + vec2(0., f * tall), lod);
      all += w;
    }
    s /= all;
    seen = seen * (1. - clamp(s.a, 0., 1.)) + s.rgb / (uGain * uCinemaAir.z);
    shut = 1.;
  }
#endif
  vec3 mirrored = seen * F * mix(shut, 1., ground ? .85 : .25);
  if (sun > 0. && nl > 0. && !ground) {
    vec3 H = normalize(V + uSunDir);
    float nh = max(dot(N, H), 0.), r2 = max(rough, .16), a2 = r2 * r2 * r2 * r2, d = nh * nh * (a2 - 1.) + 1.;
    float lh = max(dot(uSunDir, H), .1);
    direct += uSun * sun * nl * min(a2 / (3.14159 * d * d), 60.) * (F0 + (1. - F0) * pow(1. - lh, 5.)) / max(4. * lh * lh * (rough + .5), .05);
  }
  vec3 light = indirect + mirrored + direct;
  if (vSurf == 13) light = uLamp * 60. + .02;
  const vec3 LUM = vec3(.2126, .7152, .0722);
  gl_FragColor = vec4(light * uGain * uCinemaAir.z, flyTag(1. - dot(direct, LUM) / max(dot(light, LUM), 1e-5)));
}`;

/** A material for one kind of mesh: `light` is 'uv', 'light' or 'none', as in the mesh file. */
export function hallMaterial(uniforms, light, { leaf = false, glass = false, mover = 0 } = {}) {
  return new ShaderMaterial({
    name: `hall-${glass ? 'glass' : light}`, side: FrontSide, vertexShader: VERT, fragmentShader: FRAG,
    defines: { ...(light === 'uv' && { LIGHT_UV: '' }), ...(light === 'light' && { LIGHT_VERTEX: '' }), ...(leaf && { LEAF: '' }), ...(glass && { GLASS: '' }), FLY_MOVER: mover },
    uniforms: { ...CINEMA_UNIFORMS, ...SKY_UNIFORMS, ...uniforms },
    ...(glass && { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }),
    toneMapped: false,
  });
}
