import { DynamicDrawUsage, Float32BufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, ShaderMaterial } from 'three';
import { CINEMA_GLSL } from '../../cinema-sky.js';
import { CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { LAYER, SEA_UNIFORMS } from '../land/sea-field.js';
import { waterDecl } from '../land/water-shader.js';
import { SKY_UNIFORMS } from '../sky/uniforms.js';

/**
 * What a low pass leaves on the water: under each wing's vortex a lane of torn white that is blown outward, between them
 * a pressed-down trough, and short ripples running away to both sides. Like a ship's wake (land/wake-shader.js) it is
 * LAND's own sea once more with these waves and this foam added, so at its edges it is the sea again.
 *
 * A strip along the way flown: a row every few metres, written once; the newest one goes along with the aircraft.
 */
const ROWS = 128;
const LANES = 8; // x, z, metres along, birth | course x, z, strength, height of the water
const LIFE = 5; // s
const ACROSS = [-1, -0.62, -0.34, -0.12, 0.12, 0.34, 0.62, 1];

const vertexShader = /* glsl */ `
attribute vec2 aCorner; // along 0 or 1, across -1..1
attribute vec4 aA0, aB0, aA1, aB1;
uniform vec2 uBendCenter; uniform float uBendK, uTime, uScale, uSpan;
varying vec4 vWash; // metres along, across to the right, age, strength
varying vec2 vCourse, vAt; varying float vWater;
void main(){
  float h = aCorner.x, age = uTime - mix(aA0.w, aA1.w, h); gl_Position = vec4(2., 2., 2., 1.);
  if (aA1.w <= aA0.w || uTime - aA0.w > ${LIFE.toFixed(1)} || uTime < aA0.w || aB0.z + aB1.z < .02) return;
  vec2 way = normalize(mix(aB0.xy, aB1.xy, h) + 1e-6); float side = aCorner.y * (uSpan * 1.1 + 5. + 5. * max(age, 0.));
  vWash = vec4(mix(aA0.z, aA1.z, h), side, age, mix(aB0.z, aB1.z, h)); vCourse = way; vWater = mix(aB0.w, aB1.w, h);
  vec4 w = modelMatrix * vec4(mix(aA0.x, aA1.x, h) - way.y * side * uScale, vWater + .35, mix(aA0.y, aA1.y, h) + way.x * side * uScale, 1.); vAt = w.xz;
  float d = distance(w.xz, uBendCenter); w.y -= d * d * uBendK; gl_Position = projectionMatrix * viewMatrix * w;
}`;

const fragmentShader = /* glsl */ `
precision highp sampler2DArray;
uniform vec3 uEarthPattern; uniform vec2 uEarthMaterialPhase; uniform float uNight, uSpan;
varying vec4 vWash; varying vec2 vCourse, vAt; varying float vWater;
${CINEMA_GLSL}
${waterDecl('')}
void main(){
  float s = vWash.x, off = abs(vWash.y), age = max(vWash.z, 0.), strong = vWash.w, k = max(1., uEarthPattern.z);
  vec2 at = vAt / k + uEarthMaterialPhase, dx = dFdx(at), dy = dFdy(at), ahead = normalize(vCourse), side = vec2(-ahead.y, ahead.x) * (vWash.y < 0. ? -1. : 1.);
  float pixel = max(length(dx), length(dy)), run = 1. - exp(-.55 * age), lane = uSpan * .40 + 10. * run;
  // Streaks: the air tears the water outward and back.
  vec2 q = vec2(s + .9 * off, off) + .35 * at; vec4 far_ = textureLod(uSeaField, vec3(vec2(s, vWash.y) / 61., ${LAYER.noise}.), 0.);
  vec4 n = textureGrad(uSeaField, vec3(q / vec2(9., 34.), ${LAYER.noise}.), dx / 9., dy / 9.), m = textureGrad(uSeaField, vec3(at / 11., ${LAYER.noise}.), dx / 11., dy / 11.);
  float wide = 1.1 + 2.6 * sqrt(age), e = (off - lane - 2.2 * far_.a) / wide, rise = smoothstep(.0, .05, age), lace = mix(.6, mix(n.b, m.b, .45), 1. - smoothstep(.4, 2.5, pixel));
  float white = exp(-e * e) * exp(-.55 * age) + .5 * exp(-abs(off - .7 * lane) / (2. + 2. * age)) * exp(-1.3 * age), tail = exp(-max(0., off - lane) / (2.5 + 3. * age)) * step(lane, off) * exp(-.9 * age);
  float foam = rise * strong * smoothstep(.10, .80, white * (.30 + 1.25 * lace) + .75 * tail * smoothstep(.45, .85, n.b));
  // The trough between them: smooth, and tilted so that its near side takes the dark of the high sky.
  float t = vWash.y / (uSpan * .30), trough = exp(-t * t) * rise * exp(-.9 * age) * strong;
  vec2 push = side * abs(t) * trough * .34;
  // Ripples run outward ahead of the foam.
  float waves = 2.6, phase = waves * (off - lane - 4.2 * age) + 5. * far_.g + .25 * s, seen = 1. - smoothstep(.25, .8, pixel * waves / 3.14), b = (off - lane - 4.) / 7.;
  push += side * sin(phase) * .16 * exp(-b * b) * rise * exp(-.7 * age) * strong * seen;
  float edge = smoothstep(1., .72, off / (uSpan * 1.1 + 5. + 5. * age)) * smoothstep(${LIFE.toFixed(1)}, ${(LIFE - 1.5).toFixed(1)}, age);
  seaPush = push * edge; seaFoam = .92 * foam * edge; seaCalm = 1. - .75 * trough * edge;
  float weight = clamp(max(max(seaFoam * 6., length(seaPush) * 60.), trough * 4.), 0., 1.) * edge; if (weight < .01) discard;
  seaDx = dx; seaDy = dy;
  gl_FragColor = vec4(landSea(vAt, vWater, at, dx, dy, k, 1e3, 1e3, uNight, 1.), weight);
}`;

export class Wash {
  /** earth: EARTH_UNIFORMS of the terrain, for where its pattern lies */
  constructor(earth) {
    this.data = new Float32Array((ROWS + 1) * LANES);
    this.buffer = new InstancedInterleavedBuffer(this.data, LANES, 1).setUsage(DynamicDrawUsage);
    const g = new InstancedBufferGeometry();
    const corners = [];
    const index = [];
    ACROSS.forEach((a, i) => { corners.push(0, a, 1, a); if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i); });
    g.setAttribute('aCorner', new Float32BufferAttribute(corners, 2));
    g.setAttribute('position', new Float32BufferAttribute(new Float32Array(ACROSS.length * 6), 3)); // three counts vertices by it
    g.setIndex(index);
    [['aA0', 0], ['aB0', 4], ['aA1', LANES], ['aB1', LANES + 4]].forEach(([name, offset]) => g.setAttribute(name, new InterleavedBufferAttribute(this.buffer, 4, offset)));
    g.instanceCount = ROWS;
    this.u = { ...CINEMA_UNIFORMS, ...SKY_UNIFORMS, ...SEA_UNIFORMS, ...shareBendUniforms({}), uEarthPattern: earth.uEarthPattern, uEarthMaterialPhase: earth.uEarthMaterialPhase, uNight: { value: 0 }, uTime: { value: 0 }, uScale: { value: 1 }, uSpan: { value: 14 } };
    this.mesh = new Mesh(g, new ShaderMaterial({ name: 'effects-wash', vertexShader, fragmentShader, uniforms: this.u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: 2 }));
    Object.assign(this.mesh, { name: 'effects-wash', frustumCulled: false, visible: false, renderOrder: -2 });
    this.clear();
  }

  clear() {
    this.data.fill(0);
    for (let i = 0; i <= ROWS; i++) this.data[i * LANES + 3] = -1e6;
    this.head = 0; // the row that goes along with the aircraft
    this.origin = null;
    this.until = -1e6;
  }

  write(row, x, z, along, t, dx, dz, strength, y) {
    for (const i of row === 0 ? [0, ROWS] : [row]) { // the first row again at the end, so that the last one has a next
      const o = i * LANES;
      this.data[o] = x; this.data[o + 1] = z; this.data[o + 2] = along; this.data[o + 3] = t;
      this.data[o + 4] = dx; this.data[o + 5] = dz; this.data[o + 6] = strength; this.data[o + 7] = y;
    }
  }

  /** s: runtime.flightState (or a recorded moment); time: s on the clock of the flight; strength 0..1 of the blow on the water, 0 while there is none. */
  lay(s, time, strength) {
    if (strength <= 0 && this.until < time) return;
    this.origin ??= { x: Math.round(s.pos.x), z: Math.round(s.pos.z) };
    const d = this.data;
    const back = (n) => ((this.head - n + ROWS) % ROWS) * LANES;
    // Wound back: what came later has not happened.
    while (d[back(1) + 3] > time) { d[back(0) + 3] = -1e6; if (this.head === 0) d[ROWS * LANES + 3] = -1e6; this.head = (this.head + ROWS - 1) % ROWS; }
    const x = s.pos.x - this.origin.x;
    const z = s.pos.z - this.origin.z;
    const v = Math.hypot(s.vel.x, s.vel.z) || 1;
    const o = back(1);
    const step = d[o + 3] > -1e5 ? Math.hypot(x - d[o], z - d[o + 1]) / s.k : 0;
    this.write(this.head, x, z, d[o + 2] + step, time, s.vel.x / v, s.vel.z / v, strength, s.ground);
    if (step > (v * LIFE) / (ROWS - 6) || d[o + 3] < -1e5) {
      this.head = (this.head + 1) % ROWS;
      this.write(this.head, x, z, d[o + 2] + step, time, s.vel.x / v, s.vel.z / v, strength, s.ground);
    }
    if (strength > 0) this.until = time + LIFE;
    this.buffer.needsUpdate = true;
  }

  end(time, k, span, night) {
    this.mesh.visible = this.until > time && !!SEA_UNIFORMS.uSeaField.value;
    if (!this.mesh.visible) return;
    this.mesh.position.set(this.origin.x, 0, this.origin.z);
    this.u.uTime.value = time;
    this.u.uScale.value = k;
    this.u.uSpan.value = span;
    this.u.uNight.value = night;
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
