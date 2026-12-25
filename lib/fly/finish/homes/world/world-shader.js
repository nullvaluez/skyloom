import { Vector3, Vector4 } from 'three';
import { HOME_ROW, TOOLS, WALL_STUFF } from '../house-shader.js';
import { COVER_GLSL, STUFF_GLSL } from '../towers/tower-shader.js';
import { BODY, DECK, ETERNIT, LOOK, NOTE, OUTSIDE, PANE, RAIL, STEP2, STEP_H, TOP } from './kinds.js';
import { AT } from './model.js';

/**
 * The houses of the world, for ../house-material.js: from the same rows as those of North America, but with bodies under
 * any roof, wings that may stand on them or lie round them as a roof of their own, balconies, tanks and collectors.
 * Own frame as in ../house-shader.js: x to the right of somebody on the street who looks at the house, y up from the floor, z to the street.
 */
const list = (prefix, table, end) => Object.entries(table).map(([k, v]) => `#define ${prefix}_${k.toUpperCase()} ${v}${end}`).join('\n');
const SURFACE = list('U', { wall: 1, roof: 2, deck: 3, trim: 4, plain: 5, stack: 6, rail: 7, wood: 8, panel: 9, tank: 10 }, '.');

const HEAD = /* glsl */ `
attribute float aHome; attribute vec4 aPart;
${HOME_ROW}
${list('B', BODY, 'u')}
${list('L', LOOK, 'u')}
${list('TP', TOP, 'u')}
${list('NT', NOTE, 'u')}
${list('OS', OUTSIDE, 'u')}
${list('A', AT, '')}
${SURFACE}
varying vec2 vWdAt; // place on the surface, metres
flat varying vec4 vWdPaint, vWdOther, vWdSize, vWdTrim, vWdLeaf, vWdDoor, vWdPane; // paint, seed; second paint, its kind; length, height, storeys, kind; paint of the trim, windows; of the shutters, there are some; of the door, its place on the wall; the window (PANES)
flat varying float vWdFrom; // from what height on the second stuff
uniform vec4 uWdPanes[9]; uniform vec3 uWdTrims[8], uWdShuts[8];
flat varying vec4 vWdWhat; // what surface, which side of the house (1 front, 2 back, 3 left, 4 right) + 10 a body, evening, lamp and candles
vec3 hP, hN, wInk; vec2 wAt, wWhat; vec4 wSize; uint wF, wTop, wLook, wOut; float wPar;
bool wIs(uint set, uint bit) { return (set & bit) != 0u; }
void wFold() { hP = vec3(0., -30., 0.); hN = vec3(0., 1., 0.); wAt = wWhat = vec2(0.); wSize = vec4(0.); wInk = vec3(0.); }

/** Takes a body in hand: 0 the house, 1 and 2 its wings, 3 what stands behind it. */
void wPrism(int part) {
  pOn = true; pOver = b0(hR3.y) * .01; pVerge = b1(hR3.y) * .01; pS = hmPitch; pY0 = -hmFloor - 2.4; pC = vec2(0.);
  if (part == 0) { wF = hmForm; pX = !wIs(wF, B_BACK); pL = (pX ? hmW : hmD) * .5; pB = (pX ? hmD : hmW) * .5; pY1 = hmH; if (wIs(wLook, L_OPEN)) pY0 = -.3; }
  else if (part < 3) {
    uint q = part == 1 ? hR1.x : hR1.y; wF = part == 1 ? hR3.x >> 16 & 255u : hR3.x >> 24; pOn = wIs(wF, B_ON);
    float w = b1(q) * ${STEP2}, d = (part == 1 ? b0(hR3.x) : b1(hR3.x)) * ${STEP2}; pC = vec2(s0(q) * ${STEP2}, hmD * .5 + s2(q) * ${STEP2} - d * .5);
    pX = !wIs(wF, B_BACK); pL = (pX ? w : d) * .5; pB = (pX ? d : w) * .5; pY1 = b3(q) * ${STEP_H};
  } else { uint q = hR3.w; float w = b1(q) * .06, out_ = b2(q) * .05; wF = B_BACK | B_ON; pOn = w > .5; pX = false; pC = vec2(s0(q) * .1, -hmD * .5 - out_ * .5 + .2); pL = out_ * .5 + .2; pB = w * .5; pY1 = min(hmH - .2, 2.6); pS *= .8; pOver *= .7; }
  bool deck = wIs(hmForm, B_FLAT); wPar = 0.;
  if (wIs(wF, B_FLAT)) { pOver = pVerge = 0.; wPar = deck ? hmPitch : .3; if (part == 2) wPar = min(wPar, .3); } else if (deck) { pS = .34; pOver = max(pOver, .25); pVerge = .2; }
  if (wIs(wF, B_HIP | B_LANTERN) && !wIs(wF, B_HALF) && pL < pB) { pX = !pX; float t = pL; pL = pB; pB = t; }
}
/** Height of the roof of the body in hand, so far from its ridge. */
float wRoofAt(float q) { return wIs(wF, B_FLAT) ? pY1 : pY1 + (pB - abs(q)) * pS; }
/** From along the ridge, up and across to the house's own frame. */
vec3 wTurn(vec3 v) { return pX ? v : v.zyx; }

`;

