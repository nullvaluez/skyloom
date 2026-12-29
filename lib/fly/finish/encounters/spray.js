import { BufferAttribute, BufferGeometry, DataTexture, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, RepeatWrapping, RGBAFormat, ShaderMaterial, Vector3, Vector4 } from 'three';
import '../image/chunk.js';
import { CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { cloudVeil, toNative } from '../image/api.js';
import { AIR_GLSL } from '../landmarks/air.js';
import { ALOFT, FINE, FLIGHT_GLSL, G, HEAVY, JETS } from './salute.js';

/**
 * The water of the salute as it is drawn: ropes that leave the monitors white and whole, tear into rags on their way up and fall as drops; the
 * veil that the wind takes out of them; and where all of it comes down, the white on the water. Each point asks salute.js' way of flying when its
 * water left the nozzle, so nothing is kept and nothing is sent. Lit by the game's own sun and sky; with the sun behind the eye the veil holds
 * its piece of a rainbow, 42 degrees round the shadow of the aircraft. Three draws.
 */
const f = (v) => { const s = String(v); return /[.e]/.test(s) ? s : `${s}.`; };
const STRANDS = 11, STEPS = 80, PUFFS = 2200, ROWS = 26, FRONT = 5, LIES = 15; // ropes a jet, places along one, puffs of the veil; rows of the white on the water, those before the place where it comes down, seconds it lies there

/** Rags of water: four sheets of noise that join at their edges, one a step (some 7 ms the first, 1 the others). */
function* sheets() {
  const N = 128, out = new Uint8Array(N * N * 4), sum = new Float32Array(N * N), ease = (t) => t * t * (3 - 2 * t);
  for (const [c, [seed, base]] of [[1, 4], [2, 8], [3, 4], [4, 16]].entries()) {
    sum.fill(0);
    for (let o = 0, n = base, a = 1; o < 4; o++, n *= 2, a /= 2) {
      const at = new Float64Array((n + 1) * (n + 1)), left = new Int32Array(N), part = new Float64Array(N); // the corners of its squares, once; and for every place of a row which corner is before it, and how far on it is
      for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) { const h = Math.imul((x % n) * 374761393 + (y % n) * 668265263 + seed * 1274126177 + o * 97, 1103515245); at[y * (n + 1) + x] = ((h ^ (h >>> 15)) >>> 0) / 4294967296; }
      for (let x = 0; x < N; x++) { const f = (x / N) * n; left[x] = Math.floor(f); part[x] = ease(f - left[x]); }
      for (let y = 0; y < N; y++) for (let x = 0, v = part[y], p = left[y] * (n + 1), q = p + n + 1; x < N; x++) { const i = left[x], u = part[x]; sum[y * N + x] += a * ((at[p + i] * (1 - u) + at[p + i + 1] * u) * (1 - v) + (at[q + i] * (1 - u) + at[q + i + 1] * u) * v); }
    }
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < N * N; i++) { const v = sum[i]; if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < N * N; i++) out[i * 4 + c] = (255 * (sum[i] - lo)) / (hi - lo);
    yield;
  }
  return Object.assign(new DataTexture(out, N, N, RGBAFormat), { wrapS: RepeatWrapping, wrapT: RepeatWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, name: 'encounter-rags', needsUpdate: true });
}
const rags = () => { const all = sheets(); for (;;) { const { done, value } = all.next(); if (done) return value; } };
/** The same with a pause after each sheet, so that no picture waits for them. pause: () => a promise. */
export async function ragsInTurns(pause) { const all = sheets(); for (;;) { const { done, value } = all.next(); if (done) return value; await pause(); } }

