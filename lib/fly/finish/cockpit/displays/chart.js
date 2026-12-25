import { GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, OrthographicCamera, PlaneGeometry, RawShaderMaterial, Scene, Vector3, WebGLRenderTarget } from 'three';
import { EARTH_CLASS_LAYOUT, EARTH_UNIFORMS } from '../../../earth-surface-material.js';
import { LAND_UNIFORMS } from '../../land/canvas.js';
import { LAND_DECL } from '../../land/ground-shader.js';

/**
 * The moving map under the compass roses: the ground this game has loaded round the aircraft, seen from above.
 * Kinds of land and the coast come from the three surface bands (to about 16 miles), quays and narrow waters from the
 * ground canvas (to about 4). North up in a picture of its own; a page turns it (Batch.map), so a turn repaints nothing.
 */
const SIZE = 1024;
// Colours of a night chart by class, as a page stores them (square roots of light): unknown, grass, wood, farmland, rock, sand, snow, built, water, scrub, wetland, tidal, asphalt, concrete, bare.
const TONES = ['.250 .275 .265', '.245 .325 .240', '.155 .270 .180', '.330 .335 .225', '.350 .330 .305', '.430 .390 .290', '.600 .640 .670', '.310 .315 .325', '.065 .235 .430', '.300 .310 .220', '.190 .300 .290', '.330 .330 .300', '.480 .500 .520', '.520 .535 .550', '.355 .330 .280'].map((c) => new Vector3(...c.split(' ').map(Number)));
const WATER = 8;

const VERT = 'in vec3 position; out vec2 v; void main() { v = position.xy * 2.; gl_Position = vec4(v, 0., 1.); }';
const FRAG = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
${LAND_DECL}
in vec2 v; out vec4 outColor;
uniform vec3 uHere, uTone[${TONES.length}]; uniform sampler2D uEarthClasses; uniform vec4 uEarthBounds0, uEarthBounds1, uEarthBounds2; uniform vec2 uEarthSlots0, uEarthSlots1, uEarthSlots2;
/** The classes of one band at p, soft between their texels. a: how much of it is known; wet: how much is water. */
vec4 band(vec2 p, vec4 b, vec2 slots, vec2 at, inout float wet, float left) {
  vec2 cell = (p - b.xy) / max(1., b.z); if (left < .01 || any(lessThan(cell, vec2(0.))) || any(greaterThanEqual(cell, vec2(4.)))) return vec4(0.);
  vec2 px = cell * b.w - .5, g = floor(px), f = px - g; vec4 sum = vec4(0.);
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i & 1, i >> 1), c = clamp(g + o, vec2(0.), vec2(4. * b.w - 1.)), t = floor(c / b.w), w = mix(1. - f, f, o);
    int id = int(texelFetch(uEarthClasses, ivec2(at + mod(t + slots, 4.) * b.w + c - t * b.w), 0).r * 255. + .5); float k = id > 0 && id < ${TONES.length} ? w.x * w.y : 0.;
    sum += vec4(uTone[min(id, ${TONES.length - 1})], 1.) * k; if (id == ${WATER}) wet += k * left;
  }
  return sum * left;
}
void main() {
  vec2 p = uHere.xy + vec2(v.x, -v.y) * uHere.z, dx = dFdx(p), dy = dFdy(p); float wet = 0.;
  vec4 c = band(p, uEarthBounds2, uEarthSlots2, vec2(${EARTH_CLASS_LAYOUT.bands[2].slice(0, 2).join('., ')}.), wet, 1.);
  c += band(p, uEarthBounds1, uEarthSlots1, vec2(${EARTH_CLASS_LAYOUT.bands[1].slice(0, 2).join('., ')}.), wet, 1. - c.a); c += band(p, uEarthBounds0, uEarthSlots0, vec2(${EARTH_CLASS_LAYOUT.bands[0].slice(0, 2).join('., ')}.), wet, 1. - c.a);
  vec3 col = c.rgb + uTone[0] * (1. - c.a);
  // Quays and shores as exact as the ground outside has them. Its streets stay outside: narrower than a point of this map, they added up to one pale sheet with ruled edges.
  float sea = 0., got = 0.;
  for (int i = 0; i < 4; i++) { landSample(p + dx * (float(i & 1) - .5) * .5 + dy * (float(i >> 1) - .5) * .5, dx * .5, dy * .5); sea += landReply.b * landGot * .25; got += landGot * .25; }
  col = mix(mix(col, uTone[7], max(got - sea, 0.) * wet), uTone[${WATER}], clamp(sea, 0., 1.)); wet = mix(wet, sea / max(got, .01), min(got, 1.)); // what the coarse band took for water is a pier or a bank
  col += vec3(.03, .15, .19) * smoothstep(.45, 1., 4. * wet * (1. - wet));
  vec2 end = abs((p - uEarthBounds0.xy) / max(1., uEarthBounds0.z) - 2.); // beyond the first band nothing is known
  outColor = vec4(col * (1. - smoothstep(1.6, 1.98, max(end.x, end.y))), 1.);
}`;

export class Chart {
  constructor() {
    this.target = new WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
    const shared = Object.fromEntries(Object.entries({ ...EARTH_UNIFORMS, ...LAND_UNIFORMS }).filter(([key]) => /^uEarth(Classes|Bounds|Slots)|^uLand/.test(key)));
    this.uniforms = { ...shared, uHere: { value: new Vector3(0, 0, 1) }, uTone: { value: TONES } };
    this.material = new RawShaderMaterial({ name: 'cockpit-chart', glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, depthTest: false, depthWrite: false, blending: NoBlending });
    const quad = new Mesh(new PlaneGeometry(1, 1), this.material);
    quad.frustumCulled = false;
    this.scene = new Scene();
    this.scene.add(quad);
    this.camera = new OrthographicCamera();
    this.at = { east: Infinity, north: 0, half: 0, time: -Infinity, x: 0, z: 0 };
  }

  /** Repaints when the aircraft has moved by a point or two of it, or a second has gone by (the ground is still arriving). reach: miles from the middle to the edge. */
  update(gl, runtime, m, reach, now) {
    const { anchor } = runtime.origin ?? {};
    const pos = runtime.flightState?.pos;
    if (!anchor || !pos) return;
    const { at } = this;
    const half = reach * 1852;
    const step = (3 * half) / SIZE;
    // The origin has moved: the bands say where they lie from the next frame on.
    const moved = anchor.x !== at.x || anchor.z !== at.z;
    if (moved) Object.assign(at, { x: anchor.x, z: anchor.z, time: -Infinity });
    else if (half !== at.half || now - at.time > 1000 || Math.abs(m.east - at.east) > step || Math.abs(m.north - at.north) > step) {
      Object.assign(at, { east: m.east, north: m.north, half, time: now });
      this.uniforms.uHere.value.set(pos.x - anchor.x, pos.z - anchor.z, half * (pos.x / m.east || 1));
      const old = gl.getRenderTarget();
      const auto = gl.autoClear;
      gl.autoClear = false;
      gl.setRenderTarget(this.target);
      gl.render(this.scene, this.camera);
      gl.setRenderTarget(old);
      gl.autoClear = auto;
    }
    if (!at.half) return; // nothing painted yet: the pages keep their plain ground
    const chart = (m.chart ??= { half: 1, x: 0, y: 0 });
    chart.half = at.half;
    chart.x = (m.east - at.east) / at.half;
    chart.y = (m.north - at.north) / at.half;
  }

  dispose() { this.target.dispose(); this.material.dispose(); this.scene.children[0].geometry.dispose(); }
}