const BODIES = /* glsl */ `
/** Corner (a, b) of piece e of a body. One way through, folded at the end: the compiler follows every return. */
void wPiece(int e, float a, float b, int part) {
  wPrism(part); bool off = !pOn || part == 1 && wIs(wLook, L_GALLERY) && e < 6;
  float s = (e & 1) == 1 ? 1. : -1., T = .12, p = 0., q = 0., y = 0., u = 0., v = 0., surf = U_WALL, m = a * 2. - 1., kind = b0(hR2.x), slant = sqrt(1. + pS * pS); vec3 n = vec3(0., 1., 0.); wInk = hmRgb(hR2.x);
  if (wIs(wF, B_ROUND)) { // eight walls and a cone
    int i = e & 7; float t = (float(i) + a) * .7853982, r = e < 8 ? pB : b < .5 ? pB + pOver : 0.; y = e < 8 ? mix(pY0, pY1 + .1, b) : b < .5 ? pY1 - pOver * pS + T : pY1 + pB * pS + T;
    hP = vec3(pC.x + cos(t) * r, y, pC.y + sin(t) * r); hN = normalize(vec3(cos(t), e < 8 ? 0. : 1. / max(.2, pS), sin(t)));
    wAt = e < 8 ? vec2((float(i) + a) * pB * .785, y) : vec2((float(i) + a) * pB * .785 * (b < .5 ? 1. : .2), b * (pB + pOver) * slant); wWhat = vec2(e < 8 ? U_WALL : U_ROOF, e < 8 ? (i == 1 || i == 2 ? 1. : 4.) : 0.); wSize = vec4(pB * 6.28, e < 8 ? pY1 : (pB + pOver) * slant, 1., e < 8 ? kind : b0(hR2.z)); if (e > 7) wInk = hmRgb(hR2.z);
  } else {
  bool hip = wIs(wF, B_HIP), half_ = wIs(wF, B_HALF), vault = half_ && wIs(wF, B_LANTERN), lantern = wIs(wF, B_LANTERN) && !vault, flat_ = wIs(wF, B_FLAT), shed = wIs(wF, B_SHED);
  float rise = 2. * pB * pS, top = flat_ ? pY1 + wPar : pY1 + .1;
  if (e < 4) { // the walls: along the ridge, and across it
    if (e < 2) { p = m * pL; q = s * pB; if (shed && e == 1) top = pY1 + rise; n = vec3(0., 0., s); u = pX == (s > 0.) ? pL + p : pL - p; } else { p = s * pL; q = m * pB; if (!flat_) top = pY1; n = vec3(s, 0., 0.); u = pX == (s > 0.) ? pB - q : pB + q; }
    y = v = mix(pY0, top, b); wSize = vec4(e < 2 ? 2. * pL : 2. * pB, pY1, 0., kind);
  } else if (flat_) { // a deck and its parapet
    float t = .22; surf = U_PLAIN;
    if (e < 6) { p = s * (pL - t); q = m * (pB - t); y = mix(pY1, top, b); n = vec3(-s, 0., 0.); u = q; v = y; }
    else if (e < 8) { p = m * (pL - t); q = s * (pB - t) * (1. - b); y = pY1 + .02; surf = U_DECK; u = p + pL; v = q + pB; wSize = vec4(2. * pL, 2. * pB, 0., 0.); }
    else if (e < 10) { p = m * (pL - t); q = s * (pB - t); y = mix(pY1, top, b); n = vec3(0., 0., -s); u = p; v = y; }
    else if (e < 12) { p = m * pL; q = s * (pB - t * b); y = top; u = p; v = q; } else if (e < 14) { p = s * (pL - t * b); q = m * pB; y = top; u = q; v = p; } else off = true;
  } else if (shed) { // one slope
    float end = pL + pVerge;
    if (e < 6) { p = s * pL; q = m * pB; y = v = pY1 + b * a * rise; n = vec3(s, 0., 0.); u = pX == (s > 0.) ? pB - q : pB + q; wSize = vec4(2. * pB, pY1, 0., kind); }
    else if (e == 6) { p = m * end; q = mix(-pB - pOver, pB + pOver, b); y = pY1 + (q + pB) * pS + T; n = normalize(vec3(0., 1., -pS)); surf = U_ROOF; u = p + end; v = (q + pB + pOver) * slant; wSize = vec4(2. * end, 2. * (pB + pOver) * slant, 0., b0(hR2.z)); }
    else if (e > 9 && e < 14) { bool eave = e < 12; p = (eave ? m : s) * end; q = (eave ? s : m) * (pB + pOver); y = pY1 + (q + pB) * pS + T - (1. - b) * .2; n = eave ? vec3(0., 0., s) : vec3(s, 0., 0.); surf = U_TRIM; u = eave ? p : q; v = b * .2; } else off = true;
  } else {
    // k: where the roof breaks, as a share of its depth from the ridge; there its height is yk, and in_ how far the gable stands.
    float eaveY = pY1 - pOver * pS + T, k = vault ? .6 : half_ ? .42 : lantern ? .5 : 0., ridgeY = pY1 + pB * pS + T, yk = pY1 + (vault ? .8 : 1. - k) * pB * pS + T, end = pL + (hip || lantern ? pOver : pVerge), in_ = lantern ? pL - pB * (1. - k) : pL, wide = pB + pOver;
    if (e < 6) { off = off || hip; p = s * (lantern ? in_ - .25 : pL); q = m * mix(lantern ? k * pB : pB, half_ ? k * pB : 0., b); y = v = b < .5 ? (lantern ? yk - T : pY1) : half_ ? yk - T : ridgeY - T; n = vec3(s, 0., 0.); u = pX == (s > 0.) ? pB - q : pB + q; wSize = vec4(2. * pB, pY1, 0., kind); }
    else if (e < 8) { q = s * mix(wide, k * pB, b); y = b < .5 ? eaveY : k > 0. ? yk : ridgeY; p = m * (b < .5 ? end : hip ? pL - pB : lantern ? in_ : end); n = normalize(vec3(0., 1., s * (vault ? (yk - eaveY) / max(.1, wide - k * pB) : pS))); surf = U_ROOF; u = p + end; v = (wide - abs(q)) * slant; }
    else if (e < 10) { off = off || vault || !(hip || half_ || lantern); float from = half_ ? k * pB : wide, to = lantern ? k * pB : 0., at = mix(from, to, b); q = m * at; y = b < .5 ? (half_ ? yk : eaveY) : lantern ? yk : ridgeY; p = s * (b < .5 ? end : hip ? pL - pB : half_ ? end - k * pB : in_); n = normalize(vec3(s * pS, 1., 0.)); surf = U_ROOF; u = q + wide; v = (wide - at) * slant; }
    else if (e < 12) { q = s * wide; p = m * end; y = eaveY - (1. - b) * .2; n = vec3(0., 0., s); surf = U_TRIM; u = p; v = b * .2; }
    else if (k > 0. && e < 14) { q = s * k * pB * (1. - b); y = b < .5 ? yk : ridgeY; p = m * (lantern ? in_ + .35 : b > .5 && !vault ? end - k * pB : end); n = normalize(vec3(0., 1., s * (vault ? (ridgeY - yk) / (k * pB) : pS))); surf = U_ROOF; u = p + end; v = (wide - abs(q)) * slant; } // over the break
    else if (hip || lantern) { off = off || e < 14; p = s * end; q = m * wide; y = eaveY - (1. - b) * .2; n = vec3(s, 0., 0.); surf = U_TRIM; u = q; v = b * .2; }
    else if (half_) off = true;
    else { int i = e - 12; s = i < 2 ? -1. : 1.; float w = (i & 1) == 0 ? -1. : 1.; p = s * end; q = w * wide * (1. - a); y = mix(eaveY, ridgeY, a) - (1. - b) * .24; n = vec3(s, 0., 0.); surf = U_TRIM; u = q; v = b * .2; }
    if (surf == U_ROOF) wSize = vec4(2. * end, wide * slant, 0., b0(hR2.z));
  }
  hP = wTurn(vec3(p, y, q)); hP.xz += pC; hN = wTurn(n); wAt = vec2(u, v); float side = 0.;
  if (surf == U_WALL) { side = hN.z > .5 ? 1. : hN.z < -.5 ? 2. : hN.x < 0. ? 3. : 4.; wSize.z = max(1., floor(pY1 * max(1., mod(b3(hR0.w), 16.)) / hmH + .3)) + (flat_ ? 100. : 0.); } else if (surf == U_ROOF || surf == U_DECK) wInk = hmRgb(hR2.z); // + 100: a parapet over it, no gable
  wWhat = vec2(surf, side + 10. * float(part));
  }
  if (off) wFold();
}

`;

