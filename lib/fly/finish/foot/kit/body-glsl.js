import { BONES, SIDE } from './arms.js';
import { GEAR, GONE, LIGHT } from './cloth-glsl.js';

/**
 * The program of one's own body: gloves, sleeves, legs, boots and what is worn over them. A corner hangs on two bones and follows two ways, one toward the fist or the
 * long arm, one toward the open hand (art/finish/foot/body/skin.py). The light is that of the wing (cloth-glsl.js LIGHT), and what the body shades of itself comes out
 * of a small picture of it from the sun.
 */
export const STUFF = { SUIT: 0, GLOVE: 1, BOOT: 2, WEB: 3, YELLOW: 4, BLACK: 5, STEEL: 6, DIAL: 7, RED: 8, ELASTIC: 9, BLOCK: 10, SEWN: 11, CORD: 12, BRASS: 13 }; // as in art/finish/foot/body/gear.py
/** The page: pieces of 2048 by 2048 texels, five of them left at every edge (skin.py PAGE), and how many metres of cloth lie across a whole page there. */
const OPEN = 0.5, LONG = 448 / 2048, SLEEVE = { from: [5, 1029], size: [438, 1014], round: 0.39, s: [-0.2562, 0.2744] }, ZIP = [0.27, -0.178, -0.036]; // to the open hand, to the long arm; where the sleeve lies, m round it, m from the elbow at its ends; the zip as in limbs_of.py
const HALF = 0.05; // m that are 1 in the file (skin.py HALF)
const S = STUFF, f = (x) => { const s = String(Number(x.toPrecision(7))); return /[.e]/.test(s) ? s : `${s}.`; };
const HEAD = 'precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;\nuniform vec3 uEye; uniform float uTime;\n';

export const VERTEX = /* glsl */ `${HEAD}
uniform vec4 uBones[${BONES * 3}], uWas[${BONES * 3}]; uniform mat4 uViewProj; uniform float uUnit;
uniform vec4 uShut; // the fist of the left hand and of the right one, 1 closed, .5 as it was sewn, 0 open; how far each arm is bent, 1 as it was sewn, 0 long
uniform vec4 uWind; // where it blows to, body frame; its force, 1 at 50 m/s
uniform vec4 uLand[3], uFloor; // from the harness to the land: east, south, up in true metres; under the left boot and the right one how high the ground lies, and how high its grass is
uniform float uTaken, uPast; // 1: the toggles are in the hands, not in their keepers; s since the last picture
in vec4 aPos, aWay, aWay2, aLean, aLean2, aBone; in vec2 aUv;
out vec3 vP, vN; out vec2 vUv; out vec3 vTone; out float vHalf; out vec2 vGrain; out vec4 vLand; flat out int vStuff; // vLand: where a place of a boot or a trouser leg is, east and south, how high over the ground, and how high the grass is there; all else is far over it
// vTone: light or shade of the thing itself, how far the arm is long, m this place went since the last picture; vHalf: m from the middle of a strap to its edge; vGrain: m round a glove and along it
invariant gl_Position;
vec3 on(vec4 m[${BONES * 3}], int b, vec4 p) { b *= 3; return vec3(dot(m[b], p), dot(m[b + 1], p), dot(m[b + 2], p)); }
vec3 out_(vec2 e) { vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1.); return normalize(n); }
void main() {
  int a = int(aBone.x + .5), b = int(aBone.y + .5), kind = int(aBone.w + .5); bool right = a >= ${SIDE.length} && a < ${BONES - 1}; float k = aBone.z / 255., shut = right ? uShut.y : uShut.x, far = 1. - (right ? uShut.w : uShut.z);
  vec2 w = kind == ${S.GLOVE} ? vec2(max(0., 2. * shut - 1.), max(0., 1. - 2. * shut)) : vec2(far, 0.);
  vec4 p = vec4((aPos.xyz + aWay.xyz * w.x + aWay2.xyz * w.y) * uUnit, 1.); vec3 n = normalize(out_(aLean.xy) * (1. - w.x - w.y) + out_(aLean.zw) * w.x + out_(aLean2.xy) * w.y);
  if (kind > ${S.BOOT} && aWay.w > 128. && uTaken > .5) p.xyz = vec3(0., .2, 0.); // the folded toggle is gone from its keeper
  vP = on(uBones, a, p) * k + on(uBones, b, p) * (1. - k); vN = normalize(on(uBones, a, vec4(n, 0.)) * k + on(uBones, b, vec4(n, 0.)) * (1. - k)); vec3 was = on(uWas, a, p) * k + on(uWas, b, p) * (1. - k);
  if (kind == ${S.SUIT} && uWind.w > .001) { // the cloth beats in the wind, most where it does not press it on
    vec3 y = normalize(on(uBones, b, vec4(0., 1., 0., 0.))); float lee = smoothstep(-.35, .75, dot(vN, uWind.xyz)), hold = smoothstep(.02, .12, aUv.y) * (1. - smoothstep(.66, .74, aUv.y)), s = aUv.y * 74. - uTime * 118. + aUv.x * 60., t = aUv.y * 31. - uTime * 74. + aUv.x * 97., high = .0075 * uWind.w * lee * hold;
    vP += vN * high * (sin(s) + .6 * sin(t)); was += vN * high * (sin(s + uPast * 118.) + .6 * sin(t + uPast * 74.)); vN = normalize(vN - y * high * 74. * (cos(s) + .25 * cos(t)) * 1.1);
  }
  vUv = right && (kind == ${S.YELLOW} || kind == ${S.SEWN}) ? vec2(1. - aUv.x, aUv.y) : aUv; vHalf = aLean2.z * ${f(HALF)}; vGrain = vec2(aWay.w, aWay2.w) * uUnit; vLand = kind == ${S.BOOT} || kind == ${S.SUIT} && aUv.x > ${f(LONG * 2)} ? vec4(dot(uLand[0], vec4(vP, 1.)), dot(uLand[1], vec4(vP, 1.)), dot(uLand[2], vec4(vP, 1.)) - (right ? uFloor.y : uFloor.x), right ? uFloor.w : uFloor.z) : vec4(0., 0., 9., 0.); vTone = vec3(aPos.w / 255., kind == ${S.GLOVE} ? 1. - shut : far, length(vP - was)); vStuff = kind; gl_Position = uViewProj * vec4(vP, 1.);
}`;

