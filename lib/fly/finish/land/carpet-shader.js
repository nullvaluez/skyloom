import { GROUND_FIELD_GLSL } from '../../ground-mist.js';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { cloudVeil } from '../image/api.js';
import { CAP, CAR, FIRST, LAST, SEEN } from './carpet-build.js';
import { LAMP_WAVE_GLSL, WAVE_ON } from './lamp-wave.js';

/**
 * A town at night as it is from the air: every lamp one sharp point. They are
 * drawn once at full size after the picture's rebuild (toNative), so they
 * neither smear nor crawl. No corner of the geometry holds anything: a point
 * looks itself up by its number, in the tile it belongs to (carpet.js) or, past
 * the last tile, on a lattice. Where the map has only the big roads, the
 * satellite's night lights say how many lamps stand between them.
 *
 * What makes it calm: a point is never smaller than the lens, only fainter; it
 * goes out in its own time where more lamps than pixels lie behind each other,
 * the big roads last; and the ones that stay take over a part of the light.
 */
/** Tiles each way with every street, then with the big roads alone; how many places of CAP points each has; the last place is the lattice, so many points a side. */
export const NEAR_SIDE = 7, FAR_SIDE = 3, NEAR_TILES = NEAR_SIDE ** 2, TILES = NEAR_TILES + FAR_SIDE ** 2, WIDTH = 2048, ROWS = CAP / WIDTH, PLACES = NEAR_TILES + 2 * FAR_SIDE ** 2, SLOTS = PLACES + 1, OUTER_SIDE = 202;

