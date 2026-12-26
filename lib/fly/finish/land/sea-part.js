import { BEACH_NORMAL, BEACH_ROUGHNESS, beachText, landSeaCall, waterDecl, WATER_HERE } from './water-shader.js';
import { LAND_READ, LAND_WATER, SEA_FOOT, SEA_WAY } from './ground-shader.js';
import { SUN_MAPS_ON } from '../light/gate.js';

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
/** Of some hundred metres round a place, how much is water: the coarsest class map of NATURE's ground (../nature/ground-main.js). */
const ROOM = /* glsl */ `
#define SEA_ROOM
float seaRoom(vec2 p) {
  vec2 cell = (p - uEarthBounds0.xy) / max(1., uEarthBounds0.z); if (min(min(cell.x, cell.y), min(4. - cell.x, 4. - cell.y)) <= .05) return .7;
  return smoothstep(.68, .99, textureLod(uEarthAppearance, (mod(floor(cell) + uEarthSlots0, 4.) + clamp(fract(cell), .004, .996)) * 128. / vec2(textureSize(uEarthAppearance, 0)), 0.).a);
}
// How much of a wood stands at p, by the finest map that reaches so far: the palette's green of woods is darker than all else that grows (EARTH_PALETTE).
float seaWood(vec2 p) {
  vec2 a = (p - uEarthBounds2.xy) / max(1., uEarthBounds2.z); bool near_ = min(min(a.x, a.y), min(4. - a.x, 4. - a.y)) > .05; vec2 cell = near_ ? a : clamp((p - uEarthBounds1.xy) / max(1., uEarthBounds1.z), vec2(.01), vec2(3.99)); float size = near_ ? 256. : 128.;
  vec4 c = textureLod(uEarthAppearance, ((near_ ? vec2(0., 512.) : vec2(512., 0.)) + (mod(floor(cell) + (near_ ? uEarthSlots2 : uEarthSlots1), 4.) + clamp(fract(cell), .5 / size, 1. - .5 / size)) * size) / vec2(textureSize(uEarthAppearance, 0)), 0.);
  float said = clamp((c.a * 255. - 64.) / 64., 0., 1.); return said * (1. - smoothstep(.15, .22, dot(c.rgb, vec3(.2126, .7152, .0722)) / max(said, .02)));
}
`;
const PHOTO_AT = /* glsl */ `seaPx = dFdx(vMapUv); seaPy = dFdy(vMapUv); { vec2 gx = dFdx(vEarthFlat), gy = dFdy(vEarthFlat); seaPer = sqrt(abs(seaPx.x * seaPy.y - seaPx.y * seaPy.x) / max(abs(gx.x * gy.y - gx.y * gy.x), 1e-12)) * max(1., uEarthPattern.z); }`;

/**
 * The light on a clear bottom came in some way off: one sees the bottom behind the place where the eye's ray goes into the water, and the sun's
 * ray to it came through the surface toward the sun. There the sun's maps are asked (LIGHT, ../light/sun-glsl.js), so the shadow of an aircraft
 * lies on the sand and not on the waves, a little beside where it would fall on land, and the waves bend its edge.
 */
