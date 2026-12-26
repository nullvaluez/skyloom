import { GROUND_GLSL } from '../../../wild/forest-ground.js';
import { TOOLS, WALL_STUFF } from '../house-shader.js';
import { COVER, FINE, OPEN, STUFF, SURF } from './kinds.js';

/** The towers of villages and what stands under them (mason.js), for house-material.js. Every surface is drawn here, in metres, each detail averaged over the pixel. */
const names = (prefix, table) => Object.entries(table).map(([k, v]) => `#define ${prefix}_${k.toUpperCase()} ${v}.`).join('\n'), M = (32767 / FINE).toFixed(3);
/** True metres: from here on what is marked `near` is left out. */
export const NEAR_M = 900;

const VERTEX = /* glsl */ `
uniform vec3 uHomeEye; uniform vec4 uHomeBand, uTowers; uniform float uHomeK; // uTowers: the store's base in the scene, its clock, the hour on the clocks
attribute vec4 aPlace, aFace, aSpan, aSkin, aPaint, aPaint2;
${GROUND_GLSL}
varying vec4 vTwSpan, vTwSkin, vTwInk, vTwInk2; // place on the face, its size; surface, two numbers of it, dice; paint, glow; second paint, floodlight
vec3 hmRoot, hP, hN; float hmH, hmDist;
bool twVertex(vec3 q) {
  hP = vec3(0.); hN = vec3(0., 1., 0.); hmRoot = vec3(0.); hmH = 12.; hmDist = 1e9; q *= ${M};
  vec2 p = uTowers.xy + aPlace.xy; float flat_ = distance(p, uHomeEye.xz); if (flat_ > uHomeBand.y * uHomeK * 1.03) return false; float y = wfHeight(p, flat_); if (y < -9e3) return false;
  float bend = distance(p, uBendCenter), born = clamp((uTowers.z - aPlace.z) / 1.4, 0., 1.); hmDist = length(vec3((p.x - uHomeEye.x) / uHomeK, y - bend * bend * uBendK - uHomeEye.y, (p.y - uHomeEye.z) / uHomeK));
  if (born <= 0. || aFace.w > .5 && hmDist > ${NEAR_M}.) return false;
  float e = abs(aPlace.w) * .55 * uHomeK, lies = 0.; if (aPlace.w < 0.) { float own = wfHeight(p + q.xz * uHomeK, flat_); lies = own < -9e3 ? 0. : own - y; } else if (hmDist < 3000.) y = mix(y, max(y, min(y + 2.6, max(max(wfHeight(p + vec2(e, 0.), flat_), wfHeight(p - vec2(e, 0.), flat_)), max(wfHeight(p + vec2(0., e), flat_), wfHeight(p - vec2(0., e), flat_))))), .8); // the floor lies as high as the higher side
  float up = 1. - smoothstep(-.05, 0., hmDist / uHomeBand.y - 1.); q.y = (q.y > 0. ? q.y * born * (2. - born) * up : q.y) + lies; // a ruin lies on the land: each corner of its walls on the ground under it
  hP = vec3(q.x * uHomeK, q.y, q.z * uHomeK); hN = normalize(vec3(aFace.x / uHomeK, aFace.y, aFace.z / uHomeK)); hmRoot = vec3(p.x, y, p.y);
  return true;
}
void hmPass() { vTwSpan = aSpan * ${M}; vTwSkin = floor(aSkin * 255. + .5); vTwInk = vec4(pow(aPaint.rgb, vec3(2.2)), aPaint.a); vTwInk2 = vec4(pow(aPaint2.rgb, vec3(2.2)), aPaint2.a); }`;

