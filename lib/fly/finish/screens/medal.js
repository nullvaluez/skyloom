import {
  CustomBlending, DataTexture, LinearFilter, LinearMipmapLinearFilter, Matrix3, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor,
  OrthographicCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, Vector3, Vector4, Euler,
} from 'three';
import { COURSES } from '../game/catalog.js';
import { unpackCourse } from '../game/course.js';
import { linked } from '../pace/when-linked.js';
import { FIELD, SIZE } from './die.js';

/**
 * A medal is struck from the run it was won with: its line in the middle, a tooth on the edge for every ring (long:
 * through the middle, short: through it, gone: missed) and the time under it. A worker draws the die (die.js), MedalPress
 * lays it on the card a band a frame and turns the metal in the light of the hour over the finished picture, where a DOM
 * element keeps its place.
 */
/** A line seen from above, as [x, y] pairs inside a unit circle, north up. from, to: the part of it, in its own points. */
export function face({ points, count }, from = 0, to = count - 1) {
  const n = Math.min(160, to - from + 1);
  const at = Array.from({ length: n }, (_, i) => from + Math.round((i * (to - from)) / (n - 1)));
  const xs = at.map((i) => points[i * 3]), ys = at.map((i) => points[i * 3 + 2]);
  const mid = (v) => (Math.max(...v) + Math.min(...v)) / 2, cx = mid(xs), cy = mid(ys);
  const r = Math.max(...at.map((_, i) => Math.hypot(xs[i] - cx, ys[i] - cy)));
  return at.map((_, i) => [(xs[i] - cx) / r, (ys[i] - cy) / r]);
}
/** The same of a course of the catalogue. */
const paths = new Map();
export function coursePath(id) {
  if (!paths.has(id)) {
    const line = COURSES.find((l) => l.id === id);
    paths.set(id, !line ? Promise.resolve(null) : line.load().then((file) => face(unpackCourse(file.default ?? file).line)).catch(() => null));
  }
  return paths.get(id);
}

