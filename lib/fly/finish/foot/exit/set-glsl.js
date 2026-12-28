/**
 * What a set of the ways out is drawn with (art/finish/foot/exits/). Its own frame: x into the cabin, y up, z aft, true metres, the middle of the sill on the skin is the origin.
 * Three lights were baked, the rest is reckoned here: the sun through the opening and past the leaf of the door, the sky that stands in whatever is smooth, the mist of a cabin that loses its air.
 */
export const PARTS = 16, STUFFS = 48;

const HEAD = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;
`;
/** The opening: where it is, which way it looks, how large; and the door's leaf, which may still stand in it. */
const PORTAL = /* glsl */ `
uniform vec3 uHole, uOut, uTop; uniform vec4 uWide; // uWide: half its width and height, its corners, m the wall is thick
uniform mat4 uLeaf; uniform vec3 uShut; // from here into the leaf's frame, its middle the origin; half its size, m
float rounded(vec2 p, vec2 half_, float r) { vec2 q = abs(p) - half_ + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
/** m a ray passes inside the opening's edge, in a plane so far in; below 0: beside it. t: m along the ray. */
float through(vec3 p, vec3 d, float inward, out float t) {
  vec3 c = uHole - uOut * inward; float n = dot(d, uOut); t = dot(c - p, uOut) / (abs(n) < 1e-5 ? 1e-5 : n);
  vec3 h = p + d * t - c; return -rounded(vec2(dot(h, cross(uTop, uOut)), dot(h, uTop)), uWide.xy, uWide.z);
}
/** 1 where the leaf stands before a ray. */
float leaf(vec3 p, vec3 d, float soft) {
  if (uShut.x <= 0.) return 0.; vec3 a = (uLeaf * vec4(p, 1.)).xyz, b = mat3(uLeaf) * d; float t = -a.x / (abs(b.x) < 1e-5 ? 1e-5 : b.x); if (t < 0.) return 0.;
  vec3 h = a + b * t; return smoothstep(soft, -soft, rounded(h.zy, uShut.zy, .1));
}
`;
export const VERTEX = /* glsl */ `${HEAD}
in vec4 aPos, aNrm, aLit; uniform mat4 uViewProj, uPart[${PARTS}]; uniform float uUnit; uniform vec4 uHull; uniform vec2 uGrow, uFlies; uniform vec3 uHole, uOut; // uFlies: which part is the loose paper, and for how many seconds it has been flying
out vec3 vPos, vNrm, vRest, vWay; out vec3 vLit; out float vWorn; flat out int vStuff, vPart;
invariant gl_Position;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
/** A sheet that the air takes along: it lifts off, tumbles, runs to the opening faster and faster, and is gone behind the aircraft. */
vec3 flown(vec3 p, inout vec3 n, float i) {
  float t = max(uFlies.y - .55 * hash(i + 3.), 0.), way = .62 + .75 * hash(i + 9.), u = min(t / way, 1.), spin = t * (7. + 13. * hash(i + 5.)) + 6.28 * hash(i); vec3 from = vec3(.45 + 1.7 * hash(i + 1.), .25 + 1.5 * hash(i + 2.), -.7 + 3.4 * hash(i + 4.) * hash(i + 6.)), axis = normalize(vec3(hash(i + 7.) - .5, hash(i + 8.) - .5, hash(i + 11.) - .5) + .01);
  float c = cos(spin), s = sin(spin); p = p * c + cross(axis, p) * s + axis * dot(axis, p) * (1. - c); n = n * c + cross(axis, n) * s + axis * dot(axis, n) * (1. - c);
  vec3 to = uHole + vec3(0., (hash(i + 12.) - .4) * .9, (hash(i + 13.) - .5) * .45), at = mix(from, to, u * u) + vec3(.10 * sin(9. * t + i), .16 * sin(6. * t + 2. * i), .12 * sin(8. * t + i)) * u * (1. - u) * 2.; float late = max(t - way, 0.);
  return p + at + uOut * late * 5. + vec3(0., -1.5 * late * late, 38. * late * min(late * 4., 1.));
}
void main() {
  int w = int(aPos.w + .5); vPart = w & 31; vStuff = w >> 5; vec3 p = aPos.xyz * uUnit, n = normalize(aNrm.xyz); vRest = p; vWay = n; vLit = aLit.rgb * aLit.rgb; vWorn = max(aNrm.w, 0.) / 63.; bool loose = vPart == int(uFlies.x);
  // One drawing for every width of door: what stands beside it moves aside; and the wall leans as the hull does (radius, height of its middle over the sill).
  if (loose) { vLit = vec3(.22, .22, .75); p = uFlies.y > 0. ? flown(p, n, max(aNrm.w, 0.)) : vec3(0., -90., 0.); vWorn = 0.; } else {
  p.z += uGrow.x * clamp(p.z / .30, -1., 1.); p.y += uGrow.y * clamp((p.y - .9) / .5, 0., 1.);
  if (uHull.x > 0.) { float y = clamp(p.y - uHull.y, -.96 * uHull.x, .96 * uHull.x), r = sqrt(uHull.x * uHull.x - y * y), k = 1. - smoothstep(.30, 1.1, p.x); p.x += (sqrt(max(uHull.x * uHull.x - uHull.y * uHull.y, 0.)) - r) * k; n.y -= n.x * (y / r) * k; }
  }
  mat4 m = uPart[vPart]; vPos = (m * vec4(p, 1.)).xyz; vNrm = mat3(m) * normalize(n); gl_Position = uViewProj * vec4(vPos, 1.);
}`;
/** From outside one sees of a cabin only what the opening shows; what hangs outside is always there. */
const SEEN = /* glsl */ `
uniform vec3 uEye, uGone; uniform int uOuter; /* uGone.y: the noise of this picture */ uniform float uAway; // uGone: how much of the set is not there, noise of this picture, 1 inside; uOuter: bits of the parts that stand outside
void seen(vec3 p, int part) {
  if (uGone.x > 0. && fract(52.9829189 * fract(dot(gl_FragCoord.xy + uGone.y, vec2(.06711056, .00583715)))) < uGone.x) discard;
  if (uAway > .5 && (uOuter >> part & 1) == 0) { float t; vec3 d = p - uEye; float in_ = through(uEye, d, 0., t); if (in_ < 0. || t > 1.02) discard; }
}
`;
export const DEPTH = /* glsl */ `${HEAD}${PORTAL}${SEEN}
in vec3 vPos; flat in int vPart; out vec4 outColor; void main() { seen(vPos, vPart); outColor = vec4(1.); }`;

export const MIST = /* glsl */ `
uniform vec4 uMist; uniform vec3 uMistLit, uMistDay; // uMist: how thick (1/m), how far it has flown toward the opening (m), how torn it is, seconds
float h3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + 1.), f.x), f.y), f.z); }
/** Light it adds and share it lets through, from the eye to a place. */
vec4 mist(vec3 from, vec3 to) {
  if (uMist.x < .002) return vec4(0., 0., 0., 1.); vec3 d = to - from; float far = min(length(d), 6.), start = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uGone.y, vec2(.06711056, .00583715)))), clear_ = 1.; vec3 got = vec3(0.); d = normalize(d);
  for (int i = 0; i < 5; i++) {
    float t = far * (float(i) + start) / 5.; vec3 p = from + d * t, away = p - uHole; float near_ = length(away); vec3 q = p + normalize(away + .01) * uMist.y; // it runs to the opening, the faster the nearer
    float thick = uMist.x * mix(1., 2.4 * smoothstep(.30, .85, .62 * n3(q * 3.1) + .38 * n3(q * 7.7 + 3.)), uMist.z), k = exp(-thick * far / 5.); got += clear_ * (1. - k) * (uMistLit + uMistDay / (1. + 1.6 * near_ * near_)); clear_ *= k;
  }
  return vec4(got, clear_);
}
`;
export const FRAGMENT = /* glsl */ `${HEAD}${PORTAL}${SEEN}${MIST}
in vec3 vPos, vNrm, vRest, vWay; in vec3 vLit; in float vWorn; flat in int vStuff, vPart; out vec4 outColor;
uniform vec4 uStuff[${STUFFS}], uKind[${STUFFS}], uWorn[${STUFFS}]; // colour and roughness; metal, detail, bump, what shines; worn colour, how worn
uniform sampler2DArray uDetailN, uDetailD;
uniform vec3 uToSun, uSun, uUp, uSky, uLand, uRim, uLamp, uBack; uniform vec4 uShine[6]; uniform float uOpen, uMoves; // uBack: what a sunny floor throws back into the cabin; uShine: lamps, signs, screens, red, green, spare
vec3 outside(vec3 d) { float h = dot(d, uUp); return h > 0. ? mix(uRim, uSky, sqrt(min(h * 1.5, 1.))) : mix(uRim, uLand, min(-h * 5., 1.)); }
void main() {
  seen(vPos, vPart);
  vec3 G = normalize(vNrm), V = normalize(uEye - vPos); if (!gl_FrontFacing) G = -G; vec4 s = uStuff[vStuff], k = uKind[vStuff], w = uWorn[vStuff];
  vec3 alb = s.rgb, N = G; float rough = s.a, metal = max(k.x, 0.), layer = min(k.y, 9.);
  if (k.y != 9.) { // close up: the grain of what it is made of, laid on along the axis it looks to
    vec3 a = abs(vWay); vec2 q = (a.x > a.y && a.x > a.z ? vRest.zy : a.y > a.z ? vRest.xz : vRest.xy) * 9.766; vec3 T = a.x > a.y && a.x > a.z ? vec3(0, 0, 1) : vec3(1, 0, 0), B = a.y > max(a.x, a.z) ? vec3(0, 0, 1) : vec3(0, 1, 0);
    vec4 d = texture(uDetailD, vec3(q, layer)), big = texture(uDetailD, vec3(q * .117 + .31, 1.)), wide_ = texture(uDetailD, vec3(q * .031 + .7, 1.)); vec2 g = texture(uDetailN, vec3(q, layer)).xy * 2. - 1.; N = normalize(G + (T * g.x + B * g.y) * k.z * .8);
    rough += (d.r - .5) * .8 + (big.a - .5) * .12; alb *= .955 + .09 * wide_.a; alb *= mix(1., d.g, clamp(k.z * .2, 0., .5));
    float use = vWorn * w.a, line = d.b * (.08 + .8 * use); alb = mix(alb, w.rgb, clamp(line * .6 + smoothstep(.70, .95, big.a) * use * .35, 0., 1.)); // hands, trolleys and suitcases have passed here for years
  }
  rough = clamp(rough, .12, 1.);
  vec3 got = vLit, to = uHole - vPos; float far = length(to); to /= far;
  // The light comes from the opening and from over one: what bumps stand up in it, a little.
  float day = clamp((.55 + .45 * dot(N, to)) / (.55 + .45 * dot(G, to)), .5, 1.5), over = clamp((.6 + .4 * N.y) / (.6 + .4 * G.y), .6, 1.4);
  vec3 E = uOpen * day * (got.r * uSky * 3.14159 + got.g * uLand * 3.14159 + (got.r + got.g) * uBack) + got.b * over * uLamp;
  float NL = max(dot(N, uToSun), 0.), lit = 0., t, t2; // the sun stands half a degree wide: its edges are the softer the farther in
  if (NL > 0. && dot(G, uToSun) > 0. && max(uSun.r, uSun.g) > 0.) { float a = through(vPos, uToSun, 0., t), b = through(vPos, uToSun, uWide.w, t2), soft = .002 + .0046 * max(t, 0.); lit = t > 0. ? smoothstep(-soft, soft, min(a, t2 > 0. ? b : a)) * (1. - leaf(vPos, uToSun, soft)) : dot(vPos - uHole, uOut) > 0. ? 1. : 0.; }
  vec3 direct = uSun * NL * lit, H = normalize(uToSun + V), R = reflect(-V, N), f0 = mix(vec3(.04), alb, metal); float NV = max(dot(N, V), .02), NH = max(dot(N, H), 0.), a2 = rough * rough * rough * rough, q2 = NH * NH * (a2 - 1.) + 1.;
  vec3 col = alb * (1. - metal) * (E + direct) / 3.14159; col += direct * f0 * min(a2 / (3.14159 * q2 * q2) * .25 / max(NV * .6 + .2, .1), 24.);
  // The opening stands in whatever is smooth.
  float edge = through(vPos, R, .5 * uWide.w, t), blur = .02 + .55 * rough * rough * max(t, 0.) + .10 * rough, open_ = t > 0. ? smoothstep(-blur, blur, edge) * (1. - leaf(vPos, R, blur)) : dot(vPos - uHole, uOut) > 0. ? 1. : 0.;
  vec3 around = mix(E * .30, outside(R), open_ * min(1., uOpen * 3.)); vec2 ab = vec2(-1.04, 1.04) * (min((1. - rough) * (1. - rough), exp2(-9.28 * NV)) * (1. - rough) + .0425 - .0275 * rough) + vec2(-.572 * rough + 1.04, .022 * rough - .04);
  col += around * max(f0 * ab.x + ab.y, 0.);
  int glow = int(k.w + .5); if (glow > 0) col = s.rgb * uShine[glow - 1].rgb + col * uShine[glow - 1].a;
  vec4 m = mist(uEye, vPos); col = col * m.a + m.rgb;
  outColor = vec4(col, 1. + .98 * uMoves * float(vPart > 0)); // above 1: how little of the last pictures it may keep (image/resolve.js)
}`;
/** The opening itself: nothing stands there, but the mist does. */
export const VEIL_VERTEX = /* glsl */ `${HEAD}
in vec3 position; uniform mat4 uViewProj; uniform vec3 uHole, uOut, uTop; uniform vec4 uWide; out vec3 vPos;
void main() { vPos = uHole + cross(uTop, uOut) * position.x * uWide.x * 1.15 + uTop * position.y * uWide.y * 1.1; gl_Position = uViewProj * vec4(vPos, 1.); }`;
export const VEIL = /* glsl */ `${HEAD}uniform vec3 uEye, uGone;
${PORTAL}${MIST}
in vec3 vPos; out vec4 outColor; void main() { vec4 m = mist(uEye, vPos); outColor = vec4(m.rgb, 1. - m.a); }`;
