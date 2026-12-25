/**
 * WILD EARTH B (FOREST): the shaders. Every tree is read from the row texture
 * by number, in the vertex stage, and everything that changes with the camera
 * is worked out there from the tree's own hash and distance:
 *   - its ground height (forest-ground.js), so it stands on the drawn terrain;
 *   - whether it is drawn, as a continuous scale, never a switch;
 *   - its form (model near, impostor beyond), dissolved across a band;
 *   - its colour, from the ground photo under it.
 * The materials keep the engine's own hooks for light, bend, haze and night.
 */
import { FINISH_LAND_ON } from '../finish-line.js';
import { DoubleSide, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, Vector2, Vector3, Vector4 } from 'three';
import { applyBendAnchor } from '../toy-world/world-bend.js';
import { applyDaylightSurface } from '../daylight-depth.js';
import { applyNightGroundReceiver } from '../night-ground.js';
import { TERRAIN_SHADOW_UNIFORMS, terrainShadowGLSL, terrainShadowKey, terrainShadowMode } from '../terrain-shadow.js';
import { lookShadowTerrainSoft, lookShadowTerrainSoftUniform } from '../look-shadow.js';
import { GROUND_GLSL } from './forest-ground.js';
import { FRAMES, OCT_GLSL, VIEW_GLSL } from './forest-bake.js';
import { MAX_TILES, PHOTO_COLS, PHOTO_ROWS } from './forest-engine.js';
import { PHOTO } from './forest-photo.js';
import { BARE, DECIDUOUS, FORMS, STAND_BARE, STAND_BROAD } from './forest-species.js';

/** Leaf colour (linear) a crown leans toward, and the share of the tree below its crown. */
const LEAF = [
  [.070, .120, .034], [.078, .124, .038], [.066, .128, .034], [.104, .152, .046], [.036, .062, .028], [.042, .071, .031], [.056, .088, .036], [.038, .068, .032],
  [.066, .122, .034], [.050, .112, .032], [.082, .130, .036], [.082, .108, .062], [.092, .076, .060], [.120, .106, .090], [.074, .098, .040], [.110, .112, .056],
  [.070, .122, .036], [.040, .068, .031], [.054, .116, .033], [.092, .076, .060],
];
const STEM = [.24, .20, .22, .24, .07, .12, .34, .05, .56, .28, .78, .34, 0, 0, 0, 0, .22, .06, .30, 0];
/** Albedo against the photo: conifers and rain forest hold more shadow, bare crowns let the ground through. */
const TONE = [1, 1, .98, 1.10, .80, .86, .92, .80, 1.04, .96, 1.08, 1.05, .80, .90, .92, 1, 1, .86, .98, .80];
const list = (a, f = (v) => v.toFixed(3)) => a.map(f).join(',');

