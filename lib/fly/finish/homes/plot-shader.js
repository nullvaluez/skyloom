import { DataTexture, Vector4 } from 'three';
import { FINISH_NUMBERS_CFG, FINISH_NUMBERS_ON } from '../../finish-line.js';
import { KITCHEN } from '../land/canvas-shaders.js';
import { PAINT_GLSL } from '../land/vehicle-models.js';
import { EDGE_STEPS } from './paving-kinds.js';
import { PLOT } from './plot-kinds.js';

/**
 * Paints what lies flat round homes into a page of LAND's canvas, 16 samples a
 * texel. Colours come from the photograph of the place, brought to what such
 * ground reflects: winter lawn .12 to .2, old asphalt .12, fresh .07, concrete
 * .27 to .36. Nothing here lies under .05: at a low sun it would be a hole.
 */
const { HEAD, NOISE, PAINT, STRIP_VERTEX } = KITCHEN, none = new DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true;
/** A tile without a golf course, or without a car park. */
export const NOTHING = none;
/** The tile whose page is being painted: paint-pages.js sets them. uYardMean.w: how much the grass grows, 0 in winter to 1. */
export const YARD_UNIFORMS = { uYardOpen: { value: none }, uYardTone: { value: none }, uYardMean: { value: new Vector4(0.35, 0.37, 0.28, 0) }, uYardGolf: { value: none }, uYardEdge: { value: none }, uYardTar: { value: none } };

/** With the true homes lawns are as light as on the photograph, and green: a paint of .19 lies at 68 (Lab) in the sun of the game, .13 at 52, .10 at 43, and lawns beside a street of 79 lie at 40 to 51. */
const GREEN = FINISH_NUMBERS_ON && FINISH_NUMBERS_CFG.homes ? [0.125, 1.08, 0.2, 0.3] : [0.145, 1.12, 0.55, 0.62];
const COMMON = /* glsl */ `${HEAD}${NOISE}${PAINT}
uniform sampler2D uYardOpen, uYardTone, uYardGolf, uYardEdge, uYardTar; uniform vec4 uYardMean;
const vec3 LUMA = vec3(.2126, .7152, .0722);
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 five(int v) { return lin(vec3(v >> 10 & 31, v >> 5 & 31, v & 31) / 31.); }
float bayer(ivec2 p) { int x = p.x & 3, y = p.y & 3, k = x ^ y; return (float((k & 1) << 3 | (y & 1) << 2 | (k & 2) | (y & 2) >> 1) + .5) / 16.; }
/** A line of width w at 0, no thinner than a sample shows it. */
float thin(float d, float w) { float r = max(w, uPage.w * .7); return (1. - smoothstep(r * .5, r * .5 + uPage.w * .7, abs(d))) * min(1., w / r); }
/** Grass of colour c: drier and greener by the yard, leaves where trees stand over it. */
vec3 turf(vec3 c, vec2 u, float trees) { // GREEN: how light and how colourful grass is that the photograph shows at .1, how dry it gets, how brown under trees
  const vec4 GREEN = vec4(${GREEN.map((v) => v.toFixed(3)).join(', ')});
  float y = dot(c, LUMA), wide = grain3(u, 6), mid = grain3(u, 8), fine = grain(u, 11);
  c = mix(vec3(y), c, GREEN.y) * (GREEN.x * pow(max(y, .01) / .096, .6) / max(y, .01)); y = dot(c, LUMA); // what a photograph shows between .05 and .2 lies closer together on the ground
  c = mix(c, y * vec3(1.62, 1.26, .62), smoothstep(.52, .82, wide * .5 + mid * .5) * GREEN.z);
  c = mix(c, vec3(.150, .112, .070), smoothstep(.40, .78, mid) * trees * GREEN.w);
  return c * mix(.86, 1.14, mid) * mix(.88, 1.12, fine);
}`;

