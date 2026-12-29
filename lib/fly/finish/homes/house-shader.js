import { FINISH_DOORSTEP_ON, FINISH_XMAS_ON as YULE } from '../../finish-line.js';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { OUT_GLSL } from './out.js';
import { PIECE as P } from './house-model.js';
import { CHIMNEY, FORM, GLOW, MARK, PORCH, ROOF, ROW_W, STEP, TEXELS, TOLD, WALL } from './row.js';
import { YULE_GLSL } from './yule.js';

/** Tiles whose homes can be drawn at once. */
export const TILES = 40;
/** How bright the strings of light of a home are: with FINISH_XMAS each home by its own hour (yule.js), else all of them with the lamps. */
const STRUNG = YULE ? 'vHmYule' : 'uHomeNight.x';
const list = (prefix, table) => Object.entries(table).map(([k, v]) => `#define ${prefix}_${k.toUpperCase()} ${v}`).join('\n');
const bits = (prefix, table) => Object.entries(table).map(([k, v]) => `#define ${prefix}_${k.toUpperCase()} ${v}u`).join('\n');

const NAMES = `${list('P', P)}
${bits('F', FORM)}
${bits('M', MARK)}
${list('WALL', WALL)}
${list('ROOF', ROOF)}
${list('PORCH', PORCH)}
${list('CHIMNEY', CHIMNEY)}
#define S_WALL 1.
#define S_ROOF 2.
#define S_TRIM 3.
#define S_SLAB 4.
#define S_STACK 5.
#define S_WOOD 6.
#define S_SOLAR 7.
`;

/**
 * Vertex side: reads a home's row and gives each corner of the model its place.
 * Own frame: x to the right of somebody on the street who looks at the house,
 * y up from the floor of the ground storey, z towards the street, metres.
 */
export const HOME_ROW = /* glsl */ `
precision highp usampler2D;
${NAMES}
uniform highp usampler2D uHomeRows;
uniform vec4 uHomeTile[${TILES}]; // west and north edge (scene), span (scene), how far it has risen
uniform vec3 uHomeEye;   // scene
uniform vec4 uHomeBand;  // this level from, to; where the first and the last give way to the far picture of themselves (true metres)
uniform float uHomeK;    // scene units a true metre
${GROUND_GLSL}
float b0(uint u) { return float(u & 255u); } float b1(uint u) { return float(u >> 8 & 255u); } float b2(uint u) { return float(u >> 16 & 255u); } float b3(uint u) { return float(u >> 24); }
float s0(uint u) { return float(int(u << 24) >> 24); } float s1(uint u) { return float(int(u << 16) >> 24); } float s2(uint u) { return float(int(u << 8) >> 24); } float s3(uint u) { return float(int(u) >> 24); }
vec3 hmRgb(uint u) { return pow(vec3(b1(u), b2(u), b3(u)) / 255., vec3(2.2)); }

uvec4 hR0, hR1, hR2, hR3;
vec3 hmRoot; vec2 hmFront; float hmW, hmD, hmH, hmPitch, hmFloor, hmSeed, hmDist, hmRise; uint hmForm, hmMarks; bool hmTold; float hmUnit; // hmTold: a laser has told its roofs, each body has a height, a slope and a place of its own (TOLD in row.js); hmUnit: metres a step of its wings
// The body in hand: middle, half length along its ridge, half depth across, foot, eave, slope, hip.
vec2 pC; float pL, pB, pY0, pY1, pS, pHip, pOver, pVerge; bool pX, pOn;

vec2 hmAt; float hmFlat, hmGrown; // where it stands, how far off over the ground (scene units), how much of its tile has come
/** Reads the row of home \`id\` and where it stands; false while its tile is not here. */
bool hmWhere(int id) {
  ivec2 at = ivec2((id * ${TEXELS}) & ${ROW_W - 1}, (id * ${TEXELS}) / ${ROW_W});
  hR0 = texelFetch(uHomeRows, at, 0); hR1 = texelFetch(uHomeRows, at + ivec2(1, 0), 0); hR2 = texelFetch(uHomeRows, at + ivec2(2, 0), 0); hR3 = texelFetch(uHomeRows, at + ivec2(3, 0), 0);
  vec4 T = uHomeTile[min(${TILES - 1}, int(b1(hR0.w)))];
  if (T.w <= 0.) return false;
  hmAt = T.xy + vec2(float(hR0.x & 65535u), float(hR0.x >> 16)) / 65536. * T.z; hmFlat = distance(hmAt, uHomeEye.xz); hmGrown = T.w; hmSeed = float(hR0.y >> 16) / 65536.;
  return true;
}
${FINISH_DOORSTEP_ON ? OUT_GLSL : ''}/** All of a home; false when there is nothing to draw. */
bool hmRead(int id) {
  if (!hmWhere(id) || hmFlat > uHomeBand.w * uHomeK${FINISH_DOORSTEP_ON ? ' || hmAway(hmAt)' : ''}) return false; vec2 p = hmAt; float flatD = hmFlat;
  float turn = float(hR0.y & 65535u) / 65536. * 6.2831853; hmFront = vec2(sin(turn), cos(turn));
  hmW = b0(hR0.z) * ${STEP}; hmD = b1(hR0.z) * ${STEP}; hmH = b2(hR0.z) * .05; hmPitch = b3(hR0.z) * .01; hmForm = hR0.w & 255u; hmFloor = b2(hR0.w) * .02; hmMarks = hR3.y >> 24; hmTold = (hR0.w >> 28 & 3u) == ${TOLD}u; hmUnit = (hmForm & ${FORM.wide}u) != 0u ? .2 : .1;
  float y = wfHeight(p, flatD); if (y < -9e3) return false;
  float bend = distance(p, uBendCenter); bend *= bend * uBendK;
  hmDist = length(vec3((p.x - uHomeEye.x) / uHomeK, y - bend - uHomeEye.y, (p.y - uHomeEye.z) / uHomeK));
  hmRise = hmGrown * step(hmDist, mix(uHomeBand.z, uHomeBand.w, hmSeed)); // beyond, the same home stands as a few planes (far-shader.js)
  // On a slope the floor follows the higher side of the house, or its lawn would come through the door.
  float e = max(hmW, hmD) * .42 * uHomeK, up = max(max(wfHeight(p + hmFront * e, flatD), wfHeight(p - hmFront * e, flatD)), max(wfHeight(p + hmFront.yx * vec2(e, -e), flatD), wfHeight(p - hmFront.yx * vec2(e, -e), flatD)));
  y = mix(y, max(y, min(up, y + 1.6)), .8);
  hmRoot = vec3(p.x, y + hmFloor, p.y);
  return hmRise > .003;
}
`;

/** A home of North America. The other houses are drawn by world/world-shader.js, from rows of the same shape. */
const SHARED = /* glsl */ `${HOME_ROW}
varying vec4 vHmAt;    // place on the surface (m), what surface, which side of the house
varying vec4 vHmWall;  // length and height of the wall, storeys + .2 + half the slope of the gable over it, kind of wall or roof
varying vec4 vHmPaint; // paint, seed
varying vec4 vHmMore;  // door's place on the wall that has it, else -99; garage doors of the wall that has them + 4: for one car + 8: measured + 16 * kind + 64 * where along the wall; windows; trim + 8 * shutters + 64 * door
varying vec4 vHmNight; // evening, lamp, christmas bits, colours
${YULE ? `varying float vHmYule; // how far its strings of light are on\n${YULE_GLSL}\n` : ''}varying vec4 vHmFoot;  // what the foot of a wall is made of: paint, its kind + 1; 0: nothing else

