import { CustomBlending, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial } from 'three';
import { smooth } from '../flight/core.js';
import { picture } from '../image/skylight.js';
import { bindOverlayGate, OVERLAY_GATE_GLSL } from '../../overlay-gate.js';
import { makeNoise } from './noise.js';

/**
 * The exhaust stubs of a big piston engine: one short blue lick a cylinder, each beating by itself, that nobody sees by
 * day. Pushed open from idle the engine burns rich for a moment and they stand out long and yellow; shut down hard it pops.
 */
const vertexShader = /* glsl */ `
attribute vec2 aCorner; // across -1..1, along 0..1
attribute vec4 aStub;   // exit, number
uniform float uTime, uPower, uRich;
varying vec2 vUv;
varying vec3 vWorld;
flat varying float vBeat;
uniform mediump sampler3D uNoise;
void main(){
  float beat = textureLod(uNoise, vec3(aStub.w * .37, uTime * 1.9, .2), 0.).g, side = sign(aStub.x);
  float len = (.16 + .30 * uPower + .55 * uRich * beat) * (.55 + .85 * beat), wide = .055 + .035 * uRich;
  // It leaves with the stub, back and outward, and the slipstream lays it along the cowling.
  vec3 at = aStub.xyz + vec3(side * (.24 * aCorner.y - .08 * aCorner.y * aCorner.y), .03 * uRich * aCorner.y, aCorner.y) * vec3(len, len, len);
  mat4 m = viewMatrix * modelMatrix; vec3 p = (m * vec4(at, 1.)).xyz, way = normalize((m * vec4(side * .16, 0., 1., 0.)).xyz);
  p += normalize(cross(way, p) + 1e-5) * aCorner.x * wide * (1. + .8 * aCorner.y);
  vUv = aCorner; vBeat = beat + aStub.w; vWorld = (modelMatrix * vec4(at, 1.)).xyz; gl_Position = projectionMatrix * vec4(p, 1.);
  #ifdef USE_REVERSED_DEPTH_BUFFER
  gl_Position.z = min(gl_Position.z, .96 * gl_Position.w); // the nearest slice of the depth buffer belongs to the cabin: from the seat a lick would lie on the glare shield
  #endif
}`;

const fragmentShader = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise;
uniform float uTime, uPower, uRich, uGain;
varying vec2 vUv;
varying vec3 vWorld;
flat varying float vBeat;
${OVERLAY_GATE_GLSL}
void main(){
  float v = vUv.y, n = textureLod(uNoise, vec3(vUv.x * .22 + vBeat, v * .35 - uTime * 5., vBeat * .3), 0.).r;
  float u = vUv.x + (n - .5) * 1.1 * v, w = mix(.42, .75, smoothstep(0., .25, v)) * sqrt(max(0., 1. - v)); // a tongue: round at the root, drawn out to a point
  float body = exp(-u * u / max(w * w, 1e-3) * 1.6) * smoothstep(1., .75, abs(vUv.x)) * smoothstep(0., .05, v), hot = exp(-u * u * 14.) * exp(-5. * v);
  vec3 blue = mix(vec3(.34, .55, 2.3), vec3(.42, .26, 1.1), v), rich = mix(vec3(3.6, 1.9, .55), vec3(2.2, .55, .06), v);
  float share = clamp(uRich * 1.3 + .22 * smoothstep(.55, .9, v + .5 * n) * uPower, 0., 1.);
  float a = body * mix(.42, .85, share) * smoothstep(v - .25, v + .35, n + .45);
  gl_FragColor = vec4((mix(blue, rich, share) * a + vec3(1.6, 1.4, 1.3) * hot * .7) * uGain, a * .35 * step(.001, uGain)) * ovCloudGate(vWorld);
}`;

export class Stubs {
  /** exits: [x, y, z] of each stub in body metres */
  constructor(exits) {
    const g = new InstancedBufferGeometry();
    g.setAttribute('aCorner', new Float32BufferAttribute([-1, 0, 1, 0, 1, 1, -1, 1], 2));
    g.setAttribute('position', new Float32BufferAttribute(new Float32Array(12), 3)); // three counts vertices by it
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aStub', new InstancedBufferAttribute(Float32Array.from(exits.flatMap((p, i) => [...p, i + 1])), 4));
    g.instanceCount = exits.length;
    this.u = { uNoise: { value: null }, uTime: { value: 0 }, uPower: { value: 0 }, uRich: { value: 0 }, uGain: { value: 1 } };
    bindOverlayGate(this.u);
    this.mesh = new Mesh(g, new ShaderMaterial({ name: 'effects-stubs', vertexShader, fragmentShader, uniforms: this.u, transparent: true, depthWrite: false, side: 2, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }));
    Object.assign(this.mesh, { name: 'effects-stubs', frustumCulled: false, matrixAutoUpdate: false, visible: false, renderOrder: 6 });
    this.mesh.onBeforeRender = (renderer) => { this.u.uNoise.value = makeNoise(renderer); };
    this.power = 0;
  }

  /** s: runtime.flightState; day, gain as in fire.js; step: s on the clock of the flight. */
  update(s, matrix, day, gain, step) {
    const { u } = this;
    const dt = Math.abs(step);
    // Rich for a second after the throttle has moved: open, a long yellow burn; shut, a few pops.
    const moved = dt > 0 ? (s.spool - this.power) / dt : 0;
    this.power = s.spool;
    u.uRich.value = Math.min(1, Math.max(u.uRich.value * Math.exp(-1.6 * dt), Math.min(1, 1.6 * moved), Math.min(0.7, -1.2 * moved)));
    u.uTime.value = s.t % 64;
    u.uPower.value = s.spool;
    const dark = smooth(0.35, -1.2, Math.log10(Math.max(1e-3, day)));
    u.uGain.value = gain * picture.exposure ** -0.65 * (0.03 + 0.97 * dark);
    this.mesh.visible = s.spool > 0.02 && dark > 0.01;
    this.mesh.matrix.copy(matrix);
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
