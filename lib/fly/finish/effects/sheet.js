import { DEPTH_GLSL } from './grab.js';
import { AIR_LIGHT_GLSL } from './light.js';

/**
 * The water a hard pull wrings out of the air: a sheet no thicker than an arm that lies on both wings, from the
 * leading edge aft, and the two ropes that wind off the strakes. Body metres: x right, y up, z aft.
 *
 * It is dense and thin, never deep. So a ray is walked backwards from what it ends on: the first step lies on the
 * paint, the next ones grow with the height over it. Neighbouring pixels walk alike and there is no grain to hide.
 */
export const sheetFragment = /* glsl */ `
#define HALF_SIZE
precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec4 uWing[5]; // spine, strake, root, kink, tip: x, leading edge z, trailing edge z, skin height
uniform vec4 uBody;    // half width, height of the back, nose z, tail z
uniform vec3 uSheet;   // sigma, how far the longest rags follow, metres the air has run
uniform vec2 uNeed;    // left and right: the share of the mean suction that is needed before water falls out
uniform vec4 uCoreFrom, uCoreTo; // xyz and sigma; x, z where it leaves the wing, burst z, angle it lifts off with
uniform vec3 uFlow;    // where the air goes, body frame
varying vec3 vAt;
flat varying vec3 vEye, vRow;
flat varying vec2 vZ;
${DEPTH_GLSL}
${AIR_LIGHT_GLSL}
#define sat(x) clamp(x, 0., 1.)

vec4 wing; // of the last point asked about
float over(vec3 p){ // height over the skin; behind the trailing edge the air first runs on as the wing sends it, then with the wind
  float s = abs(p.x); int i = s > uWing[3].x ? 3 : s > uWing[2].x ? 2 : s > uWing[1].x ? 1 : 0;
  wing = mix(uWing[i], uWing[i + 1], sat((s - uWing[i].x) / (uWing[i + 1].x - uWing[i].x)));
  float aft = max(0., p.z - wing.z);
  return p.y - mix(uBody.y, wing.w, smoothstep(.55 * uBody.x, uWing[2].x + .6, s)) - uFlow.y * aft * aft / (aft + 3.);
}
// How thick the cloud is here, 0..1. n = how open it lies to the sky, 0 in a crease or on the paint, 1 on a crown.
float cloud(vec3 p, float h, float fine, out float n){
  float s = abs(p.x), tip = uWing[4].x, c = max(.3, wing.z - wing.y), f = p.z - wing.y, xi = f / c, aft = max(0., p.z - wing.z), run = .35 + .25 * c;
  n = 0.;
  if (f < 0. || s > tip + .2 || aft > 1.8 * run) return 0.;
  vec3 q = vec3(p.xy, p.z - uSheet.z);
  vec4 a = textureLod(uNoise, q * vec3(.24, .30, .040) + .3, 0.);                                         // masses, a metre wide and six long: the wind draws them out
  vec4 b = textureLod(uNoise, vec3(q.x * .42 + a.b * .35, h * .7 + a.a * .3, q.z * .035 + a.a * .15), 0.); // what they are spun of
  float fibre = max(0., 1. - 7. * abs(b.b - .5)) * .6 + max(0., 1. - 7. * abs(b.a - .5)) * .6, heap = min(1., 1.5 * a.r) * .6 + b.r * .55;
  float eta = s / tip, suck = 2.2 * (1. - .5 * eta * eta) * (1. - .42 * min(xi, 1.));
  float need = mix(uNeed.x, uNeed.y, smoothstep(-.8, .8, p.x)), cover = smoothstep(need, need + .9, suck + .9 * (a.b - .5));
  n = mix(.34 + .40 * fibre, .85 * heap + .28 * fibre, smoothstep(.06, .50, xi)); n = mix(n, .30 + .70 * n, .8 * cover); // the harder the pull, the fewer gaps: bare paint beside full cloud looks like a hide
  float first = smoothstep(0., .55, f - .03 - .9 * a.a * (1. - .55 * cover)) * (1. - smoothstep(tip - .35, tip + .15, s));
  float gone = aft / (run * mix(.45, 1., smoothstep(.7, 1.3, s / uWing[2].x)) * (.15 + 1.2 * a.b + .6 * fibre) + .05); // over the engines they are short
  float keep = sat((n + 1.30 * cover - 1. - .30 * min(xi, 1.) - 1.1 * gone) / .60) * first * (1. - .8 * sat(gone));
  float film = .30 * cover * first * (1. - smoothstep(.015, .06, h)) * sat(1. - 2. * gone);
  if (keep + film <= 0.) return 0.;
  float T = (.030 + .066 * pow(f, .85)) * (.55 + .95 * n) * (.55 + .65 * keep);
  if (fine > 0.) { // the small grain stands up on the crowns and frays what is thin
    float e = textureLod(uNoise, q * vec3(1.15, 1.4, .16) + a.zwz * .5, 0.).g;
    T *= .76 + .48 * e; keep = sat(keep + (e - .48) * (3.5 + 6. * sat(2. * aft)) * keep * (1. - keep));
  }
  float under = .02 + .16 * aft;
  float x = sat(h / T);
  n = x * smoothstep(.05, .85, n);
  return max(film, keep * (1. - smoothstep(.30, 1., x))) * smoothstep(-under, -.2 * under, h);
}
// A vortex off the strake: a rope of fibres wound round it, thin and tight where it starts. Where it bursts it opens, and the wind takes it apart.
vec4 rope(vec3 d, float side, float end){
  vec3 A = vec3(uCoreFrom.x * side, uCoreFrom.yz), B = vec3(uCoreTo.x * side, uCoreFrom.y + uCoreTo.w * (uCoreTo.y - uCoreFrom.z), uCoreTo.y), e = normalize(B - A), o0 = vEye - A;
  float be = dot(d, e), den = max(1. - be * be, .004), at = (be * dot(e, o0) - dot(d, o0)) / den, z = dot(o0 + d * at, e), len = uCoreTo.z - A.z;
  if (z < -.3 || z > len + 3.) return vec4(0.);
  float open = smoothstep(-1.5, 3., z - len), R = (.07 + .032 * max(z, 0.)) * (1. + 1.2 * open), wide = min(1.5 * R / sqrt(den), 3.), dt = wide / 7.;
  vec4 sum = vec4(0.); vec3 u = normalize(cross(e, vec3(0., 1., 0.))), v = cross(u, e); vec2 sunAt = vec2(dot(uSunBody, u) * side, dot(uSunBody, v));
  for (int j = 0; j < 14 && sum.a < .98; j++) {
    float t = at - wide + (float(j) + .5) * dt; if (t < 0. || t > end) continue;
    vec3 q = o0 + d * t; float s = dot(q, e); vec2 c = vec2(dot(q, u) * side, dot(q, v));
    vec4 g = textureLod(uNoise, vec3(c * .30 + side * .3, s * .10 - uSheet.z * .05), 0.);
    c += (g.ba - .5) * R * (.7 + 2. * open);
    float r = length(c) / R, turn = atan(c.y, c.x) * .1592; if (r > 1.5) continue;
    vec4 w = textureLod(uNoise, vec3(turn + s * .32, r * .22 + side * .2, s * .05 - uSheet.z * .03), 0.);
    float fibre = mix(max(0., 1. - 5. * abs(w.b - .5)) * .7 + .6 * w.r, 1.5 * g.r, .8 * open), m = sat((1. - .55 * r * r - .6 * (1. - fibre) * smoothstep(0., .8, r) - 1.5 * open * (1.1 - fibre)) * 1.8) * smoothstep(-.3, 1.2, s);
    float a = 1. - exp(-m * uCoreFrom.w * dt / R);
    sum += (1. - sum.a) * a * vec4(airLight(max(0., .35 - .6 * dot(c / R, sunAt) + .7 * (1. - fibre)), sat(.6 + .4 * c.y / R)), 1.);
  }
  return sum;
}
bool slab(vec3 o, vec3 i, vec3 lo, vec3 hi, out vec2 t){
  vec3 a = (lo - o) * i, b = (hi - o) * i, n = min(a, b), f = max(a, b);
  t = vec2(max(max(n.x, n.y), max(n.z, 0.)), min(f.x, min(f.y, f.z)));
  return t.y > t.x;
}

void main(){
  vec3 d = normalize(vAt - vEye), i = 1. / (d + vec3(equal(d, vec3(0.))) * 1e-5);
  float end = solidAt(d, vRow, vZ), o1;
  vec4 sum = vec4(0.); // light and cover, laid over one another from behind to the eye
  airRay(d);
  vec2 t;
  // The drawn skin lies a hand higher or lower than the table says; seen from below there is none.
  vec3 E = vEye + d * end; float hE = over(E), skin = step(abs(hE), .5) * step(hE, over(E - .2 * d)), off = skin * hE * (1. - smoothstep(.25, .5, abs(hE)));
  float roof = .4 + .08 * (uWing[2].z - uWing[2].y);
  vec3 lo = vec3(-uWing[4].x - .2, min(uWing[2].w, uWing[4].w) - .6, uWing[1].y), hi = vec3(uWing[4].x + .2, max(uBody.y, uWing[4].w) + roof, max(uWing[2].z, uWing[4].z) + uSheet.y);
  if (uSheet.x > .001 && slab(vEye, i, lo, hi, t)) {
    // It throws its shadow on the wing it lies on.
    if (skin > 0. && uSunBody.y > 0.) {
      float deep = 0.;
      for (float k = .06; k < .5; k += .16) { vec3 p = E + uSunBody * k; deep += cloud(p, over(p) - off, 0., o1) * .16; }
      sum.a = .55 * (1. - exp(-uSheet.x * deep)) * smoothstep(0., .25, uSunBody.y);
    }
    float at = min(t.y, end), h = over(vEye + d * at) - off, up = (over(vEye + d * (at - .2)) - off - h) / .2;
    for (int j = 0; j < 40 && at > t.x; j++) {
      float dt = (.022 + .24 * min(abs(h), 1.) + .002 * float(j)) / max(.16, abs(up)), here = at - .5 * dt, was = h, open; vec3 p = vEye + d * here;
      h = over(p) - off * (1. - smoothstep(1., 3., end - here)); up = mix(up, (h - was) / (.5 * dt), .5);
      if (abs(h) > roof && h * up > 0.) break; // out of it, and getting further
      float m = cloud(p, h, 1., open);
      if (m > .004) {
        float deep = 0., o2;
        for (float k = .07; k < .4; k += .21) { vec3 r = p + uSunBody * k; deep += cloud(r, over(r) - off, 0., o2) * (k < .1 ? .09 : .18); }
        sum = mix(sum, vec4(airLight(1.25 * uSheet.x * deep * (1. - .7 * sat((p.z - wing.z) / .8)), open * open), 1.), 1. - exp(-.15 * m * uSheet.x * dt)); // thin: panels and numbers show through even at the limit, while each heap still shades the next
      }
      at -= dt; h += .5 * dt * up;
    }
  }
  if (uCoreFrom.w > .001) for (float side = -1.; side < 2.; side += 2.) { vec4 r = rope(d, side, end); sum = sum * (1. - r.a) + r; }
  if (sum.a < .002) discard;
  gl_FragColor = sum;
}`;