/** The front with the door: how far it lies before the middle of the body, how high its wall is, how steep the roof over it. */
vec3 hmDoor() {
  uint at = hR1.z >> 27 & 3u; if (at == 0u) return vec3(hmD * .5, hmH, hmPitch); uint q = at == 1u ? hR1.x : at == 2u ? hR1.y : hR3.w;
  float deep = at == 1u ? b0(hR3.x) : at == 2u ? b1(hR3.x) : floor(b2(hR3.y) * .5) * 2.;
  return hmTold ? vec3((s2(q) + deep * .5) * hmUnit, (at == 3u ? b1(hR3.y) : b3(q)) * .05, (at == 1u ? b1(hR1.w) : at == 2u ? b2(hR1.w) : b3(hR1.w)) * .01) : vec3(hmD * .5 + s2(q) * .05, b3(q) * .05, hmPitch);
}
void hmPrism(int part) {
  pOn = true; pOver = .42; pVerge = .28; pHip = 0.; pS = hmPitch; pY0 = -hmFloor - 2.4;
  if ((hR0.w >> 28 & 1u) != 0u) { if (part > 0) { pOn = false; return; } pOver = b0(hR3.y) * .01; pVerge = b1(hR3.y) * .01; } // a house of the world: its strings of light and its smoke ask for the body only
  if (part == 0) {
    pX = (hmForm & F_BACK) == 0u; pC = vec2(0.); pL = (pX ? hmW : hmD) * .5; pB = (pX ? hmD : hmW) * .5; pY1 = hmH; pHip = (hmForm & F_HIP) != 0u ? 1. : 0.;
    if (pHip > 0. && pL < pB) { pX = !pX; float t = pL; pL = pB; pB = t; }
    if (pHip > 0.) pVerge = pOver;
  } else if (part < 3) {
    uint q = part == 1 ? hR1.x : hR1.y, f = part == 1 ? hR3.x >> 16 & 255u : hR3.x >> 24; pOn = (f & F_ON) != 0u;
    float t = hmTold ? hmUnit : .1, x = s0(q) * t, w = b1(q) * (hmTold ? t : .06), d = (part == 1 ? b0(hR3.x) : b1(hR3.x)) * t;
    pC = vec2(x, hmTold ? s2(q) * t : hmD * .5 + s2(q) * .05 - d * .5); pX = (f & F_BACK) == 0u; pL = (pX ? w : d) * .5; pB = (pX ? d : w) * .5; pY1 = b3(q) * .05; pHip = (f & F_HIP) != 0u ? 1. : 0.;
    if (pHip > 0.) pVerge = pOver;
    if (hmTold) pS = (part == 1 ? b1(hR1.w) : b2(hR1.w)) * .01; else if (part == 2) { pOver = .3; pVerge = .24; pS *= 1.12; }
  } else if (part == 7) { // behind the house
    uint q = hR3.w, f = hR3.x >> 16; float w = b1(q) * .06, out_ = b2(q) * .05; pOn = w > .5; bool tall = (f & F_REARTALL) != 0u;
    pX = false; pC = vec2(s0(q) * .1, -hmD * .5 - out_ * .5 + .4); pL = out_ * .5 + .4; pB = w * .5; pY1 = tall || hmH < 3.6 ? hmH - .04 : 2.75; pHip = (f & F_REARHIP) != 0u ? 1. : 0.; if (pHip > 0.) { pVerge = pOver; if (pL < pB) pHip = 0.; }
    if (!tall && hmH > 3.6) pS *= .62;
    if (hmTold) { float at = b2(hR3.y), deep = floor(at * .5) * 2. * hmUnit; w = b1(q) * hmUnit; pOn = w > .5; pX = mod(at, 2.) > .5; pC = vec2(s0(q) * hmUnit, s2(q) * hmUnit); pL = (pX ? w : deep) * .5; pB = (pX ? deep : w) * .5; pY1 = b1(hR3.y) * .05; pS = b3(hR1.w) * .01; pHip = (f & F_REARHIP) != 0u ? 1. : 0.; pVerge = pHip > 0. ? pOver : .28; }
  } else if (part < 6) {
    float n = floor(mod(b2(hR1.w), 16.)), i = float(part - 3), w = b3(hR1.w) * .02; pOn = i < n && (hmForm & F_BACK) == 0u && !hmTold;
    float zf = hmD * .5 - .5, foot = hmH + .5 * hmPitch, top = foot + 1.42, ridge = top + w * .5 * .85;
    pX = false; pS = .85; pY0 = foot - .3; pY1 = top; pB = w * .5; pOver = .16; pVerge = .16;
    float back = hmD * .5 - (ridge - hmH) / max(.2, hmPitch); pL = max(.4, (zf - back) * .5); pC = vec2((i - (n - 1.) * .5) * hmW / (n + .5), (zf + back) * .5);
  } else {
    float x0 = s0(hR1.z) * .1, x1 = s1(hR1.z) * .1, deep = b2(hR1.z) * .02; pOn = int(hR1.z >> 24 & 7u) == PORCH_PORTICO;
    pX = false; pB = (x1 - x0) * .5; pL = deep * .5 + .3; pC = vec2((x0 + x1) * .5, hmDoor().x + deep * .5 - .3); pY1 = 2.62; pY0 = 2.62; pS = .62; pOver = .18; pVerge = .1;
  }
}

vec3 hP, hN; vec4 hAt, hWall; vec3 hPaint; float hRake = 0.;
void hmFold() { hP = vec3(0., -30., 0.); hN = vec3(0., 1., 0.); hAt = vec4(0.); hWall = vec4(0.); hPaint = vec3(0.); }