/** For what stands on a roof. */
const BOX = /* glsl */ `
/** A box round mid, turned by (c, s); sides 0 -z, 1 +z, 2 -x, 3 +x, 4 top. */
void wBox(int k, float a, float b, vec3 mid, vec3 half_, vec2 turn, float surf, float kind, vec3 paint) {
  vec2 c = vec2(a, b) * 2. - 1.; vec3 q, n;
  if (k < 2) { float s = k == 1 ? 1. : -1.; q = vec3(c.x, c.y, s); n = vec3(0., 0., s); wAt = (c + 1.) * half_.xy; } else if (k < 4) { float s = k == 3 ? 1. : -1.; q = vec3(s, c.y, c.x); n = vec3(s, 0., 0.); wAt = (c + 1.) * half_.zy; } else { q = vec3(c.x, 1., c.y); n = vec3(0., 1., 0.); wAt = (c + 1.) * half_.xz; }
  q *= half_; hP = mid + vec3(q.x * turn.x - q.z * turn.y, q.y, q.x * turn.y + q.z * turn.x); hN = vec3(n.x * turn.x - n.z * turn.y, n.y, n.x * turn.y + n.z * turn.x);
  wWhat = vec2(surf, k == 4 ? 1. : 0.); wSize = vec4(2. * half_.x, 2. * half_.y, 0., kind); wInk = paint;
}
`;

