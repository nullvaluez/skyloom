import { FrontSide, MeshDepthMaterial, RGBADepthPacking, Vector4 } from 'three';
import '../image/api.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { KIND } from '../city/families.js';
import { createCityMaterial } from '../city/material.js';
import { FACADES, LIGHT_MAX, PLAIN, UV_UNIT } from './surfaces.js';

/**
 * The material of every landmark: the city's own (finish/city/material.js), so a famous tower has the same glass,
 * reveals and rooms as its neighbours, with three things added to its text: vertices that say bays, storeys and
 * surface themselves, plain surfaces read in metres (stone, steel, copper), and floodlight baked per vertex.
 * scripts/finish/verify-landmarks.mjs holds the lines of the city's text that are replaced here.
 */
export const SLOTS = 128; // landmarks of a place times three levels
const vectors = (n) => Array.from({ length: n }, () => new Vector4());
/** Shared by all places; engine.js fills them from the pack. */
export const SURFACE_UNIFORMS = {
  uKitA: { value: null }, uKitD: { value: null }, uCityKit: { value: 0 },
  uCityFocus: { value: new Float32Array(FACADES.length) }, // the city's newer text asks facade by facade how sharp its sheets are: ours come together
  uFam: { value: vectors(FACADES.length * 4) },
  uPlain: { value: vectors(PLAIN.length) }, // layer, bump, full of holes
};
export const placeUniforms = (k) => ({
  uLmSite: { value: vectors(SLOTS) }, // x, y, z of the foot in the mesh; fade: 0 to 1 in, -1 to 0 out
  uLmLamp: { value: vectors(SLOTS) }, // three groups a landmark, linear rgb times radiance; w of the first: it follows a line, of the others: how much of it one sees
  uLmK: { value: k }, // scene units a metre, east and south
  uLmTurn: { value: new Vector4(-1, 1, 0, 0) }, // the one landmark of a place that turns about its point: its slot, axis east and south, angle
});

const once = (text, from, to) => {
  if (text.split(from).length !== 2) throw new Error(`landmark material: the city's text has changed at: ${from.slice(0, 70)}`);
  return text.replace(from, () => to);
};
const every = (text, from, to) => { if (!text.includes(from)) throw new Error(`landmark material: missing ${from}`); return text.split(from).join(to); };