const TREE_GLSL = /* glsl */ `
precision highp usampler2D;
uniform highp usampler2D uWfRows; uniform sampler2D uWfPhoto, uWfCover;
uniform vec4 uWfTile[${MAX_TILES}], uWfTileB[${MAX_TILES}];
uniform vec4 uWfModel, uWfThin, uWfHand, uWfCoverAt, uWfTone;
uniform vec3 uWfEye; uniform vec2 uWfSlope, uWfCast; uniform float uWfWeight, uWfTime;
const vec3 WF_LEAF[${FORMS.length}] = vec3[${FORMS.length}](${LEAF.map((c) => `vec3(${list(c)})`).join(',')});
const float WF_TONE[${FORMS.length}] = float[${FORMS.length}](${list(TONE)});
const float WF_STEM[${FORMS.length}] = float[${FORMS.length}](${list(STEM)});
const int WF_FALLS[${FORMS.length}] = int[${FORMS.length}](${DECIDUOUS.join(',')});
${GROUND_GLSL}
vec3 wfRoot; float wfR, wfH, wfHash, wfTone, wfYaw, wfK, wfDist, wfBand, wfClosed; int wfForm; vec4 wfTileB; vec2 wfUv; float wfSlot;
/** Reads tree \`id\`; returns its scale, 0 when it is not drawn. */
float wfTree(int id) {
  uvec4 t = texelFetch(uWfRows, ivec2(id & 2047, id >> 11), 0);
  int line = 2048 + (id >> 11), slot = int(texelFetch(uWfCover, ivec2(line & 63, line >> 6), 0).r * 255. + .5); vec4 A = uWfTile[slot]; wfTileB = uWfTileB[slot]; wfSlot = float(slot);
  if (A.w <= 0. || A.z <= 0.) return 0.;
  wfUv = vec2(float(t.x & 65535u), float(t.x >> 16)) / 65536.;
  vec2 p = A.xy + wfUv * A.z;
  wfR = float(t.y & 255u) * .12; wfH = float(t.y >> 8 & 255u) * .25; wfForm = int(t.y >> 16 & 255u);
  wfHash = float(t.y >> 24) / 255.; wfTone = float(t.z >> 24) / 255.; wfClosed = float(t.z >> 16 & 255u) / 255.; wfYaw = float(t.w >> 8 & 255u) * .0246;
  float rank = float(t.z & 65535u) / 65536.; wfK = wfTileB.z;
  bool stand = wfForm >= ${STAND_BROAD};
  if (WF_FALLS[wfForm] == 1 && fract(wfTone * 7.31 + wfHash * 3.7) >= wfTileB.x) wfForm = stand ? ${STAND_BARE} : ${BARE};
  float flatD = distance(p, uWfEye.xz), y = wfHeight(p, flatD);
  if (y < -9e3) return 0.;
  float e = (flatD < uWfReach.x * .8 ? 7. : flatD < uWfReach.y * .8 ? 14. : 40.) * wfK;
  float gx = wfHeight(p + vec2(e, 0.), flatD), gz = wfHeight(p + vec2(0., e), flatD);
  float grade = gx < -9e3 || gz < -9e3 ? 0. : length(vec2(gx, gz) - y) / e * wfK;
  float bend = distance(p, uBendCenter); bend *= bend * uBendK;
  wfDist = length(vec3((p.x - uWfEye.x) / wfK, y + wfH * .5 - bend - uWfEye.y, (p.y - uWfEye.z) / wfK));
  float hand = smoothstep(uWfHand.x, uWfHand.y, wfDist), f, share;
  if (stand) {
    ivec2 c = ivec2(floor((p - uWfCoverAt.xy) * uWfCoverAt.z));
    float near = all(greaterThanEqual(c, ivec2(0))) && all(lessThan(c, ivec2(32))) ? texelFetch(uWfCover, ivec2(c.x, c.y), 0).r : 0.;
    f = wfDist < uWfThin.z ? 1. : pow(uWfThin.z / wfDist, uWfThin.w);
    share = f * (1. - near * (1. - hand)) * (1. - smoothstep(uWfHand.z, uWfHand.w, wfDist));
  } else { f = wfDist < uWfThin.x ? 1. : pow(uWfThin.x / wfDist, uWfThin.y); share = f * (1. - hand); }
  share *= uWfWeight;
  float s = clamp((share * 1.115 - rank) / (.115 * share + .0005), 0., 1.);
  s *= smoothstep(wfHash * .5, wfHash * .5 + .5, A.w);
  s *= 1. - smoothstep(uWfSlope.x, uWfSlope.y, grade + (wfTone - .5) * .5);
  float wide = min(2.6, 1. / sqrt(f)); wfR *= wide * s; wfH *= mix(1., wide, .22) * s;
  wfBand = wfDist * (1. + (wfHash - .5) * .18);
  // On a slope the downhill side of the root flare must stay buried.
  wfRoot = vec3(p.x, y - .25 - min(grade, 1.4) * wfR * .10, p.y);
  return s;
}
/** The crown's albedo: the photo under it, leaning to its own leaf, with the spread of a real stand. */
vec3 wfTint() {
  vec2 cell = vec2(mod(wfSlot, ${PHOTO_COLS}.), floor(wfSlot / ${PHOTO_COLS}.));
  vec2 uv = (cell + clamp(wfUv, ${(.5 / PHOTO).toFixed(6)}, ${(1 - .5 / PHOTO).toFixed(6)})) / vec2(${PHOTO_COLS}., ${PHOTO_ROWS}.);
  vec4 ph = textureLod(uWfPhoto, uv, 0.); vec3 leaf = WF_LEAF[wfForm]; const vec3 Y = vec3(.2126, .7152, .0722);
  float yp = dot(ph.rgb, Y), yl = dot(leaf, Y);
  // An evergreen among bare trees keeps its own colour, not the floor's.
  float own = mix(uWfTone.y, .8, WF_FALLS[wfForm] == 1 ? 0. : (1. - wfTileB.x) * step(float(wfForm), 11.5));
  vec3 c = ph.a < .5 ? leaf : mix(ph.rgb, leaf * (yp / yl), own);
  // Neither a bright clearing nor a photographed shadow makes a white or black tree.
  float lum = dot(c, Y), want = yl * exp(clamp(log(max(lum, .0005) / yl), -uWfTone.z, uWfTone.w * (1. - own * .5)));
  c *= mix(want / max(lum, .0005), 1., .15) * uWfTone.x * WF_TONE[wfForm];
${FINISH_LAND_ON ? `  { // The tone is lifted for broad crowns. A spruce or a yew among bare trees is the darkest thing in the park.
    float alone = WF_FALLS[wfForm] == 1 ? 0. : (1. - wfTileB.x) * step(float(wfForm), 11.5), y = dot(c, Y);
    c = mix(c, mix(c, y * vec3(.93, 1.04, .80), .5) * .58, alone); }