const PARTS = /* glsl */ `${BOX}
/** Piece e of what a house has besides its bodies, the i-th of its like. One body is taken in hand and one box is made for all of them, and there is one way out: the compiler copies what is called and follows every return to the end. */
void wDetail(int e, float a, float b, int i) {
  bool chimney = e < A_TANK, tank = !chimney && e < A_SOLAR, solar = e >= A_SOLAR && e < A_PANELS, panels = e >= A_PANELS && e < A_DORMER, dormer = e >= A_DORMER && e < A_BALCONY, balcony = e >= A_BALCONY && e < A_PORCH, porch = e >= A_PORCH && e < A_POST, post = e >= A_POST && e < A_STEPS, on = false, box = false;
  bool gallery = wIs(wLook, L_GALLERY), stilts = wIs(wLook, L_OPEN), veranda = wIs(wOut, OS_PORCH); wPrism(tank ? 2 : post && gallery ? 1 : 0); bool deck = wIs(hmForm, B_FLAT);
  vec3 wall = hmRgb(hR2.x), roof = hmRgb(hR2.z), wood = mix(vec3(.105, .058, .030), vec3(.17, .10, .052), fract(hmSeed * 13.)), mid = vec3(0.), half_ = vec3(0.), P = vec3(0.), N = vec3(0., 1., 0.), ink = wall; vec2 turn = vec2(1., 0.), A = vec2(0.); vec4 size = vec4(1.); int k = 0;
  float m = a * 2. - 1., n = float(i), hs = hmH / max(1., mod(b3(hR0.w), 16.)), dice = fract(hmSeed * 23.), surf = U_PLAIN, what = 0., kind = 0., cover = b0(hR2.z), deep = b1(hR1.z) * .02, wide = b3(hR1.z) / 255. * hmW, rail = floor(mod(b2(hR1.z), 16.)), off = wide < hmW * .8 ? (hmW - wide) * .5 * (fract(hmSeed * 41.) < .5 ? -1. : 1.) : 0., z0 = hmD * .5, z1 = z0 + deep, w2 = wide * .5;
  vec2 south = vec2(-hmFront.x, hmFront.y) * (wIs(hmMarks, NT_SOUTH) ? -1. : 1.), to = pX ? south.yx : south, side = vec2(-south.y, south.x); float sunny = to.x < 0. ? -1. : 1.; // the slope the noon sun reaches
  if (chimney) {
    int at = int(b0(hR1.w) + .5); on = box = at > 0 && (i == 0 || wIs(wTop, TP_TWO)); k = e - A_CHIMNEY; float r = max(.18, b1(hR1.w) * .01), brick = step(.45, fract(hmSeed * 9.1)), d = fract(hmSeed * 5.);
    vec2 c = deck ? vec2(pL - .7, -pB + .7) : at < 3 ? vec2((at == 1 ? -1. : 1.) * (pL - .55), 0.) : vec2((d - .5) * pL, at == 3 ? -.25 : (d < .5 ? -1. : 1.) * pB * .45); if (i == 1) c.x = -c.x; float foot = wRoofAt(c.y) - 1., top = deck ? pY1 + wPar + .9 : at == 4 ? foot + 2.6 : pY1 + pB * pS + .95;
    mid = wTurn(vec3(c.x, (foot + top) * .5, c.y)); half_ = vec3(r, (top - foot) * .5, r * .8); surf = U_STACK; ink = mix(wall * .9, vec3(.20, .095, .07), brick);
  } else if (tank) { // on the head of the stairs, or in a corner on feet
    on = deck && wIs(wTop, TP_TANK); vec2 c = pOn ? pC : vec2(-hmW, -hmD) * .5 + 1.3; float up = pOn ? pY1 + .1 : hmH + .35, r = mix(.52, .72, dice), high = mix(.95, 1.45, fract(hmSeed * 37.)); k = e - A_TANK; bool lid = k > 5; float t = lid ? (k == 6 ? 0. : 3.1415927) + (a < .5 ? (b < .5 ? 0. : 1.0471976) : (b < .5 ? 3.1415927 : 2.0943951)) : (float(k) + a) * 1.0471976;
    P = vec3(c.x + cos(t) * r, up + (lid ? high : b * high), c.y + sin(t) * r); N = lid ? vec3(0., 1., 0.) : vec3(cos(t), 0., sin(t)); A = lid ? vec2(cos(t), sin(t)) * r : vec2((float(k) + a) * r, b * high); surf = U_TANK; ink = wIs(wTop, TP_BLACK) ? vec3(.022) : dice < .4 ? vec3(.58, .59, .58) : dice < .7 ? vec3(.055, .17, .36) : vec3(.42, .44, .45);
  } else if (solar) {
    on = wIs(wTop, TP_SOLAR); vec2 q = vec2((dice - .5) * pL, sunny * pB * .42), c = deck ? vec2(hmW * .5 - 1.8, (dice - .5) * (hmD - 4.)) : pX ? q : q.yx; float up = deck ? pY1 : wRoofAt(q.y) + .1; k = e - A_SOLAR - 1; box = k >= 0; surf = box ? U_TANK : U_PANEL; vec2 at = box ? c - south * .85 : c + side * m * .98 + south * mix(.85, -.65, b);
    P = vec3(at.x, up + mix(.2, 1.35, b), at.y); N = normalize(vec3(south.x * .62, .78, south.y * .62)); A = vec2(m * .98 + 1., b * 1.9); mid = vec3(at.x, up + 1.5, at.y); half_ = vec3(.92, .27, .27); turn = side; ink = box ? (dice < .7 ? vec3(.60, .61, .60) : vec3(.36, .38, .40)) : vec3(.018, .022, .034);
  } else if (panels) {
    on = !deck && wIs(wTop, TP_PANELS); float v = mix(.2, .82, b); vec2 q = vec2(mix(-.68, .55, a) * pL, sunny * mix(pB, 0., v)); P = wTurn(vec3(q.x, wRoofAt(q.y) + .24, q.y)); N = wTurn(normalize(vec3(0., 1., sunny * pS))); A = vec2(q.x + pL, v * pB * sqrt(1. + pS * pS)); surf = U_PANEL; ink = vec3(.012, .016, .030);
  } else if (dormer) { // on the slope to the street, or on both sides of a house whose gable looks at it. Kinds: a gable, a flap, a box
    float many = floor(mod(b2(hR1.w), 16.)), sort = floor(b2(hR1.w) / 16.), w = b3(hR1.w) * .02, g = sort < .5 ? 1. : 0., sd = pX || (i & 1) == 0 ? 1. : -1., of = pX ? many : ceil(many * .5), at = pX ? n : float(i / 2), slope = max(.3, pS), x0 = (at - (of - 1.) * .5) * 2. * pL / (of + .5), q0 = pB * .74, yb = wRoofAt(q0), tall = min(1.42, (pY1 + pB * pS - yb) * .72), yt = yb + tall, yr = yt + g * w * .46, q1 = q0 - tall / slope, q2 = q0 - (yr - yb) / slope;
    k = e - A_DORMER; on = n < many && pS >= .3 && (g > .5 || k < 4); float s = k == 1 || k == 3 ? -1. : 1.; vec3 v, o; size = vec4(w, tall, 1., 3.); what = 51.;
    if (k == 0) { v = vec3(x0 + m * w * .5, mix(yb, yt, b), q0); o = vec3(0., 0., 1.); A = vec2(a * w, b * tall); surf = U_WALL; }
    else if (k < 3) { v = vec3(x0 + s * w * .5, b < .5 ? mix(yb, yt, a) : yt, mix(q0, q1, a)); o = vec3(s, 0., 0.); }
    else if (k < 5) { float z = mix(q0 + .22, sort < 1.5 ? max(.2, (pY1 + pB * pS - yt - .4 * pS * q0) / (.6 * slope)) : q1, b), lean = sort < 1.5 ? pS * .4 : 0.; v = g > .5 ? vec3(x0 + s * (w * .5 + .14) * (1. - b), mix(yt - .08, yr, b) + .06, mix(q0 + .2, b < .5 ? q1 : q2, a)) : vec3(x0 + m * (w * .5 + .14), yt + .07 + (q0 - z) * lean, z); o = normalize(g > .5 ? vec3(s * .92, 1., 0.) : vec3(0., 1., lean)); A = vec2(a * 2., b * 1.6); surf = U_ROOF; size.w = cover; }
    else { v = vec3(x0 + m * w * .5 * (1. - b), mix(yt, yr, b), q0); o = vec3(0., 0., 1.); }
    v.z *= sd; o.z *= sd; P = wTurn(v); N = wTurn(o); ink = surf == U_ROOF ? roof : sort > 1.5 ? vec3(.62, .62, .60) : wall;
  } else if (balcony) {
    on = wIs(wOut, i == 0 ? OS_FIRST : OS_SECOND); k = e - A_BALCONY; box = k < 4; float y = hs * (n + 1.) - .02, s = k == 5 ? -1. : 1.; bool boards = rail > .5 && rail < 1.5; mid = vec3(off, y - .09, z0 + deep * .5); half_ = vec3(w2, .09, deep * .5); if (k == 0) k = 4; else if (k == 4) k = 9;
    P = k == 9 ? vec3(off + m * w2, y + b * .98, z1) : vec3(off + s * w2, y + b * .98, mix(z0, z1, a)); N = k == 9 ? vec3(0., 0., 1.) : vec3(s, 0., 0.); A = vec2(a * (k == 9 ? wide : deep), b * .98); size = vec4(wide, .98, 0., rail); surf = box ? (boards ? U_WOOD : U_PLAIN) : U_RAIL; ink = boards ? wood * 1.1 : box || rail < .5 ? wall : rail < 2.5 ? vec3(.03) : vec3(.62, .60, .55);
  } else if (porch) {
    on = veranda; k = e - A_PORCH; float ya = min(hs + .05, 3.05), yb = ya - .16 * deep - .1, h2 = w2 + .2, zb = z1 + .3, s = k == 2 ? -1. : 1.; bool top = k == 0; ink = roof; surf = top ? U_ROOF : U_TRIM; size = vec4(wide, deep, 0., cover == ${DECK}. ? 9. : cover);
    P = top ? vec3(off + m * h2, mix(yb, ya, b), mix(zb, z0 - .05, b)) : k == 1 ? vec3(off + m * h2, yb - .16 * (1. - b), zb) : vec3(off + s * h2, mix(yb - .16, mix(yb, ya, a), b), mix(zb, z0, a)); N = top ? normalize(vec3(0., 1., .18)) : k == 1 ? vec3(0., 0., 1.) : vec3(s, 0., 0.); A = top ? vec2(a * wide, b * deep) : vec2(a * wide, b * .16);
  } else if (post) { // under the house, round its gallery, before its porch, or those of a storey to come
    float row = floor(n / 4.) * 2. - 1., col = mod(n, 4.) / 3. * 2. - 1., many = clamp(floor(wide / 2.6 + .5) + 1., 2., 6.), r = .1, y0 = -hmFloor, y1 = 2.6; vec2 h = vec2(hmW, hmD) * .5 - .15, c; bool stubs = wIs(wTop, TP_STUBS) && deck && fract(hmSeed * 7. + n * .37) > .25; ink = wood * .8;
    if (gallery) { h = (pX ? vec2(pL, pB) : vec2(pB, pL)) - .25; c = pC + vec2(col, row) * h; y1 = pY1 - .05; on = pOn; } else { c = vec2(col, row) * h; on = stilts || veranda && n < many || stubs;
      if (stilts) { y0 -= 1.2; y1 = -.2; r = .12; } else if (veranda) { c = vec2(off + mix(-1., 1., n / (many - 1.)) * (w2 - .1), z1); y0 -= .2; y1 = min(hs + .05, 3.05) - .16 * deep - .1; r = .07; if (deck) ink = wall * .9; } else { y0 = hmH; y1 = hmH + hmPitch + .55 + .7 * fract(hmSeed * 31. + n * .23); r = .14; ink = vec3(.27, .255, .235); } }
    box = true; k = e - A_POST; mid = vec3(c.x, (y0 + y1) * .5, c.y); half_ = vec3(r, (y1 - y0) * .5, r); surf = U_WOOD; kind = 1.;
  } else { // a stair along the side wall up to the next floor
    on = wIs(wTop, TP_STEPS); k = e - A_STEPS; float s = fract(hmSeed * 17.) < .5 ? -1. : 1., x0 = hmW * .5 - .02, long_ = min(hmD - .6, hs * 1.35), foot = -hmFloor - .3, z = long_ * .5; what = k == 0 ? 7. : 0.;
    P = k == 0 ? vec3(s * (x0 + a * 1.05), mix(foot, hs, b), mix(-z, z, b)) : k == 1 ? vec3(s * (x0 + 1.05), b < .5 ? foot : mix(foot, hs, a), mix(-z, z, a)) : vec3(s * (x0 + a * 1.05), mix(foot, hs, b), z); N = k == 0 ? normalize(vec3(0., 1., -.74)) : k == 1 ? vec3(s, 0., 0.) : vec3(0., 0., 1.); A = k == 0 ? vec2(a, b * long_) : vec2(a * long_, P.y);
  }
  if (box) wBox(k, a, b, mid, half_, turn, surf, kind, ink); else { hP = P; hN = N; wAt = A; wWhat = vec2(surf, what); wSize = size; wInk = ink; }
  if (!on) wFold();
}

`;

