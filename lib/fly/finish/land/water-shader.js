import { FINISH_NATURE_ON } from '../../finish-line.js';
import { SKY_RADIANCE_GLSL } from '../sky/uniforms.js';
import { LEVELS } from './canvas.js';
import { SAND as SAND_RGB, SAND_REACH, SHORE } from './kit-format.js';
import { LAYER, SECTORS, VIEW_HIGH, VIEW_LOW, VIEW_WIDE } from './sea-field.js';
import { bedGlsl } from '../sea/bed-glsl.js';
import { FADE, SAND_SEEN } from '../sea/bed.js';

/** Water inside the terrain program (earth-surface-material.js). Needs CINEMA_GLSL before it and the uniforms of sea-field.js and the sky. */
const STEP = (2 * Math.PI) / SECTORS, HALF = Math.tan(STEP / 2) * VIEW_WIDE, f = (n) => n.toFixed(6);

export const waterDecl = (before) => /* glsl */ `${before.includes('uniform float uBendK') ? '' : '\nuniform float uBendK;'}
vec2 seaDx = vec2(0.), seaDy = vec2(0.); // true metres a pixel
#define FLY_WATER
float seaShare = 0.; // of its light, what comes from the sky and the shore, not from the sun
vec2 seaPush = vec2(0.); float seaFoam = 0., seaCalm = 1.; // a ship's waves, its foam, its smoothed track (wake-shader.js)
uniform sampler2DArray uSeaField; uniform sampler2D uSeaFoam;
uniform vec3 uSeaVar;
uniform vec4 uSeaWind, uSeaLane, uSeaMap, uSeaEye, uSeaView[${SECTORS}];
${SKY_RADIANCE_GLSL}
// Slopes finer than a pixel live in the reflection's width (Bruneton, Neyret and Holzschuch 2010; Smith's shadowing).
float seaLambda(float c, float v) { float a = c / sqrt(max(1e-7, (1. - c * c) * 2. * v)), t = 2. * exp(-a * a) / (2.319 * a + sqrt(4. + 1.52 * a * a)); return max(0., (exp(-a * a) - a * 1.7724539 * t) / (3.5449077 * a)); }
float seaAlong(vec3 d, vec3 tx, vec3 ty, vec2 v) { float x = dot(d, tx), y = dot(d, ty), c = x * x / max(1e-7, x * x + y * y); return mix(v.y, v.x, c); }
// x what this pixel sends of the sun, y what the water round it sends on average (n: the drawn wave, s: what it leaves out, all_: every wave, w: downwind).
vec2 seaSun(vec3 l, vec3 v, vec3 n, vec3 tx, vec3 ty, vec2 s, vec3 w, vec2 all_) {
  vec3 h = normalize(l + v), c = vec3(-w.z, 0., w.x); vec2 z = max(vec2(dot(h, n), h.y), .001), a = vec2(dot(h, tx), dot(h, ty)) / z.x, b = vec2(dot(h, w), dot(h, c)) / z.y;
  vec2 p = exp(-.5 * vec2(dot(a * a, 1. / s), dot(b * b, 1. / all_))) / (6.2831853 * sqrt(vec2(s.x * s.y, all_.x * all_.y))) / (max(vec2(dot(v, n), v.y), .01) * z * z * z * z * 4.);
  return p * (.02 + .98 * pow(1. - clamp(dot(v, h), 0., 1.), 5.)) / (1. + seaLambda(max(l.y, .01), seaAlong(l, w, c, all_)) + seaLambda(max(v.y, .01), seaAlong(v, w, c, all_)));
}
float seaFresnel(float c, float s) { return .02 + .98 * pow(1. - c, 5. * exp(-2.69 * s)) / (1. + 22.7 * pow(s, 1.5)); }
vec4 seaTile(vec2 at, mat2 m, float layer, vec2 dx, vec2 dy) { // m: whole turns in 4,096 m; the slope comes back in the map's own axes
  vec4 w = textureGrad(uSeaField, vec3(m * at, layer), m * dx, m * dy); w.xy = (w.xy * m) / length(m[0]); return w;
}

// The sun's path seen from high up is single glints, dense in the middle and thin at its edge, with blue water between them.
// many: how likely a facet here sends the sun to the eye, 0 to 1. Each glint is a round dot of one or two pixels that lives for a second.
// Four grids of two sizes cross at odd angles, so that none of them shows.
float seaGlints(vec2 m, float pixel, float many) {
  float l = log2(pixel * 5.), size = exp2(floor(l)), sum = 0.;
  for (int i = 0; i < 4; i++) {
    float cell = i < 2 ? size : 2. * size, share = i < 2 ? 1. - fract(l) : fract(l);
    vec2 p = (i == 0 ? m : i == 1 ? mat2(.8, .6, -.6, .8) * m + 31. : i == 2 ? mat2(.6, -.8, .8, .6) * m + 57. : mat2(.96, .28, -.28, .96) * m + 83.) / cell, c = floor(p);
    uvec2 u = uvec2(ivec2(c) + 4096) * uvec2(1597334677u, 3812015801u); uint n = (u.x ^ u.y) * 1597334677u; n ^= n >> 15;
    float clock = uSeaEye.x * (.8 + float(n & 255u) / 420.) + float(n >> 8 & 1023u) / 1023., life = fract(clock);
    n = (n ^ uint(int(clock) * 7919 + i * 104729)) * 2246822519u; n ^= n >> 13; n *= 3266489917u; n ^= n >> 16;
    vec3 r = vec3(n & 1023u, n >> 10 & 1023u, n >> 20 & 1023u) / 1023.;
    sum += share * step(r.z, many) * sin(3.1415927 * life) * (1. - smoothstep(.09, .25, length(p - c - .25 - .5 * r.xy)));
  }
  return sum;
}

// The lit shore in the water. A ray from the surface at p (scene) along r (its bearing) climbing t, seen from an eye far_ metres away;
// spread: how far the unresolved waves scatter it, up and sideways. rgb light, a how much of the sky it hides.
vec4 seaShore(vec2 p, float height, vec2 r, float t, float far_, vec2 spread, float k, float night) {
  float bearing = atan(r.y, r.x), turn = fract(bearing * .15915494) * ${SECTORS}.; int i = int(turn);
  vec2 cell = vec2(float(i & 3), float(i >> 2)), c = vec2(cos((float(i) + .5) * ${f(STEP)}), sin((float(i) + .5) * ${f(STEP)}));
  vec2 at = vec2(dot(r, vec2(-c.y, c.x)) / dot(r, c) / ${f(2 * HALF)} + .5, (t - ${f(VIEW_LOW)}) / ${f(VIEW_HIGH - VIEW_LOW)});
  vec2 near = textureLod(uSeaField, vec3((cell + clamp(at, 1. / 128., 127. / 128.)) / 4., ${LAYER.near}.), 0.).rg;
  float reach = near.g > 1e-5 ? dot(r, c) * 1. : 0., dist = reach > 0. ? near.g / max(near.r, 1e-6) / k / dot(r, c) : 9000.;
  float go = max(dist - far_, 6.), whole = far_ + go;
  vec2 q = p + r * go * k; float y = height + go * t - uBendK * k * k * whole * whole;
  // The same point as the sector's own eye saw it.
  vec2 rel = q - uSeaView[i].xy; turn = fract(atan(rel.y, rel.x) * .15915494) * ${SECTORS}.; i = int(turn);
  if (uSeaView[i].w < .5) return vec4(0.);
  c = vec2(cos((float(i) + .5) * ${f(STEP)}), sin((float(i) + .5) * ${f(STEP)})); rel = q - uSeaView[i].xy;
  float ahead = max(dot(rel, c), 1.);
  at = vec2(dot(rel, vec2(-c.y, c.x)) / ahead / ${f(2 * HALF)} + .5, ((y - uSeaView[i].z) * k / ahead - ${f(VIEW_LOW)}) / ${f(VIEW_HIGH - VIEW_LOW)});
  if (at.y > 1.1) return vec4(0.);
  vec2 s = spread * (go / whole) / vec2(${f(2 * HALF)}, ${f(VIEW_HIGH - VIEW_LOW)});
  vec3 uv = vec3(at.x, clamp(at.y, .004, .996), ${LAYER.view}. + float(i));
  vec4 sharp = textureGrad(uSeaField, uv, vec2(max(s.x * 1.4, .003), 0.), vec2(0., max(s.y * 1.6, .003)));
  vec4 wide = textureGrad(uSeaField, uv, vec2(max(s.x * 2.6, .003), 0.), vec2(0., min(max(s.y * 5., .003), .6)));
  vec4 c4 = mix(sharp, wide, .5); if (night <= 0.) return c4;
  // At night each lit front draws its own column: what outshines its neighbours keeps its light, the dim stretch between goes dark.
  vec3 lum = vec3(.2126, .7152, .0722); float round_ = dot(textureGrad(uSeaField, uv, vec2(min(s.x * 6. + .09, .5), 0.), vec2(0., min(max(s.y * 3., .02), .6))).rgb, lum), own = dot(c4.rgb, lum);
  c4.rgb *= mix(1., .82 * clamp(pow((own + .001) / (round_ + .001), 1.25), .10, 1.45), night); return c4;
}

vec4 seaStill(vec2 m, float turns, vec2 add, float lod) { return textureLod(uSeaField, vec3(m * (turns / 4096.) + add, ${LAYER.noise}.), lod); }
// Lace of foam as its rank: the share of the water that has less. Foam that covers "share" is then what lies above 1 - share, and from far away simply its share.
float surfLace(vec2 m, vec2 dx, vec2 dy) {
  const float A = 173. / 4096., B = 569. / 4096.;
  return 1. - exp(-3.3 * (.55 * textureGrad(uSeaField, vec3(m * A, ${LAYER.noise}.), dx * A, dy * A).b + .45 * textureGrad(uSeaField, vec3(m.yx * B, ${LAYER.noise}.), dx.yx * B, dy.yx * B).b));
}
// Where there is much of it it lies thick; what is left of it thins out to a veil.
float surfFoam(float share, float lace, float pixel) { float soft_ = mix(.42, .20, share) + .25 * smoothstep(.03, .3, pixel); return mix(smoothstep(-soft_, soft_, lace - 1. + share * 1.12), share, smoothstep(.2, 1., pixel)) * smoothstep(0., .05, share) * mix(.32, 1., smoothstep(.12, .78, share)); }
#define surfVeil surfFoam
${bedGlsl(LAYER.noise)}
#ifdef LAND_SHORES // ---- the shore, where the ground canvas knows it (ground-shader.js) ----
// Waves run up a bottom that falls SURF_FALL metres a metre: the shallower, the slower, the steeper, until they break.
// Everything here goes by one clock, so that the breaker that comes in is the sheet that then runs up the sand.
float SURF_S = 8.; const float SURF_FALL = .028, SURF_EDGE = .3; // seconds from wave to wave; depth where the sand begins
vec4 shoreSwell = vec4(0.); // where the swell is solved (../sea/swell.js) the last crest at the shore: number, share of the time to the next, height, how much surf there is; 0: not known
// The wave that passed last at d metres out: x its number, y how long ago, 0 to 1 of the time to the next, z how high it is (1: a usual one).
vec3 surfWave(vec2 m, float d) {
  if (shoreSwell.z > 0.) return shoreSwell.xyz;
  float hole = 9.81 * (SURF_FALL * max(d, 0.) + SURF_EDGE), way = (sqrt(hole) - sqrt(9.81 * SURF_EDGE)) * 2. / (9.81 * SURF_FALL);
  float P = (uSeaEye.x + way) / SURF_S + .62 * seaStill(m, 17., vec2(0.), 1.).r, n = floor(P);
  return vec3(n, P - n, clamp(.92 + 1.5 * seaStill(m, 11., mod(n, 128.) * vec2(.371, .713), 1.).r, .2, 1.9));
}
// On the sand. s: metres up from the still water line. x how much of the pixel is under the sheet, y its foam, z how wet the sand is, w how much it still shines
vec4 beachAt(vec2 m, float s, float surf, float lace, float pixel) {
  vec3 w = surfWave(m, 0.); float usual = 2. + 8. * surf, most = usual * w.z, finger = (.35 + 1.1 * surf) * seaStill(m, 271., vec2(0.), 0.).a;
  float up = sin(3.1415927 * sqrt(w.y)), edge = most * up - .5 - surf + finger, top = most - .5 - surf + finger, in_ = edge - s;
  float gone = 1. - asin(clamp((s + .5 + surf - finger) / max(most, .1), 0., 1.)) / 3.1415927; gone *= gone; // when in its time the sheet leaves this place
  float since = (w.y > gone ? w.y - gone : 1. + w.y - gone) * SURF_S, down = smoothstep(.25, .45, w.y);
  float share = smoothstep(1.5, .1, in_) * mix(1., .45, down) + .55 * exp(-w.y * SURF_S / 3.) * smoothstep(most, 0., in_);
  float stranded = smoothstep(.45, .1, abs(s - top + .15)) * smoothstep(.25, .3, w.y) * exp(-(w.y - .25) * SURF_S / 2.2);
  float under = smoothstep(-max(pixel, .05), max(pixel, .05), in_), dried = smoothstep(.72, 1.22, (s + .5 * finger) / usual);
  return vec4(under, max(under * surfFoam(clamp(share, 0., 1.), lace, pixel), stranded * mix(smoothstep(.35, .7, lace), .4, smoothstep(.35, 1.6, pixel))), 1. - dried, s < top ? exp(-since / 3.2) : 0.);
}
// The beach's own dry sand, from the photograph some way up the shore; near the water that shows other waves than ours.
const vec3 SAND = vec3(${SAND_RGB});${FINISH_NATURE_ON ? `
vec4 sandTap(vec2 p, int i) { vec4 t = textureLod(uLandCanvas, vec3(p * uLandWin[i].z + uLandWin[i].xy, uLandRect[i].w + ${2 * LEVELS}.), 0.); return vec4(t.rgb * t.rgb, step(.002, t.a)); }
vec3 landSand(vec2 p, vec2 way, float k) {
  int i = max(landLevel(p, 1.7 * k), 0); vec4 t = .5 * sandTap(p + way * k * 3. + way.yx * vec2(-6., 6.) * k, i) + .5 * sandTap(p + way * k * 9. + way.yx * vec2(5., -5.) * k, i);
  // White sand is grey in the photographs: only another colour is believed.
  float light = dot(t.rgb, vec3(.2126, .7152, .0722)); return mix(SAND, t.rgb * clamp(.38 / max(light, .01), .85, 1.25), .75 * step(.99, t.a) * smoothstep(.10, .20, light) * smoothstep(.10, .30, (t.r - t.b) / max(light, .01)));
}` : `
vec3 landSand(vec2 p, vec2 way, float k) { return SAND; }`}
float landLace = 0.; // the lace of foam at this pixel
vec4 beach = vec4(0.); vec3 landBed = vec3(0.); // beachAt of this pixel; the lit ground below its water
#endif

vec3 landSea(vec2 p, float height, vec2 metres, vec2 dx, vec2 dy, float k, float shore, float soft, float night, float lit_) {
  // Where the eye is, over a surface that curves away.
  vec2 away = (p - cameraPosition.xz) / k; float far_ = max(length(away), 1.), high = max(cameraPosition.y - height, .5), curve = uBendK * k * k * far_; vec2 d = away / far_;
  float t = max(high / far_ - curve, .004); vec3 v = normalize(vec3(-d.x, t, -d.y));
  vec4 body = textureLod(uSeaField, vec3(fract(uSeaMap.xy + p * uSeaMap.z), ${LAYER.bodies}.), 0.); body = mix(vec4(.0032, .0300, .0720, .3), body, uSeaMap.w);
  { vec2 out_ = abs(p - cameraPosition.xz) * uSeaMap.z; body = mix(body, vec4(.0032, .0300, .0720, .80), smoothstep(.29, .42, max(out_.x, out_.y))); } // the map of the seas ends half a window away and begins again on the other side
  // Rivers and lakes above the sea's level carry earth and algae. Great lakes keep the blue, and what the map saw as milky or green stays so.
  float inland = smoothstep(6., 22., height) * (1. - smoothstep(.30, .55, body.a)) * (1. - smoothstep(.030, .060, dot(body.rgb, vec3(.2126, .7152, .0722)))); body.rgb = mix(body.rgb, vec3(.0500, .0560, .0285), inland);

  // Gusts darken and slicks smooth the water where one looks down on it. Seen flat, a small patch is a stripe across the view: there only the broadest are left, and faint. The small ones repeat every 1,365 m and are for close by, two larger sizes that do not fit each other break the lattice.
  float pixel = sqrt(length(dx) * length(dy)), close_ = smoothstep(3., .7, pixel), steep = smoothstep(.02, .22, t), blur = k * mix(12., 1., steep); mat2 wide_ = mat2(26., 7., -7., 26.) * uSeaMap.z, wider = mat2(17., -36., 36., 17.) * uSeaMap.z; vec2 whole_ = uSeaMap.xy / uSeaMap.z + p;
  mat2 lane = mat2(uSeaLane.x, -uSeaLane.y, uSeaLane.y, uSeaLane.x) / 4096.;
  vec4 still = textureGrad(uSeaField, vec3(lane * metres + vec2(uSeaLane.z, 0.), ${LAYER.noise}.), lane * dx, lane * dy);
  float patches = .42 * textureGrad(uSeaField, vec3(wide_ * whole_, ${LAYER.noise}.), wide_ * dx * blur, wide_ * dy * blur).r + .36 * textureGrad(uSeaField, vec3(wider * whole_, ${LAYER.noise}.), wider * dx * blur, wider * dy * blur).r;
  float gust = clamp(1. + uSeaLane.w * (mix(.45, 1., steep) * patches + steep * close_ * (.30 * still.r + .25 * still.a + .4 * still.g * (1. - smoothstep(250., 1100., far_)))), .4, 1.7) * seaCalm, lee = smoothstep(-2., 45., shore);
  float big = smoothstep(.45, .95, body.a) * lee, mid = mix(.26, 1., smoothstep(.10, .60, body.a)) * mix(.45, 1., lee) * gust, fine = mix(.62, 1., smoothstep(.05, .4, body.a)) * gust, coast = 0.; // coast: white water of the shore
  float pond = 1. - smoothstep(.10, .35, body.a); mid *= mix(1., mix(.14, 1., smoothstep(8., 110., shore)), pond); fine *= mix(1., mix(.30, 1., smoothstep(4., 90., shore)), pond); // little water between trees lies nearly still
  vec3 seen = vec3(0.); // how much of the bottom shows
  // What the photograph and the map know of the bottom, and the swell that runs in over it.
  #ifdef LAND_SHORES
    float lace_ = landLace;
  #else
    float lace_ = pixel < 3. ? surfLace(metres, dx, dy) : 0.;
  #endif
  bedAt(p, metres); Breaker crest = Breaker(0., 0., 0., 0., 0., vec2(0.)); float shoal = 0.;
  if (bedGot > .01) {
    crest = seaBreaker(metres, d, t, pixel, lace_); seaPush += crest.push; coast = max(coast, crest.white); shoal = bedGot * (1. - smoothstep(9., 30., bedGround.x));
    big *= mix(1., smoothstep(2., 30., bedGround.x) * smoothstep(1., 9., bedWave.z), bedGot); mid *= mix(1., mix(.42, 1., smoothstep(.6, 7., bedWave.z)) * mix(.35, 1., smoothstep(.2, 2.2, bedGround.x)), bedGot); fine *= mix(1., mix(.6, 1., smoothstep(.1, 1.2, bedGround.x)), bedGot);
  }
#ifdef SEA_PHOTO
  if (bedGot < .99 && uSeaEye.y > .45) { // the bed is still on its way, or this is beyond it: the photograph alone says how deep a lagoon is, as bed.js reads it. Never a dark blue one.
    vec3 c = seaPhoto(vec2(0.), 2.).rgb + .0008; float top = max(c.g, c.b), here = smoothstep(.045, .13, c.g) * smoothstep(.28, .50, 1. - c.r / top) * smoothstep(.45, .8, uSeaEye.y);
    float d_ = clamp(mix((log(c.b / c.g) + ${(-Math.log(SAND_SEEN[2] / SAND_SEEN[1])).toFixed(4)}) / ${(FADE[1] - FADE[2]).toFixed(4)}, (log(c.g / c.r) - ${Math.log(SAND_SEEN[1] / SAND_SEEN[0]).toFixed(4)}) / ${(FADE[0] - FADE[1]).toFixed(4)}, smoothstep(.012, .05, c.r / c.g)), .3, 22.);
    bedGround = mix(vec4(d_, .8, here, 1e4), bedGround, bedGot); shoal = mix(here * (1. - smoothstep(9., 30., d_)), shoal, bedGot);
  }
#endif
#ifdef LAND_SHORES
  float grit = sqrt(length(dx) * length(dy)), surf = shoreSwell.z > 0. ? shoreSwell.w : smoothstep(.22, .75, body.a), silt = 0.;
  if (min(shore, soft) < 110.) {
    float lace = landLace;
    if (soft < 110. && landKind != ${SHORE.weir}) {
      // The breakers themselves are the solved swell's (../sea/bed-glsl.js); here is what they stir up, and the sheet on the sand.
      float stirred = surf * smoothstep(75., 12., max(soft, 0.)), hole = SURF_FALL * max(soft, 0.) + .03, thin = smoothstep(.05, 1.4, hole);
      float ours = 1. - bedGot * smoothstep(.10, .55, bedGround.z); // where the photograph shows the bottom, nothing here paints one
      coast = max(coast, beach.y); big *= thin; mid *= mix(.12, 1., thin); fine *= mix(.16, 1., thin);
      float clear_ = uSeaEye.y, near_ = exp(-max(soft, 0.) / 52.) * smoothstep(108., 70., soft) * ours; silt = mix(.80, .45, clear_) * stirred * near_;
      seen = exp(-hole * mix(vec3(2.4, 1.7, 2.1), vec3(.95, .26, .20), clear_ * (1. - .45 * stirred))) * smoothstep(106., 70., soft) * ours;
      body.rgb = mix(body.rgb, max(body.rgb * 2.2, mix(vec3(.034, .056, .044), vec3(.024, .080, .078), clear_)), .85 * near_); body.rgb = mix(body.rgb, vec3(.120, .114, .078), silt);
    }
    if (landKind == ${SHORE.rock} && shore < 60.) { // the swell climbs the rocks and falls back
      vec3 w = surfWave(metres, shore); vec4 still_ = seaStill(metres, 53., vec2(0.), 0.); float reach = (1.2 + 15. * surf * w.z) * (.40 + .60 * sin(3.1415927 * sqrt(w.y))) * clamp(.75 + 1.4 * still_.a + .6 * still_.r, .15, 2.2);
      float share = clamp(smoothstep(reach, 0., shore) * (.42 + .75 * surf) * mix(.30, 1., exp(-shore * shore / 70.)) + surf * smoothstep(.55, 1.05, still_.a + .5 * w.z * exp(-w.y * 3.)) * smoothstep(50., 6., shore) * .55, 0., 1.);
      coast = max(coast, surfFoam(share, lace, grit)); body.rgb = mix(body.rgb, vec3(.022, .062, .058), .75 * surf * exp(-shore / 16.));
    } else if (landKind == ${SHORE.weir}) { // what falls over a dam runs on white, in strands
      vec2 way = -landIn, q = vec2(dot(metres, way) - uSeaEye.x * 1.5, dot(metres, vec2(-way.y, way.x))), qx = vec2(dot(dx, way), dot(dx, vec2(-way.y, way.x))), qy = vec2(dot(dy, way), dot(dy, vec2(-way.y, way.x)));
      float strands = textureGrad(uSeaField, vec3(q * vec2(1. / 58., 1. / 17.), ${LAYER.noise}.), qx * vec2(1. / 58., 1. / 17.), qy * vec2(1. / 58., 1. / 17.)).b;
      coast = max(coast, surfFoam(clamp(1.15 * exp(-soft / 13.) + .42 * exp(-soft / 42.), 0., 1.), mix(lace, strands, .7), grit)); body.rgb = mix(body.rgb, vec3(.050, .066, .048), exp(-soft / 38.)); big = 0.;
    } else if (landKind == ${SHORE.marsh} || landKind == ${SHORE.bank}) {
      silt = landKind == ${SHORE.marsh} ? .85 * exp(-shore / 24.) : .7 * exp(-shore / 6.); body.rgb = mix(body.rgb, vec3(.040, .036, .020), silt); mid *= mix(.5, 1., smoothstep(0., 30., shore));
    } else if (landKind == ${SHORE.quay} && shore < 6.) coast = max(coast, surfFoam((1. - smoothstep(.2, 1.5 + 2.2 * surf, shore + .9 * seaStill(metres, 131., vec2(uSeaEye.x / 256., 0.), 0.).a)) * (.34 + .5 * surf), lace, grit));
  }
#endif

  const mat2 A1 = mat2(4., 0., 0., 4.) / 4096., A2 = mat2(5., 3., -3., 5.) / 4096., B1 = mat2(32., 0., 0., 32.) / 4096., B2 = mat2(23., -12., 12., 23.) / 4096., C1 = mat2(251., 52., -52., 251.) / 4096.;
  vec4 a = seaTile(metres, A1, 0., dx, dy), a2 = seaTile(metres, A2, 0., dx, dy), b = seaTile(metres, B1, 1., dx, dy), b2 = seaTile(metres, B2, 1., dx, dy), c = seaTile(metres, C1, 2., dx, dy);
  float run = smoothstep(2., 9., pixel); a = mix(a, vec4(0., 0., uSeaVar.x, .6 * a.a), run); a2 = mix(a2, vec4(0., 0., uSeaVar.x, .6 * a2.a), run); // from high up the swell would show how its tile repeats
  vec2 slope = big * (.8 * a.xy + .6 * a2.xy) + mid * (.78 * b.xy + .62 * b2.xy) + fine * c.xy + seaPush;
  float loose = big * big * (.64 * max(0., a.z - dot(a.xy, a.xy)) + .36 * max(0., a2.z - dot(a2.xy, a2.xy))) + mid * mid * (.61 * max(0., b.z - dot(b.xy, b.xy)) + .39 * max(0., b2.z - dot(b2.xy, b2.xy)))
    + fine * fine * (max(0., c.z - dot(c.xy, c.xy)) + uSeaWind.w);

  // A wave turned away from the eye is not seen: it leaves the picture to the one before it.
  float turned = dot(slope, d); slope -= d * max(0., turned - .8 * t);
  vec3 n = normalize(vec3(-slope.x, 1., -slope.y)), w = normalize(vec3(uSeaWind.x, 0., uSeaWind.y)), tx = normalize(w - n * dot(n, w)), ty = cross(n, tx);
  vec2 s = max(vec2(3e-5), loose * vec2(.57, .43));
  float cv = clamp(dot(n, v), .01, 1.), sv = seaAlong(v, tx, ty, s), sl = s.x + s.y - sv, F = seaFresnel(cv, sqrt(sv));
  vec3 r = reflect(-v, n); r.y = max(r.y, .003);
  vec2 bearing = normalize(r.xz + d * 1e-5); float climb = r.y / max(length(r.xz), .01);

  // The sky it mirrors: the slopes too fine to see lift the ray off the horizon.
  vec3 up = normalize(vec3(r.x, sqrt(r.y * r.y + 1.7 * sv), r.z)), sky = skyRadiance(up, clamp(sqrt(sv) * 2. + .3 * smoothstep(.22, .02, t), .02, 1.)); // toward the horizon softer than the waves alone make it, or every cloud is a pale bar with hard edges
#ifdef FLY_IMAGE
  sky = max(sky, .20 * night * (1. - F) * (1. - F) * (1. - F) * flyF.amb[0].rgb); // the eye that sees the land by night sees this sky too, overhead; at the horizon the water ends in the sky one sees
#endif
  if (uSeaEye.w > 0.) {
    vec4 city = seaShore(p, height, bearing, climb, far_, 2. * vec2(sqrt(sl) * min(climb, 1.) * mix(1., .4, night), sqrt(sv) * (1. + climb * climb) * mix(1., .65, night)), k, night);
    // What is dim to begin with drops away at night, or a long low shore would lie on the water as one brown sheet.
    float dim = dot(city.rgb, vec3(.2126, .7152, .0722)) * F; city.rgb *= mix(1., dim / (dim + .010), night);
    sky = sky * (1. - min(city.a, 1.)) + city.rgb * uSeaEye.w;
  }

  // What stands at the water's edge is between its foot and the sky: a quay's wall, dark and green where the tide comes to, or a bank.
  vec3 key = uCinemaKey, beam = uCinemaKeyColor * uCinemaAir.w * lit_, above = cinemaSky(vec3(0., 1., 0.));
#ifdef LAND_SHORES
  if (landKind == ${SHORE.quay} && shore < 40. && landIn != vec2(0.)) {
    float toward = dot(bearing, landIn), y = shore / max(toward, .02) * climb, blur = .25 + 2.2 * sqrt(sv) * shore; vec3 stone = mix(vec3(.030, .036, .022), vec3(.150, .142, .125), smoothstep(.35, 1.1, y));
    sky = mix(sky, stone * .31830989 * (beam * max(0., -dot(key.xz, landIn)) + 1.4 * above), .92 * smoothstep(2.5 + blur, 2.5 - blur, y) * smoothstep(.02, .2, toward));
  } else if (shore < 60. && landKind != ${SHORE.beach}) sky *= 1. - .5 * smoothstep(4.5, .8, shore * climb) * smoothstep(-.2, .5, dot(bearing, landIn));
#endif

  // Under a low sun the water far out takes the warm light over the horizon: seen so flat its waves show their far sides less and less.
  float dusk_ = (1. - smoothstep(.10, .50, key.y)) * (1. - night), far_off = dusk_ * (1. - smoothstep(.03, .30, t));
  sky = mix(sky, cinemaSky(normalize(vec3(bearing.x, .045, bearing.y))), .55 * far_off); F = mix(F, max(F, .42), .6 * far_off);

  // The light on it and in it.
  float disc = uCinemaOptics.x * smoothstep(-.02, .05, key.y);
  vec3 fill = 1.5707963 * (above + cinemaSky(normalize(vec3(-key.z, .5, key.x)))); // the sky over it, the same whichever way one looks: the glow round a low sun turned blue water green on the far side
#ifdef FLY_IMAGE
  fill = max(fill, flyF.amb[0].rgb); // what the lawn beside it gets: at night that is far more than the sky's own light, and a pond would be a hole
#endif
  vec3 lit = beam * max(0., key.y) + fill;
  body.rgb *= 1. + 2.3 * (1. - .75 * inland) * (1. - smoothstep(.10, .55, key.y)) * (1. - night); // a low sun leaves the deep to the blue of the sky, which must still read as blue
  { // But not as ink: gold goes in with the blue, and close by one looks into the dark.
    const vec3 LUM_ = vec3(.2126, .7152, .0722); float ink = dusk_ * smoothstep(.9, 1.9, body.b / max(body.r + body.g, 1e-4));
    body.rgb = mix(body.rgb, dot(body.rgb, LUM_) * vec3(.42, 1.02, 1.55), .62 * ink) * (1. - .30 * dusk_ * smoothstep(.05, .32, t)); lit = mix(lit, dot(lit, LUM_) * vec3(1.10, 1., .86), .72 * ink);
  }
  vec3 under = body.rgb;
  if (shoal > .004) {
    // Through the wave down to the bottom: it hangs a little aside where the surface leans, and every wave gathers the sun on it.
    float hole_ = max(.03, bedGround.x + crest.up * .8), bend = .5 / sqrt(1. - .5653 * (1. - v.y * v.y)) + .5 / sqrt(1. - .5653 * (1. - min(key.y, 1.) * min(key.y, 1.))), tone = bedGround.y;
    #ifdef SEA_PHOTO
      vec2 aside = clamp(slope * hole_ * .25, vec2(-2.5), vec2(2.5)) * smoothstep(1.6, .4, pixel) - d * crest.back; vec4 pic = seaPhoto(aside, 1.);
      tone = mix(tone, clamp(bedTone(pic.rgb, bedGround.x), .06, mix(1.02, 1.12, bedGround.z)), pic.a * smoothstep(.02, .5, bedGround.z) * smoothstep(26., 13., bedGround.x));
    #endif
    float near_ = smoothstep(.75, .22, pixel) * smoothstep(.15, .7, bedGround.x) * smoothstep(11., 3., bedGround.x), rough_ = smoothstep(.62, .30, tone);
    if (near_ > 0.) {
      // The net of light on the sand: the bright seams of two sheets of ripples that slide through each other, wider the deeper it lies.
      vec2 at_ = metres + slope * hole_ * .22; float turns_ = 4096. / (26. + 9. * hole_); vec2 slide = vec2(uSeaEye.x * .0031, uSeaEye.x * -.0024);
      float net = bedNoise(at_, turns_, slide).b + bedNoise(at_.yx, turns_ * 1.27, slide.yx).b; net *= .5 * net; tone *= mix(1., .87 + .62 * net, near_ * smoothstep(.12, .5, key.y));
      vec4 knob = bedNoise(metres, 401., vec2(0.)); tone *= mix(1., clamp(1. + .9 * knob.a + .5 * bedNoise(metres, 1291., vec2(.4)).a, .35, 1.9), rough_ * near_);
    }
    under = mix(body.rgb, bedThrough(body.rgb, tone, hole_, bend * mix(4., 1., uSeaEye.y)), shoal * max(bedGround.z, .35 * smoothstep(.45, .9, uSeaEye.y)));
  }
  // The thin top of a wave lets the sun through: a green that is only there.
  vec3 water = under * lit * .31830989 + vec3(.006, .085, .070) * beam * crest.thin * (.25 + .75 * smoothstep(-.3, .9, dot(normalize(key.xz + 1e-4), d)));
#ifdef LAND_SHORES
  water = mix(water, landBed, seen);
#endif
  water = water * (1. - F) + sky * F;
  // The sun in it, its colour held where the picture would turn white.
  // The moon's road is the same thing at the moon's own strength, and no glint of it outshines a lit window.
  float calm_ = big * big * uSeaVar.x + mid * mid * uSeaVar.y + fine * fine * (uSeaVar.z + uSeaWind.w); vec2 lobe = seaSun(key, v, n, tx, ty, s, w, max(vec2(3e-5), calm_ * vec2(.57, .43))) * disc;
  float power = dot(beam, vec3(.2126, .7152, .0722)), most = mix(1.2, min(.8 * power, .10), night); vec3 hue = beam / max(power, 1e-4); most *= 1. - .35 * dusk_; hue = mix(hue, hue * hue / max(dot(hue * hue, vec3(.2126, .7152, .0722)), 1e-4), .6 * dusk_); // a road of gold, not of white
  // The road as a whole is held to "most", and each wave in it keeps its own light against its neighbours'.
  float glare = lobe.x * power / (1. + lobe.y * power / max(most, 1e-3)); vec3 path = hue * glare / (1. + glare / (5. * most + 1e-3));
  float apart = smoothstep(.12, .5, pixel) * step(.0008, lobe.y); // near by the waves themselves glint
  if (apart > 0.) {
    // A low sun lies on the waves as a broad road of light; a high one breaks up. Far off the glints run together into what they are on average.
    float many = lobe.x / (lobe.x + .36), high_ = max(smoothstep(.10, .36, key.y), night); many *= mix(1., many, night);
    float glint = mix(seaGlints(metres, pixel, .62 * many), .07 * many, smoothstep(12., 40., pixel));
    path = mix(path, mix(path * .6, hue * mix(.22, .10 * most, night) * many, high_) + hue * mix(mix(4., 6., high_), 1.6 * most, night) * glint, apart);
  }
  water += path;

  // White water: broken crests on open sea, the last waves on a beach, wash along a wall.
  // A cap has a bright front where it breaks now and a tail of older foam, which the wind draws into streaks (../sea/foam.js).
  float open_ = smoothstep(.42, .85, body.a) * lee, white = 0.;
  if (open_ > 0.) {
    float long_ = max(textureGrad(uSeaFoam, A1 * metres, A1 * dx, A1 * dy).r, .9 * textureGrad(uSeaFoam, A2 * metres, A2 * dx, A2 * dy).r), short_ = mix(textureGrad(uSeaFoam, B1 * metres, B1 * dx, B1 * dy).g, textureGrad(uSeaFoam, B2 * metres, B2 * dx, B2 * dy).g, smoothstep(-.12, .12, still.a)); // two tiles in a patchwork: one alone would set its caps in rows
    // In a gale old foam gathers in lines along the wind, thin and wavering, some near each other and none for a stretch.
    float line_ = (1. - smoothstep(.02, .16, abs(still.g + .10 * still.a))) * smoothstep(-.35, .45, still.r + .5 * still.a), blown = smoothstep(9., 22., uSeaWind.z), foam_ = max(long_, short_) * clamp(gust, .4, 1.3);
    foam_ *= 1. + .35 * (pixel < 2. ? bedNoise(metres, 211., vec2(.6)).a : 0.);
    float share_ = foam_ * mix(mix(.66, .35 + .8 * line_, blown), 1., smoothstep(.45, .92, foam_)) + .42 * blown * line_ * (1. - foam_);
    white = open_ * mix(surfVeil(clamp(share_, 0., 1.), lace_, pixel), share_, smoothstep(1.5, 4., pixel));
  }
  if (bedGot > 0.) white *= mix(1., smoothstep(.8, 5., bedWave.z) * smoothstep(.6, 3., bedGround.x), bedGot); // none in the lee of a reef
  // Churned water is full of air: paler and greener under the foam.
  water += vec3(.010, .034, .036) * lit * .31830989 * (1. - seaCalm);
  white = max(white, coast);
  // Foam stands up in the light: a low sun strikes it full on, and it keeps more white than the ground does.
  vec3 froth = (beam * mix(max(0., key.y), .62, .55) * smoothstep(-.06, .06, key.y) + fill) * .5 * .31830989; froth = mix(froth, vec3(dot(froth, vec3(.2126, .7152, .0722))), .4);
  white = min(max(white, seaFoam), .92); vec3 all = mix(water, froth, white);
  // The deep glows by the whole sky, not by the sun alone: a cloud's shadow takes at most half of it.
  seaShare = mix(.5, 1., clamp(dot(sky * F * (1. - white), vec3(.2126, .7152, .0722)) / max(dot(all, vec3(.2126, .7152, .0722)), 1e-5), 0., 1.));
  return all;
}
`;