` : ''}  float a = wfTone - .5, b = wfHash - .5;
  // Where part of the stand has dropped its leaves, the rest is turning.
  float turn = WF_FALLS[wfForm] == 1 ? wfTileB.x * (1. - wfTileB.x) * 3.2 * smoothstep(.97, .75, wfTileB.x) : 0.;
  c = mix(c, dot(c, Y) * mix(vec3(1.35, 1.02, .34), vec3(1.75, .86, .28), wfHash), clamp(turn * (.35 + .65 * fract(wfTone * 5.3)), 0., .8));
  return c * (1. + .42 * a) * vec3(1. + .20 * b, 1. + .03 * a, 1. - .16 * b);
}
/** How far a tree is past the ones that cast real shadows, 0..1. */
float wfUncast() { return smoothstep(uWfCast.x, uWfCast.y, wfDist * (1. + (wfTone - .5) * .3)); }
vec3 wfTurn(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
/** Unit direction from the tree to the camera (or the sun, in a shadow pass), in true proportions. */
vec3 wfToEye(vec3 at) {
  // Three never sets isOrthographic for a depth material, so the shadow variant names its own ray.
#ifdef WF_SUN
  vec3 d = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
#else
  vec3 d = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : cameraPosition - at;
#endif
  return normalize(vec3(d.x / wfK, d.y, d.z / wfK));
}
vec3 wfToView(vec3 d) { float k = length(viewMatrix[1].xyz); return normalize(mat3(viewMatrix) * vec3(d.x, d.y / k, d.z)); }
float wfBent(vec2 p) { float d = distance(p, uBendCenter); return d * d * uBendK; }
`;

