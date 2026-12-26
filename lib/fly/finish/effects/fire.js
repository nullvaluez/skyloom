import { BackSide, CustomBlending, CylinderGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NoBlending, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import { smooth } from '../flight/core.js';
import { bindOverlayGate, OVERLAY_GATE_GLSL } from '../../overlay-gate.js';
import { DEPTH, DEPTH_GLSL, grabDepth, grabPicture, PICTURE, screenRect } from './grab.js';
import { fireGain } from './light.js';
import { makeNoise } from './noise.js';

/**
 * What leaves an engine: the burner's flame, and the hot air behind it that bends the picture. One draw each for
 * all engines of the aircraft, in the nozzle's own metres (z aft from the exit).
 *
 * An under-expanded jet stands in cells: shocks run in from its edge and meet in a small white-hot diamond, run out
 * again, and meet again. Those are cones, and a ray through a cone has a closed form: they stay hard at any distance.
 * Round them everything is thin: a blue breath at the lip, then a skin of fire that tears. By day the diamonds are most
 * of what one sees; as the light goes the fire shows too, orange and longer, and the city behind it still shows through.
 * Reheat lights in five rings, one after the other, from the middle out.
 */
const jetVertex = /* glsl */ `
attribute vec4 engine; // exit centre, exit radius
uniform float uReach, uWide;
uniform vec2 uSlot;
varying vec3 vAt;
flat varying vec3 vEye, vRow, vOrigin;
flat varying vec2 vZ;
flat varying float vR;
void main(){
  vR = engine.w;
  vOrigin = modelMatrix[3].xyz;
  vAt = vec3(position.xy * vR * uWide * mix(1.25, 1., position.z) / uSlot, position.z * (uReach + 1.3) - 1.3);
  vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - engine.xyz;
  mat4 m = viewMatrix * modelMatrix;
  vRow = vec3(m[0].z, m[1].z, m[2].z);
  vZ = vec2(projectionMatrix[2].z, projectionMatrix[3].z);
  gl_Position = projectionMatrix * m * vec4(vAt + engine.xyz, 1.);
}`;
const HEAD = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise;
uniform float uTime, uReach, uWide;
uniform vec2 uSlot; // a flat nozzle: what makes its slot a circle; 1, 1 for a round one
varying vec3 vAt;
flat varying vec3 vEye, vRow, vOrigin;
flat varying vec2 vZ;
flat varying float vR;
${DEPTH_GLSL}
#define sat(x) clamp(x, 0., 1.)
// The stretch of the ray inside the jet: a tube behind the exit, and through the open nozzle a little of the duct.
bool jet(vec3 o, vec3 d, float B, float reach, out vec2 t){
  float a = max(dot(d.xy, d.xy), 1e-5), b = dot(o.xy, d.xy), h = b * b - a * (dot(o.xy, o.xy) - B * B);
  if (h <= 0.) return false;
  h = sqrt(h);
  float dz = abs(d.z) < 1e-4 ? 1e-4 : d.z, lip = -o.z / dz, tail = (reach - o.z) / dz;
  t = vec2(max((-b - h) / a, 0.), (-b + h) / a);
  if (dz > 0.) t = vec2(max(t.x, lip), min(t.y, tail));
  else t = vec2(max(t.x, tail), min(t.y, length(o.xy + d.xy * lip) < vR * .97 ? (-1.2 - o.z) / dz : lip));
  return t.y > t.x;
}`;

const flameFragment = /* glsl */ `
${HEAD}
uniform float uKick, uCell, uGain;
uniform float uGlow; // 0 in full daylight, 1 when the burning gas between the diamonds shows too
uniform vec2 uStage; // how far out the rings burn 0..1, how long the flame is 0..1
${OVERLAY_GATE_GLSL}
vec3 sum = vec3(0.); float seen = 1.;
// glow: the gas where it is thick; a 0..1: how thick it is along this ray; hide: how much of what stands behind it goes.
void burn(vec3 glow, float a, float hide){ sum += seen * a * glow; seen *= 1. - a * hide; }
// Where the ray is inside a cone of radius m * |tip - z| between two planes: from, to.
vec2 cone(vec3 o, vec3 d, float tip, float m, float z0, float z1){
  float dz = abs(d.z) < 1e-4 ? 1e-4 : d.z, p = (z0 - o.z) / dz, q = (z1 - o.z) / dz, w = tip - o.z, n = m * m;
  float a = dot(d.xy, d.xy) - n * dz * dz, b = dot(o.xy, d.xy) + n * w * dz, c = dot(o.xy, o.xy) - n * w * w; if (abs(a) < 1e-6) a = 1e-6;
  vec2 s = vec2(min(p, q), max(p, q)); float h = b * b - a * c;
  if (h <= 0.) return a > 0. ? vec2(0.) : s;
  h = sqrt(h); vec2 r = vec2(-b - h, -b + h) / a;
  if (a > 0.) return vec2(max(s.x, r.x), min(s.y, r.y));
  vec2 l = vec2(s.x, min(s.y, r.y)), u = vec2(max(s.x, r.x), s.y); return l.y > l.x ? l : u;
}
// The same cone as a thin skin: seen along it, it is bright. It is strongest at z = most and gone arm metres away from there.
float skin(vec3 o, vec3 d, float tip, float m, float most, float arm, float last, float soft){
  float w = tip - o.z, n = m * m, a = dot(d.xy, d.xy) - n * d.z * d.z, b = dot(o.xy, d.xy) + n * w * d.z, c = dot(o.xy, o.xy) - n * w * w, h = b * b - a * c, sum_ = 0.;
  if (h <= 0. || abs(a) < 1e-6) return 0.;
  h = sqrt(h);
  for (float e = -1.; e < 2.; e += 2.) {
    float t = (-b + e * h) / a; vec3 p = o + d * t; float far = abs(p.z - most) / abs(arm); if (t < 0. || t > last || far > 1. || (p.z - most) * arm < 0.) continue;
    float turn = abs(dot(p.xy / max(length(p.xy), 1e-4), d.xy) + sign(tip - p.z) * m * d.z); sum_ += (1. - far) * (1. - far) * turn / (turn * turn + soft);
  }
  return sum_;
}
void main(){
  vec3 o = vEye, d = normalize(vAt - vEye); vec2 t; float R = vR, reach = uReach * uStage.y, solid = solidAt(d, vRow, vZ);
  o.xy *= uSlot; d.xy *= uSlot; // lengths along the ray stay what they are
  if (!jet(o, d, R * 1.5, reach, t)) discard;
  t.y = min(t.y, solid + (d.z < 0. ? 1.3 : 0.)); // the duct behind the exit is solid in the picture
  if (t.y <= t.x) discard;
  float rings = mix(.35, 1., uStage.x), heat = 1. + 1.1 * uKick, dd = max(dot(d.xy, d.xy), 1e-5), tc = clamp(-dot(o.xy, d.xy) / dd, t.x, t.y);
  float px = tc * length(fwidth(d)) * .7, soft = clamp(2. * px / R, .05, .3); // a pixel there, m; how early a skin seen edge-on has to fade
  vec3 c = o + d * tc; float far = max(c.z, 0.) / R, run = max(c.z, 0.) / reach;
  // The stream tears more and more: the whole picture of it is pushed about by the same grain.
  vec4 g = textureLod(uNoise, vec3(c.xy * .34 / R, c.z * .10 / R - uTime * 2.1), 0.);
  vec3 w = o; w.xy += (g.ba - .5) * R * .75 * smoothstep(.05, 1., run);
  float fine = textureLod(uNoise, vec3(c.xy * 1.2 / R, c.z * .45 / R - uTime * 4.7), log2(max(1., px * 77. / R))).g;

  // Diamonds: a hard bright front where the shock stands, drawn out behind to a point, each longer and weaker than the last.
  for (int i = 0; i < 9; i++) {
    float k = d.z < 0. ? 8. - float(i) : float(i), z0 = uCell * (.92 + k * (1. + .012 * k)), rd = R * .37 * pow(.84, k) * rings, len = uCell * (.66 + .05 * k), left = pow(.57, k) * uStage.x * smoothstep(1., .52, z0 / uReach) * smoothstep(z0 - len, z0 + len, reach);
    if (left < .01 || rd <= 0.) continue;
    float flick = .84 + .32 * textureLod(uNoise, vec3(k * .37, .21, uTime * 6.), 0.).r;
    vec2 f = cone(w, d, z0 - .8 * rd, 1.25, z0 - .8 * rd, z0), q = cone(w, d, z0 + len, rd / len, z0, z0 + len);
    f.y = min(f.y, t.y); q.y = min(q.y, t.y); f.x = max(f.x, 0.); q.x = max(q.x, 0.);
    float before = max(0., f.y - f.x), behind = max(0., q.y - q.x), back = clamp((w.z + d.z * .5 * (q.x + q.y) - z0) / len, 0., 1.);
    if (before + behind > 0.) burn(mix(vec3(9.0, 7.0, 3.7), vec3(4.6, 1.8, .36), smoothstep(-.05, .6, back)) * heat, (1. - exp(-(before + behind * mix(1.2, .3, back)) * (.9 + 2. * fine) / R)) * left * flick, .7);
    if (k < 5.) { // the shocks between them, from the edge of the jet to the diamond and out again
      float arm = .5 * uCell, m = (.84 * R - rd) / arm;
      float x = skin(w, d, z0 + rd / m, m, z0, -arm, t.y, soft) + skin(w, d, z0 + .3 * len - .55 * rd / m, m, z0 + .3 * len, arm, t.y, soft);
      burn(vec3(2.0, 1.0, .36) * heat, min(.5, x * .16 * fine) * left, .08);
    }
    // A glow round it, and through its middle the thin waist that joins one to the next.
    vec3 u = (w - vec3(0., 0., z0 + .25 * len)) / vec3(rd * 1.6, rd * 1.6, len), v = d / vec3(rd * 1.6, rd * 1.6, len); float vv = dot(v, v), near = clamp(-dot(u, v) / vv, 0., t.y); vec3 e = u + v * near;
    burn(vec3(2.4, 1.05, .20) * heat, (1. - exp(-1.7 / sqrt(vv) * exp(-dot(e, e)) / (rd * 2.6))) * .16 * left, .12);
  }
  float slope = sqrt(dd), waist = R * (.13 + .006 * far), off = length(w.xy + d.xy * tc);
  burn(mix(vec3(2.8, 1.4, .42), vec3(2.0, .60, .09), smoothstep(2., 12., far)) * heat, (1. - exp(-1.2 * waist / max(slope, .12) * exp(-off * off / (waist * waist)) / R)) * smoothstep(.4, 2., far) * (1. - smoothstep(.45, .95, run)) * mix(.35, .8, uGlow) * uStage.x * step(0., c.z), .15);

  // The skin of the jet, seen on its way in and out: blue and violet at the lip, then where the fuel burns with the air
  // outside, orange, in long streaks that tear.
  for (float e = -1.; e < 2.; e += 2.) {
    float at = tc, Rs = R; vec3 p = c; bool hit = true;
    for (int i = 0; i < 3; i++) {
      float cell = p.z / uCell - .42, on = clamp(p.z / reach, 0., 1.); Rs = R * (.90 + .075 * cos(6.2832 * cell) * exp(-.35 * max(cell, 0.))) * mix(.6, 1., rings) * (1. + .22 * on - .62 * on * on) * (1. + .7 * (g.r - .5) * smoothstep(.02, .5, on));
      float b = dot(w.xy, d.xy), h = b * b - dd * (dot(w.xy, w.xy) - Rs * Rs); if (h <= 0.) { hit = false; break; }
      at = (-b + e * sqrt(h)) / dd; p = w + d * at;
    }
    if (!hit || at < t.x || at > min(t.y, solid) || p.z < 0. || p.z > reach) continue;
    float z = p.z / R, on = p.z / reach, turn = abs(dot(p.xy / Rs, d.xy)), thin = min(turn / (turn * turn + soft) * 1.3, mix(6., 2.4, smoothstep(0., 9., z)));
    vec3 q = vec3(p.xy * .95 / R, p.z * .070 / R - uTime * 1.9);
    float streak = textureLod(uNoise, q, 0.).r * .62 + textureLod(uNoise, q * vec3(2.3, 2.3, 1.7) + .4, 0.).g * .48, torn = smoothstep(.95 * on + .04, .95 * on + .36, streak);
    float blue = exp(-z / (.75 * uCell / R)) * smoothstep(0., .25, z), fire = smoothstep(.8, 7., z) * (1. - on * on);
    burn(mix(vec3(.24, .42, 2.0), vec3(.80, .34, 1.7), uGlow * smoothstep(.2, .8, streak)), 1. - exp(-thin * blue * mix(.030, .085, uGlow) * (.15 + 1.9 * streak * streak)), .06);
    burn(mix(vec3(2.1, .62, .08), vec3(1.5, .30, .03), on) * heat, (1. - exp(-thin * fire * torn * (.05 + 2.3 * streak * streak) * mix(.008, .15, uGlow))) * uStage.x, .10);
  }

  // The gas inside: a clear blue breath before the first diamond, then thin fire. Smooth, so a few looks are enough.
  float t0 = max(t.x, 0.), t1 = min(t.y, d.z < 0. ? -o.z / min(d.z, -1e-4) : t.y), dt = max(0., t1 - t0) / 8., at = t0 + dt * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  for (int i = 0; i < 8; i++, at += dt) {
    vec3 p = w + d * at; if (p.z < 0.) continue;
    float z = p.z / R, on = p.z / reach, q = length(p.xy) / (R * (.9 - .42 * on * on)), n = textureLod(uNoise, vec3(p.xy * .30 / R, p.z * .085 / R - uTime * 1.9), 1.5).r, in_ = exp(-2.2 * q * q);
    burn(vec3(.30, .62, 2.5), 1. - exp(-in_ * exp(-p.z / (.8 * uCell)) * mix(.10, .26, uGlow) * dt / R), .15);
    burn(mix(vec3(1.8, .62, .08), vec3(1.3, .28, .02), on) * heat, (1. - exp(-in_ * smoothstep(.8, 6., z) * (1. - smoothstep(.55, 1., on + (n - .5) * .7)) * (.05 + 1.6 * n * n) * mix(.003, .036, uGlow) * dt / R)) * uStage.x, .12);
  }

  // Through the open nozzle one looks into the fire: white where it lies deepest, and the petals and the liner stand in its light.
  float lip = -o.z / min(d.z, -1e-4), deep = min(solid - lip, 6. * R);
  if (d.z < 0. && lip > 0. && deep > 0. && length(o.xy + d.xy * lip) < R * .99) {
    float thick = 0.;
    for (float j = .5; j < 4.; j++) { vec3 p = o + d * (lip + deep * j * .25); float r = length(p.xy) / (R * (.35 + .55 * rings)); thick += exp(-2.6 * r * r) * smoothstep(0., 1.6, -p.z / R) * deep * .25 / R; }
    thick *= .75 + .5 * textureLod(uNoise, vec3((o.xy + d.xy * (lip + .7 * deep)) * .7 / R, uTime * 1.7), 0.).g;
    burn(mix(vec3(3.4, 1.35, .30), vec3(8.5, 6.4, 3.6), smoothstep(.35, 1.5, thick)) * heat, (1. - exp(-1.15 * thick)) * uStage.x, .85);
  }
  float whole = smoothstep(0., .25, uStage.y);
  gl_FragColor = vec4(sum * uGain * (.95 + .05 * sin(uTime * 71.) * sin(uTime * 47.)), 1. - seen) * whole * ovCloudGate(vOrigin);
}`;

const hazeFragment = /* glsl */ `
${HEAD}
uniform sampler2D uPicture;
uniform vec2 uPictureAt;
uniform vec4 uHeld; // first and last pixel, in x and y, of what was copied
uniform float uHot, uPxPerM; // 0..1, pixels a metre at the jet
void main(){
  vec3 o = vEye, d = normalize(vAt - vEye); vec2 t;
  if (!jet(o, d, vR * uWide, uReach, t)) discard;
  float end = solidAt(d, vRow, vZ);
  if (end < t.x + .1) discard;
  t.y = min(t.y, end);
  vec3 p = o + d * (t.x + t.y) * .5; float r = length(p.xy) / vR, far = max(p.z, 0.) / uReach, wide = mix(1., uWide * .8, far);
  float hot = uHot * exp(-pow(r / wide, 2.) * 2.2) * smoothstep(-.2, .6, p.z) * (1. - smoothstep(.45, 1., far));
  vec3 q = vec3(p.xy * .42, p.z * .16 - uTime * .5625); // whole turns in the 64 s of the clock; faster it flickers instead of wavering
  // It is seen as two things: the land behind it swims, and what is fine in it runs together, because the air is torn far smaller than a pixel shows.
  vec2 swim = textureLod(uNoise, q, 0.).ba - .5, torn = textureLod(uNoise, q * vec3(2.6, 2.6, 2.) + .3, 0.).ba - .5;
  vec2 push = (swim * 1.4 + torn * .8) * hot * min(.24 * uPxPerM, 44.);
  if (dot(push, push) < .01) discard;
  float spread = hot * min(.030 * uPxPerM, 3.4), sum = 0.; vec3 seen = vec3(0.);
  float here = texelFetch(uDepth, ivec2(gl_FragCoord.xy - uDepthAt), 0).r;
  // Two rings of soft looks round the place, the same for every pixel: with a turn of its own for each, the lamps of a town became stipple.
  for (int i = 0; i < 9; i++) {
    float a = .7854 * float(i), ring = i == 0 ? 0. : (i & 1) == 1 ? 1. : .52; vec2 to = clamp(gl_FragCoord.xy + push + vec2(cos(a), sin(a)) * spread * ring, uHeld.xy, uHeld.zw); // beyond the edge of the picture lies what was there long ago
    #ifdef USE_REVERSED_DEPTH_BUFFER
      float e = texelFetch(uDepth, ivec2(to) - ivec2(uDepthAt), 0).r; if (e > here * 1.6 && e > .002) continue; // never drags the aircraft along
    #endif
    seen += textureLod(uPicture, (to - uPictureAt) / vec2(textureSize(uPicture, 0)), 0.).rgb; sum++;
  }
  if (sum < .5) discard;
  gl_FragColor = vec4(seen / sum, 1.);
}`;

const at = new Vector3();

export class Fire {
  /** engines: [{ pos: [x, y, z] of the exit, radius }] in body metres; burner: has reheat; slot: airframe.js */
  constructor(engines, burner, slot = [1, 1]) {
    this.R = engines[0].radius;
    this.burner = burner;
    this.engines = engines;
    const tube = new CylinderGeometry(1, 1, 1, 20, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    const g = (this.geometry = new InstancedBufferGeometry());
    g.setIndex(tube.index);
    g.setAttribute('position', tube.attributes.position);
    g.setAttribute('engine', new InstancedBufferAttribute(Float32Array.from(engines.flatMap((e) => [...e.pos, e.radius])), 4));
    g.instanceCount = engines.length;
    const shared = { uNoise: { value: null }, uTime: { value: 0 }, uSlot: { value: new Vector2(...slot) }, ...DEPTH };
    this.u = { ...shared, uReach: { value: 24 * this.R }, uWide: { value: 1.55 }, uKick: { value: 0 }, uCell: { value: 1.5 }, uGain: { value: 1 }, uGlow: { value: 0 }, uStage: { value: new Vector2() } };
    bindOverlayGate(this.u);
    this.h = { ...shared, ...PICTURE, uReach: { value: 32 * this.R }, uWide: { value: 3.6 }, uHot: { value: 0 }, uPxPerM: { value: 30 }, uHeld: { value: new Vector4() } };
    const make = (name, uniforms, fragmentShader, more) => {
      const mesh = new Mesh(g, new ShaderMaterial({ name, vertexShader: jetVertex, fragmentShader, uniforms, side: BackSide, transparent: true, depthTest: false, depthWrite: false, ...more }));
      return Object.assign(mesh, { name, frustumCulled: false, matrixAutoUpdate: false, visible: false });
    };
    this.flame = make('effects-flame', this.u, flameFragment, { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
    this.haze = make('effects-haze', this.h, hazeFragment, { blending: NoBlending });
    this.flame.renderOrder = 6;
    this.rect = [0, 0, 1, 1];
    this.lo = [0, 0, 0];
    this.hi = [0, 0, 0];
    const wide = this.R * this.h.uWide.value;
    for (let i = 0; i < 2; i++) {
      this.lo[i] = Math.min(...engines.map((e) => e.pos[i])) - wide;
      this.hi[i] = Math.max(...engines.map((e) => e.pos[i])) + wide;
    }
    this.lo[2] = Math.min(...engines.map((e) => e.pos[2])) - 1.3;
    this.hi[2] = Math.max(...engines.map((e) => e.pos[2])) + this.h.uReach.value;
    this.level = 0;
  }

  /** For a flame without a PlayerFx round it, as in the hall (SCREENS). whole(renderer, camera): the rectangle of everything hot, or null. */
  prepare(whole) {
    this.flame.onBeforeRender = this.haze.onBeforeRender = (renderer, scene, camera) => {
      if (this.ready) return;
      this.ready = true;
      const rect = whole(renderer, camera);
      if (!rect) return;
      grabDepth(renderer, rect);
      this.before(renderer, camera);
    };
  }

  /** Before the picture is drawn on, after its depth has been copied: the part of it that hot air will bend. */
  before(renderer, camera) {
    this.u.uNoise.value = this.h.uNoise.value = makeNoise(renderer);
    // It bends the picture as it was before anything was drawn on it, so it has to be the first of all: three draws the largest order first where depth is reversed.
    this.haze.renderOrder = renderer.capabilities.reversedDepthBuffer ? 99 : -99;
    if (!this.haze.visible) return;
    const rect = screenRect(renderer, this.lo, this.hi, this.haze.matrixWorld, camera, this.rect);
    if (rect) {
      grabPicture(renderer, rect);
      this.h.uHeld.value.set(rect[0] + 0.5, rect[1] + 0.5, rect[0] + rect[2] - 0.5, rect[1] + rect[3] - 0.5);
    }
    at.fromArray(this.engines[0].pos).applyMatrix4(this.haze.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const e = this.haze.matrixWorld.elements;
    const rows = renderer.getRenderTarget()?.height ?? 1080;
    this.h.uPxPerM.value = (0.5 * rows * camera.projectionMatrix.elements[5] * Math.hypot(e[8], e[9], e[10])) / Math.max(1, -at.z);
  }

  /** The film was cut here: the burner is as it was at that moment. */
  jump(s) { this.level = this.burner ? s.reheat : 0; this.now = s.t; this.u.uKick.value = 0; }

  /** s: runtime.flightState; day: light of the hour on the ground, in the units of the sun; night 0..1; gain: exposure of the buffer drawn into. Returns how much the tail is lit. */
  update(s, matrix, day, night, gain) {
    const { u, h } = this;
    this.ready = false;
    const dt = Math.abs(s.t - (this.now ?? s.t));
    this.now = s.t;
    const want = this.burner ? s.reheat : 0;
    // The rings catch in turn. Each gives a kick, the first the hardest.
    const before = Math.floor(this.level * 5);
    this.level = want > this.level ? Math.min(want, this.level + dt / 0.42) : Math.max(want, this.level - dt / 0.2);
    const steps = this.level * 5;
    if (Math.floor(steps) > before && want > 0.3) u.uKick.value = Math.max(u.uKick.value, before === 0 ? 1 : 0.55);
    u.uKick.value *= Math.exp(-dt * 11);
    u.uTime.value = h.uTime.value = s.t % 64;
    const rings = (Math.floor(steps) + smooth(0, 1, steps % 1)) / 5;
    u.uStage.value.set(rings, 0.16 + 0.84 * rings);
    // Cells grow with the pressure the nozzle has over the air outside.
    const ratio = Math.min(9, 3.4 * (1 + 0.2 * s.mach * s.mach) ** 1.4 * Math.exp(s.pos.y / 24000));
    u.uCell.value = 2.6 * this.R * Math.sqrt(6.667 * (ratio ** 0.2308 - 1) - 1);
    u.uGlow.value = smooth(0.5, -1.3, Math.log10(Math.max(1e-3, day))) ** 1.5;
    u.uReach.value = Math.min(this.h.uReach.value, u.uCell.value * (5.4 + 3.4 * u.uGlow.value));
    // A flame does not get brighter when the picture opens its eye for the night; what is around it gets darker.
    u.uGain.value = fireGain(gain);
    h.uHot.value = 1.7 * smooth(0.1, 0.9, s.spool) + 0.6 * this.level; // at cruise two pixels at the wide picture's size, seen from the usual place behind
    this.flame.visible = this.level > 0.01;
    this.haze.visible = h.uHot.value > 0.02;
    this.flame.matrix.copy(matrix);
    this.haze.matrix.copy(matrix);
    return Math.min(1.6, rings * (1 + 0.9 * u.uKick.value)) * Math.min(1, fireGain(1));
  }

  dispose() { this.geometry.dispose(); for (const m of [this.flame, this.haze]) { m.removeFromParent(); m.material.dispose(); } }
}
