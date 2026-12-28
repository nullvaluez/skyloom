import { ShaderChunk } from 'three';
import '../../image/chunk.js';
import { GROUND } from '../../land/kit-format.js';
import { LAND_DECL } from '../../land/ground-shader.js';
import { NATURE_PHOTO_DECL } from '../../nature/ground-shader.js';
import { wetFlag } from '../../light/wet-flag.js';
import { RIME, SEASON_GLSL } from '../../nature/season.js';
import { KERB, LIFT, LIFT_GLSL, TURF } from './lift.js';
import { SLABS, TURN } from './field-shader.js';
import { FOOT_NOISE, MIXED, PHASE, SHAPE_GLSL, STUFF, STUFF_SPAN, TURN as TURNED } from './grain.js';
import { FIELD_PX } from './near-canvas.js';
import { NEAR, NEAR_GLSL } from './near-uniforms.js';
import { TURF_LIGHT } from './turf-light.js';
import { WINDOW } from '../../land/canvas.js';

/**
 * The ground at one's feet. One sheet lies at the height of the tips of the grass, and for every pixel the look goes on into it until it
 * meets what lies there: turf, a slab 3 cm lower, the round edge and the face of a kerb, the gutter, a drive that goes down to the street.
 * Edges come from the fields beside the near pages (field-shader.js), so they are lines at any distance; colours from the pages; grain
 * from pictures baked of real pieces (art/finish/foot/ground/stuff.py). Metres, x east, y up, z south, true proportions; q: from the eye.
 */
export { FOOT_NOISE, PHASE, SHAPE_GLSL, STUFF, STUFF_SPAN };
const G = Object.entries(GROUND).map(([k, v]) => `#define G_${k.toUpperCase()} ${v}`).join('\n'), f = (v) => v.toFixed(4), list = (a) => a.flat().map((v) => v.toFixed(3)).join(', ');

export const VERTEX = /* glsl */ `
${LIFT_GLSL}
uniform vec4 uFootAt; uniform float uFootEye; // the eye's height in the scene
varying vec2 vFootQ, vFootFlat; varying float vFootDown, vFootFall, vFootTop; flat varying vec3 vFootClip;`;
/** In place of the terrain's own last lines: the same corners, higher. */
export const PLACE = /* glsl */ `
vFootFlat = wPos.xz; vFootQ = (wPos.xz - uFootAt.xy) / uFootAt.z;
{ float up = footLift(wPos.xz); vFootFall = up / ${f(LIFT)}; vFootTop = wPos.y + up; wPos.y += up + ${f(TURF)} * vFootFall; }
vFootDown = uFootEye - wPos.y; vFootClip = vec3(projectionMatrix[2][2], projectionMatrix[3][2], uFootAt.z);
vec4 mvPosition = viewMatrix * wPos;`;

