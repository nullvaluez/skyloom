/**
 * NATURE: the shaders of the forest. A tree is one row of numbers written by
 * the worker (plant.js); the vertex stage reads it, stands it on the drawn
 * terrain, decides how much of it shows (always a gradual scale), which level
 * and what the season has made of it. Leaves are lit by what the crown lets
 * through (art/finish/nature/trees.py), so model and impostor agree.
 */
import { DoubleSide, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, ShaderChunk, Vector2, Vector3, Vector4 } from 'three';
import '../image/chunk.js';
import { applyBendAnchor } from '../../toy-world/world-bend.js';
import { applyDaylightSurface } from '../../daylight-depth.js';
import { applyNightGroundReceiver } from '../../night-ground.js';
import { TERRAIN_SHADOW_UNIFORMS, terrainShadowGLSL, terrainShadowKey, terrainShadowMode } from '../../terrain-shadow.js';
import { lookShadowTerrainSoft, lookShadowTerrainSoftUniform } from '../../look-shadow.js';
import { FOOT_GROUND_ON, FOOT_WORLD_ON } from '../../finish-line.js';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { MAX_TILES } from '../../wild/forest-engine.js';
import { BARK_FRAGMENT, BARK_UNIFORMS, BARK_VERTEX } from '../foot/ground/bark.js';
import { SWAY } from '../foot/world/sway.js';
import { HOMES_MASK_UNIFORMS } from '../homes/mask.js';
import { SUN_MAPS_ON } from '../light/gate.js';
import { FROST_UNIFORMS, RIME, SEASON_GLSL, SEASON_UNIFORMS } from './season.js';
import { LONE } from './forest-config.js';
import { ACACIA, BAMBOO, BAOBAB, BEECH, BEECH_BARE, BEECH_HELD, BIRCH, BIRCH_BARE, CANE, COW, CYPRESS, DATE, EMERGENT, FIR, FORMS, GUM, HAZE, HEDGE, JUNIPER, LOG, MANGROVE, MAPLE, OAK, OAK_BARE, OAK_HELD, OLIVE, PALM, PICTURE_OF, PINE, PLANE, POPLAR, RAIN, SAGUARO, SCRUB, SHRUB, SNAG, SPRUCE, STAND, STAND_BARE, STAND_BROAD, STAND_CONIFER, STAND_MIXED, STAND_TROPIC, STONE_PINE, THICKET, THICKET_BARE, YOUNG } from './species.js';
import { BOOK, OCT_GLSL, TWIGS_THIN, viewGlsl } from './tree-bake.js';
import { LEVELS, UNIT } from './trees.js';

// Linear albedo of one leaf in summer, two colours it turns to, and the bark. A needle is darker and greyer than a leaf.
const LEAF = {
  [OAK]: [[0.070, 0.118, 0.030], [0.24, 0.115, 0.036], [0.20, 0.070, 0.030]], [MAPLE]: [[0.066, 0.130, 0.031], [0.42, 0.135, 0.022], [0.34, 0.050, 0.020]],
  [BEECH]: [[0.078, 0.142, 0.034], [0.36, 0.200, 0.040], [0.26, 0.105, 0.030]], [BIRCH]: [[0.100, 0.160, 0.044], [0.48, 0.320, 0.036], [0.40, 0.215, 0.030]],
  [POPLAR]: [[0.110, 0.164, 0.040], [0.52, 0.345, 0.032], [0.44, 0.250, 0.030]], [PLANE]: [[0.084, 0.134, 0.038], [0.34, 0.215, 0.046], [0.25, 0.130, 0.036]],
  [SPRUCE]: [[0.042, 0.068, 0.042]], [FIR]: [[0.049, 0.077, 0.043]], [PINE]: [[0.068, 0.096, 0.046]], [STONE_PINE]: [[0.062, 0.097, 0.038]], [CYPRESS]: [[0.042, 0.065, 0.032]], [JUNIPER]: [[0.062, 0.082, 0.051]],
  [EMERGENT]: [[0.066, 0.112, 0.032]], [RAIN]: [[0.050, 0.104, 0.028]], [PALM]: [[0.078, 0.112, 0.036]], [GUM]: [[0.082, 0.104, 0.062]], [ACACIA]: [[0.080, 0.092, 0.047]], [DATE]: [[0.078, 0.098, 0.052]], [CANE]: [[0.112, 0.156, 0.046]],
  [THICKET]: [[0.090, 0.144, 0.036], [0.36, 0.180, 0.038], [0.27, 0.110, 0.034]], [YOUNG]: [[0.054, 0.086, 0.044]], [HEDGE]: [[0.050, 0.080, 0.034]], [COW]: [[0.1, 0.1, 0.1]], [LOG]: [[0.1, 0.1, 0.1]],
  [OLIVE]: [[0.098, 0.112, 0.076]], [BAOBAB]: [[0.085, 0.116, 0.045]], [BAMBOO]: [[0.108, 0.152, 0.048]], [SAGUARO]: [[0.075, 0.098, 0.055]], [MANGROVE]: [[0.046, 0.088, 0.028]],
  // What an oak and a young beech hold until spring: brown leather and pale copper.
  [OAK_HELD]: [[0.070, 0.118, 0.030], [0.098, 0.066, 0.046], [0.084, 0.055, 0.040]], [BEECH_HELD]: [[0.078, 0.142, 0.034], [0.150, 0.112, 0.082], [0.130, 0.092, 0.066]],
  [SHRUB]: [[0.078, 0.104, 0.040], [0.26, 0.120, 0.045], [0.18, 0.085, 0.040]], [SCRUB]: [[0.115, 0.118, 0.080]],
  [STAND_BROAD]: [[0.077, 0.134, 0.033], [0.34, 0.155, 0.034], [0.26, 0.090, 0.028]], [STAND_CONIFER]: [[0.047, 0.075, 0.043]], [STAND_TROPIC]: [[0.056, 0.106, 0.030]], [STAND_MIXED]: [[0.056, 0.098, 0.033], [0.18, 0.110, 0.034], [0.14, 0.078, 0.030]],
};
// Bark, whatever the picture of it: a tenth to a sixth of the light, grey-brown. Brighter than that the trunks at a wood's edge stand like a fence under their dark crowns.
const BARK = { [DATE]: [0.135, 0.105, 0.078], [CANE]: [0.130, 0.145, 0.060], [ACACIA]: [0.150, 0.125, 0.098], [OLIVE]: [0.135, 0.125, 0.110], [BAOBAB]: [0.205, 0.180, 0.162], [BAMBOO]: [0.150, 0.165, 0.066], [SAGUARO]: [0.082, 0.108, 0.058], [MANGROVE]: [0.120, 0.100, 0.085], [BIRCH]: [0.150, 0.140, 0.122], [BIRCH_BARE]: [0.148, 0.137, 0.119], [BEECH]: [0.150, 0.144, 0.128], [BEECH_BARE]: [0.155, 0.147, 0.131], [MAPLE]: [0.145, 0.132, 0.114], [PLANE]: [0.160, 0.151, 0.131], [POPLAR]: [0.155, 0.148, 0.127], [PINE]: [0.160, 0.105, 0.072], [STONE_PINE]: [0.155, 0.112, 0.082], [GUM]: [0.170, 0.155, 0.135], [PALM]: [0.160, 0.140, 0.112], [SNAG]: [0.165, 0.158, 0.146], [LOG]: [0.150, 0.135, 0.105], [OAK_BARE]: [0.140, 0.126, 0.108], [STAND_BARE]: [0.140, 0.127, 0.110] };
/** One tree in twenty has a white stem: a birch, among those that share its bare form (birch and poplar, one in seven). */
const WHITE = `(wfForm == ${BIRCH} && wfHash < .6 || wfForm == ${BIRCH_BARE} && wfHash < .33)`;
const BARK_MEAN = [[0.45, 0.398, 0.334], [1.119, 1.083, 1.001], [0.824, 0.323, 0.144], [0.424, 0.424, 0.396]]; // twice the mean of each bark picture (leaves.py)
// Without leaves it is the twigs that take the light: a grey haze, brown in the sun and violet by the sky. Dark, because each stands alone: what is between them is there to be seen.
export const TWIGS = { [OAK_BARE]: [0.069, 0.061, 0.050], [BEECH_BARE]: [0.072, 0.066, 0.058], [BIRCH_BARE]: [0.069, 0.055, 0.052], [THICKET_BARE]: [0.071, 0.058, 0.048], [SNAG]: [0.17, 0.165, 0.16], [STAND_BARE]: [0.0700, 0.0635, 0.0552] };
export const n3 = (v) => v.toFixed(4), vec = (c) => `vec3(${c.map(n3).join(',')})`;
export const table = (type, name, list, print) => `const ${type} ${name}[${list.length}]=${type}[${list.length}](${list.map(print).join(',')});`;
export const leafOf = (i, k) => (LEAF[i] ? LEAF[i][k] ?? LEAF[i][0] : TWIGS[i]);
export const NEEDLES = [SPRUCE, FIR, PINE, STONE_PINE, CYPRESS, JUNIPER, YOUNG, STAND_CONIFER];

