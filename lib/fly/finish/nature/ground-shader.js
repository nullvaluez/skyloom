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
export const NATURE_PHOTO_READ = `natNow = natSeason(vEarthHeight); natYear = natYearAt((vEarthFlat - cameraPosition.xz) / max(1., uEarthPattern.z)); natPhoto(vEarthFlat, dFdx(vEarthFlat), dFdy(vEarthFlat));
  source = mix(source, natPage.rgb, natPage.a); worldSource = mix(worldSource, natPage.rgb, natPage.a);`;

/** The ground response adds what the photo has no pixels for: it must know the finer photo. */
export const natureGround = (text) => (FINISH_NATURE_ON ? natureRelief(text).replace('float wtTexel = ', 'float wtSharp = natPage.a > 0. ? natTexel / wtK : 1e3;\n  float wtTexel = ').replace('L / wtTexel)', 'L / min(wtTexel, mix(wtTexel, wtSharp, natPage.a)))') : text);

/** The calendar on open ground. The season's colours are leans, not coats of paint: a winter meadow is olive and straw, never brown. */
export const NATURE_DECL = /* glsl */ `${NATURE_PHOTO_DECL}${SEASON_GLSL}${CANOPY_DECL}${GROUND_MATERIAL_DECL}
uniform float uNatFrost, uNatLeafy;
float natSnow = 0., natIced = 0., natDorm = 0., natSteep = 0., natHold = 0., natPond = 0.; // steep: 1 where the ground is lit by its own slope; hold: how much better snow keeps here than on a plain slope (mountains.js)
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
  natIced = earthWater * natIce(vEarthHeight); earthWater -= natIced; now.w = max(now.w, .92 * natIced); // a lake in the deep cold is a white plain: snow lies on it like on any other (the sea's program leaves it out by the same sum)
  float land = 1. - smoothstep(.02, .3, earthWater), y = max(.012, dot(authored, vec3(.2126, .7152, .0722)));
  float green = smoothstep(.02, .26, (authored.g - max(authored.r * .93, authored.b)) / y);
  natDorm = (1. - now.z) * land;
  authored = natRest(authored, mix(.40, .75, natCrop) * natDorm * green * (1. - earthWood)); // a field is cut by then, whatever stood on it in the photo
${rich ? `  if (uNatRock[5] > .01) { // Rice stands in water, on a slope in steps that follow the height: each a mirror of the sky behind its bank of grass (atlas/earth.js: rice)
    vec3 up = ${normal}, w = vec3(dot(viewMatrix[0].xyz, normalize(vViewPosition)), dot(viewMatrix[1].xyz, normalize(vViewPosition)), dot(viewMatrix[2].xyz, normalize(vViewPosition))); vec2 m = vEarthFlat / max(1., uEarthPattern.z);
    float field = smoothstep(.25, .6, natCrop) * land * (1. - earthWood) * (1. - earthBuilt) * smoothstep(.3, .1, now.w), lean = length(up.xz) / max(up.y, .2), px = .5 * (length(dFdx(m)) + length(dFdy(m))), c = cos(uNatRock[2]), s = sin(uNatRock[2]);
    // Steps of one to three metres where the land leans, square fields with low banks where it is flat.
    bool steps = lean > .035; float rise = mix(1., 2.8, smoothstep(.06, .55, lean)), h = (vEarthHeight + .30 * natMid.x) / rise; vec2 q = vec2(c * m.x + s * m.y, c * m.y - s * m.x) / vec2(37., 74.), g = abs(fract(q) - .5) * vec2(37., 74.);
    // From afar two steps are drawn as one, then four: the lines along the height are what tells a rice terrace from a sheet of water.
    float soft = steps ? px * lean / rise : px, far_ = steps ? max(0., log2(soft * 5.)) : 0., half1 = exp2(-floor(far_)), s1 = soft * half1, one = smoothstep(.76 - s1, .76 + s1, fract(h * half1)), two = smoothstep(.76 - .5 * s1, .76 + .5 * s1, fract(h * half1 * .5)), bank = steps ? mix(one, two, fract(far_)) : max(smoothstep(17.6 - soft, 17.6 + soft, g.x), smoothstep(36.1 - soft, 36.1 + soft, g.y)), id = steps ? floor(h) * 7. + floor(natWide.x * 4.) : floor(q.x) * 13. + floor(q.y) * 5.;
    float dice = fract(sin(id * 12.9898) * 43758.5), near = smoothstep(steps ? .45 : 9., steps ? .16 : 4., soft); natPond = field * mix(steps ? natYear.z * (1. - bank) : natYear.z * .74, smoothstep(-.03, .03, natYear.z - dice) * (1. - bank), near) * smoothstep(1.1, .7, lean);
    authored = mix(authored, vec3(.52, .92, .34) * dot(authored, vec3(.2126, .7152, .0722)), .60 * field * bank * (steps ? 1. : near)); authored = mix(authored, vec3(.036, .036, .027), natPond);
    totalEmissiveRadiance += flyAmbient(normalize(vec3(-w.x, max(w.y, .02), -w.z))) * RECIPROCAL_PI * (.05 + .72 * pow(1. - clamp(w.y, 0., 1.), 3.8)) * natPond; wtG = mix(wtG, up - vec3(0., 1., 0.), natPond);
  }
  { // Grass that stands a metre high and dry (atlas/earth.js): straw, and stems that catch a low sun as no flat field does (Lommel and Seeliger's law of a rough surface, against a lawn's)
    vec3 up = ${normal}; float open_ = land * (1. - earthWood) * (1. - earthBuilt), tall = natYear.y * open_ * (1. - natCrop) * smoothstep(.80, .95, up.y), mu = max(0., dot(up, uEarthSun)), mv = max(0., dot(viewMatrix[1].xyz, normalize(vViewPosition))), l = dot(authored, vec3(.2126, .7152, .0722)), into = max(0., -dot(normalize(vec2(dot(viewMatrix[0].xyz, vViewPosition), dot(viewMatrix[2].xyz, vViewPosition))), normalize(uEarthSun.xz + 1e-4))); into *= into * tall; /* into: how much we look toward the sun */ float lush = natYear.x * now.z * open_ * (1. - .45 * natCrop) * smoothstep(.64, .90, up.y) * smoothstep(.40, .22, l) * clamp(.66 + .9 * natWide.x + .4 * natMid.x, .10, 1.);
    authored = mix(authored, mix(vec3(1.25, 1.00, .62), vec3(1.10, 1.03, .66), smoothstep(-.15, .40, natWide.x)) * mix(l, .5 * (l + .130), .66) * (1. + .26 * natMid.x + .14 * natFine.x) * (1. - .24 * smoothstep(.10, .45, -natWide.x)), .72 * tall * (1. - .5 * green * now.z)); /* straw, paler and greener in patches, darker where it is wet */
    natLit *= mix(1., clamp(1.10 / (mu + mv + .34), 1., 1.55), tall) * (1. - .42 * into); authored *= mix(vec3(1.), vec3(1.02, .88, .62), into); /* straw against the light is gold, not cream */
    // After the rains: a flush of green over it, thick in the hollows of the noise, thin on what is worn bare. Rock, sand and paths stay what the photograph says.
    authored = mix(authored, vec3(.70, 1.13, .34) * mix(l, .5 * (l + .10), .7) * (1. + .24 * natMid.x + .14 * natFine.x), .84 * lush); wtG *= 1. - .5 * min(1., tall + lush); /* a lawn a foot high has no ripples */
    // No meadow in winter is more than a third colour, whatever the camera made of it. Red rock and sand keep theirs.
    float hi = max(authored.r, max(authored.g, authored.b)), full = 1. - min(authored.r, min(authored.g, authored.b)) / max(hi, .004), rests = natDorm * (1. - earthWood) * (1. - earthBuilt) * smoothstep(.95, .70, uNatRock[1]);
    authored = mix(authored, mix(vec3(dot(authored, vec3(.2126, .7152, .0722))), authored, min(1., .54 / max(full, .01))), rests);
  }
` : ''}  // Far woods, past the drawn trees, turn with them.
  float turned = earthWood * now.x * (1. - now.y) * land * green;
  if (turned > .004) authored = mix(authored, y * vec3(1.95, 1.02, .34), turned * (.25${rich ? ' + .30 * natWide.x' : ''}));
  // And they stand bare with them: twigs over litter, grey-brown and hardly darker than the fields. Woods of needles keep the green of the photo.
  float barren = earthWood * now.y * land * uNatLeafy * (1. - natUnder.z);
  if (barren > .004) authored = mix(authored, vec3(.098, .083, .052) * clamp(.72 + 6.2 * y, .78, 1.25), barren * .94);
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