/** Walls and roofs of any stuff, for the houses of the world as well (../world/world-shader.js): twStuff() needs hSeed, hRough, hN, TOOLS and WALL_STUFF, twRoof() the first three. */
export const STUFF_GLSL = /* glsl */ `
${names('W', STUFF)}
/** What a wall is made of, those the homes do not know. */
vec3 twStuff(float kind, vec3 c, vec3 c2, vec2 p, float px) {
  float tone = .92 + .16 * hN.x, fine = 1. - smoothstep(.03, .1, px), mid = 1. - smoothstep(.1, .35, px); hRough = .9;
  if (kind == W_ASHLAR) { float row = floor(p.y / .42), x = p.x / .86 + .5 * mod(row, 2.), id = hh(vec2(floor(x), row)); return c * tone * mix(1., (.88 + .24 * id) * (1. - .30 * max(step(.965, fract(x)), step(.93, fract(p.y / .42)))), mid) * (.95 + .1 * hN.y); }
  if (kind == W_LOGS) { float f = fract(p.y / .26) * 2. - 1.; hRough = .82; return c * tone * mix(.88, mix(.5, 1.12, sqrt(max(0., 1. - f * f))) * (.92 + .16 * hh(floor(p.y / .26))), mid); }
  if (kind == W_SHINGLES) { float row = floor(p.y / .24), x = p.x / .17 + .5 * mod(row, 2.), id = hh(vec2(floor(x), row)); return c * tone * mix(1., mix(.72, 1.25, id) * mix(.62, 1.04, smoothstep(0., .25, fract(p.y / .24))), mid); }
  if (kind == W_MUD) { hRough = .97; return c * (.84 + .28 * hN.x) * (.94 + .12 * hN.y) * (1. - .16 * smoothstep(.62, .9, hh(floor(p.x * 3.)) ) * mid); }
  if (kind == W_BANDED) { vec3 b = mix(c, c2, smoothstep(-.06, .06, sin(p.y * 6.2832 / .92)) * (1. - smoothstep(.25, .7, px)) + .5 * smoothstep(.25, .7, px)); return b * tone * mix(1., .9 + .2 * hh(floor(p / vec2(.8, .46))), mid); }
  if (kind == W_TILES) { vec2 q = p / .62, i = floor(q), f = abs(fract(q) - .5); float star = step(max(f.x + f.y * .42, f.y + f.x * .42), .40), dot_ = step(length(f), .16); hRough = .38; return mix(c, mix(c2, c * 1.6, dot_), star * mix(.35, 1., mid)) * mix(1., .82 + .36 * hh(i), mid); }
  if (kind == W_FRAME) { // timbers over plaster: posts, rails, a brace beside each corner
    float beam = max(hLines(p.x + .09, 1.34, .19, px), hLines(p.y + .1, 1.3, .2, px)); vec2 q = vec2(mod(p.x, 5.36), mod(p.y, 2.6)); beam = max(beam, (hSpan(q.x - q.y * .52 - .1, .1, px) + hSpan(5.36 - q.x - q.y * .52 - .1, .1, px)) * step(q.y, 2.5));
    return mix(c * tone, c2 * (.85 + .3 * hN.y), clamp(beam, 0., 1.)); }
  return hWallStuff(kind, c, p, px, TRIM_WHITE);
}
`;
export const COVER_GLSL = /* glsl */ `
${names('C', COVER)}
vec3 twRoof(float kind, vec2 p, vec2 w, vec3 c) {
  float px = max(w.x, w.y), worn = hN.x * .6 + hN.y * .4, near = 1. - smoothstep(.05, .16, px), mid = 1. - smoothstep(.14, .4, px); c *= mix(.84, 1.16, worn); hRough = .9;
  if (kind == C_CLAY || kind == C_ASIAN || kind == C_GLAZED) { // half round tiles down the slope
    float wide = kind == C_CLAY ? .21 : .30, long_ = kind == C_CLAY ? .33 : .28, wave = .5 + .5 * sin(p.x * 6.2832 / wide); c *= mix(1., mix(.58, 1.18, wave) * mix(.76, 1.04, smoothstep(0., .22, fract(p.y / long_))), mid); c *= mix(1., mix(.82, 1.18, hh(vec2(floor(p.x / wide), floor(p.y / long_)))), near); hRough = kind == C_GLAZED ? .32 : kind == C_ASIAN ? .6 : .85; return c; }
  if (kind == C_SEAM || kind == C_COPPER || kind == C_LEAD) { float s = kind == C_LEAD ? .75 : .55; c *= mix(1., mix(1.05, .66, hLines(p.x, s, .05, w.x)), mid); if (kind == C_COPPER) { float run = hn(vec2(p.x * 1.6, p.y * .16) + hSeed * 9.); c = mix(c, vec3(.16, .11, .07), smoothstep(.66, .95, run) * .5); hRough = .7; } else hRough = kind == C_LEAD ? .55 : .42; return c; }
  if (kind == C_TIN) { hRough = .45; float rust = smoothstep(.52, .8, hn(p * vec2(.5, .22) + hSeed * 31.)); c = mix(c, vec3(.20, .085, .04), rust * .75); return c * mix(1., .78 + .4 * (.5 + .5 * sin(p.x * 6.2832 / .16)), near) * mix(1., .9, hLines(p.x, .9, .04, w.x)); }
  if (kind == C_THATCH) { hRough = .98; return c * (.8 + .4 * hh(floor(vec2(p.x * 9., p.y * 2.))) * near + .2 * (1. - near)) * (1. - .2 * hLines(p.y, 1.1, .06, w.y)); }
  float row = floor(p.y / (kind == C_SLATE ? .2 : .17)), x = p.x / (kind == C_SLATE ? .25 : .19) + .5 * mod(row, 2.), id = hh(vec2(floor(x), row)); hRough = kind == C_SLATE ? .52 : .88;
  return c * mix(1., mix(.74, 1.26, id) * mix(.70, 1.05, smoothstep(0., .18, fract(p.y / (kind == C_SLATE ? .2 : .17)))), near) * mix(1., .9 + .2 * hh(floor(p / vec2(.9, .6))), mid);
}
`;

