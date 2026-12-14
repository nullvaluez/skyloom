// The same footprint carries its family, seed and sampled albedo through
// both rings. Add material variation to muted roofs before lighting, without
// grading the satellite image, every fragment or the final frame.
import { CITY_MATERIALS } from './fly-constants.js';
import { pinned } from './fly-pins.js';
import { PHOTO_LIGHT_ON, PHOTO_SURFACES_ON } from './photo-flags.js';

export const CITY_MATERIALS_ON = pinned(CITY_MATERIALS, '__flyCityMaterialsOverride').enabled === true
  && !PHOTO_LIGHT_ON && !PHOTO_SURFACES_ON;
export const CITY_MATERIALS_KEY = CITY_MATERIALS_ON ? '|city-materials-v2' : '';
export const cityMaterialDay = { value: 0 };

// Linear reflectance. Small homes and attached residences have a different
// mix of coverings from large commercial, industrial and office buildings.
// Chroma in the actual map takes precedence over this fallback palette.
const finishes = new Float32Array([
  .36,.109,.061,  .094,.137,.185,  .54,.533,.49,   .21,.116,.082,
  .072,.080,.087, .098,.193,.172,  .32,.337,.342,  .43,.235,.136,
  .48,.49,.484,   .13,.157,.177,   .29,.331,.351,  .18,.157,.135,
  .072,.078,.088, .153,.208,.193,  .34,.343,.326,  .59,.587,.547,
]);

const roofFinish = `
// WORLD_LOOK encodes wall modes in the style or the red channel. Leave
// those codes, facade colours, glass, parapets and equipment unchanged.
#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
if (aBuildingStyle.z < .5 && normal.y > .55 && vColor.r < 1. && uCityMaterialDay > 0.) {
  float family = aBuildingStyle.x;
  bool home = family == 0. || family == 6.;
  int variant = int(mod(aBuildingStyle.y, 8.)) + (home ? 0 : 8);
  vec3 photo = vColor.rgb;
  float hi = max(max(photo.r,photo.g),photo.b);
  float lo = min(min(photo.r,photo.g),photo.b);
  float muted = 1.-smoothstep(.23,.58,(hi-lo)/(hi+.02));
  float y = dot(photo,vec3(.2126,.7152,.0722));
  vec3 finish = uCityRoofFinish[variant] * clamp(.50+1.9*y,.48,1.33);
  vColor.rgb = mix(photo,finish,muted*uCityMaterialDay*(home ? .69 : .46));
}
#endif
`;

export function applyCityBuildings(shader) {
  if (!CITY_MATERIALS_ON) return;
  const anchor = '#include <color_vertex>';
  if (!shader.vertexShader.includes(anchor)) throw Error('CITY_MATERIALS: missing vertex colour');
  shader.uniforms.uCityMaterialDay = cityMaterialDay;
  shader.uniforms.uCityRoofFinish = { value: finishes };
  shader.vertexShader = 'uniform float uCityMaterialDay;\nuniform vec3 uCityRoofFinish[16];\n' +
    shader.vertexShader.replace(anchor, anchor + roofFinish);
}