const T = TURF_LIGHT, FRAGMENT = /* glsl */ `
${G}
#include <fly_image>
varying vec2 vFootQ, vFootFlat; varying float vFootDown, vFootFall, vFootTop; flat varying vec3 vFootClip;
${LAND_DECL}${NEAR_GLSL}${FOOT_NOISE}${SHAPE_GLSL}${SEASON_GLSL}${NATURE_PHOTO_DECL}
uniform sampler2DArray uFootTone, uFootForm; uniform vec4 uFootStuff[3]; // 1 / span, lowest and highest (m), is it here
uniform vec3 uFootKerb; uniform vec4 uFootRim; // where the sheet ends (m from, to), share of it that stands, blades as they are drawn (m)
uniform float uNatFrost;
#ifdef FLY_IMAGE
#define FOOT_SUN flyF.sunDir.xyz
#define FOOT_WET flyF.wet.y
#else
#define FOOT_SUN vec3(0., 1., 0.)
#define FOOT_WET 0.
#endif
#define TURF_ ${STUFF.turf}
#define TAR_ ${STUFF.asphalt}
#define STONE_ ${STUFF.concrete}
const vec3 FOOT_LUM = vec3(.2126, .7152, .0722); const mat2 FOOT_TURN = ${TURNED};
vec3 footCol, footN = vec3(0., 1., 0.), footStep = vec3(0.); float footRough = .9, footOpen = 1., footSun = 1., footLeaf = 0., footShady = 0., footLamp = 0.; bool footHard = false; // footStep: from the sheet to the place that is seen
/** A picture of a stuff, twice, once turned, so that nobody sees it repeat: mixed says which of the two lies here. */
vec4 footPick(sampler2DArray t, vec2 w, vec2 gx, vec2 gy, int s, float mixed) {
  float k = uFootStuff[s].x; vec4 a = mixed < 1. ? textureGrad(t, vec3(w * k, float(s)), gx * k, gy * k) : vec4(0.), b = mixed > 0. ? textureGrad(t, vec3(FOOT_TURN * w * k + .37, float(s)), FOOT_TURN * gx * k, FOOT_TURN * gy * k) : a; return mix(a, b, mixed);
}
/** Which way its surface leans there, x east, z south. */
vec2 footLean(vec2 w, vec2 gx, vec2 gy, int s, float mixed) {
  float k = uFootStuff[s].x; vec2 a = vec2(0.), b = a; const vec2 S = vec2(1., -1.); // north is up in the picture
  if (mixed < 1.) a = (textureGrad(uFootForm, vec3(w * k, float(s)), gx * k, gy * k).rg * 2. - 1.) * S;
  if (mixed > 0.) b = (textureGrad(uFootForm, vec3(FOOT_TURN * w * k + .37, float(s)), FOOT_TURN * gx * k, FOOT_TURN * gy * k).rg * 2. - 1.) * S * FOOT_TURN;
  return mix(a, b, mixed);
}
vec3 footTone(vec3 c) { return c * 4.6729; } // half an sRGB white is the paint itself
/** Colour of a page and what it is made of. Away from an edge by a texel and a half, or both sides run into each other. */
vec4 footPaint(vec2 q, vec2 gx, vec2 gy, int i, out vec4 reply) {
  vec3 uv = vec3(uFootWin[i].xy + q * uFootWin[i].z, float(i)); gx *= uFootWin[i].z; gy *= uFootWin[i].z;
  reply = textureGrad(uFootPaint, uv + vec3(0., 0., ${NEAR}.), gx, gy); reply.a = texelFetch(uFootPaint, ivec3(fract(uv.xy) * 2048., i + ${NEAR}), 0).a * 255.;
  return textureGrad(uFootPaint, uv, gx, gy);
}
/** A line w wide at distance d, no thinner than a pixel shows it. */
float footLine(float d, float w, float px) { return clamp((.5 * w - abs(d)) / px + .5, 0., 1.) * min(1., w / px + .15); }
/** What the turf's picture gives back of the sun (up: the sine of its height) and of the sky, against a flat lawn of the same paint (turf-light.js). */
const float FOOT_SUNS[${T.suns.length}] = float[](${list(T.suns)}), FOOT_LIT[${T.suns.length * T.lods}] = float[](${list(T.sun)}), FOOT_SKY[${T.lods}] = float[](${list(T.sky)}), FOOT_REACH[${T.reach.length}] = float[](${list(T.reach)});
vec2 footGives(float up, float lod) {
  int i = 0, j = min(int(lod), ${T.lods - 2}); for (int k = 1; k < ${T.suns.length - 1}; k++) if (up > FOOT_SUNS[k]) i = k; float l = clamp(lod - float(j), 0., 1.), t = clamp((up - FOOT_SUNS[i]) / (FOOT_SUNS[i + 1] - FOOT_SUNS[i]), 0., 1.); int a = i * ${T.lods} + j, b = a + ${T.lods};
  return vec2(mix(mix(FOOT_LIT[a], FOOT_LIT[a + 1], l), mix(FOOT_LIT[b], FOOT_LIT[b + 1], l), t), mix(FOOT_SKY[j], FOOT_SKY[j + 1], l));
}

// ---- what the look meets at q ----
vec2 fGx, fGy; vec4 fEdge; float fPx, fTurfy, fBlend, fFall, fGreen, fHigh, fDeep; int fSure;
vec4 footSees(vec2 q) { return fSure < 0 ? footEdges(q) : textureLod(uFootField, vec3(uFootWin[fSure].xy + q * uFootWin[fSure].z, float(fSure)), 0.); }
void footProbe(vec2 q) {
  fEdge = footSees(q); float low = footLow(fEdge); fGreen = footGreen(fEdge); vec2 w = q + uFootPhase;
  if (abs(fGreen) < .07) fGreen += .004 + (footNoise(w * 34.) * .6 + footNoise(w * 87.) * .4 - .5) * .038 * (1. - smoothstep(.004, .02, fPx)); // the grass hangs over what is paved
  fHigh = fGreen > 0. && fTurfy > 0. ? mix(.476, footPick(uFootTone, w, fGx, fGy, TURF_, fBlend).a, fTurfy) : .476;
  fDeep = (${f(TURF)} * (1. - fHigh * smoothstep(-.002, .016, fGreen)) + low) * fFall;
}

void footSurface() {
  vec2 q0 = vFootQ, gx = dFdx(q0), gy = dFdy(q0), w = q0 + uFootPhase; float far_ = length(vec3(q0, vFootDown)), across = max(min(length(gx), length(gy)), 1e-5), along = max(max(length(gx), length(gy)), 1e-5), px = sqrt(across * min(along, across * 8.));
  int level = footLevel(q0, .1); float rim = smoothstep(uFootRim.x, uFootRim.y, length(q0)), stands = uFootRim.z * (1. - rim); if (level < 0 || stands <= 0. || vFootFall < .02) discard; flyFadeIn(stands);
  // ---- the look goes on into the sheet: down as far as nothing can stand in its way, then a little of the last step back ----
  fGx = gx; fGy = gy; fPx = px; fFall = vFootFall; fTurfy = 1. - smoothstep(7., 13., far_); fSure = footLevel(q0, 1.3); fBlend = ${MIXED};
  vec2 S = q0 / max(vFootDown, .05) * (1. - smoothstep(55., 80., far_)), q = q0; float s = max(length(S), .05), least = max(.010, px), z = 0., was = 0., gapWas = 0.;
  for (int i = 0; i < 26; i++) {
    footProbe(q); float gap = fDeep - z; if (gap < .0008) { if (gap < 0. && i > 0) { z = mix(was, z, gapWas / (gapWas - gap)); q = q0 + S * z; footProbe(q); } break; }
    was = z; gapWas = gap; /* free: metres in which nothing stands up, to the face of the kerb or to the grass */ float free = fEdge.r > 0. ? fEdge.r - .016 : fGreen > 0. ? (fTurfy > 0. ? 0. : 9.) : fEdge.r > -.036 && footKerbed > .5 ? 0. : -fGreen - .006; z += max(min(gap, max(free, least) / s), .0006); q = q0 + S * z;
  }
  vec4 e = fEdge; float green = fGreen, high = fHigh, fall = fFall, r = e.r, kerbed = footKerbed, crossed = footCross, paved = footPaved; footStep = vec3(S.x * z, -z, S.y * z); w = q + uFootPhase;
  vec3 L = FOOT_SUN; vec2 Lh = L.xz / max(length(L.xz), 1e-3); float rise = max(L.y, .02) / max(length(L.xz), 1e-3); // rise: metres up a metre toward the sun
  // ---- which way things lie: only near an edge does one ask ----
  float texel = uFootWin[level].w, near_ = min(abs(green), min(abs(r), abs(paved))); vec2 slope = vec2(0.), way = vec2(0.), toRoad = vec2(0.), toDrive = vec2(0.);
  if (near_ < max(2.4 * texel, ${f(TURF)} / rise) || (r > -1.4 && r < .5 + ${f(KERB)} / rise)) {
    const float E = .024; const vec4 A = vec4(.004, 0., 0., .004), B = vec4(0., 0., .02, 0.); vec4 ex = footSees(q + vec2(E, 0.)), ez = footSees(q + vec2(0., E)); toRoad = vec2(ex.r - r, ez.r - r) / E; toDrive = vec2(ex.b - e.b, ez.b - e.b) / E;
    footLow(ex); float gx_ = footGreen(ex); footLow(ez); float gz_ = footGreen(ez); footLow(e); way = vec2(gx_, gz_); way = (way - footGreen(e)) / E;
    slope = (toRoad * (footLow(e + A) - footLow(e - A)) / .008 + toDrive * (footLow(e + B) - footLow(e - B)) / .04) * fall * (1. - smoothstep(.05, .2, px)); footLow(e); // the shape is known, only the way to its edge is asked of the field
  }
  bool road = r > 0., stone = !road && kerbed > .5 && r > -.155 && green <= 0., grass = !road && !stone && green > 0.;
  vec2 away = road ? toRoad : grass ? way : -way; float clear = road ? r : abs(green); vec2 at = q + away / max(length(away), .2) * max(0., 1.6 * texel - clear) * step(.2, length(away));
  if (!road && !grass && r > -1.6 * texel) at -= toRoad * (r + 1.6 * texel);
  bool mouth = !road && !grass && kerbed > .5 && e.b < 1.6 * texel && e.g < 1.6 * texel && paved > 0.; if (mouth) at = q + toDrive / max(length(toDrive), .2) * (1.6 * texel - e.b); // the pages know a drive as a straight strip
  vec4 reply, page = footPaint(at, gx, gy, level, reply); if (level < ${NEAR - 1}) { vec2 b = abs(q0 - uFootRect[level].xy); float over = smoothstep(.86, 1., max(b.x, b.y) / uFootRect[level].z); if (over > 0.) { vec4 more, next = footPaint(at, gx, gy, level + 1, more); page = mix(page, next, over); reply.rg = mix(reply.rg, more.rg, over); } }
  int id = int(reply.a + .5); vec3 paint = page.rgb / max(page.a, .004); paint *= paint; footLamp = reply.r; float shade = reply.g;
  if (!road && !stone && !grass && paved < 0.) grass = true;
  if (grass && page.a > .5 && (id == G_ASPHALT || id == G_CONCRETE || id == G_PLAZA || id == G_YARD || id == G_COURT || id == G_TRACK || id == G_TIMBER)) grass = clear < 2. * texel && near_ < .5; // a car park, a square: the pages alone know of it
  if (reply.b > .5) discard; // water
  bool wild = page.a < .95 && !road && !stone && paved < 0.; if (wild) { // where nothing is painted the photograph knows what lies there, as the terrain reads it
    natPhoto(vFootFlat + footStep.xz * uFootAt.z, gx * uFootAt.z, gy * uFootAt.z); vec3 c = natPage.a > .3 ? natPage.rgb : vec3(.118, .124, .058); float y = max(.004, dot(c, FOOT_LUM)), leaf = smoothstep(.02, .26, (c.g - max(c.r * .93, c.b)) / y), least = mix(.085, .115, leaf);
    c *= .5 * (y + least + sqrt((y - least) * (y - least) + .0012)) / y; paint = mix(c, paint, smoothstep(.15, .85, page.a)); if (page.a < .3) { id = 0; grass = true; }
  }
  footHard = !grass;
  vec4 now = natSeason(vFootTop); float broad = footNoise(w * .55), mid = footNoise(w * 2.3 + 7.);
  if (grass) {
    float lod = clamp(log2(max(across, along * .125) * uFootStuff[TURF_].x * 1024.), 0., 6.); vec4 pick = footPick(uFootTone, w, gx, gy, TURF_, fBlend); vec3 tone = footTone(pick.rgb); vec2 lean = footLean(w, gx, gy, TURF_, fBlend);
    float y = dot(paint, FOOT_LUM), lush = smoothstep(.10, .34, (paint.g - max(paint.r, paint.b)) / max(y, .004)), rest = 1. - now.z; paint = mix(paint, y * vec3(1.26, 1.01, .57), .24 * rest); paint = mix(paint, y * vec3(1.16, 1.02, .70), .6 * lush * rest); // as the terrain has it (nature/ground-shader.js)
    paint *= mix(vec3(1.), mix(vec3(.80, .92, .74), vec3(1.20, 1.10, .98), mid * .6 + broad * .4), .75); paint = mix(paint, y * vec3(1.62, 1.24, .74), .30 * smoothstep(.62, .84, footNoise(w * 1.35 + 21.) * .6 + footNoise(w * 6.1) * .4)); // two greens, and where it has gone pale
    footCol = paint * tone; footRough = .72; footLeaf = 1.; footN = normalize(vec3(lean.x * ${f(T.lean)}, 1., lean.y * ${f(T.lean)}));
    // A blade is lit where no other stands between it and the sun; all of them together give back what the lawn far off gives.
    float hidden = -9.; if (lod < 5.5 && L.y > 0.) for (int i = 0; i < ${T.reach.length}; i++) { float t = FOOT_REACH[i] * ${f(T.tall)} / max(rise, .12); hidden = max(hidden, footPick(uFootTone, w + Lh * t, gx, gy, TURF_, fBlend).a - pick.a - t * rise / ${f(T.tall)}); }
    vec2 gives = footGives(max(L.y, .03), lod); footSun = (1. - ${f(1 - T.least)} * smoothstep(0., ${f(T.soft)}, hidden)) / gives.x; footOpen = (${f(T.open[0])} + ${f(T.open[1])} * pick.a) / gives.y * mix(1., .72, 1. - smoothstep(0., .05, green));
  } else {
    bool tar = !stone && (id == G_ASPHALT || (!road && id == G_COURT)); float pan = road && abs(e.a - r - .22) < .03 ? smoothstep(.424, .418, r) : 0.; if (pan > .5) tar = false;
    vec3 spot = vec3(uFootWin[level].xy + (mouth ? at : q) * uFootWin[level].z, float(${NEAR} + level)); vec4 on = textureLod(uFootField, spot, 0.); float tag = stone || pan > .5 ? 0. : texelFetch(uFootField, ivec3(ivec2(fract(spot.xy) * ${FIELD_PX * WINDOW}.), ${NEAR} + level), 0).a, turn = fract(tag) * ${f(Math.PI / TURN)}; int slab = int(tag);
    vec2 dir = stone || pan > .5 ? vec2(-toRoad.y, toRoad.x) / max(length(toRoad), .2) : vec2(cos(turn), sin(turn)), side = vec2(-dir.y, dir.x); if (dot(dir, dir) < .5) { dir = vec2(1., 0.); side = vec2(0., 1.); }
    if (stone || pan > .5) paint = uFootKerb * vec3(.985, 1., .93) * mix(.84, 1.10, mid) * mix(.92, 1.08, broad) * (pan > .5 ? .86 : 1.); else if (!tar) paint *= road ? vec3(1.015, 1., .98) : vec3(1.025, 1., .94);
    // Lengthwise and across, metres from the nearest joint: a street's are sawn and here and there filled with tar, those of walks and drives drawn with an iron that leaves a smooth band.
    float size = slab == 0 ? 9. : float[](${list(SLABS)})[slab - 1], a = 9., b = 9., line = 0., black = 0., dirt = 0., smoothed = 0., wob = footNoise(w * 21.) - .5 + 1.4 * (footNoise(w * 6.3) - .5);
    if (slab > 0 && !tar) {
      a = abs(asin(clamp(on.r, -1., 1.))) * size / 3.14159; b = on.b > 8. || (road && abs(on.b) < 1e-4) ? 9. : abs(on.b); float da = dot(w, dir), db = dot(w, side);
      float ta = road ? smoothstep(.54, .58, footNoise(vec2(da * .53, 3.5))) : 0., tb = road ? smoothstep(.50, .54, footNoise(vec2(db * .37, 9.5))) : 0., fine_ = road ? .010 : .009;
      line = max(footLine(a, fine_, px) * (1. - ta), footLine(b, fine_, px) * (1. - tb)); black = max(ta * footLine(a + wob * .010, .040, px), tb * footLine(b + wob * .010, .044, px)); dirt = max(exp(-a / .030), exp(-b / .030));
      smoothed = road ? 0. : 1. - smoothstep(.042, .052, min(min(a, b), min(-green, 9.)) + .003 * wob);
    }
    if (stone || pan > .5) { float t = dot(w, dir); line = max(line, .8 * footLine((fract(t / 3.05) - .5) * 3.05, .007, px)); } // a kerb is cast in lengths of ten feet
    if (pan < .5 && !stone && on.g < .3) { vec2 aside = vec2(footNoise(w * 7.) - .5, footNoise(w * 7. + 31.) - .5) * .05 + vec2(footNoise(w * 33.) - .5, footNoise(w * 33. + 17.) - .5) * .010; black = max(black, footLine(textureLod(uFootField, spot + vec3(aside * uFootWin[level].z, 0.), 0.).g, .071 + .014 * footNoise(w * 11.), px)); } // cracks, poured full
    if (!road && crossed > .5) line = max(line, .9 * footLine(r + .155, .012, px)); // where the drive meets the kerb that was let down for it
    if (road) dirt = max(dirt, .55 * smoothstep(.30, .02, r) * kerbed + (abs(e.a - r - .22) < .03 ? .9 * exp(-abs(r - .42) / .018) : 0.));
    vec4 grain; vec2 lean; float detail = 1. - smoothstep(.012, .05, px);
    if (tar) { grain = footPick(uFootTone, w, gx, gy, TAR_, fBlend); lean = footLean(w, gx, gy, TAR_, fBlend); } else {
      vec2 p = vec2(dot(w, side), dot(w, dir)), px_ = vec2(dot(gx, side), dot(gx, dir)), py_ = vec2(dot(gy, side), dot(gy, dir)); float k = uFootStuff[STONE_].x; // the broom was drawn across
      vec3 one = vec3(p * k, float(STONE_)), two = one + vec3(.37, .61, 0.); grain = mix(textureGrad(uFootTone, one, px_ * k, py_ * k), textureGrad(uFootTone, two, px_ * k, py_ * k), fBlend); lean = (mix(textureGrad(uFootForm, one, px_ * k, py_ * k).rg, textureGrad(uFootForm, two, px_ * k, py_ * k).rg, fBlend) * 2. - 1.) * vec2(1., -1.); lean = lean.x * side + lean.y * dir;
    }
    float worn = footNoise(w * .9 + 40.) * .5 + footNoise(w * 3.7) * .3 + footNoise(w * 13.) * .2;
    footCol = paint * mix(vec3(1.), footTone(grain.rgb), (tar ? .85 : 1. - .55 * smoothed) * detail); footRough = tar ? .90 : .84 - .10 * smoothed; lean *= tar ? 1. : 1.2 - .95 * smoothed; footN = normalize(vec3(lean.x, 1., lean.y));
    if (!tar) { footCol *= mix(.90, 1.07, smoothstep(.2, .8, worn)) * mix(1., 1.045, smoothed); footCol *= mix(vec3(1.), vec3(.82, .78, .70), .42 * smoothstep(.62, .9, footNoise(w * 1.7 + 90.) * .7 + footNoise(w * 7.) * .3)); }
    footCol *= 1. - .17 * dirt * (.6 + .8 * worn); footCol = mix(footCol, footCol * vec3(.82, .75, .64), .35 * dirt); footCol = mix(footCol, footCol * vec3(.30, .28, .25), line); footCol = mix(footCol, vec3(.030, .029, .028) * mix(.8, 1.5, footNoise(w * 60.)), black * .90); footRough = mix(footRough, .80, black); footOpen *= 1. - .45 * line;
    // Moss and earth at the foot and the back of a kerb, and the dark line under the hanging grass.
    if (stone) footCol = mix(footCol, vec3(.070, .066, .042), .55 * smoothstep(.10, .0, -green) * smoothstep(.35, .7, worn));
    if (!road) { float lip = max(0., -green); footOpen *= 1. - .45 * exp(-lip / .012); footCol = mix(footCol, footCol * vec3(.66, .60, .48), .55 * exp(-lip / .035) * smoothstep(.30, .62, worn)); }
    
    footN = normalize(footN + vec3(slope.x, 0., slope.y));
    // Shade: of the kerb on the street, and of the grass on the slab beside it.
    float toward = -dot(toRoad, Lh); if (road && kerbed > .5 && toward > .02) { float run = r / toward, up = run * rise; if (up < ${f(KERB)} * 1.1) { float edge = ${f(KERB)} - .02 - footLow(footSees(q + Lh * (run + .05))); footSun *= smoothstep(-.012, .012 + run * .012, up - edge * fall); } }
    if (!road && L.y > .01) { float into = max(dot(way, Lh), .05), run = -green / into, up = run * rise; footSun *= mix(1., smoothstep(.25, 1.05, up / ${f(TURF)} + (footNoise(w * 70.) - .5) * .5), step(.05, dot(way, Lh)) * (1. - smoothstep(.02, .06, px))); }
  }
  footCol *= shade;
  if (now.w > .02) { float lies = smoothstep(.02, .34, now.w * 1.3 - .3 + .26 * (broad - .5) + .16 * (mid - .5)); footCol = mix(footCol, vec3(.80, .815, .835) * (.97 + .06 * mid), lies * (grass ? .95 : road ? .0 : .2)); footSun = mix(footSun, 1., lies); }
  if (uNatFrost > .01 && grass) footCol = mix(footCol, ${RIME} * .82, uNatFrost * (.35 + .5 * high));
  if (FOOT_WET > .01 && !grass) { float pool = smoothstep(.45, .75, footNoise(w * .9 + 40.) * .6 + footNoise(w * 3.7) * .4); footCol *= mix(1., .58, FOOT_WET); footRough = mix(footRough, mix(.38, .09, pool), FOOT_WET); footN = normalize(mix(footN, vec3(0., 1., 0.), .7 * FOOT_WET * pool)); } else if (grass) footCol *= mix(1., .80, FOOT_WET);
  footCol = max(footCol, vec3(.002)); footLeaf *= 1. - rim; footShady = footLeaf * (1. - smoothstep(.02, .3, now.w));
}`;

