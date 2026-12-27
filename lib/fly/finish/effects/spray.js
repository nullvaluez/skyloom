import { CustomBlending, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, Vector3 } from 'three';
import { bindOverlayGate, OVERLAY_GATE_GLSL } from '../../overlay-gate.js';
import { FINISH_LANDING_ON } from '../../finish-line.js';
import { smooth } from '../flight/core.js';
import { fireGain } from './light.js';
import { Pool } from './pool.js';

/**
 * What a low pass tears off the ground: mist over water, sand over a desert, powder over snow. Under each wing's vortex
 * a low hard fringe is blown out sideways, and out of it a soft wall rises, leans over and thins. A puff is written once,
 * at the moment it leaves the surface; the vertex shader flies it, slows it and lets it settle. The clock is the
 * flight's, so in a rewind the water falls back.
 *
 * A puff has no picture of its own. It is a window into one field of billows that hangs in the air of the place: where
 * puffs overlap they show the same billow, and a thousand of them read as one cloud.
 */
/** What it is made of; the index of its tint. Smoke is that of tyres, dust that of a field, stone that of a wall; flame burns out to soot. */
export const GROUND = { water: 0, sand: 1, snow: 2, smoke: 3, dust: 4, stone: 5, soot: 6, flame: 7 };
export const TINT = [[1, 1, 1], [0.88, 0.55, 0.28], [1, 1.02, 1.06], [0.8, 0.84, 0.92], [0.56, 0.45, 0.31], [0.74, 0.7, 0.64], [0.07, 0.065, 0.06], [0.1, 0.09, 0.08]];

const vertexShader = /* glsl */ `
attribute vec2 aCorner, aS;
attribute vec4 aP, aV, aK; // place, birth | speed, life | size, growth, how fine its billows are, kind; aS: strength, manner: 0 mist, 1 hard water, 2 aloft with no ground below; what stands behind its comma is how deep it lies in the shade of the rest
uniform float uTime, uPx;
uniform vec2 uWind;
varying vec2 vUv;
varying vec3 vWorld, vField; // vField: the place in the field of billows, m
flat varying vec4 vPuff; // share of its life, radius m, optical depth through its middle, kind
flat varying vec4 vHow; // fringe, height of the ground it came from, how fine its billows are, level of detail
flat varying float vShade;
flat varying vec3 vEyeward, vRight, vUp;
void main(){
  float age = uTime - aP.w, life = aV.w, fringe = floor(aS.y) == 1. ? 1. : 0.; bool aloft = aS.y >= 2.; vShade = fract(aS.y); gl_Position = vec4(2., 2., 2., 1.);
  if (age < 0. || age > life) return;
  float k0 = length(viewMatrix[1].xyz), slow = mix(1.5, 2.6, fringe), share = age / life;
  vec3 metre = vec3(k0, 1., k0), way = aV.xyz * (1. - exp(-slow * age)) / slow;
  if (!aloft) way.y = max(way.y - mix(.10, 1.6, fringe) * age * age, 0.);
  float r = aK.x + aK.y * (1. - exp(-1.2 * age));
  // Torn off, it goes with the air of the aircraft; then the wind has it, the more the higher it stands.
  vec2 gone = uWind * (age - (1. - exp(-slow * age)) / slow) * (aloft || aK.w == 3. ? 1. : smoothstep(-1., 5., way.y)); // smoke weighs nothing
  way.xz += gone;
  vec3 rel = aP.xyz + way * metre + vec3(0., aloft ? 0. : r * .55, 0.); vec4 w = modelMatrix * vec4(rel, 1.);
  vec3 view = (w.xyz - cameraPosition) / metre; float dist = length(view);
  vec3 f = view / max(dist, .01), right = normalize(cross(f, vec3(0., 1., 0.))), up = cross(right, f);
  vec2 c = aCorner; vec3 off = (right * c.x + up * c.y) * r;
  // The fringe is drawn out along its own flight.
  vec3 draw = aV.xyz - f * dot(aV.xyz, f); if (fringe > .5 && length(draw) > .5) { draw = normalize(draw); off = (draw * c.y * 2.3 + normalize(cross(f, draw)) * c.x) * r; }
  w.xyz += off * metre;
  vUv = c; vWorld = w.xyz; vEyeward = -f; vRight = right; vUp = up;
  // The field drifts up slowly and is carried a little along with each puff, so that it boils.
  vField = (rel + off * metre) / metre - way * .55 - vec3(gone.x, 0., gone.y) * .45 - vec3(0., .4 * age, 0.);
  // What passes the lens does not hide the way.
  float seen = smoothstep(r * .4 + 2. / aK.z, r * 1.6 + 14. / aK.z, dist) * smoothstep(0., mix(.09, .02, fringe), age) * (1. - smoothstep(.30, 1., share)) * aS.x;
  vPuff = vec4(share, r, seen * (aloft ? 4. : mix(1.25, 3.0, fringe)) * pow(aK.x / r, mix(.60, .5, fringe)), aK.w);
  vHow = vec4(fringe, aloft ? -1e5 : aP.y - .05, aK.z, log2(max(dist * 64. / uPx, 1e-4)));
  if (seen > .004) gl_Position = projectionMatrix * viewMatrix * w;
}`;

