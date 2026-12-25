import { FINISH_NATURE_ON } from '../../finish-line.js';
import { LEVELS } from '../land/canvas.js';
import { GROUND } from '../land/kit-format.js';
import { CANOPY_DECL, CANOPY_UNIFORMS } from './canopy-map.js';
import { GROUND_MATERIAL_DECL, GROUND_MATERIAL_UNIFORMS, natureRelief } from './ground-materials.js';
import { NATURE_PHOTO_UNIFORMS, PHOTO_LAYER, STAMP_S } from './photo-pages.js';
import { FROST_UNIFORMS, RIME, SEASON_GLSL, SEASON_UNIFORMS } from './season.js';

/** NATURE inside the terrain program (earth-surface-material.js): the sharp photo of the ground canvas, the ground's own relief, the season. */
export const NATURE_GROUND_KEY = '|nature-2';
export const NATURE_GROUND_UNIFORMS = { ...NATURE_PHOTO_UNIFORMS, ...SEASON_UNIFORMS, ...FROST_UNIFORMS, ...GROUND_MATERIAL_UNIFORMS, ...CANOPY_UNIFORMS };

export const NATURE_PHOTO_DECL = /* glsl */ `
uniform float uNatPhoto[2]; // on, time
vec4 natPage = vec4(0.); // linear colour, share
float natTexel = 1.; // scene units a texel of the photo in natPage
// Like landSample: fine to coarse, each level takes what it can resolve.
void natPhoto(vec2 p, vec2 dx, vec2 dy) {
  if (uNatPhoto[0] < .5 || uLandMix.x <= 0.) return;
  vec3 sum = vec3(0.); float left = 1., texel = 0.;
  float a = length(dx), b = length(dy), foot = max(min(a, b), max(a, b) / 8.) * uLandMix.z;
  for (int i = 0; i < ${LEVELS} && left > .004; i++) {
    vec2 q = abs(p - uLandRect[i].xy) / uLandRect[i].z;
    float edge = 1. - max(q.x, q.y);
    if (edge <= 0.) continue;
    vec2 uv = p * uLandWin[i].z + uLandWin[i].xy;
    float stamp = texelFetch(uLandCanvas, ivec3(fract(uv) * float(textureSize(uLandCanvas, 0).x), int(uLandRect[i].w) + ${PHOTO_LAYER}), 0).a;
    if (stamp <= 0.) continue;
    float age = stamp > .998 ? 1. : mod(uNatPhoto[1] - (stamp * 255. - 1.) / 253. * ${STAMP_S.toFixed(1)}, ${STAMP_S.toFixed(1)});
    float w = smoothstep(0., .08, edge) * smoothstep(0., .4, age);
    if (i < ${LEVELS - 1}) w *= clamp(1. - log2(foot / uLandWin[i].w), 0., 1.);
    w *= left;
    if (w < .004) continue;
    vec3 c = textureGrad(uLandCanvas, vec3(uv, uLandRect[i].w + ${PHOTO_LAYER}.), dx * uLandWin[i].z, dy * uLandWin[i].z).rgb;
    sum += w * c * c;
    texel += w * uLandWin[i].w;
    left -= w;
  }
  float got = 1. - left;
  if (got > .004) { natPage = vec4(sum / got, got); natTexel = texel / got; }
}
`;

/** Before anything reads the photo. */
export const NATURE_PHOTO_READ = `natNow = natSeason(vEarthHeight); natPhoto(vEarthFlat, dFdx(vEarthFlat), dFdy(vEarthFlat));
  source = mix(source, natPage.rgb, natPage.a); worldSource = mix(worldSource, natPage.rgb, natPage.a);`;

/** The ground response adds what the photo has no pixels for: it must know the finer photo. */
export const natureGround = (text) => (FINISH_NATURE_ON ? natureRelief(text).replace('float wtTexel = ', 'float wtSharp = natPage.a > 0. ? natTexel / wtK : 1e3;\n  float wtTexel = ').replace('L / wtTexel)', 'L / min(wtTexel, mix(wtTexel, wtSharp, natPage.a)))') : text);