`;

const PRISMS = /* glsl */ `
/** Puts corner (a, b) of a piece of a prism in place. One way through, folded at the end: the compiler follows every return. */
void hmPrismPiece(int e, float a, float b, int part) {
  hmPrism(part); bool off = !pOn;
  float s = (e & 1) == 1 ? 1. : -1., T = .13, p = 0., q = 0., y = 0.; vec3 n = vec3(0., 1., 0.); // n: along the ridge, up, across
  float eaveY = pY1 - pOver * pS + T, ridgeY = pY1 + pB * pS + T, end = pL + (pHip > 0. ? pOver : pVerge), top = pHip > 0. ? pL - pB : end, u = 0., v = 0., surf = S_WALL;
  if (e < 2) { p = mix(-pL, pL, a); q = s * pB; y = mix(pY0, pY1 + .1, b); n = vec3(0., 0., s); u = pX == (s > 0.) ? pL + p : pL - p; v = y; hWall = vec4(2. * pL, pY1, 0., 0.); }
  else if (e < 4) { p = s * pL; q = mix(-pB, pB, a); y = mix(pY0, pY1, b); n = vec3(s, 0., 0.); u = pX == (s > 0.) ? pB - q : pB + q; v = y; hWall = vec4(2. * pB, pY1, 0., 0.); }
  else if (e < 6) { p = s * pL; q = mix(mix(-pB, pB, a), 0., b); y = b > .5 ? (pHip > 0. ? pY1 : ridgeY - T) : pY1; n = vec3(s, 0., 0.); u = pX == (s > 0.) ? pB - q : pB + q; v = y; hWall = vec4(2. * pB, pY1, 0., 0.); }
  else if (e < 8) { q = b < .5 ? s * (pB + pOver) : 0.; y = b < .5 ? eaveY : ridgeY; p = mix(-1., 1., a) * (b < .5 ? end : top); n = normalize(vec3(0., 1., s * pS)); surf = S_ROOF; u = p + pL; v = (pB + pOver) * sqrt(1. + pS * pS) * b; hWall = vec4(2. * pL, (pB + pOver) * sqrt(1. + pS * pS), 0., 0.); }
  else if (e < 10) { off = off || pHip <= 0.; p = b < .5 ? s * (pL + pOver) : s * (pL - pB); q = b < .5 ? mix(-1., 1., a) * (pB + pOver) : 0.; y = b < .5 ? eaveY : ridgeY; n = normalize(vec3(s * pS, 1., 0.)); surf = S_ROOF; u = q + pB; v = (pB + pOver) * sqrt(1. + pS * pS) * b; hWall = vec4(2. * pB, (pB + pOver) * sqrt(1. + pS * pS), 0., 0.); }
  else if (e < 12) { q = s * (pB + pOver); p = mix(-1., 1., a) * end; y = eaveY - (1. - b) * .24; n = vec3(0., 0., s); surf = S_TRIM; u = p; v = b * .24; }
  else if (e < 14) { off = off || pHip <= 0.; p = s * (pL + pOver); q = mix(-1., 1., a) * (pB + pOver); y = eaveY - (1. - b) * .24; n = vec3(s, 0., 0.); surf = S_TRIM; u = q; v = b * .24; }
  else { off = off || pHip > 0.; int i = e - P_RAKE; s = i < 2 ? -1. : 1.; float w = (i & 1) == 0 ? -1. : 1.; p = s * end; q = w * (pB + pOver) * (1. - a); y = mix(eaveY, ridgeY, a) - (1. - b) * .24; n = vec3(s, 0., 0.); surf = S_TRIM; u = q; v = b * .24; }
  hP = pX ? vec3(pC.x + p, y, pC.y + q) : vec3(pC.x + q, y, pC.y + p); hN = pX ? vec3(n.x, n.y, n.z) : vec3(n.z, n.y, n.x);
  hAt = vec4(u, v, surf, surf != S_ROOF ? 0. : hN.z > .1 ? 1. : hN.z < -.1 && part == 0 ? 2. : 0.); if (e > 1 && e < 6 && pHip <= 0.) hRake = pS;
  if (surf == S_WALL) {
    // Which wall: 1 front, 2 back, 3 left, 4 right, and 10 for each body.
    float side = hN.z > .5 ? 1. : hN.z < -.5 ? 2. : hN.x < 0. ? 3. : 4.;
    hAt.w = side + (part == 7 ? 70. : 10. * float(min(part, 3)) + (part == 6 ? 40. : 0.));
    bool front = side == 1. && (part < 3 || hmTold && part == 7), second = (hmMarks & M_FRONTONLY) != 0u ? front : (hmMarks & M_BAY) != 0u && front && part == ((hR3.x >> 24 & F_ON) != 0u ? 2 : 1); // the bay is wing B, or the only wing there is
    uint w = second ? hR2.y : hR2.x; hWall.w = b0(w); hPaint = hmRgb(w);
    if (part == 6) { hAt.z = S_TRIM; hPaint = vec3(.72); }
  } else { hWall.w = b0(hR2.z); hPaint = hmRgb(hR2.z); }
  if (off) hmFold();
}

/** A bay window: a front, two slanted cheeks and a small roof. */
void hmBay(int e, float a, float b) {
  float w = hmTold ? 0. : b2(hR3.y) * .02, x = s1(hR3.y) * .1, zw = hmD * .5;
  float half_ = w * .5, out_ = .62, y0 = .35, y1 = 2.35;
  if (e == P_BAYROOF) { hP = vec3(x + mix(-1., 1., a) * mix(half_, half_ * .8, b), mix(y1, y1 + .55, b), zw + mix(out_ + .1, 0., b)); hN = normalize(vec3(0., 1., .9)); hAt = vec4(hP.x, b * .8, S_ROOF, 0.); hWall = vec4(w, .8, 0., b0(hR2.z)); hPaint = hmRgb(hR2.z); } else {
  int k = e - P_BAY; float s = k == 1 ? -1. : 1.; // front, and two slanted cheeks
  vec2 A = k == 0 ? vec2(-half_ * .62, out_) : vec2(s * half_, 0.), B = k == 0 ? vec2(half_ * .62, out_) : vec2(s * half_ * .62, out_), at = mix(A, B, a), d = normalize(B - A);
  hP = vec3(x + at.x, mix(y0, y1, b), zw + at.y); hN = k == 0 ? vec3(0., 0., 1.) : normalize(vec3(s * abs(d.y), 0., abs(d.x))); hAt = vec4(a * length(B - A), b * (y1 - y0), S_WALL, 51.); hWall = vec4(length(B - A), y1 - y0, 1., b0(hR2.x)); hPaint = hmRgb(hR2.x); }
  if (w < .5) hmFold();
}
`;

const CHIMNEYS = /* glsl */ `
void hmBox(int k, float a, float b, vec3 mid, vec3 half_, float surf, vec3 paint) { // sides 0 -z, 1 +z, 2 -x, 3 +x, 4 top
  vec2 c = vec2(a, b) * 2. - 1.;
  if (k < 2) { float s = k == 1 ? 1. : -1.; hP = mid + vec3(c.x, c.y, s) * half_; hN = vec3(0., 0., s); hAt = vec4((c.x + 1.) * half_.x, (c.y + 1.) * half_.y, surf, 0.); }
  else if (k < 4) { float s = k == 3 ? 1. : -1.; hP = mid + vec3(s, c.y, c.x) * half_; hN = vec3(s, 0., 0.); hAt = vec4((c.x + 1.) * half_.z, (c.y + 1.) * half_.y, surf, 0.); }
  else { hP = mid + vec3(c.x, 1., c.y) * half_; hN = vec3(0., 1., 0.); hAt = vec4((c.x + 1.) * half_.x, (c.y + 1.) * half_.z, surf, 1.); }
  hWall = vec4(2. * half_.x, 2. * half_.y, 0., 0.); hPaint = paint;
}

