import { DoubleSide, FrontSide, MeshStandardMaterial, Vector4 } from 'three';
import { CINEMA_GLSL, CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { US_TOWERS_ON } from '../../finish-line.js';
import { hdrGuardSurface } from '../../hdr-guard.js';
import { applyArchitectureCoverage } from '../../satellite-architecture-material.js';
import { applyBendAnchorSat, applyBendAnchorSatSkyline } from '../../toy-world/world-bend.js';
import { CITY_FIELD_GLSL, CITY_FIELD_UNIFORMS } from '../../wild/city.js';
import { SUN_MAPS_ON, WET_STREETS_ON } from '../light/gate.js';
import { townInGlass } from '../light/town-glass.js';
import { wetFlag } from '../light/wet-flag.js';
import { SKY_RADIANCE_GLSL, SKY_UNIFORMS } from '../sky/uniforms.js';
import { FAMILIES, FAMILY, KIND, ROOFS, ROOF_SETS } from './families.js';
import { LED_LONG, MURAL, NEON, SHEETS, SHOW_ROWS, STEEL } from './signs.js';
import { SNOW, SNOW_GLSL } from '../homes/roof-snow.js';
import { SECOND_SUN } from './second-sun.js';
import { CITY_UNIFORMS } from './uniforms.js';

/**
 * The one material of every mapped or surveyed building, near and far.
 *
 * A wall is (bays, storeys): the shader picks the sheet row of each storey and
 * reads albedo and relief from the facade library. Glass reflects the sky above
 * the roofs around it and the block across the street below them. Everything
 * that varies pane by pane or storey by storey fades to its mean before it gets
 * smaller than two pixels, so nothing crawls in flight.
 */
const VARYINGS = /* glsl */ `
varying vec4 vCity;   // family or roof surface, seed, KIND (families.js), storeys or how far up a slope (near.js)
varying vec3 vCityTint, vCityN;
varying vec2 vCityUv; // walls: bays, storeys. roofs: metres
varying vec4 vCityM;  // metres above the street (roofs: any measure of height), mean roof height of the blocks around, metres a bay, metres a storey
`;
const TABLES = /* glsl */ `
uniform vec4 uFam[${FAMILIES.length * 4}]; // uniforms.js writeFamilies
float cityHash(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec4 cityHash4(vec2 p) { vec4 q = fract(p.xyxy * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
// Of a far small house nobody has seen the roof: it gets what its country lays. Asphalt shingle as it weathers: grey-brown, charcoal, grey, a dull red now and then. Or burnt tile.
vec3 cityShingle(float seed) {
  float r = fract(seed * .6180339 + .21);
  return mix(.8, 1.2, fract(seed * .7548777)) * (r < .34 ? vec3(.135, .115, .096) : r < .60 ? vec3(.062, .063, .070) : r < .80 ? vec3(.155, .153, .150) : r < .92 ? vec3(.118, .068, .054) : vec3(.098, .105, .118));
}
vec3 cityTile(float seed) { return mix(.65, 1.25, fract(seed * .7548777)) * mix(vec3(.25, .115, .070), vec3(.20, .150, .110), fract(seed * .6180339)); }
`;

const VERTEX_DECL = (box) => /* glsl */ `
${box ? 'attribute vec3 aBuildingStyle; // family or kind, seed, 0 roof / 1 wall of a kind (surveyed horizon) / 9 and up wall of a family'
    : `#define cityBytes(v) floor(v * 255. + .5)
attribute vec3 aBuildingStyle; // wall: family, seed, 9 + foot / 2 m. roof: kind of building, seed, 0
#define aBuildingStyle cityBytes(aBuildingStyle)
attribute vec4 aCity; // walls: storeys, KIND, bay and storey in 1/32 m, uv is bays / 4 and storeys / 4. roofs: how far up a slope, KIND, 32, 32 + its place's roof set, uv is metres / 32
#define aCity cityBytes(aCity) // bytes come normalised, or the program is built twice`}
uniform vec4 uCityPick[48], uCityRoofs[${ROOF_SETS.length}];${box ? '' : ' uniform vec2 uCityBall;'}
uniform vec3 uCityTone[16], uCityRegion;
${TABLES}${CITY_FIELD_GLSL}${VARYINGS}
float cityFamily(float kind, float seed, float h, int now) {
  vec4 pick = uCityPick[now * 24 + int((h < 22. ? 0. : h < 62. ? 8. : 16.) + kind)];
  float r = fract(seed * .7548777 + .13) * 4.;
  return r < 1. ? pick.x : r < 2. ? pick.y : r < 3. ? pick.z : pick.w;
}
float cityRoof(float kind, float seed, inout vec3 tint, float set) {
  vec4 roofs = uCityRoofs[int(set + .5)];
  float y = dot(tint, vec3(.2126, .7152, .0722));
  bool home = kind < .5 || (kind > 5.5 && kind < 6.5);
  float roof = home ? (tint.r > 1.5 * tint.b ? roofs.w : roofs.x) : y > .19 || (kind > 4.5 && mod(seed, 2.) > .5) ? roofs.z : roofs.y;
  if (tint.g > max(tint.r, tint.b)) tint = mix(tint, y * vec3(.98, 1., 1.05), .8); // the aerial photo casts green on shaded roofs
  if (set > 2.5 && set < 3.5 && !home) { // in Asia flat roofs are painted against the rain: green, brick red, silver
    float r = fract(seed * .6180339 + .37);
    tint = r < .22 ? mix(tint, min(max(y, .10), .34) * vec3(.58, 1.10, .82), .8) : r < .30 ? mix(tint, min(max(y, .10), .30) * vec3(1.55, .84, .66), .75) : r < .42 ? mix(tint, vec3(.42, .44, .46), .7) : tint;
  }
  return roof;
}
`;
// The detailed ring and landmarks: the geometry has counted its bays and storeys (worker/near.js).
const VERTEX_OWN = /* glsl */ `
{
  bool cUp = mod(aCity.y, 2.) > .5 || mod(aCity.y, 8.) > 3.5; // wall, plant, parapet
  vCityTint = color;
  vCityN = normal;
  vCityUv = uv * (cUp ? 4. : 32.);
  vCity = vec4(cUp ? aBuildingStyle.x : cityRoof(aBuildingStyle.x, aBuildingStyle.y, vCityTint, max(0., aCity.w - 32.)), aBuildingStyle.y, aCity.yx);
  vCityM = cUp ? vec4(2. * (aBuildingStyle.z - 9.) + vCityUv.y * aCity.w / 32., 0., aCity.zw / 32.) : vec4(transformed.y, 0., 1., 1.);
  if (mod(aCity.y, 8.) == ${KIND.sign}. && color.b > .9) transformed.y -= uCityBall.x / length(modelMatrix[1].xyz); // the ball of New Year's Eve (new-year.js)
}
`;
// The far boxes: one instance a building, so the shader counts, by the same rules.
const VERTEX_BOX = /* glsl */ `
{
  vec2 cM = (uv - vec2(.5, 0.)) * vec2(26.4, 27.2);
  vCityTint = color;
  vCityN = normal;
  int cNow = cityHash(aBendAnchor * .013) < uCityRegion.z ? 1 : 0; // the horizon changes from region to region house by house
  // A mapped building brings its place's roofs, 1 + set, and what it is (near.js knows both); of a surveyed one the style byte says so.
  float cSet = floor(aStandInGround.a * 255. + .5), cOf = cSet > .5 ? floor(aStandInGround.y * 255. + .5) : aBuildingStyle.x;
  bool cSmall = vStandInH < 14. && (cOf < .5 || abs(cOf - 6.) < .5); // a house
  if (aBuildingStyle.z > .5) {
    float cH = max(vStandInH, 2.5), cL = max(2. * abs(cM.x), .01), cCode = aBuildingStyle.z - 9., cFam = aBuildingStyle.x + 16. * mod(cCode, 2.);
    bool cSteep = cCode > 1.5; // a mansard: the wall ends below it, as worker/near.js builds it
    float cYaw = 6.2831853 * aStandInDim.w; vec2 cOut = vec2(cos(cYaw) * standInNormal.x + sin(cYaw) * standInNormal.z, cos(cYaw) * standInNormal.z - sin(cYaw) * standInNormal.x); // which of its four sides
    bool cParty = cCode > -.5 && mod(floor(aStandInGround.x * 255. + .5) / exp2(abs(cOut.x) > .5 ? (cOut.x > 0. ? 0. : 1.) : cOut.y > 0. ? 2. : 3.), 2.) >= 1.; // a neighbour stands there (worker/boxes.js)
    if (aBuildingStyle.z < 8.5) { // the survey knows a height; the region gives family and paint
      vec2 cDraw = cityHash4(vec2(aBuildingStyle.y, cH)).xy;
      cFam = cityFamily(aBuildingStyle.x, aBuildingStyle.y, cH, cNow);
      ${US_TOWERS_ON ? `vec3 cCoat = (cH < 62. || cDraw.x < .6 ? vec3(.078, .134, .155) : cDraw.x < .8 ? vec3(.136, .14, .142) : vec3(.19, .137, .098)) * mix(.45, 1.4, cDraw.y); // warm and neutral glass at the share of the mapped towers (character.js)` : 'vec3 cCoat = mix(vec3(.066, .12, .15), vec3(.15, .18, .20), cDraw.x * cDraw.y);'}
      vCityTint = uFam[int(cFam) * 4 + 1].x > .2 ? cCoat : uCityTone[cNow * 8 + int(cDraw.x * 8.)] * mix(.85, 1.1, cDraw.y);
    }
    // Bays and storeys are this building's own size (families.js bayOf), and whole from corner to corner.
    vec2 cSize = uFam[int(cFam) * 4].xy * (vec2(.88, .92) + vec2(.32, .22) * fract(aBuildingStyle.y * vec2(.618034, .7548777)));
    // A small house shows more roof than wall: its slopes begin at the eaves, painted on the upper part of the box.
    bool cLow = cSmall && (cFam == ${FAMILY.house_us}. || cFam == ${FAMILY.med_render}.);
    if (cLow) { cH = min(.54 * cH, 5.6); vCityTint *= .8; } else if (cSteep) cH -= min(3.1, .2 * cH) + .9;
    float cBays = max(1., floor(cL / cSize.x + .5)), cN = max(1., floor(cH / cSize.y + .5));
    // Nothing here knows the streets: most apartment houses have shops, few low ones do.
    float cUse = uFam[int(cFam) * 4 + 3].w;
    bool cShops = (cUse != 1. && cUse != 4.) || cityHash(vec2(aBuildingStyle.y, 71.)) < (cN > 5.5 ? .5 : cN > 3.5 ? .15 : .03);
    vCity = vec4(cFam, aBuildingStyle.y, ${KIND.wall}. + (cParty ? ${KIND.blank}. : cShops ? ${KIND.street}. : 0.) + (cSteep || cLow ? ${KIND.mansard}. : 0.), cN);
    vCityUv = vec2(cM.x / cL * cBays, cM.y * cN / cH);
    vCityM = vec4(cM.y, 0., cL / cBays, cH / cN);
  } else {
    cSet = cSet > .5 ? cSet - 1. : cNow > 0 ? uCityRegion.y : uCityRegion.x;
    vCity = vec4(cityRoof(cOf, aBuildingStyle.y, vCityTint, cSet), aBuildingStyle.y, 0., 1.);
    if (cSmall && (cSet < .5 || cSet == 3.)) { vCity.x = ${ROOFS.indexOf('roof_shingle')}.; vCityTint = cityShingle(aBuildingStyle.y); }
    else if (cSmall && cSet == 2.) vCityTint = cityTile(aBuildingStyle.y);
    vec2 cO = (standInPos.xz - aBendAnchor) / uStandInView.w; float cA = 6.2831853 * aStandInDim.w; // metres from its middle, along its own sides
    vCityUv = vec2(cos(cA) * cO.x + sin(cA) * cO.y, cos(cA) * cO.y - sin(cA) * cO.x);
    vCityM = vec4(20., 0., 1., 1.);
  }
}
`;

const FRAGMENT_DECL = /* glsl */ `
uniform highp sampler2DArray uKitA, uKitD, uKitS;
uniform vec4 uCitySign[${SHEETS.length}];
uniform sampler2D uCityShow;
const vec4 CITY_SHOW[${SHOW_ROWS.length}] = vec4[${SHOW_ROWS.length}](${SHOW_ROWS.map((r) => `vec4(${r.slice(0, 4).join(', ')})`).join(', ')});
uniform vec3 uCityTime;
uniform vec2 uCityBall;
uniform float uRoof[${ROOFS.length}];
${SNOW_GLSL}
uniform float uCitySnow;
uniform float uCityKit, uCityMip, uCityHome, uArchitectureNight, uCityFocus[${FAMILIES.length}];
uniform vec4 uCityOcc, uCityLamp[4];
#ifndef FLY_IMAGE
#define flyPlaced(p) 0.
#endif
uniform vec3 uCityCrown[4];
${TABLES}${VARYINGS}${CINEMA_GLSL}${SKY_RADIANCE_GLSL}
float cityNoise(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f);
  return mix(mix(cityHash(i), cityHash(i + vec2(1., 0.)), f.x), mix(cityHash(i + vec2(0., 1.)), cityHash(i + 1.), f.x), f.y);
}
// View space to true world axes (x east, y up, z south), not normalised.
vec3 cityWorld(vec3 v) { vec3 w = (vec4(v, 0.) * viewMatrix).xyz; return vec3(w.x, w.y / length(viewMatrix[1].xyz), w.z); }
// The sheet (0 shaft, 1 trim) and the row of storey s of n. own: this building's habits, r: this storey's draw.
vec2 cityRow(vec4 belt, vec4 own, float s, float n, int kind, float r) {
  if ((kind & ${KIND.blank}) != 0) return vec2(1., 3.);
  if ((kind & 7) == ${KIND.plant}) return vec2(0., 3.);
  if ((kind & ${KIND.street}) != 0 && s < .5) return vec2(1., 0.);
  if ((kind & ${KIND.street}) != 0 && s < 1.5 && n > 4.5) return vec2(1., 1.);
  if ((kind & 8) != 0) return vec2(0., 3.); // the side with the front doors
  if (s > n - 1.5 && n > 1.5 && (kind & ${KIND.plain}) == 0) return belt.x > 5. && own.y > .5 ? vec2(0., 3.) : vec2(1., 2.); // some crown themselves with the belt's plain cornice
  bool on = mod(belt.x, 10.) < 1.5 ? (s == belt.y || s == n - belt.z) : (s == floor(n * belt.y + .5) || s == floor(n * belt.z + .5));
  if (on && n >= belt.w && own.x > .25) return vec2(0., 3.);
  if (r > 1. - .3 * own.y) return vec2(0., 2.);
  return vec2(0., own.z < .35 ? 0. : own.z < .7 ? 1. : mod(floor(s / (own.w < .6 ? 1. : 3.)), 2.));
}
// How much of a pixel \`f\` wide a line covers whose middle is \`e\` away and whose half width is \`a\`.
float cityLine(float e, float a, float f) { f = max(f, 1e-4); return clamp((a - e) / f + .5, 0., 1.) * min(1., 2. * a / f); }
const float CITY_STEP[4] = float[4](.06, .15, .32, .75);

