import { BufferAttribute, CustomBlending, DataTexture, DoubleSide, FloatType, InstancedBufferGeometry, Mesh, NearestFilter, OneFactor, RGBAFormat, ShaderMaterial, Vector3, Vector4, ZeroFactor } from 'three';
import '../image/chunk.js';
import { CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { cloudVeil, toNative } from '../image/api.js';
import { picture } from '../image/skylight.js';
import { AIR_GLSL } from '../landmarks/air.js';
import { AFLOAT, COUNT, HANGS, LAID, LEGS, LEVEL, MID, PART, ROW, ROWS, SHORT, SIZE, SWELL, WAY_GLSL, between, readTable, stateAt } from './lights-show.js';

/**
 * The jet made of lights as it is drawn: each drone one bright point with a small halo that never falls between two pixels, and all of them
 * once more on the water below, drawn out long towards the eye as waves do it. Where they are the card reckons as lights-show.js says it.
 * Two draws, nothing sent to the card but some numbers a picture.
 */
const HUB = MID - 6, SPREAD = 0.07, POWER = 3, LAMP = 0.42, /* metres a lamp is wide */ f = (v) => { const s = String(v); return /[.e]/.test(s) ? s : `${s}.`; };
/** Turns of the fan since it stands: slowly at first, at last more than one a second. */
const turnsAt = (t, { fan, jet }) => { const s = Math.min(jet.at - fan.at - fan.for, Math.max(0, t - fan.at - fan.for)); return 0.05 * s + 0.037 * s * s; };
/** Lengths of the light on the runway that have run towards the tail: faster and faster until the wheels are off. s: seconds since the player's aircraft stands. */
const racedAt = (s) => { const x = Math.max(0, s + 2), up = Math.min(x, 7); return 0.25 * up + 0.16 * up * up + 2.49 * (x - up); };

const SHOW = /* glsl */ `
#include <common>
#include <fly_image>
uniform highp sampler2D uLights;
uniform vec4 uLeg;  // from which figure, to which, how far, seconds
uniform vec4 uTurn; // how the airliner lies: cosine and sine of its roll, of its pitch
uniform vec4 uRise; // up from the water or down onto it: from when, how long, how long until the last row begins, 1 or -1; 0: neither
uniform vec4 uCue;  // how much wider the airliner has burst, how much the carpet waves, how much of the next figure shows itself, turns of the fan
uniform vec4 uShow; // how bright, rows of the picture, metres of map a metre, seconds that drones twinkle by
uniform vec4 uOwn;  // the player's aircraft: metres that its runway has fallen, how far the light on it has run; when all of them burst, seconds
uniform vec3 uPaint[3]; // what it wears: hull, second colour, third
${AIR_GLSL}${cloudVeil.glsl}
float hash(float n) { return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
float ease(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
vec4 lightAt(int row, int i) { return texelFetch(uLights, ivec2(i, row), 0); }
vec3 turned(vec4 q) {
  vec3 p = q.xyz; if (q.w >= ${f(LEVEL * 256)}) return vec3(p.x, p.y - ${f(MID)} - uOwn.x, p.z) * uCue.x + vec3(0., ${f(MID)}, 0.); // the runway does not lean
  float y = p.y - ${f(MID)}, y1 = y * uTurn.x - p.z * uTurn.y; return vec3((p.x * uTurn.z - y1 * uTurn.w) * uCue.x, ${f(MID)} + (p.x * uTurn.w + y1 * uTurn.z) * uCue.x, (p.z * uTurn.x + y * uTurn.y) * uCue.x);
}
${WAY_GLSL}#define FLIES(row) (row == ${ROW.jet} || row == ${ROW.own})
/** Where drone i is, metres; own: how far it has risen or sunk. placeOf() in lights-show.js. */
vec3 placeAt(int i, out float own) {
  int from = int(uLeg.x), to = int(uLeg.y); vec4 a = lightAt(from, i); own = 1.;
  if (uRise.w != 0.) {
    float turn = abs(a.z) / 78.; own = clamp((uLeg.w - uRise.x - uRise.z * (uRise.w < 0. ? turn : 1. - turn)) / (uRise.y - uRise.z), 0., 1.);
    float up = uRise.w < 0. ? 1. - ease(own) : ease(own), wide = mix(${f(1 / LAID)}, 1., up); return vec3(a.x * wide, ${f(AFLOAT)} + ${f(HANGS - AFLOAT)} * up + uCue.y * ${f(SWELL)} * sin(a.x / 21. + a.z / 38. - uLeg.w * .8), a.z * wide);
  }
  vec4 b = lightAt(to, i); return mix(FLIES(from) ? turned(a) : a.xyz, FLIES(to) ? turned(b) : b.xyz, uLeg.z);
}
#define IS(p) (part > float(p) - .5 && part < float(p) + .5)
/** What light i shines as a part of a figure. q: its row of the table. */
vec3 inkOf(int row, int i, vec4 q, float t) {
  float part = floor(q.w / 256.), own = (q.w - part * 256.) / 255., dice = hash(float(i));
  if (row == ${ROW.carpet}) { float w = .5 + .5 * sin(q.x / 21. + q.z / 38. - t * .8), c = .5 + .5 * sin(q.x / 47. - q.z / 29. + t * .5); return mix(mix(vec3(.03, .17, 1.), vec3(.34, .08, 1.), c), vec3(.10, .85, 1.), w * w) * (.28 + 1.1 * w * w); }
  if (row == ${ROW.home} || row == ${ROW.homeOwn}) return vec3(1., .60, .26) * (.34 + .14 * sin(t * 1.3 + q.x * .05));
  if (row == ${ROW.fan}) {
    float a = atan(q.y - ${f(HUB)}, q.x + 1e-4) / 6.2831853, /* one lamp stands on the hub itself */ fast = smoothstep(.0, 6., uCue.w);
    if (IS(${PART.lip})) { float c = fract(own > .5 ? a * 3. - uCue.w * .6 : -a * 3. - uCue.w * .6); return vec3(1., .47, .11) * (.42 + 1.7 * pow(c, 6.)); }
    if (IS(${PART.spinner})) { float s = abs(fract(a + own * 4.6 - uCue.w + .5) - .5); return mix(vec3(.10, .24, .8) * .5, vec3(1., .97, .92) * 1.7, smoothstep(.20, .10, s)); }
    float b = fract(a * 12. + own * 1.9 - uCue.w * 12.); b *= b; return mix(vec3(.02, .15, 1.), vec3(.50, .84, 1.), b) * (.09 + (1.2 + .5 * fast) * b * b); // twelve blades that are only light
  }
  float age = max(t - uOwn.z, 0.), burst = smoothstep(0., .3, age), spark = step(.52, hash(float(i) * 1.7 + floor(t * 10. + dice * 10.))); vec3 c, gold = vec3(1., .54, .13) * (4. * exp(-age * 1.5) + (.22 + 1.5 * spark) * exp(-age * .24));
  if (q.w >= ${f(LEVEL * 256)}) { // the runway: its light runs towards the tail
    float tail = pow(1. - fract(q.x / 52. + uOwn.y), 5.); c = IS(${PART.ends}) ? (own < .5 ? vec3(.02, 1., .22) : vec3(1., .035, .02)) * 1.5 : IS(${PART.middle}) ? vec3(.80, .90, 1.) * (.10 + 2. * tail) : vec3(1., .66, .30) * (.34 + 1.9 * tail); return mix(c, gold, burst);
  }
  // the airliner, and the player's own aircraft in what it wears
  bool his = row == ${ROW.own}; float s = (105. - q.x) / 260., off = (fract(t * .19) * 1.6 - .15 - s) * 11., run = exp(-off * off); // a gleam that runs from nose to tail
  if (IS(${PART.window})) c = vec3(1., .57, .20) * 1.05;
  else if (IS(${PART.wing})) c = his ? uPaint[0] * .24 : mix(vec3(.04, .30, 1.), vec3(.10, .62, 1.), own) * .62;
  else if (IS(${PART.edge})) c = his ? mix(uPaint[2], vec3(.8, .92, 1.), .35) * 2.6 : vec3(.62, .86, 1.) * 1.7;
  else if (IS(${PART.blade})) { float b = fract(own * 4. - t * 1.9); c = vec3(.55, .80, 1.) * (.12 + 1.7 * b * b * b); } // a propeller is four blades that are only light
  else if (IS(${PART.port})) return vec3(1., .03, .015) * 5.;
  else if (IS(${PART.starboard})) return vec3(.02, 1., .20) * 4.;
  else if (IS(${PART.strobe})) { float x = fract(t / 1.3); return vec3(.9, .95, 1.) * (.1 + 11. * (step(x, .045) + step(abs(x - .14), .0225))); }
  else if (IS(${PART.beacon})) return vec3(1., .04, .02) * (.2 + 6. * pow(max(0., sin(t * 4.6)), 12.));
  else if (IS(${PART.nose})) c = vec3(1., .86, .66) * 1.2;
  else if (IS(${PART.lip})) c = vec3(1., .52, .15) * (.5 + 1.1 * pow(fract(own - t * 1.7), 3.));
  else if (IS(${PART.engine})) c = vec3(.10, .42, 1.) * (.5 + .9 * pow(fract(own - t * 1.7), 3.));
  else if (IS(${PART.tail})) c = his ? uPaint[2] * 1.9 : mix(vec3(1., .10, .02), vec3(1., .46, .06), own) * 1.15;
  else if (IS(${PART.trail})) { float w = fract(own * 3.2 - t * .85); return vec3(.26, .36, 1.) * pow(max(1. - own, 0.), 1.2) * (.16 + 1.5 * w * w * w * w); }
  else { float crown = smoothstep(-6., 4., q.y - ${f(MID)}); c = his ? mix(uPaint[1], uPaint[0], crown) * .30 : mix(vec3(.04, .42, 1.) * .62, vec3(.80, .90, 1.) * .40, crown); }
  c += (vec3(.5, .75, 1.) * .4 + c) * run;
  return mix(c, gold, burst);
}
/** How much of a figure shows itself: the fan from its middle out, a runway from where it begins, an aircraft from nose to tail. */
float shown(int row, vec4 q) {
  float own = fract(q.w / 256.); if (row == ${ROW.own}) return q.w >= ${f(LEVEL * 256)} ? smoothstep(-.05, 0., uCue.z * 2. - (q.x + 175.) / 365.) : smoothstep(-.05, 0., uCue.z * 2.3 - 1.1 - (105. - q.x) / 260.);
  return row == ${ROW.fan} ? smoothstep(own - .12, own, uCue.z * 1.15) : row == ${ROW.jet} ? smoothstep(-.05, 0., uCue.z * 1.1 - (105. - q.x) / 260.) : uCue.z;
}
vec3 lightOf(int i, float own) {
  int from = int(uLeg.x), to = int(uLeg.y); float t = uLeg.w, dice = hash(float(i)); vec4 a = lightAt(from, i);
  if (uRise.w > 0.) return mix(vec3(1., .70, .40) * .30, inkOf(from, i, a, t), smoothstep(.1, 1., own)) * smoothstep(0., .3, t - 3. * (a.x / 222. + .5) - .5 * dice); // on the water a lamp after the other comes on, from one end to the other
  if (uRise.w < 0.) return inkOf(from, i, a, t) * (1. - smoothstep(.0, .8, t - uRise.x - uRise.y + 1.5 * dice)) * mix(1., .6, own);
  vec4 b = lightAt(to, i); float left = 1. - smoothstep(0., .12, uLeg.z), there = shown(to, b); vec3 way = vec3(.22, .44, 1.) * (.09 + .10 * hash(float(i) * 3.7)); // on their way they are dim
  return inkOf(from, i, a, t) * left + way * (1. - left) * (1. - there) + inkOf(to, i, b, t) * there;
}
`;

const POINT_VERTEX = `${SHOW}
varying vec3 vGlow, vSpot;
void main() {
  float own, close; vec3 p = madeWay(placeAt(gl_InstanceID, own), close), light = lightOf(gl_InstanceID, own); light = (light + vec3(1., .86, .62) * close * (.5 + .5 * hash(float(gl_InstanceID)))) * uShow.x; vec4 world = modelMatrix * vec4(p, 1.), view = viewMatrix * world;
  if (view.z > -.5 || max(light.r, max(light.g, light.b)) < 1e-4) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float metres = length(view.xyz) / length(viewMatrix[1].xyz), px = 2. / (projectionMatrix[1][1] * uShow.y) * metres, wide = ${f(LAMP)} / px, core = max(wide, 1.05), glow = core * 3.4 + 1.; // px: metres a pixel
  gl_Position = projectionMatrix * view; vec3 air, through; lmAir(normalize((world.xyz - cameraPosition) * vec3(1., length(viewMatrix[1].xyz), 1.)), metres, air, through);
  vGlow = light * through * flyVeil(gl_Position, metres) * ${f(POWER)} * pow(min(1., wide / 1.05), 1.15); vSpot = vec3(position.xy * glow, core);
  gl_Position.xy += position.xy * glow * 2. / uShow.y * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.) * gl_Position.w;
}`;
const POINT_FRAGMENT = /* glsl */ `varying vec3 vGlow, vSpot;
void main() { float r2 = dot(vSpot.xy, vSpot.xy), core = exp(-r2 / (vSpot.z * vSpot.z) * 1.1), rim = .045 * exp(-r2 / (vSpot.z * vSpot.z) * .28); gl_FragColor = vec4(vGlow * (core + rim), 0.); }`;

/** Every third of them on the water. A wave that leans by a tenth sends the light of a lamp h over it to an eye H over it from (H h / (H + h)) / 5 beside the place where a mirror would, and many times farther along the way of the look. */
const MIRROR_VERTEX = `${SHOW}
varying vec3 vGlow; varying vec2 vAt, vMap; // place in the streak; on the water, scene
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vGlow = vec3(0.); vAt = vMap = vec2(0.); int i = gl_InstanceID * 3; float own, close; vec3 p = madeWay(placeAt(i, own), close), light = lightOf(i, own) * uShow.x;
  vec4 base = modelMatrix * vec4(0., 0., 0., 1.), world = modelMatrix * vec4(p, 1.); float k = uShow.z, high = cameraPosition.y - base.y, lamp = max(p.y * ${f(SIZE)}, .3); if (high < 2. || max(light.r, max(light.g, light.b)) < 1e-4) return;
  vec2 way = (cameraPosition.xz - world.xz) / k; float flat_ = max(length(way), 1.); way /= flat_; float q = flat_ / (high + lamp), both = high * lamp / (high + lamp), across = max(2. * ${f(SPREAD)} * both, .6), along = min(across * (1. + q * q), 420.);
  float middle = flat_ * lamp / (high + lamp), there = min(middle + position.y * 2.3 * along, flat_ - .6 * high - 1.); // never behind the eye
  vec2 a = vec2(position.x, (there - middle) / (2.3 * along)), m = way * there + vec2(-way.y, way.x) * a.x * 2.3 * across; vec3 at = vec3(world.x + m.x * k, base.y, world.z + m.y * k), eye = vec3((cameraPosition.x - at.x) / k, cameraPosition.y - at.y, (cameraPosition.z - at.z) / k);
  float metres = length(eye), px = 2. / (projectionMatrix[1][1] * uShow.y) * metres, slant = 1. / sqrt(1. + q * q), fresnel = .02 + .98 * pow(max(1. - slant, 0.), 5.);
  at += vec3(eye.x * k, eye.y, eye.z * k) / metres * (1.5 + .008 * metres); // the drawn water is not as flat as a real one
  vec4 view = viewMatrix * vec4(at, 1.); if (view.z > -.5) return; gl_Position = projectionMatrix * view; vMap = m * k + world.xz; vAt = a * 2.3;
  // As much light as the lamp's own point holds, spread over the streak.
  float wide = max(${f(LAMP)}, 1.05 * px), point = ${f(POWER)} * pow(${f(LAMP)} / wide, 1.15) * wide * wide; vec3 air, through; lmAir(-eye / metres, metres, air, through); vGlow = light * through * flyVeil(gl_Position, metres) * fresnel * point * 1.7 / (across * along * slant); // clouds and haze lie before the water as they lie before the lamps
}`;
const MIRROR_FRAGMENT = /* glsl */ `varying vec3 vGlow; varying vec2 vAt, vMap; uniform sampler2D uShore; uniform vec4 uShoreAt, uShow;
float hash2(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1., 0.)), f.x), mix(hash2(i + vec2(0., 1.)), hash2(i + 1.), f.x), f.y); }
void main() {
  float water = texture2D(uShore, (vMap - uShoreAt.xy) * uShoreAt.z).r; if (water < .01) discard;
  // Waves break it into dashes; those smaller than some pixels are left out.
  vec2 at = vMap / uShow.z; float w = max(max(fwidth(at.x), fwidth(at.y)), 1e-3), t = uShow.w, dash = 1.; for (int o = 0; o < 3; o++) { float s = o == 0 ? 3.4 : o == 1 ? 8. : 21., n = noise(at / s + vec2(t * .5, -t * .3) / sqrt(s) + float(o) * 17.); dash *= mix(1., .3 + 2.6 * n * n, 1. - smoothstep(.12, .34, w / s)); }
  gl_FragColor = vec4(vGlow * exp(-.5 * dot(vAt, vAt)) * smoothstep(5.2, 3.2, dot(vAt, vAt)) * dash * water, 0.);
}`;

export class LightShow {
  /**
   * buffer: public/finish/encounters/lights.bin; own: { buffer: lights/<aircraft>.bin, paint: [hull, second, third], linear } of the aircraft the player sits in, or null: then the show ends without it;
   * parent: a group that stands still; shore: { texture, at } where there is water (shore.js).
   */
  constructor({ gl, parent, buffer, own = null, shore }) {
    this.gl = gl; this.shore = shore; this.state = {}; this.legs = own ? LEGS : SHORT;
    const table = (this.table = new DataTexture(own ? readTable(buffer, own.buffer) : readTable(buffer), COUNT, ROWS, RGBAFormat, FloatType)); table.minFilter = table.magFilter = NearestFilter; table.needsUpdate = true; table.name = 'encounter-lights';
    const uniforms = (this.uniforms = { ...CINEMA_UNIFORMS, ...cloudVeil.uniforms, uLights: { value: table }, uLeg: { value: new Vector4() }, uTurn: { value: new Vector4(1, 0, 1, 0) }, uRise: { value: new Vector4() }, uCue: { value: new Vector4(1, 0, 0, 0) }, uShow: { value: new Vector4(0, 1440, 1, 0) }, uOwn: { value: new Vector4(0, 0, this.legs.burst.at, 0) }, uGuest: { value: new Vector4(0, 0, 0, 0) }, uFlies: { value: new Vector3(1, 0, 0) }, uPaint: { value: (own?.paint ?? [[1, 1, 1], [1, 1, 1], [1, 1, 1]]).map((c) => new Vector3(...c)) }, uShore: { value: shore.texture }, uShoreAt: { value: shore.at } });
    const quad = (n) => { const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; return g; };
    const made = (name, n, vertexShader, fragmentShader) => { const m = Object.assign(new Mesh(quad(n), new ShaderMaterial({ name, uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, toneMapped: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor })), { name, frustumCulled: false, visible: false, matrixAutoUpdate: false }); parent.add(m); return m; };
    this.meshes = [made('encounter-lights-water', Math.ceil(COUNT / 3), MIRROR_VERTEX, MIRROR_FRAGMENT), made('encounter-lights', COUNT, POINT_VERTEX, POINT_FRAGMENT)]; this.release = this.meshes.map((m) => toNative(m));
  }
  /** frame: { t, fade, x, y, z (the middle of the show on the drawn water, scene), yaw, k, rows (of the picture), guest: { at, way } of the player's aircraft (scene) or null }, or null. */
  update(frame) {
    const { legs } = this, on = !!frame && frame.fade > 0.002 && frame.t > 0 && frame.t < legs.lasts; for (const m of this.meshes) m.visible = on; if (!on) return;
    const { t, x, y, z, k, yaw } = frame, s = stateAt(t, legs, this.state), u = this.uniforms, stands = (l, before, after) => between(l.at + l.for - before, l.at + l.for + after, t), c = Math.cos(yaw + s.turn), n = Math.sin(yaw + s.turn);
    const shows = t < legs.jet.at ? stands(legs.fan, 1, 1.6) : t < (legs.own ?? legs.back).at ? stands(legs.jet, 0.8, 1.8) : t < legs.back.at ? stands(legs.own, 3.5, 2.5) : between(legs.back.at + 4, legs.back.at + legs.back.for, t);
    u.uLeg.value.set(s.from, s.to, s.go, t); u.uTurn.value.set(Math.cos(s.roll), Math.sin(s.roll), Math.cos(s.pitch), Math.sin(s.pitch)); u.uRise.value.set(s.rise?.at ?? 0, s.rise?.for ?? 1, s.rise?.rows ?? 0, s.rise ? (s.rise === legs.sink ? -1 : 1) : 0);
    u.uCue.value.set(s.wide, s.swell, shows, turnsAt(t, legs)); u.uShow.value.set(frame.fade * 3.4 * picture.exposure ** -0.65, frame.rows, k, t % 600); u.uOwn.value.x = s.fall; u.uOwn.value.y = legs.own ? racedAt(t - legs.own.at - legs.own.for) % 1000 : 0;
    const { guest } = frame, near = this.uniforms.uGuest.value; near.w = 0; if (guest) { const dx = (guest.at.x - x) / k / SIZE, dz = (guest.at.z - z) / k / SIZE, vx = guest.way.x, vz = guest.way.z; near.set(c * dx - n * dz, (guest.at.y - y) / SIZE, n * dx + c * dz, between(0, 1.5, t) * (Math.hypot(dx, dz) < 700 ? 1 : 0)); this.uniforms.uFlies.value.set(c * vx - n * vz, guest.way.y, n * vx + c * vz).normalize(); }
    for (const m of this.meshes) { m.matrix.set(c * k * SIZE, 0, n * k * SIZE, x, 0, SIZE, 0, y, -n * k * SIZE, 0, c * k * SIZE, z, 0, 0, 0, 1); m.matrixWorldNeedsUpdate = true; }
  }
  dispose() { for (const off of this.release) off(); for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } this.table.dispose(); }
}
