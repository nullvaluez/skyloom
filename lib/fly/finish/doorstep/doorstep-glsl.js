import { TOOLS } from '../homes/house-shader.js';
import { GLOW } from './mesh.js';
import { PLANES } from './shade.js';
import { KIND, SLOT } from './slots.js';

/**
 * How a house one stands before looks: what each stuff sends back, how rough it
 * is, which way it is tilted, what of the sun its own laps and joints keep from
 * it. Everything in the house's frame, metres. Two pictures a stuff (texture
 * pack): uTone, its colour as shades round a paint and its height; uForm, its
 * normal. Lap siding, battens and the caps of a ridge are drawn by rule.
 */
const KINDS = Object.entries(KIND).map(([k, v]) => `#define K_${k.toUpperCase()} ${v}.`).join('\n');

export const VERTEX = /* glsl */ `
attribute float aTag; attribute vec2 aTurn, aAux, aEye; attribute vec4 aGlow; // aTurn: normal and hole, aEye: four bytes, each in two numbers, aGlow: sunlight that comes back from round about (mesh.js)
uniform vec4 uPaint[64]; uniform vec2 uSeen; // how much of it is there while it takes the place of its plain twin, and how far before its place it is drawn meanwhile (scene units, in depth alone)
flat varying vec4 vPaint, vHow; flat varying vec2 vWho; flat varying vec3 vAx, vAz, vSunH;
varying vec3 vP, vNh, vEh, vGlow; varying vec2 vAux; varying vec4 vOpen; varying float vDeep; flat varying vec4 vHole;
vec3 dUnfold(vec2 e) { vec3 n = vec3(e.x, 1. - abs(e.x) - abs(e.y), e.y); if (n.y < 0.) n.xz = (1. - abs(n.zx)) * vec2(n.x >= 0. ? 1. : -1., n.z >= 0. ? 1. : -1.); return normalize(n); }
`;
/** Before anything else in the vertex stage. aTag: 32 x number + slot. */
export const PLACE = /* glsl */ `
{ int tag = int(floor(aTag + .5)); if (tag < 0) tag += 65536; int slot = tag & 31; vPaint = uPaint[slot]; vHow = uPaint[slot + 32]; vWho = vec2(float(tag >> 5 & 1023), uPaint[32 + 31].x);
  int turn = (int(aTurn.x) & 65535) | (int(aTurn.y) << 16); vNh = dUnfold(vec2(float(turn & 2047), float(turn >> 11 & 2047)) / 1023.5 - 1.);
  float deep = float(turn >> 25 & 127) / 127., way = float(turn >> 22 & 7) * .78539816; vDeep = deep * deep * .6; vHole = vec4(sin(way), cos(way), tag >= 32768 ? 1. : 0., floor(aGlow.a * 255. + .5)); }
vP = position * .001; vAux = aAux * .001; vGlow = aGlow.rgb * aGlow.rgb * ${GLOW}; { vec2 e = aEye + 65536. * step(aEye, vec2(-.5)); vOpen = vec4(mod(e.x, 256.), floor(e.x / 256.), mod(e.y, 256.), floor(e.y / 256.)) / 255.; } vAx = normalize(modelMatrix[0].xyz); vAz = normalize(modelMatrix[2].xyz);`;
/** After the place in view space is known. */
export const SEEN = /* glsl */ `
vEh = -(transpose(mat3(modelViewMatrix)) * mvPosition.xyz) * (.001 / dot(modelViewMatrix[0].xyz, modelViewMatrix[0].xyz));
#ifdef FLY_IMAGE
vSunH = normalize(vec3(dot(vAx, flyF.sunDir.xyz), flyF.sunDir.y, dot(vAz, flyF.sunDir.xyz)));
#else
vSunH = vec3(0., 1., 0.);
#endif`;