const FRAGMENT = /* glsl */ `
${names('T', SURF)}
${names('O', OPEN)}
varying vec4 vTwSpan, vTwSkin, vTwInk, vTwInk2;
uniform vec4 uHomeNight, uTowers; // how dark it is, share of lit rooms, wet, seconds
float hSeed, hRough = .85, hGlass = 0., hMetal = 0.; vec3 hLamp = vec3(0.); vec2 hN;
${TOOLS}
${WALL_STUFF}
${STUFF_GLSL}
/** An opening: place from the middle of its sill, half its width, how high its sides go, how pointed its head is (0 round, 1 pointed, -1 flat); in it glass 0, slats 1, a door 2, dark 3, lattice 4. */
vec2 oAt = vec2(0., -9.); float oHalf = .1, oSide = 0., oHead = 0., oIn = 0., oTrim = .16, oId = 0.;
float twEdge(vec2 q, float h, float s, float k) { float d = q.y > s && k > -.5 ? length(vec2(abs(q.x) + k * h, q.y - s)) - h * (1. + k) : max(abs(q.x) - h, k < -.5 ? q.y - s : -9.); return max(d, -q.y); }
void twOpen(vec2 at, float half_, float side, float head, float fill, float trim, float id) { oAt = at; oHalf = half_; oSide = side; oHead = head; oIn = fill; oTrim = trim; oId = id; }
void twOpenings(float kind, vec2 p, float L, float H, float body) {
  float mid = p.x - L * .5, night = uHomeNight.x;
  if (kind == O_ROUND || kind == O_LANCET) { bool lancet = kind == O_LANCET; float step_ = lancet ? clamp(H * .62, 3., 5.4) : clamp(H * .72, 3.2, 6.), n = floor((L - .8) / step_); if (n < 1. || H < 2.6) return; float w = L / n, i = floor(p.x / w); twOpen(vec2(p.x - (i + .5) * w, p.y - H * (lancet ? .2 : .36)), min(w * .24, lancet ? .34 + .045 * H : .3 + .05 * H), H * (lancet ? .46 : .24), lancet ? 1. : 0., 0., .15, i); }
  else if (kind == O_STOREYS || kind == O_STOREYSROUND) { float hs = H / max(1., floor(H / 3.3 + .3)), s = floor(p.y / hs), n = max(1., floor((L - .6) / 2.9)), w = L / n, i = floor(p.x / w); if (L < 2.2) return; bool r = kind == O_STOREYSROUND; twOpen(vec2(p.x - (i + .5) * w, mod(p.y, hs) - .95), .5, r ? 1.05 : 1.45, r ? 0. : -1., 0., .13, i + s * 13.); }
  else if (kind == O_PORTAL) { if (p.y < H * .56 || L < 5.) { float h = clamp(L * .13, .75, 1.7); if (L > 13. && abs(mid) > L * .24) { twOpen(vec2(abs(mid) - L * .35, p.y - H * .2), .1 * L * .5, H * .22, 0., 0., .2, 1.); return; } twOpen(vec2(mid, p.y), h, h * 1.75, 0., 2., .34, 0.); } else { float r = clamp(L * .11, .5, 2.4); twOpen(vec2(mid, p.y - H * .70 + r), r, r, 0., 0., .22, 3.); if (oAt.y < r) { oHead = 0.; oAt.y = 2. * r - oAt.y; } } }
  else if (kind == O_BELFRY || kind == O_LOUVRES) { bool two = L > 4.2; float h = two ? L * .13 : L * .19; twOpen(vec2(two ? abs(mid) - L * .19 : mid, p.y - H * .16), h, max(.2, H * .70 - h), 0., kind == O_LOUVRES ? 1. : 3., .17, 0.); }
  else if (kind == O_NICHES) { float n = max(1., floor(L / 1.9)), w = L / n, i = floor(p.x / w); twOpen(vec2(p.x - (i + .5) * w, p.y - H * .1), w * .34, max(.1, H * .78 - w * .34), 0., 5., .1, i); }
  else if (kind == O_SLITS) { float hs = 5.4, s = floor(p.y / hs); if (H < 4.) return; twOpen(vec2(mid + (hh(s + hSeed * 9.) - .5) * L * .3, mod(p.y, hs) - 2.4), .16, .9, 0., 3., .12, s); }
  else if (kind == O_IWAN) { if (abs(mid) < L * .34 && p.y < H * .30) { twOpen(vec2(mid, p.y), min(1.3, L * .12), H * .14, 1., 2., .2, 0.); } else twOpen(vec2(mid, p.y), L * .32, H * .40, .8, 6., L * .05, 0.); }
  else if (kind == O_SCREENS) { float n = max(1., floor(L / 2.9 + .5)), w = L / n, i = floor(p.x / w); twOpen(vec2(p.x - (i + .5) * w, p.y - .35), w * .5 - .17, H * .80, -1., 4., .05, i); }
  else if (kind == O_ARCADE) { float n = max(1., floor(L / 3. + .5)), w = L / n, i = floor(p.x / w); twOpen(vec2(p.x - (i + .5) * w, p.y), w * .37, max(.4, H * .80 - w * .37), 0., 3., .18, i); }
  else if (kind == O_OCULUS) { float r = min(L, H) * .22; twOpen(vec2(mid, p.y - H * .5 + r), r, r, 0., 0., .16, 0.); if (oAt.y < r) oAt.y = 2. * r - oAt.y; }
}
vec3 twWall(float kind, float open, vec2 p, vec2 w, float L, float H, vec3 c, vec3 c2) {
  float px = max(w.x, w.y); vec3 col = twStuff(kind, c, c2, p, px); vec3 trim = kind == W_FRAME || kind == W_BANDED || kind == W_TILES ? c * .92 : c2;
  col *= 1. - .22 * smoothstep(1.4, 0., p.y) * (.4 + .6 * hN.y) * step(3., H); // damp and splashes at the foot
  if (open < .5) return col;
  twOpenings(open, p, L, H, kind); float d = twEdge(oAt, oHalf, oSide, oHead), soft = max(px, .012), in_ = clamp(.5 - d / soft, 0., 1.), rim = clamp(.5 - (d - oTrim) / soft, 0., 1.);
  if (rim <= 0.) return col; col = mix(col, oIn > 4.5 ? col * .82 : trim * .95, rim);
  float glow = 0.; vec3 into;
  if (oIn < .5) { float bars = max(hLines(oAt.x + oHalf, oHalf > 1. ? .62 : oHalf, .05, w.x), hLines(oAt.y, .55, .045, w.y)); into = mix(vec3(.028, .032, .038), vec3(.16, .15, .14), bars * .8); hGlass = max(hGlass, in_ * (1. - bars) * .8); glow = step(hh(oId * 7.3 + hSeed * 71.), .30 + uHomeNight.y) * (1. - bars); }
  else if (oIn < 1.5) into = mix(vec3(.03), trim * .55, hLines(oAt.y, .24, .13, w.y));
  else if (oIn < 2.5) { into = mix(vec3(.10, .055, .03), vec3(.05, .028, .016), hLines(oAt.x, .22, .03, w.x)) * (1. - .6 * hSpan(oAt.x, .02, w.x)); glow = .0; hLamp += vec3(1., .66, .34) * .10 * in_ * uHomeNight.x; }
  else if (oIn < 3.5) into = c * .055;
  else if (oIn < 4.5) { float grid = max(hLines(oAt.x, .3, .06, w.x), hLines(oAt.y, .3, .06, w.y)); into = mix(vec3(.44, .40, .33) * .55, vec3(.09, .05, .035), max(grid, step(oAt.y, .75) * .85)); glow = step(.35, hh(oId + hSeed * 13.)) * (1. - grid) * step(.75, oAt.y) * .7; }
  else if (oIn < 5.5) into = col * .92;
  else { vec2 q = vec2(abs(oAt.x) / oHalf, oAt.y / (oSide + oHalf)); float net = hh(floor(vec2(q.x * 9. + mod(floor(q.y * 14.), 2.) * .5, q.y * 14.))); into = mix(c, c2, .25 + .5 * net * (1. - smoothstep(.08, .3, px))) * mix(.26, .56, smoothstep(0., 1., q.y)); }
  col = mix(col, into, in_); hLamp += vec3(1., .70, .40) * 1.5 * glow * in_ * uHomeNight.x; return col;
}
${COVER_GLSL}
/** The face of a clock at the hour of the place. */
vec3 twClock(vec2 p, vec2 w, float L, vec3 rim, vec3 face) {
  vec2 q = (p - L * .5) / (L * .5); float r = length(q), px = max(w.x, w.y) / (L * .5), a = atan(q.x, q.y) / 6.2832; vec3 c = mix(rim, face, clamp(.5 - (r - .90) / px, 0., 1.)); float ink = 0., thick = max(.035, px * .6);
  float mark = abs(fract(a * 12. + .5) - .5) / 12. * 6.2832 * r; ink = max(ink, clamp(.5 - (mark - .035) / px, 0., 1.) * step(.68, r) * step(r, .84));
  for (int i = 0; i < 2; i++) { float t = (i == 0 ? uTowers.w / 12. : fract(uTowers.w)) * 6.2832; vec2 h = vec2(sin(t), cos(t)); float along = dot(q, h), off = abs(q.x * h.y - q.y * h.x); ink = max(ink, clamp(.5 - (off - (i == 0 ? .055 : .035)) / thick, 0., 1.) * step(-.08, along) * step(along, i == 0 ? .5 : .76)); }
  c = mix(c, dot(face, vec3(.33)) > .2 ? vec3(.02) : rim, ink); hRough = .5; hLamp += c * vec3(1., .82, .56) * 1.1 * uHomeNight.x * step(r, .92); return c;
}
/** Tiers of niches and figures, as on the gate towers of the south of India: all in many colours, or of one stone. */
vec3 twCarved(vec2 p, vec2 w, float many, vec3 c, vec3 c2) {
  vec2 q = p / vec2(.92, 1.24), i = floor(q), f = fract(q) - .5; float px = max(w.x, w.y), body = clamp(.5 - (length(f * vec2(1., .62) - vec2(0., -.06)) - .22) / max(px, .02), 0., 1.), head = clamp(.5 - (length(f - vec2(0., .25)) - .11) / max(px, .02), 0., 1.), id = hh(i + hSeed * 17.), far = smoothstep(.25, 1.1, px);
  vec3 paint = id < .2 ? vec3(.10, .34, .36) : id < .38 ? vec3(.52, .30, .07) : id < .56 ? vec3(.46, .14, .13) : id < .72 ? vec3(.12, .20, .42) : id < .86 ? vec3(.20, .34, .12) : vec3(.55, .48, .38), stone = c * (.86 + .28 * id);
  vec3 figure = many > .5 ? mix(paint, vec3(.45, .29, .19), head) : stone * 1.08, back = many > .5 ? c * .55 : c * .42; vec3 col = mix(back, figure, max(body, head)); col = mix(col, many > .5 ? c2 : c * 1.05, max(hSpan(f.y + .5, .10, w.y / 1.24) + hSpan(f.y - .5, .10, w.y / 1.24), hSpan(abs(f.x) - .5, .07, w.x / .92)));
  hRough = .85; return mix(col, many > .5 ? mix(c, vec3(.33, .27, .20), .5) : c * .74, far) * (.9 + .2 * hN.x);
}
vec3 hSurface() {
  vec2 p = vTwSpan.xy, w = max(vec2(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y)))), 1e-4); float s = floor(vTwSkin.x + .5), a = floor(vTwSkin.y + .5), b = floor(vTwSkin.z + .5), L = vTwSpan.z, H = vTwSpan.w; hSeed = floor(vTwSkin.w + .5) / 256.;
  vec3 c = vTwInk.rgb, c2 = vTwInk2.rgb, col; vec4 at = s == T_ROOF ? vec4(vec2(p.x * .35, p.y * .12) + hSeed * 31., p * .9 + hSeed * 13.) : s == T_WALL ? stuffNoise(a, p) : vec4(p * .8 + hSeed * 31., p * 2.3 + hSeed * 7.); hN = vec2(hn(at.xy), hn(at.zw));
  if (s == T_WALL) col = twWall(a, b, p, w, L, H, c, c2); else if (s == T_ROOF) col = twRoof(a, p, w, c);
  else if (s == T_GOLD) { hMetal = .92; hRough = .26 + .16 * hN.y; col = c * (.92 + .16 * hN.x); }
  else if (s == T_CLOCK) col = twClock(p, w, L, c, c2); else if (s == T_CARVED) col = twCarved(p, w, b, c, c2);
  else if (s == T_ROCK) { hRough = .95; col = c * (.62 + .62 * hn(p * 1.3 + hSeed * 9.)) * (.85 + .3 * hN.y); }
  else { hRough = .7; col = c * (.93 + .12 * hN.x); }
  hLamp += (c * vTwInk.a * 5. + col * vec3(1., .74, .47) * vTwInk2.a * 1.5) * uHomeNight.x;
  return col;
}`;

export const TOWER = { key: 'homes-towers-2', vertex: VERTEX, call: 'twVertex(position)', fragment: FRAGMENT, noise: '.6 * hN.x + .4 * hN.y', own: 'hSeed', metal: 'hMetal' };