const TREE_GLSL = /* glsl */ `
precision highp usampler2D;
uniform highp usampler2D uWfRows, uWfTable; uniform sampler2D uWfCover;
uniform vec4 uWfTile[${MAX_TILES}], uWfTileB[${MAX_TILES}];
uniform vec4 uWfThin, uWfHand, uWfCoverAt;
uniform vec3 uWfEye; uniform vec2 uWfSlope, uWfCast, uNatLod[${LEVELS}], uNatCast, uNatBare; uniform float uWfWeight, uWfTime, uNatFrost;${FOOT_WORLD_ON ? ' uniform vec4 uFootSway;' : ''}
${table('vec3', 'NAT_BARK', FORMS.map((_, i) => BARK[i] ?? [0.15, 0.130, 0.110]), vec)}
${table('float', 'NAT_LOW', FORMS.map((f) => f.low), n3)}
${table('float', 'NAT_SLIM', FORMS.map((f) => f.r / f.h), n3)}
${table('float', 'NAT_TWIGS', FORMS.map((_, i) => (TWIGS[i] ? 1 : 0)), n3)}
${table('int', 'NAT_PICTURE', PICTURE_OF, String)}
${table('int', 'NAT_HAZE', FORMS.map((_, i) => HAZE.indexOf(i) + 1), String)}
${table('float', 'NAT_NEEDLE', FORMS.map((_, i) => (NEEDLES.includes(i) ? 1 : i === STAND_MIXED ? 0.5 : 0)), n3)}
vec3 wfRoot, wfTint; vec2 wfFloor; float wfR, wfH, wfHash, wfTone, wfYaw, wfK, wfDist, wfBand, wfClosed, wfTurned, wfThinned, wfSnow, wfCalm, wfLean, wfLit; int wfForm;
float natByte(uint v, int at) { return float(v >> at & 255u) / 255.; }
/** Reads tree \`id\` and what tree-table.js knows of its place; returns its scale, 0 when it is not drawn. */
float wfTree(int id) {
  ivec2 at = ivec2(id & 2047, id >> 11); uvec4 m = texelFetch(uWfTable, at, 0); if ((m.y & 64u) == 0u) return 0.;
  uvec4 t = texelFetch(uWfRows, at, 0); int line = 2048 + at.y, slot = int(texelFetch(uWfCover, ivec2(line & 63, line >> 6), 0).r * 255. + .5); vec4 A = uWfTile[slot];
  if (A.w <= 0. || A.z <= 0.) return 0.;
  vec2 p = A.xy + vec2(float(t.x & 65535u), float(t.x >> 16)) / 65536. * A.z; float y = uintBitsToFloat(m.x);
  wfR = float(t.y & 255u) * .12; wfH = float(t.y >> 8 & 255u) * .25; wfForm = int(m.y & 63u); wfK = uWfTileB[slot].z;
  wfHash = natByte(t.y, 24); wfTone = natByte(t.z, 24); wfClosed = natByte(t.z, 16); wfYaw = float(t.w >> 8 & 255u) * .0246;
  wfTurned = natByte(m.y, 8); wfThinned = natByte(m.y, 16); wfSnow = natByte(m.y, 24);
  float rank = float(t.z & 65535u) / 65536., grade = natByte(m.w, 0) * 2.55, white = natByte(m.w, 16), twigs = NAT_TWIGS[wfForm]; wfLean = natByte(m.w, 8) * 4.; wfLit = natByte(m.w, 24);
  wfTint = vec3(float(m.z & 1023u), float(m.z >> 10 & 1023u), float(m.z >> 20 & 1023u)) / 1023.; wfTint *= wfTint;
  // What a floor of snow sends up into the crowns, as shares of the sun's light and of the sky's. Bare twigs let a good part of the sun through to it.
  float sunny = wfLean * max(.1, flyF.sunDir.y); wfFloor = white * vec2(sunny * exp(-wfClosed * mix(1.6, .45, twigs) / max(.12, sunny)), mix(.95, mix(.40, .75, twigs), wfClosed));
  bool stand = wfForm >= ${STAND} || A.z > 5e3 * wfK, cow = wfForm == ${COW} || wfForm == ${LOG};
  float bend = distance(p, uBendCenter); bend *= bend * uBendK;
  wfDist = length(vec3((p.x - uWfEye.x) / wfK, y + wfH * .5 - bend - uWfEye.y, (p.y - uWfEye.z) / wfK));
  float hand = smoothstep(uWfHand.x, uWfHand.y, wfDist), f, share;
  if (stand && wfForm < ${STAND}) hand = smoothstep(${LONE[0].toFixed(2)} * uWfHand.x, ${LONE[1].toFixed(2)} * uWfHand.y, wfDist); // a town's trees: near by they are HOMES' garden trees, which end sooner
  if (stand) {
    ivec2 c = ivec2(floor((p - uWfCoverAt.xy) * uWfCoverAt.z));
    float near = all(greaterThanEqual(c, ivec2(0))) && all(lessThan(c, ivec2(32))) ? texelFetch(uWfCover, ivec2(c.x, c.y), 0).r : 0.;
    f = wfDist < uWfThin.z ? 1. : pow(uWfThin.z / wfDist, uWfThin.w);
    share = f * (1. - near * (1. - hand)) * (1. - smoothstep(uWfHand.z, uWfHand.w, wfDist));
  } else { f = wfDist < uWfThin.x ? 1. : pow(uWfThin.x / wfDist, uWfThin.y); share = f * (1. - hand); }
  share *= uWfWeight;
  float s = clamp((share * 1.115 - rank) / (.115 * share + .0005), 0., 1.);
  s *= smoothstep(wfHash * .5, wfHash * .5 + .5, A.w);
  if (cow) s *= 1. - smoothstep(900., 1200., wfDist);
  s *= 1. - smoothstep(uWfSlope.x, uWfSlope.y, grade + (wfTone - .5) * .5);
  float wide = cow ? 1. : min(2.6, 1. / sqrt(f)); wfR *= wide * s; wfH *= mix(1., wide, .22) * s;
  wfBand = wfDist * (1. + (wfHash - .5) * .18); wfCalm = smoothstep(350., 1500., wfDist);
  // On a slope the downhill side of the root flare must stay buried.
  wfRoot = vec3(p.x, y - .25 - min(grade, 1.4) * wfR * .10, p.y);
  return s;
}
/** How far a tree is past the ones that cast real shadows, 0..1. */
float wfUncast() { return smoothstep(uWfCast.x, uWfCast.y, wfDist * (1. + (wfTone - .5) * .3)); }
/** Beyond the cast shadows a closed crown still stands in its neighbours' shade, the more of it the further its hillside turns from the sun. */
float wfShaded() { return mix(1., mix(1., mix(.30, .92, smoothstep(0., 1.5, wfLean)), wfClosed), wfUncast()); }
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
float wfBent(vec2 p) { float d = distance(p, uBendCenter); return d * d * uBendK; }
`;