/** Car parks and yards, and lawn between the homes wherever the photograph shows nothing built. */
export const YARD = {
  vertexShader: `${HEAD}in vec3 position; out vec2 vU; void main() { vU = uPage.xy + (position.xy * .5 + .5) * uPage.z; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `${COMMON}
in vec2 vU; out vec4 o;
/** A golf course: bunkers with a lip, greens, fairways mown both ways while the grass grows, seen from a kilometre at most; false where there is none of it. */
bool golf(vec2 at, out vec4 c) {
  float mown_ = uYardMean.w * (1. - smoothstep(.22, .6, uPage.w)); vec2 g = texture(uYardGolf, at).rg; float rag = (grain(vU, 9) - .5) * .10; if (max(g.r - .30, g.g - .22) < -.06) return false; float dither = bayer(ivec2(gl_FragCoord.xy)) - .5, w = clamp(uPage.w * .12, .015, .3);
  if (g.r + rag * .5 > .46 + dither * w) { float lip = smoothstep(.46, .60, g.r); c = vec4(mix(vec3(.30, .26, .17), vec3(.62, .565, .46), lip) * mix(.93, 1.05, grain3(vU, 8)) * (1. - .07 * step(.5, fract((vU.x + vU.y) / uUnit * .4))), float(G_SAND) / 255.); return true; }
  if (g.g + rag > .74 + dither * w) { vec2 m = vU / uUnit; float cross_ = step(.5, fract(m.x / 2.6)); vec4 q = texture(uYardTone, at); c = vec4(mix(turf(lin(q.rgb), vU, 0.) * vec3(.80, 1.10, .72), vec3(.105, .168, .062), .35 + .65 * uYardMean.w) * mix(1., mix(.95, 1.05, cross_), mown_) * mix(.96, 1.04, grain3(vU, 8)), float(G_PITCH) / 255.); return true; }
  if (g.g + rag > .27 + dither * w) { vec4 q = texture(uYardTone, at); vec2 m = vU / uUnit; float s = dot(m, vec2(.62, .78)), t = dot(m, vec2(-.78, .62)); c = vec4(turf(lin(q.rgb), vU, 0.) * mix(vec3(.92, 1.03, .88), vec3(.82, 1.08, .76), uYardMean.w) * mix(1., mix(.96, 1.04, .5 * step(.5, fract(s / 13.)) + .5 * step(.5, fract(t / 13.))), mown_) * mix(1., .86, smoothstep(.62, .72, g.g)), float(G_PITCH) / 255.); return true; }
  return false;
}
/** The asphalt of a car park or a yard (paving.js): LAND's, as light as the photograph has it, laid in strips, with a kerb where it ends. */
bool paved(vec2 at, out vec4 c) {
  float d = (texture(uYardEdge, at).r * 255. - 128.) / ${EDGE_STEPS}., dither = (bayer(ivec2(gl_FragCoord.xy)) - .5) * uPage.w; if (d + dither < -.15) return false;
  if (d + dither < .15) { c = vec4(uKerb * mix(.90, 1.10, grain(vU, 9)), float(G_CONCRETE) / 255.); return true; }
  float light = texture(uYardTar, at).r; vec2 m = vU / uUnit; ivec2 strip = ivec2(floor(m / vec2(48., 6.5)));
  vec3 a = asphalt(m, vU, 7) * (.55 + 1.35 * (light > 0. ? light : .45)) * mix(.95, 1.05, rnd(strip.y, 3, 7));
  a = mix(a, vec3(.05), .45 * thin((fract(m.y / 6.5) - .5) * 6.5 + (grain(vU, 8) - .5) * .5, .06) * step(rnd(strip.x, strip.y, 5), .5) * clamp(.3 / uPage.w, 0., 1.)); // a seam filled with tar
  c = vec4(a * (1. - .10 * smoothstep(1.6, .15, d)), float(G_ASPHALT) / 255.); return true; // dirt gathers along the kerb
}
void main() {
  vec4 lot; if (paved(vU / TILE, lot)) { o = vec4(sqrt(max(lot.rgb, vec3(.035))), lot.a); return; }
  vec4 course; if (golf(vU / TILE, course)) { o = vec4(sqrt(course.rgb), course.a); return; }
  float open = texture(uYardOpen, vU / TILE).r + (grain(vU, 9) - .5) * .22;
  if (smoothstep(.36, .60, open) < bayer(ivec2(gl_FragCoord.xy))) discard;
  vec4 q = texture(uYardTone, vU / TILE);
  o = vec4(sqrt(turf(lin(q.rgb), vU, q.a)), float(G_LAWN) / 255.);
}`,
};

/** A home's own lot, mown: from the back fence to the kerb, in the colour of its own grass. */
export const LOTS = {
  vertexShader: STRIP_VERTEX('real'),
  fragmentShader: `${COMMON}
in vec2 vP; in vec2 vU; flat in vec3 vSize; flat in ivec4 vWhat; flat in vec2 vCaps; out vec4 o;
void main() {
  int seed = vWhat.y; float care = rnd(seed, 1, 3), edge = min(vSize.y - abs(vP.y), min(vP.x, vSize.x - vP.x));
  float open = texture(uYardOpen, vU / TILE).r + (grain(vU, 9) - .5) * .22;
  if (smoothstep(.36, .60, open) * smoothstep(-.15, .5, edge + (grain(vU, 10) - .5) * .8) < bayer(ivec2(gl_FragCoord.xy))) discard;
  vec4 q = texture(uYardTone, vU / TILE);
  vec3 c = vWhat.z > 0 ? mix(lin(q.rgb), five(vWhat.z), .75) : lin(q.rgb); c *= mix(.90, 1.10, rnd(seed, 5, 3));
  c = turf(c, vU, q.a * mix(1., .35, care));
  float along = rnd(seed, 2, 3) < .5 ? vP.x : vP.y, row = smoothstep(.40, .60, abs(fract(along / 2.1) - .5) * 2.);
  c *= mix(1., mix(.915, 1.085, row), care * clamp(1.6 - uPage.w * 2., 0., 1.)); // only where a page can show it
  o = vec4(sqrt(c), float(G_LAWN) / 255.);
}`,
};

/** Cracks filled with tar, some across, some along, none straight: metres to the nearest of either sort, and whether it is there. */
export const CRACKS = /* glsl */ `
vec4 crackAt(vec2 p, vec2 u, int seed, float often, float wide) {
  float n = floor(p.x / 9.), x = (fract(p.x / 9.) - .25 - .5 * rnd(int(n), seed, 31)) * 9. + (grain(u, 9) - .5) * 1.6 + (grain(u, 11) - .5) * .5, y = p.y - (rnd(seed, 34, 1) - .5) * wide + (grain(u, 8) - .5) * 1.8 + (grain(u, 10) - .5) * .5;
  return vec4(abs(x), step(rnd(int(n), seed, 32), often) * step(-wide * (.2 + rnd(int(n), seed, 35)), p.y), abs(y), step(rnd(int(floor(p.x / 17.)), seed, 33), often * .7));
}`;
const KINDS = Object.entries(PLOT).map(([k, v]) => `#define P_${k.toUpperCase()} ${v}`).join('\n');
/** Streets, pavements, drives and walks, in the order of PLOT. The playing fields among the strips have a program of their own: together they kept the first streets waiting eleven seconds. */
export const PLOTS = {
  vertexShader: STRIP_VERTEX('real'),
  fragmentShader: `${KINDS}
${COMMON}
in vec2 vP; in vec2 vU; flat in vec3 vSize; flat in ivec4 vWhat; flat in vec2 vCaps; out vec4 o;
/** How much of a line thinner than a hand a page shows: under 6 cm a texel the ground at one's feet draws it itself, sharp (../foot/ground/). */
float fineLines() { return smoothstep(.06, .11, uPage.w); }
/** Slabs of size.x by size.y metres: each its own tone, dark joints. */
float slabbed(vec2 p, vec2 size, int seed, float joint) {
  vec2 q = p / size, d = (fract(q) - .5) * size; ivec2 s = ivec2(floor(q));
  return (1. + (rnd(s.x, s.y, seed) - .5) * .15) * (1. - joint * fineLines() * max(thin(abs(d.x) - size.x * .5, .05), thin(abs(d.y) - size.y * .5, .05)));
}
${CRACKS}
float cracks(vec2 p, vec2 u, int seed, float often) {
  vec4 c = crackAt(p, u, seed, often, vSize.y); return max(c.y * thin(c.x, .07), c.w * thin(c.z, .07)) * clamp(.22 / uPage.w, 0., 1.) * fineLines();
}
${PAINT_GLSL}void main() {
  float beyond = max(-vP.x, vP.x - vSize.x); if (beyond > 0. && length(vec2(beyond, vP.y)) > vSize.y) discard;
  int kind = vWhat.x, seed = vWhat.y, id = G_CONCRETE; vec2 p = vec2(vP.x + float(vWhat.w) * .1, vP.y); vec3 tone = five(vWhat.z), c; float side = vSize.y - abs(p.y);
  if (kind >= P_TRACK) discard; // FIELDS paints those
  if (kind == P_STREET) {
    float y = dot(tone, LUMA), pale = smoothstep(.17, .30, y);
    c = mix(tone, vec3(y), .55) * vec3(.97, 1.01, .92) * (.62 + .035 / max(y, .05)) * mix(1., .84, pale) * mix(.90, 1.10, grain3(vU, 6)) * mix(.94, 1.06, grain3(vU, 10));
    c *= mix(1., slabbed(vec2(p.x, p.y + vSize.y), vec2(4.6, vSize.y), seed, .34), pale);
    if (pale < .9) { ivec2 cell = ivec2(floor(p / vec2(9., 3.4))); float pick = rnd(cell.x, cell.y, seed + 5); vec2 at = fract(p / vec2(9., 3.4)); c *= 1. - (1. - pale) * step(pick, .10) * step(.1, at.x) * step(at.x, .4 + .5 * pick * 10.) * step(.1, at.y) * step(at.y, .9) * .24; }
    c = mix(c, vec3(.052), cracks(p, vU, seed, .55) * mix(.80, .50, pale));
    float lane = abs(abs(p.y) - vSize.y * .46); c *= 1. + .05 * (1. - smoothstep(.2, .6, abs(lane - .75))) - .11 * (1. - smoothstep(.1, .7, lane)) * mix(.4, 1.3, grain(vU, 7)); // where wheels run, where oil drips
    c = mix(c, uKerb * mix(.72, .86, grain(vU, 9)) * (1. - .25 * thin(fract(p.x / 3.) * 3. - 1.5, .04)), (1. - smoothstep(.40, .46 + uPage.w, side)) * mix(.9, .35, pale)); // the gutter is concrete
    id = pale > .5 ? G_CONCRETE : G_ASPHALT;
  } else if (kind == P_LOT) { // bays of 2.7 m on both sides of the lane, most of them taken
    float y = dot(tone, LUMA), row = abs(p.y) - 2.8, bay = p.x / 2.7, n = floor(bay), way = sign(p.y); vec2 at = vec2((fract(bay) - .5) * 2.7, (row - 2.6) * way); float r = rnd(int(n), seed, way > 0. ? 21 : 22);
    c = mix(tone, vec3(y), .5) * (.60 + .035 / max(y, .05)) * mix(.88, 1.1, grain3(vU, 7)) * mix(.94, 1.06, grain(vU, 11)); c = mix(c, vec3(.052), cracks(p, vU, seed, .7) * .7);
    if (row > 0.) {
      c *= 1. - .16 * (1. - smoothstep(.2, .9, length(at * vec2(1., .55)))) * rnd(int(n), seed, 23); // oil
      c = mix(c, vec3(.52, .52, .49), thin(abs(at.x) - 1.35, .11) * .8);
      if (r < .66) { vec2 h = vec2(2.3, .93), q = vec2(h.x - at.y * (r < .4 ? 1. : -1.), at.x); vec4 car = carTop(q, h, fract(r * 13.7), uPage.w); c = mix(c, car.rgb, car.a); }
    }
    id = G_ASPHALT;
  } else if (kind == P_KERB) c = uKerb * mix(.92, 1.12, grain(vU, 9));
  else if (kind == P_WALK) c = mix(uWalk, vec3(.35, .338, .312), .7) * mix(.90, 1.08, rnd(seed, 1, 1)) * mix(.90, 1.08, grain3(vU, 7)) * slabbed(vec2(p.x, p.y + 40.), vec2(1.5, 80.), seed, .38);
  else if (kind == P_PATH) c = mix(uPath * 1.2, vec3(.32, .30, .27), rnd(seed, 4, 1)) * mix(.86, 1.1, grain3(vU, 8)) * slabbed(vec2(p.x, p.y + 40.), vec2(1.2, 80.), seed, .36);
  else if (kind == P_DRIVE) {
    float y = dot(tone, LUMA), pale = smoothstep(.13, .26, y); c = mix(tone * .64, tone * .56 + .02, 1. - pale) * mix(.90, 1.08, grain3(vU, 8));
    c *= mix(1., slabbed(p + vec2(0., 40.), vec2(3.1, 2.8), seed, .32), pale);
    c = mix(c, vec3(.052), cracks(p, vU, seed, .4) * .6);
    float spot = 1. - smoothstep(.3, 1.3, length(vec2(p.x - 3.6 - 1.5 * rnd(seed, 7, 1), abs(p.y) - vSize.y * .48))); c *= 1. - .20 * spot * rnd(seed, 8, 1); // where the car stands
    id = pale > .5 ? G_CONCRETE : G_ASPHALT;
  } else { vec4 q = texture(uYardTone, vU / TILE); c = turf(lin(q.rgb), vU, q.a * .3) * 1.10; id = G_LAWN; }
  o = vec4(sqrt(max(c, vec3(.035))), float(id) / 255.);
}`,
};

/** Playing fields and running tracks: the same strips once more. */
export const FIELDS = {
  vertexShader: STRIP_VERTEX('real'),
  fragmentShader: `${KINDS}
${COMMON}
in vec2 vP; in vec2 vU; flat in vec3 vSize; flat in ivec4 vWhat; flat in vec2 vCaps; out vec4 o;
/** Share of a sample on the positive side of an edge d metres away. */
float side_(float d) { return clamp(d / uPage.w + .5, 0., 1.); }
vec3 mown(float band) { vec4 q = texture(uYardTone, vU / TILE); return turf(lin(q.rgb), vU, q.a * .15) * vec3(.84, 1.10, .80) * mix(.90, 1.12, band); }
/** Playing fields: p along from the strip's start and across from its middle, metres. White is what the lines are. */
vec3 field(int kind, vec2 p, float L, float half_, int seed, vec3 team, out int id) {
  const vec3 LINE = vec3(.66, .67, .64); float white = 0.; vec3 c; vec2 m = vec2(p.x - L * .5, p.y); id = G_PITCH;
  if (kind == P_TRACK) {
    float k = L / 176.9, r = length(vec2(max(abs(m.x) - 42.2 * k, 0.), m.y)) / k; if (r > 46.5) discard; c = mown(step(.5, fract(p.x / 9.)));
    if (r > 36.2) { float x = (r - 36.5) / 1.22; c = ((seed & 3) == 0 ? vec3(.055, .085, .17) : (seed & 3) == 1 ? vec3(.075, .075, .08) : vec3(.27, .070, .048)) * mix(.88, 1.1, grain3(vU, 8)); white = thin((fract(x + .5) - .5) * 1.22, .06) * .75; id = G_TRACK; }
  } else if (kind == P_FOOTBALL) {
    float yard = L / 120., x = p.x / yard, own = step(abs(m.x), 50. * yard); bool cloth = (seed & 3) < 2; c = cloth ? vec3(.052, .125, .050) * mix(.90, 1.12, step(.5, fract(x / 10.))) : mown(step(.5, fract(x / 10.)));
    c = mix(c, team * .9 + .02, (1. - own) * (cloth ? .92 : .6)); c = mix(c, team, .8 * side_(5.2 - length(m)) * (cloth ? 1. : .5));
    white = max(own * thin((fract(x / 5. + .5) - .5) * 5. * yard, .12), max(thin(abs(m.x) - 60. * yard + .1, .22), thin(abs(m.y) - half_ + .12, .25)));
    white = max(white, own * thin(abs(m.y) - 8.13, .7) * thin((fract(x) - .5) * yard, .11) * clamp(1.4 - uPage.w * 2., 0., 1.));
    white = max(white, own * step(abs(abs(m.y) - 14.6), 1.) * step(abs(fract(x / 10. + .5) - .5) * 10. * yard, 1.5) * step(.35, abs(fract(x / 10. + .5) - .5) * 10.) * step(abs(m.x), 41. * yard) * .62); // the numbers
  } else if (kind == P_SOCCER) {
    float k = L / 100.; c = mown(step(.5, fract(p.x / (11. * k)))); vec2 e = vec2(L * .5 - abs(m.x), abs(m.y)); // from the goal line, from the middle
    white = max(max(thin(e.x - .1, .14), thin(e.y - half_ + .1, .14)), max(thin(m.x, .14), thin(length(m) - 9.15 * k, .14)));
    for (int i = 0; i < 2; i++) { vec2 q = i == 0 ? vec2(16.5, 20.16) * k : vec2(5.5, 9.16) * k; white = max(white, max(thin(e.x - q.x, .14) * step(e.y, q.y), thin(e.y - q.y, .14) * step(e.x, q.x))); } white *= .85; c = mix(c, vec3(.17, .125, .075), .55 * side_(3. - length(vec2(e.x - 1.5, e.y * .6)))); // worn before the goals
  } else if (kind == P_DIAMOND) {
    float base = float(seed) * .01, big = step(20., base), reach = L - 9., back = mix(8., 13.5, big); vec2 d = vec2(p.x - 9., p.y); float r = length(d), u = (d.x + d.y) * .70711, v = (d.x - d.y) * .70711, R = reach * (1. - .14 * abs(sin(2. * atan(d.y, d.x)))), least = min(u, v);
    if (!((least > -9. && r < R + .5) || r < back)) discard; float mound = base * .672;
    vec2 near = min(abs(vec2(u, v)), abs(vec2(u, v) - base)); float grass = big * side_(min(min(u, v), base - max(u, v)) - 1.6) * side_(length(near) - 3.9);
    float dirt = max(max(side_(base * 1.055 - length(d - vec2(mound, 0.))) * side_(least + 2.4) * (1. - grass), side_(2.74 - length(d - vec2(mound, 0.)))), max(side_(3.96 - r), big * side_(r - R + 4.6) * step(0., least)));
    c = mix(mown(big > .5 ? step(.5, fract(r / 11. + .25)) : step(.5, fract((u + v) / 13.))), vec3(.255, .150, .088) * mix(.86, 1.12, grain3(vU, 7)) * mix(.92, 1.08, grain(vU, 11)), dirt); if (dirt > .5) id = G_DIRT;
    white = max(max(thin(v, .12) * step(0., u), thin(u, .12) * step(0., v)) * side_(R - max(u, v)), 0.); { float b1 = max(abs(u - base), abs(v)), b2 = max(abs(u), abs(v - base)), b3 = max(abs(u - base), abs(v - base)); white = max(white, side_(.34 - min(min(b1, b2), min(b3, r)))); } white *= .9;
  } else if (kind == P_TENNIS) {
    float k = L < 30. ? (L - 6.) / 24.6 : 1.; vec2 q = abs(m) / k; int pick = seed & 7; vec3 inner = pick < 4 ? vec3(.050, .115, .27) : pick < 6 ? vec3(.055, .145, .085) : vec3(.13, .075, .20), outer = pick < 5 ? vec3(.055, .125, .080) : vec3(.20, .070, .050);
    float in_ = side_(min(11.885 - q.x, 5.485 - q.y) * k); c = mix(outer, inner, in_) * mix(.92, 1.06, grain3(vU, 8)); white = max(max(thin((q.x - 11.885) * k, .07) * step(q.y, 5.5), thin((q.y - 5.485) * k, .07) * step(q.x, 11.9)), max(max(thin((q.y - 4.115) * k, .06) * step(q.x, 11.9), thin((q.x - 6.40) * k, .06) * step(q.y, 4.12)), thin(q.y * k, .06) * step(q.x, 6.4))); id = G_COURT;
  } else if (kind == P_HOOPS) {
    float k = (L - 3.) / 28.65; vec2 q = abs(m) / k, e = vec2(14.325 - q.x, q.y); bool plain = (seed & 3) == 0; c = plain ? vec3(.15, .15, .148) : mix(vec3(.052, .11, .22), team, .5); c = mix(plain ? c * .9 : c * .55 + .03, c, side_(min(e.x, 7.62 - q.y))); if (!plain) c = mix(c, vec3(.27, .075, .05), side_(min(5.8 - e.x, 2.44 - q.y)) * step(0., e.x)); c *= mix(.9, 1.08, grain3(vU, 8));
    white = max(max(thin(e.x, .08) * step(q.y, 7.65), thin(q.y - 7.62, .08) * step(0., e.x)), max(max(thin(m.x, .08) * step(q.y, 7.62), thin(length(m) / k - 1.83, .08)), max(max(thin(e.x - 5.8, .08) * step(q.y, 2.44), thin(q.y - 2.44, .08) * step(abs(e.x - 2.9), 2.9)), thin(length(vec2(e.x - 1.575, q.y)) - 6.75, .08) * step(1.575, e.x)))); id = G_COURT;
  } else { c = vec3(.40, .335, .225) * mix(.88, 1.1, grain3(vU, 8)); white = thin(abs(m.x) - 9., .08) * step(abs(m.y), 4.5) + thin(abs(m.y) - 4.5, .08) * step(abs(m.x), 9.); id = G_SAND; }
  return mix(c, LINE, clamp(white, 0., 1.));
}
void main() {
  if (vWhat.x < P_TRACK || vP.x < 0. || vP.x > vSize.x) discard;
  int id; vec3 c = field(vWhat.x, vP, vSize.x, vSize.y, vWhat.y, five(vWhat.z), id); o = vec4(sqrt(max(c, vec3(.035))), float(id) / 255.);
}`,
};
