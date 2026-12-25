import { CITY_HEIGHT_LAYOUT as LAYOUT, CITY_HEIGHT_PAD, CITY_HEIGHT_SIZE } from '../city-height-grid.mjs';
import { CITY_MASS_ATLAS, CITY_MASS_UNIFORMS } from '../city-continuity-material.js';
import { CINEMA_UNIFORMS } from '../cinema-frame.js';
import { cinemaProfile } from '../cinema-policy.js';
import { WILD_CITY_ON, wildWeight } from '../wild-earth.js';

/**
 * WILD EARTH (CITY): depth between buildings, and ground that belongs to a city.
 *
 * One measured field drives it: GHS-BUILT-H, the metres of building standing on
 * each metre of ground, at about 150 m. Where that is high, streets are narrow
 * slots with little sky. So the ground turns from winter-photo tan to asphalt
 * and shade, walls darken toward the street, and a tower lightens where it
 * clears the roofs round it. Nothing here is a screen effect: every term is a
 * function of place and height, so nothing crawls in motion.
 *
 * Pure strings between markers: the live lab replaces them in a running page.
 */
export const WILD_CITY_KEY = '|wild-city-1';

/** uWildCity is 1 on the High and Ultra effect rungs and eases to 0 below. */
export const WILD_CITY_UNIFORMS = { uWildCity: { value: 0 } };

let eased = null, easedAt = 0;
export function updateWildCity(profile = cinemaProfile(), now = performance.now()) {
  const target = wildWeight(profile);
  eased = eased === null ? target : eased + (target - eased) * (1 - Math.exp(-Math.min(0.1, (now - easedAt) / 1000) / 0.6));
  if (Math.abs(target - eased) < 0.002) eased = target;
  easedAt = now;
  WILD_CITY_UNIFORMS.uWildCity.value = eased;
}
/** Out at once, for a switch to a style without it. */
export function stopWildCity() { eased = null; WILD_CITY_UNIFORMS.uWildCity.value = 0; }

// Aliases of the shared holders, so no program declares one of them twice.
const FIELD = { uWcGrid: CITY_MASS_UNIFORMS.uCityGrid, uWcSlot: CITY_MASS_UNIFORMS.uCityLayout, uWcReady: CITY_MASS_UNIFORMS.uCityReady };
const LIGHT = {
  uWcSun: CINEMA_UNIFORMS.uCinemaKey, uWcDisc: CINEMA_UNIFORMS.uCinemaSun, uWcSunColor: CINEMA_UNIFORMS.uCinemaKeyColor, uWcAir: CINEMA_UNIFORMS.uCinemaAir,
  uWcLow: CINEMA_UNIFORMS.uCinemaHorizon, uWcHigh: CINEMA_UNIFORMS.uCinemaZenith, uWcTime: CINEMA_UNIFORMS.uCinemaLight,
};

const f1 = (v) => v.toFixed(1);
const field = (atlas) => /* glsl */ `
uniform vec4 uWcGrid, uWcSlot;
uniform float uWcReady[16];
// Metres of building per metre of ground at p (scene units), 0 where unknown.
float wcMass(vec2 p) {
  if (uWcGrid.z < 1.) return 0.;
  vec2 cell = (p - uWcGrid.xy) / uWcGrid.z;
  float rim = 1. - smoothstep(1.13, 1.47, length(p - cameraPosition.xz) / uWcGrid.z);
  if (rim <= 0. || min(cell.x, cell.y) <= 0. || max(cell.x, cell.y) >= 4.) return 0.;
  vec2 slot = mod(floor(cell) + uWcSlot.xy, 4.);
  float index = slot.x + 4. * slot.y;
  vec2 at = vec2(mod(index, ${f1(LAYOUT.columns)}), floor(index / ${f1(LAYOUT.columns)})) * ${f1(CITY_HEIGHT_PAD)} + vec2(1., ${f1(LAYOUT.top + 1)});
  float code = textureLod(${atlas}, (at + ${f1(CITY_HEIGHT_SIZE)} * fract(cell)) / vec2(textureSize(${atlas}, 0)), 0.).r * 15.9375;
  return code * code * uWcReady[int(index)] * rim;
}
`;

// ---- ground ---------------------------------------------------------------
const GROUND_DECL = /* glsl */ `
uniform float uWildCity;
${field('uEarthAppearance')}`;

