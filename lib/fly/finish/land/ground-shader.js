import { FINISH_AIRPORTS_ON } from '../../finish-line.js';
import { WET_STREETS_ON } from '../light/gate.js';
import { wetFlag } from '../light/wet-flag.js';
import { LAND_UNIFORMS, LEVELS, WINDOW } from './canvas.js';
import { GROUND, SAND, SAND_REACH, SHORE, SHORE_ID, SHORE_REACH } from './kit-format.js';
import { LAMP_WAVE_GLSL } from './lamp-wave.js';

/** The ground canvas inside the terrain program (earth-surface-material.js). */
export const LAND_KEY = '|land-4';

export const LAND_DECL = /* glsl */ `
#define LAND_SHORES
precision highp sampler2DArray;
uniform sampler2DArray uLandCanvas;
uniform vec4 uLandWin[${LEVELS}], uLandRect[${LEVELS}], uLandPage[${(LEVELS * WINDOW * WINDOW) / 4}], uLandMix;
uniform vec3 uLandLamp;
${LAMP_WAVE_GLSL}
vec4 landColour = vec4(0.), landReply = vec4(0., 1., 0., 0.); // reply: lamp, wall shade, water, what it is made of; near a shore more (canvas-shaders.js, RESOLVE_RESPONSE)
float landGot = 0., landPaint = 0.;
int landKind = 0; // what the nearest shore is (SHORE)
float landShore = 1e3, landSoft = 1e3; // metres to the shore; to a beach or the foot of a weir, below 0 up the sand
vec2 landIn = vec2(0.); // the way to the land
// Fine to coarse. Each level takes what it can resolve, the rest falls through.
void landSample(vec2 p, vec2 dx, vec2 dy) {
  if (uLandMix.x <= 0.) return;
  vec4 A = vec4(0.), B = vec4(0.); float left = uLandMix.x, best = 0.;
  float a = length(dx), b = length(dy), foot = max(min(a, b), max(a, b) / 8.) * uLandMix.z;
  for (int i = 0; i < ${LEVELS} && left > .004; i++) {
    vec2 q = abs(p - uLandRect[i].xy) / uLandRect[i].z;
    float edge = 1. - max(q.x, q.y);
    if (edge <= 0.) continue;
    vec2 uv = p * uLandWin[i].z + uLandWin[i].xy, at = fract(uv);
    ivec2 g = ivec2(at * ${WINDOW}.);
    int n = i * ${WINDOW * WINDOW} + g.y * ${WINDOW} + g.x;
    float born = uLandPage[n >> 2][n & 3];
    if (born < 0.) continue;
    float w = smoothstep(0., .08, edge) * smoothstep(0., .4, uLandMix.y - born);
    if (i < ${LEVELS - 1}) w *= clamp(1. - log2(foot / uLandWin[i].w), 0., 1.);
    w *= left;
    if (w < .004) continue;
    vec2 gx = dx * uLandWin[i].z, gy = dy * uLandWin[i].z;
    vec4 reply = textureGrad(uLandCanvas, vec3(uv, uLandRect[i].w + ${LEVELS}.), gx, gy);
    if (w > best) { best = w; reply.a = texelFetch(uLandCanvas, ivec3(at * float(textureSize(uLandCanvas, 0).x), int(uLandRect[i].w) + ${LEVELS}), 0).a; B.a = reply.a * 255.; }
    A += w * textureGrad(uLandCanvas, vec3(uv, uLandRect[i].w), gx, gy);
    B.rgb += w * reply.rgb;
    left -= w;
  }
  landGot = uLandMix.x - left;
  if (landGot > .004) { landColour = A / landGot; landReply = vec4(B.rgb / landGot, B.a); }
}
float landRough() { int id = int(landReply.a + .5); return id == ${GROUND.asphalt} ? .86 : id == ${GROUND.concrete} || id == ${GROUND.plaza} ? .80 : id == ${SHORE_ID + SHORE.rock} ? .42 : id == ${SHORE_ID + SHORE.bank} || id == ${SHORE_ID + SHORE.marsh} ? .62 : .95; }
// The level of the canvas at p that is at least so coarse (scene units a texel); -1 where it is not painted. Levels double in texel and reach, so there is nothing to search.
int landLevel(vec2 p, float texel) {
  vec2 q = abs(p - uLandRect[0].xy) / uLandRect[0].z; int i = clamp(int(ceil(max(log2(texel / uLandWin[0].w), log2(max(q.x, q.y) * 1.25)))), 0, ${LEVELS - 1});
  ivec2 g = ivec2(fract(p * uLandWin[i].z + uLandWin[i].xy) * ${WINDOW}.); int n = i * ${WINDOW * WINDOW} + g.y * ${WINDOW} + g.x; return uLandPage[n >> 2][n & 3] >= 0. ? i : -1;
}
float landOut(vec2 p, int i) {
  vec4 t = textureLod(uLandCanvas, vec3(p * uLandWin[i].z + uLandWin[i].xy, uLandRect[i].w + ${LEVELS}.), 0.);
  return t.b > .5 ? ${SHORE_REACH}. * t.r * t.r : abs(t.a * 255. - ${SHORE_ID + SHORE.beach}.) < .5 ? -${SAND_REACH}. * t.g : 0.;
}
// Eight bits hold the distance to a shore: only a page of two metres a texel tells its slope, and so the way to the land.
int landAt = -1; // the level that has it, found once
vec2 landToward(vec2 p, float k) {
  int i = landAt, j = max(i, 0); vec2 e = vec2(uLandWin[j].w * 1.6, 0.), g = vec2(landOut(p + e, j) - landOut(p - e, j), landOut(p + e.yx, j) - landOut(p - e.yx, j)); float l = length(g);
  return i >= 0 && l > .02 ? -g / l : vec2(0.);
}
`;