/** The chimney: half its size, its middle, foot and top. False when there is none. Leaves the main body in hand. */
bool hmStack(out vec3 half_, out vec3 mid, out float foot, out float top) {
  int at = int(hR1.w & 7u); half_ = vec3(.5, 0., .33); mid = vec3(0.);
  hmPrism(0); float ridge = pY1 + pB * pS; top = ridge + .95; foot = -hmFloor - 2.4;
  if (at < 3) { float s = at == 1 ? -1. : 1.; half_ = vec3(.30, 0., .62); mid = vec3(s * (hmW * .5 + .26), 0., -hmD * (.08 + .10 * fract(hmSeed * 13.))); if (!pX) top = max(pY1 + 1.4, ridge + .4); }
  else { foot = ridge - 1.2; mid = pX ? vec3(hmW * (fract(hmSeed * 5.) - .5) * .5, 0., -.25) : vec3(-.25, 0., hmD * (fract(hmSeed * 5.) - .5) * .5); if (at == 4) { mid.z = -hmD * .28; } }
  return at != CHIMNEY_NONE;
}
`;

const PIECES = /* glsl */ `
/** The porch with its floor, posts and step, the chimney, the deck, the collectors. One box is made for all of them, and there is one way out. */
void hmOther(int e, float a, float b, int n) {
  hmPrism(0);
  float x0 = s0(hR1.z) * .1, x1 = s1(hR1.z) * .1, deep = b2(hR1.z) * .02; vec3 at_ = hmDoor(); float zw = at_.x; int kind = int(hR1.z >> 24 & 7u);
  bool roofed = kind == PORCH_SHED || kind == PORCH_WIDE; float ya = min(at_.y + .16, 3.1), yb = ya - (at_.y < 3.6 ? deep * at_.z * .5 : .16 * deep + .06);
  const vec3 WHITE = vec3(.70, .69, .66), STONE = vec3(.33, .32, .30), PLANK = vec3(.20, .135, .085);
  bool on = false, box = false; int k = 0; vec3 mid = vec3(0.), half_ = vec3(0.), ink = WHITE; float surf = S_TRIM, side = 0., stuff = 0.;
  if (e < P_FLOORTOP) {
    on = roofed; float z0 = zw - .05, z1 = zw + deep + .32, l = x0 - .22, r = x1 + .22, s = length(vec2(z1 - z0, ya - yb));
    if (e == P_PORCHROOF) { hP = vec3(mix(l, r, a), mix(yb, ya, b), mix(z1, z0, b)); hN = normalize(vec3(0., z1 - z0, ya - yb)); hAt = vec4(hP.x, b * s, S_ROOF, 0.); hWall = vec4(r - l, s, 0., b0(hR2.z)); hPaint = hmRgb(hR2.z); }
    else if (e == P_PORCHEDGE) { hP = vec3(mix(l, r, a), yb - .24 * (1. - b), z1); hN = vec3(0., 0., 1.); hAt = vec4(hP.x, b * .24, S_TRIM, 0.); hPaint = WHITE; }
    else { float q = e == P_PORCHSIDE ? -1. : 1.; hP = vec3(q < 0. ? l : r, mix(yb - .24, mix(yb, ya, a), b), mix(z1, z0, a)); hN = vec3(q, 0., 0.); hAt = vec4(hP.z, b * .24, S_TRIM, 0.); hPaint = WHITE; }
  } else if (e < P_POST) {
    on = kind != PORCH_NONE; box = true; k = e == P_FLOORTOP ? 4 : e == P_FLOORFRONT ? 1 : e - P_FLOORSIDE + 2; surf = S_SLAB; ink = STONE;
    half_ = vec3((x1 - x0) * .5, .5 * (hmFloor + 1.6), deep * .5); mid = vec3((x0 + x1) * .5, -.03 - half_.y, zw + deep * .5);
  } else if (e < P_STEP) {
    float wide = x1 - x0, count = kind == PORCH_PORTICO || wide < 2.4 ? 2. : 1. + clamp(floor(wide / 2.3 + .5), 1., 5.), top = roofed ? yb - .2 : 2.6, r = .075 + .05 * step(.6, fract(hmSeed * 7.3));
    on = (roofed || kind == PORCH_PORTICO) && float(n) < count; box = true; k = e - P_POST; mid = vec3(mix(x0 + .12, x1 - .12, float(n) / (count - 1.)), top * .5, zw + deep - .14); half_ = vec3(r, top * .5, r);
  } else if (e < P_CHIMNEY) {
    on = box = true; k = e == P_STEP ? 4 : 1; surf = S_SLAB; ink = STONE; half_ = vec3(.8, .3, .2); mid = vec3((x0 + x1) * .5, -.03 - hmFloor * .5 - .3, zw + deep + .2);
  } else if (e < P_BAY) {
    float foot, top; int at = int(hR1.w & 7u); on = hmStack(half_, mid, foot, top); box = true; bool cap = e >= P_CAP, siding = fract(hmSeed * 3.7) < .35 && at < 3;
    if (cap) { half_ += vec3(.07, 0., .07); foot = top - .14; } half_.y = (top - foot) * .5; mid.y = (top + foot) * .5;
    k = cap ? e - P_CAP : e - P_CHIMNEY; surf = siding ? S_WALL : S_STACK; stuff = siding ? b0(hR2.x) : 0.; side = 9.; ink = cap ? vec3(.30, .29, .27) : siding ? hmRgb(hR2.x) : mix(vec3(.23, .105, .075), vec3(.30, .275, .24), step(.6, fract(hmSeed * 9.1)));
  } else if (e < P_SOLAR) {
    on = (hmMarks & M_DECK) != 0u; box = true; float w = min(hmW * .45, 5.2), d = 3.2 + 1.2 * fract(hmSeed * 11.); half_ = vec3(w * .5, .5 * (hmFloor + .9), d * .5); mid = vec3((fract(hmSeed * 17.) - .5) * (hmW - w) * .8, -.06 - half_.y, -hmD * .5 - d * .5);
    k = e == P_DECKTOP ? 4 : e == P_DECKSIDE ? 0 : e - P_DECKSIDE + 1; surf = S_WOOD; ink = PLANK * mix(.7, 1.6, fract(hmSeed * 23.));
  } else {
    on = (hmMarks & M_SOLAR) != 0u; float r = pB * sqrt(1. + pS * pS), up = mix(.18, .82, b); vec2 q = vec2(mix(-.62, .62, a) * pL, mix(pB, 0., up)); if (hmFront.y < 0.) q.y = -q.y; // the side the noon sun reaches
    hP = pX ? vec3(q.x, pY1 + pB * pS * up + .24, q.y) : vec3(q.y, pY1 + pB * pS * up + .24, q.x); vec3 m = normalize(vec3(0., 1., sign(q.y) * pS)); hN = pX ? m : m.zyx; hAt = vec4(q.x + pL, up * r, S_SOLAR, 0.); hPaint = vec3(.012, .016, .032);
  }
  if (box) { hmBox(k, a, b, mid, half_, surf, ink); hWall.w = stuff; if (side > 0.) hAt.w = side; }
  if (!on) hmFold();
}
`;

/** draw: puts one corner of the model in place. */
const MAIN = (draw) => /* glsl */ `
/** All of a vertex. False folds the whole home away. */
bool hmVertex(int id, vec3 piece, vec4 part) {
  hmFold();
  if (!hmRead(id)) return false;
  int e = int(piece.x + .5), k = int(part.x + .5); float a = piece.y, b = piece.z;
  ${draw}
  hWall.z = (hmTold && hAt.z == S_WALL && hAt.w > 9.5 ? hWall.y < 4.6 ? 1. : hWall.y < 7.6 ? 2. : hWall.y < 10.4 ? 3. : 4. : floor(mod(b3(hR0.w), 16.) + .5)) + .2 + hRake * .5; // a wing that was measured has as many storeys as its own wall is high
  if (hP.y > -20.) { float y = hP.y + hmFloor + 2.4; hP.y = y * mix(.02, 1., hmRise) - hmFloor - 2.4 * mix(.02, 1., hmRise); }
  hP = vec3((hP.x * hmFront.y + hP.z * hmFront.x) * uHomeK, hP.y, (-hP.x * hmFront.x + hP.z * hmFront.y) * uHomeK);
  hN = normalize(vec3((hN.x * hmFront.y + hN.z * hmFront.x) / uHomeK, hN.y, (-hN.x * hmFront.x + hN.z * hmFront.y) / uHomeK));
  return true;
}
/** What the fragment stage needs besides the surface itself. */
void hmPass() {
  float side = mod(hAt.w, 10.); vHmAt = hAt; vHmWall = hWall; vHmPaint = vec4(hPaint, hmSeed);
  // Which wall has the door and which the garage: the codes of hmPrismPiece.
  uint at = hR1.z >> 27 & 3u, g = hR3.y & 255u, on = g >> 6, way = g >> 2 & 3u, q = at == 1u ? hR1.x : at == 2u ? hR1.y : hR3.w; float t = hmTold ? hmUnit : .1;
  float front = at == 0u ? 1. : at == 3u ? 71. : 10. * float(at) + 1., left = at == 0u ? -hmW * .5 : s0(q) * t - b1(q) * (hmTold ? t : .06) * .5, gate = (on == 0u ? 10. : on == 1u ? 0. : on == 2u ? 20. : 70.) + (way == 0u ? 1. : float(way) + 2.);
  float door = abs(hAt.w - front) < .5 ? (s0(hR1.z) + s1(hR1.z)) * .05 - left : -99., cars = abs(hAt.w - gate) < .5 ? float((g & 51u) | ((hmForm & F_NARROW) != 0u ? 4u : 0u)) + 64. * float(hR1.w >> 3 & 31u) : 0.;
  vHmMore = vec4(door, cars + (hmTold ? 8. : 0.), b3(hR2.w) + 16. * ((hmMarks & M_SHUTTERS) != 0u ? 1. : 0.), b0(hR2.w) + 8. * b2(hR2.w) + 64. * b1(hR2.w));
  vHmNight = vec4(b0(hR3.z) / 255., b3(hR3.z), b1(hR3.z), b2(hR3.z));${YULE ? ' vHmYule = (hR3.z >> 8 & 255u) == 0u ? 0. : yuleOn(float(hR3.z >> 28), yuleOwn(hmSeed)) * ((hR3.z >> 23 & 1u) != 0u ? yuleWave(vec2(float(hR0.x & 65535u), float(hR0.x >> 16)) / 65536.) : 1.) * uHomeYule.z;' : ''}
  vHmFoot = (hmMarks & M_FOOT) != 0u && hAt.z == S_WALL && side != 2. ? vec4(hmRgb(hR2.y), b0(hR2.y) + 1.) : vec4(0.);
}
`;
/** Where a home stands and the shape of its bodies and its chimney, for its strings of light and its smoke. */
export const HOUSE_VERTEX = `${SHARED}${CHIMNEYS}`;

/** Does a home hang its strings all round, or on the street front only? */
export const ROUND = 'bool hmRound(float seed) { return fract(seed * 83.) < .5; }';

/** Christmas bulbs: 0 warm, 1 many colours, 2 red and green, 3 blue and white, 4 cool white, 5 blue, 6 red and warm white, 7 green and warm white; on trees also 8 red, 9 green, 10 violet, 11 rose, 12 amber. mean: what they throw on a wall, together. */
export const BULBS = /* glsl */ `
vec3 bulb(float set, float r) {
  if (set < .5) return vec3(1., .54, .18); if (set < 1.5) return r < .24 ? vec3(1., .10, .05) : r < .44 ? vec3(.10, .85, .18) : r < .64 ? vec3(.16, .36, 1.) : r < .86 ? vec3(1., .46, .08) : vec3(.95, .20, .62);
  if (set < 2.5) return r < .5 ? vec3(1., .05, .025) : vec3(.05, 1., .12); if (set < 3.5) return r < .55 ? vec3(.08, .24, 1.) : vec3(.80, .90, 1.);
  if (set < 4.5) return vec3(.80, .90, 1.); if (set < 5.5) return vec3(.07, .20, 1.);
  if (set > 7.5) return set < 8.5 ? vec3(1., .06, .03) : set < 9.5 ? vec3(.06, 1., .16) : set < 10.5 ? vec3(.46, .10, 1.) : set < 11.5 ? vec3(1., .12, .48) : vec3(1., .34, .03);
  return r < .5 ? vec3(1., .60, .24) : set < 6.5 ? vec3(1., .045, .02) : vec3(.05, 1., .13);
}
vec3 mean(float set) { return set > 7.5 ? bulb(set, 0.) * .6 : set < .5 ? vec3(1., .54, .18) : set < 1.5 ? vec3(.52, .33, .28) : set < 2.5 ? vec3(.44, .36, .08) : set < 3.5 ? vec3(.26, .36, .68) : set < 4.5 ? vec3(.56, .63, .72) : set < 5.5 ? vec3(.05, .13, .48) : set < 6.5 ? vec3(.72, .28, .12) : vec3(.42, .52, .14); }`;

/** Noise, and shapes averaged over the sample. */
export const TOOLS = /* glsl */ `
float hh(float n) { return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
float hh(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(hh(i), hh(i + vec2(1., 0.)), f.x), mix(hh(i + vec2(0., 1.)), hh(i + 1.), f.x), f.y); }
/** Share of a sample w wide round x that lies within +-half. */
float hSpan(float x, float half_, float w) { return clamp((min(x + w * .5, half_) - max(x - w * .5, -half_)) / w, 0., 1.); }
float hRect(vec2 d, vec2 half_, vec2 w) { return hSpan(d.x, half_.x, w.x) * hSpan(d.y, half_.y, w.y); }
/** Thin lines every \`step_\`, \`wide\` across, averaged over the sample. */
float hLines(float x, float step_, float wide, float w) { x /= step_; w = max(w / step_, 1e-4); wide /= step_; float a = x - .5 * w + .5 * wide, b = x + .5 * w + .5 * wide; return clamp((min(fract(b), wide) + floor(b) * wide - min(fract(a), wide) - floor(a) * wide) / w, 0., 1.); }