const GROUND = /* glsl */ `
if (uWildCity > 0. && earthWater < 1.) {
  float mass = wcMass(vEarthFlat);
  // The survey says how built: about 1 m in a leafy suburb, 5 in rows of houses,
  // 20 and more in a downtown. The land class carries on past the survey's edge.
  float built = max(1. - exp(-pow(mass / 2.4, 1.5)), earthBuilt * .4);
  // Parks, woods, fields, beaches and rock keep the photograph.
  float open = clamp(max(earthWood, max(earthNatural.x, earthNatural.y)), 0., 1.);
  float y = dot(authored, vec3(.2126, .7152, .0722));
  float green = smoothstep(.02, .22, (authored.g - max(authored.r * .97, authored.b)) / max(.02, y));
  // A running track, a painted court or a red roof is far off the photo's tan.
  float top = max(authored.r, max(authored.g, authored.b)), low = min(authored.r, min(authored.g, authored.b));
  float vivid = smoothstep(.50, .68, (top - low) / max(.02, top));
  float may = uWildCity * (1. - earthWater) * (1. - .92 * open) * (1. - .85 * max(green, vivid));
  // Asphalt and roof, by the photo's own light and dark. The winter photo is
  // one warm tan: keep a third of its hue, and drop its middle values.
  float v = min(y, .62);
  // Past the last drawn roofs the photo is roof and street together, so it keeps more of its light.
  float far = smoothstep(9000., 19000., cameraM);
  v = mix(mix(v * .68, .285 * pow(v / .40, 1.18), smoothstep(.02, .10, v)), y * .82, .65 * far);
  vec3 grey = mix(vec3(1.), authored / max(.02, y), .34) * vec3(.96, .999, 1.045);
  vec3 floorTone = grey * v;
  // How much sky a street sees between blocks of this height.
  float up = mass * 2.2, sky = 1. - up / sqrt(up * up + 420.);
  floorTone *= mix(.54, 1., max(sky, far));
  // The hue goes first, out to the quays and yards at a district's edge.
  authored = mix(authored, grey * y, .55 * may * (1. - exp(-mass * .9)));
  authored = mix(authored, floorTone, may * built);
}
`;

// ---- walls and roofs --------------------------------------------------------
const WALL_VERTEX_DECL = /* glsl */ `
uniform sampler2D uWcAtlas;
varying float vWcMass;
${field('uWcAtlas')}`;
const WALL_VERTEX = 'vWcMass = wcMass(wAnchor.xz);';
/** For FINISH_CITY's own material: `float wcMass(vec2 sceneXZ)` in a vertex shader. */
export const CITY_FIELD_GLSL = `uniform sampler2D uWcAtlas;\n${field('uWcAtlas')}`;
export const CITY_FIELD_UNIFORMS = { ...FIELD, uWcAtlas: CITY_MASS_ATLAS };

const WALL_DECL = /* glsl */ `
uniform float uWildCity;
uniform vec3 uWcSun, uWcDisc, uWcSunColor, uWcLow, uWcHigh;
uniform vec4 uWcAir, uWcTime;
varying float vWcMass;
float wcHash(vec2 c) { vec3 h = fract(vec3(c.xyx) * .1031); h += dot(h, h.yzx + 33.33); return fract((h.x + h.y) * h.z); }
float wcNoise(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f);
  return mix(mix(wcHash(i), wcHash(i + vec2(1., 0.)), f.x), mix(wcHash(i + vec2(0., 1.)), wcHash(i + 1.), f.x), f.y);
}
`;

// After every other pass has chosen the building's material.
const WALL_ALBEDO = /* glsl */ `
if (uWildCity > 0.) {
  float opaque = (1. - clamp(realGlassMask, 0., 1.)) * uWildCity * uWcTime.x;
  float y = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
  vec3 hue = diffuseColor.rgb / max(.02, y);
  // Stone, concrete and membrane are near neutral; brick and tile keep their red.
  float keep = mix(.70, .95, smoothstep(1.14, 1.55, hue.r / max(.2, hue.g)));
  float id = fract(seed * .6180339 + .11), other = fract(seed * .7548777 + .53);
  float spread = mix(mix(.90, 1.20, id), mix(.74, 1.26, sqrt(id)), isWall);
  vec3 stone = mix(vec3(1.), hue, keep) * mix(vec3(.97, 1., 1.04), vec3(1.03, 1., .95), other) * min(y * spread, mix(.50, .60, isWall));
  diffuseColor.rgb = mix(diffuseColor.rgb, stone, opaque);
}
`;