/** The ground, the season and a slow noise: for the table (tree-table.js) and for what else grows (turf.js). */
export const PLACE_GLSL = /* glsl */ `
uniform vec2 uWfPhase;
${GROUND_GLSL}
${SEASON_GLSL}
/** 0..1 over cells of one unit, about a point of the world that stays where the origin of the scene moves: the lattice closes after 1024 cells. */
float wfPatch(vec2 p) {
  vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); vec4 c = vec4(mod(i, 1024.), mod(i + 1., 1024.));
  vec4 h = fract(sin(vec4(dot(c.xy, vec2(12.99, 78.23)), dot(c.zy, vec2(12.99, 78.23)), dot(c.xw, vec2(12.99, 78.23)), dot(c.zw, vec2(12.99, 78.23)))) * 4375.85);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
`;

const DITHER = ShaderChunk.fly_image ? '#include <fly_image>\n#define wfDither() flyDither()\n#define natHashed() flyHashed()\n' : '#define natHashed()\nfloat wfDither() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }\n';

/**
 * The light of a leaf, in place of three's surface terms: what the crown lets
 * through from that side, a share thrown back, a yellower share passed on, and
 * most of that when one looks into the sun. Bark is an ordinary surface.
 */
const LIGHT = /* glsl */ `
#define FLY_SUN_THROUGH // light/sun-glsl.js: what turns its back to the sun is lit too, a leaf from behind
vec3 natOpen = vec3(0., 1., 0.), natOpenW = vec3(0., 1., 0.), natLeafN = vec3(0., 1., 0.); float natShare = 1., natLeaf = 1., natWrap = 0., natCastNear = 0., natSun = 1., natTurn = 0., natSky = 1.15; // natTurn: a picture of a crown, and how much its two sides differ
flat varying float vNatNeedle; flat varying vec2 vNatFloor;
// A picture has no gaps through which one sees the lit side of what stands behind: its dark side is never quite dark.
float natThrough(float d) { return natTurn > 0. ? pow(max(natShare, .01), 1. - natTurn * d) : clamp(natShare + 2.7 * natShare * (1. - natShare) * d, 0., 1.); }
void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 L = directLight.direction, a = material.diffuseContribution;
  float through = natThrough(dot(natOpen, L)), nl = dot(natLeafN, L);
  through = mix(through, sqrt(through), natCastNear); // close by, the shadow map draws part of it
  float front = mix(max(nl, 0.), saturate((nl + .55) / 1.55) * .72, natWrap), back = mix(max(-nl, 0.), .24, natWrap);
  if (vNatNeedle > 1.5) { // twigs are round: they have no face
    front = .40 + .16 * nl; back = .24;
    // From afar, with the sun behind the eye, a wood of them is no field of pale blossom: brown shows between them, and what they shade themselves.
    float afar = smoothstep(700., 2600., length(vViewPosition));
    a *= mix(vec3(1.), vec3(1., .965, .87), afar) * mix(1., .62, afar * smoothstep(.15, .95, dot(geometryViewDir, L)));
  }
  // What comes through a leaf is yellower than what it throws back, and most of it goes on the way it came: a crown between the eye and the sun glows.
  float into = .5 - .5 * dot(geometryViewDir, L), glow = into * into * into * into;
  vec3 pass = vNatNeedle > 1.5 ? a * .30 : a * mix(vec3(1.36, 1.30, .36), vec3(.62, .60, .34), vNatNeedle);
  // More than one leaf's share: in a crown light goes from leaf to leaf before it leaves.
  vec3 lit = a * (1.35 * front + .24) + pass * (.62 * back + .14 + .85 * glow * (.35 + .65 * through));
  reflectedLight.directDiffuse += RECIPROCAL_PI * directLight.color * natSun * through * mix(a * max(nl, 0.), lit, natLeaf);
  vec3 H = normalize(L + geometryViewDir); float sheen = pow(saturate(dot(natLeafN, H)), 18.);
  reflectedLight.directSpecular += directLight.color * natSun * through * sheen * .040 * natLeaf * (1. - natWrap) * (1. - .8 * min(vNatNeedle, 1.)); // the upper side of a leaf is waxed
}
void RE_IndirectDiffuse_Leaf(const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float sky = min(1., 1.9 * natShare); // half the sphere is all a leaf at the rim of a crown can see, and all of that is open to it
  vec3 light = irradiance * sky;
#ifdef FLY_IMAGE
  float bright = ${SUN_MAPS_ON ? 'mix(flySunLit, mix(.6, 1., flySunLit), natCastNear)' : '1.'}; // far off only a hill throws a shadow: there is no sun to pass on
  light += flyF.sunE.rgb * bright * vec3(.085, .092, .058) * (.35 + .65 * natShare) * natLeaf; // sunlight the crowns pass on to one another: a wood's shade is green, not black
  light += (flyF.sunE.rgb * vNatFloor.x + flyF.amb[0].rgb * vNatFloor.y) * (.62 - .38 * natOpenW.y) * (.45 + .55 * natShare); // over snow it is full of light from below
  ${SUN_MAPS_ON ? 'if (natTurn > 0.) light *= 1. + .5 * smoothstep(250., 800., length(vViewPosition)) * (1. - flySunLit) * max(natOpenW.y, 0.) * (1. - .6 * min(vNatNeedle, 1.));' : ''} // far off, behind a hill, the tops of broad crowns hold the sky, or one sees no crown in the wood
#endif
  reflectedLight.indirectDiffuse += natSky * light * RECIPROCAL_PI * material.diffuseContribution * mix(1., vNatNeedle > 1.5 ? 2.3 : 1.9, natLeaf); // a leaf takes light on both faces, a twig from all round
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf
#undef RE_IndirectDiffuse
#define RE_IndirectDiffuse RE_IndirectDiffuse_Leaf
`;
const AFTER_LIGHT = '#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= .3 * natShare;';