const SKY = /* glsl */ `
#ifdef FLY_IMAGE
  vec3 sun = flyF.sunE.rgb * uSunny, sky = flyF.amb[0].rgb, ground = flyF.amb[1].rgb;
#else
  vec3 sun = uCinemaKeyColor, sky = vec3(.6, .8, 1.2), ground = sky * .4;
#endif`;
/** Light of drops: they send most of it on the way it came, a little of it back, and at 42 degrees round the point opposite the sun each colour by itself; the second bow the other way round, far weaker. to: towards the eye; thick: 0..1 */
const DROPS = /* glsl */ `
vec3 dropLight(vec3 sun, vec3 sky, vec3 ground, vec3 to, float wrap, float up, float thick, float fold, float bow) {
  float c = -dot(to, uCinemaKey), on = max(c, 0.); on *= on; on *= on; vec3 pale = mix(sun, vec3(dot(sun, vec3(.2126, .7152, .0722))), .65), light = pale * ((.05 + .60 * wrap * wrap) * fold + 2.1 * on * (1. - .72 * thick)) + mix(ground, sky, .60 + .40 * up) * mix(.70, 1.15, fold);
  float turn = degrees(acos(clamp(-c, -1., 1.))); vec3 a = (vec3(42.2, 41.3, 40.3) - turn) / vec3(.62, .60, .66), b = (vec3(50.6, 51.8, 53.2) - turn) / vec3(1., 1., 1.1), ring = exp(-.5 * a * a) + .16 * exp(-.5 * b * b);
  return vec3(.76, .78, .80) * light + sun * ring * bow * vec3(1.05, .85, 1.25);
}`;
const HEAD = `
#include <common>
#include <fly_image>
uniform float uSunny; uniform vec3 uCinemaKey, uCinemaKeyColor; uniform sampler2D uRags;`;

const ROPE_VERTEX = `
#include <common>
#include <fly_image>
${AIR_GLSL}${cloudVeil.glsl}${FLIGHT_GLSL}
uniform vec4 uShow; // rows of the picture, metres of map a metre
varying vec4 vRope; varying vec3 vTo, vAir, vThrough, vSide; varying vec2 vPay; varying float vUp;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vRope = vec4(0.); vTo = vAir = vThrough = vSide = vec3(0.); vPay = vec2(0.); vUp = 0.;
  int j = int(position.z) / ${STRANDS}; float strand = position.z - float(j * ${STRANDS}), age = position.x * position.x * ${f(ALOFT)}, tau = uBlow.z - age, p = pressed(j, tau); if (p < .01 || uBlow.w < .002) return;
  // Not all of a jet leaves the nozzle the same way, nor does the air hold all of it back alike: the outer ropes are the finer ones.
  float own = strand / ${f(STRANDS - 1)}, turn = strand * 2.4 + float(j) + .9 * sin(tau * .7 + strand * 1.3), wide = .002 + .013 * own; vec2 off = wide * vec2(cos(turn), sin(turn)) + .006 * vec2(sin(tau * 5.3 + strand * 2.), sin(tau * 6.1 + strand * 3.7)); float held = ${f(HEAVY)} + (.02 + .24 * own * own) * (1. + .8 * sin(tau * 1.1 + strand * 2.1) * sin(tau * .37 + strand));
  vec3 from, v; launch(j, tau, off, from, v); vec3 end = vec3(uBlow.x, -${f(G)} / held, uBlow.y), at = flown(from, v, end, held, age), way = flies(v, end, held, age); if (at.y < -1.5) at.y = -1.5;
  float k = uShow.y; vec4 world = modelMatrix * vec4(at, 1.); vec3 to = (cameraPosition - world.xyz) / vec3(k, 1., k); float d = length(to); to /= max(d, .5);
  vec3 side = cross(way, to); side /= max(length(side), 1e-3);
  float r = .10 + .34 * pow(age, 1.4) * (.7 + .8 * own), px = 2. / (projectionMatrix[1][1] * uShow.x) * d, shown = max(r, .8 * px);
  world.xyz += side * position.y * shown * vec3(k, 1., k); vec4 view = viewMatrix * world; gl_Position = projectionMatrix * view;
  vRope = vec4(age, position.y, tau, position.z); vTo = to; vSide = side; vPay = vec2(r / shown * p, own); vUp = at.y; lmAir(-to, d, vAir, vThrough); vPay.x *= flyVeil(gl_Position, d) * uBlow.w;
}`;
const ROPE_FRAGMENT = `${HEAD}
varying vec4 vRope; varying vec3 vTo, vAir, vThrough, vSide; varying vec2 vPay; varying float vUp;
${DROPS}
void main() {
  if (vUp < .05 || vPay.x < .003) discard; float age = vRope.x, x = vRope.y, tau = vRope.z, id = vRope.w * .173, torn = smoothstep(.35, 2.6, age);
  // The water that left at one second stays together: what is seen along the rope is when it left, what is seen across it is torn to and fro.
  vec4 far_ = texture2D(uRags, vec2(tau * .43 + id, x * .10 + id * 3. + age * .05)), near_ = texture2D(uRags, vec2(tau * 1.55 + id * 5., x * .24 + id + age * .09)), fine = texture2D(uRags, vec2(tau * 4.7 + id * 2., x * .55 + id * 7.));
  float rope = exp(-x * x * 2.6), rag = .50 * far_.r + .32 * near_.g + .18 * fine.b, body = rope * mix(1., smoothstep(.38 + .12 * torn, .82, rag + .17 * rope) * 1.9, torn);
  float thick = 1. - exp(-body * mix(7., mix(.95, .26, vPay.y), smoothstep(0., 3., age))), drops = texture2D(uRags, vec2(tau * 11. + id * 3. + .22 * near_.b, x * 1.3 + id * 11. + .20 * near_.r + tau * 3.1)).a, cover = thick * vPay.x * smoothstep(0., 5., vUp + 4. * (fine.b - .5)) * mix(1., .45 + 1.1 * drops, .8 * torn); if (cover < .003) discard;
${SKY}
  vec3 n = normalize(vSide * x + vTo * sqrt(max(0., 1. - x * x)) + .9 * (near_.rgb - .5)); float wrap = clamp(.42 + .72 * dot(n, uCinemaKey), 0., 1.);
  vec3 c = dropLight(sun, sky, ground, vTo, wrap, n.y, thick * (1. - .5 * torn), mix(1., smoothstep(.16, .74, .45 * near_.g + .30 * far_.b + .25 * fine.r) * 1.25, .85 * torn), .15 * smoothstep(1., 2.6, age));
  gl_FragColor = vec4(c * RECIPROCAL_PI * vThrough + vAir, cover);
}`;