export const TURN_GLSL = /* glsl */ `
uniform vec4 uLmTurn;
vec3 lmTurned(vec3 p, int base) {
  if (base != int(uLmTurn.x)) return p;
  vec3 a = vec3(uLmTurn.y, 0., uLmTurn.z);
  float c = cos(uLmTurn.w), s = sin(uLmTurn.w);
  return p * c + cross(a, p) * s + a * dot(a, p) * (1. - c);
}
`;
const UV_REACH = (32767 * UV_UNIT).toFixed(8); // a normalised 1 in texture units
const PLACE_GLSL = /* glsl */ `
attribute vec4 aLmA, aLmB; // bytes, normalised: read otherwise the card's compiler builds the program a second time
#define lmA floor(aLmA * 255. + .5) // facade or sheet, seed, kind (0 plain, 1 wall, 2 wall on a roof, 3 glows by itself), storeys or glow * 64
#define lmB floor(aLmB * 255. + .5) // bay m * 32 or metal * 255, storey m * 32 or roughness * 128, slot, light group
uniform vec4 uLmSite[${SLOTS}];
uniform vec4 uLmLamp[${SLOTS}];
uniform float uLmK;
${TURN_GLSL}
vec2 lmAnchor;
`;
const PLACED = /* glsl */ `
int lmSlot = int(lmB.z + .5), lmBase = lmSlot / 3 * 3;
vec4 lmFoot = uLmSite[lmSlot];
vec3 lmOwn = lmTurned(position, lmBase), transformed = vec3(lmOwn.x * uLmK + lmFoot.x, lmOwn.y + lmFoot.y, lmOwn.z * uLmK + lmFoot.z);
lmAnchor = uLmLamp[lmBase].w > .5 ? transformed.xz : lmFoot.xz;
`;
const VARYINGS = /* glsl */ `
varying vec4 vLm;      // sheet or -1, metal, roughness, share of the sky it sees
varying vec4 vLmLight; // floodlight, fade
varying vec3 vLmGlow;  // its own light
`;
const VERTEX = /* glsl */ `
{
  vec4 a = lmA, b = lmB;
  bool wall = a.z > .5 && a.z < 2.5;
  vec3 tint = mix(color / 12.92, pow((color + .055) / 1.055, vec3(2.4)), step(.04045, color));
  vCity = vec4(wall ? a.x : 0., a.y, wall ? (a.z < 1.5 ? ${KIND.wall + KIND.street}. : ${KIND.wall}.) : ${KIND.roof}., wall ? a.w : 1.);
  vCityTint = tint;
  vCityN = lmNormal;
  vCityUv = aLmUv * ${UV_REACH};
  vCityM = vec4(position.y, vCityM.y, wall ? b.xy / 32. : vec2(1.));
  vLm = vec4(wall ? -1. : a.x, b.x / 255., b.y / 128., aLmSky);
  vec3 lit = aLmN.xyz * aLmN.xyz * ${LIGHT_MAX.toFixed(1)};
  vLmLight = vec4(lit.x * uLmLamp[lmBase].rgb + lit.y * uLmLamp[lmBase + 1].rgb + lit.z * uLmLamp[lmBase + 2].rgb, lmFoot.w);
  vLmGlow = a.z > 2.5 ? tint * uLmLamp[lmBase + int(b.w + .5)].rgb * a.w / 64. : vec3(0.);
}
`;
const PLAIN_SURFACE = /* glsl */ `
float lmMetal = 0., lmPane = 1.; vec2 lmSlope = vec2(0.);
if (vLm.x > -.5) {
  vec4 sheet = uPlain[int(vLm.x + .5)];
  vec2 gx = cDx * cBlur, gy = cDy * cBlur;
  vec3 at = vec3(vCityUv, sheet.x);
  vec4 A = textureGrad(uKitA, at, gx, gy), D = textureGrad(uKitD, at, gx, gy);
  if (sheet.z > .5) { if (D.g < .98) flyHashed(); if (D.g <= flyDither()) discard; } // a truss far away: as much steel as there is
  cAlbedo = mix(A.rgb, A.rgb * 2. * vCityTint, A.a);
  cRough = clamp(D.r * vLm.z, .05, 1.);
  cAo = lmPane = D.b;
  lmMetal = sheet.z > .5 ? 0. : D.g * vLm.y;
  if (sheet.y > 0.) {
    const float e = 1.5 / 512.;
    vec2 rise = vec2(textureGrad(uKitD, at + vec3(e, 0., 0.), gx, gy).a, textureGrad(uKitD, at + vec3(0., e, 0.), gx, gy).a) - D.a;
    lmSlope = vec2(dot(rise, cDx), dot(rise, cDy)) / e * .25 * sheet.y;
  }
  if (lmMetal > .02) { // polished steel shows the sky it faces and the town below it
    vec3 V = normalize(cityWorld(vViewPosition)), R = reflect(-V, cNw);
    vec3 sky = skyRadiance(vec3(R.x, max(R.y, 0.) + .02, R.z), cRough);
    vec3 town = uCinemaKeyColor * uCinemaAir.w * (.02 + .06 * max(uCinemaKey.y, 0.)) + sky * .28;
    cRefl = mix(town, sky, smoothstep(-.25, .15, R.y)) * cAlbedo * (1. + .6 * pow(1. - clamp(dot(V, cNw), 0., 1.), 5.));
    cMirror = lmMetal * (1. - .55 * cRough);
  }
}
cAo *= vLm.w;
cGlow += vLmLight.rgb * cAlbedo * mix(.55, 1., cAo) * lmProud * (1. - cGlass) + vLmGlow * lmPane;
`;
const BUMP = /* glsl */ `
if (lmSlope != vec2(0.)) {
  vec3 lmX = dFdx(vViewPosition), lmY = dFdy(vViewPosition), lmR1 = cross(lmY, normal), lmR2 = cross(normal, lmX);
  float lmDet = dot(lmX, lmR1);
  normal = normalize(abs(lmDet) * normal + sign(lmDet) * (lmSlope.x * lmR1 + lmSlope.y * lmR2));
}
`;

function placeVertices(shader, uniforms) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = once(shader.vertexShader, '#include <begin_vertex>', PLACED);
}