/** The calendar on open ground. The season's colours are leans, not coats of paint: a winter meadow is olive and straw, never brown. */
export const NATURE_DECL = /* glsl */ `${NATURE_PHOTO_DECL}${SEASON_GLSL}${CANOPY_DECL}${GROUND_MATERIAL_DECL}
uniform float uNatFrost, uNatLeafy;
float natSnow = 0., natIced = 0., natDorm = 0., natSteep = 0., natHold = 0.; // steep: 1 where the ground is lit by its own slope; hold: how much better snow keeps here than on a plain slope (mountains.js)
 vec3 natWide = vec3(0.), natMid = vec3(0.), natFine = vec3(0.); // the ground's own noise over 64, 16 and 4 m (ground-materials.js)
vec4 natNow = vec4(0., 0., 1., 0.), natBroad = vec4(0.); // hue and value of the photo over some metres; 0: not asked (the light program of the first seconds)
const vec3 NAT_SNOW = vec3(.80, .815, .835); // almost white: the shade brings its own blue
vec3 natRest(vec3 c, float k) { float y = dot(c, vec3(.2126, .7152, .0722)); return mix(c, y * vec3(1.26, 1.01, .57), k); }
`;
/**
 * A photo carries the shade of its own day, and what lies in it is no paint: a winter meadow sends back .12 to .2 of the light, a lawn .1 to .15,
 * stubble .2, wet dark soil .07. Ground darker than its kind can be is lifted to that, broad value first; hue and pattern stay. Woods, rock and water keep theirs.
 */
export const natureLiftText = (normal) => /* glsl */ `
if (uEarthOn > .5) {
  const vec3 Y = vec3(.2126, .7152, .0722);
  float y = max(.004, dot(authored, Y)), low = natBroad.w > 0. ? max(.004, mix(natBroad.w, y, .3)) : y, grass = smoothstep(.02, .26, (authored.g - max(authored.r * .93, authored.b)) / y);
  float least = mix(mix(.085, mix(.090, .125, 1. - natNow.z), grass), .055, .6 * earthBuilt);
  float on = (1. - smoothstep(.02, .3, earthWater)) * (1. - earthWood) * smoothstep(.70, .88, normalize(${normal} * vec3(1., 1. / max(1., uEarthPattern.z), 1.)).y);
  float want = .5 * (low + least + sqrt((low - least) * (low - least) + .0012)), far = smoothstep(1.15, 3., want / low), own = y / low;
  own = .5 * (own + .62 + sqrt((own - .62) * (own - .62) + .02)); // what is much darker than the ground round it is a shadow of the photo's own day, or a roof seen from above
  authored = mix(authored, mix(authored / y, natBroad.w > 0. ? mix(vec3(1.), natBroad.rgb, .62) : authored / y, .85 * far) * want * mix(own, pow(clamp(own, .2, 4.), .35), far), on); // what was read out of a deep shade is mostly noise
  // Nor brighter: dry sand sends back a third of the light, a meadow a sixth, whatever the camera made of it. Snow keeps its white.
  float top = dot(authored, Y), most = mix(.26, .15, max(grass, 1. - natNow.z)); if (top > most) authored *= mix(1., (most + (top - most) * .32) / top, on * smoothstep(.06, .22, (authored.r - authored.b) / top));
}
`;
/** After the ground's own response, before the streets. normal: GLSL for the drawn slope's, x east, y up, z south. rich: false for the light program of the first seconds, which knows no noise: a winter must not begin green. */
export const natureSeasonText = (normal, rich = true) => /* glsl */ `
if (uEarthOn > .5) {
  vec4 now = natNow;
  natIced = earthWater * natIce(vEarthHeight); earthWater -= natIced; // a lake in the deep cold is a white plain: snow lies on it like on any other (the sea's program leaves it out by the same sum)
  float land = 1. - smoothstep(.02, .3, earthWater), y = max(.012, dot(authored, vec3(.2126, .7152, .0722)));
  float green = smoothstep(.02, .26, (authored.g - max(authored.r * .93, authored.b)) / y);
  natDorm = (1. - now.z) * land;
  authored = natRest(authored, mix(.40, .75, natCrop) * natDorm * green * (1. - earthWood)); // a field is cut by then, whatever stood on it in the photo
${rich ? `  { // Grass that stands a metre high and dry (atlas/earth.js): straw, and stems that catch a low sun as no flat field does (Lommel and Seeliger's law of a rough surface, against a lawn's)
    vec3 up = ${normal}; float tall = uNatRock[3] * land * (1. - earthWood) * (1. - earthBuilt) * (1. - natCrop) * smoothstep(.80, .95, up.y), mu = max(0., dot(up, uEarthSun)), mv = max(0., dot(viewMatrix[1].xyz, normalize(vViewPosition))), l = dot(authored, vec3(.2126, .7152, .0722));
    authored = mix(authored, vec3(1.50, 1.01, .42) * mix(l, .5 * (l + .165), .72) * (1. + .16 * natMid.x + .10 * natFine.x), .66 * tall * (1. - .5 * green * now.z)); natLit *= mix(1., clamp(1.36 / (mu + mv + .30), 1., 2.4), tall);
  }