/** What the air takes out of the ropes: a puff leaves one of them somewhere on its way, loses its haste within a second, drifts and sinks. Every third rises from where the water comes down. */
const VEIL_VERTEX = `
#include <common>
#include <fly_image>
${AIR_GLSL}${cloudVeil.glsl}${FLIGHT_GLSL}
uniform vec4 uShow; attribute vec4 aPuff;
varying vec2 vHigh; varying vec4 vP; varying vec3 vTo, vAir, vThrough; varying float vShow;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vHigh = vec2(0.); vP = vec4(0.); vTo = vAir = vThrough = vec3(0.); vShow = 0.; if (uBlow.w < .002) return;
  int i = gl_InstanceID, j = i % ${JETS.length}; bool falls = (i / 5) % 3 == 2; vec4 q = aPuff; float life = falls ? 1.6 + 1.8 * q.x : 3.2 + 4.6 * q.x, turn = q.y + uBlow.z / life, n = floor(turn), old = turn - n, m = old * life, born = uBlow.z - m;
  vec4 dice = fract(q.zwxy * vec4(7.13, 5.71, 3.37, 9.17) + n * vec4(.6180, .7549, .5698, .3247)); float left = falls ? (j == 0 ? 5.5 : 4.4) + .75 * dice.x : .55 + 3.6 * dice.x, tau = born - left, p = pressed(j, tau); if (p < .25) return;
  vec3 from, v; launch(j, tau, (dice.yz - .5) * .045, from, v); vec3 end = vec3(uBlow.x, -${f(G / HEAVY)}, uBlow.y), at = flown(from, v, end, ${f(HEAVY + 0.1)}, left), way = flies(v, end, ${f(HEAVY + 0.1)}, left);
  if (falls) { at.y = .4; at.xz += (dice.yz - .5) * 9.; way = vec3(way.x * .22, 5. + 9. * dice.w, way.z * .22); } else if (at.y < 2.) return;
  float sinks = mix(1.2, 5.2, dice.w * dice.w), r = (falls ? 1.7 : .8) * (.75 + .6 * dice.y) + (1.15 + .6 * dice.z) * pow(m, .85); vec3 rest = vec3(uBlow.x, -sinks, uBlow.y); at = flown(at, way * .55, rest, ${f(FINE)}, m); if (at.y < -.3 * r) return;
  float k = uShow.y; vec4 world = modelMatrix * vec4(at, 1.); vec3 to = (cameraPosition - world.xyz) / vec3(k, 1., k); float d = length(to); to /= max(d, .5); vec3 side = cross(vec3(0., 1., 0.), to); side /= max(length(side), 1e-4); vec3 over = cross(to, side);
  world.xyz += (side * position.x + over * position.y * 1.25) * r * vec3(k, 1., k); vec4 view = viewMatrix * world; vec4 clip = projectionMatrix * view;
  vShow = (falls ? .20 * (1. - old) : .15) * p * smoothstep(0., .16, old) * (1. - old) * (1. - .55 * old) * smoothstep(-.3 * r, .5 * r, at.y) * smoothstep(3., 40., d) / (1. + 26. * r * r / (d * d)) * uBlow.w * flyVeil(clip, d); if (vShow < .003) return;
  gl_Position = clip; vP = vec4(position.xy, q.x * 37. + q.z * 11., old); vHigh = vec2(at.y, r); vTo = to; lmAir(-to, d, vAir, vThrough);
}`;
const VEIL_FRAGMENT = `${HEAD}
varying vec2 vHigh; varying vec4 vP; varying vec3 vTo, vAir, vThrough; varying float vShow;
${DROPS}
void main() {
  vec2 q = vP.xy; float r2 = dot(q, q); if (r2 > 1.) discard; vec4 a = texture2D(uRags, q * vec2(.42, .20) + vP.z), b = texture2D(uRags, q.yx * vec2(.33, .61) + vP.z * 1.7 + .10 * a.gb);
  vec4 e = texture2D(uRags, q * vec2(1.3, .8) + vP.z * 3.1 + .12 * b.rb); float soft = (1. - r2) * (1. - r2), rag = .42 * a.r + .34 * b.g + .24 * e.b, body = soft * smoothstep(.34 + .20 * vP.w, .78, rag + .16 * soft) * 1.25, cover = body * vShow * 1.45 * smoothstep(0., .55 * vHigh.y, vHigh.x + q.y * vHigh.y); if (cover < .003) discard;
${SKY}
  vec3 c = dropLight(sun, sky, ground, vTo, .45 + .35 * q.y + .25 * (a.g - .5), q.y, .35 * body, .55 + .5 * b.r, .34); gl_FragColor = vec4(c * RECIPROCAL_PI * vThrough + vAir, cover);
}`;

