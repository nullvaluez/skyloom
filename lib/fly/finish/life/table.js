import { DataTexture, FloatType, NearestFilter, RGBAFormat, Vector2, Vector4, WebGLRenderTarget } from 'three';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { linked } from '../pace/when-linked.js';
import { Quad } from '../image/quad.js';
import { MODE } from './modes.js';

/**
 * Where every living thing is this moment. One small picture, five texels an
 * animal, drawn once a frame: the models read it, and nothing about a single
 * animal ever passes through the main thread. All ways are functions of the
 * time alone, so nothing is kept from frame to frame and a leg's swing always
 * fits the ground it covers.
 *
 * What the player does reaches them all the same: when a jet comes in low a herd
 * runs. How far it has run is one number of the group (director.js, `_scare`).
 */
export const ACROSS = 64, LINES = 128, MOST = ACROSS * LINES, TEXELS = 5, GROUPS = 256, WORDS = 8;
/** How far from a balloon its pilot hears us come and burns, to rise out of the way (m). */
export const BURNS = 300;
/** A number 0..1 out of another, in whole numbers, so that the card and the main thread roll the same: voices.js says the burner of the very balloon that glows. */
export const h1 = (n) => { let x = (Math.imul(Math.floor(n * 256 + 0.5) | 0, 747796405) + 2891336453) >>> 0; x = Math.imul((x >>> ((x >>> 28) + 4)) ^ x, 277803737) >>> 0; x = ((x >>> 22) ^ x) >>> 0; return (x >>> 8) * 5.9604645e-8; };

