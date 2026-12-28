import '../image/chunk.js';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { FOOT_GROUND_ON } from '../../finish-line.js';
import { CELL } from './glyphs.js';
import { FINE, SURF } from './hall-kit.js';
import { TILES, TOOLS, WALL_STUFF } from './house-shader.js';

/** Shops, schools, sheds and flats for house-material.js: faces written by halls.js, each with a surface drawn here. */
const NAMES = Object.entries(SURF).map(([k, v]) => `#define H_${k.toUpperCase()} ${v}.`).join('\n');
/** Metres from which small parts are left out. */
const NEAR_M = 700;

const VERTEX = /* glsl */ `
uniform vec4 uHomeTile[${TILES}]; uniform vec3 uHomeEye; uniform vec4 uHomeBand; uniform float uHomeK;
attribute vec2 aSite; attribute vec4 aFace, aSpan, aSkin, aPaint, aPaint2; attribute float aSlot;
${GROUND_GLSL}
varying vec4 vHlSpan, vHlSkin, vHlInk, vHlInk2; // place on the face, its length and height (m); surface, two numbers of it, seed; paint, glow; second paint, 1 while somebody is on foot here
vec3 hmRoot, hP, hN; float hmH, hmDist;
bool hlVertex(vec3 q) {
  hP = vec3(0.); hN = vec3(0., 1., 0.); hmRoot = vec3(0.); hmH = 5.; hmDist = 1e9;
  vec4 T = uHomeTile[min(${TILES - 1}, int(aSlot * 255. + .5))]; if (T.w <= 0.) return false;
  vec2 p = T.xy + aSite * T.z; float flat_ = distance(p, uHomeEye.xz), y = wfHeight(p, flat_); if (y < -9e3) return false;
  float bend = distance(p, uBendCenter); hmDist = length(vec3((p.x - uHomeEye.x) / uHomeK, y - bend * bend * uBendK - uHomeEye.y, (p.y - uHomeEye.z) / uHomeK));
  if (aFace.w > .5 && hmDist > ${NEAR_M}.) return false;
  // The floor lies as high as the higher side of the ground under it.
  float e = aPaint2.w * 255. * .55 * uHomeK, up = max(max(wfHeight(p + vec2(e, 0.), flat_), wfHeight(p - vec2(e, 0.), flat_)), max(wfHeight(p + vec2(0., e), flat_), wfHeight(p - vec2(0., e), flat_)));
  y = mix(y, max(y, min(up, y + 2.4)), .8); vec3 at = q * ${(32767 / FINE).toFixed(3)}; at.y = at.y > 0. ? at.y * T.w : at.y;
  hP = vec3(at.x * uHomeK, at.y, at.z * uHomeK); hN = normalize(vec3(aFace.x / uHomeK, aFace.y, aFace.z / uHomeK)); hmRoot = vec3(p.x, y, p.y);
  return true;
}
void hmPass() { vHlSpan = aSpan * ${(32767 / FINE).toFixed(3)}; vHlSkin = floor(aSkin * 255. + .5); vHlInk = vec4(pow(aPaint.rgb, vec3(2.2)), aPaint.a); vHlInk2 = vec4(pow(aPaint2.rgb, vec3(2.2)), ${FOOT_GROUND_ON ? 'min(1., uWfGround.w)' : '0.'}); }`;

/**
 * Every surface only says what it wants: a wall stuff and its paint, a band over
 * it, one window, one door leaf, the light that falls on it. Those are drawn once
 * at the end, for a compiler copies a function into every place that calls it.
 */