// What a metal throws back, what of it is left in the grooves, and the ground under the enamel of an ace.
const METAL = {
  ace: [[1, 0.76, 0.34], [0.3, 0.16, 0.05]],
  gold: [[1, 0.735, 0.295], [0.34, 0.17, 0.045]],
  silver: [[0.93, 0.945, 0.96], [0.15, 0.16, 0.185]],
  bronze: [[0.93, 0.6, 0.38], [0.16, 0.075, 0.04]],
};

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vP; // from the middle of the medal, in its radii
uniform sampler2D uDie;
uniform mat3 uTurn;
uniform vec3 uMetal, uOld, uHorizon, uZenith, uSun;
uniform float uEnamel, uAlpha, uPx, uFlash, uDieSize;
const float T = .075; // half its thickness
// Metal is what it mirrors: a dark room with a wide window up on the left, a thin tall one on the right and a pale floor
// line, in a breath of the colours of the hour. soft: how matt the mirror is, 0 polished.
float lamp(vec3 d, vec3 to, vec3 right, vec2 size, float soft) {
  float w = dot(d, to); if (w < .08) return 0.;
  vec2 p = abs(vec2(dot(d, right), dot(d, cross(to, right)))) / w, e = min(vec2(soft), size * .98);
  vec2 s = smoothstep(size + soft, size - e, p);
  return s.x * s.y * size.x * size.y / ((size.x + soft * .45) * (size.y + soft * .45));
}
vec3 room(vec3 d, float soft) {
  float s = .03 + soft, matt = smoothstep(.1, .25, soft);
  vec3 c = mix(uHorizon * .05, mix(uHorizon * .55, uZenith * .32, smoothstep(0., .8, d.y)), smoothstep(-s, s, d.y));
  c += uHorizon * (.22 * smoothstep(-.35, -1., d.y) + .5 * (1. - matt) * smoothstep(.55, .95, d.z));
  // The window stands nearer to the viewer for what is polished: flat tops catch it as they turn. The brushed field looks for it higher up.
  vec3 to = normalize(mix(vec3(-.42, .53, .74), vec3(-.55, .66, .51), matt));
  c += uSun * 3.6 * lamp(d, to, normalize(vec3(to.z, 0., -to.x)), vec2(.44, .25), soft);
  c += uZenith * 3.4 * lamp(d, vec3(.8412, .1893, .5065), vec3(.5158, 0., -.8567), vec2(.055, .85), soft * .7);
  return c;
}
// The darker what it mirrors, the deeper its own colour: in the hollows light goes from metal to metal.
vec3 metal(vec3 light, vec3 base) { return light * mix(base * base, base, clamp(dot(light, vec3(.3)), 0., 1.)); }
vec4 shade(vec2 p) {
  vec3 ro = vec3(0., 0., 7.), rd = normalize(vec3(p, 0.) - ro);
  ro = ro * uTurn; rd = rd * uTurn; // into the medal: its own axis is z
  float a = dot(rd.xy, rd.xy), b = dot(ro.xy, rd.xy), k = b * b - a * (dot(ro.xy, ro.xy) - 1.);
  float cap = (-sign(rd.z) * T - ro.z) / rd.z, up = rd.z < 0. ? 1. : -1.;
  vec3 q = ro + rd * cap, n; float field = 0., polish = 1., open = 1., groove = 0.; vec2 uv = vec2(0.), away = vec2(1., 0.), slope = vec2(0.); float lod = 0.;
  if (length(q.xy) <= 1.) {
    uv = vec2(up * q.x, q.y) * .5 + .5; uv.x = uv.x * .5 + (up > 0. ? 0. : .5);
    lod = max(0., log2(uDieSize / max(uPx * 2., 1.)));
    float r = length(q.xy); away = q.xy / max(r, 1e-3);
    vec3 die = textureLod(uDie, uv, lod).rgb; polish = die.g; field = die.b * (1. - die.g);
    // Its slope from eight looks round about, so that the steps of eight bits do not show in the polish.
    vec2 e = vec2(.5, 1.) * exp2(lod) / uDieSize;
    #define H(x, y) textureLod(uDie, uv + e * vec2(x, y), lod).r
    slope = vec2(H(1.2, 0.) * 2. + H(1.2, 1.) + H(1.2, -1.) - H(-1.2, 0.) * 2. - H(-1.2, 1.) - H(-1.2, -1.), H(0., 1.2) * 2. + H(1., 1.2) + H(-1., 1.2) - H(0., -1.2) * 2. - H(1., -1.2) - H(-1., -1.2)) / (9.6 * exp2(lod)) * uDieSize * .026;
    slope.x *= up;
    n = normalize(vec3(-slope, up)); 
    // Rim and wire are turned, not struck: exact at any size.
    float x = (r - .963) / .037, y = (r - .795) / .0145;
    if (abs(x) < 1.) { n = vec3(away * x * .97, up * sqrt(1. - x * x * .94)); polish = 1.; field = 0.; }
    else if (abs(y) < 1.) { n = vec3(away * y * .94, up * sqrt(1. - y * y * .88)); polish = 1.; field = 0.; }
    float near = textureLod(uDie, uv, lod + 2.4).r - die.r, wide = textureLod(uDie, uv, max(lod + 3., log2(uDieSize) - 5.4)).r - die.r;
    groove = clamp(near * 1.7 + wide * 1.5, 0., 1.); open = 1. - .78 * groove;
  } else {
    if (k < 0.) return vec4(0.);
    q = ro + rd * (-b - sqrt(k)) / a;
    if (abs(q.z) > T) return vec4(0.);
    float w = atan(q.y, q.x) * 120.;
    n = normalize(vec3(q.xy, 0.) + vec3(-q.y, q.x, 0.) * sin(w) * .5 * smoothstep(100., 170., uPx));
    groove = .5 - .5 * cos(w); open = 1. - .3 * groove;
  }
  vec3 N = uTurn * n, D = normalize(uTurn * rd);
  float nv = clamp(-dot(N, D), 0., 1.), rim = pow(1. - nv, 5.);
  vec3 base = mix(uMetal, uOld, groove * .85), c;
  if (polish > .5) c = metal(room(reflect(D, N), .035) * .7 + room(reflect(D, normalize(N + vec3(.09, .05, 0.))), .12) * .3, mix(base, vec3(1.), rim * .5)) * open;
  else {
    // The field is brushed from the middle outward, like the dial of a watch: its light stands in a fan that turns with it.
    vec3 across = uTurn * vec3(-away.y, away.x, 0.); float all = 0.; c = vec3(0.);
    for (int i = -3; i <= 3; i++) { float t = float(i) * .2, w = exp(-t * t * 3.2); c += w * room(reflect(D, normalize(N + across * t)), .3); all += w; }
    c *= pow(base, vec3(2.1)) * (.92 / all) * open;
  }
  if (uEnamel * field > .01) {
    // Glass over engraved silver: rays with a wave in them, seen a little deeper than the surface, blue by the way the light takes.
    vec2 deep = q.xy + rd.xy / max(abs(rd.z), .3) * .03; float r = length(deep), wave = sin(r * 46.) * 1.5, turned = atan(deep.y, deep.x);
    vec3 rays = vec3(64., 32., 16.), fine = smoothstep(2.5, 7., uPx * r * 6.283 / rays), share = vec3(smoothstep(.26, .30, r), 0., 1. - smoothstep(.11, .14, r)); share.y = 1. - share.x - share.z;
    float tilt = dot(sin(turned * rays + wave) * fine, share), seen = dot(fine, share);
    vec2 turn = vec2(-deep.y, deep.x) / max(r, 1e-3);
    vec3 g = uTurn * normalize(vec3(turn * tilt * .4, up));
    vec3 silver = room(reflect(D, g), .28 + .2 * (1. - seen)) + .1 * uHorizon;
    float wall = clamp((textureLod(uDie, uv, max(lod, 1.) + 2.6).r - ${FIELD}) * 2.2, 0., 1.);
    float under = clamp((textureLod(uDie, uv + vec2(-.009 * up, .02), max(lod, 1.) + 1.6).r - ${FIELD}) * 1.9, 0., 1.);
    vec3 through = exp(-vec3(5.2, 2.75, .72) * (1.12 - .5 * wall)), glass = silver * through * 1.7 * (1. - .62 * under);
    // Its surface is a little domed: a window lies in it as a small bright shape, with the bar of its sash.
    vec3 coat = uTurn * normalize(vec3(q.xy * .22, up)), seenIn = reflect(D, coat), to = vec3(-.3, .5, .8124);
    vec3 side = vec3(.9381, 0., .3464); float bar = smoothstep(.006, .016, abs(dot(seenIn, side) / max(dot(seenIn, to), .1) + .02));
    float cv = clamp(-dot(coat, D), 0., 1.);
    glass += uSun * lamp(seenIn, to, side, vec2(.16, .12), .012) * bar * .62 + room(seenIn, .3) * (.02 + .8 * pow(1. - cv, 5.));
    c = mix(c, glass, uEnamel * field);
  }
  c += uFlash * vec3(1.6, 1.5, 1.3);
  return vec4(pow(1. - exp(-c * 1.7), vec3(.4545)), 1.);
}
void main() {
  vec4 c = vec4(0.);
  if (dot(vP, vP) < 1.4) for (int i = 0; i < 4; i++) c += shade(vP + (vec2(i & 1, i >> 1) * vec2(.5) - .25 + vec2(i >> 1, i & 1) * vec2(.12, -.12)) / uPx);
  c *= .25;
  float away = length(vP), ground = .42 * exp(-pow(max(away - .9, 0.) * 3.4, 2.)); // a little shade, so that it stands off the picture
  gl_FragColor = vec4(c.rgb, c.a + (1. - c.a) * ground) * uAlpha;
}`;

const euler = new Euler();
const m4 = new Matrix4();
/** A colour without its strength. */
const even = ([r, g, b]) => { const l = Math.max(1e-5, 0.3 * r + 0.59 * g + 0.11 * b); return [r / l, g / l, b / l]; };

/** Draws every medal that has a place on the screen. add() returns the item; change it freely, remove() takes it away. */
export class MedalPress {
  constructor(renderer) {
    this.renderer = renderer;
    this.items = new Set();
    this.camera = new OrthographicCamera(0, 1, 0, 1, -1, 1);
    this.scene = new Scene();
    this.scene.matrixWorldAutoUpdate = false;
    this.geometry = new PlaneGeometry(2, 2);
    this.sky = { uHorizon: { value: new Vector3(1, 1, 1) }, uZenith: { value: new Vector3(0.4, 0.6, 1) }, uSun: { value: new Vector3(1, 1, 1) } };
  }

  /**
   * Has the program linked? Asked for on the title: linked by the first medal of a run it held the game for a second.
   * One mesh that nobody sees keeps it for all that follow. The smith gets up as well.
   */
  warm() {
    if (!this.seed) {
      this.seed = new Scene().add(this.coin(1, 'bronze'));
      this.asked = new Map();
      this.smith = new Worker(new URL('./die.worker.js', import.meta.url), { type: 'module' });
      this.smith.onmessage = ({ data: { id, pixels } }) => { const item = this.asked.get(id); this.asked.delete(id); if (item) item.pixels = pixels; };
    }
    return linked(this.renderer, this.seed, this.camera);
  }

  /** size: a side of its die. */
  coin(size, medal) {
    const map = new DataTexture(null, size * 2, size, RGBAFormat);
    Object.assign(map, { minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
    map.source.dataReady = false; // room only, the die comes band by band
    const [metal, old] = METAL[medal] ?? METAL.bronze;
    const material = new ShaderMaterial({
      name: 'medal', depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
      uniforms: { ...this.sky, uBox: { value: new Vector4() }, uDie: { value: map }, uTurn: { value: new Matrix3() }, uMetal: { value: new Vector3(...metal) }, uOld: { value: new Vector3(...old) }, uEnamel: { value: medal === 'ace' ? 1 : 0 }, uAlpha: { value: 1 }, uPx: { value: 100 }, uFlash: { value: 0 }, uDieSize: { value: size } },
      vertexShader: 'varying vec2 vP; uniform vec4 uBox; void main() { vP = position.xy * 1.35; gl_Position = vec4(uBox.xy + vP * uBox.zw, 0., 1.); }', fragmentShader: FRAG,
    });
    const mesh = new Mesh(this.geometry, material);
    mesh.frustumCulled = false;
    return mesh;
  }

  /**
   * place: () => { x, y, r } in CSS pixels, or null while it is not to be seen; die: what strike() is to draw; fly: it is
   * struck now, before the player's eyes; from: not before this moment (performance.now()).
   */
  add({ place, die, medal, fly = false, phase = 0, from = 0, onBlow }) {
    this.warm();
    const size = die.size ?? SIZE, mesh = this.coin(size, medal), id = (this.count = (this.count ?? 0) + 1);
    mesh.visible = false;
    this.scene.add(mesh);
    const item = { id, place, mesh, material: mesh.material, map: mesh.material.uniforms.uDie.value, fly, phase, from, onBlow, size, pixels: null, row: 0, t: 0, lean: [0, 0] };
    this.items.add(item);
    this.asked.set(id, item);
    this.smith.postMessage({ id, ...die, size });
    return item;
  }

  /** The next band of a die onto the card, half a megabyte at most. */
  lay(item) {
    const { renderer } = this, { map, size, pixels } = item, gl = renderer.getContext(), wide = size * 2;
    if (!item.room) { item.room = true; renderer.initTexture(map); return; }
    const rows = Math.min(size - item.row, Math.max(1, Math.floor(2 ** 19 / (wide * 4))));
    renderer.state.activeTexture(gl.TEXTURE0);
    renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(map).__webglTexture);
    // Through three, which remembers what it has set.
    renderer.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    renderer.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    renderer.state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, item.row, wide, rows, gl.RGBA, gl.UNSIGNED_BYTE, pixels, item.row * wide * 4);
    item.row += rows;
    if (item.row < size) return;
    gl.generateMipmap(gl.TEXTURE_2D);
    item.pixels = null;
    item.laid = true;
  }

  remove(item) {
    if (!this.items.delete(item)) return;
    this.asked.delete(item.id);
    this.scene.remove(item.mesh);
    item.material.dispose();
    item.map.dispose();
  }

  /** Once a frame, last over the picture. w, h: CSS pixels; light: runtime.sky.light. */
  draw(dt, w, h, light, still = false) {
    if (!this.items.size || !this.warm()) return;
    const { sky, renderer } = this;
    if (light) {
      // A breath of the hour: gold is gold and silver is silver in every light.
      for (const [to, from] of [[sky.uHorizon, light.horizon], [sky.uZenith, light.zenith], [sky.uSun, light.sun]]) to.value.set(...even(from)).lerp(WHITE, 0.8);
    }
    const now = performance.now();
    let hand = true; // one band a frame, for all of them together
    for (const item of this.items) {
      if (!item.laid) { if (hand && item.pixels) { hand = false; this.lay(item); } continue; }
      const at = now >= item.from ? item.place() : null;
      item.mesh.visible = !!at;
      if (!at) continue;
      item.t += dt;
      const { t, lean } = item, u = item.material.uniforms;
      if (item.onBlow && t >= FALL) { item.onBlow(); item.onBlow = null; }
      // Struck: it falls from the player's side onto the glass, turning, and rings out.
      const fall = item.fly && !still ? Math.min(1, t / FALL) : 1, late = Math.max(0, t - (item.fly ? FALL : -9));
      const ring = item.fly && !still ? Math.exp(-3.4 * late) : 0;
      const scale = 1 + 2.6 * (1 - fall) ** 2 + 0.06 * ring * Math.cos(late * 26) * (fall === 1 ? 1 : 0);
      const s = item.t + item.phase, calm = still ? 0 : 1;
      lean[0] += ((at.lean?.[0] ?? 0) - lean[0]) * (1 - Math.exp(-dt / 0.12));
      lean[1] += ((at.lean?.[1] ?? 0) - lean[1]) * (1 - Math.exp(-dt / 0.12));
      euler.set(0.1 * calm * Math.sin(s * 0.63 + 1) + lean[1] - 0.05, 0.27 * calm * Math.sin(s * 0.9) + lean[0] + 9.4248 * (1 - fall) ** 1.6 + 0.5 * ring * Math.sin(late * 13), 0.04 * calm * Math.sin(s * 0.5));
      u.uTurn.value.setFromMatrix4(m4.makeRotationFromEuler(euler));
      u.uPx.value = at.r * scale * renderer.getPixelRatio();
      u.uBox.value.set((at.x / w) * 2 - 1, 1 - (at.y / h) * 2, (at.r * scale * 2) / w, (at.r * scale * 2) / h);
      u.uAlpha.value = Math.min(1, item.fly ? t / 0.07 : t / 0.25) * (at.alpha ?? 1);
      u.uFlash.value = item.fly && !still && fall === 1 ? 0.9 * Math.exp(-late * 15) : 0;
    }
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
    renderer.autoClear = clear;
  }

  dispose() {
    for (const item of [...this.items]) this.remove(item);
    this.seed?.children[0].material.dispose();
    this.smith?.terminate();
    this.geometry.dispose();
  }
}
/** Seconds from the first sight of a struck medal to the blow. */
export const FALL = 0.36;
const WHITE = new Vector3(1, 1, 1);
