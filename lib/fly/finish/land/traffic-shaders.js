import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { FOOT_GROUND_ON, FOOT_WORLD_ON } from '../../finish-line.js';
import { ROAD } from '../foot/ground/lift.js';
import { NEAR_GLSL } from '../foot/ground/near-uniforms.js';
import { LEVELS } from './canvas.js';
import { DECK_GLSL } from './decks.js';
import { LAMP_WAVE_GLSL } from './lamp-wave.js';
import { BACK, BEGINS, COMES, CYCLE, ENDS, FRAMES, GOES, KIND_OF, LAMP, SIGNAL, STRIDE, TRACK } from './traffic-lanes.js';
import { VEHICLES } from './vehicle-models.js';

/**
 * How the street's film is played (traffic.js). First pass: where everything
 * is and how it stands. Second and third: a list of what the camera sees. Then
 * hulls, their shade, beams and lights are drawn from that list. All widths in
 * true metres; k = scene units a metre along the ground.
 */
export const LINE = 512, LIST_W = 1024;
/** Frames of reference: the map's tiles, then what other areas park (Traffic.park). */
export const TILES = 32, SLOTS = 56;
/** The three lists, one behind the other: hulls to fly past, the crowd, and plain boxes far out. Seats, first seat, where one gives way to the next (true metres). */
export const LISTS = [{ seats: 1024, first: 0, from: 0, to: 280 }, { seats: 8192, first: 1024, from: 280, to: 950 }, { seats: 17408, first: 9216, from: 950, to: 2600 }];
export const SEATS = 26624, NEAR_SEATS = 9216, LIGHT_M = 7000, BAND = 0.08; // seats of the near two; half the width of a hand-over, as a share of its distance
/** FOOT: a fourth list behind the three, of the cars within uFootCars metres of whoever stands on the ground (foot/world/cars.js); 0 in the air: nobody is on it. */
export const BESIDE = {
  list: 3, seats: 28, first: SEATS, kinds: [0, 1, 2, 5, 3, 4, 6, 7], casts: 20, // in Manhattan 98 streets of 100 have no more than 24 within 29 m of one, 99 no more than 28; how far off a car throws a shadow of its own shape (m), a long one farther: CASTS
  /** By kind: axles and the radius of a wheel; half the track before and behind, half a tyre's width there, two tyres as one; how far the light of the sky gets in under it, and how dark it is in the middle. */
  wheels: [[-1.37, 1.42, 1.42, 0.335], [-1.52, 1.23, 1.23, 0.37], [-1.85, 1.75, 1.75, 0.35], [-1.92, 1.72, 1.72, 0.4], [-3.2, 2.275, 2.275, 0.47], [-3.5, 3.1, 3.1, 0.5], [-2.1, 1.15, 2.4, 0.5], [4.65, 5.9, 5.9, 0.5]],
  treads: [[0.81, 0.81, 0.105, 0.105], [0.84, 0.84, 0.105, 0.105], [0.82, 0.82, 0.105, 0.105], [0.86, 0.86, 0.105, 0.105], [0.93, 0.858, 0.10, 0.258], [1.108, 0.932, 0.12, 0.292], [1.03, 0.868, 0.12, 0.282], [0.913, 0.913, 0.282, 0.282]],
  under: [[0.17, 1], [0.17, 1], [0.17, 1], [0.17, 1], [0.6, 0.9], [0.25, 0.98], [0.45, 0.92], [0.9, 0.86]],
};
/** FOOT: a film puts a tractor's middle 10.5 m behind its nose, three metres before that of its trailer: inside it. So much farther ahead both stand as on a road, the pin of the trailer over the middle of the rear axles (m). */
export const COUPLED = { tractor: '7.3', trailer: '1.75' };
export const ROWS = SEATS / LIST_W + (FOOT_WORLD_ON ? 1 : 0);
/** A flag: it stands where its row says. And how far a parked car is more than the paint on the ground (canvas-shaders.js). */
export const STILL = 32, PARKED_M = 900;

export const FULLSCREEN = 'precision highp float; in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }';