// Whose office a bay belongs to: five to eight bays to a tenant, and on every floor the walls between them stand elsewhere, never in the middle of a window.
float cityShift(float storey, float seed) { return seed + floor((5. + mod(seed, 4.)) * cityHash(vec2(storey, seed + 1.))); }
float cityTenant(vec2 bay, float seed) { return floor((bay.x + cityShift(bay.y, seed)) / (5. + mod(seed, 4.))); }
// Light of the rooms at p (bays, storeys), 0..1. Level 0 is the room itself: some lamps are dim, some bright, and
// an office floor belongs to tenants who are in or not. A room smaller than a pixel would flicker, so each level up
// joins four. The light of all of them stays, in points no smaller than two pixels: a busy house has many, a quiet
// one few, none is dimmer for it. Where a pixel holds a crowd of windows, \`even\` of it becomes the glow of the house.
// Second: how much of it is cool white, of homes only (uCityHome).
vec2 cityRoomsAt(vec2 p, float seed, bool office, float share, float level, float even) {
  if (level < .5) {
    vec2 bay = floor(p);
    float h = cityHash(bay + seed * 7.), lamp = cityHash(bay.yx + seed * 3.);
    if (!office) return step(h, share) * mix(.15, 1., lamp * lamp) * vec2(1., step(cityHash(bay + seed * 13. + 5.), uCityHome));
    vec2 tenant = vec2(cityTenant(bay, seed), bay.y);
    float on = step(cityHash(tenant + seed * 5.), share) * step(.25, cityHash(vec2(bay.y, seed))), much = cityHash(tenant.yx + seed);
    return vec2(on * mix(.08, 1., step(h, .85)) * mix(.55, 1., lamp) * mix(.13, .85, much * much * much), 0.); // most have a few lamps on, one in five all of them
  }
  vec2 q = p / exp2(level), at = floor(q), f = q - at - .5;
  if (office) at.x = floor((at.x + 8. * cityHash(vec2(at.y, seed + level))) / (1. + step(4., mod(seed, 8.)))); // an office lights a stretch of its floor, a home a window
  vec4 h = cityHash4(at + seed * 7. + level * 19.);
  float lit = office ? 1.92 * (1. - smoothstep(.10, .42, abs(f.y))) : 2.51 * (1. - smoothstep(.18, .52, length(f + .3 * h.zw - .15)));
  lit *= step(h.x, share) * mix(.35, 1.65, h.y); // share on average
  float crowd = even * clamp((level - 1.) / 2.5, 0., 1.);
  return (office ? .16 : .43) * mix(lit * vec2(1., step(fract(h.x * 91.7 + h.y * 13.3), uCityHome)), share * vec2(1., uCityHome), crowd);
}
// The sky a pane mirrors. Close to a low sun its table has given no number at all (24 December, towers black): then the plain air of the horizon stands in.
vec3 citySky(vec3 dir) {
  vec3 c = min(max(skyRadiance(dir, .05), vec3(0.)), vec3(40.));
  return dot(c, vec3(1.)) > 0. ? c : mix(uCinemaHorizon, uCinemaZenith, pow(clamp(dir.y / length(dir), 0., 1.), .46));
}
// Panes are never quite parallel: most nearly, a few visibly not; further off patches of panes, never smaller than three pixels, fainter and fainter.
vec2 cityTilt(vec2 pane, float px, float seed) {
  float level = max(0., log2(px * 3.)), l0 = floor(level);
  vec2 a = cityHash4(floor(pane / exp2(l0)) + seed * vec2(37., 11.) + l0 * 17.).xy, b = cityHash4(floor(pane / exp2(l0 + 1.)) + seed * vec2(37., 11.) + l0 * 17. + 17.).xy;
  vec2 t = mix(a, b, level - l0) * 2. - 1.;
  return t * (.25 + .75 * t * t) * exp2(-.7 * level);
}
`;

// Only the detailed ring looks into its rooms.
const ROOM_DECL = /* glsl */ `
/**
 * The room behind a pane (interior mapping): the eye's ray goes on through the glass and ends on a wall, the floor or the
 * ceiling of a box, or before that on what stands in it. All in metres.
 *   o      the pane's place: from the room's left wall, over its floor     d  the way in: along the wall, up, inward
 *   size   wide, high, deep     r  four draws of this room     w  a pixel on the pane
 *   paint  what is met there    lit  the lamps' light on it    glow  the lamps themselves    far  how far in
 */
