import { AddEquation, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, Vector4 } from 'three';
import { Quad } from '../image/quad.js';

const IN_S = 0.45; // it closes
const LEAST_S = 0.35; // and stays at least so long
const MOST_S = 3; // at most so long, until the land over there stands
const OUT_S = 1.1; // and one comes out of it

const FRAG = /* glsl */ `
uniform vec4 uRush; // time, how dense, width over height, one over the exposure of the picture
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 p = (vUv * 2. - 1.) * vec2(uRush.z, 1.); float r = length(p), a = atan(p.y, p.x) * .15915494; vec3 c = vec3(0.);
  for (int i = 0; i < 9; i++) { // nine shells of snow: every flake a streak away from where one flies to, wider and longer the nearer it is
    float n = 34. + 41. * float(i), k = a * n + float(i) * .37, h = hash(vec2(floor(k), float(i))), h2 = fract(h * 57.31), t = fract(uRush.x * (.55 + .75 * h) + h * 7.3);
    float len = .012 + .30 * t * t * (.5 + h2), wide = .0016 + .0085 * t * t * (.35 + h2), along = (r - .02 - uRush.z * 1.12 * pow(t, 2.6)) / len, side = abs(fract(k) - .5 + (h2 - .5) * .5) * r / (n * .15915494);
    c += mix(vec3(1., .60, .20), vec3(1., .90, .66), h) * smoothstep(-1., 0., along) * (1. - smoothstep(0., .10 + wide / len, along)) * (1. - smoothstep(wide * .25, wide * 1.3, side)) * smoothstep(0., .08, t) * (.35 + 1.7 * t) * (.45 + .9 * h2);
  }
  vec3 mist = vec3(1., .84, .54) * exp(-r * r * 2.2) + vec3(.62, .31, .07) * exp(-r * .62) + vec3(.060, .026, .006);
  float veil = smoothstep(0., 1., uRush.y * 1.7 - .7 + .35 * exp(-r * r));
  oColor = vec4((c * uRush.y + mist * veil) * uRush.w, veil * .985);
}`;

/** A rush of golden snow past the eye, over the finished picture, for the second in which one jumps. */
export class Rush {
  constructor() {
    this.u = { uRush: { value: new Vector4(0, 0, 16 / 9, 1) } };
    this.quad = new Quad('sleigh-rush', FRAG, this.u, { transparent: true, premultipliedAlpha: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
    this.phase = null; // 'in' 'hold' 'out'
    this.t = 0;
    this.stage = { name: 'sleigh-rush', order: 870, run: ({ gl, target }) => { if (this.on) { const clear = gl.autoClear; gl.autoClear = false; this.quad.render(gl, target); gl.autoClear = clear; } } };
  }

  get on() { return this.phase !== null; }
  /** then: what is done behind it. ready(): does the land over there stand? */
  start(then, ready) { if (!this.on) Object.assign(this, { phase: 'in', t: 0, then, ready }); }

  frame(dt, aspect, shut) {
    if (!this.on) return;
    this.t += dt;
    let dense = 1;
    if (this.phase === 'in') {
      dense = Math.min(1, this.t / IN_S);
      if (this.t >= IN_S) { this.phase = 'hold'; this.t = 0; this.then(); }
    } else if (this.phase === 'hold') {
      if ((this.t > LEAST_S && this.ready()) || this.t > MOST_S) { this.phase = 'out'; this.t = 0; }
    } else {
      dense = Math.max(0, 1 - this.t / OUT_S);
      if (this.t >= OUT_S) this.phase = null;
    }
    const v = this.u.uRush.value;
    v.set((v.x + dt * 1.1) % 1000, dense, aspect, shut);
  }
  dispose() { this.quad.dispose(); }
}