/** Two pixels a place, side by side in one picture: a program that draws into two is compiled again at its first draw, half a second in which everything waits. First: x y z of the place on the road (scene, before the bend), list + size; second: heading x z, climb, kind + 32 x lamp + dice. Empty places have a size of 0. */
export const STATE = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D; precision highp isampler2DArray; precision highp usampler2DArray;
${GROUND_GLSL}${DECK_GLSL}${FOOT_GROUND_ON ? NEAR_GLSL : ''}
out vec4 o; vec4 oAt, oWay;
uniform sampler2D uRows; uniform isampler2DArray uWays; uniform usampler2DArray uTrack;
uniform vec4 uSlot[${SLOTS}]; // a tile's corner x z (scene), its unit, how far it has come in
uniform vec4 uTime; // place in the cycle in frames, number of the cycle, how busy, scene units a metre
uniform vec4 uEye; // x y z (scene), night
uniform mat4 uSee;
uniform vec3 uBend; // centre x z, strength
${FOOT_WORLD_ON ? 'uniform float uFootCars, uFootOut;' : ''}
uniform vec2 uCrowd; // share of the people who are out: in the streets, at the beach
float film(int row, int i) { return float(texelFetch(uTrack, ivec3((row & 15) * ${STRIDE} + i, (row >> 4) & 2047, row >> 15), 0).r); }
vec3 point_(int slot, int i) { return vec3(texelFetch(uWays, ivec3(i & 127, i >> 7, slot), 0).xyz); }
float rnd(float a, float b) { return fract(sin(a * 91.7 + b * 47.3) * 43758.5453); }
void place_() {
  ivec2 q = ivec2(int(gl_FragCoord.x) >> 1, int(gl_FragCoord.y));
  vec4 a = texelFetch(uRows, ivec2(q.x * 2, q.y), 0), b = texelFetch(uRows, ivec2(q.x * 2 + 1, q.y), 0);
  oAt = vec4(0.); oWay = vec4(0.);
  if (b.x < 0.) return;
  int flags = int(b.z), slot = flags >> 6; vec4 tile = uSlot[slot];
  if (tile.w <= 0.) return;
  float kind = floor(b.x), dice = fract(b.x), k = uTime.w, size = 1., lamp = 0., speed = 0., lift = 0.; vec2 p, dir;
  if ((flags & ${STILL}) != 0) {
    p = a.xy; dir = a.zw;
    if (kind == ${SIGNAL}.) { float t = mod(uTime.x * ${(CYCLE / FRAMES).toFixed(2)} - b.y, ${CYCLE}.); lamp = t < b.w - 3. ? 0. : t < b.w ? 1. : 2.; }
    else if (kind == ${LAMP}.) lamp = floor(b.y * 3. + .5);
    else if (kind == ${KIND_OF.person}.) { // b.y: how far somebody walks before he turns a corner (m, 0: he stays), b.w: how fast
      if (fract(dice * 37.) >= (b.y > 0. ? uCrowd.x : uCrowd.y)) return; float walked = mod((uTime.y * ${CYCLE}. + uTime.x * ${(CYCLE / FRAMES).toFixed(2)}) * b.w + dice * 311., max(b.y, .01));
      if (b.y > 0.) { p += dir * walked * k / tile.z; size = smoothstep(0., 1.5, walked) * smoothstep(b.y, b.y - 1.5, walked); speed = b.w; }
    } else if (kind == ${KIND_OF.parasol}. && fract(dice * 37.) >= uCrowd.y) return; else lamp = 7.; // asleep
  } else {
    int row = q.y * ${LINE} + q.x, i = int(uTime.x) + 1; float f = fract(uTime.x), id = uTime.y - b.y;
    if (kind < 15.5 && rnd(dice, mod(id * .618, 1.) + 3.) > uTime.z) return; // trains keep their timetable
    float s1 = film(row, i), s2 = film(row, i + 1);
    if (s1 == 0. || s2 == 0.) return;
    float s0 = film(row, i - 1), s3 = film(row, i + 2); if (s0 == 0.) s0 = 2. * s1 - s2; if (s3 == 0.) s3 = 2. * s2 - s1;
    float s = .5 * (2. * s1 + (s2 - s0) * f + (2. * s0 - 5. * s1 + 4. * s2 - s3) * f * f + (3. * s1 - s0 - 3. * s2 + s3) * f * f * f), whole = a.y * a.z;
    s = clamp(s, min(s1, s2), max(s1, s2)) / ${TRACK.scale}. - ${TRACK.before}.;
${FOOT_WORLD_ON ? `    if (kind == ${KIND_OF.tractor}.) s += uFootOut * ${COUPLED.tractor}; else if (kind == ${KIND_OF.trailer}.) s += uFootOut * ${COUPLED.trailer};\n` : ''}    if (s < 0. || s > whole) return;
    speed = (s2 - s1) / ${((TRACK.scale * CYCLE) / FRAMES).toFixed(1)}; float then = (s3 - s2) / ${((TRACK.scale * CYCLE) / FRAMES).toFixed(1)};
    lamp = speed < .6 || then < speed - 1.6 ? 2. : then < speed - .5 ? 1. : speed > 17. ? 3. : 0.; // stands or brakes, slows, rolls; 3 rolls fast
    if ((flags & ${BEGINS}) != 0) size *= smoothstep(0., 9., s);
    if ((flags & ${ENDS}) != 0) size *= smoothstep(0., 9., whole - s);
    if ((flags & ${COMES}) != 0) size *= smoothstep(0., 2.5, uTime.x);
    if ((flags & ${GOES}) != 0) size *= smoothstep(${FRAMES}., ${(FRAMES - 2.5).toFixed(1)}, uTime.x);
    bool back = (flags & ${BACK}) != 0; if (back) s = whole - s;
    float g = s / a.z; int n = int(a.y), j = min(int(g), n - 1), first = int(a.x); g -= float(j);
    vec3 q1 = point_(slot, first + j), q2 = point_(slot, first + j + 1); lift = mix(q1.z, q2.z, g) * .01;
    vec2 p1 = q1.xy, p2 = q2.xy, p0 = j > 0 ? point_(slot, first + j - 1).xy : 2. * p1 - p2, p3 = j < n - 1 ? point_(slot, first + j + 2).xy : 2. * p2 - p1;
    p = .5 * (2. * p1 + (p2 - p0) * g + (2. * p0 - 5. * p1 + 4. * p2 - p3) * g * g + (3. * p1 - p0 - 3. * p2 + p3) * g * g * g);
    dir = normalize((p2 - p0) + (4. * p0 - 10. * p1 + 8. * p2 - 2. * p3) * g + (9. * p1 - 3. * p0 - 9. * p2 + 3. * p3) * g * g);
    p += vec2(-dir.y, dir.x) * a.w * k / tile.z; if (back) dir = -dir;
    if (kind < 15.5) dice = rnd(dice, mod(id, 64.) + 7.);
  }
  p = tile.xy + p * tile.z; bool body = kind < 13.5 || kind > 15.5; float half_ = kind > 15.5 ? 7. : 1.6; vec2 off = (p - uEye.xz) / k; float flat_ = length(off);
  if (flat_ > ${LIGHT_M}.) return;
  float h = wfHeight(p, flat_ * k), climb = 0.; if (h < -9e3) return; ${FOOT_GROUND_ON ? `float down_ = wfRaise(flat_ * k) * ${ROAD.toFixed(4)}; if (down_ > 0.) { down_ *= smoothstep(-.1, .1, footEdges((p - uFootAt.xy) / uFootAt.z).r); h -= down_; }` : ''} vec2 r = dir * half_ * k; if (kind > 7.5 && kind < 10.5 && h < 6.) h = 0.; // afloat on the sea
  if (lift != 0.) { // on a bridge: on the deck that is drawn, the lower one where its lift is negative, else where its rule puts it
    bool low = lift < 0.;    vec2 e = dir * 4.8 * k; float deck = deckHeight(p, low), u = deckHeight(p + e, low), v = deckHeight(p - e, low);
    if (deck > -9e3) { h = max(h, deck); if (min(u, v) > -9e3) climb = clamp((u - v) / 9.6, -.15, .15); } else if (flat_ < 3500.) return; else h += abs(lift);
  } else if (flat_ < 900. && (kind < 7.5 || (kind > 15.5 && kind < 23.5))) { float u = wfHeight(p + r, flat_ * k), v = wfHeight(p - r, flat_ * k); if (min(u, v) > -9e3) { climb = clamp((u - v) / (2. * half_), -.35, .35); h = max(h, .5 * (u + v)${FOOT_GROUND_ON ? ' - down_' : ''}); } }
  vec2 far = p - uBend.xy; vec4 clip = uSee * vec4(p.x, h - dot(far, far) * uBend.z, p.y, 1.);
  float d = length(vec2(flat_, uEye.y - h)), list = 0.;
  if (lamp > 6.5 && body) { float ends = kind < 7.5 ? ${PARKED_M}. : kind == ${KIND_OF.crane}. || kind == ${KIND_OF.block}. ? 6800. : kind == ${KIND_OF.mast}. ? 1300. : 2300.; size *= smoothstep(ends, ends - 120., d); if (size <= 0.) return; } // the ground's paint carries on parked cars
  if (kind == ${KIND_OF.person}.) { size *= smoothstep(${LISTS[1].to - 60}., ${LISTS[1].to - 200}., d); if (size > 0. && all(lessThan(abs(clip.xy), vec2(clip.w + 2.)))) list = 2.; }
  else if (body && all(lessThan(abs(clip.xy), vec2(clip.w + (kind == ${KIND_OF.crane}. ? 120. : 14.))))) { bool tall = kind == ${KIND_OF.crane}., wide_ = kind == ${KIND_OF.block}.; ${LISTS.map((l, i) => `if (d > ${(l.from * (1 - BAND)).toFixed(1)} && ${i === 2 ? '!tall && ' : ''}d < ${i === 1 ? `(tall ? 7000. : ${(l.to * (1 + BAND)).toFixed(1)})` : i === 2 ? `(wide_ ? 7000. : ${(l.to * (1 + BAND)).toFixed(1)})` : (l.to * (1 + BAND)).toFixed(1)}) list += ${1 << i}.;`).join(' ')} } // a crane keeps its whole frame for miles, a yard its boxes
${FOOT_WORLD_ON ? `  if (d < uFootCars * ${(1 + BAND).toFixed(2)} && list > 0. && (${BESIDE.kinds.map((n) => `kind == ${n}.`).join(' || ')})) list += 8.;\n` : ''}  oAt = vec4(p.x, h, p.y, list + size * tile.w * .98); oWay = vec4(dir * (1. + speed), climb, kind + 32. * min(lamp, 7.) + dice * .98);
}
void main() { place_(); o = (int(gl_FragCoord.x) & 1) == 0 ? oAt : oWay; }`;

/** How many of a line belong on each list. */
export const COUNT = /* glsl */ `
precision highp float; precision highp int; uniform highp sampler2D uCar; out vec4 o;
void main() { int y = int(gl_FragCoord.y); ${FOOT_WORLD_ON ? 'ivec4 n = ivec4(0)' : 'ivec3 n = ivec3(0)'}; for (int x = 0; x < ${LINE}; x++) n += ${FOOT_WORLD_ON ? '(ivec4(int(texelFetch(uCar, ivec2(x * 2, y), 0).w)) >> ivec4(0, 1, 2, 3))' : '(ivec3(int(texelFetch(uCar, ivec2(x * 2, y), 0).w)) >> ivec3(0, 1, 2))'} & 1; o = ${FOOT_WORLD_ON ? 'vec4(n)' : 'vec4(n, 0.)'}; }`;

/** Every place writes its number into the next free seat of its list: drawn as points, once a list. */
export const GATHER = {
  vertexShader: /* glsl */ `