const vec3 TRIM_WHITE = vec3(.74, .73, .70), TRIM_CREAM = vec3(.60, .55, .44);`;

/** What walls are made of; needs hSeed, hRough and hN: a broad and a fine noise of the place, from stuffNoise. */
export const WALL_STUFF = /* glsl */ `
vec4 stuffNoise(float kind, vec2 p) { return vec4(p * .55 + hSeed * 77., kind > .5 && kind < 1.5 ? vec2(p.x * 2.3, p.y * 6.) : p * 7.); }
vec3 hWallStuff(float kind, vec3 paint, vec2 p, float px, vec3 trim) {
  float tone = .92 + .16 * hN.x, fine = 1. - smoothstep(.025, .07, px);
  if (kind < .5 || kind == 5.) { float lap = fract(p.y / .127); hRough = .62; return paint * tone * mix(.955, mix(1.03, .80, smoothstep(.80, .98, lap)), fine); } // lap siding
  if (kind < 1.5) { // brick
    float row = floor(p.y / .075), x = p.x / .215 + .5 * mod(row, 2.), id = hh(vec2(floor(x), row)); float joint = max(step(.88, fract(p.y / .075)), step(.95, fract(x)));
    vec3 c = paint * mix(.88 + .24 * hN.y, mix(.66, 1.34, id), 1. - smoothstep(.02, .055, px));
    hRough = .88; return mix(c, vec3(.33, .30, .26), mix(.13, joint, 1. - smoothstep(.012, .03, px))) * tone;
  }
  if (kind < 2.5) { vec2 q = p / vec2(.46, .21); q.x += .37 * mod(floor(q.y), 3.); float id = hh(floor(q)), e = max(abs(fract(q.x) - .5) * 2. - .93, abs(fract(q.y) - .5) * 2. - .86); hRough = .9; return paint * tone * mix(1., mix(.62, 1.36, id) * mix(1., .55, step(0., e)), 1. - smoothstep(.05, .16, px)); }
  if (kind < 3.5) { hRough = .9; return paint * tone * (.96 + .08 * hN.y); }
  if (kind < 4.5) { float l = hLines(p.x, .41, .045, px); hRough = .62; return paint * tone * mix(1., .84, l * .9); }
  if (kind < 6.5) { float l = fract(p.x / .15); hRough = .8; return paint * tone * mix(1., mix(1.05, .72, step(.9, l)), fine) * mix(1., .82 + .36 * hh(floor(p.x / .15)), 1. - smoothstep(.05, .15, px)); }
  hRough = .92; return paint * tone;
}`;

/** Fragment side: what a surface of a home is made of. hCode: which wall, 1 front, 2 back, 3 left, 4 right, and 10 for each body (house-model.js PART). */
const TAKES = /* glsl */ `
${NAMES}
${BULBS}
${ROUND}
varying vec4 vHmAt, vHmWall, vHmPaint, vHmMore, vHmNight, vHmFoot;${YULE ? ' varying float vHmYule;' : ''}
float hSeed, hCode, hKind; vec4 hMore, hEve; // the same all over a wall: rounded, for interpolation leaves them a hair off
void hTake() { hSeed = floor(vHmPaint.w * 65536. + .5) / 65536.; hCode = floor(vHmAt.w + .5); hKind = floor(vHmWall.w + .5); hMore = vec4(vHmMore.x, floor(vHmMore.yzw + .5)); hEve = vec4(floor(vHmNight.x * 255. + .5) / 255., floor(vHmNight.yzw + .5)); }
uniform vec4 uHomeNight; // how dark it is, share of lit rooms at this hour, wet, seconds
uniform float uHomeFestive; // 0, 1 from December to Epiphany, 2 on Christmas Eve and Day
float hRough = .85, hGlass = 0.; vec3 hLamp = vec3(0.); vec2 hN;
${TOOLS}
${WALL_STUFF}
vec3 hTrim() { return mod(hMore.w, 8.) < .5 ? TRIM_WHITE : TRIM_CREAM; }
vec3 hRoof(vec2 p, vec2 w) {
  float kind = hKind, px = max(w.x, w.y), worn = hN.x, blot = hN.y; vec3 c = vHmPaint.rgb;
  c *= mix(.86, 1.14, worn * .6 + blot * .4); hRough = .92;
  if (kind < .5) { // asphalt shingles
    float row = floor(p.y / .145), x = p.x / .33 + hh(row) * 3.; float tab = hh(vec2(floor(x), row)), step_ = smoothstep(.0, .16, fract(p.y / .145));
    c *= mix(1., mix(.74, 1.26, tab) * mix(.72, 1.04, step_), 1. - smoothstep(.05, .16, px));
    c *= mix(1., mix(.90, 1.10, hh(vec2(floor(p.x / .9), floor(p.y / .58)))), 1. - smoothstep(.25, .7, px));
  } else if (kind < 1.5) { // clay tiles
    float wave = .5 + .5 * sin(p.x * 6.2831 / .21), row = fract(p.y / .33); c *= mix(1., mix(.70, 1.16, wave) * mix(.70, 1.05, smoothstep(.0, .2, row)), 1. - smoothstep(.04, .13, px));
    c *= mix(1., mix(.80, 1.20, hh(vec2(floor(p.x / .21), floor(p.y / .33)))), 1. - smoothstep(.1, .3, px)); hRough = .84;
  } else if (kind < 2.5) { float row = floor(p.y / .20); c *= mix(1., mix(.78, 1.22, hh(vec2(floor(p.x / .26 + .5 * mod(row, 2.)), row))) * mix(.8, 1.03, smoothstep(.0, .12, fract(p.y / .20))), 1. - smoothstep(.05, .16, px)); hRough = .58; }
  else if (kind < 3.5) { c *= mix(1., mix(1.04, .70, hLines(p.x, .42, .035, w.x)), 1. - smoothstep(.1, .3, px)); hRough = .42; }
  // Ridge caps, and the streaks rain leaves below them.
  c *= 1. + .16 * smoothstep(vHmWall.y - .34, vHmWall.y - .30, p.y) * (1. - smoothstep(.1, .35, px));
  return c;
}
`;

const WALLS = /* glsl */ `${TAKES}
vec3 hDoorPaint(float k) { return k < 1. ? vec3(.26, .040, .034) : k < 2. ? vec3(.048, .050, .054) : k < 3. ? vec3(.042, .062, .115) : k < 4. ? vec3(.046, .088, .058) : k < 5. ? vec3(.18, .090, .046) : k < 6. ? vec3(.55, .53, .48) : k < 7. ? vec3(.10, .135, .16) : vec3(.13, .064, .044); }
vec3 hShutterPaint(float k) { return k < 1. ? vec3(.050, .051, .053) : k < 2. ? vec3(.044, .072, .054) : k < 3. ? vec3(.13, .042, .042) : k < 4. ? vec3(.046, .060, .096) : k < 5. ? vec3(.10, .10, .10) : vec3(.075, .045, .028); }