/** First thing in the colour block, while every pixel of the quad is still in step. */
export const LAND_READ = 'landSample(vEarthFlat, dFdx(vEarthFlat), dFdy(vEarthFlat));';
/** Only the sea's own program asks for these two (sea-part.js): a pixel in true metres, and the way to the land. */
export const SEA_FOOT = /* glsl */ `seaDx = dFdx(vEarthFlat) / max(1., uEarthPattern.z); seaDy = dFdy(vEarthFlat) / max(1., uEarthPattern.z);
  { // The skirt of a tile stands up where its neighbour's flat water cuts the earth's curve short. Every column of it is one place of the sea: filtered like the water round it, or it is a row of posts.
    vec2 to_ = vEarthFlat - cameraPosition.xz; float far_ = max(length(to_), 1.), t = clamp((cameraPosition.y - vEarthHeight) * max(1., uEarthPattern.z) / far_, .02, 1.); to_ /= far_;
    vec2 side_ = vec2(-to_.y, to_.x); float wide_ = abs(dot(seaDx, side_)) + abs(dot(seaDy, side_));
    if (abs(seaDx.x * seaDy.y - seaDx.y * seaDy.x) < .2 * wide_ * wide_ / t) { seaDx = side_ * wide_; seaDy = to_ * wide_ / t; }
  }`;
export const SEA_WAY = `landAt = landLevel(vEarthFlat, 1.7 * max(1., uEarthPattern.z)); if (min(landShore, abs(landSoft)) < ${SHORE_REACH - 5}.) landIn = landToward(vEarthFlat, max(1., uEarthPattern.z));`;
/** After the 9.5 m class map has said where water is: the canvas has the drawn shore, and what kind of shore it is. */
export const LAND_WATER = /* glsl */ `earthWater = mix(earthWater, landReply.b, landGot);
  if (landGot > .5 && int(landReply.a + .5) >= ${SHORE_ID}) {
    landKind = int(landReply.a + .5) & 7; bool wet = landReply.b > .5, soft = landKind == ${SHORE.beach} || landKind == ${SHORE.weir};
    if (landReply.b > .02) landShore = wet ? ${SHORE_REACH}. * landReply.r * landReply.r : 0.;
    if (wet) landSoft = landReply.g > .995 ? 1e3 : ${SHORE_REACH}. * landReply.g * landReply.g; else if (landKind == ${SHORE.beach}) { landSoft = -${SAND_REACH}. * landReply.g; landReply.g = 1.; }
  }`;

