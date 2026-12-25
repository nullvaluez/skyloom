import { CustomBlending, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import { bindOverlayGate, OVERLAY_GATE_GLSL } from '../../overlay-gate.js';
import { fireGain } from './light.js';
import { Pool } from './pool.js';

/**
 * Small solid things that fly: sparks off a scraping wing, drops, clods, blades of grass. Each is written once, when it
 * breaks loose; the vertex shader throws it, slows it, lets it bounce, and draws it as long as it moves in a fiftieth
 * of a second. The clock is the flight's, so in a rewind they fly home.
 */
export const BIT = { spark: 0, drop: 1, clod: 2, blade: 3, flake: 4, glow: 5, leaf: 6, brush: 7 };
/** Drag a second, share of the weight, share of the speed it keeps in a bounce, s it is blurred over. */
const WAYS = [[0.5, 1, 0.42, 0.02], [0.5, 1, 0, 0.008], [0.12, 1, 0.22, 0.008], [2.4, 0.8, 0, 0.012], [3.2, 0.35, 0, 0.01], [0, 0, 0, 0], [2.6, 0.42, 0, 0.01], [0, 0, 0, 0]];
/** Colour of its stuff; how solid. What has its own light is not solid at all. */
const STUFF = [[1, 1, 1, 0], [1, 1, 1, 0.4], [0.13, 0.095, 0.06, 1], [0.17, 0.2, 0.06, 1], [0.9, 0.93, 1, 0.85], [0.3, 0.13, 0.035, 0], [0.16, 0.12, 0.045, 1], [1.3, 1.1, 4.5, 0]];

const vertexShader = /* glsl */ `
attribute vec2 aCorner; // along -1 or 1, across -1 or 1
attribute vec4 aP, aV, aK; // place, birth | speed, life | half width m, kind, chance, height of the ground there
uniform float uTime, uPx, uFire; uniform vec2 uWind; uniform vec4 uWays[${WAYS.length}], uStuff[${STUFF.length}];
uniform vec3 uSunDir, uSunLight, uSkyLight, uGroundLight;
varying vec2 vUv; varying vec3 vWorld;
flat varying vec4 vLight; flat varying float vRound;
// Metres from where it broke loose.
vec3 fly(float t, vec4 way){
  float g = 9.81 * way.y; vec3 p;
  if (way.x > 0.) { float e = (1. - exp(-way.x * t)) / way.x; p = aV.xyz * e; p.y = way.z > 0. ? aV.y * t - .5 * g * t * t : p.y - g * (t - e) / way.x; p.xz += uWind * (t - e) * step(1., way.x); }
  else p = aV.xyz * t;
  if (way.z > 0.) { // it bounces twice
    float h = aP.y - aK.w, v = sqrt(aV.y * aV.y + 2. * g * max(h, 0.)), hit = (aV.y + v) / g;
    for (int i = 0; i < 2; i++) { if (t < hit) break; v *= way.z; float q = t - hit; p.y = max(0., v * q - .5 * g * q * q) - h; hit += 2. * v / g; }
  }
  return p;
}
void main(){
  float age = uTime - aP.w, life = aV.w; gl_Position = vec4(2., 2., 2., 1.); if (age < 0. || age > life) return;
  int kind = int(aK.y); vec4 way = uWays[kind], stuff = uStuff[kind]; float k0 = length(viewMatrix[1].xyz), share = age / life;
  vec3 metre = vec3(k0, 1., k0), a = fly(age, way), b = fly(max(age - way.w, 0.), way);
  if (way.z <= 0. && way.y > 0. && aP.y + a.y < aK.w) return; // fallen
  vec4 wa = modelMatrix * vec4(aP.xyz + a * metre, 1.), wb = modelMatrix * vec4(aP.xyz + b * metre, 1.); vWorld = wa.xyz;
  vec4 pa = viewMatrix * wa, pb = viewMatrix * wb; if (max(pa.z, pb.z) > -.4) return;
  // A streak from where it was to where it is, never narrower than a pixel but paler then.
  vec2 sa = pa.xy / -pa.z, sb = pb.xy / -pb.z, along = sa - sb; float len = length(along), wide = aK.x * k0 / -pa.z, least = .55 / uPx, w = max(wide, least);
  along = len > 1e-5 ? along / len : vec2(1., 0.);
  // Blades and flakes turn over as they fly.
  bool flat_ = kind == ${BIT.blade} || kind == ${BIT.flake} || kind == ${BIT.leaf}; float turn = flat_ ? abs(cos(age * (9. + 14. * aK.z) + 6.28 * aK.z)) : 1.; if (kind == ${BIT.blade} || kind == ${BIT.brush}) { along = normalize(vec2(cos(age * 7. * (aK.z - .5) + 6.28 * aK.z), sin(age * 7. * (aK.z - .5) + 6.28 * aK.z))); len += 9. * w; }
  vec2 at = (sa + sb) * .5 + along * aCorner.x * (.5 * len + w) + vec2(-along.y, along.x) * aCorner.y * w * (kind == ${BIT.glow} ? .45 : mix(.35, 1., turn));
  gl_Position = projectionMatrix * vec4(at * -pa.z, pa.z, 1.); vUv = aCorner; vRound = w / (.5 * len + w);
  float cover = min(1., wide / least) * smoothstep(1., .75, share); vec3 eye = normalize(wa.xyz - cameraPosition), light;
  if (kind == ${BIT.spark}) { // white hot, then orange, then a dull red
    float heat = (1. - share) * (.75 + .5 * aK.z); light = uFire * vec3(1., .62 * heat, .30 * heat * heat * heat) * (.5 + 9. * heat * heat * heat);
  } else if (kind == ${BIT.glow} || kind == ${BIT.brush}) light = uFire * stuff.rgb * (1. - share);
  else {
    float mu = max(dot(eye, uSunDir), 0.), wet = kind == ${BIT.drop} ? 1. : 0.;
    light = stuff.rgb * (uSunLight * (.12 + .10 * turn + wet * (1.6 * pow(mu, 12.) + .1)) + mix(uGroundLight, uSkyLight, .7) * .9);
  }
  vLight = vec4(light * cover, stuff.a * cover);
}`;

const fragmentShader = /* glsl */ `
varying vec2 vUv; varying vec3 vWorld; flat varying vec4 vLight; flat varying float vRound;
${OVERLAY_GATE_GLSL}
void main(){
  // Round ends whatever its length.
  float x = max(0., abs(vUv.x) - (1. - vRound)) / vRound, r = x * x + vUv.y * vUv.y, a = clamp((1. - r) * 1.6, 0., 1.); if (a <= 0.) discard;
  gl_FragColor = vLight * (vLight.a > 0. ? a : a * a) * ovCloudGate(vWorld);
}`;

export class Bits extends Pool {
  constructor() {
    const vec = () => ({ value: new Vector3() });
    const uniforms = {
      uTime: { value: 0 }, uPx: { value: 1000 }, uFire: { value: 1 }, uWind: { value: new Vector2() }, uWays: { value: WAYS.map((v) => new Vector4(...v)) }, uStuff: { value: STUFF.map((v) => new Vector4(...v)) },
      uSunDir: vec(), uSunLight: vec(), uSkyLight: vec(), uGroundLight: vec(),
    };
    bindOverlayGate(uniforms);
    super({
      name: 'effects-bits', most: 3072, parts: [['aP', 4], ['aV', 4], ['aK', 4]], birth: 3, order: 6,
      material: new ShaderMaterial({ name: 'effects-bits', uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: 2, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }),
    });
  }

  /** x, y, z: scene point; v: m/s; wide: half its width, m; floor: height of the ground there; seed 0..1. */
  add(kind, x, y, z, t, vx, vy, vz, life, wide, floor, seed) {
    const o = this.take(t + life, x, z);
    const d = this.data;
    d[o] = x - this.origin.x; d[o + 1] = y; d[o + 2] = z - this.origin.z; d[o + 3] = t;
    d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = life;
    d[o + 8] = wide; d[o + 9] = kind; d[o + 10] = seed; d[o + 11] = floor;
  }

  /** The leaves of the time of year: how many hang there still, how far they have turned. */
  season(leaf, autumn) {
    const green = leaf > 0.25 ? 1 - autumn : 0;
    this.u.uStuff.value[BIT.leaf].set(0.15 - 0.05 * green + 0.28 * autumn * leaf, 0.10 + 0.06 * green + 0.09 * autumn * leaf, 0.045, 1);
  }

  /** gain: exposure of the buffer drawn into; wind: m/s; light: the uniforms of ropes.js, which have the light of the hour already. */
  end(time, px, gain, wind, light) {
    if (!this.send(time)) return;
    this.u.uPx.value = px;
    this.u.uFire.value = 0.55 * fireGain(gain);
    this.u.uWind.value.set(wind.x, wind.z).multiplyScalar(0.7);
    for (const k of ['uSunDir', 'uSunLight', 'uSkyLight', 'uGroundLight']) this.u[k].value.copy(light[k].value);
  }
}
