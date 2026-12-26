import { FADE, SAND_SEEN } from './bed.js';

/**
 * What lies under the water and what the swell does over it (bed.js, swell.js),
 * for whoever draws water (land/water-shader.js). Needs uSeaField and its noise.
 * A program that holds the aerial photograph defines SEA_PHOTO and gives
 * seaPhoto(off, wide): the picture at this pixel, `off` true metres away,
 * linear, `wide` times as soft as the pixel asks.
 */
const v3 = (a) => `vec3(${a.map((v) => v.toFixed(4)).join(', ')})`;
export const BED_WINDOWS = 3, BED_CELLS = 1024;

/** The two windows and the crest that is at a place now: for a vertex shader too (spindrift.js). */
export const swellGlsl = (noise) => /* glsl */ `
#define SEA_BED
uniform sampler2DArray uSeaBed; // for each window two layers: how late the swell comes (s), how tall it would be (m), the shallowest water it crossed (m), broken water; then depth (m), tone of the bottom, how far the photograph shows it, metres to the shore
uniform vec4 uSeaBedAt[${BED_WINDOWS}], uSeaBedOf[${BED_WINDOWS}], uSeaSwell[${BED_WINDOWS}]; // bed-map.js
uniform vec3 uSeaRise; // how high the swell of each window stands: another sea comes in as the old one runs out (bed-map.js)
vec4 bedSea = vec4(1., 0., 9., .07); // the swell of the window that is read here (uSeaSwell)
const vec3 BED_FADE = ${v3(FADE)}, BED_SAND = vec3(.450, .485, .455);
vec4 bedWave = vec4(0., 0., 200., 0.), bedGround = vec4(200., .7, 0., 1e4); float bedGot = 0.; int bedIn = 0; vec2 bedUv = vec2(0.);
void bedRead(vec2 p) { // the newest window that holds p, and the one below it while it still comes in; the maps are read once, outside the loop: that is what the compiler is slow at
  bedGot = 0.; int below = -1; vec2 under_ = vec2(0.);
  for (int i = 0; i < ${BED_WINDOWS}; i++) {
    vec2 uv = p * uSeaBedAt[i].z + uSeaBedAt[i].xy, e = min(uv, 1. - uv); float got = uSeaBedAt[i].w * smoothstep(.004, .05, min(e.x, e.y));
    if (got > .01) { if (bedGot > 0.) { below = i; under_ = uv; break; } bedGot = got; bedIn = i; bedUv = uv; if (got > .99) break; }
  }
  if (bedGot <= 0.) return;
  bedSea = uSeaSwell[bedIn]; float at = floor(uSeaBedOf[bedIn].x), part = 1. - (uSeaBedOf[bedIn].x - at); bedUv *= part; // a small window fills only a part of its layer
  bedWave = textureLod(uSeaBed, vec3(bedUv, at), 0.); bedGround = textureLod(uSeaBed, vec3(bedUv, at + 1.), 0.);
  if (below >= 0) { at = floor(uSeaBedOf[below].x); part = 1. - (uSeaBedOf[below].x - at); bedGround = mix(textureLod(uSeaBed, vec3(under_ * part, at + 1.), 0.), bedGround, bedGot); bedGot = max(bedGot, uSeaBedAt[below].w); }
  bedWave.yw *= uSeaRise[bedIn];
}
vec4 bedNoise(vec2 m, float turns, vec2 add) { return textureLod(uSeaField, vec3(m * (turns / 4096.) + add, ${noise}.), 0.); }

struct Swell { float f, n, c, L, H, u, broke, least, felt; vec2 way; }; // since the last crest, its number, speed (m/s), length (m), height, how near to breaking (1: now), broken, depth it feels, how far it is drawn here; the way it runs
/** The swell at p (scene), m its true metres modulo 4,096. bedRead(p) first. No crest is a ruler's line, and no two are of one height. */
Swell swellAt(vec2 p, vec2 m) {
  Swell w = Swell(0., 0., 1., 1., 0., 0., 0., 1., 0., vec2(1., 0.)); w.felt = smoothstep(24., 15., bedGround.x) * bedGot; if (w.felt <= 0. || bedWave.y < .1) return w; // out there the swell is the open sea's own
  vec4 of = uSeaBedOf[bedIn]; float cell = 1. / ${BED_CELLS}., at = floor(of.x), P = bedSea.z, depth = max(bedGround.x, .3);
  vec2 slow = bedSea.xy * bedSea.w + vec2(textureLod(uSeaBed, vec3(bedUv + vec2(cell, 0.), at), 0.).x - textureLod(uSeaBed, vec3(bedUv - vec2(cell, 0.), at), 0.).x, textureLod(uSeaBed, vec3(bedUv + vec2(0., cell), at), 0.).x - textureLod(uSeaBed, vec3(bedUv - vec2(0., cell), at), 0.).x) / (2. * of.z);
  float c = 1. / max(length(slow), .02); w.way = slow * c; w.c = clamp(c, 1.6, 1. / bedSea.w); w.L = w.c * P;
  float phase = of.y - dot(p, bedSea.xy) * of.w - bedWave.x / P + .10 * bedNoise(m, 9., vec2(0.)).r + .035 * bedNoise(m, 31., vec2(.3)).r; w.f = fract(phase); w.n = floor(phase) + step(.5, w.f);
  float own = bedNoise(m, 13., vec2(fract(w.n * .371), fract(w.n * .713))).r, tall = bedWave.y * clamp(.80 + .30 * sin(w.n * 1.93) * sin(w.n * .47) + .75 * own, .30, 1.7);
  w.least = max(min(bedWave.z, depth * 1.6), .22); w.u = tall / (.78 * w.least); w.H = min(tall, .78 * w.least); w.broke = smoothstep(.96, 1.28, w.u); return w;
}
`;