/** The white where it comes down: a row for every moment that it lies there. */
const WHITE_VERTEX = `
#include <common>
#include <fly_image>
${AIR_GLSL}${FLIGHT_GLSL}
uniform vec4 uShow; varying vec4 vAt; varying vec3 vTo, vAir, vThrough; varying float vAhead;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vAt = vec4(0.); vAhead = 0.; vTo = vAir = vThrough = vec3(0.); int j = int(position.z); float row = position.x * ${f(ROWS + FRONT)} - ${f(FRONT)}, ahead = max(-row, 0.) / ${f(FRONT)}, lies = max(row, 0.) * ${f(LIES / ROWS)}, lands = j == 0 ? 6.1 : 4.85, tau = uBlow.z - lies - lands, p = pressed(j, tau); if (uBlow.w < .002) return;
  vec3 from, v; launch(j, tau, vec2(0.), from, v); vec3 at = flown(from, v, vec3(uBlow.x, -${f(G / HEAVY)}, uBlow.y), ${f(HEAVY)}, lands), way = vec3(v.x, 0., v.z); way /= max(length(way), 1e-3);
  float r = (j == 0 ? 7.5 : 6.5) + .30 * lies; at = vec3(at.x, .35, at.z) + (vec3(-uBoat.y, 0., uBoat.x) * position.y + vec3(uBoat.x, 0., uBoat.y) * ahead) * r;
  float k = uShow.y; vec4 world = modelMatrix * vec4(at, 1.); vec3 to = (cameraPosition - world.xyz) / vec3(k, 1., k); float d = length(to); to /= max(d, .5); world.xyz += to * vec3(k, 1., k) * min(1. + .004 * d, 6.);
  gl_Position = projectionMatrix * viewMatrix * world; vAt = vec4(at.xz, position.y, lies); vAhead = ahead; vTo = to; lmAir(-to, d, vAir, vThrough); vThrough *= p * uBlow.w; vAir *= p * uBlow.w;
}`;
const WHITE_FRAGMENT = `${HEAD}
uniform vec4 uBlow; varying vec4 vAt; varying vec3 vTo, vAir, vThrough; varying float vAhead;
void main() {
  float lies = vAt.w, x = vAt.z, gone = lies / ${f(LIES)}; vec4 a = texture2D(uRags, vAt.xy / 31.); vec2 p = vAt.xy + (a.rg - .5) * 11.; vec4 b = texture2D(uRags, mat2(.80, .60, -.60, .80) * p / 9. + vec2(uBlow.z * .035, 0.)); p += (b.gb - .5) * 3.4; vec4 c = texture2D(uRags, mat2(.36, .93, -.93, .36) * p / 4.1 + uBlow.z * vec2(.11, .07));
  float edge = 1. - x * x - vAhead * vAhead, beaten = exp(-lies * .8), lace = .42 * a.r + .36 * b.g + .22 * c.b, wide_ = texture2D(uRags, vAt.xy / 74. + .3).r, foam = smoothstep(.62 + .20 * gone - .10 * beaten, .98 + .10 * gone - .10 * beaten, lace + .55 * edge * mix(.5, .85, beaten) + .35 * (wide_ - .5) - .06) * smoothstep(.05, .75, edge + 1.1 * (a.g - .5) + .5 * (b.r - .5)) * (1. - gone) * (1. - gone); if (foam < .01) discard;
${SKY}
  vec3 light = sun * (.12 + .8 * max(uCinemaKey.y, 0.)) + sky; gl_FragColor = vec4(vec3(.66, .70, .72) * light * RECIPROCAL_PI + vAir, foam * (.42 + .38 * beaten) * mix(1., .35 + 1.3 * texture2D(uRags, mat2(.92, -.39, .39, .92) * (p + (c.rg - .5) * 1.1) / 1.7 + uBlow.z * vec2(-.13, .08)).a, .8) * vThrough.g);
}`;

