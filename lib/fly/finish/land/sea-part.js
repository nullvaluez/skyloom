import { BEACH_NORMAL, BEACH_ROUGHNESS, beachText, landSeaCall, waterDecl, WATER_HERE } from './water-shader.js';
import { LAND_READ, LAND_WATER, SEA_FOOT, SEA_WAY } from './ground-shader.js';

/**
 * The water, the surf and the beach as a program of their own (earth-surface-material.js, groundPart 'sea'), drawn over the ground of the
 * tiles that hold water (sea-drawing.js). In one program with rock, woods and streets they cost 13 of 31 s of compiler time; alone they take 2.
 * The ground under it is the same tile drawn a moment before: what this leaves of it is plain blending.
 */

/** How the three class maps are read here: only for the water. */
export const SEA_BAND = 'earthWater = mix(earthWater, smoothstep(0.68, 0.99, surface.a), amount);';
export const seaBands = (blends) => `const vec3 worldSource = vec3(0.); const float worldFoliage = 0.;\n${blends}`;

/** The tile's own aerial photograph, through the crossfade in which a finer tile takes over: what shows of the bottom, and how deep it lies (../sea/bed.js). */
const PHOTO = /* glsl */ `
#define SEA_PHOTO
vec2 seaPx = vec2(0.), seaPy = vec2(0.); float seaPer = 0.; // uv of the photograph a pixel, and a true metre
vec4 seaPhoto(vec2 off, float wide) {
  vec2 uv = vMapUv + vec2(off.x, -off.y) * seaPer; vec3 c = textureGrad(map, uv, seaPx * wide, seaPy * wide).rgb;
  #ifdef SEA_FADES
    if (uLodFadeMix > 0.) c = mix(c, textureGrad(uLodFadeMap, uv * uLodFadeUV.xy + uLodFadeUV.zw, seaPx * wide * uLodFadeUV.xy, seaPy * wide * uLodFadeUV.xy).rgb, uLodFadeMix);
  #endif
  return vec4(c, 1.);
}
`;
const PHOTO_AT = /* glsl */ `seaPx = dFdx(vMapUv); seaPy = dFdy(vMapUv); { vec2 gx = dFdx(vEarthFlat), gy = dFdy(vEarthFlat); seaPer = sqrt(abs(seaPx.x * seaPy.y - seaPx.y * seaPy.x) / max(abs(gx.x * gy.y - gx.y * gy.x), 1e-12)) * max(1., uEarthPattern.z); }`;

/** text: the terrain's fragment shader with all its declarations. lit: how much sun the hills let through (terrain-shadow.js). */
export const seaPart = (text, bands, repeatM, lit) => text
  .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\n${text.includes('uLodFadeMix') ? '#define SEA_FADES' : ''}${PHOTO}${waterDecl(text)}`)
  .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
${text.includes('float earthWater = 0.') ? '' : 'float earthWater = 0.;'}
vec2 earthUV = (vEarthFlat / max(1., uEarthPattern.z) + uEarthMaterialPhase) / ${repeatM};
// The beach's text was written for the ground: these are the names it knows there. The last one becomes the share of the ground it leaves.
vec3 authored = vec3(0.), wtG = vec3(0.); float earthMaterialWeight = 0., cinemaRockAmount = 0., earthCanopyAmount = 1.;
if (uEarthOn > .5) {
  ${LAND_READ} ${SEA_FOOT} ${PHOTO_AT}
  ${bands}
  ${LAND_WATER} ${SEA_WAY}
  ${beachText(repeatM)}
  ${text.includes('float natIce(') ? 'float iced = natIce(vEarthHeight); earthWater *= 1. - iced; beach *= 1. - iced; earthCanopyAmount = mix(earthCanopyAmount, 1., iced);' : ''}
}
float sandLies = 1. - earthCanopyAmount;
if (max(max(earthWater, beach.x), sandLies) <= .001) discard;
diffuseColor.rgb = authored / max(sandLies, .004);`)
  .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = .95; ${BEACH_ROUGHNESS}`)
  .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${BEACH_NORMAL}`)
  .replace('#include <opaque_fragment>', /* glsl */ `diffuseColor.a = sandLies;
if (${WATER_HERE}) {
  ${landSeaCall(repeatM, lit)}
  diffuseColor.a = 1. - (1. - sandLies) * (1. - coastWeight);
  outgoingLight = mix(landBed * sandLies, water, coastWeight) / max(diffuseColor.a, .004); // three multiplies by the alpha again, behind the haze
}
#include <opaque_fragment>`);

/** What the ground says of a pixel the sea will cover: how much of its light comes from the sky (finish/image/chunk.js). Nothing that blends writes that; so measured on landSea's own seaShare. */
export const WATER_TAG = /* glsl */ `
if (earthWater > .001) {
  float over = smoothstep(0., 1., earthWater), down = 1. - max(0., normalize(cameraPosition - vEarthWorld).y);
  reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, outgoingLight * (.58 + .36 * down * down), over); reflectedLight.indirectSpecular *= 1. - over;
}`;