const fragmentShader = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec3 uSunDir, uSunLight, uSkyLight, uGroundLight, uTint[${TINT.length}];
uniform vec2 uWind; uniform float uFire;
varying vec2 vUv;
varying vec3 vWorld, vField;
flat varying vec4 vPuff, vHow;
flat varying float vShade;
flat varying vec3 vEyeward, vRight, vUp;
${OVERLAY_GATE_GLSL}
float hg(float mu, float g){ return (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5); }
// The field stands askew, so that no way flown over it meets the same billows twice.
const mat3 ASKEW = mat3(0., .8, .6, -.8, .36, -.48, -.6, -.48, .64);
vec4 look(vec3 p, float f){ return textureLod(uNoise, ASKEW * p * f, max(0., vHow.w + log2(f))); }
void main(){
  float r2 = dot(vUv, vUv), above = vWorld.y - vHow.y; if (r2 > 1. || above < 0.) discard;
  float ball = 1. - r2, share = vPuff.x, form, thick, toward; bool hard = vHow.x > .5; vec3 grain;
  // The wind draws everything out along itself.
  vec2 lee = uWind / max(length(uWind), .1); vec3 p = vField; p.xz -= lee * dot(p.xz, lee) * .5 * min(length(uWind) / 9., 1.);
  if (hard) { // water torn off in one piece: streaks that stand up from the surface
    vec3 s = vec3(p.x, p.y * .22, p.z); vec4 a = look(p, .075), b = look(s + (a.bab - .5) * 3., .30);
    form = a.g * .30 + b.g * .46 + look(s + (b.bab - .5) * .8, .85).g * .24; grain = a.gba + b.rab - 1.; toward = 0.;
    // Torn from the first moment, and more and more: what is left of the disc is only where it is thickest.
    thick = smoothstep(0., 1.1, ball * .75 + (form - .48) * 4.6 - .10 - .75 * share) * smoothstep(0., .6, ball) * smoothstep(0., .4, above);
  } else { // mist: soft masses, and only their edges are torn; with age it comes apart into wisps
    float f = vHow.z; vec4 a = look(p, .030 * f), c = look(p + (a.bab - .5) * 7. / f, .078 * f);
    vec3 s = p + (c.bab - .5) * 4. / f; s.y *= f > 1.2 ? 1. : .55; vec4 b = look(s, .19 * f); // the fine of the mist is drawn upward
    float mass = a.b * .55 + c.a * .45, smoke = vPuff.w == 3. ? smoothstep(.10, .55, share) : 0., aloft = vHow.y < -1e4 ? 1. : 0., torn = mix(.40, .55, share) + .07 * smoke + .05 * aloft; grain = c.gba + a.rab - 1.;
    form = mass + (b.g - .42) * .46 + (b.r - .40) * .20; toward = look(p + (a.bab - .5) * 7. / f + uSunDir * 3.2 / f, .078 * f).a - c.a;
    float t = clamp((form - torn + .16) / .46, 0., 1.); thick = ball * ball * (t * t * mix(1.15, .8, share) + mix(.04, .01, aloft)) * mix(1., .30, smoothstep(1.5, 9., above)) * smoothstep(0., 1.2 / f, above);
    // Mist and dust lie thickest on the ground; warm smoke leaves it, and one sees through under it.
    thick *= mix(1. + 1.3 * exp(-.8 * above), smoothstep(0., 1.5, above + 2.2 * (form - .5) - 1.7 * share), smoke);
  }
  float alpha = 1. - exp(-vPuff.z * thick); if (alpha < .004) discard;
  // Its light: the sun goes in from its side, the lower part lies in the shade of the rest. Which side of a billow this is says the field, the same for every puff that shows it.
  vec3 m = normalize((vRight * vUv.x + vUp * vUv.y + vEyeward * sqrt(ball)) * (hard ? 1. : .6) + grain * 1.3);
  float mu = dot(-vEyeward, uSunDir), lit = clamp(.5 + .5 * dot(m, uSunDir) - 1.6 * toward, 0., 1.), high = smoothstep(0., hard ? 1.2 : 3.2, above), phase = min(.45 * hg(mu, .72) + .55 * hg(mu, .1), 7.);
  float open_ = mix(.40, 1., high) * mix(hard ? .55 : .78, 1.10, smoothstep(.30, .75, form));
  int stuff = int(vPuff.w); vec3 dome = mix(uGroundLight, uSkyLight, .55 + .45 * m.y); float shade = vShade;
${FINISH_LANDING_ON ? `  // Smoke of tyres is white: the light goes round in it, so its shaded side has the sun's too and not the blue of the sky alone.
  if (stuff == ${GROUND.smoke}) { dome = mix(vec3(dot(dome, vec3(.2126, .7152, .0722))), dome, .35); shade *= .55; }` : ''}
  vec3 light = uSunLight * open_ * (1. - shade) * (.075 * phase + .150 * mix(.20, 1., lit * lit)) + dome * mix(.40, .80, open_);
  // Powder hangs over snow, which lights it from below as brightly as the sky does from above: it is as white as the field.
  if (stuff == ${GROUND.snow}) light = (uSunLight * .27 * max(uSunDir.y, .1) + uSkyLight * .85) * mix(.82, 1.22, clamp(lit * open_, 0., 1.));
  light *= uTint[stuff];
  // White where it is thick and new, then orange, then only its edges glow and the rest is soot.
  if (stuff == ${GROUND.flame}) { float heat = clamp(1.10 - 1.7 * share + 2.2 * (form - .5) + .3 * ball, 0., 1.2); light += uFire * vec3(1., .46 * heat, .14 * heat * heat * heat) * heat * heat * 4.5; }
  gl_FragColor = vec4(light, 1.) * alpha * ovCloudGate(vWorld);
}`;

/** A number 0..1 for the n-th puff, always the same: a film shows the water the flight tore up. */
export const chance = (n, i) => { const x = Math.sin(n * 12.9898 + i * 78.233) * 43758.5453; return x - Math.floor(x); };
/** The same without steps, along a way. */
export const roam = (x, i) => { const n = Math.floor(x); const u = smooth(0, 1, x - n); return chance(n, i) * (1 - u) + chance(n + 1, i) * u; };

export class Spray extends Pool {
  constructor() {
    const vec = () => ({ value: new Vector3() });
    const uniforms = {
      uTime: { value: 0 }, uPx: { value: 1000 }, uWind: { value: new Vector2() }, uFire: { value: 1 }, uNoise: { value: null }, uSunDir: { value: new Vector3(0, 1, 0) }, uSunLight: vec(), uSkyLight: vec(), uGroundLight: vec(),
      uTint: { value: TINT.map((c) => new Vector3(...c)) },
    };
    bindOverlayGate(uniforms);
    super({
      name: 'effects-spray', most: 2048, parts: [['aP', 4], ['aV', 4], ['aK', 4], ['aS', 2]], birth: 3, order: 5,
      material: new ShaderMaterial({ name: 'effects-spray', uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }),
    });
  }

  clear() {
    super.clear();
    this.count = 0; // puffs so far, for their chance
    this.gone = 0; // metres since the last one
    this.run = 0; // metres flown over the water
    this.last = null;
    this.blow = 0;
  }

  /** kind: GROUND; manner: 0 mist, 1 water torn off in one piece, 2 aloft; fine: grain, 1 for a wall of mist, 3 for the smoke of a tyre. */
  puff(x, y, z, t, vx, vy, vz, life, size, growth, kind, strength, manner, fine = 1) {
    const o = this.take(t + life, x, z);
    const d = this.data;
    d[o] = x - this.origin.x; d[o + 1] = y; d[o + 2] = z - this.origin.z; d[o + 3] = t;
    d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = life;
    d[o + 8] = size; d[o + 9] = growth; d[o + 10] = fine; d[o + 11] = kind;
    d[o + 12] = strength; d[o + 13] = manner;
    this.count++;
  }

  /**
   * One step of the flight; afterwards `blow` says how hard the air struck the ground, 0..1. s: runtime.flightState (or a recorded moment); aero: airframe.js; time: s on the clock of
   * the shared buffer; kind: GROUND of what lies below, null for nothing that flies up; bare(x, z): whether anything loose lies there, for sand and dust.
   */
  tear(s, aero, time, kind, bare = null) {
    const was = this.last;
    this.blow = 0;
    this.last = { x: s.pos.x, y: s.pos.y, z: s.pos.z, t: time };
    if (kind === null || !was || time <= was.t) return;
    const big = Math.sqrt(aero.span / 14);
    const strength = smooth(18 * big, 3 * big, s.agl) * smooth(45, 150, s.tas) * (0.8 + 0.3 * s.reheat) * (kind === GROUND.water ? 1 : kind === GROUND.dust ? 0.4 : 0.8);
    if (strength < 0.03) return;
    this.blow = Math.min(1, strength);
    const dx = (s.pos.x - was.x) / s.k;
    const dz = (s.pos.z - was.z) / s.k;
    const step = Math.hypot(dx, dz);
    if (step > 60) return;
    const fx = dx / Math.max(step, 1e-3);
    const fz = dz / Math.max(step, 1e-3);
    this.gone += step;
    this.run += step;
    const gap = 0.62 * big;
    while (this.gone > gap) {
      this.gone -= gap;
      const back = this.gone / Math.max(step, 1e-3); // share of this step it was born before its end
      const n = this.count;
      const r = (i) => chance(n, i);
      const side = n % 2 ? 1 : -1;
      const fringe = n % 4 > 1 ? 1 : 0;
      // It strikes in gusts: here the water is torn up high, a few metres on it only smokes, and never the same on both sides.
      const run = (this.run - this.gone) / big + 500 * side;
      const gust = 0.22 + 1.45 * roam(run / 27, 21) ** 2 * (0.45 + 1.1 * roam(run / 7.3, 22));
      const out = side * aero.span * (0.30 + 0.16 * r(1) + 0.12 * roam(run / 19, 23));
      const x = s.pos.x - dx * back * s.k + (-fz * out - fx * aero.length * (fringe ? 0.15 : 0.3)) * s.k;
      const z = s.pos.z - dz * back * s.k + (fx * out - fz * aero.length * (fringe ? 0.15 : 0.3)) * s.k;
      if (bare && (kind === GROUND.sand || kind === GROUND.dust) && !bare(x, z)) { this.count++; continue; } // the next one is still another one
      // Out along the water first, then up and over; the air follows the aircraft for a while.
      const up = (fringe ? 3 + 5 * r(4) : 2.6 + 11 * r(4) * r(1) * gust + 3 * gust) * (0.6 + 0.5 * strength);
      const wide = side * (fringe ? 8 + 14 * r(5) : 2 + 6 * r(5) + 7 * roam(run / 14, 24));
      const along = s.tas * (fringe ? 0.05 + 0.05 * r(6) : 0.03 + 0.07 * r(6));
      this.puff(x, s.ground, z, time - (time - was.t) * back, fx * along - fz * wide, up, fz * along + fx * wide,
        fringe ? 0.7 + 0.7 * r(7) : 1.7 + 2.6 * r(7) * (0.5 + 0.6 * gust), (fringe ? 0.9 : 2.0) * big * (0.75 + 0.5 * r(8)), (fringe ? 1.6 : 6.2) * big * (0.5 + 0.8 * r(2)) * (0.5 + 0.5 * Math.min(1.2, gust)), kind, strength * (fringe ? 0.3 + 0.5 * gust : 0.3 + 0.95 * gust), fringe);
    }
  }

  /** px: pixels a scene unit at distance 1; gain: exposure of the buffer drawn into; wind: m/s; light: the uniforms of ropes.js, which have the light of the hour already. */
  end(time, px, gain, wind, light) {
    if (!this.send(time)) return;
    this.u.uFire.value = fireGain(gain);
    this.u.uPx.value = px;
    this.u.uWind.value.set(wind.x, wind.z).multiplyScalar(0.7); // down here the ground holds it back
    for (const k of ['uSunDir', 'uSunLight', 'uSkyLight', 'uGroundLight']) this.u[k].value.copy(light[k].value);
  }

  /** The surface under the aircraft, as far as anybody knows. */
  static ground(s, runtime, dry) {
    if (s.agl > 120) return null;
    if (s.overWater) return GROUND.water;
    const land = runtime.landAt?.(s.pos.x, s.pos.z) ?? 0; // EARTH_SURFACE, stylized-earth.js
    if (land === 6 || s.ground > (runtime.season?.snowLineM ?? Infinity)) return GROUND.snow;
    if (land === 5 || land === 11 || dry < 0.5) return GROUND.sand;
    // Fields and bare earth, unless it has rained or freezes.
    return [3, 9, 14].includes(land) && (runtime.sky?.wetness ?? 0) < 0.15 && (runtime.season?.tempC ?? 15) > 6 ? GROUND.dust : null;
  }
}