const NOISE = /* glsl */ `
float wfDither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;

/** Light a leaf passes on, and the mountain between the tree and the sun. */
const LIGHT = /* glsl */ `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  vec3 L = directionalLights[0].direction; float nl = dot(normal, L), into = saturate(dot(-geometryViewDir, L)), rim = 1. - saturate(dot(normal, geometryViewDir)), back = into * into * into * (.18 + 2.2 * rim * rim) * vWfNear;
  vec3 through = material.diffuseContribution * directionalLights[0].color * RECIPROCAL_PI;
  reflectedLight.directDiffuse += through * vec3(1.30, 1.18, .46) * wfLeaf * (saturate(.35 - nl) * .30 + back) * (.30 + .70 * wfShade);
}
#endif
// The photo already holds the canopy's shade: lift by the sun alone, or trees glow where the ground is dark.
reflectedLight.indirectDiffuse *= .80;
reflectedLight.directDiffuse *= vWfSun; reflectedLight.directSpecular *= vWfSun * .35;
reflectedLight.indirectSpecular *= .35;`;

function patch(material, key, vertex, fragment, { depth, uniforms }) {
  const mode = depth ? null : terrainShadowMode();
  applyBendAnchor(material);
  if (!depth) { applyDaylightSurface(material, 'canopy'); applyNightGroundReceiver(material, 'canopy', { heightM: 10, coolFill: .018 }); }
  const before = material.onBeforeCompile, base = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    let sun = 'float wfSunlit(vec3 p){ return 1.; }';
    if (mode) { Object.assign(shader.uniforms, TERRAIN_SHADOW_UNIFORMS); if (mode !== 'horizon' && lookShadowTerrainSoft()) shader.uniforms.uTsSoft = lookShadowTerrainSoftUniform; sun = `${terrainShadowGLSL(mode)}\nfloat wfSunlit(vec3 p){ return terrainShadowLit(p,vec3(0.,1.,0.)); }`; }
    // The rows replace instancing: a local instanceMatrix feeds the engine's hooks.
    let v = shader.vertexShader.replace('#include <batching_pars_vertex>', `${TREE_GLSL}\n${depth ? '' : sun}\n${vertex.pars}`).replace('#include <batching_vertex>', '');
    v = v.replace('#include <uv_vertex>', `#include <uv_vertex>\nmat4 instanceMatrix = mat4(1.);\nvec3 wfLocal = vec3(0.), wfNormal = vec3(0., 1., 0.);\n${vertex.main}\ninstanceMatrix[3].xyz = wfRoot;`);
    if (depth && vertex.pars.includes('vViewPosition')) v = v.replace('#include <project_vertex>', '#include <project_vertex>\nvViewPosition = -mvPosition.xyz;');
    v = v.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = wfNormal;').replace('#include <begin_vertex>', 'vec3 transformed = wfLocal;');
    shader.vertexShader = `#undef USE_BATCHING\n#define USE_INSTANCING\n${depth ? '#define WF_SUN\n' : ''}${v}`;
    const slot = depth ? '#include <uv_pars_fragment>' : '#include <dithering_pars_fragment>';
    let f = shader.fragmentShader.replace(slot, `${slot}\n${NOISE}\n${fragment.pars}`);
    if (depth) f = f.replace('#include <alphatest_fragment>', fragment.main);
    else {
      f = f.replace('#include <map_fragment>', fragment.main).replace('#include <normal_fragment_begin>', `float faceDirection = 1.;\nvec3 normal = normalize(wfN);\nvec3 nonPerturbedNormal = normal;`).replace('#include <lights_fragment_end>', LIGHT);
      if (f.includes('reflectedLight.indirectDiffuse += (ngLight + ')) f = f.replace('reflectedLight.indirectDiffuse += (ngLight + ', 'reflectedLight.indirectDiffuse += (ngLight * .30 + ');
    }
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => `${base}|wild-forest-1-${key}${terrainShadowKey(mode)}`;
  return material;
}

const COLOR_OUT = 'flat varying vec3 vWfTint; flat varying float vWfSun, vWfNear; flat varying vec2 vWfKeep; varying vec3 vWfAt;';
const IMPOSTOR_PARS = 'varying vec2 vWfA, vWfB, vWfC; flat varying vec3 vWfL, vWfW; flat varying vec2 vWfTurn;';
const HIDE = 'gl_Position = vec4(2., 2., 2., 1.); return;';