/** Last thing in the colour block. up: the terrain's own steepness (a cliff takes no paint, the bumps that towers leave in the elevation model do); sky: how much of it a street sees; region: the z11 reference. */
export const landPaintText = (up, city, region) => /* glsl */ `
if (landGot > .004) {
  landPaint = landColour.a * landGot * (1. - earthWater) * smoothstep(.30, .50, ${up});
  vec3 paint = landColour.rgb / max(landColour.a, .004);
  paint *= paint;
  ${region ? `{ // The place's own hue and value, from the reference every photo is balanced against.
    vec2 t = vec2(vR25Uv.x, 1. - vR25Uv.y) * uR25TileXf.x + uR25TileXf.yz, w = t - uR25RefWin.xy;
    if (uR25RefGain > 0. && min(w.x, w.y) > 0. && max(w.x, w.y) < uR25RefWin.z) {
      vec4 c = textureLod(uR25Ref, fract(t / uR25RefWin.z), 1.);
      vec3 far = c.rgb / max(c.a, .004); float y = max(.02, dot(far, vec3(.2126, .7152, .0722)));
      paint *= mix(vec3(1.), mix(vec3(1.), far / y, .12) * clamp(pow(y / .16, .25), .88, 1.12), smoothstep(.3, .7, c.a));
    }
  }` : ''}
  ${city ? 'if (uWildCity > 0.) { float up = wcMass(vEarthFlat) * 2.2; paint *= mix(1., mix(.70, 1., 1. - up / sqrt(up * up + 420.)), uWildCity); }' : ''}
  { // A beach: the photograph's own light and shade on sand that is not white paper. Where it is dark, a volcano's beach or a dune's grass, it is right.
    int id = int(landReply.a + .5); if (id == ${GROUND.sand} || id == ${SHORE_ID + SHORE.beach}) { float y = dot(authored, vec3(.2126, .7152, .0722)); paint = mix(authored, paint * clamp(y / ${(1.45 * SAND[1]).toFixed(3)}, .72, 1.18), smoothstep(.07, .20, y)); }
  }
  authored = mix(authored, paint, landPaint) * mix(1., landReply.g, landGot * (1. - earthWater));
  wtG *= 1. - landPaint; earthMaterialWeight *= 1. - landPaint; earthCanopyAmount *= 1. - landPaint; cinemaRockAmount *= 1. - landPaint;
}`;
/** Streets are graded flat: most of the elevation model's bumps are roofs and noise there, and a very low sun draws its smallest steps as stripes. */
export const LAND_NORMAL = 'if (landPaint > 0.) normal = normalize(mix(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), .97 * landPaint));';
export const LAND_ROUGHNESS = 'roughnessFactor = mix(roughnessFactor, landRough(), landPaint);';
export const LAND_LAMPS = 'outgoingLight += diffuseColor.rgb * uLandLamp * (4. * landReply.r * landReply.r * landGot * (1. - earthWater) * lampWave(vEarthFlat));';

/** After the last output: LIGHT mirrors the town in what is paved, while it is wet. */
export const LAND_WET = WET_STREETS_ON ? wetFlag(`landPaint > .4 && earthWater < .5 && (landReply.a > .5 && landReply.a < 3.5 || abs(landReply.a - ${GROUND.yard}.) < .5 || abs(landReply.a - ${GROUND.court}.) < .5)`) : '';

/** The additive road ribbons give way inside the canvas; runway lights (class 7) stay, streets on the ground are 9 to 14, and bridges (1 to 6) hand over to the cars that cross them (traffic.js). */
export function yieldToCanvas(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    shader.uniforms.uLandRect = LAND_UNIFORMS.uLandRect; shader.uniforms.uLandMix = LAND_UNIFORMS.uLandMix;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLandAt;').replace('float bendD = distance( wPos.xz, uBendCenter );', 'vLandAt = wPos.xz;\nfloat bendD = distance( wPos.xz, uBendCenter );');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vLandAt; uniform vec4 uLandRect[${LEVELS}], uLandMix;`)
      .replace('#include <opaque_fragment>', `{ vec2 q = abs(vLandAt - uLandRect[${LEVELS - 1}].xy) / uLandRect[${LEVELS - 1}].z; outgoingLight *= mix(1., max(smoothstep(.74, .98, max(q.x, q.y)), vRoadCls < 6.5 ? smoothstep(4500., 8000., distance(vLandAt, cameraPosition.xz)) : step(vRoadCls, 7.5)), uLandMix.x)${FINISH_AIRPORTS_ON ? ' * step(.5, abs(vRoadCls - 7.))' : ''}; }\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = function () { return key.call(this) + LAND_KEY; };
}