export const FRAGMENT = /* glsl */ `
${KINDS}
flat varying vec4 vPaint, vHow; flat varying vec2 vWho; flat varying vec3 vAx, vAz, vSunH;
varying vec3 vP, vNh, vEh, vGlow; varying vec2 vAux; varying vec4 vOpen; varying float vDeep; flat varying vec4 vHole; // vEh: the way to the eye, metres; vGlow: how much of the sun's light comes back from what it falls on round about; vDeep: how far behind the wall's face, in a hole that looks along (vHole.x, 0, vHole.y), under a round arch where vHole.z is 1; vHole.w: what is drawn by rule here (Mesh.rule)
uniform highp sampler2DArray uTone, uForm; uniform vec4 uSpan[20]; // uSpan: 1 / metres of a picture, its layer (below 0: none), from its lowest to its highest (m)
uniform vec3 uGreen[16]; // paints of what grows (TONES in green.js)
uniform vec2 uSeen;
uniform vec4 uNight; // how dark it is, share of lit rooms at this hour, wet, seconds
uniform highp sampler2D uShade; uniform vec4 uBox[2], uPaint[64]; // what of the house throws shade on it (shade.js); the box round it, and in how many groups those are, scene units a metre
const vec3 D_LUM = vec3(.2126, .7152, .0722);
${TOOLS}
vec3 dCol, dN, dLamp = vec3(0.), dAway = vec3(0.); float dRough = .8, dMetal = 0., dGlass = 0., dSun = 1., dOpen = 1., dFar, dHigh = 1.; // dHigh: how high this place stands out of its stuff, 0..1
/** The frame of a surface: right, up along it, out. */
void dFrame(vec3 n, out vec3 T, out vec3 B) { T = abs(n.y) > .97 ? vec3(1., 0., 0.) : normalize(vec3(n.z, 0., -n.x)); B = cross(n, T); }
vec3 dPaint(float seed) { return vPaint.rgb; }

/** Lap siding: boards e apart, each standing out below and tucked in above. The butt throws a line of shade as high as the sun makes it. */
void dLaps(vec2 p, vec2 w, vec3 L, float e, float t) {
  float d = e - mod(p.y, e), at = floor(p.y / e), s = L.z > .02 && L.y > 0. ? clamp(t * L.y / L.z, 0., e * .8) : L.z > .02 ? 0. : e, px = w.y;
  // d: how far below the butt above. The dark under it is a line of its own; both are averaged over the sample.
  float line = hLines(p.y + s * .5, e, max(s, 1e-4), px) * step(1e-4, s), soft = mix(.055, .55 * exp(-d / .007) + .10 * exp(-d / .03), 1. - smoothstep(.02, .09, px));
  dSun *= 1. - line * .97; dOpen *= 1. - soft; dN = normalize(dN + vec3(0., t / e, 0.) * 1.0);
  float own = hh(vec2(at, floor(p.x / 3.66 + .37 * mod(at, 3.)))); dCol *= .985 + .03 * own;
  float near = 1. - smoothstep(.0012, .0035, max(w.x, w.y)); // the seam of two boards, the pressed grain
  if (near > 0.) { float seam = abs(fract(p.x / 3.66 + .37 * mod(at, 3.)) - .5) * 3.66; dOpen *= 1. - .5 * near * step(seam, .0016); float g = hn(vec2(p.x * 9., p.y * 260.)) * .6 + hn(vec2(p.x * 21., p.y * 520.)) * .4; dN.y += (g - .5) * .10 * near; dCol *= 1. + (g - .5) * .07 * near; }
  dRough = .58;
}
/** Battens every e, b wide, t thick; or with t below 0 grooves in a boarded ceiling. */
void dBattens(vec2 p, vec2 w, vec3 L, float e, float b, float t) {
  float x = mod(p.x + e * .5, e) - e * .5, on = hLines(p.x, e, b, w.x), side = sign(L.x), s = t > 0. && L.z > .02 ? clamp(t * abs(L.x) / L.z, 0., e - b) : 0.;
  if (t > 0.) { float shade = hLines(p.x + side * (b + s) * .5, e, max(s, 1e-4), w.x) * step(1e-4, s); dSun *= 1. - .97 * shade; dOpen *= 1. - .38 * (1. - on) * (1. - smoothstep(.0, .035, abs(x) - b * .5)) * (1. - smoothstep(.02, .1, w.x)); }
  else dOpen *= 1. - .75 * on;
  dRough = .6;
}

/** A stuff from its pictures. uv in metres; how: strength of its form. Near by it has depth: what stands before hides what lies behind, and the low sun fills its joints with shade. */
void dStuff(vec2 uv, vec2 gx, vec2 gy, float kind, vec3 T, vec3 B, vec3 n, float seed, float form) {
  vec4 S = uSpan[int(kind + .5)]; float k = S.x, deep = S.w - S.z; vec3 E = normalize(vEh), e = vec3(dot(E, T), dot(E, B), dot(E, n)), l = vec3(dot(vSunH, T), dot(vSunH, B), dot(vSunH, n)); vec2 q = uv * k + seed; gx *= k; gy *= k;
  float px = max(length(gx), length(gy)) / k, near = deep > .004 && !(kind == K_LEAF && vOpen.z > 0.) ? 1. - smoothstep(.0018, .0045, px) : 0.; // a bush's skin is its own depth
  if (near > 0. && e.z > .05) { // walk the ray in until it is under the surface
    vec2 go = -e.xy / max(e.z, .18) * deep * k * near; float h = 1., was = 1., high = 1.; const float N = 14.;
    for (int i = 0; i < 14; i++) { h = textureGrad(uTone, vec3(q + go * (1. - high), S.y), gx, gy).a; if (h >= high) break; was = h; high -= 1. / N; }
    float a = h - high, b = high + 1. / N - was; high += clamp(a / max(a + b, 1e-4), 0., 1.) / N; q += go * (1. - min(high, 1.));
    if (l.z > .03 && dot(vSunH, vNh) > 0.) { vec2 up = l.xy / l.z * deep * k; float at = textureGrad(uTone, vec3(q, S.y), gx, gy).a, room = 1. - at, dark = 0.; for (int i = 1; i <= 10; i++) { float s = room * float(i) / 10.5; float t = textureGrad(uTone, vec3(q + up * s, S.y), gx, gy).a; dark = max(dark, (t - at - s) / (.05 + .5 * s)); } dSun *= 1. - near * smoothstep(.0, 1., dark * 1.6); }
  }
  vec4 tone = textureGrad(uTone, vec3(q, S.y), gx, gy); dHigh = tone.a; if (kind == K_LEDGE || kind == K_ASHLAR) tone.rgb = mix(vec3(dot(tone.rgb, D_LUM)), tone.rgb, .5); /* stones of one quarry: in a low sun half of what parts them is enough */ if (kind == K_BRICK) tone.rgb = mix(tone.rgb, vec3(dot(tone.rgb, D_LUM)), .75 * smoothstep(.16, .36, dot(vPaint.rgb, D_LUM))); /* under white paint a red brick is none */ vec2 f = textureGrad(uForm, vec3(q, S.y), gx, gy).rg * 2. - 1.; f *= form;
  // The game's last pass doubles what lies apart in the dark and flattens the lights: a dark stuff's own pattern is laid on softer, a light one's stronger.
  dCol *= pow(tone.rgb * 2., vec3(mix(kind == K_BRICK ? .8 : .55, 1.4, smoothstep(.04, .45, dot(vPaint.rgb, D_LUM)))));
  if (kind == K_BRICK) dCol = mix(dCol, vec3(dot(dCol, D_LUM)) * vec3(1.07, 1., .90), .8 * (1. - smoothstep(.22, .62, tone.a))); // mortar is grey, whatever the brick
  dN = normalize(T * f.x + B * f.y + n * sqrt(max(.05, 1. - dot(f, f)))); dOpen *= mix(1., .55 + .45 * smoothstep(0., .6, tone.a), near * .8);
}

/** A room behind the glass, and what hangs before it. p: place on the pane from the middle of the window's sill (m), z: 0 at the pane; W: width and height of the window (m). Leaves what lights up by itself in dLamp, what the day lights in dCol. */
void dRoom(vec2 p, vec2 W, float id, vec3 T, vec3 B, vec3 n) {
  vec3 E = normalize(vEh), d = -vec3(dot(E, T), dot(E, B), dot(E, n)); d.z = min(d.z, -.02);
  float a = hh(id * 7.7 + vWho.y * 71.), b = hh(id * 3.3 + vWho.y * 13. + 2.), c = hh(id * 5.1 + vWho.y * 29. + 4.); bool low = W.y > 1.9;
  // The blind: slats 5 cm apart behind the pane, down to somewhere; or curtains at both sides.
  float hang = low ? 0. : a < .46 ? mix(.25, 1., b * b) : a < .60 ? 1. : 0.; vec2 q = p + d.xy / -d.z * .07; vec3 room = vec3(0.); float k = 0.; vec3 cloth = mix(vec3(.58, .56, .52), vec3(.44, .37, .28), step(.62, hh(id * 9.1 + vWho.y * 7.)));
  if (hang > 0. && q.y > W.y * (1. - hang)) { float s = fract(q.y / .05), w = clamp(fwidth(q.y) / .05, 0., 1.), t = clamp(d.y / -d.z, -1.2, 1.2); float gap = a < .14 ? .5 : .0, open_ = step(s, gap * (1. - abs(t))) * (1. - w) + gap * w * .6; k = 1. - open_; cloth *= mix(.86, .62 + .5 * s, 1. - w) * (1. - .25 * step(abs(abs(q.x) - W.x * .28), .006)); }
  else if (a > .72 && !low) { float at = abs(q.x) / (W.x * .5), fold = .5 + .5 * sin(q.x * 62. + 3. * sin(q.x * 17. + id)); k = smoothstep(.60 + .2 * c, .62 + .2 * c, at + .03 * sin(q.y * 3.)); cloth = mix(vec3(.60, .56, .50), vec3(.42, .45, .47), step(.5, c)) * (.55 + .5 * fold); }
  // The room: a box 3 to 5 m deep, wider than its window, floor below the sill.
  vec3 lo = vec3(-W.x * .5 - .5 - 1.4 * b, -(low ? .02 : .75), -3.2 - 1.8 * c), hi = vec3(W.x * .5 + .5 + 1.2 * (1. - b), W.y + .42, 0.), o = vec3(p, -.02), t = (mix(lo, hi, step(0., d)) - o) / d; t = mix(t, vec3(1e3), vec3(lessThan(abs(d), vec3(1e-4)))); float s = min(t.x, min(t.y, t.z)); vec3 h = o + d * s; float far = -h.z / -lo.z;
  vec3 wall = mix(vec3(.50, .46, .39), vec3(.40, .43, .42), step(.55, c)), what = wall; if (s == t.y) what = d.y < 0. ? vec3(.17, .115, .07) : vec3(.62); else if (s == t.z) { vec2 u = abs(h.xy - vec2(mix(-.8, .7, b), 1.25)) - vec2(.42, .30); what = max(u.x, u.y) < 0. ? mix(vec3(.10, .13, .17), vec3(.36, .28, .17), step(-.03, max(u.x, u.y))) : wall; if (h.y < .95 && abs(h.x - mix(.9, -.9, b)) < .85) what = vec3(.085, .075, .07); }
  float day = mix(.34, .035, smoothstep(0., .8, far)) * (d.y < 0. && s == t.y ? 1.5 : 1.);
  #ifdef FLY_IMAGE
  vec3 in_ = flyF.amb[4].rgb + flyF.sunE.rgb * .10;
  #else
  vec3 in_ = vec3(1.);
  #endif
  room = what * in_ * day * .3183;
  float lit = step(1. - uNight.y, c) * uNight.x; room += what * vec3(1., .66, .36) * lit * .9 * (.4 + .6 * smoothstep(0., .5, far)); dLamp += room * (1. - k) * .74 + cloth * vec3(1., .72, .44) * lit * .5 * k;
  { // in one dark room out of seven the television is on: its light jumps from picture to picture, on the curtain too
    float on = step(.86, hh(id * 11.3 + vWho.y * 43.)) * (1. - lit) * step(.12, uNight.y) * uNight.x, t = uNight.w / 2.3 + id * 7. + vWho.y * 31., cut = floor(t) + step(.62, fract(t)) * .5, v = (.35 + .65 * hh(cut)) * (.86 + .14 * hh(floor(uNight.w * 9.) + id)); vec3 tv = mix(vec3(.30, .46, 1.), vec3(.85, .80, .74), .55 * hh(cut + 3.)) * v * on;
    dLamp += what * tv * .62 * (1. - .6 * far) * (1. - k) + cloth * tv * .30 * k;
  }
  dCol = cloth * .62 * k; dOpen *= mix(1., .8, k); dGlass = 1.; dRough = .05;
}

/** Seen from afar a window is one pane, and its frame, sashes and bars are what of the pixel they would cover (joinery.js, RULE). p: from the middle of the window's foot; W: its size; w: the pixel, m. */
void dSash(vec2 p, vec2 W, vec2 w) {
  // Its part of the window: SHARES and partOf in joinery.js.
  { float k = floor(vWho.x / 64.), i = mod(k, 3.), m = floor(k / 3.), n = min(m, 2.) + 1., r = max(1., m - 1.), u = (W.x - .075 * (n - 1.)) / (n < 2.5 ? n : 2. + r), a = i < .5 ? 0. : i < 1.5 ? u + .0375 : (1. + r) * u + .1125, b = i > n - 1.5 ? W.x : i < .5 ? u + .0375 : (1. + r) * u + .1125; p.x += W.x * .5 - (a + b) * .5; W.x = b - a; }
  float c = vHole.w - 128.; bool frame = c >= 64.; c = mod(c, 64.); bool low = c >= 32.; c = mod(c, 32.); bool hung = c >= 16.; c = mod(c, 16.); vec2 n = vec2(mod(c, 4.), floor(c / 4.)) + 1., half_ = W * .5 - .087, q = vec2(p.x, p.y - W.y * .5);
  float at = hung ? .027 : -half_.y, tall = half_.y - at, up = hung ? hSpan(q.y - (half_.y + at) * .5, tall * .5, w.y) : 1., grid = max(up, low ? 1. - up : 0.), rail = hung ? hSpan(q.y, .027, w.y) : 0.;
  float bars = max(n.x > 1. ? hLines(q.x + half_.x, 2. * half_.x / n.x, .019, w.x) : 0., n.y > 1. ? hLines(abs(q.y) - at, tall / n.y, .019, w.y) : 0.) * grid, k = max(rail, bars) * hRect(q, half_, w); if (frame) k = max(k, 1. - hRect(q, half_, w));
  dCol = mix(dCol, uPaint[${SLOT.frame}].rgb, k); dGlass *= 1. - k; dRough = mix(dRough, .42, k); dLamp *= 1. - k; dOpen *= 1. - .12 * (1. - k) * (frame ? 1. : 0.);
}
/** The same for a garage door: the joints of its four sections, its raised panels, its lights. */
void dPanels(vec2 p, vec2 W, vec2 w, vec3 T, vec3 B, vec3 n) {
  bool lights = vHole.w >= 32.; float m = mod(vHole.w, 32.), cw = (W.x - .11 - .05 * (m - 1.)) / m, h = W.y * .25, x = p.x + W.x * .5 - .055, i = clamp(floor(x / (cw + .05)), 0., m - 1.), r = clamp(floor(p.y / h), 0., 3.), joint = hLines(p.y, h, .007, w.y);
  vec2 q = vec2(x - i * (cw + .05) - cw * .5, p.y - (r + .5) * h), half_ = vec2(cw * .5, h * .5 - .063); dCol *= 1. - .9 * joint;
  if (lights && r > 2.5) { float g = hRect(q, half_ - .012, w); dCol = mix(dCol, vec3(.030, .034, .039), g); dGlass = g; dRough = mix(dRough, .06, g); return; }
  float in_ = hRect(q, half_, w), rim = in_ - hRect(q, half_ - .007, w); vec2 e = half_ - .018; float side = hSpan(q.x, half_.x, w.x), high = hSpan(q.y, half_.y, w.y);
  dN = normalize(n + B * .3 * side * (hSpan(q.y - e.y, .012, w.y) - hSpan(q.y + e.y, .012, w.y)) + T * .3 * high * (hSpan(q.x - e.x, .012, w.x) - hSpan(q.x + e.x, .012, w.x))); dOpen *= 1. - .45 * rim; dSun *= 1. - .35 * rim;
}

/** A shrub: a card with the picture of its leaves and twigs, or the dark behind them, or the wood of a tree. vHole.w: 1 + its paint, 17 + it for the dark, 33 + it for wood; vOpen.w: a shade of its own. */
void dGreen(vec3 n, vec3 T, vec3 B) {
  float code = vHole.w - 1., t = mod(code, 16.); vec3 paint = (t < .5 ? vPaint.rgb : uGreen[int(t)]) * mix(vec3(.78, .82, .76), vec3(1.24, 1.18, 1.12), vOpen.w); dRough = .62;
  if (code > 31.5) { dCol = paint * (.72 + .5 * hn(vec2(dot(vP, T) * 55., vP.y * 7.))); dN = n; dRough = .85; return; }
  if (code > 15.5) { vec4 S = uSpan[int(K_LEAF)]; vec2 q = vec2(dot(vP, T), dot(vP, B)) * S.x; vec4 a = texture(uTone, vec3(q, S.y)); dCol = paint * a.rgb * 1.5; dN = n; dSun *= .5; dOpen *= .35 + .65 * a.a; return; }
  float layer = uSpan[int(K_TWIG)].y; vec2 gx = dFdx(vAux), gy = dFdy(vAux); vec4 a = textureGrad(uTone, vec3(vAux, layer), gx, gy); float w = max(length(gx), length(gy)) * 1024.; // texels under a pixel: from afar a leaf is less than one, and the shrub must not grow thin
  if (a.a < mix(.5, t > 9.5 && t < 11.5 || t > 14.5 ? .36 : .16, smoothstep(1., 9., w))) discard; vec2 f = textureGrad(uForm, vec3(vAux, layer), gx, gy).rg * 2. - 1.; dCol = paint * a.rgb * 2.;
  // Leaves stand every way and shade each other: what faces the sun gets half of it, and some of it comes round to the other side.
  dN = normalize(n + (T * f.x + B * f.y) * .8 + vSunH * .4); dSun *= .58;
}

/** What the house itself leaves of the sun here. l: the way to it. A solid is a few planes: the ray is in it from the last one it enters to the first it leaves; by how much it misses, against the size of the sun at that distance, is the soft edge. */
float dOwnSun(vec3 n, vec3 l) {
  float lit = 1., px = dFar * .0006; vec3 o = vP + n * .003; bool leaf = abs(vPaint.w - K_LEAF) < .5; // a bush is rounder than its solid: that one does not shade it
  if (vDeep > .002) { // out through the mouth of the hole first
    vec3 N = vec3(vHole.x, 0., vHole.y), q = vec3(dot(l, vec3(N.z, 0., -N.x)), l.y, dot(l, N)); if (q.z < .01) return 0.; float t = vDeep / q.z, R = t * .00465 + px; vec2 e = vAux + q.xy * t, W = vOpen.zw * vec2(6.375); float a = min(W.x * .5 - abs(e.x), min(e.y, W.y - e.y));
    if (vHole.z > .5 && e.y > W.y - W.x * .5) a = W.x * .5 - length(vec2(e.x, e.y - W.y + W.x * .5)); lit = smoothstep(-R, R, a); if (lit <= 0.) return 0.; o = vP + l * t + N * .004;
  }
  vec3 room = (mix(uBox[0].xyz, uBox[1].xyz, step(0., l)) - o) / mix(l, vec3(1e-5), vec3(lessThan(abs(l), vec3(1e-5)))); dAway = l * (max(0., min(room.x, min(room.y, room.z))) + .3);
  for (int g = 0, m = int(uBox[0].w); g < m; g++) { vec4 G = texelFetch(uShade, ivec2(0, g), 0); vec3 u = G.xyz - o; float z = dot(u, l), s = G.w + max(z, 0.) * .005 + px; if (z < -G.w || dot(u, u) - z * z > s * s) continue; vec2 at = texelFetch(uShade, ivec2(1, g), 0).xy;
  for (int i = int(at.x), end = int(at.x + at.y); i < end; i++) {
    vec4 b = texelFetch(uShade, ivec2(0, i), 0); b.w = mod(b.w, 64.); vec3 c = b.xyz - o; float a = dot(c, l); if (a < -b.w) continue; float r = b.w + max(a, 0.) * .005 + px; if (dot(c, c) - a * a > r * r) continue;
    float in_ = 0., out_ = 1e4, fi = 0., fo = 1.; bool miss = false;
    for (int k = 0; k < ${PLANES}; k++) {
      vec4 h = texelFetch(uShade, ivec2(1 + k, i), 0); if (dot(h.xyz, h.xyz) < .5) break; float d = dot(h.xyz, o) - h.w, s = dot(h.xyz, l), f = sqrt(max(0., 1. - s * s)) / max(abs(s), 1e-4);
      if (abs(s) < 1e-4) { if (d > 0.) { miss = true; break; } } else if (s < 0.) { float t = -d / s; if (t > in_) { in_ = t; fi = f; } } else { float t = -d / s; if (t < out_) { out_ = t; fo = f; } }
    }
    if (miss || out_ < .085 || (leaf && in_ <= 0.)) continue; float R = max(in_, 0.) * .00465 + px; lit *= 1. - smoothstep(-R, R, (out_ - in_) / max(fi + fo, .05)); if (lit < .004) return 0.;
  } }
  return lit;
}

/** What a pane mirrors: the way a look goes on from it, through the house's own solids. 1: out into the open; else 0, and dMet is the paint it meets. A column of the porch stands in the window behind it. */
vec3 dMet = vec3(0.);
float dMirror(vec3 r) {
  vec3 N = vec3(vHole.x, 0., vHole.y), o = vP + r * (vDeep / max(dot(r, N), .12)) + N * .01; float best = 60.; int who = -1;
  for (int g = 0, m = int(uBox[0].w); g < m; g++) { vec4 G = texelFetch(uShade, ivec2(0, g), 0); vec3 u = G.xyz - o; float z = dot(u, r); if (z < -G.w || z - G.w > best || dot(u, u) - z * z > G.w * G.w) continue; vec2 at = texelFetch(uShade, ivec2(1, g), 0).xy;
  for (int i = int(at.x), end = int(at.x + at.y); i < end; i++) {
    vec4 b = texelFetch(uShade, ivec2(0, i), 0); float R = mod(b.w, 64.); vec3 c = b.xyz - o; float a = dot(c, r); if (a < -R || a - R > best || dot(c, c) - a * a > R * R) continue; float in_ = 0., out_ = 1e4; bool top = false;
    for (int k = 0; k < ${PLANES}; k++) { vec4 h = texelFetch(uShade, ivec2(1 + k, i), 0); if (dot(h.xyz, h.xyz) < .5) break; float d = dot(h.xyz, o) - h.w, s = dot(h.xyz, r), t = -d / (abs(s) < 1e-4 ? 1e-4 : s); if (s < 0.) { if (t > in_) { in_ = t; top = h.y > .3; } } else out_ = min(out_, t); }
    if (in_ > .02 && in_ < out_ && in_ < best) { best = in_; who = int(b.w / 64.); who = top ? who >> 5 : who & 31; }
  } }
  if (who < 0) return 1.; dMet = uPaint[who].rgb; return 0.;
}

/** Colour, roughness, glass, light of its own, the tilt of the surface in the house's frame. */
void dSurface() {
  vec3 n = normalize(vNh), T, B; dFrame(n, T, B); float kind = floor(vPaint.w + .5), seed = vWho.y; vec2 flat_ = vec2(dot(vP, T), dot(vP, B)), uv = kind == K_LEAF ? (n.y < .72 ? vAux : vP.xz) : kind == K_SHINGLE || kind == K_CAP ? vAux : kind == K_WOOD ? (vHow.x > .5 ? flat_ : flat_.yx) : flat_, gx = dFdx(uv), gy = dFdy(uv), w = max(vec2(length(vec2(gx.x, gy.x)), length(vec2(gx.y, gy.y))), 1e-5);
  vec3 L = vec3(dot(vSunH, T), dot(vSunH, B), dot(vSunH, n)); dFar = length(vEh); dN = n; dCol = kind == K_LEAF ? mix(vPaint.rgb, vec3(.20, .115, .055), vOpen.w) : vPaint.rgb;
  float broad = hn(vec2(flat_.x * .45, vP.y * .30) + seed * 37.), fine = hn(flat_ * 5.3 + seed * 91.), up = clamp(n.y, 0., 1.);
  if (kind == K_GLASS) { dRoom(vAux, vOpen.zw * 6.375, vHole.w > 127.5 ? mod(vWho.x, 64.) : vWho.x, T, B, n); if (vHole.w > 127.5) { vec2 a = vec2(length(vec2(dFdx(vAux.x), dFdy(vAux.x))), length(vec2(dFdx(vAux.y), dFdy(vAux.y)))); dSash(vAux, vOpen.zw * 6.375, max(a, 1e-5)); } return; }
  if (kind == K_LAMP) { dCol = vec3(.30, .28, .24); dRough = .2; dLamp = vPaint.rgb * mix(.0, 9., uNight.x) * (fract(vWho.y * 57.) < .4 ? smoothstep(13., 11.6, length(vEh.xz)) : 1.); return; } // four lamps in ten beside a door go on as one comes up to it
  if (kind == K_DARK) { dCol = vec3(.012); dRough = .9; dOpen = .2; return; } if (kind == K_LEAF && vHole.w > .5) { dGreen(n, T, B); return; }
  if (kind == K_SIDING) dLaps(flat_, w, L, vHow.x, vHow.y);
  else if (kind == K_BOARDS) { bool deck = abs(n.y) > .5; vec2 a = vec2(length(vec2(dFdx(vAux.x), dFdy(vAux.x))) + 1e-5); dBattens(deck ? vAux : flat_, deck ? a : w, L, deck ? .083 : vHow.x, deck ? .006 : vHow.y, deck ? -1. : vHow.z); }
  else if (kind == K_METAL) { dMetal = .85; dRough = .34 + .22 * fine; dCol *= .80 + .3 * broad; }
  else if (kind == K_CAP) { // caps lie over each other like the courses of a roof, their edges across the line
    float r = floor(uv.x / .145), f = fract(uv.x / .145), id = hh(vec2(r, seed * 57.)); dCol *= mix(1., mix(.80, 1.18, id), 1. - smoothstep(.05, .2, w.x)); dOpen *= 1. - .5 * (1. - smoothstep(.0, .10, f)) * (1. - smoothstep(.03, .12, w.x)); dCol *= .82 + .36 * hh(floor(uv * 420.) + r) * (1. - smoothstep(.002, .006, w.x)) + .18 * smoothstep(.002, .006, w.x); dRough = .93; dN = normalize(dN + (B * .04)); if (vOpen.z > 0.) dCol *= .75; // the edge of the shingles
  } else if (kind >= K_SHAKES) {
    float form = kind == K_SHINGLE ? 1. : kind == K_STUCCO ? 1.1 : 1.; dRough = kind == K_SHAKES ? .66 : kind == K_WOOD ? .55 : .93; dStuff(uv, gx, gy, kind, T, B, n, fract(seed * 17.31 + kind * .37) * (kind == K_SHINGLE ? 0. : 1.), form);
    if (kind == K_SHINGLE) { float a = hn(vec2(uv.x * .55, uv.y * .16) + seed * 53.), s = hn(vec2(uv.x * 2.3, uv.y * .28) + 7.); dCol *= mix(.86, 1.12, a * .65 + s * .35); dCol *= 1. - .10 * smoothstep(.55, .95, hn(vec2(uv.x * 1.1, uv.y * .22) + 19.)); }
    if (kind == K_STUCCO) dCol *= .98 + .04 * broad;
    if (kind == K_LEAF) { // a skin keeps only the leaves that reach it (house.js, bush); every bush has a green of its own
      if (dHigh < vOpen.z) discard; float a = hn(flat_ * 2.7 + 5.), b = hn(vec2(vP.x, vP.z) * 7.3 + vP.y * 5.); dCol *= mix(vec3(.72, .78, .70), vec3(1.30, 1.22, 1.02), .55 * a + .45 * b) * mix(vec3(.90, .93, .84), vec3(1.10, 1.05, 1.10), hh(vWho.x * 3.7)); dRough = .62; dOpen *= mix(.62, 1., smoothstep(-.3, .7, n.y)); }
    if (kind == K_CONCRETE && vHow.x > 0.) { vec2 j = vec2(hLines(flat_.x, vHow.x, .010, w.x), hLines(flat_.y, vHow.y, .010, w.y)); dCol *= 1. - .72 * max(j.x, j.y); }
  } else { dRough = vHow.x > 0. ? vHow.x : .42; dCol *= .985 + .03 * fine; if (vHole.w > .5) dPanels(vAux, vOpen.zw * 6.375, max(vec2(length(vec2(dFdx(vAux.x), dFdy(vAux.x))), length(vec2(dFdx(vAux.y), dFdy(vAux.y)))), 1e-5), T, B, n); }
  // Weather: dust and splashes at the foot, the sheltered top a little lighter, streaks on what stands upright.
  if (up < .5 && kind != K_METAL && kind != K_LEAF) { float splash = exp(-max(vP.y - .02, 0.) / .16) * (.55 + .5 * fine), streak = kind == K_PAINT ? 0. : smoothstep(.55, .95, hn(vec2(flat_.x * 7. + seed * 11., vP.y * .35))) * .035; dCol = mix(dCol, dCol * vec3(.62, .56, .47), .55 * splash); dCol *= 1. - streak; }
  float pale = smoothstep(.15, .6, dot(vPaint.rgb, D_LUM)); dCol *= .985 + .03 * broad; dSun *= 1. - pale * (.10 * broad + .05 * fine); // a light wall is never quite even in the sun; in the shade the last pass would make stains of it
  if (kind == K_PAINT && n.y > .6) dCol *= mix(vec3(1.), vec3(.74, .71, .65), .8 * smoothstep(.6, .95, n.y)); // what looks up gathers dust
}
void dSunlight() { vec3 n = normalize(vNh); if (dot(n, vSunH) > 0. && dSun > .004 && uBox[0].w > .5) dSun *= dOwnSun(n, vSunH); }

#ifdef FLY_IMAGE
/** The light in the shade: the sky this place sees, and what everything round it sends on of the sky's and of the sun's (open.js). w: the normal, true axes. */
vec3 dShade(vec3 w) {
  float up = .5 + .5 * w.y, back = vOpen.y * .5; vec3 sky = max(flyAmbient(w) - flyF.amb[1].rgb * (1. - up), vec3(0.)) / max(up, .08);
  vec3 round_ = mix(vec3(1., 1.05, .84), vec3(1.03, 1., .94), smoothstep(.05, .15, back)) * back * flyF.amb[0].rgb + vGlow * flyF.sunE.rgb;
  round_ *= 1.2; // columns a fifth of a metre wide lose some: held against the path tracer in a porch, noon and low sun
  // An eye that stands before a porch sees the brick in it. The last pass turns what is dark by nature and in the shade as well to black: near by it gets back a part, less the lighter it is painted.
  float eyes = mix(clamp(pow(.32 / max(dot(dCol, D_LUM), .02), .5), 1., 2.2), 1., smoothstep(60., 180., dFar));
  return (sky * min(vOpen.x, up) + round_) * dOpen * eyes;
}
#endif
`;
