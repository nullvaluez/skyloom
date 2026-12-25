import { BOX, drawn } from '../world/world-shader.js';
import { BIT, PLAN, STEP_P, STEP_S } from './kinds.js';
import { AT } from './model.js';

/** The houses of an old quarter for ../house-material.js: walls, windows and decks are those of ../world/world-shader.js, only their bodies are boxes that share a lot. Own frame as there. */
const PIECES = /* glsl */ `${BOX}
uint qWhat; vec4 qBox; float qHigh, qStoreys, qPar, qTone; bool qTiled;
bool qBit(int from, int house) { return (qWhat >> uint(from + house) & 1u) != 0u; }
/** Takes one of the four houses in hand: its box (left, right, back, front), its height, the tone of its plaster. */
void qHouse(int i) {
  float n = float(i), a = mix(.29, .40, fract(hmSeed * 7.)), b = mix(.29, .40, fract(hmSeed * 13.)), c = mix(.30, .42, fract(hmSeed * 19.)), d = mix(.30, .42, fract(hmSeed * 31.)), x = mix(.42, .58, fract(hmSeed * 11.)) - .5, z = mix(.42, .58, fract(hmSeed * 17.)) - .5; int plan = int(qWhat >> 12 & 3u);
  vec4 wheel = i == 0 ? vec4(-.5, .5 - a, .5 - b, .5) : i == 1 ? vec4(.5 - a, .5, -.5 + d, .5) : i == 2 ? vec4(-.5 + c, .5, -.5, -.5 + d) : vec4(-.5, -.5 + c, -.5, .5 - b), cross_ = vec4(i == 0 || i == 3 ? -.5 : x, i == 0 || i == 3 ? x : .5, i < 2 ? z : -.5, i < 2 ? .5 : z), pair = vec4(-.5, .5, i == 0 ? z : -.5, i == 0 ? .5 : z);
  qBox = (plan == ${PLAN.wheel} ? wheel : plan == ${PLAN.cross} ? cross_ : plan == ${PLAN.pair} ? pair : vec4(-.5, .5, -.5, .5)) * vec4(hmW, hmW, hmD, hmD); if (fract(hmSeed * 43.) < .5) qBox.xy = -qBox.yx;
  qStoreys = float(qWhat >> uint(3 * i) & 7u); float dice = fract(hmSeed * (47. + 6. * n) + n * .31); qHigh = qStoreys * b0(hR1.y) * ${STEP_S} * mix(.95, 1.07, dice); qPar = b1(hR1.y) * ${STEP_P} * mix(.6, 1.2, fract(dice * 7.)); qTone = mix(.84, 1.10, fract(dice * 13.)); qTiled = (qWhat >> ${BIT.tiled} & 1u) != 0u;
}
/** Corner (a, b) of piece e of house i. One box is made for heads, tanks and catchers, and there is one way out. */
void qPiece(int e, float a, float b, int i) {
  qWhat = hR1.x; qHouse(i); bool on = qStoreys > .5, box = false; vec2 mid = vec2(qBox.x + qBox.y, qBox.z + qBox.w) * .5, half_ = vec2(qBox.y - qBox.x, qBox.w - qBox.z) * .5; float m = a * 2. - 1., s = (e & 1) == 1 ? 1. : -1., foot = -hmFloor - 3., surf = U_WALL, side = 0., dice = fract(hmSeed * 71. + float(i) * .37); vec3 P = vec3(0.), N = vec3(0., 1., 0.), first = hmRgb(hR2.x), second_ = hmRgb(hR2.y), ink = (fract(dice * 5.) < .58 ? first : second_) * qTone, deck = hmRgb(hR2.z) * mix(.84, 1.14, fract(dice * 11.)); vec4 size = vec4(1.); vec2 A = vec2(0.);
  float kind = b0(fract(dice * 5.) < .58 ? hR2.x : hR2.y), rise = 0.; bool along = half_.x >= half_.y; if (qTiled) { qPar = 0.; rise = min(half_.x, half_.y) * hmPitch; }
  vec3 bM = vec3(0.), bH = vec3(1.); int k = 0;
  if (e < A_ROOF) { // walls: left, right, back, front
    bool x_ = e < 2; float L = x_ ? half_.y : half_.x, u = m * L; P = x_ ? vec3(mid.x + s * half_.x, 0., mid.y + u) : vec3(mid.x + u, 0., mid.y + s * half_.y); N = x_ ? vec3(s, 0., 0.) : vec3(0., 0., s); P.y = mix(foot, qHigh + (qTiled ? .1 : qPar), b); A = vec2((x_ ? s < 0. : s > 0.) ? L + u : L - u, P.y); size = vec4(2. * L, qHigh, qStoreys + 100., kind); side = e == 3 ? 1. : e == 2 ? 2. : e == 0 ? 3. : 4.; if (i > 1) side += 20.;
  } else if (e < A_INNER) { // a deck, or two slopes of tiles
    float o = qTiled ? .3 : -.2; vec2 h = half_ + o; vec2 q = along ? vec2(m * h.x, s * h.y * (1. - b)) : vec2(s * h.x * (1. - b), m * h.y); P = vec3(mid.x + q.x, qHigh + (qTiled ? .14 + rise * b - .3 * hmPitch * (1. - b) : .02), mid.y + q.y); float slope = hmPitch;
    N = qTiled ? normalize(along ? vec3(0., 1., s * slope) : vec3(s * slope, 1., 0.)) : vec3(0., 1., 0.); surf = qTiled ? U_ROOF : U_DECK; ink = deck; A = qTiled ? vec2((along ? q.x + h.x : q.y + h.y), b * (along ? h.y : h.x) * 1.06) : q + h; size = qTiled ? vec4(2. * (along ? h.x : h.y), (along ? h.y : h.x) * 1.06, 0., b0(hR2.z)) : vec4(2. * h, 0., 0.);
  } else if (e < A_HEAD) { // the inner side of the parapet; under tiles the gables and the band at the eave
    int q = e - A_INNER; s = (q & 1) == 1 ? 1. : -1.; bool x_ = q < 2; float t = .2; surf = U_PLAIN;
    if (qTiled) { bool gable = along == x_; vec2 h = half_ + (gable ? 0. : .3); P = x_ ? vec3(mid.x + s * h.x, 0., mid.y + m * h.y * (gable ? 1. - b : 1.)) : vec3(mid.x + m * h.x * (gable ? 1. - b : 1.), 0., mid.y + s * h.y); P.y = gable ? qHigh + .1 + rise * b : qHigh + .14 - .3 * hmPitch - .16 * (1. - b); N = x_ ? vec3(s, 0., 0.) : vec3(0., 0., s); ink = gable ? ink : deck * .7; }
    else { P = x_ ? vec3(mid.x + s * (half_.x - t), mix(qHigh, qHigh + qPar, b), mid.y + m * (half_.y - t)) : vec3(mid.x + m * (half_.x - t), mix(qHigh, qHigh + qPar, b), mid.y + s * (half_.y - t)); N = x_ ? vec3(-s, 0., 0.) : vec3(0., 0., -s); ink *= .97; }
    A = vec2(m * 3., P.y);
  } else if (e < A_TANK) { // the head of the stairs
    on = on && qBit(${BIT.head}, i); box = true; k = e - A_HEAD; bH = vec3(min(1.35, half_.x * .5), 1.18, min(1.6, half_.y * .55)); vec2 c = vec2(fract(dice * 17.) < .5 ? -1. : 1., fract(dice * 23.) < .5 ? -1. : 1.); bM = vec3(mid.x + c.x * (half_.x - bH.x - .02), qHigh + bH.y, mid.y + c.y * (half_.y - bH.z - .02)); surf = k == 4 ? U_PLAIN : U_PLAIN; if (k == 4) ink = deck * .96;
  } else if (e < A_DOME) { // a water tank on feet: six sides and a lid
    on = on && qBit(${BIT.tank}, i); int q = e - A_TANK; float t = (float(min(q, 5)) + a) * 1.0471976, r = mix(.48, .66, fract(dice * 29.)), high = mix(.95, 1.4, fract(dice * 37.)); vec2 c = mid + half_ * vec2(fract(dice * 41.) - .5, fract(dice * 43.) - .5) * 1.1; bool lid = q > 5; if (lid) t = (a < .5 ? 0. : 3.1415927) + (b < .5 ? 0. : 1.5707963) * (a < .5 ? 1. : -1.) + (a > .5 && b > .5 ? 3.1415927 : 0.);
    P = vec3(c.x + cos(t) * r, qHigh + .3 + (lid ? high : b * high), c.y + sin(t) * r); N = lid ? vec3(0., 1., 0.) : vec3(cos(t), 0., sin(t)); surf = U_PLAIN; float w = fract(dice * 53.); ink = w < .4 ? vec3(.56, .57, .56) : w < .62 ? vec3(.06, .16, .32) : w < .8 ? vec3(.03) : vec3(.40, .37, .32); A = vec2(t * r, b * high);
  } else if (e < A_CLOTH) { // a low dome of plaster or brick over the room
    on = on && qBit(${BIT.dome}, i); int q = e - A_DOME; float r = min(min(half_.x, half_.y) - .35, 3.6), t = (float(q & 7) + a) * .7853982, v = (float(q / 8) + b) * .5 * 1.5; vec3 n = vec3(cos(t) * cos(v), sin(v), sin(t) * cos(v)); P = vec3(mid.x, qHigh - .05, mid.y) + n * vec3(r, r * .62, r); N = normalize(n * vec3(1., 1.6, 1.)); surf = U_PLAIN; ink = mix(ink, deck, .35) * 1.04; A = vec2(t * r, v * r);
  } else if (e < A_CATCHER) { // washing on a line between two sticks
    on = on && qBit(${BIT.cloth}, i); float q = float(e - A_CLOTH), L = min(1.6 * half_.x, 5.4), w = L / 6.; float sway = .07 * sin(uHomeEye.y * 0. + q * 2.1) * (1. - b), long_ = mix(.55, 1.15, fract(dice * 61. + q * .37)); P = vec3(mid.x + (q - 3. + .08 + a * .84) * w, qHigh + qPar * .4 + 1.75 - long_ * (1. - b), mid.y + half_.y * .28 + sway); N = vec3(0., 0., 1.); surf = U_PLAIN; float c = fract(dice * 67. + q * .29); ink = c < .34 ? vec3(.62, .61, .58) : c < .5 ? vec3(.34, .07, .06) : c < .66 ? vec3(.07, .16, .34) : c < .8 ? vec3(.42, .30, .08) : vec3(.10, .24, .17); A = vec2(a, b);
  } else { // a wind catcher over the largest house: a tall box, slots on top
    on = on && qBit(${BIT.catcher}, 0); box = true; k = e - A_CATCHER; bH = vec3(1.05, 2.7, .95); bM = vec3(mid.x - half_.x * .4, qHigh + bH.y, mid.y - half_.y * .3); surf = U_PLAIN;
  }
  if (box) { wBox(k, a, b, bM, bH, vec2(1., 0.), surf, kind, ink); wSize.w = kind; } else { hP = P; hN = N; wAt = A; wWhat = vec2(surf, side); wSize = size; wInk = ink; }
  if (!on) wFold();
}`;
export const QUARTER = drawn('homes-quarter', PIECES, 'qPiece(e, piece.y, piece.z, int(part.x + .5))', 'walls', Object.entries(AT).map(([k, v]) => `#undef A_${k.toUpperCase()}\n#define A_${k.toUpperCase()} ${v}`).join('\n'));