/** draw: puts one corner of the model in place, by wPiece or wDetail. */
const MAIN = (draw) => /* glsl */ `
bool wdVertex(int id, vec3 piece, vec4 part) {
  wFold(); if (!hmRead(id)) return false; wLook = hR0.w >> 28; if (!wIs(wLook, L_WORLD)) return false; wTop = hR3.y >> 16 & 255u; wOut = hR1.z & 255u;
  int e = int(piece.x + .5); ${draw};
  if (hP.y > -20.) { float y = hP.y + hmFloor + 2.4; hP.y = y * mix(.02, 1., hmRise) - hmFloor - 2.4 * mix(.02, 1., hmRise); }
  hP = vec3((hP.x * hmFront.y + hP.z * hmFront.x) * uHomeK, hP.y, (-hP.x * hmFront.x + hP.z * hmFront.y) * uHomeK);
  hN = normalize(vec3((hN.x * hmFront.y + hN.z * hmFront.x) / uHomeK, hN.y, (-hN.x * hmFront.x + hN.z * hmFront.y) / uHomeK));
  return true;
}
void hmPass() {
  vWdAt = wAt; vWdPaint = vec4(wInk, hmSeed); vWdOther = vec4(hmRgb(hR2.y), b0(hR2.y)); vWdSize = wSize;
  float from = wIs(wLook, L_UPPER) && wWhat.y < 10. ? hmH / max(1., mod(b3(hR0.w), 16.)) - .05 : wIs(hmMarks, NT_GABLES) ? hmH + .02 : 99.;
  uint t = hR2.w; float pane = b3(t); vWdFrom = from; vWdPane = uWdPanes[int(pane)]; vWdTrim = vec4(uWdTrims[int(b0(t)) & 7], pane); vWdLeaf = vec4(uWdShuts[int(b2(t)) & 7], wIs(hmMarks, NT_SHUTTERS) ? 1. : 0.); vWdDoor = vec4(uWdShuts[int(b1(t)) & 7], hmW * mix(.28, .72, fract(hmSeed * 29.)));
  vWdWhat = vec4(wWhat, b0(hR3.z) / 255., b3(hR3.z));
}`;