/** Whoever stands in grass stands in it: what is lower than the blades before it is not seen. The blades are those of chance, a finger apart, each a point; on the lawn of foot/ground/ they are as high as its own. */
const STANDS_IN = /* glsl */ `
in vec4 vLand; uniform float uRagged; // 1 blades, 0 snow or sand
float chance(vec2 c) { vec3 q = fract(vec3(c.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float blades(vec2 p) { vec2 a = vec2(dot(p, vec2(.83, .56)), dot(p, vec2(-.61, .79))) / .0085, c = floor(a), t = abs(fract(a) - .5) * 2.; vec2 h = vec2(chance(c.xx + 3.), chance(c.yy + 11.)) * .75 + .25; h *= 1. - t * t; return mix(.7, max(h.x, h.y), uRagged); }
bool inTurf() { return vLand.z < vLand.w && vLand.z < vLand.w * blades(vLand.xy); }`;
/** Thrown out of his aircraft he does not look into his own sleeve or trouser leg: so near, the inner side of what he wears is not drawn. */
const WITHIN = /* glsl */ `
uniform float uInside; // m, 0 at all other times
bool within(vec3 p) { return uInside > 0. && !gl_FrontFacing && distance(p, uEye) < uInside; }`;
export const DEPTH = /* glsl */ `${HEAD}in vec3 vP; out vec4 oColor;${GONE}${STANDS_IN}${WITHIN}
void main() { fades(); if (inTurf() || within(vP)) discard; oColor = vec4(1.); }`; // what of him is not there must not keep the world out either