export const CARPET_VERTEX = /* glsl */ `
precision highp int; precision highp isampler2D; precision highp usampler2D;
#include <common>
#include <fly_image>
${cloudVeil.glsl}${GROUND_GLSL}${GROUND_FIELD_GLSL}
uniform isampler2D uAt; uniform usampler2D uLook; // carpet-build.js
uniform vec4 uTile[${TILES}];   // a tile's corner x z (scene), its points, how far it has come in
uniform vec2 uUnit;             // scene units a number of theirs, near and far
uniform vec4 uFar;              // the lattice behind the tiles: corner x z (scene), a step of it, its first cell mod 4096 (x + 4096 z)
uniform vec4 uEye;              // x y z (scene), scene units a metre
uniform vec4 uNight;            // night, seconds, how busy the roads are, the ground below the eye (m)
uniform vec4 uReach;            // metres: lamps come in, the near tiles end, cars come in, everything ends
uniform vec4 uFlow[3];          // cars, by the class of their road: places they have moved on by, share of the next
uniform vec3 uHue[8];
uniform vec4 uTune[3];          // light, how it falls with distance, points a pixel, what stays of those that go; size (px), nearer than they are, light of the far ones, how thick what the satellite saw; twinkle, cars, haze, -
uniform vec3 uBend;             // centre x z, strength
uniform vec4 uSkyHaze;          // SKY's ground air (finish/sky/air-glsl.js)
uniform sampler2D uNLAtlas; uniform vec4 uNLBounds, uNLSlots; // the satellite's night lights (night-lights-atlas.js)
varying vec3 vGlow;
${LAMP_WAVE_GLSL}
float dice(uint a, uint b) { uint h = (a * 0x9e3779b1u) ^ (b * 0x85ebca77u); h = (h ^ (h >> 15)) * 0x2c1b3c6du; h = (h ^ (h >> 12)) * 0x297a2d39u; return float((h ^ (h >> 15)) >> 8) / 16777216.; }
// How many of the lights that could be here there are, by what the satellite saw, in villages of a mile.
float seenLand = 1.; // the satellite's light runs out over the water: how much of that place is land
float seenLight(vec2 p, uint village) {
  vec2 t = (p - uNLBounds.xy) * uNLBounds.w; if (min(min(t.x, t.y), min(4. - t.x, 4. - t.y)) < .02) return 0.;
  vec4 seen = textureLod(uNLAtlas, (t + uNLSlots.xy) * .25, 0.); seenLand = smoothstep(.35, .65, seen.a);
  return sqrt(max(0., dot(seen.rgb, vec3(.2126, .7152, .0722)) - .008)) * (.25 + 1.5 * dice(village, 9u));
}
float airSum(float h) { return h < 1500. ? h : 1500. + 1400. * (1. - exp(-(h - 1500.) / 1400.)); }
void main() {
  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vGlow = vec3(0.);
  int slot = gl_VertexID / ${CAP}, id = gl_VertexID % ${CAP}; float night = uNight.x, k = uEye.w; if (night <= 0.) return;
  if (slot >= ${NEAR_TILES} && slot < ${PLACES}) { int half_ = slot - ${NEAR_TILES}; id += (half_ & 1) * ${CAP}; slot = ${NEAR_TILES} + (half_ >> 1); } else if (slot == ${PLACES}) slot = ${TILES};
  vec2 p, way = vec2(0.); uvec4 look = uvec4(0u); float early, light, own, reach; int what = 0; vec3 hue; bool lattice = slot >= ${TILES};
  if (!lattice) {
    vec4 tile = uTile[slot]; if (float(id) >= tile.z || tile.w <= 0.) return;
    ivec2 q = ivec2(gl_VertexID % ${WIDTH}, gl_VertexID / ${WIDTH}); look = texelFetch(uLook, q, 0); ivec4 at = texelFetch(uAt, q, 0);
    what = int(look.z); early = float(look.x) / 255.; light = float(look.y) / 64. * tile.w; own = float(look.w) / 255.; p = vec2(at.xy); hue = uHue[what & 7]; reach = uReach.x;
    if ((what & ${CAR}) != 0) {
      // Each car drives on to the place of the next one and gives its number on with it, so a row never jumps.
      vec4 flow = uFlow[what & 3]; uint car = uint(gl_VertexID + 0x4000000 - int(flow.x)); way = vec2(at.zw);
      // How often one is there the road itself says (carpet-build.js), and they come in bunches: at even distances they would be a string of beads.
      float room_ = early * uNight.z * (.35 + 1.3 * dice(car >> 3, 19u)) - dice(car, 7u); if (room_ <= 0.) return; light *= min(1., room_ * 30.);
      p += way * (flow.y + .8 * (dice(car, 11u) - .5)); if ((what & ${FIRST}) != 0) light *= flow.y; if ((what & ${LAST}) != 0) light *= 1. - flow.y;
      way /= max(length(way), 1e-4); early = .10 + .5 * dice(car, 13u); own = dice(car, 17u); reach = uReach.z;
    }
    p = tile.xy + p * (slot < ${NEAR_TILES} ? uUnit.x : uUnit.y); if (slot >= ${NEAR_TILES}) { reach = uReach.y; light *= uTune[1].z; }
    if ((what & ${SEEN}) != 0) { float much = seenLight(p, uint(at.x >> 9) + 64u * uint(at.y >> 9) + 4096u * uint(slot)) * uTune[1].w; if (own >= much) return; own /= much; light *= .55 + .6 * much; }
  } else {
    if (id >= ${OUTER_SIDE ** 2}) return; ivec2 c = ivec2(id % ${OUTER_SIDE}, id / ${OUTER_SIDE}) + ivec2(int(uFar.w) % 4096, int(uFar.w) / 4096); uint name = uint(c.x & 4095) + 4096u * uint(c.y & 4095);
    p = uFar.xy + (vec2(id % ${OUTER_SIDE}, id / ${OUTER_SIDE}) + vec2(dice(name, 1u), dice(name, 2u))) * uFar.z; own = dice(name, 3u); early = dice(name, 4u);
    float much = seenLight(p, uint(c.x >> 1) + 4096u * uint(c.y >> 1)) * uTune[1].w; much *= seenLand; if (own >= much) return; own /= much;
    float kind = dice(name, 5u); hue = uHue[kind < .5 ? 0 : kind < .8 ? 1 : 2]; light = uTune[1].z * (.25 + 1.3 * early * early * early) * (.55 + .6 * much); reach = uReach.w * .5;
  }
  vec2 off = (p - uEye.xz) / k; float flat_ = length(off);
  // Down the hill of the haze nobody sees them, and where the street's own lamps burn (traffic.js) they are not needed.
  float ends = lattice ? uReach.w : slot < ${NEAR_TILES} ? uReach.y : uReach.w * .5, in_ = smoothstep(reach * .64, reach, slot < ${NEAR_TILES} ? length(vec2(flat_, uEye.y - uNight.w)) : flat_), out_ = 1. - smoothstep(ends * .64, ends, flat_);
  if ((in_ *= out_) <= .004) return;
  float h = flat_ < 9000. ? wfHeight(p, flat_ * k) : -1e5;
  if (flat_ > 6500. || h < -9e3) { vec4 g = gfField(p); float f = mix(uNight.w, g.y, g.w); h = h < -9e3 ? f : mix(h, f, smoothstep(6500., 9000., flat_)); }
  float high = (what & ${CAR}) != 0 ? 1. : 9.; h += high;
  vec2 b = p - uBend.xy; vec3 world = vec3(p.x, h - dot(b, b) * uBend.z, p.y); vec4 view = viewMatrix * vec4(world, 1.); vec4 clip = projectionMatrix * view;
  if (clip.w <= 0. || abs(clip.x) > clip.w * 1.01 || abs(clip.y) > clip.w * 1.01) return;
  float drop = uEye.y - h, far_ = length(vec2(flat_, drop)), up = max(abs(drop) / far_, .004), px = flyPx(far_);
  if (slot < ${NEAR_TILES}) { // How many lamps of a dense town lie in one pixel here: beyond a few, the least go out, each in its own time, and leave a part of their light to the rest.
    float share = min(1., uTune[0].z * up / (6e-4 * px * px)); light *= smoothstep(early * .78, early + .02, share) * pow(share, -uTune[0].w);
  }
  if ((what & ${CAR}) != 0) {
    float ahead = dot(way, -off) / max(flat_, 1.) ; bool front = ahead > 0.;
    hue = front ? vec3(1., .92, .80) * mix(.2, 1.4, ahead * ahead) : vec3(1., .055, .025) * .7 * smoothstep(-.02, .3, -ahead); light *= uTune[2].y * (.7 + .6 * own);
  } else light *= ${WAVE_ON ? 'early < .3' : 'true'} ? smoothstep(0., .08, night - .26 * own * own) : lampWave(p); // porches and yards come on one by one, streets by the district
  light *= uTune[0].x * in_ * pow(4000. / max(far_, 1200.), uTune[0].y);
  // The last miles of air: they redden a light, and it trembles in them.
  float a = uSkyHaze.z, d = h - (uEye.y - a), dense = abs(d - a) < 1. ? exp(-max(0., a - 1500.) / 1400.) : (airSum(max(d, 0.)) - airSum(a)) / (d - a), past = max(0., far_ - .35 * uSkyHaze.y);
  vec3 through = exp(-uTune[2].z * uSkyHaze.x * past * past / (past + uSkyHaze.y) * max(dense, 0.) - far_ * vec3(.4e-5, .8e-5, 1.7e-5));
  float shake = uTune[2].x * smoothstep(13000., 38000., far_), t = uNight.y; light *= 1. + shake * sin(t * (2.1 + 5.3 * own) + own * 43.) * sin(t * (1.1 + 3.7 * early) + early * 29.);
  float size = uTune[1].x * mix(.82, 1.35, smoothstep(.02, .30, light)); // the brightest look the largest
  vGlow = hue * light * through * flyVeil(clip, far_);
  if (max(vGlow.r, max(vGlow.g, vGlow.b)) < .0015) return;
  gl_PointSize = 5. * size; gl_Position = clip;
  // Its own height is known to some metres, the drawn ground's too: nearer by a hair, or half of the lamps sink into it.
  vec4 near_ = projectionMatrix * vec4(view.xyz * (1. - uTune[1].y), 1.); gl_Position.z = near_.z / near_.w * clip.w;
}`;

/** A round light through a good lens: its core is a pixel and a half wide wherever it lies between them. */
export const CARPET_FRAGMENT = 'varying vec3 vGlow; void main() { vec2 p = gl_PointCoord * 2. - 1.; gl_FragColor = vec4(vGlow * max(0., exp(-4.6 * dot(p, p)) - .0101), 0.); }';