/** eye: a depth material that is drawn from the camera, not from the sun. */
export function patch(material, key, vertex, fragment, { depth, uniforms, lamps = true, light = LIGHT, eye = false, place = '' }) {
  const mode = depth ? null : terrainShadowMode();
  applyBendAnchor(material);
  if (!depth) { applyDaylightSurface(material, 'canopy'); if (lamps) applyNightGroundReceiver(material, 'canopy', { heightM: 10, coolFill: 0.018 }); }
  const before = material.onBeforeCompile, base = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    let sun = 'float wfSunlit(vec3 p){ return 1.; }';
    if (mode) { Object.assign(shader.uniforms, TERRAIN_SHADOW_UNIFORMS); if (mode !== 'horizon' && lookShadowTerrainSoft()) shader.uniforms.uTsSoft = lookShadowTerrainSoftUniform; sun = `${terrainShadowGLSL(mode)}\nfloat wfSunlit(vec3 p){ return terrainShadowLit(p,vec3(0.,1.,0.)); }`; }
    // The rows replace instancing: a local instanceMatrix feeds the engine's hooks.
    let v = shader.vertexShader.replace('#include <batching_pars_vertex>', `${TREE_GLSL}\n${place ? `${place}\n${sun}` : ''}\n${vertex.pars}`).replace('#include <batching_vertex>', '');
    v = v.replace('#include <uv_vertex>', `#include <uv_vertex>\nmat4 instanceMatrix = mat4(1.);\nvec3 wfLocal = vec3(0.), wfNormal = vec3(0., 1., 0.);\n${vertex.main}\ninstanceMatrix[3].xyz = wfRoot;`);
    if (depth && vertex.pars.includes('vViewPosition')) v = v.replace('#include <project_vertex>', '#include <project_vertex>\nvViewPosition = -mvPosition.xyz;');
    v = v.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = wfNormal;').replace('#include <begin_vertex>', 'vec3 transformed = wfLocal;');
    shader.vertexShader = `#undef USE_BATCHING\n#define USE_INSTANCING\n${depth && !eye ? '#define WF_SUN\n' : ''}${v}`;
    let f = shader.fragmentShader;
    if (depth) f = f.replace('#include <uv_pars_fragment>', `#include <uv_pars_fragment>\n${DITHER}${fragment.pars}`).replace('#include <alphatest_fragment>', fragment.main);
    else {
      f = f.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${DITHER}${light}${fragment.pars}`)
        .replace('#include <map_fragment>', fragment.main).replace('#include <normal_fragment_begin>', 'float faceDirection = 1.;\nvec3 normal = normalize(mix(natLeafN, natOpen, .5) + vec3(1e-5));\nvec3 nonPerturbedNormal = normal;').replace('#include <lights_fragment_end>', AFTER_LIGHT);
      if (f.includes('reflectedLight.indirectDiffuse += (ngLight + ')) f = f.replace('reflectedLight.indirectDiffuse += (ngLight + ', 'reflectedLight.indirectDiffuse += (ngLight * .30 + ');
    }
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => `${base}|nature-tree-1-${key}${terrainShadowKey(mode)}`;
  return material;
}

export const HIDE = 'gl_Position = vec4(2., 2., 2., 1.); return;';
// How much darker the foot of a crown is in a closed wood: hardly, where the light falls through bare twigs.
export const GLOOM = 'float natGloom(float closed, float twigs) { return closed * mix(.85, .30, twigs); }\n';
export const TO_VIEW = 'vec3 natToView(vec3 d) { float k = length(viewMatrix[1].xyz); return normalize(mat3(viewMatrix) * vec3(d.x, d.y / k, d.z)); }\n';
export const SNOW = /* glsl */ `
vec3 natFrosted(vec3 c, float share) { return mix(c, ${RIME}, vNatFrost * share); }
// It lies on what looks up, and not on all of that: hold is a spray's own luck, from slid off to deep.
vec3 natSnowed(vec3 c, float up, float snow, float hold) { return mix(c, vec3(.74, .79, .87), snow * .62 * smoothstep(.10, .85, up * .75 + hold - .72)); }
float natUp(vec3 n) { return dot(n, viewMatrix[1].xyz) / length(viewMatrix[1].xyz); }
float natNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); vec4 h = fract(sin(vec4(dot(i, vec2(12.99, 78.23)), dot(i + vec2(1., 0.), vec2(12.99, 78.23)), dot(i + vec2(0., 1.), vec2(12.99, 78.23)), dot(i + 1., vec2(12.99, 78.23)))) * 437.585); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
`;
export const FLAT_OUT = 'flat varying vec3 vNatTint, vNatBark; flat varying vec4 vNatState, vNatFade; flat varying float vNatNeedle, vNatFrost; flat varying vec2 vNatFloor;'; // state: sun, near shadows, snow, thinned; fade: in, out, tone, turned
export const FLAT_IN = 'flat varying vec3 vNatTint, vNatBark; flat varying vec4 vNatState, vNatFade; flat varying float vNatFrost;';
// A herd has one coat: black, red, or black and white.
const COAT = `wfClosed < .4 ? vec3(.030, .027, .025) : wfClosed < .7 ? vec3(.185, .080, .042) : vec3(.60, .58, .54)`;
export const setFlat = (fade) => `vNatTint = wfTint; vNatBark = (wfForm == ${COW} ? ${COAT} : ${WHITE} ? vec3(.27, .26, .245) : NAT_BARK[wfForm]) * (.86 + .28 * wfHash); vNatNeedle = NAT_TWIGS[wfForm] > .5 ? 2. : NAT_NEEDLE[wfForm]; vNatFade = vec4(${fade}, wfTone, wfTurned); vNatFloor = wfFloor; vNatFrost = clamp(uNatFrost * 1.3 - .3 * wfTone, 0., 1.) * (1. - wfSnow);`;

const IMPOSTOR_PARS = 'varying vec2 vWfA, vWfB; flat varying vec3 vWfL; flat varying vec2 vWfTurn; varying vec4 vWfAt; varying vec3 vWfIn; flat varying vec3 vWfTo, vWfAxes; flat varying float vWfKeep;'; // L: two pictures and how much of the second (tree-bake.js, wfPick); keep: how much of the tree is there
const impostorVertex = (depth) => ({
  pars: `${viewGlsl(BOOK)}\n${IMPOSTOR_PARS}\n${depth ? '' : FLAT_OUT}`,
  main: `{
  int corner = gl_VertexID % 6; vec2 q = vec2(corner == 1 || corner == 2 || corner == 4 ? 1. : -1., corner == 2 || corner == 4 || corner == 5 ? 1. : -1.);
  float s = wfTree(gl_VertexID / 6); vec2 band = ${depth ? 'uNatCast' : `uNatLod[${LEVELS - 1}]`}; float part = wfForm >= ${STAND} ? 1. : smoothstep(band.x, band.y, wfBand);
  if (s <= .004 || part <= 0.${depth ? '' : ' || NAT_HAZE[wfForm] > 0'}) { ${HIDE} }
  ${depth ? `float shade = 1. - wfUncast(); if (shade <= .02) { ${HIDE} } wfR *= shade; wfH *= shade;` : ''}
  vec3 mid = wfRoot; mid.y += wfH * .5 - wfBent(wfRoot.xz);
  vec3 v = wfTurn(wfToEye(mid), -wfYaw), side, up; wfBasis(v, side, up);
  vec2 hf = wfViewHalf(vec3(v.x, abs(v.y), v.z), wfR, wfH);
  vec3 P = side * q.x * hf.x + up * q.y * hf.y, S = wfSurface(P, v, wfR, wfH);
  vWfL = wfPick(v, S, wfR, wfH, vWfA, vWfB); vWfL.xy += float(NAT_PICTURE[wfForm]) * ${(BOOK.frames ** 2).toFixed(1)};
  vWfTurn = vec2(cos(wfYaw), sin(wfYaw)); vWfKeep = part;
  P = wfTurn(P, wfYaw); wfLocal = vec3(P.x * wfK, P.y + wfH * .5, P.z * wfK);
  ${depth ? '// A caster stands behind its own crown, or half of that lies in its own shadow; never so far that the ground under it is lit.\n  vec3 away = wfToEye(mid); away *= min(wfR * .6 + wfH * .42 * away.y, wfH * .45 / max(.2, away.y)); wfLocal -= vec3(away.x * wfK, away.y, away.z * wfK);' : ''}
  // Where in the crown the ray passes, in its own radii: the fragment finds the face of the outline there.
  float foot = NAT_LOW[wfForm], half1 = wfH * (1. - foot) * .5; vWfAxes = vec3(wfR, half1, wfR);
  vWfIn = vec3(side * q.x * hf.x + up * q.y * hf.y) + vec3(0., wfH * .5 - (wfH - half1), 0.); vWfIn /= vWfAxes; vWfTo = normalize(v / vWfAxes); vWfIn -= vWfTo * dot(vWfIn, vWfTo);
  // x height within the tree, y share of the crown's foot seen from the side, z how closed the wood is
  vWfAt = vec4(clamp((P.y + wfH * .5) / wfH, 0., 1.), wfForm == ${COW} || wfForm == ${LOG} ? 2. : NAT_LOW[wfForm] * (1. - abs(v.y)), wfClosed, NAT_TWIGS[wfForm]);
  ${depth ? '' : `${setFlat(`wfForm >= ${STAND} ? -1. : 1., wfCalm`)}
  vNatState = vec4(wfLit * wfShaded(), 1. - wfUncast(), wfSnow, 0.);
  // The picture stands where the crown's front is, not at its middle: there it would lie in its neighbours' shadows.
  vec3 front = wfToEye(mid) * mix(wfR * .45, wfH * .32, v.y * v.y); wfLocal += vec3(front.x * wfK, front.y, front.z * wfK);`}
}`,
});
const IMPOSTOR_TAKE = `
  vec2 kA = step(vec2(0.), vWfA) * step(vWfA, vec2(1.)), kB = step(vec2(0.), vWfB) * step(vWfB, vec2(1.)); float bias = flyMipBias() * 1.1; // the points of firs are finer than a pixel: the samples of many pictures find them, a blurred one has none
  vec4 a = texture(uWfAtlas, vec3(vWfA, vWfL.x), bias), b = texture(uWfAtlas, vec3(vWfB, vWfL.y), bias);
  vec2 w = vec2((1. - vWfL.z) * a.a * kA.x * kA.y, vWfL.z * b.a * kB.x * kB.y); float cover = w.x + w.y; w /= max(cover, 1e-3);
  float stem = 1. - smoothstep(vWfAt.y * .80, vWfAt.y + .02, vWfAt.x), soft = vWfAt.w; // under the crown's foot it is bark
  vec2 foot = max(abs(dFdx(vWfA)), abs(dFdy(vWfA))) * vec2(${BOOK.w}., ${BOOK.h}.); float lod = max(0., log2(max(1., max(foot.x, foot.y))) + bias);
  float dither = wfDither();
  // Bare twigs are thinner than a pixel: they show by their share of it, not by a threshold that makes clumps of them.
  if (soft > .1 || vWfKeep < 1.) natHashed();
  if (cover < mix(mix(.42, .28, saturate(lod * .28)), dither * .97 + .02, soft) || fract(dither + .37) >= vWfKeep) discard;`;
const impostorFragment = (depth) => ({
  pars: `precision highp sampler2DArray; uniform sampler2DArray uWfAtlas; ${IMPOSTOR_PARS}\n${depth ? '' : `${FLAT_IN}\n${OCT_GLSL}${TO_VIEW}${GLOOM}${SNOW}`}`,
  main: depth ? `{${IMPOSTOR_TAKE}\n}` : `{${IMPOSTOR_TAKE}
  vec3 n = normalize(wfOctDecode(a.rg) * w.x + wfOctDecode(b.rg) * w.y + vec3(0., 1e-3, 0.));
  bool trunk = stem > .5 && vWfAt.y < 1.5;
  vec3 o = normalize((vWfIn + vWfTo * sqrt(max(0., 1. - dot(vWfIn, vWfIn)))) / vWfAxes); o = trunk ? n : vNatFade.x < 0. ? normalize(mix(o, n, .85)) : normalize(o + vec3(0., .22, 0.)); // a stand is many crowns: each has a side of its own that lies in the shade
  natLeafN = natToView(vec3(n.x * vWfTurn.x + n.z * vWfTurn.y, n.y, -n.x * vWfTurn.y + n.z * vWfTurn.x));
  natOpenW = vec3(o.x * vWfTurn.x + o.z * vWfTurn.y, o.y, -o.x * vWfTurn.y + o.z * vWfTurn.x); natOpen = natToView(natOpenW);
  natLeaf = trunk ? 0. : max(1. - stem, vWfAt.w); natWrap = .5; natCastNear = vNatState.y;
  natShare = (a.b * w.x + b.b * w.y) * mix(1., .40 + .60 * smoothstep(.02, .62, vWfAt.x), natGloom(vWfAt.z, vWfAt.w) * (1. - .6 * vNatFade.y)); natShare = trunk ? mix(.36, .16, vWfAt.z) : max(natShare, stem * mix(.5, .2, vWfAt.z)); // a trunk stands in the shade of its own crown, the deeper the closer the wood
  // The levels before are also darkened by their own small shadows. So measured (lab-match.js), and the trunks' .7 below.
  if (vNatFade.x < 0.) natShare = min(1., 2.1 * natShare * natShare + .02); // ten crowns on ten pixels: only light and dark tell them apart
  natTurn = vNatNeedle > 1.5 ? .80 : mix(.85, vNatFade.x < 0. ? .85 : .60, vNatNeedle); natSun = vNatState.x * (trunk ? .5 : vNatNeedle > 1.5 ? 1.12 : mix(.73, .68, vNatNeedle)); natSky = (trunk ? 1. : vNatNeedle > 1.5 ? 1.4 : mix(1.5, 1.8, vNatNeedle)) * (1. + .45 * vWfAt.z); // a closed wood carries its own shade, and the picture's occlusion lays a second one over it
  vec3 tone = mix(vNatTint * mix(vec3(.40, .385, .37), vec3(.314, .275, .239), vWfAt.w), vNatBark * .7, stem);
  tone = natFrosted(tone, trunk ? .12 : mix(.10 + .28 * max(natUp(natLeafN), 0.), .4, vWfAt.w));
  diffuseColor.rgb = natSnowed(tone, mix(natUp(natLeafN), natOpenW.y, .35), vNatState.z * mix(1., .26, vWfAt.w), mix(natNoise(vWfIn.xy * vWfAxes.xy * .55 + vNatFade.z * 91.), vNatFade.z, mix(.35, .8, vWfAt.w)));
}`,
});

const modelVertex = (depth) => ({
  pars: `attribute vec4 aPos, aOpen, aKind; attribute vec2 aUv; attribute float aTree; uniform vec2 uNatForm; varying vec3 vNatUv; varying vec4 vNatOpen, vNatKind; ${depth ? 'flat varying vec4 vNatFade; varying vec3 vViewPosition;' : `${FLAT_OUT}\n${GLOOM}`}${depth || !FOOT_GROUND_ON ? '' : `\n${BARK_VERTEX.pars}`}`,
  main: `{
  float s = wfTree(int(aTree + .5)); int level = int(uNatForm.y + .5);
  // In over the band of the level before, out over its own. The last level alone casts, from the eye on, and gives way to the impostors' shadows.
  vec2 keep = ${depth ? 'vec2(1., smoothstep(uNatCast.x, uNatCast.y, wfBand))' : 'vec2(level == 0 ? 1. : smoothstep(uNatLod[max(level, 1) - 1].x, uNatLod[max(level, 1) - 1].y, wfBand), smoothstep(uNatLod[level].x, uNatLod[level].y, wfBand));\n  if (NAT_HAZE[wfForm] > 0) keep = level == 0 ? keep : level == 1 ? vec2(keep.x, smoothstep(uNatBare.x, uNatBare.y, wfBand)) : vec2(0.)'};
  if (s <= .004 || wfForm != int(uNatForm.x + .5) || keep.x <= 0. || keep.y >= 1.) { ${HIDE} }
  vec3 P = aPos.xyz * ${UNIT.toFixed(2)} * vec3(wfR, wfH, wfR); bool bark = aKind.x < .5;
  if (bark && level > 1) P.xz *= mix(min(1., NAT_SLIM[wfForm] * wfH / wfR), 1., smoothstep(NAT_LOW[wfForm] * .6, NAT_LOW[wfForm] * 1.3, aPos.y * ${UNIT.toFixed(2)})); // under a crown twice as wide stands no trunk twice as thick${depth || !FOOT_GROUND_ON ? '' : BARK_VERTEX.main}
  float gust = sin(uWfTime * 1.1 + wfRoot.x * .021 + wfHash * 6.) * .6 + sin(uWfTime * 2.3 + wfHash * 40.) * .4, flutter = sin(uWfTime * 3.7 + aKind.z * 40.);
${FOOT_WORLD_ON ? '  gust = mix(gust, .45 * uFootSway.z + sin(dot(wfRoot.xz, uFootSway.xy) * .045 - uWfTime * 1.25 + wfHash * 1.7) * .55 + sin(uWfTime * 2.7 + wfHash * 40.) * .4, uFootSway.w); // whoever stands under them sees them bend to the real wind, a gust that runs through them (foot/world/)\n' : ''}  P.xz += (${FOOT_WORLD_ON ? 'mix(vec2(.8, .5), uFootSway.xy * uFootSway.z, uFootSway.w)' : 'vec2(.8, .5)'} * gust * aPos.w * ${UNIT.toFixed(2)} + vec2(.12, -.09) * flutter * aKind.x * aPos.y) * min(.55, wfH * .014);
  P = wfTurn(P, wfYaw); wfLocal = vec3(P.x * wfK, P.y, P.z * wfK);
  ${depth ? 'vec3 away = wfToEye(wfRoot) * min(1.6, wfR * .3) * aKind.x; wfLocal -= vec3(away.x * wfK, away.y, away.z * wfK);' : ''}
  vNatOpen = vec4(wfTurn(aOpen.xyz * 2. - 1., wfYaw), aOpen.w); wfNormal = normalize(vNatOpen.xyz + vec3(0., 1e-4, 0.));
  vNatUv = vec3(aUv, aKind.z); vNatKind = vec4(aKind.x, aKind.y, clamp(P.y / wfH, 0., 1.), NAT_TWIGS[wfForm]);
  ${depth ? 'vNatFade = vec4(keep, wfTone, wfTurned);' : `${setFlat('keep')}
  vNatOpen.w *= mix(1., .40 + .60 * smoothstep(.02, .62, vNatKind.z), natGloom(wfClosed, NAT_TWIGS[wfForm]));
  vNatState = vec4(wfLit, 1. - wfUncast(), wfSnow, bark ? mix(.5, .24, smoothstep(60., 130., wfDist)) : wfThinned);`}
}`,
});
const MODEL_TAKE = `
  vec4 tex = texture2D(uNatLeafColour, vNatUv.xy); vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition); float dither = wfDither();
  // A card seen edge-on is a sliver, not leaves: let it go.
  vec3 plane = cross(px, py); float open = abs(dot(plane, vViewPosition)) / max(1e-12, length(plane) * length(vViewPosition));
  vec2 foot = max(abs(dFdx(vNatUv.xy)), abs(dFdy(vNatUv.xy))) * 2048.; float lod = log2(max(1., max(foot.x, foot.y)));
  // Fine twigs, and leaves far down the mips, show by their share of the pixel; near ones have an edge.
  // Each card counts its own steps, so that two thin ones behind each other hide more than one.
  float share = fract(dither + vNatUv.z * 7.) * .96 + .03, cut = mix(mix(.45, .32, saturate(lod * .25)), share, saturate(lod * .7) * (vNatKind.w > .5 ? 1. : .35)), fade = fract(dither + .37);
  if (vNatKind.x > .5 && lod * (vNatKind.w > .5 ? 1. : .35) > .35 || vNatFade.x < 1. || vNatFade.y > 0.) natHashed();
  if (vNatKind.x > .5 && tex.a * (vNatKind.w > .5 ? mix(1., ${TWIGS_THIN}, saturate(lod * .7)) : 1.) < cut + .5 * smoothstep(.22, .05, open) || fade >= vNatFade.x || fade < vNatFade.y) discard;`;
const modelFragment = (depth) => ({
  pars: `varying vec3 vNatUv; varying vec4 vNatOpen, vNatKind; uniform sampler2D uNatLeafColour, uNatLeafData;${depth ? '' : ` ${table('vec3', 'NAT_BARKN', BARK_MEAN.map((c) => c.map((v) => 2 / v)), vec)}`}\n${depth ? 'flat varying vec4 vNatFade; varying vec3 vViewPosition;' : `${FLAT_IN}\n${TO_VIEW}${SNOW}`}${depth || !FOOT_GROUND_ON ? '' : `\n${BARK_FRAGMENT.pars}`}`,
  main: depth ? `{${MODEL_TAKE}\n}` : `{${MODEL_TAKE}
  vec4 dat = texture2D(uNatLeafData, vNatUv.xy); natLeaf = vNatKind.x * max(smoothstep(.03, .10, dat.b), vNatKind.w);
  // In late autumn a leaf is there or gone by its own number.
  if (natLeaf > .5 && dat.b < vNatState.w && vNatState.w > .05 && vNatKind.w < .5) discard;
  natOpenW = normalize(vNatOpen.xyz); natOpen = natToView(natOpenW); natWrap = .55 * vNatKind.w; natShare = clamp(vNatOpen.w * mix(.55, 1.12, dat.a), 0., 1.); natCastNear = vNatState.y; natSun = vNatState.x;
  if (vNatKind.x > .5) {
    vec2 ux = dFdx(vNatUv.xy), uy = dFdy(vNatUv.xy); vec3 T = px * uy.y - py * ux.y, B = px * uy.x - py * ux.x; // B runs up the spray: v runs down
    float flip = ux.x * uy.y - uy.x * ux.y < 0. ? -1. : 1.; T = normalize(T * flip); B = normalize(B * flip); vec3 N = normalize(cross(T, B)); vec2 d = dat.rg * 2. - 1.;
    vec3 n = T * d.x + B * d.y + N * sqrt(max(.05, 1. - dot(d, d))); natLeafN = normalize(dot(N, vViewPosition) < 0. ? -n : n); // the face one sees
  } else natLeafN = natOpen;${FOOT_GROUND_ON ? BARK_FRAGMENT.main : ''}
  if (vNatKind.x < .5) { natShare = max(natShare, vNatState.w); natSun *= 2. * vNatState.w; } else if (natLeaf < .5) natShare = max(natShare, .5); // bark is seen past the leaves that shade it; from afar the crown's own shade counts
  float hue = (dat.b * 2. - 1.1) * (1. - vNatKind.w); vec3 leaf = vNatTint * tex.rgb * 2. * (.84 + .32 * vNatKind.y) * mix(vec3(1.), vec3(1. + .16 * hue, 1., 1. - .10 * hue), natLeaf);
  leaf = natFrosted(leaf, mix(.10 + .28 * max(natUp(natLeafN), 0.), .4, vNatKind.w));
  diffuseColor.rgb = natSnowed(mix(vNatBark * ${FOOT_GROUND_ON ? 'mix(tex.rgb * (vNatKind.x > .5 ? vec3(2.) : NAT_BARKN[int(vNatUv.x * 16.) & 3]), barkIs, barkNear)' : 'tex.rgb * (vNatKind.x > .5 ? vec3(2.) : NAT_BARKN[int(vNatUv.x * 16.) & 3])'}, leaf, natLeaf), vNatKind.x > .5 ? natUp(natLeafN) : natOpenW.y, vNatState.z * mix(1., .26, vNatKind.w), mix(fract(vNatUv.z * 5.3), vNatFade.z, mix(.35, .8, vNatKind.w))); // thin wood holds little snow
}`,
});

export function createForestUniforms() {
  return {
    uWfRows: { value: null }, uWfTable: { value: null }, uWfPhoto: { value: null }, uWfCover: { value: null }, uWfAtlas: { value: null }, uWfBook: { value: null }, uNatLeafColour: { value: null }, uNatLeafData: { value: null },
    uWfTile: { value: Array.from({ length: MAX_TILES }, () => new Vector4()) }, uWfTileB: { value: Array.from({ length: MAX_TILES }, () => new Vector4(1, 0, 1, 0)) },
    uWfThin: { value: new Vector4() }, uWfHand: { value: new Vector4() }, uWfCoverAt: { value: new Vector4() }, uNatLod: { value: Array.from({ length: LEVELS }, () => new Vector2()) }, uNatCast: { value: new Vector2() }, uNatBare: { value: new Vector2() },
    uWfEye: { value: new Vector3() }, uWfPhase: { value: new Vector2() }, uWfSlope: { value: new Vector2(1, 1.7) }, uWfCast: { value: new Vector2(500, 1100) }, uWfWeight: { value: 0 }, uWfTime: { value: 0 }, ...(FOOT_WORLD_ON && { uFootSway: SWAY }),
    ...SEASON_UNIFORMS, ...FROST_UNIFORMS, ...HOMES_MASK_UNIFORMS, ...(FOOT_GROUND_ON && BARK_UNIFORMS),
  };
}

function pair(name, key, vertex, fragment, uniforms) {
  const color = new MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 1, side: DoubleSide }); color.name = `nature-${name}`;
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide }); depth.name = `nature-${name}-depth`;
  patch(color, key, vertex(false), fragment(false), { depth: false, uniforms });
  patch(depth, `${key}-depth`, vertex(true), fragment(true), { depth: true, uniforms });
  return { color, depth };
}
/** A lit material for whatever else grows (turf.js): it brings its own vertex and colour text and its own lamps, and gets the trees' reading of the ground, their season and the light of a leaf. */
export function createGrownMaterial(name, vertex, fragment, uniforms) {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: DoubleSide }); m.name = `nature-${name}`;
  return patch(m, name, vertex, fragment, { depth: false, uniforms, lamps: false, place: PLACE_GLSL });
}
export const createImpostorMaterials = (uniforms) => pair('impostor', 'impostor', impostorVertex, impostorFragment, uniforms);
/** One pair per form and level: they share a program and differ in uNatForm. */
export const createModelMaterials = (uniforms, form, level) => pair('tree', 'model', modelVertex, modelFragment, { ...uniforms, uNatForm: { value: new Vector2(form, level) } });