const FRAGMENT = /* glsl */ `precision highp sampler2DArray;
${GROUND_GLSL.replace('precision highp sampler2DArray;', '')}
uniform highp sampler2D uSeat, uGroup, uWay; uniform vec4 uShift; uniform vec4 uNow; // origin of the rows in the scene x z, scene units a metre, - | seconds, eye x y z
#define T uNow.x
float h1(float n) { uint x = uint(int(floor(n * 256. + .5))) * 747796405u + 2891336453u; x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u; x = (x >> 22u) ^ x; return float(x >> 8u) * 5.9604645e-8; } // h1 above, to the last bit
vec2 h2(float n) { return vec2(h1(n), h1(n + 17.31)); }
vec4 G[${WORDS}]; float me, dice, gone = 0., big = 1., runs = 0., stride = 0.; vec2 seat; // gone: metres its wake has run, or how much a whale breathes out
vec4 g(int i) { return G[i]; }
int mode_() { return int(G[0].w + .5); }
vec2 ahead(float yaw) { return vec2(sin(yaw), -cos(yaw)); }
float yawOf(vec2 d) { return atan(d.x, -d.y); }
float turned(float a, float b, float s) { float d = b - a; return a + s * (d - 6.2831853 * floor(d / 6.2831853 + .5)); }
/** A point of a line of the map: its corners lie in uWay from texel first, x z and height, w how far it is along. */
vec3 along(float first, float n, float s, out vec2 dir) {
  int a = int(first), lo = 0, hi = int(n) - 1; for (int i = 0; i < 7; i++) { int mid = (lo + hi) >> 1; if (texelFetch(uWay, ivec2((a + mid) & 255, (a + mid) >> 8), 0).w <= s) lo = mid; else hi = mid; if (hi - lo < 2) break; }
  vec4 p = texelFetch(uWay, ivec2((a + lo) & 255, (a + lo) >> 8), 0), q = texelFetch(uWay, ivec2((a + hi) & 255, (a + hi) >> 8), 0); dir = normalize(q.xz - p.xz + 1e-5); return mix(p.xyz, q.xyz, clamp((s - p.w) / max(q.w - p.w, .01), 0., 1.));
}
/** To and fro on open water: two straight legs of 2 a, joined by half circles of radius r. */
vec2 lap(float s, float a, float r, float yaw, out float now) {
  float bend = 3.14159265 * r, all = 4. * a + 2. * bend; s = mod(s, all); vec2 p; float h;
  if (s < 2. * a) { p = vec2(r, s - a); h = 0.; } else if (s < 2. * a + bend) { h = (s - 2. * a) / r; p = vec2(r * cos(h), a + r * sin(h)); } else if (s < 4. * a + bend) { p = vec2(-r, a - (s - 2. * a - bend)); h = 3.14159265; } else { h = 3.14159265 + (s - 4. * a - bend) / r; p = vec2(r * cos(h), -a + r * sin(h)); }
  now = yaw - h; vec2 f = ahead(yaw), q = vec2(-f.y, f.x); return q * p.x + f * p.y; // p: to the right, ahead
}
/** Where one of the q ways of a march runs, metres to the right of its line, s metres along: they wind, meet and part, and every animal goes where the one before it went. */
float beaten(float s, float q, float n, float broad, float z) { float u = q / n - .5; return broad * (u + (.30 * sin(s * .0083 + q * 2.4 + z) + .15 * sin(s * .021 + q * 5.1 + z)) * (1.1 - abs(u))) + 70. * sin(s * .0031 + z * 2.) + 26. * sin(s * .0097 + z * 3.); }
/** at: metres from the group's place, y over the ground (floor_ 1) or over the sea's zero (0). turn: yaw, pitch, roll. film: clip A or B, its phase, and how much of B. */
void live(float t, out vec3 at, out float floor_, out vec3 turn, out vec3 film, out float seen) {
  int mode = int(g(0).w + .5); float yaw = g(1).x, v = g(1).y, wide = g(1).z; at = vec3(0.); turn = vec3(yaw, 0., 0.); floor_ = 1.; film = vec3(0.); seen = 1.;
  if (mode == ${MODE.herd}) { // grazes, walks a few steps, grazes
    vec2 q = h2(dice + 3.), home = vec2(sqrt(-2. * log(1. - .985 * q.x))) * vec2(cos(6.283 * q.y), sin(6.283 * q.y)) * wide * .62; float span = mix(16., 34., h1(dice + 5.)), n = floor((t + 100. * h1(dice)) / span), s = (t + 100. * h1(dice)) - n * span, roam = g(6).x;
    vec2 a = home + (h2(dice + n * 1.7) - .5) * roam, b = home + (h2(dice + (n + 1.) * 1.7) - .5) * roam, z = home + (h2(dice + (n - 1.) * 1.7) - .5) * roam; float d = distance(a, b), goes = max(d / v, .01), was = yawOf(a - z), now = yawOf(b - a), k = clamp((s - 1.6) / goes, 0., 1.);
    at.xz = mix(a, b, k); turn.x = turned(was, now, smoothstep(0., 1.8, s)); film = vec3(k * d / g(3).z, t / g(4).z + h1(dice + 9.), 1. - smoothstep(1.1, 1.9, s) * (1. - smoothstep(goes + 1.4, goes + 2.4, s)));
    float flees = smoothstep(.35 * h1(dice + 21.), .55 + .45 * h1(dice + 21.), g(5).w); if (g(5).w > .002) { turn.x = turned(turn.x, g(6).w + .5 * (h1(dice + 22.) - .5) + .12 * sin(t * 1.3 + dice), flees); runs = flees; stride = (g(6).z * mix(.93, 1.07, h1(dice + 23.))) / g(6).y; } // g.x and g.z move with them: the whole herd bolts, each a little after the one beside it
  } else if (mode == ${MODE.trek}) { // one behind the other, or a broad stream of them
    float gap = g(6).x, L = g(6).y, s = mod(v * t + me * gap + (h1(dice) - .5) * gap * .5, L) - .5 * L, side = (h1(dice + 2.) - .5) * wide + g(6).z * sin(s * .013 + g(1).w); vec2 f = ahead(yaw), r = vec2(-f.y, f.x); float lean = g(6).z * .013 * cos(s * .013 + g(1).w);
    at.xz = f * s + r * (side + .25 * sin(t * .7 + dice)); turn.x = yaw + atan(lean); film = vec3((v * t + h1(dice) * 9.) / g(3).z, 0., 0.); seen = smoothstep(.5, .46, abs(s) / L);
  } else if (mode == ${MODE.stream}) { // the great march: bunch behind bunch, in long files on the same beaten ways, some between them
    float n = g(6).y, broad = g(6).z, along_ = g(6).w, z = g(1).w, lane = mod(me, n), ranks = ceil(g(2).z / n), k = (floor(me / n) + .15 + .7 * h1(dice)) / ranks - .5, gone_ = g(6).x + v * (t - g(5).w), s = gone_ + k * along_;
    float q = h1(dice + 3.) < .16 ? h1(dice + 4.) * n : lane + .5, a = beaten(s - 2., q, n, broad, z), b = beaten(s + 2., q, n, broad, z); vec2 f = ahead(yaw), r = vec2(-f.y, f.x), sway_ = (h2(dice + 6.) - .5) * vec2(2.6, 1.4) + .3 * vec2(sin(t * .6 + dice), cos(t * .5 + dice * 2.));
    at.xz = f * (s + sway_.y) + r * (.5 * (a + b) + sway_.x); turn.x = yaw + atan((b - a) * .25) + .05 * sin(t * .8 + dice * 3.); runs = smoothstep(2.6, 5.5, v - 1.2 * h1(dice + 8.)); film = vec3((gone_ + dice * 9.) / g(3).z, 0., g(7).x > .5 ? 0. : runs); /* dust has no legs: how wild it is */ stride = (gone_ + dice * 9.) / g(4).z;
  } else if (mode == ${MODE.soar}) { // wide circles in rising air, now and then a few beats
    float r = wide * mix(.55, 1.25, h1(dice + 1.)), way = h1(dice + 2.) < .5 ? -1. : 1., w = v / r, a = w * t + 6.283 * h1(dice + 3.), up = g(6).x; vec2 c = (h2(dice + 4.) - .5) * wide * g(6).y + wide * .5 * vec2(sin(t * .021 + dice), cos(t * .017 + dice * 2.));
    r *= 1. + .22 * sin(t * .13 + dice * 5.); at = vec3(c.x + r * cos(a), up * (h1(dice + 6.) - .5) + 6. * sin(t * .09 + dice * 3.) + 1.2 * sin(a * 2. + dice), c.y + r * sin(a) * way); floor_ = 0.;
    turn = vec3(yawOf(vec2(-sin(a), cos(a) * way)), .05 * sin(t * .6 + dice), way * atan(v * v / (9.81 * r)) * -1.); turn.z = -turn.z; float beats = smoothstep(g(6).z, g(6).z + .12, sin(t * .37 + dice * 9.) * .5 + .5); film = vec3(t / g(3).z + h1(dice + 7.), t / g(4).z + dice, 1. - beats);
  } else if (mode == ${MODE.flock}) { // starlings over their roost: one body that rolls, stretches and folds, and flows away from whoever comes too near
    vec3 u = vec3(h1(dice + 1.), h1(dice + 2.), h1(dice + 3.)) * 2. - 1.; float far0 = length(u); u *= mix(.25, 1., sqrt(h1(dice + 4.))) / max(far0, .3); float s = t * .13 + g(1).w, a = v / wide * t * (1.3 - .55 * length(u)) + .8 * sin(s * .9), b = .7 * sin(s * 1.3) + .9 * u.z * sin(s * .8);
    vec3 q = vec3(u.x * cos(a) - u.z * sin(a), u.y, u.x * sin(a) + u.z * cos(a)); q.xy = vec2(q.x * cos(b) - q.y * sin(b), q.x * sin(b) + q.y * cos(b)); q *= vec3(1.25 + .60 * sin(s), .40 + .18 * sin(s * 1.9 + 1.), 1.05 - .40 * sin(s + .8)); q.y += .34 * sin(q.x * 2.3 + t * .42) * cos(q.z * 1.7 - t * .31);
    at = q * wide + vec3(.7 * wide * sin(s * .7), .25 * wide * sin(s * .5), .7 * wide * cos(s * .53)); vec3 from = vec3((seat + at.xz * uShift.z - uNow.yw) / uShift.z, g(0).z + at.y - uNow.z).xzy; float d = max(length(from), 1.); at += from / d * 130. * exp(-d / 150.);
    floor_ = 0.; turn = vec3(yawOf(vec2(-q.z, q.x)) + .5 * sin(t * .8 + dice), .25 * sin(t * .6 + dice * 3.), .5 * sin(t * .5 + dice)); film = vec3(t / g(3).z + h1(dice + 7.), 0., 0.);
  } else if (mode == ${MODE.wedge}) { // geese in a V, its arms never quite even; on their way since they were born, as place() in director.js has it
    float arm = mod(me, 2.) < .5 ? -1. : 1., row = floor((me + 1.) / 2.), lag = row + (me > .5 ? .35 * h1(g(1).w + arm) * row * .3 : 0.); vec2 f = ahead(yaw), r = vec2(-f.y, f.x), o = r * arm * lag * g(6).x + f * (-lag * g(6).y + v * (t - g(2).x)) + .35 * vec2(sin(t * .5 + dice), cos(t * .43 + dice * 2.)) + r * 1.6 * sin(t * .23 - row * .35);
    at = vec3(o.x, .5 * sin(t * .37 - row * .3) + .25 * sin(t * .9 + dice), o.y); vec3 from = vec3((seat + at.xz * uShift.z - uNow.yw) / uShift.z, g(0).z + at.y - uNow.z).xzy; float d = max(length(from), 1.), shy = exp(-d / 62.); at += from / d * vec3(44., 26., 44.) * shy * mix(.7, 1.3, h1(dice + 31.)); // whoever flies through them opens the V, and behind him it closes again
    floor_ = 0.; turn = vec3(yaw + .03 * sin(t * .23 - row * .35), .02, .05 * cos(t * .23 - row * .35)); film = vec3(t / g(3).z * mix(.95, 1.05, h1(dice)) - row * .13, 0., 0.);
  } else if (mode == ${MODE.cruise}) { // an aircraft on its way, tenderly rocked
    vec2 f = ahead(yaw), r = vec2(-f.y, f.x); float w = .045, amp = g(6).x; at = vec3(0., 2.5 * sin(t * .21), 0.); at.xz = f * v * (t - g(2).x) + r * amp * sin(w * t); floor_ = 0.; float slant = atan(amp * w * cos(w * t) / v); turn = vec3(yaw + slant, .012 * sin(t * .43) + .02 + g(6).y, atan(-amp * w * w * sin(w * t) / 9.81) + .02 * sin(t * .9) + .012 * sin(t * 2.3)); film = vec3(t * 9.7, 0., 0.);
  }
  else if (mode == ${MODE.line}) { // on the rope of a lift: up on one side, down on the other
    float L = g(6).z, s = mod(v * t + me * g(6).w, 2. * L), up = s < L ? 1. : -1., q = up > 0. ? s : 2. * L - s; vec2 d, e; vec3 c = along(g(6).x, g(6).y, q, d), hi = along(g(6).x, g(6).y, min(q + 3., L), e), lo = along(g(6).x, g(6).y, max(q - 3., 0.), e); d *= up;
    float side = g(5).x * smoothstep(0., 7., min(q, L - q)); at = vec3(c.x - d.y * side, c.y, c.z + d.x * side); floor_ = 0.; seen = v > 0. ? smoothstep(0., 5., min(q, L - q)) : 1.; turn = vec3(yawOf(d), atan((hi.y - lo.y) / 6. * up), .035 * sin(t * 1.1 + dice * 7.)); film = vec3(0.);
  } else if (mode == ${MODE.ski}) { // down beside a lift in long turns, each its own line
    float L = g(6).z, wave = mix(26., 44., h1(dice + 4.)), s = mod(v * mix(.75, 1.25, h1(dice + 2.)) * t + me * g(6).w + 90. * dice, L), wide_ = mix(3.5, 9., h1(dice + 6.)), ph = 6.2831853 * (s / wave + dice); vec2 d; vec3 c = along(g(6).x, g(6).y, L - s, d); d = -d;
    float side = g(5).x * mix(.45, 1.5, h1(dice + 8.)) * (h1(dice + 9.) < .5 ? -1. : 1.) + wide_ * sin(ph); at = vec3(c.x - d.y * side, 0., c.z + d.x * side); turn.x = yawOf(d) + atan(wide_ * 6.2831853 / wave * cos(ph)) * .8; film = vec3(ph / 6.2831853 + .25, 0., 0.); seen = smoothstep(0., 12., s) * smoothstep(L, L - 12., s); gone = s;
  } else if (mode == ${MODE.sail}) { // a boat under way
    float h; vec2 home = (h2(dice + 4.) - .5) * wide; gone = v * mix(.85, 1.15, h1(dice)) * t + 400. * h1(dice + 2.); at.xz = home + lap(gone, g(6).x, g(6).y, yaw + g(6).z * (h1(dice + 3.) - .5), h); turn = vec3(h, .018 * g(6).w * sin(t * .9 + dice * 3.), g(5).x + .035 * g(6).w * sin(t * .7 + dice)); at.y = .06 * g(6).w * sin(t * .8 + dice * 5.);
  } else if (mode == ${MODE.leap}) { // dolphins: under, out in an arc, under again, a school of them on one long way
    float h, every = mix(3.1, 4.6, h1(dice)), u = fract(t / every + h1(dice + 1.)), out_ = .34, k = u / out_; gone = v * t; vec2 aside = (h2(dice + 4.) - .5) * wide; at.xz = aside + lap(gone + 10. * h1(dice + 5.), g(6).x, g(6).y, yaw, h);
    at.y = k < 1. ? -.5 + 2.1 * sin(3.14159 * k) : -.5 - .7 * sin(3.14159 * (u - out_) / (1. - out_)); turn = vec3(h, k < 1. ? atan(2.1 * 3.14159 * cos(3.14159 * k) / (out_ * every * v)) : 0., 0.); film = vec3(t * 1.6 + dice, 0., 0.); if (k > 1.) seen = 0.;
  } else if (mode == ${MODE.whale}) { // breathes three times, goes down; now and then one throws itself out of the water
    float h, every = mix(46., 70., h1(dice)), u = fract(t / every + h1(dice + 1.)) * every; gone = 0.; at.xz = (h2(dice + 4.) - .5) * wide + lap(v * t + 60. * dice, g(6).x, g(6).y, yaw, h); turn = vec3(h, 0., 0.); film = vec3(t / g(3).z + dice, t / 4., 0.);
    if (u < 27.) { float w = u / 9., q = fract(w); at.y = -1.55 + 1.35 * sin(3.14159 * q); turn.y = .16 * cos(3.14159 * q); gone = smoothstep(.40, .46, q) * (1. - smoothstep(.55, .98, q)); }
    else if (u < 31.4 && h1(dice + 7.) < g(6).w) { float q = (u - 27.) / 4.4; at.y = -7. + 13.5 * sin(3.14159 * q) ; turn = vec3(h, mix(1.25, -.35, smoothstep(.35, .95, q)), 1.9 * smoothstep(.12, .75, q)); film.z = 1.; }
    else { at.y = -9.; seen = 0.; }
  } else if (mode == ${MODE.balloon}) { // with the air of its height: out on the low wind, back on the high one
    float r = g(6).x * mix(.5, 1.2, h1(dice + 1.)), w = v * mix(.7, 1.3, h1(dice + 2.)) / r, a = w * t + 6.2831853 * h1(dice + 3.), low = 7. + 34. * h1(dice + 5.), top = low + g(6).y * pow(h1(dice + 6.), 1.7) + 25.; vec2 q = h2(dice + 4.), home = wide * sqrt(q.x) * vec2(cos(6.2831853 * q.y), sin(6.2831853 * q.y)), f = ahead(yaw);
    at.xz = home + f * r * cos(a) + vec2(-f.y, f.x) * 40. * sin(a * 2. + dice); at.y = mix(low, top, .5 + .5 * sin(a)) + 1.6 * sin(t * .11 + dice * 7.); turn = vec3(6.2831853 * h1(dice + 8.) + .06 * sin(t * .05 + dice), 0., 0.); film = vec3(t / 9. + h1(dice + 9.), 0., 0.);
    float round_ = mix(17., 40., h1(dice + 10.)), burn = mod(t + 40. * dice, round_); gone = smoothstep(0., .25, burn) * (1. - smoothstep(0., .5, burn - mix(2., 4.6, h1(dice + 11. + floor((t + 40. * dice) / round_)))));
    gone = max(gone, (1. - smoothstep(${BURNS - 60}., ${BURNS}., distance(seat + at.xz * uShift.z, uNow.yw) / uShift.z)) * (.82 + .18 * sin(t * 29. + dice))); // somebody comes: up
  } else if (mode == ${MODE.farm}) { // turbines: in ranks across the wind that is meant to be here, all turned into the one that blows
    float across = g(6).z, col = mod(me, across), rank = floor(me / across); vec2 f = ahead(yaw), r = vec2(-f.y, f.x), q = h2(dice) - .5; at.xz = r * ((col - .5 * across + .5) * g(6).x + 60. * q.x) + f * (rank * g(6).y + 90. * q.y); turn.x = g(6).w + .10 * (h1(dice + 1.) - .5); film = vec3(t * mix(.92, 1.08, h1(dice + 2.)) / g(3).z + h1(dice + 3.), 0., 0.);
  } else if (mode == ${MODE.set}) { // stands where a list puts it: x, z, the way it looks, its size
    int w = int(g(6).x + me * 2. + .5); vec4 q = texelFetch(uWay, ivec2(w & 255, w >> 8), 0); at = vec3(q.x, -g(6).z * q.w, q.y); turn.x = q.z; big = q.w;
  } else if (mode == ${MODE.signal}) { // a lamp or a mirror that answers: on, off, on, and once more. p: seconds until it begins, how fast the hand is
    float s = (t - g(2).x - g(6).x) * g(6).y, r = mod(s, 2.3); at.y = 2.3; gone = s < 0. || s > 4.4 ? 0. : smoothstep(0., .05, r) * smoothstep(.36, .30, r) + smoothstep(.62, .67, r) * smoothstep(1.06, 1., r);
  } else if (mode == ${MODE.perch}) { // stays where it is
    vec2 q = h2(dice + 3.) - .5; at.xz = q * wide * 2.; turn.x = yaw + (h1(dice) - .5) * g(6).y; film = vec3(t * g(6).x / g(3).z, t / g(4).z + h1(dice + 9.), g(6).x > 0. ? 0. : 1.);
  }
  at.y += g(0).z;
}
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy); int who = px.x / ${TEXELS}, part = px.x - who * ${TEXELS}; vec4 s = texelFetch(uSeat, ivec2(who, px.y), 0); oColor = vec4(0.); if (s.x < 0.) return;
  for (int i = 0; i < ${WORDS}; i++) G[i] = texelFetch(uGroup, ivec2(i, int(s.x + .5)), 0); me = s.y; dice = s.z; seat = uShift.xy + g(0).xy;
  vec3 at, turn, film, was, t1, f1; float floor_, seen, a, b; live(T, at, floor_, turn, film, seen); bool bolts = runs > .02 && g(7).x > .5; float fast = runs, step_ = stride; vec2 p = seat + at.xz * uShift.z; float far_ = distance(p, uNow.yw);
  seen *= smoothstep(0., 1.2, T - g(2).x) * (1. - smoothstep(0., 1.2, T - g(2).y)); float ground = floor_ > .5 || part == 0 ? wfHeight(p, far_) : 0.; if (ground < -9e3 && g(5).z > .5) ground = g(5).y; bool there = ground > -9e3;
  if (part == 0) oColor = vec4(p.x, floor_ > .5 ? ground + at.y : at.y, p.y, there || floor_ < .5 ? seen : 0.);
  else if (part == 1) { float size = big * g(2).w * mix(g(7).z, g(7).w, h1(dice + 11.)); if (floor_ > .5 && g(7).y > 0.) { vec2 f = ahead(turn.x) * g(7).y; float up = wfHeight(p + f * uShift.z, far_), down = wfHeight(p - f * uShift.z, far_); if (min(up, down) > -9e3) turn.y += clamp(atan((up - down) / (2. * g(7).y)), -.7, .7); if (mode_() == ${MODE.set}) { vec2 s = vec2(-f.y, f.x); up = wfHeight(p - s * uShift.z, far_); down = wfHeight(p + s * uShift.z, far_); if (min(up, down) > -9e3) turn.z += clamp(atan((up - down) / (2. * g(7).y)), -.6, .6); } } oColor = vec4(turn, size); }
  else if (part == 2) oColor = vec4(g(3).x, g(3).y, fract(film.x), bolts ? fast : film.z);
  else if (part == 3) oColor = bolts ? vec4(g(7).x, 20., fract(step_ + dice), dice) : vec4(g(4).x, g(4).y, fract(film.y), dice); // g(7).x: where the gallop begins in the film, 0 if it has none
  else if (mode_() == ${MODE.set}) { int w = int(g(6).x + me * 2. + 1.5); oColor = texelFetch(uWay, ivec2(w & 255, w >> 8), 0); } // it never moves: the ground's colour instead
  else { live(T - .05, was, a, t1, f1, b); vec3 d = (at - was) * 20.; live(T, at, a, t1, f1, b); oColor = vec4(d.x * uShift.z, d.y, d.z * uShift.z, mode_() == ${MODE.whale} || mode_() == ${MODE.balloon} || mode_() == ${MODE.signal} ? gone : mod(gone, 512.)); }
}`;