export class Spray {
  /** parent: a group that stands still; torn: what ragsInTurns() gave, or nothing: then it is made now. */
  constructor(parent, torn = rags()) {
    this.rags = torn;
    const u = (this.uniforms = { ...CINEMA_UNIFORMS, ...cloudVeil.uniforms, uBoat: { value: new Vector4(0, -1, 3.7, 105) }, uBlow: { value: new Vector4() }, uShow: { value: new Vector4(1440, 1, 0, 0) }, uSunny: { value: 1 }, uRags: { value: this.rags } }), jets = JETS.length;
    const ribbon = (many, steps) => { const at = [], index = []; for (let s = 0; s < many; s++) for (let i = 0; i <= steps; i++) for (const y of [-1, 1]) { at.push(i / steps, y, s); if (i < steps && y > 0) { const o = (s * (steps + 1) + i) * 2; index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } } const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setIndex(index); return g; };
    const veil = new InstancedBufferGeometry(); let seed = 77; const dice = () => { seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x6d2b79f5; return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296; };
    veil.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); veil.setIndex([0, 1, 2, 0, 2, 3]); veil.setAttribute('aPuff', new InstancedBufferAttribute(Float32Array.from({ length: PUFFS * 4 }, dice), 4)); veil.instanceCount = PUFFS;
    const made = (name, geometry, vertexShader, fragmentShader, more) => { const m = Object.assign(new Mesh(geometry, new ShaderMaterial({ name, uniforms: u, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: 2, forceSinglePass: true, ...more })), { name, frustumCulled: false, visible: false, matrixAutoUpdate: false }); parent.add(m); return m; };
    this.white = made('encounter-spray-white', ribbon(jets, ROWS + FRONT), WHITE_VERTEX, WHITE_FRAGMENT); this.white.renderOrder = -1;
    this.air = [made('encounter-spray-ropes', ribbon(jets * STRANDS, STEPS), ROPE_VERTEX, ROPE_FRAGMENT), made('encounter-spray-veil', veil, VEIL_VERTEX, VEIL_FRAGMENT)]; this.air[0].renderOrder = 1; this.air[1].renderOrder = 2;
    this.release = this.air.map((m) => toNative(m)); this.matrix = new Matrix4(); this.sun = new Vector3();
  }
  /** at: { x, y, z (the middle of the track on the drawn water, scene), k }; course: [x, z] it steams; speed m/s; half: seconds of the middle; wind: [x, z] m/s towards; seen: 0..1; sunny: 0..1, how much sun comes through the clouds. Null: nothing. */
  update(now) {
    const on = !!now && now.seen > 0.002 && now.t > JETS[3].opens - 0.5 && now.t < JETS[0].shuts + ALOFT + LIES; for (const m of [this.white, ...this.air]) m.visible = on; if (!on) return;
    const { t, x, y, z, k, course, speed, half, wind, seen, sunny = 1, rows } = now, u = this.uniforms;
    u.uBoat.value.set(course[0], course[1], speed, half); u.uBlow.value.set(wind[0], wind[1], t, seen); u.uShow.value.set(rows, k, 0, 0); u.uSunny.value = sunny;
    for (const m of [this.white, ...this.air]) { m.matrix.set(k, 0, 0, x, 0, 1, 0, y, 0, 0, k, z, 0, 0, 0, 1); m.matrixWorldNeedsUpdate = true; }
  }
  dispose() { for (const off of this.release) off(); for (const m of [this.white, ...this.air]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } this.rags.dispose(); }
}