const impostorVertex = (depth) => ({
  pars: `${VIEW_GLSL}\n${IMPOSTOR_PARS}\nflat varying float vWfKeep1;\n${depth ? '' : COLOR_OUT}`,
  main: `{
  int corner = gl_VertexID % 6; vec2 q = vec2(corner == 1 || corner == 2 || corner == 4 ? 1. : -1., corner == 2 || corner == 4 || corner == 5 ? 1. : -1.);
  float s = wfTree(gl_VertexID / 6), part = wfForm >= ${STAND_BROAD} ? 1. : smoothstep(uWfModel.x, uWfModel.y, wfBand);
  if (s <= .004 || part <= 0.) { ${HIDE} }
  ${depth ? `float shade = 1. - wfUncast(); if (shade <= .02) { ${HIDE} } wfR *= shade; wfH *= shade;` : ''}
  vec3 mid = wfRoot; mid.y += wfH * .5 - wfBent(wfRoot.xz);
  vec3 v = wfTurn(wfToEye(mid), -wfYaw), side, up; wfBasis(v, side, up);
  vec2 hf = wfViewHalf(vec3(v.x, abs(v.y), v.z), wfR, wfH);
  vec3 P = side * q.x * hf.x + up * q.y * hf.y, S = wfSurface(P, v, wfR, wfH);
  vec2 g = wfViewGrid(normalize(vec3(v.x, max(v.y, .0), v.z))), c0 = floor(min(g, vec2(WF_FRAMES - 1.001))), t = g - c0;
  vec2 c1 = c0 + (t.x > t.y ? vec2(1., 0.) : vec2(0., 1.)), c2 = c0 + 1.;
  vec3 w = t.x > t.y ? vec3(1. - t.x, t.x - t.y, t.y) : vec3(1. - t.y, t.y - t.x, t.x); w *= w * w; vWfW = w / (w.x + w.y + w.z);
  vWfL = vec3(c0.x + c0.y * WF_FRAMES, c1.x + c1.y * WF_FRAMES, c2.x + c2.y * WF_FRAMES) + float(wfForm) * ${(FRAMES * FRAMES).toFixed(1)};
  vec3 n0 = wfViewDir(c0), n1 = wfViewDir(c1), n2 = wfViewDir(c2), x, y;
  wfBasis(n0, x, y); vWfA = vec2(dot(S, x), dot(S, y)) / wfViewHalf(n0, wfR, wfH) * .5 + .5;
  wfBasis(n1, x, y); vWfB = vec2(dot(S, x), dot(S, y)) / wfViewHalf(n1, wfR, wfH) * .5 + .5;
  wfBasis(n2, x, y); vWfC = vec2(dot(S, x), dot(S, y)) / wfViewHalf(n2, wfR, wfH) * .5 + .5;
  vWfTurn = vec2(cos(wfYaw), sin(wfYaw)); vWfKeep1 = part;
  P = wfTurn(P, wfYaw); wfLocal = vec3(P.x * wfK, P.y + wfH * .5, P.z * wfK);
  ${depth ? '' : `wfNormal = vec3(0., 1., 0.); vWfTint = wfTint(); vWfNear = mix(1., .30, smoothstep(700., 4200., wfDist)); // Beyond the cast shadows a closed crown still stands in its neighbours' shade.
  vWfSun = wfSunlit(mid) * mix(1., mix(1., .66, wfClosed), wfUncast()); vWfKeep = vec2(part, 0.); vWfAt = vec3(clamp((P.y + wfH * .5) / wfH, 0., 1.), WF_STEM[wfForm] * (1. - abs(v.y)), wfClosed);`}
}`,
});
const IMPOSTOR_TAKE = `
  vec2 kA = step(vec2(0.), vWfA) * step(vWfA, vec2(1.)), kB = step(vec2(0.), vWfB) * step(vWfB, vec2(1.)), kC = step(vec2(0.), vWfC) * step(vWfC, vec2(1.));
  vec4 a = texture(uWfAtlas, vec3(vWfA, vWfL.x)), b = texture(uWfAtlas, vec3(vWfB, vWfL.y)), c = texture(uWfAtlas, vec3(vWfC, vWfL.z));
  vec3 w = vWfW * vec3(a.a * kA.x * kA.y, b.a * kB.x * kB.y, c.a * kC.x * kC.y); float cover = w.x + w.y + w.z;
  vec2 foot = max(abs(dFdx(vWfA)), abs(dFdy(vWfA))) * vec2(96., 128.); float lod = log2(max(1., max(foot.x, foot.y)));
  if (cover < mix(.46, .30, saturate(lod * .28)) || wfDither(gl_FragCoord.xy) >= vWfKeep1) discard;`;
