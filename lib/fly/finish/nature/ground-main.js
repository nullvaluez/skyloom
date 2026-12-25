/**
 * The colour block of the finished game's ground (earth-surface-material.js builds the declarations round it): photo, land classes, NATURE's
 * response, the calendar, the streets. What the older looks had between these is not here, nor what the relief of ground-materials.js has
 * taken the place of: a compiler's time grows with the square of what it reads (scripts/finish/verify-pace-compile.mjs).
 */

// Class ids (EARTH_SURFACE): which are bare stone and soil, which grow, which are ice, and which let the map speak at all.
const KIND = Array.from({ length: 16 }, (_, id) => [[4, 5, 14], [1, 2, 3, 9], [6]].map((ids) => (ids.includes(id) ? 1 : 0)).concat([0, 7, 8, 10, 11, 12, 13].includes(id) ? 0 : 1));

/** The three class maps, read in one loop instead of three functions: finest first, a coarser one only for what the finer ones leave open. */
export const groundClassesDecl = (layout, sizes, birthSec) => /* glsl */ `
uniform vec4 uEarthBounds0, uEarthBounds1, uEarthBounds2; uniform vec2 uEarthSlots0, uEarthSlots1, uEarthSlots2; uniform float uEarthBorn0[16], uEarthBorn1[16], uEarthBorn2[16];
float earthWater = 0., earthBuilt = 0., earthWood = 0., earthCrop = 0.; vec3 earthNatural = vec3(0.); // stone and soil, growth, ice
const vec4 EARTH_KIND[16] = vec4[16](${KIND.map((k) => `vec4(${k.map((v) => `${v}.`).join(',')})`).join(',')});
void earthClasses(vec2 p, float near) {
  float left = 1.;
  for (int o = 0; o < int(uEarthOn) * 3 && left > .001; o++) {
    bool fine = o == 0, mid = o == 1; vec4 B = fine ? uEarthBounds2 : mid ? uEarthBounds1 : uEarthBounds0; vec2 S = fine ? uEarthSlots2 : mid ? uEarthSlots1 : uEarthSlots0;
    float size = fine ? ${sizes[2]}. : ${sizes[1]}.; ivec2 at = fine ? ivec2(${layout[2][0]}, ${layout[2][1]}) : mid ? ivec2(${layout[1][0]}, ${layout[1][1]}) : ivec2(${layout[0][0]}, ${layout[0][1]});
    vec2 cell = (p - B.xy) / max(1., B.z); float edge = min(min(cell.x, cell.y), min(4. - cell.x, 4. - cell.y));
    if (edge <= 0.) continue;
    vec2 pixel = (mod(floor(cell) + S, 4.) + fract(cell)) * size - .5, base = floor(pixel), f = pixel - base;
    vec4 w = vec4(1. - f.x, f.x, 1. - f.x, f.x) * vec4(1. - f.y, 1. - f.y, f.y, f.y), kind = vec4(0.); float ready = 0., held = 0., wood = 0.; int here = 0;
    for (int j = 0; j < int(uEarthOn) * 4; j++) {
      ivec2 t = ivec2(mod(base + vec2(j & 1, j >> 1), 4. * size)), s = t / int(size); int n = s.x + s.y * 4, id = int(texelFetch(uEarthClasses, at + t, 0).r * 255. + .5);
      float a = texelFetch(uEarthAppearance, at + t, 0).a, r = w[j] * smoothstep(0., ${birthSec.toFixed(1)}, uEarthTime - (fine ? uEarthBorn2[n] : mid ? uEarthBorn1[n] : uEarthBorn0[n])) * smoothstep(0., .24, a);
      ready += r; held += r * a; kind += w[j] * EARTH_KIND[id & 15]; if (id == 2) wood += w[j];
      if (j == (f.x >= .5 ? 1 : 0) + (f.y >= .5 ? 2 : 0)) here = id;
    }
    float a = held / max(.00001, ready), k = left * smoothstep(0., .65, edge) * ready, said = clamp((a * 255. - 64.) / 64., 0., 1.);
    said = mix(said, max(said, kind.w), near) * k; // a class fades into its neighbour, not into the photograph
    earthWater += k * smoothstep(.68, .99, a); earthWood += said * wood; earthNatural += said * kind.xyz;
    if (here == 7) earthBuilt += said; else if (here == 3) earthCrop += said;
    left -= k;
  }
}
`;

/** Every part is a text of its own file; the light program of the first seconds goes without `wild`. */
export const groundMain = (repeatM, { read, photo, water, wild, city, lift, season, paint, onPaint }) => /* glsl */ `#include <color_fragment>
float earthPixelM = 1.; vec3 earthWaterImagery = vec3(0.);
vec2 earthUV = (vEarthFlat / max(1., uEarthPattern.z) + uEarthMaterialPhase) / ${repeatM};
// Names of the old close materials that others still scale: nothing reads them here.
float earthMaterialWeight = 0., earthCanopyAmount = 0., cinemaRockAmount = 0.; const float earthMaterial = -1.;
if (uEarthOn > .5) {
  ${read}
  vec3 source = diffuseColor.rgb, worldSource = source; const vec3 Y = vec3(.2126, .7152, .0722);
  ${photo}
  float sourceLuma = dot(source, Y), cameraM = length(cameraPosition - vEarthWorld) / max(1., uEarthPattern.z);
  float vegetationSupport = smoothstep(-.02, .16, (source.g - max(source.r, source.b)) / max(.02, sourceLuma));
  earthClasses(vEarthFlat, 1. - smoothstep(12000., 65000., cameraM)); natCrop = earthCrop;
  natCanopy(vEarthFlat); earthWood = mix(earthWood, natUnder.x, natUnder.z); // near by a wood is where trees stand (canopy-map.js), not where the map says so
  ${water}
  // The photograph, in the pigment of the two families the map tells apart.
  vec3 authored = mix(vec3(sourceLuma), source, 1.035) * .88, pigment = cinemaPigment(source, 1.27) * .86;
  pigment *= mix(vec3(1.), vec3(1.055, .98, .90), clamp(earthNatural.x, 0., 1.) * .65) * mix(vec3(1.), vec3(.86, 1.045, .88), clamp(earthWood + earthNatural.y, 0., 1.) * vegetationSupport * .60);
  authored = mix(authored, pigment, uCinemaLight.x);
  earthPixelM = max(length(dFdx(vEarthFlat)), length(dFdy(vEarthFlat))) / max(1., uEarthPattern.z); earthWaterImagery = worldSource;
  authored *= 1. - .16 * earthWood;
  ${wild}${city}${lift}${season}${paint}${onPaint}
  // Under the moon nobody sees that rock is red or earth brown, whatever the map calls the place, and the display takes a warm hue in the dark for lamplight (image/display.js). Lamps bring their own colour.
  authored = mix(authored, dot(authored, Y) * vec3(.95, 1., 1.06), .88 * uEarthLight.y * (1. - landPaint));
  diffuseColor.rgb = max(authored,vec3(0.0));
}
`;