/** Half width and height of a window, height of its middle over the floor, metres a bay: in the order of PANE. */
const PANES = [[0.52, 0.68, 1.62, 2.6], [0.30, 0.40, 1.75, 3.1], [0.82, 0.58, 1.60, 3.2], [0.50, 0.78, 1.60, 2.8], [0.42, 0.64, 1.62, 1.75], [0.88, 0.60, 1.45, 3.0], [0.78, 0.78, 1.55, 2.7], [0.46, 0.70, 1.55, 2.5], [0.42, 0.80, 1.65, 3.2]];
const TRIMS = [[0.74, 0.73, 0.70], [0.58, 0.52, 0.41], [0.085, 0.052, 0.030], [0.36, 0.33, 0.28], [0.060, 0.17, 0.36], [0.055, 0.15, 0.09], [0.03, 0.03, 0.03], [0.23, 0.045, 0.03]];
/** Shutters and doors: green, brown, blue, grey, red, white, pale green, ochre. */
const SHUTS = [[0.045, 0.10, 0.06], [0.09, 0.05, 0.028], [0.07, 0.19, 0.34], [0.22, 0.23, 0.23], [0.17, 0.04, 0.03], [0.62, 0.62, 0.59], [0.20, 0.30, 0.24], [0.35, 0.22, 0.08]];

const TAKES = /* glsl */ `
${SURFACE}
${list('PN', PANE, '.')}
${list('RL', RAIL, '.')}
varying vec2 vWdAt; flat varying vec4 vWdPaint, vWdOther, vWdSize, vWdTrim, vWdLeaf, vWdDoor, vWdPane, vWdWhat; flat varying float vWdFrom;
uniform vec4 uHomeNight; // how dark it is, share of lit rooms at this hour, wet, seconds
float hSeed, hRough = .85, hGlass = 0.; vec3 hLamp = vec3(0.); vec2 hN;
${TOOLS}
${COVER_GLSL}
`;