const impostorFragment = (depth) => ({
  pars: `precision highp sampler2DArray; uniform sampler2DArray uWfAtlas; ${IMPOSTOR_PARS} flat varying float vWfKeep1;\n${depth ? '' : `${COLOR_OUT}\nuniform vec4 uWfBark; ${OCT_GLSL}\nvec3 wfViewN(vec3 d){ float k = length(viewMatrix[1].xyz); return normalize(mat3(viewMatrix) * vec3(d.x, d.y / k, d.z)); }`}`,
  main: depth ? `{${IMPOSTOR_TAKE}\n}` : `
vec3 wfN; float wfShade, wfLeaf;
{${IMPOSTOR_TAKE}
  w /= cover; vec3 n = wfOctDecode(a.rg) * w.x + wfOctDecode(b.rg) * w.y + wfOctDecode(c.rg) * w.z; n = normalize(n);
  n = vec3(n.x * vWfTurn.x + n.z * vWfTurn.y, n.y, -n.x * vWfTurn.y + n.z * vWfTurn.x); wfN = wfViewN(n);
  float shade = dot(vec3(a.b, b.b, c.b), w) * 2., stem = 1. - smoothstep(vWfAt.y * .75, vWfAt.y + .02, vWfAt.x);
  wfLeaf = 1. - stem; wfShade = shade * mix(1., .46 + .54 * smoothstep(.02, .60, vWfAt.x), vWfAt.z * .8);
  diffuseColor.rgb = mix(vWfTint, uWfBark.rgb, stem * .8) * wfShade;
}`,
});

const modelVertex = (depth) => ({
  pars: `attribute vec3 aCard; attribute float aTree; varying vec3 vWfCard; varying vec2 vWfUv; varying vec3 vWfNormal; uniform vec2 uWfForm; ${depth ? 'flat varying vec2 vWfKeep; varying vec3 vViewPosition;' : COLOR_OUT}`,
  main: `{
  float s = wfTree(int(aTree + .5));
  vec2 keep = uWfForm.y < .5 ? vec2(1., smoothstep(uWfModel.z, uWfModel.w, wfBand)) : vec2(${depth ? '1.' : 'smoothstep(uWfModel.z, uWfModel.w, wfBand)'}, smoothstep(uWfModel.x, uWfModel.y, wfBand));
  if (s <= .004 || wfForm != int(uWfForm.x) || keep.x <= 0. || keep.y >= 1.) { ${HIDE} }
  vec3 P = position * vec3(wfR, wfH, wfR);
  float gust = sin(uWfTime * 1.1 + wfRoot.x * .021 + wfHash * 6.) * .6 + sin(uWfTime * 2.3 + wfHash * 40. + position.y * 5.) * .4;
  P.xz += vec2(.8, .5) * gust * aCard.z * position.y * position.y * min(.5, wfH * .012);
  P = wfTurn(P, wfYaw); wfLocal = vec3(P.x * wfK, P.y, P.z * wfK); wfNormal = wfTurn(normal, wfYaw);
  vWfNormal = wfNormal; vWfCard = aCard; vWfUv = uv; vWfKeep = keep;
  ${depth ? '' : 'vWfTint = wfTint(); vWfNear = mix(1., .30, smoothstep(700., 4200., wfDist)); vWfSun = wfSunlit(wfRoot + vec3(0., wfH * .6 - wfBent(wfRoot.xz), 0.)); vWfAt = vec3(position.y, 0., wfClosed);'}
}`,
});
const MODEL_TAKE = `
  vec3 mask = texture2D(uWfMask, vWfUv).rgb, px = dFdx(vViewPosition), py = dFdy(vViewPosition); float dither = wfDither(gl_FragCoord.xy);
  // A card seen edge-on is a sliver, not leaves: let it go.
  float open = abs(dot(normalize(cross(px, py)), normalize(vViewPosition))), cut = (vWfUv.y < .5 && vWfUv.x > .5 && vWfUv.x < .75 ? .30 : .42) + .6 * smoothstep(.34, .08, open);
  if (vWfCard.x > .5 && mask.r < cut || dither >= vWfKeep.x || dither < vWfKeep.y) discard;`;