export const bedGlsl = (noise) => /* glsl */ `${swellGlsl(noise)}
/** What one crest does to a pixel. The eye looks along to_ and down by t; the crest hides what lies behind it, so the ray is walked down to the wave it meets first. */
struct Breaker { float up, white, old, thin, broke, back; vec2 push; }; // white: what breaks now; old: the share of the water under the foam it left
float crestAt(float s, float front, float back, float H) { float q = exp(min(abs(s) * (s < 0. ? front : back), 20.)); q = 2. / (q + 1. / q); return H * q * q; }
Swell bedSwell; bool bedKnown = false;
/** Reads the bed and its swell for this pixel, once. */
void bedAt(vec2 p, vec2 m) { if (bedKnown) return; bedKnown = true; bedRead(p); bedSwell = swellAt(p, m); }
Breaker seaBreaker(vec2 m, vec2 to_, float t, float pixel) {
  Breaker b = Breaker(0., 0., 0., 0., 0., 0., vec2(0.)); Swell w = bedSwell; if (w.H < .06) return b;
  float f = w.f, c = w.c, L = w.L, P = bedSea.z, H = w.H, u = w.u, broke = w.broke, felt = w.felt, depth = max(bedGround.x, .3), s = (f < .5 ? f : f - 1.) * L; vec2 way = w.way; vec4 mid = bedNoise(m, 31., vec2(.3));
  float kappa = clamp(sqrt(.75 * H / (depth * depth * depth)), 5.5 / L, .9), front = kappa * (1. + 2.6 * smoothstep(.45, 1.05, u)), back = kappa * .72;
  // Down the ray: x metres toward the eye it is x * t high.
  float along = dot(to_, way), far_ = min(H / t, .5 * L), x = 0., was = far_, over = -1.;
  if (pixel < 6.) for (int i = 0; i < SEA_TIMES(7); i++) { float q = far_ * (1. - float(i) / 7.), gap = crestAt(s + q * along, front, back, H) - q * t; if (gap >= 0.) { x = over < 0. && i > 0 ? mix(q, was, clamp(gap / max(gap - over, 1e-4), 0., 1.)) : q; break; } was = q; over = gap; }
  s += x * along; vec2 q = m - to_ * x; float up = crestAt(s, front, back, H);
  up *= felt; b.up = up; b.back = x; b.broke = broke;
  float steep_ = s < 0. ? front : back; b.push = way * 2. * steep_ * tanh(steep_ * s) * up; float l = length(b.push); b.push *= min(1., 1.25 / max(l, 1e-3)) * smoothstep(7., 1.2, pixel / max(1., .12 * L));
  // White: the roller that tumbles down the front, the feather on a crest about to go, and what it leaves behind.
  vec4 fine = bedNoise(q, 211., vec2(0.)), lump = bedNoise(q, 67., vec2(uSeaEye.x / 900., 0.)); float ragged = s + (.9 * lump.a + .5 * fine.a) * (.6 + H), run = 1. / front, age = f * P;
  float roll = broke * smoothstep(-2.3 * run - .5 * H, -1.7 * run - .3 * H, ragged) * smoothstep(1.5 / back, .15 / back, ragged);
  float feather = smoothstep(.70, .97, u) * (1. - broke) * smoothstep(1.1 * run, .1 * run, abs(s + .25 * run)) * smoothstep(-.35, .5, lump.a + .4 * fine.a);
  float trail = max(broke * step(0., s) * exp(-s / (c * 4.6)), 1.25 * bedWave.w * exp(-age / 8.)) * clamp(.78 + .7 * mid.a + .45 * lump.a, 0., 1.35);
  float here = felt * smoothstep(.12, .45, H + .4 * bedWave.w); b.white = max(roll * (.86 + .3 * fine.a), .9 * feather) * here; b.old = clamp(trail, 0., 1.) * here;
  float top = up / max(H, .01); b.thin = (1. - roll) * top * top * top * smoothstep(.3, 1.3, H) * smoothstep(.62, 1., u) * smoothstep(.12 / back, -.35 * run, s) * smoothstep(-2.2 * run, -.8 * run, s); return b;
}

/** Light that comes back out of the water: the deep, and the bottom through d metres of it. bend: how much longer than straight down its way is. */
vec3 bedThrough(vec3 deep, float tone, float d, float bend) { return deep + (BED_SAND * tone - deep) * exp(-BED_FADE * (d * bend)); }
/** The tone of the bottom from the photograph's brightness, once the water over it is known. */
float bedTone(vec3 seen, float d) { return (.4 * seen.g + .6 * seen.b) / (.4 * ${SAND_SEEN[1].toFixed(3)} * exp(-BED_FADE.g * d) + .6 * ${SAND_SEEN[2].toFixed(3)} * exp(-BED_FADE.b * d)); }
`;