/** Walls and what is over them. */
const WALLS = /* glsl */ `${TAKES}
${WALL_STUFF}
${STUFF_GLSL}
/** What a point of a wall shows: its stuff, a door, and the window it lies in or beside. One way through, without a return on the way: the compiler follows each of them to the end. */
vec3 wdWall(vec2 p, vec2 w, float code) {
  float side = mod(code, 10.), body = floor(code / 10.), L = vWdSize.x, H = vWdSize.y, n = max(1., mod(floor(vWdSize.z + .5), 100.)), hs = H / n, upper = step(vWdFrom, p.y), kind = vWdTrim.w; bool above = p.y > H - .02, gable = above && vWdSize.z < 50.;
  float stuff = floor(mix(vWdSize.w, vWdOther.w, upper) + .5); vec3 ink = mix(vWdPaint.rgb, vWdOther.rgb, upper), trim = vWdTrim.rgb; vec4 q = stuffNoise(stuff, p); hN = vec2(hn(q.xy), hn(q.zw));
  vec3 col = twStuff(stuff, ink, mix(trim * .9, vWdPaint.rgb, upper), p, max(w.x, w.y));
  float s = clamp(floor(p.y / hs), 0., n - 1.), v = p.y - s * hs, at = p.x - vWdDoor.w, front = side == 1. && body < 1.5 && s < .5 ? 1. : 0.; vec4 P = vWdPane; float gap = P.w * (side > 2. ? 1.35 : side == 2. ? 1.1 : 1.), bays = max(1., floor((L - .5) / gap)), bw = L / bays, i = min(bays - 1., floor(p.x / bw)), id = side * 11. + body * 47. + s * 5. + i * 3.;
  float keep = side == 1. ? .95 : side == 2. ? .82 : .55, there = step(P.x * 2. + .35, bw) * step(hh(vec2(id, hSeed * 191.)), keep) * (1. - front * step(abs((i + .5) * bw - vWdDoor.w), .75 + P.x)); vec2 d = vec2(p.x - (i + .5) * bw, v - min(P.z, hs * .56)), half_ = min(P.xy, vec2(9., hs * .34)); float shut = vWdLeaf.w * step(2. * P.x + 1., bw);
  if (gable) { d = vec2(p.x - L * .5, p.y - H - .95); half_ = vec2(.42, .52); there = step(5.4, L); kind = 0.; shut = 0.; }
  if (above && !gable) there = front = 0.;
  col *= 1. - .16 * smoothstep(1.2, 0., p.y) * hN.y - .26 * smoothstep(H - .75, H - .05, p.y) * step(p.y, H); // splashes, and the eave's own shade
  col = mix(col, trim, (1. - hSpan(p.x - L * .5, L * .5 - .11, w.x)) * .9 * step(p.y, H) * (stuff == 6. || stuff == 4. ? 1. : 0.)); // corner boards
  col = mix(col, trim, front * hRect(vec2(at, p.y - 1.12), vec2(.62, 1.16), w)); col = mix(col, vWdDoor.rgb * mix(1., .75, hLines(at, .2, .02, w.x)), front * hRect(vec2(at, p.y - 1.05), vec2(.5, 1.05), w));
  hLamp += col * vec3(1., .66, .34) * .5 * front * exp(-at * at - (p.y - 2.) * (p.y - 2.)) * uHomeNight.x * step(.4, vWdWhat.z);
  // The window. deep: a hole in a thick wall; wide: a sliding one; carved: a frame a hand wide.
  float deep = kind == PN_DEEP ? 1. : 0., wide = kind == PN_SLIDER || kind == PN_PAPER ? 1. : 0., carved = kind == PN_CARVED ? 1. : 0.; vec3 leaf = vWdLeaf.rgb * mix(1., .72 + .5 * step(.4, fract(d.y / .07)), 1. - smoothstep(.02, .08, w.y));
  if (kind == PN_ARCHED && d.y > half_.y - half_.x) d = vec2(length(vec2(d.x, d.y - half_.y + half_.x)), 0.);
  col = mix(col, leaf, there * shut * hRect(vec2(abs(d.x) - half_.x - .26, d.y), vec2(.23, half_.y + .05), w));
  float all = there * max(hRect(d, half_ + mix(mix(.08, .05, max(deep, wide)), .19, carved), w), carved * hRect(d - vec2(0., half_.y + .24), vec2(half_.x * .8, .12), w)), glass = there * hRect(d, half_ - .03, w); col = mix(col, mix(trim, col * .42, deep), all);
  float closed = kind == PN_LOUVRE ? step(hh(id * 3.7 + hSeed * 57.), .55) : 0.; col = mix(col, leaf, glass * closed); // shut against the sun
  float bars = (1. - deep) * mix(max(hSpan(d.x, .04, w.x), hSpan(d.y - half_.y * (kind == PN_SASH ? 0. : .42), .03, w.y)), hSpan(d.x, .035, w.x), wide), g = glass * (1. - bars) * (1. - closed), cloth = step(hh(id * 7.7 + hSeed * 71.), .5) * smoothstep(.45, .6, abs(d.x) / half_.x);
  col = mix(col, mix(vec3(.020, .023, .027) * (1. - .5 * smoothstep(half_.y - .3, half_.y, d.y)), vec3(.30, .28, .25), cloth * .7), g); hGlass = g * (1. - .5 * cloth);
  hLamp += step(hh(id * 17.3 + hSeed * 311.), uHomeNight.y * (.25 + 1.5 * vWdWhat.z)) * mix(vec3(1., .60, .27), vec3(1., .80, .56), hh(id * 5.1 + hSeed * 53.)) * mix(.45, 1.35, hh(id * 31.7 + hSeed * 97.)) * (1. - .4 * cloth) * g * uHomeNight.x * 1.15;
  return mix(col, mix(vec3(.25, .24, .22), ink, .35) * (.8 + .4 * hN.y), clamp((.12 - p.y) / max(w.y, .03), 0., 1.)); // the footing
}
/** Plaster, concrete, felt: patched, with the marks of last winter's puddles and dirt along the parapet. */
vec3 wdDeck(vec2 p, vec2 w, vec3 c) {
  float px = max(w.x, w.y), wet = hn(p * .42 + hSeed * 77.), old = hn(p * 1.9 + hSeed * 31.); vec2 e = min(p, vWdSize.xy - p); hRough = .95; c *= (.86 + .28 * wet) * mix(1., .82, smoothstep(.62, .82, wet) * .8) * (.94 + .12 * old);
  c *= 1. - .10 * step(.72, hh(floor(p / vec2(3.1, 2.7)) + hSeed * 9.)) - .10 * max(hLines(p.x, 3.1, .04, w.x), hLines(p.y, 2.7, .04, w.y)) * (1. - smoothstep(.1, .4, px));
  return c * (1. - .22 * exp(-min(e.x, e.y) * 1.6));
}
vec3 hSurface() {
  hSeed = vWdPaint.w; vec2 p = vWdAt, w = max(vec2(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y)))), 1e-4); float s = floor(vWdWhat.x + .5), px = max(w.x, w.y), kind = floor(vWdSize.w + .5); vec3 c = vWdPaint.rgb, col;
  if (s == U_WALL) col = wdWall(p, w, floor(vWdWhat.y + .5)); else {
    vec4 at = s == U_ROOF ? vec4(vec2(p.x * .35, p.y * .12) + hSeed * 31., p * .9 + hSeed * 13.) : vec4(p * 1.7 + hSeed * 9., p * 2.); hN = vec2(hn(at.xy), hn(at.zw)); col = c * (.92 + .14 * hN.x);
    if (s == U_ROOF) { float wave = kind == ${ETERNIT}. ? 1. : 0.; col = twRoof(wave > .5 ? 2. : kind == ${DECK}. ? 4. : kind, p, w, c); col *= mix(1., mix(1., .80 + .36 * (.5 + .5 * sin(p.x * 35.4)), 1. - smoothstep(.04, .14, px)) * mix(1., .88, hLines(p.y, 1.55, .05, w.y)), wave) * (1. + .14 * smoothstep(vWdSize.y - .34, vWdSize.y - .3, p.y) * (1. - smoothstep(.1, .35, px))); }
    else if (s == U_DECK) col = wdDeck(p, w, c);
    else if (s == U_TRIM) { hRough = .6; col = vWdTrim.rgb * (.93 + .1 * hN.y); } else hRough = .9;
  }
  return col;
}`;

