import { BufferGeometry, CustomBlending, Float32BufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, Vector3 } from 'three';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { smooth } from '../flight/core.js';
import { makeNoise } from './noise.js';
import { TINT } from './spray.js';

/**
 * Where the shock front of a supersonic aircraft strikes the ground. The Mach cone cuts a level plane in a hyperbola, and
 * that line runs along under the aircraft: a band of water a few metres wide is struck rough and white, a torn veil hangs
 * behind it, and sand and powder snow do the same. One small grid; the vertex shader lays it along the curve.
 */
const ACROSS = 48;
const BACK = 6;
const LONG = 42; // m the veil hangs behind the front

const vertexShader = /* glsl */ `
attribute vec2 aCorner; // across -1..1, from the front backward 0..1
uniform vec3 uAt; uniform vec2 uCourse, uBendCenter; uniform float uBendK, uHeight, uCot, uScale, uWide;
varying vec3 vAt; // m behind the front, m aside, how far out 0..1
void main(){
  float y = aCorner.x * abs(aCorner.x) * uWide, behind = aCorner.y * aCorner.y * ${LONG.toFixed(1)} - 5., back = sqrt(uHeight * uHeight + y * y) * uCot + behind;
  vec2 way = -uCourse * back + vec2(-uCourse.y, uCourse.x) * y; vAt = vec3(behind, y, abs(aCorner.x));
  vec4 w = modelMatrix * vec4(uAt.x + way.x * uScale, uAt.y + .25, uAt.z + way.y * uScale, 1.);
  float d = distance(w.xz, uBendCenter); w.y -= d * d * uBendK; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const fragmentShader = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise; uniform vec3 uSunDir, uSunLight, uSkyLight, uTint; uniform float uStrong, uTime;
varying vec3 vAt;
void main(){
  // The water below runs by at the speed of sound: a pattern that lay on it would only flicker. What one sees belongs to
  // the front and boils in place, drawn out along the way.
  float x = vAt.x, y = vAt.y, t = uTime, l = log2(max(60. * max(fwidth(y), .15 * fwidth(x)), 1.));
  vec4 a = textureLod(uNoise, vec3(y * .017 + x * .004, x * .021 - t * .30, .3 + t * .11), 0.), b = textureLod(uNoise, vec3(y * .110, x * .060 + t * .55, .7 - t * .13), max(l - 3., 0.));
  vec4 c = textureLod(uNoise, vec3(y * .42 + b.b * .25, x * .17 + t * 1.3, .1 + t * .2), max(l - 1., 0.)), e = textureLod(uNoise, vec3(y * .95 + c.a * .2, x * .42 + t * 2.1, .6 + t * .3), l);
  // It strikes along a ragged line, hard here and lightly there; the water it has roughened and whitened falls apart into specks behind it.
  float q = x + (a.b - .5) * 8. + (b.a - .5) * 3. + (c.b - .5) * 1.4, wide = 2.6 + 6. * smoothstep(.35, .70, a.a), foam = c.g * .55 + e.g * .45;
  float hit = smoothstep(-1.1, .5, q) * exp(-max(q, 0.) / wide) * mix(.55, 1., smoothstep(.36, .56, a.b + .5 * (b.b - .5)));
  float white = smoothstep(0., .16, foam - mix(.62, .35, hit)) * smoothstep(0., .12, hit) * mix(.40, 1., hit);
  float veil = smoothstep(0., 2.5, q) * (.42 * exp(-max(q, 0.) / 7.) * smoothstep(.49, .63, foam * .7 + b.g * .3) + .16 * exp(-max(q, 0.) / 15.) * smoothstep(.50, .64, e.g * .5 + b.g * .5)) * (1. - smoothstep(20., 34., x));
  float o = clamp(uStrong * (1. - vAt.z * vAt.z) * (.8 * white + veil), 0., .9); if (o < .004) discard;
  gl_FragColor = vec4(uTint * (uSunLight * .24 * (.35 + .65 * max(uSunDir.y, 0.)) + uSkyLight * .9), 1.) * o;
}`;

export class Front {
  constructor() {
    const corners = [];
    const index = [];
    for (let j = 0; j <= BACK; j++) for (let i = 0; i <= ACROSS; i++) {
      corners.push((2 * i) / ACROSS - 1, j / BACK);
      if (i && j) { const q = j * (ACROSS + 1) + i; index.push(q, q - 1, q - ACROSS - 1, q - 1, q - ACROSS - 2, q - ACROSS - 1); }
    }
    const g = new BufferGeometry();
    g.setAttribute('aCorner', new Float32BufferAttribute(corners, 2));
    g.setAttribute('position', new Float32BufferAttribute(new Float32Array(corners.length * 1.5), 3)); // three counts vertices by it
    g.setIndex(index);
    const vec = () => ({ value: new Vector3() });
    this.u = { ...shareBendUniforms({}), uNoise: { value: null }, uAt: vec(), uCourse: { value: new Vector2(0, -1) }, uHeight: { value: 0 }, uCot: { value: 0 }, uScale: { value: 1 }, uWide: { value: 0 }, uStrong: { value: 0 }, uTime: { value: 0 }, uSunDir: vec(), uSunLight: vec(), uSkyLight: vec(), uTint: vec() };
    this.mesh = Object.assign(new Mesh(g, new ShaderMaterial({ name: 'effects-front', uniforms: this.u, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: 2, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor })), { name: 'effects-front', frustumCulled: false, visible: false, renderOrder: 3 });
    this.mesh.onBeforeRender = (renderer) => { this.u.uNoise.value = makeNoise(renderer); };
  }

  /** kind: GROUND of what lies below, null for nothing that flies up; nose: m it is ahead of the aircraft's middle; light: the uniforms of ropes.js. */
  update(s, kind, nose, light) {
    const strong = kind === null ? 0 : smooth(1, 1.02, s.mach) * smooth(110, 14, s.agl);
    this.mesh.visible = strong > 0.02;
    if (!this.mesh.visible) return;
    const { u } = this;
    const v = Math.hypot(s.vel.x, s.vel.z) || 1;
    u.uCourse.value.set(s.vel.x / v, s.vel.z / v);
    u.uAt.value.set(s.pos.x + (s.vel.x / v) * nose * s.k, s.ground, s.pos.z + (s.vel.z / v) * nose * s.k);
    u.uHeight.value = Math.max(1, s.agl);
    u.uCot.value = Math.sqrt(Math.max(0, s.mach * s.mach - 1));
    u.uScale.value = s.k;
    u.uWide.value = Math.min(240, 60 + 3 * s.agl);
    u.uStrong.value = strong;
    u.uTime.value = s.t % 1000;
    u.uTint.value.set(...TINT[kind]);
    for (const n of ['uSunDir', 'uSunLight', 'uSkyLight']) u[n].value.copy(light[n].value);
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