const floats = (w, h) => { const t = new DataTexture(new Float32Array(w * h * 4), w, h, RGBAFormat, FloatType); t.minFilter = t.magFilter = NearestFilter; t.needsUpdate = true; return t; };

export class LifeTable {
  constructor(ground) {
    this.seats = floats(ACROSS, LINES); this.seats.image.data.fill(-1); this.groups = floats(WORDS, GROUPS); this.ways = floats(256, 32); this.used = 0; this.dirty = true;
    this.target = new WebGLRenderTarget(ACROSS * TEXELS, LINES, { type: FloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });
    this.quad = new Quad('life-table', FRAGMENT, { ...ground.uniforms, uSeat: { value: this.seats }, uGroup: { value: this.groups }, uWay: { value: this.ways }, uShift: { value: new Vector4() }, uNow: { value: new Vector4() } }); this.size = new Vector2();
  }
  /** Can it be drawn without waiting? The first question starts its compiler. Drawn before that, it held the page for five and a half seconds in the middle of an arrival. */
  linked(gl) { return this.ready ||= linked(gl, this.quad.scene, this.quad.camera, this.target); }
  /** Before the world is drawn. Until then no animal has a place, and none is drawn. */
  render(gl, t, eye, shift, k) {
    const u = this.quad.uniforms; u.uShift.value.set(shift[0], shift[1], k, 0); u.uNow.value.set(t, eye.x, eye.y, eye.z);
    if (this.dirty) { this.dirty = false; this.seats.needsUpdate = this.groups.needsUpdate = true; }
    const was = gl.getRenderTarget(), clear = gl.autoClear; gl.autoClear = false; this.quad.render(gl, this.target); gl.setRenderTarget(was); gl.autoClear = clear;
  }
  dispose() { this.target.dispose(); this.quad.dispose(); for (const t of [this.seats, this.groups, this.ways]) t.dispose(); }
}