const WALL_LIGHT = /* glsl */ `
float wcDay = uWildCity * uWcTime.x;
// Roofs round this one: the survey's mean over the ground, as the height of
// the blocks that stand on about two fifths of it.
float wcRoofs = vWcMass * 2.4;
// Height above the street. A wall only a few pixels tall takes one middle value.
float wcFoot = mix(max(0., vFacadeMetres.y), .55 * wcRoofs + 3., smoothstep(.25, 1.1, width.y * pitch.y / (wcRoofs + 4.)));
// A wall sees the sky above the opposite roofs, across a 21 m street.
float wcOver = max(0., wcRoofs - wcFoot), wcSky = mix(1., 1. - wcOver / sqrt(wcOver * wcOver + 441.), isWall);
if (uWildCity > 0.) {
  // The drawn sky is a deep film blue. As a lamp it turned brick, stone and
  // cream alike to navy, so in the shade it keeps its strength and a third of its hue.
  vec3 pigment = max(material.diffuseColor, vec3(.003)), sent = reflectedLight.indirectDiffuse / pigment;
  float much = dot(sent, vec3(.2126, .7152, .0722));
  vec3 face = nonPerturbedNormal * mat3(viewMatrix);
  float turned = isWall * (.5 - .5 * dot(face.xz, uWcDisc.xz) / max(.05, length(face.xz) * length(uWcDisc.xz)));
  // Looking at walls in the shade the eye opens up a little.
  vec3 lamp = mix(sent, much * mix(vec3(1.), sent / max(much, 1e-5), .34) * mix(1.1, 1.75, turned * turned), wcDay) * mix(.34, 1., wcSky);
  // The other half of a wall's light is sun off the streets and the walls
  // opposite. A side turned from the sun looks at the lit ones, a side along
  // it hardly does, and little of it reaches below the line the sun gets down to.
  float line = wcRoofs - 21. * uWcSun.y / max(.12, length(uWcSun.xz));
  float reached = mix(.40, 1., smoothstep(-.8 * wcRoofs - 10., .1 * wcRoofs + 4., wcFoot - line));
  vec3 bounce = uWcSunColor * vec3(1.05, 1., .91) * uWcAir.w * (.014 * max(uWcSun.y, 0.) + .011 * length(uWcSun.xz));
  lamp += bounce * wcDay * mix(.3, reached * mix(.25, 14., turned * turned * turned), isWall);
  reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, pigment * lamp, uWildCity);
  reflectedLight.indirectSpecular *= mix(1., mix(.25, 1., wcSky), uWildCity);
}
if (uWildCity > 0. && isWall > .5) {
#ifdef WC_FAR
  // Past the detailed ring nothing casts a shadow. The sun clears the roof
  // line opposite at this height, softly, for a street at this angle to it.
  float reach = 24. * uWcSun.y / max(.12, length(uWcSun.xz));
  float lit = smoothstep(-.35 * wcRoofs - 3., .35 * wcRoofs + 3., wcFoot - wcRoofs + reach + 6.);
  reflectedLight.directDiffuse *= mix(1., mix(.18, 1., lit), uWildCity);
#endif
  // What clears the roofs stands in the open sun, and sunlit stone is warm.
  reflectedLight.directDiffuse *= mix(vec3(1.), vec3(1.05, 1.0, .925) * mix(1., 1.16 + .16 * uWcTime.z, wcSky), wcDay);
  reflectedLight.indirectDiffuse *= 1. - .22 * uWcTime.z * wcDay;
}
`;