void cityRoom(vec2 o, vec3 d, vec3 size, vec4 r, bool office, float w, out vec3 paint, out float lit, out float glow, out float far) {
  d.z = max(d.z, .05);
  vec3 way = vec3(d.x > 0. ? size.x - o.x : o.x, d.y > 0. ? size.y - o.y : o.y, size.z) / max(abs(d), vec3(.002));
  float t = min(way.x, min(way.y, way.z));
  vec3 p = vec3(o, 0.) + d * t, hue = .5 + .5 * cos(6.2832 * (r.x * 3. + vec3(0., .33, .67)));
  far = p.z; glow = 0.;
  if (way.y <= t) { // ceiling, or floor
    paint = d.y > 0. ? vec3(.74) : office ? mix(vec3(.105, .115, .13), vec3(.15, .115, .085), step(.6, r.x)) : vec3(.30, .19, .11);
    lit = d.y > 0. ? .62 : .50;
    if (office && d.y > 0.) { // lamps in rows that run into the depth, in one piece or in panels
      float across = abs(fract(p.x / 2.6 + r.w) - .5) * 2.6, along = abs(fract((p.z - .4) / 2.4) - .5) * 2.4;
      glow = 6. * cityLine(across, r.y < .5 ? .10 : .28, w) * (r.y < .5 ? 1. : cityLine(along, .6, w * d.z / max(abs(d.y), .002)));
    }
  } else { // a wall: white, or painted here and there, with doors and pictures
    paint = mix(vec3(.68, .66, .62), .2 + .4 * hue, office ? step(.84, r.y) * .55 : step(.5, r.y) * .6);
    lit = .42 + .42 * p.y / size.y;
    float cell = (way.z <= t ? p.x : p.z) / 3.3 + r.z * 7., f = abs(fract(cell) - .5) * 3.3, k = cityHash(vec2(floor(cell), r.w * 91.));
    bool door = k < .45;
    paint = mix(paint, door ? vec3(.13, .085, .055) : .2 + .32 * hue.brg, step(k, .8) * cityLine(f, door ? .46 : .55, w) * cityLine(abs(p.y - (door ? 1.05 : 1.6)), door ? 1.05 : .36, w));
  }
  if (!office) { // one lamp: under the ceiling, or on a table
    vec3 lamp = vec3(size.x * mix(.22, .78, r.z), r.w < .5 ? size.y - .5 : 1.35, size.z * mix(.25, .7, r.y)), q = p - lamp, to = lamp - vec3(o, 0.);
    float off = length(to - d * dot(to, d));
    lit = .22 + 1.05 / (1. + .7 * dot(q, q));
    glow = dot(to, d) < t ? 4.5 * cityLine(off, .16, w) + .22 * exp(-3.5 * off) : 0.;
  }
  // What stands in the first two metres: desks and screens, a sofa, a plant, somebody.
  float z = 1.1 + 1.2 * r.z, near = z / d.z;
  if (near < t) {
    vec2 q = o + d.xy * near;
    float cell = q.x / 1.7 + r.y * 5., f = (fract(cell) - .5) * 1.7;
    vec4 h = cityHash4(vec2(floor(cell), floor(r.x * 97.)));
    float head = h.x < .15 ? 1.25 : 1.68, at = f - (h.y - .5) * .8;
    float some = h.x > .21 ? -1. : max(min(.22 - abs(at), head - .19 - q.y), .125 - length(vec2(at, q.y - head)));
    float low = h.z < .72 ? min((office ? .74 : .42 + .5 * h.w) - q.y, .74 - abs(f)) : h.z > .87 ? max(min(.14 - abs(f), .4 - q.y), .32 + .06 * sin(f * 37.) * sin(q.y * 21. + f * 8.) - length(vec2(f * 1.2, (q.y - .98) * .68))) : -1.;
    float screen = office && h.z < .55 ? min(.27 - abs(f - .5 * h.w + .25), .18 - abs(q.y - 1.03)) : -1.;
    float cover = clamp(max(max(some, low), screen) / w + .5, 0., 1.);
    paint = mix(paint, h.z > .87 && low > some ? vec3(.05, .11, .035) : mix(vec3(.05), hue.gbr * .26, h.w * h.w * h.w), cover);
    lit = mix(lit, .40, cover); far = mix(far, z, cover);
    glow = mix(glow, screen > 0. && h.y > .5 ? .55 : 0., cover);
  }
}
`;
const FRAGMENT_TOP = /* glsl */ `
// Derivatives first: later a neighbour may already be discarded.
vec2 cUv = vCityUv, cDx = dFdx(cUv), cDy = dFdy(cUv);
vec3 cPx = dFdx(vViewPosition), cPy = dFdy(vViewPosition);
vec2 cRise = vec2(dFdx(vCityM.x), dFdy(vCityM.x));
float cTier = fwidth(vCity.w);
`;

const SURFACE = /* glsl */ `
vec4 cC = floor(vCity + .5);
int cKind = int(cC.z), cSurface = cKind & 7;
bool cWall = cSurface != ${KIND.roof} && cSurface != ${KIND.slope} && cSurface != ${KIND.sign};
float cSeed = cC.y, cN = cC.w, cRough = .85, cGlass = 0., cAo = 1., cSunlit = 1., cMirror = 0., cStoreys = 0., cCope = 0., cZinc = 0.;
float cRoofs = vCityM.y * 2.4, cDay = 1. - uArchitectureNight, cBlur = exp2(9. * (1. - (cWall ? uCityFocus[int(cC.x)] : uCityKit))) * uCityMip;
float lamps = 1. - smoothstep(-.06, .05, uCinemaSun.y); // the hour of the lamps
// In the last hours of the sun some rooms are lit already. Beside daylight a lamp is faint: until the sun has set a wall in the shade is as bright as a lit room.
float awake = max(lamps, .5 * (1. - smoothstep(0., .21, uCinemaSun.y))), faint = mix(1., .3, smoothstep(-.06, .10, uCinemaSun.y));
vec3 cNw = normalize(vCityN) * (gl_FrontFacing ? 1. : -1.), cAlbedo, cRefl = vec3(0.), cGlow = vec3(0.), cThrown = vec3(0.), cFlat = normalize(cross(cPx, cPy));
bool cShared = cSurface == ${KIND.slope} || cSurface > ${KIND.plant}; // faces that share corners: their normal comes from the picture
if (cShared) cNw = normalize(cityWorld(cFlat));
if (cWall) {
  int cF = int(cC.x) * 4;
  vec4 cSize = uFam[cF], cPane = uFam[cF + 1], cBelt = uFam[cF + 2], cWin = uFam[cF + 3];
  vec4 own = cityHash4(vec2(cSeed, 17.)), look = cityHash4(vec2(cSeed, 29.)); // this building's habits and materials
  float curtain = step(.2, cPane.x);
  if (cSurface > ${KIND.plant} || (cSurface == ${KIND.plant} && curtain < .5)) cKind |= ${KIND.blank};
  // Two in three Japanese apartment houses turn their front doors to the north: an open walkway on every floor.
  bool walk = cC.x == ${FAMILY.jp_tile}. && cSurface == ${KIND.wall} && (cKind & ${KIND.blank}) == 0 && cNw.z < -.5 && cN > 3.5 && own.w > .34;
  if (walk) cKind |= 8;
  float s = clamp(floor(cUv.y), 0., cN - 1.), fy = cUv.y - s;
  float bays = length(vec2(cDx.x, cDy.x)); // a pixel
  cStoreys = length(vec2(cDx.y, cDy.y));
  vec2 row = cityRow(cBelt, own, s, cN, cKind, cityHash(vec2(cSeed, s)));
  float slot = mix(cSize.z, cSize.w, row.x), column = cC.x == ${FAMILY.service}. ? 0. : floor(cityHash(vec2(cSeed, floor(4.5 + 4. * cNw.x) + 9. * floor(4.5 + 4. * cNw.z))) * 4.); // the strips say which they are
  float guard = .5 * clamp(cStoreys * 128., 1., 32.) / 128.; // half a texel of the mip in use: the next row never bleeds in
  vec2 gx = cDx * .25 * cBlur, gy = cDy * .25 * cBlur;
  vec3 at = vec3((cUv.x + column) * .25, (row.y + clamp(fy, guard, 1. - guard)) * .25, slot);
  vec4 A = textureGrad(uKitA, at, gx, gy), D = textureGrad(uKitD, at, gx, gy);
  // Storeys under two pixels: rows would flicker in and out, so the wall eases to the mean of its shaft.
  float flatK = smoothstep(.45, 1., cStoreys);
  if (flatK > 0.) {
    vec4 all = (cKind & ${KIND.blank}) != 0 ? vec4(.5, .875, cSize.w, 5.) : vec4(.5, .5, cSize.z, 9.);
    A = mix(A, textureLod(uKitA, all.xyz, all.w), flatK);
    D = mix(D, textureLod(uKitD, all.xyz, all.w), flatK);
  }
  // What the paint does not cover: limestone, white terracotta, brownstone, or the wall's own colour. On glass towers the metal, dark to silver.
  vec3 trimTone = curtain > .5 ? vec3(mix(.45, 2.6, look.x * look.x))
    : look.x < .3 ? vec3(.97, 1.02, 1.2) : look.x < .55 ? vec3(1.12, 1.23, 1.6) : look.x < .85 ? mix(vec3(1.), vCityTint * 2.6, .8) : vec3(.60, .56, .60);
  cAlbedo = mix(A.rgb * trimTone, A.rgb * 2. * vCityTint, A.a);
  if (cSurface == ${KIND.parapet}) { // one leaning strip from the deck to the outer edge: tar, silver paint or bare wall, its upper third the coping
    cCope = smoothstep(.60, .60 + max(.04, cStoreys), cUv.y);
    vec3 inner = curtain > .5 ? vec3(.30, .31, .32) : own.z < .35 ? vec3(.085, .083, .082) : own.z < .68 ? vec3(.33, .335, .34) : cAlbedo * .72;
    vec3 stone = curtain > .5 ? vec3(.38, .40, .41) : look.y < .5 ? vec3(.46, .44, .41) : look.y < .7 ? vec3(.13, .125, .12) : look.y < .84 && vCityTint.r > 1.6 * vCityTint.b ? vec3(.27, .13, .085) : vCityTint;
    cAlbedo = mix(mix(inner * mix(.6, 1., clamp(cUv.y * 2., 0., 1.)), stone, cCope), ${SNOW}, .9 * cCope * smoothstep(.15, .5, uCitySnow));
  }
  if (cSurface == ${KIND.trim}) { // pressed metal in dark green, brown or cream on brick houses, else the trim's own stone
    bool stone = own.w < .35 || (cC.x != ${FAMILY.tenement}. && cC.x != ${FAMILY.ny_masonry}.);
    cAlbedo = stone ? vec3(.44) * trimTone : look.w < .4 ? vec3(.052, .070, .060) : look.w < .65 ? vec3(.098, .062, .047) : vec3(.50, .46, .39);
  }
  // Weather in broad patches, so a long wall never reads as wallpaper.
  cAlbedo *= .90 + .20 * cityNoise(vec2(cUv.x * .31, cUv.y * .17) + cSeed);
  cRough = D.r; cGlass = D.g; cAo = D.b;
  float board = smoothstep(.16, .05, D.r) * (1. - smoothstep(.05, .25, D.g)) * (1. - A.a); // lit signs: the sheets mark them with a smoothness nothing else has (facade_kit.py)
  cRough = mix(cRough, .45, board);
  if ((cKind & ${KIND.mansard}) != 0) { // on a far box the slates are painted on the top of its wall, and so are the slopes of a small house, which lean back as slopes do
    float slates = clamp((cUv.y - cN) / max(cStoreys, .001) + .5, 0., 1.);
    bool tile = cC.x == ${FAMILY.med_render}., low = tile || cC.x == ${FAMILY.house_us}.;
    if (low) cCope = .6 * slates;
    cAlbedo = mix(cAlbedo, low ? mix(tile ? cityTile(cSeed) : cityShingle(cSeed), ${SNOW}, smoothstep(.15, .5, uCitySnow)) : vec3(.075, .087, .108) * mix(.75, 1.6, own.x), slates); cGlass *= 1. - slates; cAo = mix(cAo, 1., slates);
  }

  // The wall's own frame: T along the bays, up, out. Today's walls are wound either way, so the screen says which way the bays run.
  vec3 V = normalize(cityWorld(vViewPosition)), T = vec3(cNw.z, 0., -cNw.x);
  T *= dot(cityWorld(cPx * cDy.y - cPy * cDx.y), T) * (cDx.x * cDy.y - cDx.y * cDy.x) > 0. ? -1. : 1.;

  // Shadow inside the reveals: does the relief toward the sun stand above the ray? Sills, piers, balconies and cornices all cast.
  float ln = dot(uCinemaKey, cNw), fine = 1. - smoothstep(.10, .20, cStoreys);
  if (ln > 0.) {
    vec2 slant = vec2(dot(uCinemaKey, T), uCinemaKey.y) / max(ln, .16);
    float shade = 0., mean = cPane.w * (.06 + .045 * min(abs(slant.x), 3.) + .015 * min(slant.y, 3.)); // measured on the sheets
    float above = min(s + 1., cN - 1.);
    vec2 next = cityRow(cBelt, own, above, cN, cKind, cityHash(vec2(cSeed, above))); // a shadow comes from this storey or the one over it
    if (fine > 0.) for (int i = 0, many = uCityMip > 0. ? 4 : 3; i < many; i++) { // a length the compiler cannot know: it would write every step out and think for seconds
      vec2 q = cUv + slant / vCityM.zw * CITY_STEP[i];
      float qs = clamp(floor(q.y), 0., cN - 1.);
      vec2 qr = qs > s ? next : row;
      float h = textureGrad(uKitD, vec3((q.x + column) * .25, (qr.y + clamp(q.y - qs, guard, 1. - guard)) * .25, mix(cSize.z, cSize.w, qr.x)), gx, gy).a;
      shade = max(shade, clamp(((h - D.a) * 2. - CITY_STEP[i] + .03) * 30., 0., 1.));
    }
    cSunlit = 1. - mix(mean, shade, fine);
  }

  // This pane's own draws, and what it faces, in the wall's frame. Panes are never quite parallel, and in glass from floor to floor each is bowed too: its picture breaks at the joints.
  float near = 1. - smoothstep(.12, .40, max(bays * cWin.z, cStoreys)), facing = clamp(dot(V, cNw), 0., 1.); // pane by pane, until a pane is three pixels wide
  vec2 cell = vec2(floor(cUv.x * cWin.z), s) + cSeed * vec2(37., 11.);
  vec4 r = cityHash4(cell), q = cityHash4(cell.yx + 71.);
  vec3 R = vec3(-dot(V, T), -V.y, max(facing, .03));
  R.xy += cityTilt(vec2(cUv.x * cWin.z, cUv.y), max(bays * cWin.z, cStoreys), cSeed) * 2. * cPane.z;
  R.xy -= near * curtain * (.4 + q.w) * .010 * (fract(vec2(cUv.x * cWin.z, cUv.y)) - .5);
  R = normalize(R);
  vec3 dir = T * R.x + cNw * R.z; dir.y = R.y;
/* the town */
  if (cGlass > .004) {
    float room = cityHash(vec2(floor(cUv.x / 3.), s) + cSeed * vec2(7., 3.)); // neighbours in one room share a habit
    // Shades hang at heights of their own: at home most windows have one, in an office few, and those together.
    bool homes = abs(cWin.w - 2.) > .5;
    float drawn = homes ? mix(.30, .82, room) : mix(.05, mix(.5, .25, curtain), room * room);
    float blind = mix(homes ? .28 : .10, step(r.y, drawn) * smoothstep(-.5, .5, (fy - mix(cWin.y, cWin.x, r.z)) / max(cStoreys, .004)), near);
    vec3 hue = vCityTint / max(max(vCityTint.r, vCityTint.g), max(vCityTint.b, .02)), dim = vec3(1., .95, .88) * mix(.045, mix(.012, .13, r.x * r.x), near);
    /* rooms */
    // Behind glass white cloth is hardly brighter than a pale wall, and on a dark one it is no white either: a front is one surface with a rhythm.
    float calm = min(1., .42 + 1.4 * dot(vCityTint, vec3(.2126, .7152, .0722)));
    vec3 inside = mix(dim, mix(vec3(.33, .34, .35), vec3(.56, .50, .40), q.x) * mix(.8, 1., q.y) * cPane.y * calm * mix(1., .4, curtain), blind) * mix(vec3(1.), hue, .7 * curtain * (1. - uCinemaLight.z * max(0., dot(cNw, uCinemaKey))));

    // A virtual facade 26 m away stands as high as the real roofs around here.
    vec2 hit = vec2(cUv.x * vCityM.z, vCityM.x) + R.xy * 26. / max(R.z, .10);
    float lot = floor(hit.x / 31.), lr = cityHash(vec2(lot, cSeed));
    float under = smoothstep(5., -5., hit.y - (4. + cRoofs * mix(.35, 1.35, lr)));
    // Higher up a tower the glass sees over the town: haze and horizon at its foot, clear sky at its top, most of all under a low sun.
    float tall = clamp(cUv.y / cN, 0., 1.);
    dir.y += mix(.05, .24, uCinemaLight.z) * (.5 * vCityM.x / (vCityM.x + 90.) + .6 * tall * tall) * curtain;
    // Under a low sun a tower's sides part: what mirrors toward the sun takes the gold of the horizon, the others the quiet blue opposite.
    float gold = smoothstep(-.05, .75, dot(dir.xz, uCinemaSun.xz) / max(1e-4, length(dir.xz) * length(uCinemaSun.xz))), cold = uCinemaLight.z * (1. - gold) * curtain;
    dir.y = mix(dir.y, max(dir.y, 0.) + .12, cold);
    vec3 sun = uCinemaKeyColor * uCinemaAir.w, aloft = vec3(dir.x, max(dir.y, 0.) + .012 + .03 * uCinemaLight.z, dir.z), sky = citySky(aloft);
    if (cold > 0.) { vec3 clear = cinemaSky(normalize(aloft)); sky = mix(sky, mix(vec3(dot(clear, vec3(.2126, .7152, .0722))), clear, .62), .45 * cold); } // and not the cream of the clouds up there
    sky = mix(sky, vec3(dot(sky, vec3(.2126, .7152, .0722))), .3 * cDay * (1. - uCinemaLight.z)); // no coating returns the whole blue of a clear zenith
    // The walls it looks at turn their fronts to the sun when it has the sun behind it: gold in the eastern glass at sunset.
    float across = max(0., -dot(uCinemaKey, cNw));
    vec3 town = sun * (max(.02, uCinemaKey.y) * .045 + across * .035) * mix(vec3(.78, .94, 1.14), vec3(1.), uCinemaLight.z) + dot(sky, vec3(.2126, .7152, .0722)) * vec3(.17, .215, .27); // sunlit fronts, and shade under a blue sky
    vec3 seen = mix(mix(town, sky * .9, 1. - exp(-vCityM.x / max(.004, -dir.y) / 3800.)), sky, smoothstep(-.03, .02, dir.y));
    float flare = max(dot(normalize(dir), uCinemaKey), 0.);
    seen += sun * .16 * uCinemaLight.z * pow(flare, 20.) * uCinemaOptics.x;
    // A wall mirrors the bright side of the sky and never burns out. The sun itself stands in a few of its panes, in others as one flies by.
    float bright = dot(seen, vec3(.2126, .7152, .0722)), lid = dot(sun * .2 + uCinemaHorizon, vec3(.2126, .7152, .0722));
    if (bright > lid) seen *= lid * (2. - lid / bright) / bright;
    seen = max(vec3(0.), mix(vec3(dot(seen, vec3(.2126, .7152, .0722))), seen, 1. + mix(-.1, .35, gold) * uCinemaLight.z * curtain));
    vec3 leaning = normalize(dir + near * .25 * (T * (q.x - .5) + vec3(0., q.y - .5, 0.)));
    seen += sun * mix(.2 * pow(flare, 90.), 2.5 * pow(max(dot(leaning, uCinemaKey), 0.), 420.), near) * uCinemaOptics.x;
    if (under > 0.) {
      vec3 face = mix(vec3(.25, .285, .32), textureLod(uKitA, vec3(hit / vec2(12.8, 14.4), uFam[0].z), 2.5).rgb * mix(vec3(1.2, 1.0, .86), vec3(1., 1.06, 1.10), cityHash(vec2(lot, 7.))), near);
      float line = cRoofs * mix(.5, 1.1, fract(lr * 7.)) - 26. * uCinemaKey.y / max(.12, length(uCinemaKey.xz)); // up to here it stands in our own shadow
      face *= hit.y < 0. ? vec3(.22) : sun * (.03 + mix(.30, .10, uCinemaLight.z) * across * smoothstep(-6., 6., hit.y - line)) + uCinemaHorizon * .55;
      seen = mix(seen, face * mix(1., .25, uArchitectureNight), under);
      if (lamps > 0. && hit.y > 0.) { // after dark the house across the street is its lit windows
        vec2 w = vec2(hit.x / 3.1, hit.y / 3.7) + lot * 7.;
        float l = max(0., log2(max(length(vec2(dFdx(w.x), dFdy(w.x))), length(vec2(dFdx(w.y), dFdy(w.y)))) * 4.));
        vec2 e = smoothstep(.36, .28, abs(fract(w) - .5));
        seen += under * lamps * .75 * mix(uCityLamp[0].rgb, uCityLamp[1].rgb, .4 + .6 * lr) * uCityLamp[1].a * mix(.6 * e.x * e.y * step(cityHash(floor(w)), .36), .08, smoothstep(0., 1.5, l));
      }
    }
    seen += lamps * vec3(1., .66, .45) * .016 * clamp(cRoofs / 26., 0., 1.3) * exp(-9. * max(dir.y, 0.)); // the town's own glow over the roofs
    // Clear, smoked or coloured coatings leave the sunset gold.
    float ember = uCinemaLight.z * gold * clamp(1.6 * (seen.r - seen.b) / max(seen.r, .001), 0., 1.);
    vec3 coat = mix(vec3(1.), hue, curtain * mix(.35, .75, look.y) * (1. - .9 * ember)) * (1. + (q.z - .5) * .13 * near * curtain);
    float f0 = cPane.x * mix(1.3, mix(.75, 1.5, look.z) * (1. + .9 * ember + .85 * cold), curtain);
    cMirror = (f0 + (1. - f0) * pow(1. - facing, 5.)) * cGlass;
    cRefl = seen * coat;
    cAlbedo = mix(cAlbedo, inside * (1. - f0) * (1. - .5 * curtain * uCinemaLight.z), cGlass);
    cRough = mix(cRough, .9, cGlass);

    // Lights come on one by one as the sun goes down. cWin.w: 1 homes over shops, 2 offices over a lobby, 3 houses.
    if (awake > 0. && cWin.w > .5) {
      vec2 at = vec2(cUv.x + 16. * column, clamp(cUv.y, 0., cN - .01)); // every side of the house has rooms of its own
      float low = 1. - smoothstep(2.5, 5.5, cN), tall = smoothstep(9., 70., vCityM.x + (cN - cUv.y) * vCityM.w);
      bool office = abs(cWin.w - 2.) < .5 && cN > 5.5;
      vec4 mood = cityHash4(vec2(cSeed, 43.));
      // Whole blocks are busy or quiet (character.js puts the block into the seed), and in them one house in four is dark.
      float busy = mix(.35, 1.45, mod(cSeed, 8.) / 7.) * (mood.x < .24 ? .10 : mix(.6, 1.5, mood.x));
      float level = max(0., log2(max(bays, cStoreys) * 4.) - .4), l0 = floor(level);
      float share = min(office ? .55 : .66, 1.1 * awake * (office ? .62 * uCityOcc.x : uCityOcc.y) * busy * mix(1., mix(.34, .15, smoothstep(1., 3., level)), low)); // of a far carpet of houses one sees the upper windows
      float even = mix(.85, .30, tall); // a tower sparkles, a far street of houses is warm dust and leaves the light to its street
      vec2 both = vec2(0.);
      for (int i = 0, many = uCityMip > 0. ? 2 : 1; i < many; i++) { float part = i == 0 ? 1. - level + l0 : level - l0; if (part > 0.) both += part * cityRoomsAt(at, cSeed, office, share, l0 + float(i), even); }
      if (cC.x == ${FAMILY.service}. && cUv.x < 1.) both = vec2(.30) * step(own.x, .8); // a stair is lit from top to bottom, and white
      // Only the window is lit, brighter towards the ceiling; the glass before a floor slab stays dark, and so does the bar between two panes.
      float up = (fy - cWin.x) / (cWin.y - cWin.x), pane = cityLine(abs(up - .5), .5, cStoreys / (cWin.y - cWin.x)) * (1. - .8 * cityLine(.5 - abs(fract(cUv.x * cWin.z) - .5), .035, bays * cWin.z));
      vec3 shown = vec3(mix(.45, 1.25, clamp(up * up, 0., 1.)) * mix(.7, 1.15, r.w));
      /* rooms at night */
      vec3 rooms = both.x * mix(vec3(1.), pane * mix(shown, vec3(.5 * mix(.45, 1.25, clamp(up * up, 0., 1.))), blind), near);
      // One building, one kind of lamp: amber to neutral, a third of the offices cool, and tinted glass tints what comes through it.
      vec4 lamp = uCityLamp[0];
      if (office) { // each tenant leans his own way from the lamp of the house
        float lean = (cityHash(vec2(cityTenant(floor(at), cSeed), floor(at.y) + cSeed)) - .5) * (1. - smoothstep(1., 3., level)), cool = clamp(step(mood.y, uCityOcc.w) * .85 + .7 * lean, 0., 1.);
        lamp = vec4(mix(mix(uCityLamp[0].rgb, uCityLamp[1].rgb, clamp(.3 + .7 * mood.z + lean, 0., 1.)), uCityLamp[2].rgb, cool), uCityLamp[1].a * mix(1., .56, cool)); // to an eye used to amber streets a cool white is the brighter one
      }
      else { // at home every room has a lamp of its own, and a drawn curtain its colour
        lamp.rgb = mix(mix(lamp.rgb, uCityLamp[1].rgb, .9 * mood.z * mood.z), uCityLamp[2].rgb * .85, both.y / max(both.x, 1e-4));
        lamp.rgb *= mix(vec3(1.), q.w < .5 ? vec3(1., .93, .80) : q.w < .68 ? vec3(.86, 1., .80) : q.w < .84 ? vec3(.74, .90, 1.05) : vec3(1.06, .74, .70), .8 * blind * near);
      }
      // Far lights bleed into each other in the eye, near ones show the room: a floor of offices is no brighter than the street below. The blue hour belongs to the sky.
      vec3 light = (office ? mix(.52, 1., smoothstep(.4, 2.6, level)) : 1.) * mix(.75, 1.15, uCinemaLight.y) * mix(.8, 1.3, tall) * mix(1., mix(.42, 1.7, tall), smoothstep(.5, 3., level)) * lamp.rgb * lamp.a * rooms * mix(vec3(1.), hue, .4 * curtain);
      if (s < .5 && (cKind & ${KIND.street}) != 0 && abs(cWin.w - 3.) > .5) { // shops in runs of three bays, some of them shut; a lobby glows evenly
        float front = office ? .5 * lamps : cWin.w > 1.5 && cWin.w < 3.5 ? 0. : step(cityHash(vec2(floor(at.x / 3.), cSeed)), lamps * (.25 + .6 * uCityOcc.z)) * mix(.35, 1., cityHash(vec2(cSeed, floor(at.x / 3.))));
        light = mix(light, uCityLamp[3].rgb * uCityLamp[3].a * front * mix(vec3(1.), 1.5 * shown, near), 1. - flatK);
      }
      cGlow += faint * light;
    }
    cGlow *= cGlass;
  }
/* the second sun */
  // The walkways of an apartment house are lit all night, one small lamp over every door.
  if (walk && lamps > 0. && s > .5) {
    vec2 off = vec2(abs(fract(cUv.x) - .5) * vCityM.z, abs(fy - .82) * vCityM.w), wide = vec2(bays * vCityM.z, cStoreys * vCityM.w);
    vec3 tone = own.y < .72 ? uCityLamp[2].rgb : uCityLamp[1].rgb;
    float back = smoothstep(.44, .26, D.a) * (1. - cGlass); // the wall behind the parapet
    cGlow += tone * lamps * (back * mix(1.6 * exp(-1.1 * dot(off, off)), .55, smoothstep(.15, .6, bays)) * .5 + 7. * cityLine(off.x, .17, wide.x) * cityLine(off.y, .05, wide.y));
  }
  // Signs come on with the lamps. Far off, where a board is less than a pixel, streets of them are points of colour.
  if (lamps > 0. && (board > .01 || cWin.w > 3.5)) {
    vec2 cell = vec2(floor(cUv.x + column), s);
    cGlow += A.rgb * board * 1.7 * lamps * step(cityHash(cell + cSeed), .30 + .55 * uCityOcc.z);
    if (cWin.w > 3.5) {
      float l = max(0., log2(max(bays, cStoreys) * 4.)), l0 = floor(l);
      vec4 h = cityHash4(floor(vec2(cUv.x, cUv.y * 2.) / exp2(l0)) + cSeed * 3.);
      vec3 tone = h.z < .3 ? vec3(1., .16, .06) : h.z < .5 ? vec3(1., .62, .08) : h.z < .7 ? vec3(.12, .38, 1.) : h.z < .85 ? vec3(.12, .9, .35) : vec3(1., .3, .5);
      cGlow += tone * step(h.x, .07 + .05 * uCityOcc.z) * smoothstep(.12, .5, bays) * lamps * .55 * (1. - .7 * clamp((l - 2.) / 3., 0., 1.));
    }
  }

  // Crowns: some of the tall ones light their top storeys from below, a few in a colour of their own, others their plant floors.
  float height = vCityM.x + (cN - cUv.y) * vCityM.w, crown = cityHash(vec2(cSeed, 61.));
  if (lamps > 0. && height > 95. && crown < .5 && (cKind & ${KIND.plain}) == 0) {
    vec3 tone = crown < .05 && height > 140. ? uCityCrown[int(crown * 80.)] * .5 : mix(uCityLamp[0].rgb, uCityLamp[1].rgb, fract(crown * 13.));
    float up = (cUv.y - (cN - 3.)) / 3., lit = crown < .30 ? smoothstep(-.02, .04, up) * mix(1., .25, clamp(up, 0., 1.)) : step(2.5, row.y) * step(row.x, .5) * .7;
    cGlow += tone * lit * lamps * uCityLamp[1].a * (.06 + .9 * dot(cAlbedo, vec3(.3, .5, .2))) * mix(.5, 1., cAo);
  }
/* signs */} else {
  vec2 p = cUv, dx = cDx, dy = cDy; // metres on the plan, along and across the building
  if (cSurface == ${KIND.slope}) { // turned so that seams and rows run up the slope, whichever way it faces
    vec2 up = vec2(cRise.x * cDy.y - cRise.y * cDx.y, cRise.y * cDx.x - cRise.x * cDy.x) * sign(cDx.x * cDy.y - cDx.y * cDy.x);
    up /= max(length(up), 1e-9);
    vec2 side = vec2(up.y, -up.x) * (up.y - .137 * up.x < 0. ? -1. : 1.); // both slopes of a house count the same way
    mat2 turn = mat2(side.x, up.x / max(cNw.y, .2), side.y, up.y / max(cNw.y, .2));
    p = turn * p; dx = turn * dx; dy = turn * dy;
  }
  int cover = int(cC.x);
  float size = max(length(dx), length(dy)), y = dot(vCityTint, vec3(.2126, .7152, .0722));
  vec3 tint = vCityTint;
  if (cover == ${ROOFS.indexOf('roof_metal')}) {
    // Paris: slate on the steep slope, zinc in strips above it, every house of a block its own; lead on the breaks, a wall between two houses (its chimneys: furnish.js).
    float lot = (p.x + 90. * cityHash(vec2(cSeed, 5.))) / (13. + 5. * cityHash(vec2(cSeed, 9.)));
    vec4 own = cityHash4(vec2(floor(lot), cSeed));
    bool slate = cNw.y < .8; cZinc = 1.;
    if (slate) tint = vec3(.062, .069, .082) * mix(.75, 1.7, own.x);
    else {
      tint = mix(vec3(.112, .112, .110), vec3(.232, .230, .224), clamp(own.y * .85 + y * .4, 0., 1.)); // its blue is the sky's
      float strip = floor(p.x / .65), seam = cityLine(abs(fract(p.x / .65) - .5) * .65 - .30, .035, size);
      tint *= mix(1., mix(.88, 1.12, cityHash(vec2(strip, floor(p.y / 2.4) + cSeed))), 1. - smoothstep(.2, .7, size)) * (1. - .35 * seam);
      tint *= .84 + .32 * cityNoise(vec2(p.x * .9, p.y * .16) + cSeed); // what the rain has washed down
    }
    float edge = cSurface == ${KIND.slope} ? cityLine(abs(vCity.w - 1.), .07, cTier) + .6 * cityLine(2. - vCity.w, .06, cTier) + .6 * cityLine(vCity.w, .05, cTier) : 0.;
    float party = cityLine(min(fract(lot), 1. - fract(lot)) * 15., .22, size);
    tint = mix(mix(tint, vec3(.30, .305, .31), min(edge, 1.) * .7), vec3(.40, .36, .30), party * .85);
  } else if (cSurface == ${KIND.roof}) {
    // Tar, silver paint and repairs: lighter and darker patches, stains where water stands.
    vec2 cell = p / vec2(5.7, 3.4) + cSeed * vec2(.37, .73), f = fract(cell);
    vec4 h = cityHash4(floor(cell) + cSeed);
    float patched = step(h.x, .2) * step(h.z * .45, f.x) * step(f.x, .55 + .45 * h.w) * step(h.w * .35, f.y) * step(f.y, .65 + .35 * h.z);
    tint *= mix(1., mix(.62, 1.4, h.y), patched * (1. - smoothstep(.8, 3., size)));
    tint *= mix(1.06, .80, smoothstep(.35, .95, cityNoise(p * .13 + cSeed) * .6 + cityNoise(p * .53 + 3.) * .4));
  } else {
    // Ridge and eaves of a pitched roof.
    float ridge = cityLine(abs(vCity.w - 1.), .035, cTier), gutter = cityLine(vCity.w, .03, cTier);
    tint = mix(tint * (1. + .25 * ridge), vec3(.50, .49, .46), .55 * gutter);
  }
  vec4 A = textureGrad(uKitA, vec3(p * .125, uRoof[cover]), dx * .125 * cBlur, dy * .125 * cBlur);
  cAlbedo = A.rgb * 2. * tint;
  cRough = cover == ${ROOFS.indexOf('roof_metal')} ? .66 : .88;
  if (uCitySnow > .12) { vec3 up = normalize(vCityN); float white = roofSnow(uCitySnow, up.y, clamp(up.z * 1.6, 0., 1.), cityNoise(p * .31 + cSeed * 7.), fract(cSeed * .137)); cAlbedo = mix(cAlbedo, ${SNOW}, white); cRough = mix(cRough, .8, white); } // HOMES: homes/roof-snow.js
}
// After dark the lamps, shop fronts and headlights of a main street light the foot of the tall houses along it,
// and what a whole downtown throws up fills its canyons and lies on its roofs. A street of houses stays dark.
if (lamps > 0.) {
  float dense = clamp(cRoofs / 26., 0., 1.3), high = max(vCityM.x, 0.);
  float street = cWall ? .24 * (exp(-high / 5.) + .10 * exp(-high / 30.)) * smoothstep(3.5, 9., cN) : 0.;
  cGlow += (1. - flyPlaced(-vViewPosition)) * cAlbedo * (1. - cGlass) * dense * lamps * mix(.5, 1., cAo) * (vec3(1., .66, .36) * street + vec3(1., .82, .66) * .03 * dense);
}
// Rain darkens stone and roofs and leaves them glossy.
cAlbedo *= 1. - .25 * uSkyWet * (1. - cGlass);
cRough = mix(cRough, .35, uSkyWet * (cWall ? .4 : 1.) * (1. - cGlass));
diffuseColor.rgb = max(cAlbedo, vec3(.004));
`;

// Below 250 m or so the detailed ring looks into its rooms. A home has a room a bay, an office a floor a tenant (cityRoomsAt lights them by the same count).
const ROOMS = /* glsl */ `
    float into = cC.x == ${FAMILY.service}. ? 0. : 1. - smoothstep(.05, .10, max(bays, cStoreys)), roomLit, roomLamp, roomFar;
    vec3 roomPaint = vec3(0.);
    if (into > 0.) {
      bool shop = s < .5 && (cKind & ${KIND.street}) != 0 && !(cWin.w > 2.5 && cWin.w < 3.5), wide = shop || (!homes && cN > 5.5);
      float per = wide ? 5. + mod(cSeed, 4.) : 1., x = cUv.x + 16. * column + (wide ? cityShift(s, cSeed) : 0.), id = floor(x / per);
      vec4 its = cityHash4(vec2(id, s) + cSeed * vec2(5., 23.));
      cityRoom(vec2((x - id * per) * vCityM.z, fy * vCityM.w), vec3(-dot(V, T), -V.y, dot(V, cNw)), vec3(per * vCityM.z, min(1., cWin.y + .05) * vCityM.w, wide ? 8. + 4. * its.w : 3.8 + 1.6 * its.w), its, wide, max(bays * vCityM.z, cStoreys * vCityM.w), roomPaint, roomLit, roomLamp, roomFar);
      dim = mix(dim, roomPaint * (.05 + .30 / (1. + .5 * roomFar * roomFar)), into); // by day the light comes in through the window
    }