const WOVEN = /* glsl */ `
// Twill: ribs that run slantwise, as long as one can see them, and threads that are never quite alike. p: m on the cloth; answers how it leans there and how light it is.
vec3 twill(vec2 p, float pitch, float px) {
  float fine = 1. - smoothstep(.20, .46, px / pitch), a = (p.x + p.y) * 6.2832 / pitch; vec2 i = floor(p / (pitch * .5));
  float thread = (speck(vec2(i.x, floor(p.y / .011))) + speck(vec2(floor(p.x / .011) + 7., i.y)) - 1.) * .16 * (1. - smoothstep(.22, .50, px / pitch));
  return vec3(vec2(cos(a)) * .20 * fine, mix(1., .92 + .16 * sin(a), fine) + thread);
}
// Knit: ribs along the hand, every one a row of small V. p: m round the hand and along it.
vec3 knit(vec2 p, float px) {
  const vec2 LOOP = vec2(.00104, .00086); float fine = 1. - smoothstep(.20, .46, px / LOOP.x), x = fract(p.x / LOOP.x) - .5, y = fract(p.y / LOOP.y + abs(x) * 1.5) * 2. - 1., a = abs(x) * 4. - 1.; // a: -1..1 across one leg of the V
  float high = (1. - a * a) * (1. - y * y * .8), row = 1. + (.12 * speck(vec2(floor(p.x / LOOP.x), 3.)) - .06) * fine;
  return vec3(vec2(a * sign(x) * .42, y * .34) * fine, mix(1., .78 + .34 * high, fine) * row);
}
// Leather: pores, and between them the fine creases of a skin that has been worn.
vec3 hide(vec2 p, float px) {
  float fine = 1. - smoothstep(.00025, .0012, px); vec2 q = p + .0012 * vec2(mottle(p * 310.), mottle(p.yx * 290. + 5.)); vec3 h = vec3(0.);
  for (int i = 0; i < 3; i++) { vec2 o = q + (i == 1 ? vec2(.00018, 0.) : i == 2 ? vec2(0., .00018) : vec2(0.)); h[i] = .62 * abs(mottle(o * 1500.) - .5) + .38 * abs(mottle(o.yx * 640. + 9.) - .5); }
  return vec3(clamp((h.x - h.yz) * 2.1, -.35, .35) * fine, mix(.5, smoothstep(.0, .24, h.x), fine));
}`;