const modelFragment = (depth) => ({
  pars: `varying vec3 vWfCard; varying vec2 vWfUv; varying vec3 vWfNormal; uniform sampler2D uWfMask, uWfColor; uniform vec4 uWfBark;\n${depth ? 'flat varying vec2 vWfKeep; varying vec3 vViewPosition;' : `${COLOR_OUT}\nvec3 wfViewN(vec3 d){ float k = length(viewMatrix[1].xyz); return normalize(mat3(viewMatrix) * vec3(d.x, d.y / k, d.z)); }`}`,
  main: depth ? `{${MODEL_TAKE}\n}` : `
vec3 wfN; float wfShade, wfLeaf;
{${MODEL_TAKE}
  vec3 texel = texture2D(uWfColor, vWfUv).rgb * 2.; wfLeaf = step(.5, vWfCard.x);
  wfN = wfViewN(normalize(vWfNormal));
  vec2 ux = dFdx(vWfUv), uy = dFdy(vWfUv);
  vec3 T = px * uy.y - py * ux.y, B = py * ux.x - px * uy.x; float m = max(dot(T, T), dot(B, B));
  if (m > 0. && wfLeaf > .5) { m = inversesqrt(m); vec2 d = mask.gb * 2. - 1.; wfN = normalize(wfN + (T * d.x + B * d.y) * m * -.55); }
  wfShade = vWfCard.y * mix(1., .46 + .54 * smoothstep(.02, .60, vWfAt.x), vWfAt.z * .8);
  diffuseColor.rgb = mix(uWfBark.rgb, vWfTint, wfLeaf) * texel * wfShade;
}`,
});

export function createForestUniforms() {
  return {
    uWfRows: { value: null }, uWfPhoto: { value: null }, uWfCover: { value: null }, uWfAtlas: { value: null },
    uWfTile: { value: Array.from({ length: MAX_TILES }, () => new Vector4()) }, uWfTileB: { value: Array.from({ length: MAX_TILES }, () => new Vector4(1, 0, 1, 0)) },
    uWfModel: { value: new Vector4() }, uWfThin: { value: new Vector4() }, uWfHand: { value: new Vector4() }, uWfCoverAt: { value: new Vector4() },
    uWfTone: { value: new Vector4(1.3, .3, .55, .75) }, uWfBark: { value: new Vector4(.105, .086, .068, 0) },
    uWfEye: { value: new Vector3() }, uWfSlope: { value: new Vector2(1, 1.7) }, uWfCast: { value: new Vector2(500, 1100) }, uWfWeight: { value: 0 }, uWfTime: { value: 0 },
  };
}

export function createImpostorMaterials(uniforms) {
  const color = new MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 1, side: DoubleSide }); color.name = 'wild-forest-impostor';
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide }); depth.name = 'wild-forest-impostor-depth';
  patch(color, 'impostor', impostorVertex(false), impostorFragment(false), { depth: false, uniforms });
  patch(depth, 'impostor-depth', impostorVertex(true), impostorFragment(true), { depth: true, uniforms });
  return { color, depth };
}
/** One pair per form and level: they share a program and differ in uWfForm. */
export function createModelMaterials(uniforms, form, lod) {
  const own = { ...uniforms, uWfForm: { value: new Vector2(form, lod) } };
  const color = new MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 1, side: DoubleSide }); color.name = 'wild-forest-model';
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide }); depth.name = 'wild-forest-model-depth';
  patch(color, 'model', modelVertex(false), modelFragment(false), { depth: false, uniforms: own });
  patch(depth, 'model-depth', modelVertex(true), modelFragment(true), { depth: true, uniforms: own });
  return { color, depth };
}