`;
const ROOMS_LIT = `shown = mix(shown, roomPaint * roomLit * 1.3 + roomLamp * smoothstep(.06, .2, both.x), into);
      cGlow += into * pane * roomPaint * vec3(.42, .58, .85) * (.045 * lamps * step(both.x, .06) / (1. + .15 * roomFar)); // a dark floor has the light of its town: no wall of glass is black`;

// Signs hang only in the detailed ring.
const SIGNS = /* glsl */ `} else if (cSurface == ${KIND.sign}) {
  // A sign (worker/signs.js): uv across and pictures high, vCityM.zw metres of one picture / 8, the paint its number and a draw of its own.
  int sheet = int(cC.x);
  vec2 size = vCityM.zw * 8., p = vec2(cUv.x, cUv.y - clamp(floor(cUv.y), 0., cN - 1.)), px = vec2(length(vec2(cDx.x, cDy.x)), length(vec2(cDx.y, cDy.y)));
  float number = floor(vCityTint.x * 255. + .5) + floor(cUv.y - p.y + .5) * 11., own = vCityTint.y;
  if (sheet == ${STEEL}) {
    vec2 brace = abs(fract(p * size / 1.4) - .5);
    cAlbedo = vec3(.075, .08, .085) * mix(1., .45, step(brace.x + brace.y, .42) * (1. - smoothstep(.1, .4, max(px.x * size.x, px.y * size.y)))); cRough = .6;
  } else if (sheet > ${STEEL}) { // a wall of light: a channel of the show (show.js). Brighter by day, or the sun would put it out; close by one sees its panels
    vec4 row = CITY_SHOW[sheet - ${STEEL + 1}]; vec2 half1 = clamp(px * .5, vec2(.003), vec2(.5)), at = clamp(p, half1, 1. - half1);
    if (sheet >= ${LED_LONG}) at.x = cUv.x;
    vec3 A = textureGrad(uCityShow, vec2(mod(number, row.x) * row.y, row.w + floor(number / row.x) * row.z) + at * row.yz, cDx * row.yz * uCityMip, cDy * row.yz * uCityMip).rgb;
    vec2 panel = abs(fract(p * size / 1.6) - .5) * 1.6;
    cGlow = A * sqrt(A) * mix(1.5, 2.6, cDay) * uCityTime.z * (1. - .22 * cityLine(.8 - max(panel.x, panel.y), .012, max(px.x * size.x, px.y * size.y))) * mix(.8, 1.1, own);
    if (vCityTint.z > .9) cGlow *= uCityBall.y * (1. + 3. * step(.93, cityHash(floor(vec2(cUv.x * 48., p.y * 5.)) + floor(uCityTime.x * 7.)))); // the ball: crystals that flash
    cAlbedo = vec3(.015); cRough = .4;
  } else {
    vec4 s = uCitySign[sheet];
    bool paint = sheet == ${MURAL};
    float each = s.y * s.z, one = mod(number, s.w), in1 = mod(one, each);
    vec2 cells = s.yz, half1 = clamp(px * .5, vec2(.004), vec2(.5));
    vec4 A = textureGrad(uKitS, vec3((vec2(mod(in1, s.y), floor(in1 / s.y)) + clamp(p, half1, 1. - half1)) / cells, s.x + floor(one / each)), cDx / cells * uCityMip, cDy / cells * uCityMip);
    if (paint && A.a < .5) discard;
    vec2 rim = min(p, 1. - p) * size;
    float frame = paint || sheet == ${NEON} ? 0. : cityLine(min(rim.x, rim.y), .11, max(px.x * size.x, px.y * size.y));
    A.rgb = mix(vec3(.30, .28, .26), A.rgb, uCityTime.y);
    cAlbedo = A.rgb * (paint ? .55 + .4 * own : sheet == ${NEON} ? .35 : .8);
    float open = step(own, .35 + .62 * uCityOcc.z) * uCityTime.y; // late at night many are dark
    // A box glows from within, a picture on a roof is lit by lamps at its foot, a tube burns.
    if (sheet == ${NEON}) cGlow = A.rgb * A.rgb * 4.2 * lamps * open;
    else if (!paint) cGlow = A.rgb * lamps * open * (sheet < 2 ? .22 + 1.1 * exp(-2.6 * p.y) : .95);
    cAlbedo = mix(cAlbedo, vec3(.03), frame); cGlow *= 1. - frame;
    cRough = .45;
  }
`;