export function createLandmarkMaterial(uniforms) {
  const material = createCityMaterial({ fadeUniform: { value: 1 } }), city = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.side = FrontSide;
  material.onBeforeCompile = (shader, renderer) => {
    city.call(material, shader, renderer);
    placeVertices(shader, uniforms);
    Object.assign(shader.uniforms, SURFACE_UNIFORMS);
    let v = `#undef USE_BATCHING\n${shader.vertexShader}`, f = shader.fragmentShader; // drawn in pieces (card.js), not a real BatchedMesh
    const families = /uniform vec4 uFam\[\d+\];/.exec(v)?.[0] ?? '', mine = `uniform vec4 uFam[${FACADES.length * 4}];`;
    v = every(v, families, mine);
    v = once(v, 'attribute vec2 aBendAnchor;', `${PLACE_GLSL}attribute vec2 aLmUv;\nattribute vec3 aLmN;\nattribute float aLmSky;\n#define aBendAnchor lmAnchor\n${VARYINGS}`);
    v = once(v, '#include <beginnormal_vertex>', 'vec3 lmNormal = lmTurned(normal, int(lmB.z + .5) / 3 * 3), objectNormal = vec3(lmNormal.x, lmNormal.y * uLmK, lmNormal.z);');
    v = once(v, 'vCityM.y = wcMass(wAnchor.xz);', `vCityM.y = wcMass(wAnchor.xz);${VERTEX}`);
    f = every(f, families, mine).replace(/cC\.x == \d+\./g, 'false'); // what the city does to one family of its own is not meant for the facade of ours with that number
    f = once(f, '#include <common>', `#include <common>\n#include <fly_image>\nuniform vec4 uPlain[${PLAIN.length}];${VARYINGS}`);
    f = once(f, '#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vLmLight.w < 0.) flyFadeOut(-vLmLight.w); else if (vLmLight.w < .999) flyFadeIn(vLmLight.w);');
    f = once(f, 'cAlbedo = mix(A.rgb * trimTone, A.rgb * 2. * vCityTint, A.a);', 'cAlbedo = mix(A.rgb, A.rgb * 2. * vCityTint, A.a);');
    // Lamps stand at the foot of a wall: its piers catch their light, windows and spandrels lie back in the dark.
    f = once(f, 'cRough = D.r; cGlass = D.g; cAo = D.b;', 'cRough = D.r; cGlass = D.g; cAo = D.b; lmProud = .10 + 1.05 * smoothstep(.385, .5, D.a);');
    f = once(f, 'float cSeed = cC.y,', 'float lmProud = 1., cSeed = cC.y,');
    f = once(f, 'diffuseColor.rgb = max(cAlbedo, vec3(.004));', `${PLAIN_SURFACE}diffuseColor.rgb = max(cAlbedo, vec3(.004));`);
    f = once(f, '#include <metalnessmap_fragment>', 'float metalnessFactor = lmMetal;');
    f = once(f, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>${BUMP}`);
    f = once(f, 'reflectedLight.indirectSpecular *= mix(.25, 1., sky) * cAo * (1. - cGlass);', 'reflectedLight.indirectSpecular *= mix(.25, 1., sky) * cAo * (1. - cGlass) * (1. - .9 * lmMetal);');
    shader.vertexShader = v;
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => `landmarks-4|${key}`;
  return material;
}

/** Shadows are cast from where the landmark stands, curve of the Earth included, and through the holes of a truss. */
export function createLandmarkDepth(uniforms) {
  const material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  material.onBeforeCompile = (shader) => {
    placeVertices(shader, uniforms);
    shareBendUniforms(shader.uniforms);
    Object.assign(shader.uniforms, { uKitD: SURFACE_UNIFORMS.uKitD, uPlain: SURFACE_UNIFORMS.uPlain });
    shader.fragmentShader = once(once(shader.fragmentShader, '#include <common>', `#include <common>\nuniform highp sampler2DArray uKitD;\nuniform vec4 uPlain[${PLAIN.length}];\nvarying vec3 vLmHole;`), '#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
vec2 lmDx = dFdx(vLmHole.xy), lmDy = dFdy(vLmHole.xy);
if (vLmHole.z > -.5) { vec4 sheet = uPlain[int(vLmHole.z + .5)]; if (sheet.z > .5 && textureGrad(uKitD, vec3(vLmHole.xy, sheet.x), lmDx, lmDy).g <= .02 + .96 * fract(dot(floor(gl_FragCoord.xy), vec2(.754877666, .569840291)))) discard; }`);
    shader.vertexShader = once(`#undef USE_BATCHING\n${shader.vertexShader}`, '#include <common>', `#include <common>\nuniform vec2 uBendCenter;\nuniform float uBendK;\nattribute vec2 aLmUv;\nvarying vec3 vLmHole;\n${PLACE_GLSL}`)
      .replace('#include <project_vertex>', `vec4 lmPos = modelMatrix * vec4(transformed, 1.), lmAt = modelMatrix * vec4(lmAnchor.x, 0., lmAnchor.y, 1.);
float lmD = distance(lmAt.xz, uBendCenter);
lmPos.y -= lmD * lmD * uBendK;
vec4 mvPosition = viewMatrix * lmPos;
vLmHole = vec3(aLmUv * ${UV_REACH}, lmA.z < .5 ? lmA.x : -1.);
gl_Position = projectionMatrix * mvPosition;`);
  };
  material.customProgramCacheKey = () => 'landmarks-depth-3';
  return material;
}
