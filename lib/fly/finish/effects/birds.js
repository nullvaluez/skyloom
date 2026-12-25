import { CustomBlending, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3 } from 'three';
import { bindOverlayGate, OVERLAY_GATE_GLSL } from '../../overlay-gate.js';
import { clamp } from '../flight/core.js';
import { Pool } from './pool.js';
import { chance } from './spray.js';

/**
 * Flocks that break out ahead of a low flight: gulls off the water, crows and starlings out of woods and fields, pigeons
 * off the roofs. They flee from the way one flies, never across it. A bird is seven stations across its wings, written
 * once; the vertex shader flies it and beats its wings.
 */
const STATIONS = [-1, -0.55, -0.1, 0, 0.1, 0.55, 1];
const LIFE = 24; // s
const SQUARE = 560; // scene units: one flock at most on each, and only once
const ASIDE = [-46, 74, -78, 42]; // m beside the way it is looked for
/** Half span m, beats a second, speed m/s, colour, how dark its wingtips are; how many. */
const KINDS = [
  [0.62, 2.9, 11, [0.62, 0.63, 0.64], 0.9, [16, 38]], // gull
  [0.46, 4.2, 12, [0.022, 0.022, 0.026], 0, [14, 34]], // crow
  [0.19, 10, 16, [0.03, 0.028, 0.03], 0, [70, 130]], // starling
  [0.33, 7.5, 15, [0.17, 0.18, 0.2], 0.4, [20, 48]], // pigeon
];
const [GULL, CROW, STARLING, PIGEON] = [0, 1, 2, 3];
/** By the class of the land (EARTH_SURFACE, stylized-earth.js): which bird, on what share of the squares, how high it sits. */
const HOME = { 1: [STARLING, 0.3, 0.2], 2: [CROW, 0.34, 11], 3: [STARLING, 0.34, 0.2], 5: [GULL, 0.24, 0.2], 7: [PIGEON, 0.16, 9], 8: [GULL, 0.2, 0.3], 9: [CROW, 0.2, 2], 10: [GULL, 0.5, 0.3], 11: [GULL, 0.5, 0.2] };

const vertexShader = /* glsl */ `
attribute vec2 aCorner; // across the wings -1..1, along the body -1 front, 1 back
attribute vec4 aP, aV; attribute vec3 aK; // place, birth | where to x, climb, z, chance | kind, circle rad/s, size
uniform float uTime, uPx; uniform vec4 uKind[${KINDS.length}], uCoat[${KINDS.length}]; // half span, beats, speed, - | colour, dark tips
uniform vec3 uSunDir, uSunLight, uSkyLight, uGroundLight;
varying vec4 vLight; varying vec3 vWorld;
void main(){
  float t = uTime - aP.w; gl_Position = vec4(2., 2., 2., 1.); if (t < 0. || t > ${LIFE.toFixed(1)}) return;
  vec4 kind = uKind[int(aK.x)], coat = uCoat[int(aK.x)]; float k0 = length(viewMatrix[1].xyz), seed = aV.w; vec3 metre = vec3(k0, 1., k0);
  // Up first and hard, then away on a wide circle, each a little on its own.
  float ease = 1. - exp(-t / 1.1), run = kind.z * (.85 + .3 * seed) * (t - 1.1 * ease), bend = .5 * aK.y * max(t - 1., 0.), chord = abs(bend) > 1e-3 ? sin(bend) / bend : 1.;
  mat2 half_ = mat2(cos(bend), sin(bend), -sin(bend), cos(bend)); vec2 ahead = half_ * half_ * aV.xz, go = half_ * aV.xz * run * chord;
  vec3 way = vec3(go.x, aV.y * 2.2 * (1. - exp(-t / 2.2)), go.y) + 1.4 * smoothstep(0., 3., t) * sin(vec3(1.1, 1.7, .9) * t + seed * vec3(40., 71., 13.));
  vec4 w = modelMatrix * vec4(aP.xyz + way * metre, 1.);
  float b = kind.x * aK.z, a = abs(aCorner.x), beat = 6.2832 * kind.y * (.9 + .2 * seed) * t + 40. * seed, hard = mix(1., .72, smoothstep(2., 7., t));
  float inner = .12 + .85 * hard * sin(beat), outer = 1.05 * hard * sin(beat - .9) - .1, x = min(a, .55), y = max(a - .55, 0.);
  // Body, wing root, wrist, tip: how long each is, and how far it is swept back.
  float long_ = a < .05 ? .44 : a < .2 ? .13 : a < .7 ? .125 : .02, back = a < .05 ? 0. : a < .2 ? -.02 : a < .7 ? -.10 : .14;
  vec3 p = vec3(sign(aCorner.x) * (x * cos(inner) + y * cos(outer)), x * sin(inner) + y * sin(outer), back + aCorner.y * long_) * b, fore = normalize(vec3(ahead.x, .25 * exp(-t), ahead.y)), right = normalize(cross(fore, vec3(0., 1., 0.)));
  w.xyz += (right * p.x + cross(right, fore) * p.y - fore * p.z) * metre; vWorld = w.xyz;
  float dist = distance(w.xyz, cameraPosition), seen = smoothstep(.7, 2.2, b * k0 * uPx / dist) * smoothstep(0., .25, t) * (1. - smoothstep(${(LIFE - 4).toFixed(1)}, ${LIFE.toFixed(1)}, t)); if (seen < .02) return;
  float lean = a < .7 ? inner : outer; vec3 n = normalize(vec3(-sign(aCorner.x) * sin(lean), cos(lean), 0.)), up = right * n.x + cross(right, fore) * n.y; float face = dot(up, normalize(cameraPosition - w.xyz)) < 0. ? -1. : 1.;
  up *= face; vec3 colour = coat.rgb * mix(1., .06, coat.a * smoothstep(.7, 1., a)) * (face < 0. ? .9 : 1.);
  vLight = vec4(colour * (uSunLight * .3183 * max(dot(up, uSunDir), 0.) + uSunLight * .06 * max(-dot(up, uSunDir), 0.) + mix(uGroundLight, uSkyLight, .5 + .5 * up.y)), 1.) * seen;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const fragmentShader = /* glsl */ `