const FRAGMENT = /* glsl */ `
${NAMES}
#include <fly_image>
varying vec4 vHlSpan, vHlSkin, vHlInk, vHlInk2;
uniform vec4 uHomeNight; uniform float uHallOpen; uniform sampler2D uLetters; // how dark it is, share of lit rooms, wet, seconds; share of shops that are open
float hSeed, hRough = .85, hGlass = 0., hCover = 2.; vec3 hLamp = vec3(0.); vec2 hN; // hCover: how much of a sample letters and wire fill
${TOOLS}
${WALL_STUFF}
float wKind = 3.; vec3 wPaint, wWash = vec3(0.); vec4 wBand = vec4(0.), wLeaf = vec4(0.); // stuff and paint of the wall, light on it; colour and cover of a band and of a leaf
vec2 gAt, gHalf, gStep; vec3 gLight = vec3(0.), gFrame = vec3(.74, .73, .70); float gId = 0.; bool gOn = false; // the window: place from its middle, half size, bars every so far
void hlGlass(vec2 at, vec2 half_, vec2 step_, float id, vec3 light) { gOn = true; gAt = at; gHalf = half_; gStep = step_; gId = id; gLight = light; }
void hlBand(vec3 c, float k) { wBand = mix(wBand, vec4(c, 1.), clamp(k, 0., 1.)); }
void hlLeaf(vec3 c, float k) { wLeaf = mix(wLeaf, vec4(c, 1.), clamp(k, 0., 1.)); }
/** Light of a lamp d metres away on the wall. */
void hlSconce(vec2 d, vec3 c, float reach) { wWash += c / (1. + dot(d, d) * reach); }
/** Every wall throws its own dice, by its length: or the same rooms would be lit on all sides of a house, and whole houses at once. */
vec3 hlRoom(float id, float share) { id += floor(vHlSpan.z * 10. + .25) * 7.7; return hh(id * 17.3 + hSeed * 311.) > share ? vec3(0.) : mix(vec3(1., .66, .34), vec3(.95, .90, .80), hh(id * 5.1 + hSeed * 53.)) * mix(.5, 1.3, hh(id * 31.7 + hSeed * 97.)); }

/** A row of shops: glass between piers, a band for names, a cornice. */
void hlShop(vec2 p, vec2 w, float style, float n, float L, float H, vec3 wall, vec3 second, float glow) {
  float bw = L / max(1., n), i = floor(p.x / bw), x = p.x - (i + .5) * bw, high = style > 2.5 ? min(H - 2.4, 5.4) : 3.05, r = hh(vec2(i, hSeed * 91.)), half_ = bw * .5 - mix(.45, .8, hh(hSeed * 13.));
  bool lower = p.y < high + .35, foot = style < .5 && p.y < .75; wKind = foot || (lower && style > 1.5 && style < 2.5) ? 2. : style > .5 && style < 1.5 ? 1. : 3.; wPaint = foot || (lower && style > 1.5 && style < 2.5) ? second : wall;
  hlBand(mix(second, vec3(.62, .59, .52), .75), hSpan(p.y - high - .38, .07, w.y) + hSpan(p.y - H + .22, .22, w.y));
  bool on = hh(vec2(i + 3., hSeed * 57.)) < uHallOpen; vec3 warm = mix(vec3(1., .82, .58), vec3(.92, .95, 1.), step(.55, r)); wWash += warm * .9 * glow * exp(-abs(p.y - high - .1) * 1.6) * step(high, p.y) * (on ? 1. : .3); // lamps over the names
  if (half_ < .6 || p.y > high + .2 || p.y < 0.) return; gFrame = r < .7 ? vec3(.055) : vec3(.42, .42, .40);
  float shelf = mix(.55 + .45 * step(.35, hh(floor(vec2(p.x / .7, p.y / .55)) + i)), .78, smoothstep(.1, .5, max(w.x, w.y))), dx = x - .6 * half_ * (r - .5);
  hlGlass(vec2(x, p.y - high * .5 - .22), vec2(half_, high * .5 - .26), vec2(half_ > 2.2 ? 1.5 : half_, 2.25), i, warm * (on ? 1. : .10) * glow * 2.6 * shelf);
  hlLeaf(gFrame, hRect(vec2(dx - .02, p.y - 1.08), vec2(.94, 1.1), w) * (1. - hRect(vec2(abs(dx - .02) - .47, p.y - 1.1), vec2(.36, .92), w)) * .9);
}
/** Windows of offices in storeys: single ones, or one band of glass. */
void hlOffice(vec2 p, vec2 w, float band, float n, float L, float H, vec3 wall, vec3 second, float glow) {
  float top = H - .5, hs = top / max(1., n), s = clamp(floor(p.y / hs), 0., n - 1.), v = p.y - s * hs; wKind = dot(wall, vec3(.33)) < .3 && wall.r > wall.b * 1.5 ? 1. : 3.;
  hlBand(second, hSpan(p.y - H + .3, .3, w.y) + hSpan(v - .12, .1, w.y) * step(.5, s) + step(p.y, .55) * .8); if (p.y < 0. || p.y > top || L < 2.4) return;
  float cols = band > .5 ? max(1., L / 3.) : max(1., floor((L - .8) / 3.1)), bw = L / cols, i = min(ceil(cols) - 1., floor(p.x / bw)), x = p.x - (i + .5) * bw; vec3 light = hlRoom(i + s * 31., .10 + .32 * uHallOpen) * glow;
  if (band > .5) { gFrame = vec3(.10, .105, .11); hlGlass(vec2(p.x - L * .5, v - hs * .52), vec2(L * .5 - .7, hs * .25), vec2(1.5, 9.), i + s * 31., light); return; }
  hlBand(second * .96, hRect(vec2(x, v - hs * .5 + .98), vec2(.86, .07), w)); hlGlass(vec2(x, v - hs * .5 - .05), vec2(.74, .92), vec2(.74, 1.25), i + s * 31., light);
}
void hlSchool(vec2 p, vec2 w, float style, float n, float L, float H, vec3 second, float glow) {
  float hs = (H - .6) / max(1., n), s = clamp(floor(p.y / hs), 0., n - 1.), v = p.y - s * hs; wKind = 1.; hlBand(second * .92, hSpan(v - .95, .16, w.y) + hSpan(p.y - H + .9, .3, w.y)); hlBand(vec3(.60, .58, .53), hSpan(p.y - H + .16, .16, w.y));
  if (p.y < 0. || p.y > H - .6 || L < 5.) return; float cols = max(1., floor(L / 8.)), bw = L / cols, i = min(cols - 1., floor(p.x / bw)), x = p.x - (i + .5) * bw; if (hh(vec2(i, hSeed * 191.)) > .84) return;
  gFrame = mix(vec3(.60, .60, .57), vec3(.10), style); hlGlass(vec2(x, v - 1.98), vec2(bw * .5 - 1.1, .92), vec2(1.35, .62), i + s * 31., hlRoom(i + s * 31., .16) * glow * 2.2);
}
/** Loading doors with their black collars; or the roller doors of garages and storage. */
void hlDoors(vec2 p, vec2 w, float dock, float n, float L, vec3 door, float glow) {
  float bw = L / max(1., n), i = floor(p.x / bw), x = p.x - (i + .5) * bw; wKind = 4.; if (p.y < 0.) return;
  if (dock > .5) { hlLeaf(vec3(.052), hRect(vec2(x, p.y - 2.75), vec2(1.75, 1.75), w)); hlLeaf(vec3(.62, .62, .59) * (1. - .22 * hLines(p.y, .53, .03, w.y)), hRect(vec2(x, p.y - 2.7), vec2(1.32, 1.5), w)); hlLeaf(vec3(.10), hRect(vec2(abs(x) - .95, p.y - .75), vec2(.13, .28), w)); vec2 q = vec2(x, p.y - 5.); hlSconce(q, vec3(1., .84, .62) * 2.4 * glow, .7); hLamp += vec3(1., .86, .66) * 6. * hRect(q, vec2(.16, .09), w) * uHomeNight.x; return; }
  hlLeaf(door * (1. - .28 * hLines(p.y, .28, .04, w.y)) * mix(.88, 1.08, hh(i + hSeed)), hRect(vec2(x, p.y - 1.1), vec2(bw * .5 - .34, 1.12), w)); if (mod(i, 4.) < .5) hlSconce(vec2(x - bw * .5, p.y - 2.35), vec3(1., .74, .46) * 3. * glow, 1.6);
}
/** Flats: windows and balconies in storeys. */
void hlFlats(vec2 p, vec2 w, float style, float n, float L, float H, vec3 wall, vec3 second, float glow) {
  float hs = H / max(1., n), s = clamp(floor(p.y / hs), 0., n - 1.), v = p.y - s * hs, brick = style > .5 ? 1. : 0.; bool low = s < brick || p.y < .4; wKind = low ? 1. : 0.; wPaint = low ? second : wall;
  hlBand(TRIM_WHITE, max(hSpan(p.y - H + .12, .12, w.y), hSpan(p.y - hs * brick, .10, w.y) * brick)); if (p.y < 0. || L < 4.) return;
  float wide = style > 1.5 ? 3.9 : L < 13. ? L * .5 : 7.4, cols = max(1., floor(L / wide + .3)), bw = L / cols, i = min(cols - 1., floor(p.x / bw)), x = p.x - (i + .5) * bw, id = i * 3. + s * 41., share = uHomeNight.y * 1.05; if (mod(i, 2.) > .5) x = -x;
  bool nook = style < 1.5 && bw > 6. && x < .6; vec2 at = nook ? vec2(x + bw * .22, v - 1.08) : vec2(style > 1.5 ? x : bw > 6. ? x - bw * .24 : x, v - 1.48), half_ = nook ? vec2(.92, 1.02) : style > 1.5 ? vec2(.95, .82) : vec2(min(.8, bw * .3), .74); id += nook ? 0. : 9.;
  if (nook) { wPaint *= mix(1., .42, hRect(vec2(at.x, v - 1.28), vec2(1.62, 1.24), w)); hlLeaf(vec3(.62, .61, .58), hRect(vec2(at.x, v - .55), vec2(1.62, .5), w) * (.25 + .75 * max(hLines(p.x, .13, .03, w.x), hSpan(v - 1.03, .04, w.y))) * .9); hlLeaf(vec3(.40, .39, .37), hRect(vec2(at.x, v - .03), vec2(1.7, .07), w)); }
  hlGlass(at, half_, vec2(half_.x, nook || style > 1.5 ? 9. : .74), id, hlRoom(id, share) * glow * 2.4);
}
/** Terraced houses: each unit its door, garage and windows. */
void hlRows(vec2 p, vec2 w, float side, float n, float L, float H, vec3 wall, vec3 second, float glow) {
  float hs = min(H, 2.95), s = floor(p.y / hs), v = p.y - s * hs, bw = side < .5 ? 3.4 : L / max(1., n), i = floor(p.x / bw), x = p.x - (i + .5) * bw, r = hh(vec2(i, hSeed * 71.)); bool low = s < .5 && side > .5 && r < .7; wKind = low ? 1. : 0.; wPaint = low ? second : side < .5 ? wall : wall * mix(.8, 1.12, hh(vec2(i, hSeed * 17.)));
  hlBand(TRIM_WHITE, max(hSpan(p.y - H + .1, .1, w.y), side < .5 ? 0. : hSpan(abs(x) - bw * .5 + .05, .06, w.x) * .8)); if (p.y < 0.) return; if (mod(i, 2.) > .5) x = -x; float id = i * 7. + s * 13. + side * 101.;
  if (side < .5) { if (hh(vec2(i, s + hSeed)) < .4) hlGlass(vec2(x, v - 1.5), vec2(.42, .62), vec2(.42, .62), id, hlRoom(id, uHomeNight.y) * glow * 2.4); return; }
  if (s < .5 && side < 1.5) { vec2 d = vec2(x + bw * .28, p.y - 1.05); hlLeaf(TRIM_WHITE, hRect(vec2(x - bw * .2, p.y - 1.14), vec2(1.42, 1.2), w) + hRect(d, vec2(.6, 1.15), w)); hlLeaf(TRIM_WHITE * .9 * (1. - .16 * hLines(p.y, .55, .03, w.y)), hRect(vec2(x - bw * .2, p.y - 1.1), vec2(1.3, 1.1), w)); hlLeaf(r < .3 ? vec3(.22, .04, .035) : r < .6 ? vec3(.05, .06, .09) : vec3(.05, .09, .06), hRect(d, vec2(.46, 1.02), w)); hlSconce(d - vec2(.8, .85), vec3(1., .64, .32) * 1.9 * glow, 2.4); return; }
  id += step(0., x); hlGlass(vec2(abs(x) - bw * .23, v - (s < .5 ? 1.2 : 1.45)), vec2(side > 1.5 && s < .5 ? .9 : .55, s < .5 ? 1. : .72), vec2(.55, .72), id, hlRoom(id, uHomeNight.y) * glow * 2.4);
}
void hlBarn(vec2 p, vec2 w, float metal, float L, vec3 wall) {
  wKind = metal > .5 ? 4. : 6.; if (p.y < 0.) return; if (metal < .5) hlBand(TRIM_WHITE, 1. - hSpan(p.x - L * .5, L * .5 - .14, w.x)); vec2 d = vec2(L > 24. ? mod(p.x, 12.) - 6. : p.x - L * .5, p.y - 1.75), e = vec2(metal > .5 ? 2.1 : 1.75, 1.75); float leaf = hRect(d, e, w), rim = 1. - hRect(d, e - .15, w);
  if (metal > .5) hlLeaf(wall * .72, leaf); hlLeaf(TRIM_WHITE * .95, leaf * max(rim, metal > .5 ? 0. : max(hSpan(d.x, .08, w.x), hSpan(abs(abs(d.x) - .8) - abs(d.y) * .48, .07, max(w.x, w.y)))));
}
vec3 hlDeck(vec2 p, vec2 w, float sky, vec3 c) {
  float dirt = hN.x * .6 + hN.y * .4; hRough = .74; c *= mix(.86, 1.05, dirt) * (1. - .13 * smoothstep(.66, .82, dirt)); // where water stood
  c *= 1. - .16 * max(hLines(p.y, 3.05, .09, w.y), .6 * hLines(p.x, 14.5, .09, w.x));
  if (sky > .5) { vec2 id = floor(p / vec2(12.2, 9.4)), q = mod(p, vec2(12.2, 9.4)) - vec2(6.1, 4.7); float s = hRect(q, vec2(1.25, .62), w), lit = hh(id + hSeed * 91.); c = mix(c * (1. - .45 * hRect(q, vec2(1.36, .73), w)), vec3(.66, .69, .70), s);
    hLamp += vec3(1., .74, .46) * step(.36, lit) * .17 * lit * s * uHomeNight.x * (uHallOpen > .5 ? 1. : .4); } // what the lamps far below send up through a dirty dome: faint, and dark over every third aisle
  return c;
}
vec3 hlSlope(float kind, vec2 p, vec2 w, vec3 c) {
  float px = max(w.x, w.y); c *= mix(.86, 1.14, hN.x * .6 + hN.y * .4); hRough = .92; if (kind == H_SEAM) { hRough = .42; return c * mix(1., mix(1.05, .68, hLines(p.x, .42, .035, w.x)), 1. - smoothstep(.12, .35, px)); }
  float row = floor(p.y / .145), tab = hh(vec2(floor(p.x / .33 + hh(row) * 3.), row)), step_ = smoothstep(.0, .16, fract(p.y / .145)); return c * mix(1., mix(.74, 1.26, tab) * mix(.72, 1.04, step_), 1. - smoothstep(.05, .16, px)) * mix(1., mix(.90, 1.10, hh(floor(p / vec2(.9, .58)))), 1. - smoothstep(.25, .7, px));
}
${FOOT_GROUND_ON ? /* glsl */ `vec4 hRound = vec4(0.); float hFence = 0., hFenceFull = 0.; // the normal of something round, view space (none: the face's own); how close by the fence is, what it fills of the sample then
// A pipe that lies in the fence. at: how far beside its middle the look meets the fence, look: the look across the pipe and out of the fence, R: its radius, w: how wide the sample is. Its normal, across and out, and how much of the sample it fills.
vec3 hlPipe(float at, vec2 look, float R, float w) {
  float l = max(length(look), 1e-4), D = at * look.y / l, t = clamp(D / R, -1., 1.), wide = max(w * abs(look.y) / l, 1e-5); return vec3(vec2(look.y, -look.x) / l * t - look / l * sqrt(1. - t * t), clamp((R - abs(D)) / wide + .5, 0., min(1., 2. * R / wide)));
}
// Rail, posts and wires of a wire fence as one sees them an arm's length away: a pipe of 42 mm, one of 60 every three metres, wire of 3.8 in a mesh of 51. p: place on it, H: its height, r: the look along it, up, out. The normal in the same axes, what they fill.
vec4 hlFence(vec2 p, float H, vec2 w, vec3 r) {
  vec4 best = vec4(0., 0., r.z > 0. ? -1. : 1., 0.); vec3 q;
  for (int i = 0; i < 2; i++) { vec2 a = vec2(.70711, i == 0 ? .70711 : -.70711), look = vec2(dot(r.xy, a), r.z); float s = dot(p, a), ws = .70711 * length(w); s -= .0508 * floor(s / .0508 + .5); q = hlPipe(s, look, .0019, ws); q.z = mix(q.z, min(1., .075 * length(look) / max(abs(r.z), .08)), smoothstep(.012, .04, ws)); if (q.z > best.w) best = vec4(a * q.x, q.y, q.z); }
  q = hlPipe(p.x - 3.05 * floor(p.x / 3.05 + .5), r.xz, .030, w.x); if (q.z > best.w) best = vec4(q.x, 0., q.y, q.z);
  q = hlPipe(p.y - H + .021 * min(length(r.yz) / max(abs(r.z), .05), 4.), r.yz, .021, w.y); if (q.z > .5 || q.z > best.w) best = vec4(0., q.x, q.y, max(q.z, best.w)); // its top is the top of the fence, from wherever one looks
  return best;
}
` : ''}/** Everything without a wall behind it. */
vec3 hlPlain(float s, vec2 p, vec2 w, float a, float L, float H, vec3 c, vec3 c2, float glow, float ink) {
  float px = max(w.x, w.y), dark = uHomeNight.x, on = step(hh(hSeed * 57.), uHallOpen);
  if (s == H_GLYPH) { float soft = clamp(w.x * ${CELL.w.toFixed(3)} * 3.6, .02, .45); hCover = smoothstep(.5 - soft, .5 + soft, ink + .03); hRough = .5; hLamp += (c * 1.5 + .05) * 2.6 * glow * dark * max(.12, step(hh(hSeed * 57. + 3.), max(uHallOpen, .35))); return c; }
  if (s == H_DECK) return hlDeck(p, w, a, c);
  if (s == H_SEAM || s == H_SHINGLE || s == H_TILE) return hlSlope(s, p, w, c);
  if (s == H_GRAVEL) { hRough = .95; return c * mix(.82, 1.12, hN.x) * mix(1., .8 + .4 * hh(floor(p * 9.)), 1. - smoothstep(.05, .2, px)); }
  if (s == H_MESH) {${FOOT_GROUND_ON ? `
    if (vHlInk2.a > .5 && w.y < .014) { // from close by, for whoever stands there
      vec3 P = -vViewPosition, d = normalize(P), N = normalize(cross(dFdx(P), dFdy(P))), up = normalize(viewMatrix[1].xyz), on = normalize(cross(up, N)); on *= dot(dFdx(P), on) * dFdx(p.x) + dot(dFdy(P), on) * dFdy(p.x) < 0. ? -1. : 1.;
      hFence = 1. - smoothstep(.007, .014, w.y); hRound = hlFence(p, H, w, vec3(dot(d, on), dot(d, up), dot(d, N))); hFenceFull = hRound.w; hRound.xyz = hFence > .5 ? normalize(on * hRound.x + up * hRound.y + N * hRound.z) : vec3(0.);
    }` : ''}
    float wire = max(hLines(p.x + p.y, .075, .008, px), hLines(p.x - p.y, .075, .008, px)); hCover = max(max(hLines(p.x, 3.05, .07, w.x), hSpan(p.y - H + .03, .03, w.y)), max(wire, .17));${FOOT_GROUND_ON ? ' hCover = mix(hCover, hFenceFull, hFence);' : ''} hRough = .5; return c; }
  if (s == H_BUS) { hRough = .4; float pane = hRect(vec2(mod(p.x, .73) - .365, p.y - 1.62), vec2(.30, .31), w) * step(.3, p.x) * step(p.x, L - .3); hGlass = pane * .8; return mix(mix(c, vec3(.03, .035, .04), pane), vec3(.045), max(hSpan(p.y - .62, .045, w.y), hSpan(p.y - 1.13, .045, w.y))); }
  if (s == H_UNIT) { hRough = .5; if (a > .5) return c * (1. - .45 * hLines(p.y, .12, .05, w.y) * hSpan(p.x - L * .5, L * .36, w.x)); vec2 q = vec2(p.x - L * .5, p.y - H * .5); if (L > 2.6) q.x = abs(q.x) - L * .24; float r = length(q); return mix(c, vec3(.075) + .10 * hLines(r, .12, .03, px), clamp(.5 - (r - .42) / max(px, .02), 0., 1.)); }
  if (s == H_LIT) { hRough = .5; if (a > 1.5) { vec2 q = abs(fract(p / vec2(3.7, 3.2)) - .5) * vec2(3.7, 3.2); hLamp += vec3(.98, .97, .92) * (13. * hRect(q, vec2(.42), w) + c * 2.1) * dark; } else if (a > .5) { vec2 q = mod(p, 3.) - 1.5; float r2 = dot(q, q); hLamp += (vec3(1., .84, .62) * 7. * step(r2, .02) + c * vec3(1., .82, .58) * .9 / (1. + r2)) * glow * 2.4 * dark * max(.5, on); } else hLamp += (c * 1.3 + .02) * 2.4 * glow * dark * max(.5, on); return c; }
  if (s == H_AWNING) { hRough = .9; if (a > 1.5) return p.x < .8 && p.y > .55 ? vec3(.03, .045, .16) : mix(c2, c, step(.5, fract(p.y * 5.417))); c = mix(c, c2, a > .5 ? hLines(p.x, .62, .31, w.x) : 0.); hLamp += c * vec3(1., .8, .55) * .10 * dark; return c * (1. - .2 * hLines(p.x, 1.24, .05, w.x)) * mix(.82, 1., smoothstep(.1, .25, p.y)); }
  hRough = .55; return c * mix(.94, 1.04, hN.y);
}

vec3 hSurface() {
  vec2 p = vHlSpan.xy, sheet = p / vec2(${CELL.cols}., ${CELL.rows}.), w = max(vec2(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y)))), 1e-4); float ink = textureGrad(uLetters, sheet, dFdx(sheet), dFdy(sheet)).r;
  float s = floor(vHlSkin.x + .5), a = floor(vHlSkin.y + .5), b = floor(vHlSkin.z + .5), L = vHlSpan.z, H = vHlSpan.w, px = max(w.x, w.y), glow = vHlInk.a; hSeed = floor(vHlSkin.w + .5) / 256.; vec3 c = vHlInk.rgb, c2 = vHlInk2.rgb; wPaint = c;
  if (s == H_SHOP) hlShop(p, w, a, b, L, H, c, c2, glow); else if (s == H_OFFICE) hlOffice(p, w, a, b, L, H, c, c2, glow * 2.4); else if (s == H_SCHOOL) hlSchool(p, w, a, b, L, H, c2, glow); else if (s == H_FLATS) hlFlats(p, w, a, b, L, H, c, c2, glow); else if (s == H_ROWS) hlRows(p, w, a, b, L, H, c, c2, glow);
  else if (s == H_DOCK || s == H_STORE) hlDoors(p, w, s == H_DOCK ? 1. : 0., b, L, c2, glow); else if (s == H_BARN) hlBarn(p, w, a, L, c);
  else if (s == H_GLASS) { wPaint = c2; gFrame = vec3(.08); float i = floor(p.x / 3.); hlGlass(vec2(p.x - L * .5, p.y - 2.1), vec2(L * .5 - .15, 1.95), vec2(1.5, 1.3), i, hlRoom(i, .2 + .5 * uHallOpen) * glow * 2.4); }
  else if (s == H_WALL) { wKind = min(a, 7.);
    if (a > 7.5) wPaint *= 1. - .22 * hLines(p.y, .76, .05, w.y); else if (a > 6.5) { hlBand(c2, max(step(p.y, 1.1) * .85, hSpan(p.y - H + 1.05, .3, w.y))); hlLeaf(c * .72, max(hLines(p.x, 7.4, .06, w.x), hSpan(p.y - H * .52, .03, w.y)) * .8); } // staves of a silo; concrete panels, a darker foot, a band of colour
    else if (b > 1.5 && b < 3. && L > 5. && p.y > 0.) { float i = floor(p.x / 9.), x = mod(p.x, 9.) - 3.; hlLeaf(vec3(.16, .165, .17), hRect(vec2(x, p.y - 1.06), vec2(.5, 1.06), w)); vec2 q = vec2(x, p.y - 2.5); if (hh(i + hSeed) < .6) { hlSconce(q, vec3(1., .78, .5) * .9, 1.1); hLamp += vec3(1., .8, .5) * 5. * hRect(q, vec2(.12, .07), w) * uHomeNight.x; } hlBand(c2, hSpan(p.y - H + .5, .12, w.y)); } }
  else { bool slope = s == H_SEAM || s == H_SHINGLE || s == H_TILE; vec4 at = slope ? vec4(vec2(p.x * .35, p.y * .12) + hSeed * 31., p * .9 + hSeed * 13.) : vec4(p * .11 + hSeed * 31., p * (s == H_DECK ? .5 : 1.7) + hSeed * 7.); hN = vec2(hn(at.xy), hn(at.zw)); vec3 plain = hlPlain(s, p, w, a, L, H, c, c2, glow, ink); if (hCover < flyDither()) discard; return plain; }
  // The wall itself, then what lies over it.
  if (p.y < 0.) { wKind = 3.; wPaint = vec3(.26, .255, .24); wBand.a = wLeaf.a = 0.; gOn = false; }
  vec4 at = stuffNoise(wKind, p); hN = vec2(hn(at.xy), hn(at.zw)); vec3 col = hWallStuff(wKind, wPaint, p, px, TRIM_WHITE); col = mix(col, wBand.rgb, wBand.a);
  if (gOn) {
    float all = hRect(gAt, gHalf + .07, w), glass = hRect(gAt, gHalf, w) * (1. - max(hLines(gAt.x + gHalf.x, gStep.x, .06, w.x), hLines(gAt.y + gHalf.y, gStep.y, .06, w.y))); col = mix(col, gFrame, all); // a blind behind some
    col = mix(col, mix(vec3(.020, .024, .028), vec3(.10, .095, .085), smoothstep(.62, .78, hh(gId * 7.7 + hSeed * 71.)) * .8), glass); glass *= 1. - wLeaf.a; hGlass = max(hGlass, glass); hLamp += gLight * glass * uHomeNight.x;
  }
  col = mix(col, wLeaf.rgb, wLeaf.a); hLamp += col * wWash * uHomeNight.x; return col;
}`;

export const HALLS = { key: FOOT_GROUND_ON ? 'homes-halls-3' : 'homes-halls-2', ...(FOOT_GROUND_ON && { normal: '(dot(hRound.xyz, hRound.xyz) > .1 ? hRound.xyz : normalize(vHmN))' }), vertex: VERTEX, call: 'hlVertex(position)', fragment: FRAGMENT, noise: '.6 * hN.x + .4 * hN.y', own: 'hSeed' };