export const FRAGMENT = /* glsl */ `${HEAD}
in vec3 vP, vN; in vec2 vUv; in vec3 vTone; in float vHalf; in vec2 vGrain; flat in int vStuff; layout(location = 0) out vec4 oColor;
uniform sampler2D uLean, uSkin, uDial; uniform sampler2DShadow uShade; uniform mat4 uToShade; uniform vec4 uShadeOn; // uShadeOn: 1 where there is one, its texel, and a turn of this picture
uniform vec4 uHeight; // of the needles in turns, long and short; the number under them; 1 by night: the dial glows
${GONE}${LIGHT}${GEAR}${WOVEN}${STANDS_IN}
/** What the body itself leaves of the sun at a place: nine looks at its picture from there. */
float shaded(vec3 P, vec3 n) {
  if (uShadeOn.x < .5) return 1.;
  vec3 q = (uToShade * vec4(P + n * .0035, 1.)).xyz; if (any(greaterThan(abs(q - .5), vec3(.499)))) return 1.;
  float a = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy + uShadeOn.z, vec2(.06711056, .00583715)))), s = 0.; vec2 c = vec2(cos(a), sin(a));
  for (int i = 0; i < 9; i++) { float r = sqrt((float(i) + .5) / 9.) * 3.4 * uShadeOn.y; vec2 o = r * c; s += textureLod(uShade, vec3(q.xy + o, q.z), 0.); c = vec2(c.x * -.7374 - c.y * .6755, c.x * .6755 - c.y * .7374); }
  return s / 9.;
}
float D(float nh, float r) { float a = r * r * r * r, d = nh * nh * (a - 1.) + 1.; return a / (PI * d * d); }
float needle(vec2 p, float turns, float long_, float wide) { float a = turns * 6.2831853; vec2 d = vec2(sin(a), cos(a)); float y = dot(p, d), x = abs(p.x * d.y - p.y * d.x), w = wide * (1. - .55 * smoothstep(.2, 1., y / long_)); return max(max(y - long_, -.16 - y), x - w); }
${WITHIN}
void main() {
  fades(); if (inTurf() || within(vP)) discard;
  vec3 eye = uEye - vP; float far = length(eye), px = far * uPx; eye /= far; vec3 N = normalize(vN), n = N; float weave = px / max(abs(dot(N, eye)), .18); /* m a pixel along the cloth: aslant it is longer, and what is finer than two of them is gone */
  if (!gl_FrontFacing && vStuff != ${S.DIAL}) n = N = -N; // the inner side of a sleeve looks the other way
  vec3 color = vec3(.1), fuzz = vec3(0.); float shut = 1., rough = .85, gloss = .04, tone = 1.; bool steel_ = false, shines = false; vec3 runs = vec3(0.), across_ = vec3(0.), along_ = vec3(0.); vec2 m_ = vec2(0.); float matt = 1.; // shines: nylon, whose threads run that way, but where it is sewn or printed
  vec3 sky = vec3(0.);
  if (vStuff <= ${S.BOOT}) { // what has its place on the page
    vec2 q = vUv; vec4 k = texture(uSkin, q); vec2 l = texture(uLean, q).xy * 2. - 1.; bool sleeve = vStuff == ${S.SUIT} && q.y > .5 && q.x < ${f(LONG)};
    if (vTone.y > .001 && (sleeve || vStuff == ${S.GLOVE} && q.y < .5)) { vec2 o = q + vec2(sleeve ? ${f(LONG)} : ${f(OPEN)}, 0.); k.r = mix(k.r, texture(uSkin, o).r, vTone.y); l = mix(l, texture(uLean, o).xy * 2. - 1., vTone.y); } // the long arm and the open hand lie in other folds
    // The frame of the page on the skin, out of the picture itself: right on both sides, however it was cut.
    vec3 pa = dFdx(vP), pb = dFdy(vP); vec2 ua = dFdx(q), ub = dFdy(q); vec3 ga = cross(pb, N), gb = cross(N, pa); float d = dot(pa, ga); vec3 T = (ga * ua.x + gb * ub.x) * sign(d), B = (ga * ua.y + gb * ub.y) * sign(d); float s = 1. / sqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
    float z = sqrt(max(0., 1. - dot(l, l))); shut = k.r * k.r; vec2 spot = vStuff == ${S.GLOVE} ? vGrain * 95. : q * 90.; float wear = k.a + .30 * (mottle(spot) * .6 + mottle(spot * 2.7 + 5.) * .4 - .5), thread = k.b; tone = 1.;
    if (vStuff == ${S.SUIT}) {
      vec2 m = q * (sleeve ? vec2(1.783, 1.04) : q.x < .625 ? vec2(2.83, 1.52) : vec2(3.44, 3.2)); vec3 w = twill(m, .00095, weave); color = vec3(.066, .072, .051) * w.z * (.80 + .40 * wear); fuzz = color * .6;
      if (sleeve) { // the pocket on the forearm: two tapes, and between them the teeth
        vec2 p = (q * 2048. - vec2(${SLEEVE.from.map(f)})) / vec2(${SLEEVE.size.map(f)}), e = vec2((p.x - ${f(ZIP[0])}) * ${f(SLEEVE.round)}, mix(${f(SLEEVE.s[0])}, ${f(SLEEVE.s[1])}, p.y)); float in_ = smoothstep(-.0004, .0004, min(e.y - ${f(ZIP[1])}, ${f(ZIP[2])} - e.y));
        if (in_ > 0. && abs(e.x) < .0125) {
          float x = abs(e.x), tape_ = tape(x, .0085, max(px, .0004)) * in_, side = step(0., e.x), tooth = fract(e.y / .0021 + .5 * side) - .5, on = tape(x - .0010, .0019, max(px * .7, .0002)) * smoothstep(.36, .28 - .2 * min(1., px / .0012), abs(tooth)) * in_;
          color = mix(color, vec3(.030, .034, .024) * (.8 + .35 * w.z), tape_); shut *= 1. - .55 * exp(-pow((x - .0098) / .0011, 2.)) * in_; vec2 st = sewn(vec2(x - .0068, e.y), .0026, .00034, px) * in_; thread = max(thread * (1. - tape_), st.x); l.x += in_ * .9 * sign(e.x) * exp(-pow((x - .0092) / .0008, 2.));
          if (on > .5) { l = vec2(sign(e.x) * (x - .0010) * 420., tooth * 1.7) * (1. - smoothstep(.0002, .0009, px)); z = sqrt(max(.05, 1. - dot(l, l))); n = normalize(N * z + (T * l.x + B * l.y) * s); color = vec3(.30, .28, .24); rough = .30; gloss = .5; fuzz = vec3(0.); thread = 0.; }
          else shut *= mix(1., .45, tape(x, .0036, .0006) * in_);
        }
      }
      color = mix(color, vec3(.150, .160, .115), thread * .85); l += w.xy * .5 * step(gloss, .1);
    } else if (vStuff == ${S.GLOVE}) {
      float leather = smoothstep(.5 - .5 * min(1., fwidth(k.g) * 1.2 + .15), .5 + .5 * min(1., fwidth(k.g) * 1.2 + .15), k.g); vec3 w = knit(vGrain, weave); color = vec3(.093, .099, .072) * w.z * (.70 + .60 * wear); vec2 pores = vec2(0.);
      if (leather > 0.) { vec3 h = hide(vGrain, weave); vec3 skin = mix(vec3(.066, .062, .054), vec3(.165, .157, .138), smoothstep(.20, .74, wear + .10 * (h.z - .5))) * (.93 + .10 * h.z); color = mix(color, skin, leather); w.xy *= 1. - leather; pores = h.xy * leather; }
      color = mix(color, vec3(.215, .215, .170), thread * .88); rough = mix(.92, .52 + .16 * wear, leather); fuzz = color * .55 * (1. - leather); gloss = .035;
      // The knit leans the way it runs over the hand, whatever way the page lies there.
      vec2 na = dFdx(vGrain), nb = dFdy(vGrain); vec3 X = (ga * na.x + gb * nb.x) * sign(d), Y = (ga * na.y + gb * nb.y) * sign(d); X /= max(length(X), 1e-9); Y /= max(length(Y), 1e-9); N = normalize(N); n = normalize(N * z + (T * l.x + B * l.y) * s + X * (w.x + pores.x) + Y * (w.y + pores.y)); l = vec2(9.);
    } else { // suede, the rubber under it, the cloth of the tongue
      vec2 m = q * 1.15; float rubber = smoothstep(.2, .28, k.g) * smoothstep(.62, .56, k.g), cloth = smoothstep(.58, .66, k.g); vec3 w = twill(m, .0014, weave); tone = mix((.55 + .9 * wear) * (.86 + .28 * mottle(m * 900.)), 1., max(rubber, cloth));
      color = mix(mix(vec3(.098, .092, .068), vec3(.014), rubber), vec3(.040, .043, .031) * w.z, cloth); color = mix(color, vec3(.20, .195, .155), thread * .8); fuzz = color * .5 * (1. - rubber); rough = mix(.94, .72, rubber); gloss = .03;
    }
    if (l.x < 8. && gloss < .4) n = normalize(N * z + (T * l.x + B * l.y) * s);
  } else {
    vec2 m = vUv * 4. - 2.; vec3 across = normalize(cross(dFdy(vP), N) * dFdx(m.x) + cross(N, dFdx(vP)) * dFdy(m.x) + 1e-9), along = cross(N, across); bool reads = dFdx(m.x) * dFdy(m.y) - dFdy(m.x) * dFdx(m.y) > 0.; m_ = m; across_ = across; along_ = along; // this side of it is the one that is written on
    if (vStuff == ${S.WEB} || vStuff == ${S.YELLOW} || vStuff == ${S.SEWN} || vStuff == ${S.ELASTIC} || vStuff == ${S.BLOCK}) {
      bool yellow = vStuff == ${S.YELLOW} || vStuff == ${S.SEWN}; vec4 w = webbed(m, vStuff == ${S.WEB} ? vec2(.00092, .0034) : vec2(.00068, .00125), vStuff == ${S.WEB}, vHalf, weave); n = normalize(N + across * w.x + along * w.y); shines = true; runs = along; gloss = 0.; fuzz = vec3(.010);
      float worn = mottle(m * 110.) * .6 + mottle(m * 420.) * .4, side = smoothstep(.0030, .0, vHalf - abs(m.x)); tone = w.z * (.84 + .34 * worn); vec2 k = vec2(0.); vec3 thread = vec3(.014, .014, .016);
      if (yellow) { color = mix(vec3(.64, .365, .022), vec3(.58, .385, .080), .55 * worn); color *= 1. - vec3(.38, .42, .34) * max(side * smoothstep(.25, .75, worn), .55 * smoothstep(.62, .92, mottle(m * 55. + 3.))); fuzz = vec3(.030, .020, .004); // what the hand has rubbed is paler and dirtier
        if (vStuff == ${S.SEWN}) { const float a = .0096, y0 = .0045, y1 = .0300; k = max(max(sewn(m, vec2(-a, y0), vec2(-a, y1), .0030, .00050, px), sewn(m, vec2(a, y0), vec2(a, y1), .0030, .00050, px)), max(sewn(m, vec2(-a, y0), vec2(a, y0), .0030, .00050, px), sewn(m, vec2(-a, y1), vec2(a, y1), .0030, .00050, px))); k = max(k, max(sewn(m, vec2(-a, y0), vec2(a, y1), .0030, .00050, px), sewn(m, vec2(a, y0), vec2(-a, y1), .0030, .00050, px))); }
        else if (reads) { vec2 q = vec2((m.y - .0305) / .0480, .5 - m.x / .0170); if (all(greaterThan(q, vec2(0.))) && all(lessThan(q, vec2(1.)))) { float ink = texture(uDial, vec2(.765 + .225 * q.y, .02 + .70 * q.x)).g; color *= 1. - .90 * ink * (.40 + .60 * smoothstep(.95, .55, worn)) * mix(1., smoothstep(.62, .95, w.z), .55 * w.w); } } // printed: the ink sits on top of the threads, and has gone where it was held
      } else if (vStuff == ${S.WEB}) { color = mix(uTop[4] * .34 + .014, uTop[2] * .72, tape(abs(m.x) - .62 * vHalf, .00092, max(px, .0003))); thread = vec3(.02); }
      else { color = vec3(.0165, .0170, .0185); if (vStuff == ${S.BLOCK}) { k = max(sewn(vec2(abs(m.x) - vHalf + .0022, m.y), .0024, .00034, px), sewn(vec2(abs(m.x) - vHalf + .0040, m.y + .0011), .0024, .00034, px)); thread = vec3(.030, .031, .034); } }
      if (k.x > 0.) { color = mix(color, thread, k.x); n = normalize(mix(n, normalize(N + across * k.y * .8), k.x * w.w)); tone = mix(tone, 1., k.x); matt = 1. - .85 * k.x; }
    } else if (vStuff == ${S.CORD}) { // braided, soft: strands that cross
      vec2 q = vec2(vUv.x * 4. - 2., m.y / .0019); float fine = 1. - smoothstep(.0002, .0009, px), s = q.x * 4. + q.y * 1.1, t = q.x * 4. - q.y * 1.1, a = abs(fract(s) - .5) * 2., b = abs(fract(t) - .5) * 2., over = step(.5, fract((floor(s) + floor(t)) * .5)), h = mix(a, b, over);
      color = vHalf > 0. ? uTop[2] * .85 + .01 : vec3(.62, .58, .48); tone = mix(.85, 1.08 - .5 * h * h, fine) * (.86 + .28 * mottle(m * 300.)); fuzz = vec3(.05); n = normalize(N + along * fine * .5 * (over > .5 ? -1. : 1.) * (fract(over > .5 ? t : s) * 2. - 1.)); gloss = 0.;
    } else if (vStuff == ${S.RED}) { color = vec3(.56, .022, .014); fuzz = color * .4; vec3 w = twill(m, .0016, weave); n = normalize(N + across * w.x + along * w.y); }
    else if (vStuff == ${S.STEEL} || vStuff == ${S.BRASS}) steel_ = true;
    else if (vStuff == ${S.BLACK}) { float used = mottle(m * 260.) * .6 + mottle(m.yx * 900.) * .4; color = vec3(.015) + .020 * smoothstep(.62, .9, used); rough = .36 + .22 * used; gloss = .05; }
    else { // the dial: painted once (body.js), its needles and its number told anew in every picture
      vec4 d = texture(uDial, vec2(m.x, -m.y) * .375 + vec2(.375)); color = d.rgb * d.rgb; float e = px / .0271, night = uHeight.w;
      vec2 box = (m - vec2(0., -.3075)) / vec2(.50, .135) + .5, gx = dFdx(box) * vec2(.45, -.125), gy = dFdy(box) * vec2(.45, -.125); // the number: five places; from one to the next the figures leap on the page, so how large a pixel is there is told from the box
      if (all(greaterThan(box, vec2(0.))) && all(lessThan(box, vec2(1.)))) { float i = floor(box.x * 5.), ten = pow(10., 4. - i), v = floor(uHeight.z / ten + .0001); if (v > 0. || i > 3.5) { vec2 g = vec2((mod(v, 10.) + clamp(fract(box.x * 5.), .04, .96)) / 10. * .9, .80 + .125 * (1. - box.y)); color = mix(color, vec3(.80, .80, .74), textureGrad(uDial, g, gx, gy).g); } }
      float a = needle(m + vec2(.012, -.018), uHeight.y, .46, .062), b = needle(m + vec2(.018, -.026), uHeight.x, .80, .040); color *= 1. - .45 * smoothstep(.05, -.02, min(a, b)); // their shadow on it
      a = needle(m, uHeight.y, .46, .062); b = needle(m, uHeight.x, .80, .040); color = mix(color, vec3(.74, .74, .68), smoothstep(e, -e, a)); color = mix(color, vec3(.95, .26, .02), smoothstep(e, -e, b)); color = mix(color, vec3(.03), smoothstep(e, -e, length(m) - .075));
      sky += color * vec3(.42, 1., .60) * night * .085; // its paint has kept some of the day
       rough = .5; gloss = 0.;
    }
  }
  tone *= vTone.x; color *= tone; shut *= mix(.45, 1., smoothstep(0., .14, vLand.z - vLand.w * .5)); // down there the ground hides the sky, and the grass most of all
  if (steel_) { vec3 c = steel(vP, n, eye) * (vStuff == ${S.BRASS} ? vec3(1.02, .74, .36) : vec3(1.)); oColor = vec4(c * (.35 + .65 * vTone.x), tag(vTone.z, px)); return; }
  vec3 sun = sunUnder(vP); float nl = dot(n, uToSun), facing = dot(N, uToSun), lit = facing > -.15 ? shaded(vP, N) * smoothstep(-.12, .06, facing) * (vLand.w > .001 ? smoothstep(-.012, .012, vLand.z - vLand.w * 1.1 * blades(vLand.yx + .7)) : 1.) : 0.; bool soft = fuzz.g > 0.;
  vec3 round_ = under(n) * mix(1., shut, .92), day = sun * lit * (soft ? max(0., (nl + .18) / 1.18) : max(nl, 0.)), lamp = torch(vP, n, eye), c = (day + round_ + lamp) * color / PI;
  float nv = clamp(dot(n, eye), .02, 1.), rim = pow(1. - nv, 3.); c += fuzz * rim * (round_ + day) / PI; // the down on cloth catches the light at its edge
  float against = max(dot(-eye, uToSun), 0.); against *= against * against; c += (fuzz * 3.2 * rim * (1. - nv) * smoothstep(-.5, .05, facing) + (vStuff == ${S.YELLOW} ? color * .34 * max(-nl, 0.) : vec3(0.))) * sun * against / PI; // and with the sun behind it that edge burns, and a strap glows through
  if (shines) c += gleam(runs, n, eye, sun * lit) * tone * matt;
  if (gloss > 0.) { vec3 h = normalize(eye + uToSun); float F = gloss + (1. - gloss) * pow(1. - max(dot(eye, h), 0.), 5.); c += sun * lit * max(nl, 0.) * min(D(max(dot(n, h), 0.), rough) * F / (4. * mix(nv, 1., rough * rough * .5) * mix(max(nl, .05), 1., rough * rough * .5)), 12.); c += under(reflect(-eye, n)) / PI * (gloss + (1. - rough) * rim * .6) * shut * (soft ? .35 : 1.); }
  if (vStuff == ${S.DIAL}) { // its glass
    vec3 g = normalize(N + (across_ * m_.x + along_ * m_.y) * .20), r = reflect(-eye, g); float F = .045 + .955 * pow(1. - max(dot(g, eye), 0.), 5.); c = c * (1. - F) + under(r) / PI * F * 1.6 + sun * lit * .35 * pow(max(dot(r, uToSun), 0.), 700.) * 60. + sky; }
  c *= pow(clamp(uBright * .55 / max(max(c.r, max(c.g, c.b)), 1e-5), .6, 9.), .30); // the eye gets used to a dark sleeve as it does to a dark cell (cloth-glsl.js)
  oColor = vec4(max(c, 0.), tag(vTone.z, px));
}`;