varying vec4 vLight; varying vec3 vWorld;
${OVERLAY_GATE_GLSL}
void main(){ gl_FragColor = vLight * ovCloudGate(vWorld); }`;

export class Birds extends Pool {
  constructor() {
    const vec = () => ({ value: new Vector3() });
    const uniforms = {
      uTime: { value: 0 }, uPx: { value: 1000 }, uSunDir: vec(), uSunLight: vec(), uSkyLight: vec(), uGroundLight: vec(),
      uKind: { value: KINDS.map(([half, beats, speed]) => [half, beats, speed, 0]).flat() }, uCoat: { value: KINDS.map(([, , , coat, tips]) => [...coat, tips]).flat() },
    };
    bindOverlayGate(uniforms);
    super({
      name: 'effects-birds', most: 640, parts: [['aP', 4], ['aV', 4], ['aK', 3]], birth: 3, order: 4,
      corners: STATIONS.flatMap((s) => [s, -1, s, 1]), index: STATIONS.slice(1).flatMap((_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]),
      material: new ShaderMaterial({ name: 'effects-birds', uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: 2, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }),
    });
  }
  clear() {
    super.clear();
    this.seen = new Set();
    this.looks = 0;
  }

  /** One look ahead a frame, a little to the left or to the right in turn. runtime: landAt, waterAt, engine; night 0..1. */
  watch(s, runtime, time, night) {
    if (s.agl > 95 || night > 0.6 || !runtime.landAt) return;
    const v = Math.hypot(s.vel.x, s.vel.z);
    if (v < 25 || s.grounded) return;
    const fx = s.vel.x / v;
    const fz = s.vel.z / v;
    const ahead = clamp(1.35 * v, 60, 330) * s.k;
    const aside = ASIDE[this.looks++ % ASIDE.length];
    const x = s.pos.x + fx * ahead - fz * aside * s.k;
    const z = s.pos.z + fz * ahead + fx * aside * s.k;
    const square = Math.floor(x / SQUARE) * 73856093 ^ Math.floor(z / SQUARE) * 19349663;
    if (this.seen.has(square)) return;
    const home = HOME[runtime.waterAt?.(x, z) ? 8 : runtime.landAt(x, z)];
    if (!home) return;
    if (this.seen.size > 4000) this.seen.clear();
    this.seen.add(square);
    if (chance(square % 9973, 71) < home[1]) this.rise(home, x, z, { fx, fz, aside, k: s.k, y: this.height(runtime.engine, x, z) ?? s.ground }, time, square % 9973);
  }
  height(engine, x, z) {
    const geo = engine?.worldToGeo?.({ x, y: 0, z });
    return geo && engine.getElevationAt(geo.x, geo.y);
  }

  rise([kind, , sits], x, z, { fx, fz, aside, k, y }, time, seed) {
    const [, , , , , [few, many]] = KINDS[kind];
    const count = Math.round(few + (many - few) * chance(seed, 72));
    const wide = 5 + 2.2 * Math.sqrt(count) * (kind === STARLING ? 0.8 : 1.5);
    const circle = (chance(seed, 73) - 0.5) * 0.24;
    const d = this.data;
    for (let i = 0; i < count; i++) {
      const r = (q) => chance(seed + i * 7, q);
      const px = (r(1) - 0.5) * 2 * wide;
      const pz = (r(2) - 0.5) * 2 * wide;
      // Away from the way that is flown, and along with it.
      const off = Math.sign(aside) * (0.5 + 0.9 * r(3));
      const along = 0.25 + 0.8 * r(4);
      const n = Math.hypot(off, along);
      const late = 0.05 + 0.9 * Math.min(1, Math.hypot(px, pz) / wide) * (0.5 + 0.7 * r(5)); // the fright runs through the flock
      const o = this.take(time + late + LIFE, x, z);
      d[o] = x + px * k - this.origin.x; d[o + 1] = y + sits * (0.6 + 0.5 * r(6)); d[o + 2] = z + pz * k - this.origin.z; d[o + 3] = time + late;
      d[o + 4] = (fx * along - fz * off) / n; d[o + 5] = 2.2 + 4.2 * r(7); d[o + 6] = (fz * along + fx * off) / n; d[o + 7] = r(8);
      d[o + 8] = kind; d[o + 9] = circle; d[o + 10] = 0.85 + 0.3 * r(9);
    }
  }

  end(time, px, light) {
    if (!this.send(time)) return;
    this.u.uPx.value = px;
    for (const n of ['uSunDir', 'uSunLight', 'uSkyLight', 'uGroundLight']) this.u[n].value.copy(light[n].value);
  }
}