` : ''}  // Far woods, past the drawn trees, turn with them.
  float turned = earthWood * now.x * (1. - now.y) * land * green;
  if (turned > .004) authored = mix(authored, y * vec3(1.95, 1.02, .34), turned * (.25${rich ? ' + .30 * natWide.x' : ''}));
  // And they stand bare with them: twigs over litter, grey-brown and hardly darker than the fields. Woods of needles keep the green of the photo.
  float barren = earthWood * now.y * land * uNatLeafy * (1. - natUnder.z);
  if (barren > .004) authored = mix(authored, vec3(.092, .079, .063) * clamp(.72 + 6.2 * y, .78, 1.25), barren * .94);
  if (now.w > .004) {
    vec3 n = ${normal}; n = normalize(vec3(n.x * max(1., uEarthPattern.z), n.y, n.z * max(1., uEarthPattern.z)));
    vec3 wide = natWide, mid = natMid, fine = natFine;
    // It lies on the flat and slides off the steep, keeps to the slopes that look north, and thins under trees.
    vec3 own = ${rich ? 'normalize(n - (wtG - dot(wtG, n) * n))' : 'n'}; // ledges, bed tops and the crowns of blocks hold it, the walls between do not
    float lie = smoothstep(.56, .80, mix(n.y, own.y, own.y > n.y ? .75 : .25) + .07 * mid.x + .06 * fine.x + natHold); // a crack in gentle ground fills up, a gully in a wall too
    float depth = now.w * 1.30 - .30 + .26 * wide.x + .16 * mid.x + .10 * fine.x + .55 * (n.y - .88) - .10 * n.z;
    natSnow = smoothstep(.02, .34, depth + .20 * (own.y - n.y)) * lie * land * (1. - mix(.55, .22, natNow.y) * earthWood) * (1. - .70 * earthBuilt); // through bare twigs it falls, on needles it stays
    authored = mix(authored, NAT_SNOW * (1. + .05 * wide.x), natSnow * .95);
    if (natIced > .01) { float bare = natIced * smoothstep(.12, .42, .8 * wide.x + .5 * mid.x + .22 * fine.x); authored = mix(authored, mix(vec3(.15, .205, .235), vec3(.34, .41, .45), smoothstep(-.3, .5, mid.x + fine.x)), .88 * bare); natSnow *= 1. - bare; } // where the wind has swept it one sees the ice
    ${rich ? `// Drifts a metre or two high over sixty, a hand high over sixteen: a slope of a few hundredths, or low sun makes leopard skin of it.
    wtG = mix(wtG, vec3(wide.y * .030 + mid.y * .022 + fine.y * .02, 0., wide.z * .030 + mid.z * .022 + fine.z * .02) + wtG * .22, natSnow);
    ` : ''}earthMaterialWeight *= 1. - natSnow; earthCanopyAmount *= 1. - natSnow; cinemaRockAmount *= 1. - natSnow;
  }
  // Hoarfrost on grass and litter: thicker in the hollows of the noise, thin where the sun looks straight at the slope, none on stone and streets.
  if (uNatFrost > .01) { vec3 n = ${normal}; authored = mix(authored, ${RIME} * .82, uNatFrost * land * (1. - natSnow) * mix(1. - .8 * earthBuilt, 1., green) * (1. - .6 * clamp(earthNatural.x, 0., 1.)) * (.52 + .16 * natMid.x + .12 * natFine.x) * (1. - .5 * smoothstep(.15, .6, dot(n, uEarthSun)))); }
}
`;
const GREEN = [GROUND.lawn, GROUND.garden, GROUND.wood, GROUND.pitch, GROUND.dirt, GROUND.sand].map((id) => `id == ${id}`).join(' || ');
/** Lawns and beds that LAND has painted rest and whiten with the rest; streets are swept. What is painted in the green of June goes further: a lawn in December is dull, not lime. */
export const NATURE_ON_PAINT = /* glsl */ `
if (landPaint > .004 && natDorm + natSnow > .004) { int id = int(landReply.a + .5); if (${GREEN}) { float y = max(.004, dot(authored, vec3(.2126, .7152, .0722))), lush = smoothstep(.10, .34, (authored.g - max(authored.r, authored.b)) / y); authored = mix(natRest(authored, .24 * natDorm * landPaint), y * vec3(1.16, 1.02, .70), .6 * lush * natDorm * landPaint); authored = mix(authored, NAT_SNOW, natSnow * landPaint * .9); } }
if (landPaint > .004 && uNatFrost > .01) { int id = int(landReply.a + .5); if (${GREEN}) authored = mix(authored, ${RIME} * .82, uNatFrost * (1. - natSnow) * landPaint * (.50 + .16 * natMid.x + .12 * natFine.x)); }
`;