/** Is somebody home behind window n of this house? Colour and strength of the light. */
vec3 hRoom(float n, float ground) {
  float e = hEve.x, r = hh(n * 17.3 + hSeed * 311.);
  float busy = uHomeNight.y * (.25 + 1.5 * e); // some homes are full of light, some dark
  if (r > busy * (ground > .5 ? 1.25 : .8)) return vec3(0.);
  float q = hh(n * 31.7 + hSeed * 97.);
  if (ground > .5 && q > .90) { float f = .72 + .28 * sin(uHomeNight.w * 1.7 + q * 90.) * sin(uHomeNight.w * .63 + q * 40.); return vec3(.34, .52, 1.) * .42 * f; } // a television
  vec3 c = mix(vec3(1., .60, .27), vec3(1., .74, .46), hh(n * 5.1 + hSeed * 53.)); return c * mix(.45, 1.35, q);
}
/** A window with its trim, centred at d = 0. Mixes itself over col. */
void hWindow(inout vec3 col, vec2 d, vec2 half_, vec2 w, float n, float ground, bool shutters, vec3 trim) {
  float all = hRect(d, half_ + .10, w), glass = hRect(d, half_ - .025, w);
  if (shutters) { float s = hRect(vec2(abs(d.x) - half_.x - .10 - .19, d.y), vec2(.19, half_.y + .04), w); vec3 p = hShutterPaint(floor(mod(hMore.w / 8., 8.))); p *= mix(.80, .66 + .5 * step(.35, fract(d.y / .055)), 1. - smoothstep(.02, .07, w.y)); col = mix(col, p, s); }
  if (all <= 0.) return;
  col = mix(col, trim, all);
  // Sash bars: a grid of small panes, a rail across the middle.
  float style = mod(hMore.z, 16.), rail = hSpan(d.y, .028, w.y), bars = rail, cols = half_.x > .75 ? 4. : style < 2. ? 3. : 2.;
  if (style < 3.) bars = max(bars, max(hLines(d.x + half_.x, 2. * half_.x / cols, .024, w.x), hLines(d.y + half_.y, half_.y / 2., .024, w.y)) * .9);
  if (half_.x > .75) bars = max(bars, hSpan(d.x, .05, w.x));
  float g = glass * (1. - bars), top = smoothstep(half_.y - .35, half_.y, d.y); // the head of the window is in the wall's own shade
  vec3 room = hRoom(n, ground);
  // By day a blind or a curtain shows in some.
  float k = hh(n * 7.7 + hSeed * 71.), blind = step(k, .42) * step(half_.y - 2. * half_.y * hh(n * 3.3 + 2.), d.y), curtain = step(.42, k) * step(k, .7) * smoothstep(.42, .5, abs(d.x) / half_.x);
  vec3 behind = mix(vec3(.018, .021, .025) * (1. - .5 * top), vec3(.34, .32, .28), max(blind * .85, curtain * .7));
  col = mix(col, behind, g); hGlass = max(hGlass, g);
  float lit = mix(1., .62, blind) * mix(.75, 1.2, smoothstep(-half_.y, half_.y, d.y)) * (1. - .45 * curtain);
  hLamp += room * lit * g * uHomeNight.x * 1.15;
  // An electric candle on the sill of every window: a small flame, as wide as a sample far off, and its light on the panes.
  if (uHomeFestive * floor(mod(hEve.y / ${GLOW.candles}., 2.)) > .5 && mod(hCode, 10.) != 2.) {
    vec2 q = vec2(d.x, d.y + half_.y - .34); float r = max(.045, max(w.x, w.y) * .55), k = dot(q * vec2(1., .55), q * vec2(1., .55));
    hLamp += vec3(1., .56, .20) * (10. * pow(.045 / r, 1.25) * exp(-k / (r * r)) + .34 * g * exp(-dot(q, q) * 2.6)) * uHomeNight.x * all;
  }
}
void hDoor(inout vec3 col, vec2 p, vec2 w, vec3 trim) { // p from the middle of the threshold
  vec3 paint = hDoorPaint(floor(hMore.w / 64.)); vec2 d = vec2(p.x, p.y - 1.03);
  float lights = step(.45, hh(hSeed * 41.)); // panes beside the door
  col = mix(col, trim, hRect(vec2(p.x, p.y - 1.14), vec2(.62 + .36 * lights, 1.16), w));
  if (lights > .5) { float g = hRect(vec2(abs(p.x) - .72, p.y - 1.15), vec2(.13, .82), w); col = mix(col, vec3(.03, .035, .04), g); hGlass = max(hGlass, g); hLamp += vec3(1., .66, .34) * .6 * g * uHomeNight.x * step(hEve.x, .8); }
  float leaf = hRect(d, vec2(.46, 1.03), w); col = mix(col, paint, leaf);
  vec2 q = vec2(abs(d.x) - .21, fract((d.y + .95) / .62) * .62 - .31); col *= 1. - .28 * leaf * (1. - smoothstep(.03, .09, w.x)) * step(abs(q.x), .15) * step(abs(q.y), .24) * step(.0, d.y + .95);
  float up = hRect(d - vec2(0., .62), vec2(.30, .22), w) * step(.5, hh(hSeed * 29.)); col = mix(col, vec3(.03, .035, .04), up); hLamp += vec3(1., .70, .40) * .5 * up * uHomeNight.x * step(hEve.x, .8);
}
void hGarage(inout vec3 col, vec2 p, float half_, vec2 w, float n, vec3 trim) { // p from the middle of the sill
  float kind = floor(mod(hMore.y / 16., 4.)); vec2 d = vec2(p.x, p.y - 1.08); float leaf = hRect(d, vec2(half_, 1.08), w);
  col = mix(col, trim, hRect(vec2(p.x, p.y - 1.14), vec2(half_ + .11, 1.16), w));
  vec3 paint = mix(TRIM_WHITE * .92, mix(vHmPaint.rgb, TRIM_CREAM, .4), step(.68, hh(hSeed * 61.))); if (kind > 1.5) paint = mix(vec3(.10, .055, .030), paint, step(.5, hh(hSeed * 67.)));
  col = mix(col, paint, leaf); if (leaf <= 0.) return;
  float cols = floor(half_ * 2. / .62 + .5), cw = half_ * 2. / cols, near = 1. - smoothstep(.02, .10, w.x);
  vec2 q = vec2(fract((d.x + half_) / cw) * cw - cw * .5, fract((d.y + 1.08) / .54) * .54 - .27), inside = vec2(cw * .5 - .07, .19);
  float panel = hRect(q, inside, w); col *= 1. - leaf * near * (.13 * (hRect(q, inside + .03, w) - panel) + .30 * hLines(d.y + 1.08, .54, .018, w.y));
  float row = step(.54, d.y) * panel * leaf; if (kind > .5) { col = mix(col, vec3(.028, .032, .037), row); hGlass = max(hGlass, row); if (hh(n + hSeed * 83.) < .10) hLamp += vec3(1., .88, .70) * .5 * row * uHomeNight.x; }
}
/** Light a lamp on the wall throws round itself; p from the lamp, metres. */
vec3 hSconce(vec2 p, vec2 w) { float r2 = dot(p * vec2(1., .75), p * vec2(1., .75)); return vec3(1., .62, .30) * (.55 / (1. + r2 * 3.2) * exp(-r2 * .16) + 9. * hRect(p, vec2(.07, .11), w) ); }