function once(text, from, to) { if (text.split(from).length !== 2) throw new Error(`ground: anchor ${from}`); return text.replace(from, () => to); }
const EYE = 'vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );';
/** The game's light, asked at the place that is seen and not at the sheet above it. */
const LIGHTS = once(ShaderChunk.lights_fragment_begin, EYE, `${EYE}\ngeometryPosition += footShift;`);
const TRUE = 'normalize(mat3(viewMatrix) * (footN * vec3(1., 1. / length(viewMatrix[1].xyz), 1.)))';

export function dressSheet(shader) {
  let v = once(shader.vertexShader, '#include <common>', `#include <common>\n${VERTEX}`); shader.vertexShader = once(v, 'vec4 mvPosition = viewMatrix * wPos;', PLACE);
  let g = once(shader.fragmentShader, '#include <common>', `#include <common>\n${FRAGMENT}`);
  g = once(g, '#include <color_fragment>', `footSurface(); diffuseColor.rgb = footCol;
vec3 footShift = mat3(viewMatrix) * vec3(footStep.x * vFootClip.z, footStep.y, footStep.z * vFootClip.z);
{ float vz = footShift.z - vViewPosition.z, deep = (vFootClip.x * vz + vFootClip.y) / -vz;
#ifdef USE_REVERSED_DEPTH_BUFFER
gl_FragDepth = deep;
#else
gl_FragDepth = deep * .5 + .5;
#endif
}`);
  g = once(g, '#include <roughnessmap_fragment>', 'float roughnessFactor = footRough;');
  g = once(g, '#include <normal_fragment_begin>', `float faceDirection = 1.; vec3 normal = ${TRUE}, nonPerturbedNormal = normal;`); g = once(g, '#include <normal_fragment_maps>', '');
  g = once(g, '#include <lights_fragment_begin>', LIGHTS);
  g = once(g, '#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
reflectedLight.directDiffuse += RECIPROCAL_PI * directLight.color * diffuseColor.rgb * vec3(1.15, 1.22, .52) * (.36 * footLeaf * pow(max(-dot(geometryViewDir, directLight.direction), 0.), 4.)); // against the sun the light comes through the blades
#endif
reflectedLight.directDiffuse *= footSun; reflectedLight.directSpecular *= footSun * mix(1., .3, footLeaf); reflectedLight.indirectDiffuse *= footOpen * mix(vec3(1.), vec3(1.16, 1.02, .60), footShady); /* the light of the sky goes from blade to blade before it comes out again, and is no longer blue */ reflectedLight.indirectSpecular *= footOpen * mix(1., .35, footLeaf);`);
  shader.fragmentShader = once(g, '#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * uLandLamp * (4. * footLamp * footLamp * lampWave(vFootFlat));\n#include <opaque_fragment>${wetFlag('footHard')}`);
  return shader;
}