const WALL_FINISH = /* glsl */ `
if (uWildCity > 0. && isWall > .5) {
  float glass = clamp(realGlassMask, 0., 1.);
  if (glass > .01) {
    // What the pane faces: the sky the pilot sees, the block across the street,
    // or the town below going to haze. A face is flat, so all of it varies slowly
    // over a tower and slides as the eye moves past.
    // The view matrix carries the map's stretch, which grows with latitude (true-scale.js): take it back out.
    float stretch = length(viewMatrix[1].xyz);
    vec3 N = nonPerturbedNormal * mat3(viewMatrix), V = vViewPosition * mat3(viewMatrix);
    N.y /= stretch; V.y /= stretch;
    N = normalize(N); V = normalize(V);
    vec3 lean = fract(seed * vec3(.6180, .7549, .5698)) - .5; // panes sit a hair off plumb
    N = normalize(N + vec3(-N.z, 0., N.x) * lean.x * .09 + vec3(0., lean.y * .05 + .02, 0.));
    vec3 R = reflect(-V, N);
    float along = max(.05, length(R.xz)), rise = R.y / along;
    // By the sun itself: the key light turns to the moon in one frame, unseen only where its own strength is zero.
    float toSun = .5 + .5 * dot(R.xz, uWcDisc.xz) / (along * max(.05, length(uWcDisc.xz)));
    vec3 sky = mix(uWcLow * mix(.42, 1.12, toSun * toSun), uWcHigh * 1.6, sqrt(clamp(R.y * 1.15, 0., 1.)));
    // Under a low sun the glass on its side of the sky turns to its colour.
    vec3 ember = uWcSunColor / max(.05, dot(uWcSunColor, vec3(.2126, .7152, .0722)));
    sky = mix(sky, ember * dot(sky, vec3(.2126, .7152, .0722)) * 1.45, uWcTime.z * toSun * toSun * .75);
    // Banks of cloud in the glass, far wider than a tower.
    vec2 q = R.xz / (along * (.22 + abs(rise))) * .8 + lean.z * 3.;
    float bank = smoothstep(.42, .78, wcNoise(q) * .7 + wcNoise(q * 2.3 + 7.) * .3);
    sky = mix(sky, mix(sky * 1.5, uWcLow, .5) * mix(.75, 1.4, toSun), bank * .55);
    vec3 town = (uWcSunColor * uWcAir.w * max(.02, uWcSun.y) * .030 + uWcLow * .08) * vec3(.80, .95, 1.12);
    float run = wcFoot / max(.004, -R.y);
    vec3 seen = mix(mix(town, uWcLow * .62, 1. - exp(-run / 3800.)), sky, smoothstep(-.05, .06, R.y));
    float across = wcFoot + rise * 24. - wcRoofs * mix(.7, 1.3, fract(seed * .377));
    seen = mix(town * mix(.35, .9, fract(seed * .291)), seen, smoothstep(-14., 10., across));
    float face = clamp(dot(N, V), 0., 1.), f0 = mix(.20, .52, fract(seed * .271)) * mix(.38, 1., cityCurtain); // a window in brick is no mirror
    float fresnel = f0 + (1. - f0) * pow(1. - face, 5.);
    vec3 coat = mix(vec3(.74, .94, 1.10), vec3(1.10, .97, .80), step(.82, fract(seed * .733)));
    vec3 own = outgoingLight - totalEmissiveRadiance; // lit rooms keep their light
    outgoingLight = mix(own, own * mix(.78, .42, cityCurtain) + seen * coat * fresnel, glass * uWildCity) + totalEmissiveRadiance;
  }
}
`;

const mark = (name, text) => `/*wc:${name}*/${text}/*wc:end*/`;

/** Ground, inside earth-surface-material.js: declarations, and the edit of `authored`. */
export const WILD_CITY_GROUND_DECL = mark('groundDecl', GROUND_DECL);
export const WILD_CITY_GROUND = mark('ground', GROUND);
export const WILD_CITY_GROUND_UNIFORMS = { ...WILD_CITY_UNIFORMS, ...FIELD };

function once(src, from, to) {
  if (src.split(from).length !== 2) throw new Error(`wild-city: anchor ${from.slice(0, 50)}`);
  return src.replace(from, () => to);
}

/** Near buildings, stand-ins and the surveyed far city: the last edit on their shared program. */
export function applyWildCity(material, distant = false) {
  if (!WILD_CITY_ON) return material;
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    if (!shader.fragmentShader.includes('float realGlassMask=')) return; // a review arm without the city palette
    Object.assign(shader.uniforms, WILD_CITY_UNIFORMS, FIELD, LIGHT, { uWcAtlas: CITY_MASS_ATLAS });
    let v = shader.vertexShader, f = shader.fragmentShader;
    v = once(v, '#include <common>', `#include <common>\n${mark('wallVertexDecl', WALL_VERTEX_DECL)}`);
    v = once(v, 'float bendD = distance( wAnchor.xz, uBendCenter );', `float bendD = distance( wAnchor.xz, uBendCenter );\n${mark('wallVertex', WALL_VERTEX)}`);
    f = once(f, '#include <common>', `#include <common>\n${distant ? '#define WC_FAR\n' : ''}${mark('wallDecl', WALL_DECL)}`);
    f = once(f, '#include <lights_physical_fragment>', `${mark('wallAlbedo', WALL_ALBEDO)}\n#include <lights_physical_fragment>`);
    f = once(f, '#include <aomap_fragment>', `${mark('wallLight', WALL_LIGHT)}\n#include <aomap_fragment>`);
    f = once(f, '#include <opaque_fragment>', `${mark('wallFinish', WALL_FINISH)}\n#include <opaque_fragment>`);
    shader.vertexShader = v;
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => key.call(material) + WILD_CITY_KEY;
  return material;
}

/** Review only: the same chunks for the live lab. */
export const wildCityChunks = () => ({
  groundDecl: GROUND_DECL, ground: GROUND, wallVertexDecl: WALL_VERTEX_DECL, wallVertex: WALL_VERTEX,
  wallDecl: WALL_DECL, wallAlbedo: WALL_ALBEDO, wallLight: WALL_LIGHT, wallFinish: WALL_FINISH,
});