precision highp float; precision highp int; uniform highp sampler2D uCar, uCount; uniform ivec3 uWhich; flat out float vId; // list, its seats, its first seat
void main() {
  int x = gl_VertexID % ${LINE}, y = gl_VertexID / ${LINE}, l = int(texelFetch(uCar, ivec2(x * 2, y), 0).w); vId = float(gl_VertexID); gl_PointSize = 1.; gl_Position = vec4(2., 2., 2., 1.);
  if ((l >> uWhich.x & 1) == 0) return;
  int seat = 0;
  for (int j = 0; j < y; j++) seat += int(texelFetch(uCount, ivec2(0, j), 0)[uWhich.x]);
  for (int i = 0; i < x; i++) seat += int(texelFetch(uCar, ivec2(i * 2, y), 0).w) >> uWhich.x & 1;
  if (seat >= uWhich.y) return;
  seat += uWhich.z;
  gl_Position = vec4((vec2(seat % ${LIST_W}, seat / ${LIST_W}) + .5) / vec2(${LIST_W}., ${ROWS}.) * 2. - 1., 0., 1.);
}`,
  fragmentShader: 'precision highp float; flat in float vId; out vec4 o; void main() { o = vec4(vId, 0., 0., 0.); }',
};

const sizes = (f) => `float[${VEHICLES.length}](${VEHICLES.map((v) => f(v).toFixed(2)).join(', ')})`;
/** What all four draws share: the car a list's seat holds, and how to put a point of it into the scene. */
export const CAR_GLSL = /* glsl */ `
uniform highp sampler2D uCar, uList; uniform highp vec4 uTime, uEye; uniform highp vec3 uBend;
const float CAR_LONG[${VEHICLES.length}] = ${sizes((v) => v.long)}; const float CAR_WIDE[${VEHICLES.length}] = ${sizes((v) => v.wide)}; const float CAR_HIGH[${VEHICLES.length}] = ${sizes((v) => v.high)};
vec4 carAt, carWay; int carKind; float carLamp, carDice, carSize, carFar, carSpeed; // m/s
void carRead(int id) {
  ivec2 q = ivec2(id % ${LINE} * 2, id / ${LINE}); carAt = texelFetch(uCar, q, 0); carWay = texelFetch(uCar, q + ivec2(1, 0), 0); carSpeed = max(length(carWay.xy) - 1., 0.); carWay.xy /= 1. + carSpeed;
  int code = int(carWay.w); carKind = code & 31; carLamp = float(code >> 5); carDice = fract(carWay.w) / .98; carSize = fract(carAt.w) / .98;
  carFar = length(vec3(carAt.x - uEye.x, (carAt.y - uEye.y) * uTime.w, carAt.z - uEye.z)) / uTime.w;
}
bool carSeat(int seat) { float id = texelFetch(uList, ivec2(seat % ${LIST_W}, seat / ${LIST_W}), 0).r; if (id < 0.) return false; carRead(int(id)); return true; }
/** Within a hand-over a car sits on two lists: only one of them may add its shade and its light. */
bool carOnce(int seat) { return seat < ${NEAR_SEATS} ? (seat < ${LISTS[0].seats}) == (carFar < ${LISTS[0].to}.) && carFar < ${LISTS[1].to}. : carFar >= ${LISTS[1].to}.; }
/** From the car's own frame (x right, y up, -z ahead; metres) into the scene. Moored boats ride on the water. */
vec3 carTurn(vec3 v) { vec2 d = carWay.xy; vec3 ahead = normalize(vec3(d.x, carWay.z, d.y)), right = vec3(-d.y, 0., d.x), up = cross(right, ahead); return right * v.x + up * v.y - ahead * v.z; }
float castsOf() { return ${BESIDE.casts}. + max(0., CAR_LONG[carKind] * .5 - 2.9); }
vec3 carPut(vec3 v) { vec3 w = carTurn(v); if (carKind > 7 && carKind < 11) { float t = 6.2831853 * (uTime.x * 25. / 60. + carDice); w.y += .05 * sin(t) + .035 * v.x * sin(t + 1.3); } vec2 p = carAt.xz + w.xz * uTime.w, b = p - uBend.xy; return vec3(p.x, carAt.y + w.y - dot(b, b) * uBend.z, p.y); }
`;

/** The street lamps' light where a car stands, from the ground canvas (ground-shader.js: landReply.r). */
export const LAMP_GLSL = /* glsl */ `
uniform highp sampler2DArray uLandCanvas; uniform vec4 uLandWin[${LEVELS}], uLandRect[${LEVELS}], uLandMix; uniform vec3 uLandLamp;
${LAMP_WAVE_GLSL}
float lampAt(vec2 p) {
  if (uLandMix.x > 0.) for (int i = 0; i < ${LEVELS}; i++) {
    vec2 q = abs(p - uLandRect[i].xy) / uLandRect[i].z; if (max(q.x, q.y) > .92) continue;
    vec4 t = textureLod(uLandCanvas, vec3(p * uLandWin[i].z + uLandWin[i].xy, uLandRect[i].w + ${LEVELS}.), 0.); return t.b > .3 ? .5 : 4. * t.r * t.r * lampWave(p); // over water r says how far the shore is
  }
  return 0.;
}
`;