/** What a point of a wall shows besides the wall: one window, one garage door, the front door, a lamp. They are drawn once in hSurface(), for the compiler copies a function into every place that calls it. */
vec2 qAt, qHalf, rAt, dAt, sAt; float qId, qGround = 0., rHalf, rId, sLight = 0.; bool qOn = false, qShut = false, rOn = false, dOn = false;
void hAskWindow(vec2 at, vec2 half_, float id, float ground, bool shut) { qOn = true; qAt = at; qHalf = half_; qId = id; qGround = ground; qShut = shut; }

/** Trim and vents over the wall as a colour and its cover; asks for the rest. */
vec4 hWallOf(vec2 p, vec2 w, vec3 trim) {
  float side = mod(hCode, 10.), body = floor(hCode / 10.), L = floor(vHmWall.x * 50. + .5) * .02, H = floor(vHmWall.y * 50. + .5) * .02, px = max(w.x, w.y);
  if (body == 5.) { hAskWindow(vec2(p.x - L * .5, p.y - H * .5), vec2(L * .5 - .12, H * .5 - .18), 90. + side, 1., false); return vec4(0.); }
  // The garage takes all of its wall, or as much as its doors need round the place where the drive meets it: own metres, u along them. Under a low gutter it stands on its drive and not as high as the house: that much lower (sill).
  bool told = mod(hMore.y, 16.) > 7.5; float cars = mod(hMore.y, 4.), place = floor(hMore.y / 64.) / 32., own = place > 0. ? min(L, cars > 2.5 ? 9.2 : cars > 1.5 ? 6.6 : mod(hMore.y, 8.) > 3.5 ? 3.7 : 6.2) : L, gate = clamp(L * place, own * .5 - .4, L - own * .5 + .4), u = place > 0. ? p.x - gate + own * .5 : p.x, sill = told && cars > .5 ? clamp(2.3 - H, 0., .6) : 0.;
  if (p.y < -.06 && !(sill > 0. && u > 0. && u < own && p.y > -.04 - sill)) { hRough = .94; return vec4(vec3(.27, .26, .245) * (.85 + .3 * hN.y), clamp((-.06 - p.y) / max(w.y, .02), 0., 1.)); } // the footing
  float n = max(1., floor(vHmWall.z)), tall = H > 3.6 ? n : 1., hs = H / tall; if (body == 3.) hs = H; // storeys
  // Corner boards, the board under the eave, and the one between brick and siding.
  vec4 over = vec4(trim * .96, hKind < .5 || hKind == 4. ? max(1. - hSpan(p.x - L * .5, L * .5 - .12, w.x), hSpan(p.y - H + .1, .12, w.y)) : 0.);
  if (body == 3.) { if (side == 1.) hAskWindow(vec2(p.x - L * .5, p.y - H + .74), vec2(L * .5 - .36, .56), 60. + floor(hSeed * 9.), 0., false); return over; }
  bool front = side == 1., garage = cars > .5, door = hMore.x > -50., shutters = front && hMore.z > 15.5;
  if (p.y > H - .02) { // the gable above the eave
    if (L > 3. && hh(hSeed * 19. + body) < .7) { vec2 d = vec2(p.x - L * .5, p.y - H - L * .12); float c = clamp(.5 - (length(d * vec2(1., .8)) - .30) / px, 0., 1.) * (1. - .5 * hLines(d.y, .07, .03, w.y)); over = vec4(trim * mix(.96, .9, c), max(over.a, c)); }
    return over;
  }
  float s = clamp(floor(p.y / hs), 0., tall - 1.), v = p.y - s * hs, seed = side * 11. + body * 47. + s * 5., mid = p.x - L * .5;
  if (garage && s < .5 && u > 0. && u < own) {
    float m = u - own * .5; rOn = true; rAt = vec2(m, p.y + .04 + sill); rHalf = min(2.45, own * .5 - .5); rId = 1.;
    if (cars > 1.5 && cars < 2.5) { rAt.x = abs(m) - own * .235; rHalf = min(1.3, own * .22); rId = 1. + step(0., m); } else if (cars > 2.5) { bool small = u > own * .63; rAt.x = u - own * (small ? .81 : .335); rHalf = small ? 1.28 : 2.42; rId = small ? 2. : 1.; }
    if (mod(hEve.y, 4.) > .5) { sLight = .8; sAt = vec2(abs(m) - own * .5 + .32, p.y - 1.75 + sill); }
    return over;
  }
  if (garage && place == 0.) { hAskWindow(vec2(abs(mid) - (L > 5. ? .62 : 0.), v - 1.42), vec2(.44, .70), seed, 0., false); return over; }
  if (body == 2. && front && !door && !garage && !(told && L > 5.2)) { hAskWindow(vec2(mid, v - min(1.40, hs - .88)), vec2(min(.92, L * .26), .76), seed, step(s, .5), shutters && L > 3.6); return over; }
  bool hall = door && s < .5; float at = p.x - hMore.x;
  if (hall) { dOn = true; dAt = vec2(at, p.y + .02); if (mod(hEve.y, 4.) > .5) { sLight = 1.; sAt = vec2(at - .98 * sign(hh(hSeed * 3.) - .5), p.y - 1.8); } }
  // A sliding door to the yard.
  if (side == 2. && s < .5 && body == 0.) { float x = p.x - L * mix(.3, .7, hh(hSeed * 37.)); if (abs(x) < 1.9) { hAskWindow(vec2(x, v - 1.05), vec2(1.15, 1.03), seed + 3., 1., false); return over; } }
  float gap = front ? 2.55 : side == 2. ? 2.9 : 3.8, bays = max(1., floor((L - .5) / gap)), bw = L / bays, i = min(bays - 1., floor(p.x / bw)), x = p.x - (i + .5) * bw, keep = front ? .97 : side == 2. ? .84 : .56;
  if (hall && abs((i + .5) * bw - hMore.x) < 1.55 || garage && s < .5 && abs((i + .5) * bw - gate) < own * .5 + .7 || hh(vec2(i + seed, hSeed * 191.)) > keep || told && bw < 1.5) return over;
  bool wide = side == 2. && !(told && bw < 2.2) && hh(vec2(i, seed + 3.)) < .3; float tiny = side > 2. && hh(vec2(i, seed + 9.)) < .3 ? .62 : 1.;
  hAskWindow(vec2(x, v - min(1.46, hs - .85) - (1. - tiny) * .3), vec2(wide ? .85 : .45, .73 * tiny), seed + i * 3., step(s, .5), shutters && bw > 2.1);
  return over;
}