const SUN_ASIDE = SUN_MAPS_ON ? /* glsl */ `
if (bedGot > .01 && bedGround.x < 24.) {
  float k_ = max(1., uEarthPattern.z), d_ = bedGround.x; vec2 a_ = normalize(vec3(cameraPosition.x - vEarthFlat.x, (cameraPosition.y - vEarthHeight) * k_, cameraPosition.z - vEarthFlat.y)).xz, b_ = uCinemaKey.xz;
  vec4 wave_ = bedNoise((vEarthFlat / k_ + uEarthMaterialPhase), 401., vec2(uSeaEye.x * .021, uSeaEye.x * -.013)); vec2 off_ = d_ * (b_ / sqrt(1.7689 - dot(b_, b_)) - a_ / sqrt(1.7689 - dot(a_, a_))) + wave_.ra * min(d_, 4.) * .45;
  seaAside = (viewMatrix * vec4(off_.x * k_, 0., off_.y * k_, 0.)).xyz;
}
#define flySunShadow(p, px, py) flySunShadow((p) + seaAside, px, py)
` : '';
/** The surroundings mirrored in wet sand, and their light on dry sand: out of the nearest level alone instead of two mixed. On sand nobody sees it, and the compiler has a twentieth less to do. */
const ONE_LEVEL = /* glsl */ `
#ifdef ENVMAP_TYPE_CUBE_UV
vec4 seaCube(sampler2D e, vec3 d, float r) { return vec4(bilinearCubeUV(e, d, floor(clamp(roughnessToMip(r), cubeUV_m0, CUBEUV_MAX_MIP) + .5)), 1.); }
#define textureCubeUV(e, d, r) seaCube(e, d, r)
#endif`;
/** text: the terrain's fragment shader with all its declarations. lit: how much sun the hills let through (terrain-shadow.js). */
const BED_AT = 'void bedAt(vec2 p, vec2 m) { if (bedKnown) return; bedKnown = true; bedRead(p); bedSwell = swellAt(p, m); }';
/**
 * Two programs, for no water needs all of it and in one the compiler had too much to do. river: water over the sea's level, without swell, breakers or
 * lagoon: where the bed is never read the compiler leaves out all that goes by it. The sea has no banks that stand in it, no wood, no lanes of a lake.
 * A pond near the coast is drawn by the sea's: ice (SEA_ICE) is in both.
 */
export function seaPart(text, bands, repeatM, lit, river = false) {
  const all = wholePart(text, bands, repeatM, lit, river); if (!river) return all;
  if (!all.includes(BED_AT)) throw new Error('sea-part: bedAt has another text now'); return all.replace(BED_AT, 'void bedAt(vec2 p, vec2 m) {}');
}
const wholePart = (text, bands, repeatM, lit, river) => text
  .replace(/(?:#include <map_fragment>|#ifdef USE_MAP\s+vec4 sampledDiffuseColor)[\s\S]*?(?=#include <color_fragment>)/, '') // the ground's own colour out of the photograph: nothing of it is left under the water, so the compiler is spared it
  .replace('#include <envmap_physical_pars_fragment>', `${ONE_LEVEL}\n#include <envmap_physical_pars_fragment>`)
  .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\n${text.includes('uLodFadeMix') ? '#define SEA_FADES' : ''}${PHOTO}${river && text.includes('void earthClasses(') && text.includes('uNatSeason') ? ROOM : ''}${text.includes('uNatSeason') ? '#define SEA_ICE\n' : ''}${waterDecl(text)}`)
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
  ${text.includes('float natIce(') ? 'float iced = natIce(vEarthHeight); if (iced > 0.) iced *= 1. - smoothstep(.34, .60, textureLod(uSeaField, vec3(fract(uSeaMap.xy + vEarthFlat * uSeaMap.z), 4.), 0.).a); /* the Great Lakes are open water all December, with white shores */ earthWater *= 1. - iced; beach *= 1. - iced; earthCanopyAmount = mix(earthCanopyAmount, 1., iced);' : ''}
}
vec3 seaAside = vec3(0.);
${SUN_ASIDE}
float sandLies = 1. - earthCanopyAmount;
if (max(max(earthWater, beach.x), sandLies) <= .001) discard;
diffuseColor.rgb = authored / max(sandLies, .004);`)
  .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = .95; ${BEACH_ROUGHNESS}`)
  .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${BEACH_NORMAL}`)
  .replace('#include <opaque_fragment>', /* glsl */ `diffuseColor.a = sandLies;
if (${WATER_HERE}) {
  ${SUN_MAPS_ON ? 'seaSeen = flySunLit;' : ''}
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