/** What a house has besides: here a wall is the front of a dormer, all window. */
const THINGS = /* glsl */ `${TAKES}
vec3 hSurface() {
  hSeed = vWdPaint.w; vec2 p = vWdAt, w = max(vec2(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y)))), 1e-4); float s = floor(vWdWhat.x + .5), px = max(w.x, w.y), kind = floor(vWdSize.w + .5); vec3 c = vWdPaint.rgb, col;
  {
    vec4 at = s == U_ROOF ? vec4(vec2(p.x * .35, p.y * .12) + hSeed * 31., p * .9 + hSeed * 13.) : vec4(p * 1.7 + hSeed * 9., p * 2.); hN = vec2(hn(at.xy), hn(at.zw)); col = c * (.92 + .14 * hN.x);
    if (s == U_ROOF) { float wave = kind == ${ETERNIT}. ? 1. : 0.; col = twRoof(wave > .5 ? 2. : kind == ${DECK}. ? 4. : kind, p, w, c); col *= mix(1., mix(1., .80 + .36 * (.5 + .5 * sin(p.x * 35.4)), 1. - smoothstep(.04, .14, px)) * mix(1., .88, hLines(p.y, 1.55, .05, w.y)), wave) * (1. + .14 * smoothstep(vWdSize.y - .34, vWdSize.y - .3, p.y) * (1. - smoothstep(.1, .35, px))); }
    else if (s == U_WALL) {
      vec2 d = vec2(p.x - vWdSize.x * .5, p.y - vWdSize.y * .52), half_ = vec2(max(.25, vWdSize.x * .5 - .2), vWdSize.y * .5 - .22); float g = hRect(d, half_ - .03, w) * (1. - max(hSpan(d.x, .04, w.x), hSpan(d.y - half_.y * .42, .03, w.y))); col = mix(mix(col, vWdTrim.rgb, hRect(d, half_ + .08, w)), vec3(.022, .025, .029), g); hGlass = g;
      hLamp += step(hh(hSeed * 311.), uHomeNight.y * (.25 + 1.5 * vWdWhat.z)) * vec3(1., .66, .36) * mix(.45, 1.35, hh(hSeed * 97.)) * g * uHomeNight.x;
    } else if (s == U_TRIM) { hRough = .6; col = vWdTrim.rgb * (.93 + .1 * hN.y); }
    else if (s == U_PLAIN) { hRough = .9; col *= 1. - .34 * hLines(p.y, .29, .07, w.y) * (vWdWhat.y > 6.5 && vWdWhat.y < 7.5 ? 1. : 0.); }
    else if (s == U_STACK) { hRough = .88; col = c * (vWdWhat.y > .5 ? .3 : 1.); }
    else if (s == U_RAIL) { // a wall, boards, iron, turned wood
      float iron = kind == RL_IRON ? 1. : 0., boards = mix(.86, mix(1.1, .22, hLines(p.x, .17, .035, w.x)), 1. - smoothstep(.05, .2, w.x)), bar = max(hLines(p.x, mix(.19, .13, iron), mix(.09, .025, iron), w.x), max(hSpan(p.y - .93, .04, w.y), hSpan(p.y - .06, .04, w.y)));
      hRough = .8; col = kind == RL_WALL ? col : kind == RL_BOARDS ? c * boards : mix(vec3(.05), c, bar); }
    else if (s == U_WOOD) col = c * mix(1., mix(1.08, .62, hLines(p.x, .145, .014, w.x) * 3.), (1. - smoothstep(.04, .12, w.x)) * (1. - vWdSize.w)) * (.88 + .24 * hN.x);
    else if (s == U_PANEL) { hRough = .14; vec2 q = abs(fract(p / vec2(1.0, 1.65)) - .5); col = mix(c, vec3(.30), step(.485, max(q.x, q.y)) * (1. - smoothstep(.02, .06, w.x))); }
    else { hRough = .45; col *= mix(1., .86, hLines(p.y, .22, .04, w.y) * (1. - smoothstep(.04, .12, px))); } // a tank
  }
  return col;
}`;

/** The tables above, for the vertex side. */
export const WORLD_UNIFORMS = { uWdPanes: { value: PANES.map((v) => new Vector4(...v)) }, uWdTrims: { value: TRIMS.map((v) => new Vector3(...v)) }, uWdShuts: { value: SHUTS.map((v) => new Vector3(...v)) } };
/** What house-material.js takes: pieces: how a corner finds its place, draw: the call; names: what the pieces are called, where not as here. */
export const drawn = (key, pieces, draw, fragment, names = '') => ({ key, vertex: `${HEAD}${names}\n${pieces}${MAIN(draw)}`, call: 'wdVertex(int(aHome + .5), position, aPart)', fragment: fragment === 'walls' ? WALLS : fragment, noise: '.6 * hN.x + .4 * hN.y', own: 'hSeed' });
export { BOX };
/** Two programs, for one alone keeps a player waiting nine seconds: the bodies of the houses, and near by what stands on them and before them. */
export const WORLD_HOUSE = drawn('homes-world-2', BODIES, 'wPiece(e, piece.y, piece.z, int(part.x + .5))', WALLS), WORLD_PARTS = drawn('homes-world-parts', PARTS, 'wDetail(e, piece.y, piece.z, int(part.y + .5))', THINGS);
