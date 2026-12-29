import { DoubleSide, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, Vector3, Vector4 } from 'three';
import { applyBendAnchor } from '../../toy-world/world-bend.js';
import { hdrGuardSurface } from '../../hdr-guard.js';
import { TERRAIN_SHADOW_UNIFORMS, terrainShadowGLSL, terrainShadowKey, terrainShadowMode } from '../../terrain-shadow.js';
import { lookShadowTerrainSoft, lookShadowTerrainSoftUniform } from '../../look-shadow.js';
import { FINISH_DOORSTEP_ON, FINISH_XMAS_ON } from '../../finish-line.js';
import { OUT, OUT_ALL } from './out.js';
import { SEASON_UNIFORMS } from '../nature/season.js';
import { HOUSE, TILES } from './house-shader.js';
import { thingTable } from './props-model.js';
import { SNOW, SNOW_GLSL, SNOW_VERTEX } from './roof-snow.js';
import { WORLD_UNIFORMS } from './world/world-shader.js';

/** What all homes share. homes-layer.js fills it. */
export function createHomeUniforms() {
  return {
    ...SEASON_UNIFORMS, ...WORLD_UNIFORMS, uHomeRows: { value: null }, uHomeTile: { value: Array.from({ length: TILES }, () => new Vector4()) },
    uHomeEye: { value: new Vector3() }, uHomeK: { value: 1 }, uHomeNight: { value: new Vector4() }, uHomeFestive: { value: 0 },
    uThings: { value: thingTable() }, uThingCold: { value: 0 }, uHallOpen: { value: 1 }, uLetters: { value: null }, uFigures: { value: null }, ...(FINISH_XMAS_ON && { uHomeYule: { value: new Vector4() } }), ...(FINISH_DOORSTEP_ON && { uHomeOut: OUT, uHomeOutAll: OUT_ALL }), // the homes that stand whole (../doorstep/mount.js)
  };
}

const HIDE = 'gl_Position = vec4(2., 2., 2., 1.); return;';
/** What is drawn: its attributes and vertex code (which leaves hP, hN, hmRoot, hmH, hmDist), the call that runs it, the fragment code (hSurface, hRough, hGlass, hLamp), and for the snow a noise of the place and a number of the building's (noise, own); metal: what says how much of it is metal, where some is. */
const PLACE = (sun, how) => `#include <uv_vertex>
mat4 instanceMatrix = mat4(1.);
{
  bool drawn = ${how.call};
  if (!drawn || ${sun ? 'hmDist > uHomeBand.y * 1.02' : 'hmDist < uHomeBand.x || hmDist >= uHomeBand.y'}) { ${HIDE} }
  hmPass();
}
instanceMatrix[3].xyz = hmRoot;`;

function once(text, from, to) {
  if (text.split(from).length !== 2) throw new Error(`homes: anchor ${from}`);
  return text.replace(from, () => to);
}

/** The place of a home comes from its row; the engine's bend reads it as an instance's origin. */
function patch(material, { sun, uniforms, band, how }) {
  const mode = sun ? null : terrainShadowMode();
  applyBendAnchor(material);
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, uniforms, { uHomeBand: band });
    let shade = 'float hmSunlit(vec3 p) { return 1.; }';
    if (mode) { Object.assign(shader.uniforms, TERRAIN_SHADOW_UNIFORMS); if (mode !== 'horizon' && lookShadowTerrainSoft()) shader.uniforms.uTsSoft = lookShadowTerrainSoftUniform; shade = `${terrainShadowGLSL(mode)}\nfloat hmSunlit(vec3 p) { return terrainShadowLit(p, vec3(0., 1., 0.)); }`; }
    let v = once(shader.vertexShader, '#include <batching_pars_vertex>', `${how.vertex}\n${sun ? '' : `${shade}\n${SNOW_VERTEX}\nvarying float vHmSun, vHomeUp; varying vec3 vHmN;`}`).replace('#include <batching_vertex>', '');
    v = once(v, '#include <uv_vertex>', PLACE(sun, how) + (sun ? '' : '\n{ float bent = distance(hmRoot.xz, uBendCenter); vHmSun = hmSunlit(hmRoot + vec3(0., hmH - bent * bent * uBendK, 0.)); vHmN = normalize(normalMatrix * hN); vHomeUp = hP.y; vRoofSnow = natSeason(hmRoot.y + hmH).w; }'));
    v = v.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = hN;').replace('#include <begin_vertex>', 'vec3 transformed = hP;');
    shader.vertexShader = `#undef USE_BATCHING\n#define USE_INSTANCING\n${sun ? '#define HM_SUN\n' : ''}${v}`;
    if (sun) return;
    let f = once(shader.fragmentShader, '#include <common>', `#include <common>\n${how.fragment}\n${SNOW_GLSL}\nvarying float vHmSun, vHomeUp, vRoofSnow; varying vec3 vHmN;`);
    f = once(f, '#include <color_fragment>', `vec3 hCol = hSurface(); flyAbove = vHomeUp;
{ vec3 up = normalize(vHmN); float white = roofSnow(vRoofSnow, dot(up, viewMatrix[1].xyz), clamp(dot(up, viewMatrix[2].xyz) * 1.6, 0., 1.), ${how.noise}, ${how.own}); hCol = mix(hCol, ${SNOW}, white); hRough = mix(hRough, .8, white); hGlass *= 1. - white; hLamp *= 1. - .6 * white; }
diffuseColor.rgb = max(hCol * (1. - .22 * uHomeNight.z), vec3(.003));`);
    f = once(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(hRough, .45, uHomeNight.z * .6), .06, hGlass);');
    if (how.metal) f = once(f, '#include <metalnessmap_fragment>', `float metalnessFactor = ${how.metal};`);
    f = once(f, '#include <normal_fragment_begin>', 'float faceDirection = 1.;\nvec3 normal = ' + (how.normal ?? 'normalize(vHmN)') + ';\nvec3 nonPerturbedNormal = normal;');
    f = once(f, '#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vHmSun; reflectedLight.directSpecular *= vHmSun;');
    f = once(f, '#include <opaque_fragment>', 'outgoingLight += hLamp;\n#include <opaque_fragment>');
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => `finish-${how.key}|${sun ? 'sun' : 'eye'}|${key}${terrainShadowKey(mode)}`;
  return material;
}

/** band: uniform with this level's distances, cast: the same for its shadow. All levels share two programs. how: homes, or what props-shader.js and hall-shader.js describe. */
export function createHomeMaterials(uniforms, band, how = HOUSE, cast = band) {
  const color = new MeshStandardMaterial({ roughness: 1, metalness: 0, side: DoubleSide }), depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });
  color.name = how.key; depth.name = `${how.key}-depth`;
  patch(color, { sun: false, uniforms, band, how });
  patch(depth, { sun: true, uniforms, band: cast, how });
  return { color: hdrGuardSurface(color), depth };
}