// The street canyon: how much sky a wall sees over the opposite roofs, and the sun that comes back off lit walls.
// The survey's mean over the ground stands for blocks on about two fifths of it, across a 21 m street.
const LIGHT = (far) => /* glsl */ `
#ifdef FLY_IMAGE
#define CITY_SHADE vec4(.60, 1., 1.25, 5.5) // IMAGE brings sky and bounce in full strength: keep its hue, and only the sun off the wall across the street on top
#else
#define CITY_SHADE vec4(.34, 1.1, 1.75, 14.)
#endif
{
  float foot = mix(max(0., vCityM.x), .55 * cRoofs + 3., smoothstep(.25, 1.1, cStoreys));
  float over = max(0., cRoofs - foot), sky = cWall ? 1. - over / sqrt(over * over + 441.) : 1.;
  vec3 pigment = max(material.diffuseColor, vec3(.003)), sent = reflectedLight.indirectDiffuse / pigment;
  float much = dot(sent, vec3(.2126, .7152, .0722));
  float turned = cWall ? .5 - .5 * dot(cNw.xz, uCinemaSun.xz) / max(.05, length(uCinemaSun.xz)) : 0.;
  vec3 lamp = mix(sent, much * mix(vec3(1.), sent / max(much, 1e-5), CITY_SHADE.x) * mix(CITY_SHADE.y, CITY_SHADE.z, turned * turned), cDay) * mix(.34, 1., sky);
  // LIGHT looks at the real street (light/field.js) as far as it reaches; beyond, this guess stands for it.
  float placed = flyPlaced(-vViewPosition);
  lamp = mix(lamp, sent, placed);
  float line = cRoofs - 21. * uCinemaKey.y / max(.12, length(uCinemaKey.xz));
  float reached = mix(.40, 1., smoothstep(-.8 * cRoofs - 10., .1 * cRoofs + 4., foot - line));
  vec3 bounce = uCinemaKeyColor * vec3(1.05, 1., .91) * uCinemaAir.w * (.014 * max(uCinemaKey.y, 0.) + .011 * length(uCinemaKey.xz));
  lamp += (1. - placed) * bounce * cDay * (cWall ? reached * mix(.25, CITY_SHADE.w, turned * turned * turned) : .3);
  lamp = mix(lamp, vec3(dot(lamp, vec3(.2126, .7152, .0722))), .42 * cZinc) * (1. + .36 * cZinc * cDay); // old zinc and slate throw the sky back, grey, from every side
  reflectedLight.indirectDiffuse = pigment * lamp * mix(.45, 1., cAo);
  // The sheen of stone, of zinc and of wet roofs is the sky they lean toward, from the sky's own table: three's look into the environment map costs the compiler as much as all roofs.
  vec3 eye = normalize(cityWorld(vViewPosition)); float edge = max(0., dot(eye, cNw));
  reflectedLight.indirectSpecular = skyRadiance(2. * edge * cNw - eye, cRough) * ((.045 + .6 * (1. - cRough) * pow(1. - edge, 5.)) * mix(.25, 1., sky) * cAo * (1. - cGlass));
  reflectedLight.directDiffuse *= cSunlit * mix(1., cAo, .35);
  reflectedLight.directSpecular *= cSunlit * (1. - cGlass);
#ifdef CITY_THROWN
  reflectedLight.directDiffuse += pigment * cThrown * (mix(.6, 1., cAo) * (1. - .7 * flySunLit)); // second-sun.js: in full sun one hardly sees it
#endif
  if (cWall) {
${far ? `    // Past the detailed ring nothing casts a shadow: the sun clears the opposite roofs at this height, for a street at this angle.
    float reach = 24. * uCinemaKey.y / max(.12, length(uCinemaKey.xz));
    reflectedLight.directDiffuse *= mix(.18, 1., smoothstep(-.35 * cRoofs - 3., .35 * cRoofs + 3., foot - cRoofs + reach + 6.));` : ''}
    reflectedLight.directDiffuse *= mix(1., mix(1., 1.16 + .16 * uCinemaLight.z, sky), cDay) * mix(vec3(1.), vec3(1.07, 1., .88), uCinemaLight.z);
    reflectedLight.indirectDiffuse *= 1. - .22 * uCinemaLight.z * cDay;
  }
}
`;
// What a pane mirrors and what glows is no sunlight: counted as such (fly_image, the scene's alpha), a cloud's shadow put out the whole tower.
const FINISH = 'outgoingLight += cRefl * cMirror + cGlow;\nreflectedLight.indirectDiffuse += cRefl * cMirror + cGlow;\n';