/** The sand of a beach, wet where the waves reach and as the bottom far out below them. Last in the terrain's colour block (after landPaintText). */
export const beachText = (metresPerRepeat) => /* glsl */ `
bedAt(vEarthFlat, earthUV * ${metresPerRepeat});
if (length(seaDx) * length(seaDy) < 9.) landLace = surfLace(earthUV * ${metresPerRepeat}, seaDx, seaDy);
if (landSoft < 110. && landKind != ${SHORE.weir}) {
  float s = -landSoft, k = max(1., uEarthPattern.z), near_ = smoothstep(${SAND_REACH}., 11., s) * smoothstep(110., 80., landSoft) * landGot; vec2 m = earthUV * ${metresPerRepeat}; vec4 rough_ = seaStill(m, 271., vec2(0.), 0.);
  if (bedGot > .5) { Swell w = bedSwell; if (w.felt > 0.) SURF_S = uSeaSwell.z, shoreSwell = vec4(w.n - step(.5, w.f), w.f, clamp(.62 + .38 * w.u * .5, .4, 1.5), smoothstep(.02, .30, bedWave.z) * smoothstep(.15, 2.6, bedWave.y)); }
  beach = s < -8. ? vec4(1., 0., 1., 0.) : beachAt(m, s, shoreSwell.z > 0. ? shoreSwell.w : smoothstep(.22, .75, textureLod(uSeaField, vec3(fract(uSeaMap.xy + vEarthFlat * uSeaMap.z), ${LAYER.bodies}.), 0.).a), landLace, sqrt(length(seaDx) * length(seaDy)));
  vec3 sand = mix(SAND, landSand(vEarthFlat + landIn * k * (${SAND_REACH + 2}. - s), landIn, k), smoothstep(-34., -4., s)) * (1. + .10 * rough_.r + .08 * rough_.a);
  authored = mix(authored, sand, near_) * mix(vec3(1.), vec3(.58, .54, .50), beach.z * near_); wtG *= 1. - .8 * near_; earthMaterialWeight *= 1. - near_; cinemaRockAmount *= 1. - near_; earthCanopyAmount *= 1. - near_; beach.zw *= near_;
}`;
export const BEACH_ROUGHNESS = 'if (beach.z > 0.) roughnessFactor = mix(roughnessFactor, mix(.52, .09, beach.w), beach.z);';
export const BEACH_NORMAL = 'if (beach.z > 0.) normal = normalize(mix(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), .85 * beach.z));';
/** Where water is drawn: a wave's sheet covers dry land too. */
export const WATER_HERE = 'uEarthOn > 0.5 && max(earthWater, beach.x) > 0.001';

/** The sea at a pixel that holds water, inside the sea's own program (sea-part.js): `water` is its light, `coastWeight` how much of the pixel it takes; landBed is the lit sand under it. */
export const landSeaCall = (metresPerRepeat, lit = '1.') => /* glsl */ `
  landBed = outgoingLight;
  vec3 water = landSea(vEarthFlat, vEarthHeight, earthUV * ${metresPerRepeat}, seaDx, seaDy, max(1., uEarthPattern.z), landShore, landSoft, uEarthLight.y, ${lit});
  float coastWeight = landKind == ${SHORE.beach} && landSoft < 6. ? beach.x : smoothstep(0., 1., earthWater); // the last wave's edge, not the map's line`;