/** What the strings of light along eave and gable throw on the wall under them. */
vec3 hStrings(vec2 p) {
  float rake = max(0., fract(vHmWall.z) - .2) * 2.; bool gable = rake > .02;
  float side = mod(hCode, 10.), on = side == 1. && hCode < 30. || hCode < 5. && (hmRound(hSeed) || gable && side > 2.) ? floor(mod(gable ? hEve.z / 2. : hEve.z, 2.)) : 0., d = max(0., vHmWall.y + rake * (vHmWall.x * .5 - abs(p.x - vHmWall.x * .5)) - p.y);
  return mean(mod(hEve.w, 8.)) * on * (1.4 / (1. + d * d * 1.6) + .24 * exp(-d * .35)) * ${STRUNG} * min(uHomeFestive, 1.);
}
/** Colour, roughness (hRough), glass (hGlass) and light of its own (hLamp). */
vec3 hSurface() {
  hTake(); vec3 col;
  vec2 p = vHmAt.xy, w = max(vec2(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y)))), 1e-4); float s = floor(vHmAt.z + .5); bool roof = s == S_ROOF;
  bool foot = s == S_WALL && vHmFoot.w > .5 && p.y < .92; if (foot) hKind = floor(vHmFoot.w - .5); // stone or brick to the height of a sill
  vec4 at = s == S_WALL ? stuffNoise(hKind, p) : roof ? vec4(vec2(p.x * .35, p.y * .12) + hSeed * 31., p * .9 + hSeed * 13.) : vec4(p * 1.7 + hSeed * 9., p * 2.); hN = vec2(hn(at.xy), hn(at.zw));
  if (s == S_WALL) {
    vec3 trim = hTrim(); col = hWallStuff(hKind, foot ? vHmFoot.rgb : vHmPaint.rgb, p, max(w.x, w.y), trim); if (vHmFoot.w > .5) col = mix(col, vec3(.42, .40, .36), hSpan(p.y - .95, .035, w.y)); /* the ledge on it */ vec4 over = hWallOf(p, w, trim); col = mix(col, over.rgb, over.a);
    if (rOn) hGarage(col, rAt, rHalf, w, rId, trim); if (dOn) hDoor(col, dAt, w, trim); if (qOn) hWindow(col, qAt, qHalf, w, qId, qGround, qShut, trim); if (sLight > 0.) hLamp += col * hSconce(sAt, w) * uHomeNight.x * sLight;
    hLamp += col * hStrings(p);
  } else if (roof) { col = hRoof(p, w); if (hCode > .5 && (hCode < 1.5 || hmRound(hSeed))) hLamp += col * mean(mod(hEve.w, 8.)) * mod(hEve.z, 2.) * 1.6 / (1. + p.y * p.y * 5.) * ${STRUNG} * min(uHomeFestive, 1.); }
  else { hRough = .55; col = hTrim() * (.93 + .1 * hN.y); }
  return col;
}
`;

const THINGS = /* glsl */ `${TAKES}
vec3 hSurface() {
  hTake(); vec3 col;
  vec2 p = vHmAt.xy, w = max(vec2(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y)))), 1e-4); float s = floor(vHmAt.z + .5); bool roof = s == S_ROOF;
  vec4 at = roof ? vec4(vec2(p.x * .35, p.y * .12) + hSeed * 31., p * .9 + hSeed * 13.) : s == S_WALL || s == S_STACK ? stuffNoise(s == S_STACK ? 1. : hKind, p) : vec4(p * 1.7 + hSeed * 9., p * 2.); hN = vec2(hn(at.xy), hn(at.zw));
  if (s == S_WALL || s == S_STACK) col = hWallStuff(s == S_STACK ? 1. : hKind, vHmPaint.rgb, p, max(w.x, w.y), hTrim());
  else if (roof) col = hRoof(p, w);
  else if (s == S_TRIM) { hRough = .55; col = hTrim() * (.93 + .1 * hN.y); }
  else if (s == S_SLAB) { hRough = .92; col = vHmPaint.rgb * (.86 + .28 * hN.x); }
  else if (s == S_WOOD) { hRough = .85; col = vHmPaint.rgb * mix(.95, mix(1.08, .62, hLines(p.x, .145, .012, w.x) * 4.), 1. - smoothstep(.04, .12, w.x)) * (.85 + .3 * hh(floor(p.x / .145))); }
  else { hRough = .14; vec2 c = abs(fract(p / vec2(1.0, 1.65)) - .5); col = mix(vHmPaint.rgb, vec3(.30), step(.485, max(c.x, c.y)) * (1. - smoothstep(.02, .06, w.x))); }
  return col;
}
`;

const drawn = (key, pieces, draw, fragment) => ({ key, vertex: `attribute float aHome; attribute vec4 aPart;\n${SHARED}${pieces}${MAIN(draw)}`, call: 'hmVertex(int(aHome + .5), position, aPart)', fragment, noise: '.6 * hN.x + .4 * hN.y', own: 'hSeed' });
/** For createHomeMaterials() of house-material.js, two programs, for one alone keeps a player waiting: walls and roofs, and near by the porch, the chimney and the deck. */
export const HOUSE = drawn('homes-5', PRISMS, 'if (e < P_PORCHROOF) hmPrismPiece(e, a, b, k); else { hmPrism(0); hmBay(e, a, b); }', WALLS), HOUSE_PARTS = drawn('homes-parts', CHIMNEYS + PIECES, 'hmOther(e, a, b, int(part.y + .5));', THINGS);