// LIGHT mirrors the town in flat roofs too, while they are wet.
const WET_ROOF = WET_STREETS_ON ? wetFlag(`cSurface == ${KIND.roof} && cNw.y > .95`) : '';

function once(text, from, to) {
  if (text.split(from).length !== 2) throw new Error(`city material: anchor ${from.slice(0, 60)}`);
  return text.replace(from, () => to);
}

/**
 * distant          the far ring: bend, coverage by the near tiles and no cast shadows
 * instanceCoverage the far ring's boxes, one instance a building (sat-stand-in-material.js adds their vertex text)
 * fadeUniform      a fade twin's own uniform
 */
export function createCityMaterial({ distant = false, lighting = true, fadeUniform, instanceCoverage = false } = {}) {
  // Every wall of the generator faces outward; both sides cast, because walls between neighbours are left out.
  const material = new MeshStandardMaterial({ vertexColors: true, side: instanceCoverage ? DoubleSide : FrontSide, shadowSide: DoubleSide, roughness: 1, metalness: 0, envMapIntensity: 0.5 });
  if (distant) applyBendAnchorSatSkyline(material, fadeUniform);
  else applyBendAnchorSat(material, null, fadeUniform);
  const bend = material.onBeforeCompile, bendKey = material.customProgramCacheKey();
  const state = { uArchitectureNight: { value: 0 }, uArchitectureLighting: { value: lighting ? 1 : 0 }, uArchitectureDetail: { value: distant ? 0 : 1 } };
  if (distant) Object.assign(state, {
    uArchitectureTiles: { value: Array.from({ length: 24 }, () => new Vector4()) }, uArchitectureTileCount: { value: 0 },
    uArchitectureNearFade: { value: 0 }, uArchitectureTileK: { value: new Float32Array(24).fill(1) },
  });
  material.userData.architecture = { distant, uniforms: state }; // the engines write these
  material.onBeforeCompile = (shader, renderer) => {
    bend(shader, renderer);
    if (distant) applyArchitectureCoverage(shader, instanceCoverage);
    Object.assign(shader.uniforms, state, CITY_UNIFORMS, CITY_FIELD_UNIFORMS, CINEMA_UNIFORMS, SKY_UNIFORMS);
    let v = shader.vertexShader, f = shader.fragmentShader;
    v = once(v, '#include <common>', `#include <common>${VERTEX_DECL(instanceCoverage)}`);
    v = once(v, '#include <begin_vertex>', `#include <begin_vertex>${instanceCoverage ? VERTEX_BOX : VERTEX_OWN}`);
    v = once(v, '#include <fog_vertex>', '#include <fog_vertex>\nvCityM.y = wcMass(wAnchor.xz);');
    f = once(f, '#include <common>', `#include <common>\nuniform float uSkyWet;${FRAGMENT_DECL}${distant ? '' : ROOM_DECL}`);
    f = once(f, '#include <clipping_planes_fragment>', `${FRAGMENT_TOP}#include <clipping_planes_fragment>`);
    const surface = distant ? SURFACE : townInGlass(SURFACE), close = distant ? [] : [...(surface.includes('bool thrown') ? [['/* the second sun */', SECOND_SUN]] : []), ['/* rooms */', ROOMS], ['/* rooms at night */', ROOMS_LIT], ['/* signs */', SIGNS]];
    f = once(f, '#include <color_fragment>', close.reduce((text, [from, to]) => once(text, from, to), surface));
    f = once(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = cRough;');
    f = once(f, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (cShared) normal = cFlat;\nif (cCope > 0.) normal = normalize(mix(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz, cCope));');
    f = once(f, '#include <lights_fragment_maps>', '');
    f = once(f, '#include <aomap_fragment>', LIGHT(distant && !SUN_MAPS_ON)); // the sun maps know
    f = once(f, '#include <opaque_fragment>', `${FINISH}#include <opaque_fragment>${WET_ROOF}`);
    shader.vertexShader = v;
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => `finish-city-4|${distant ? 'far' : 'near'}${instanceCoverage ? '-box' : ''}|${bendKey}`;
  return hdrGuardSurface(material);
}
