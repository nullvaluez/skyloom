import { InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, OrthographicCamera, RawShaderMaterial, RepeatWrapping, ClampToEdgeWrapping, Scene, SRGBColorSpace, Vector2, WebGLRenderTarget } from 'three';
import { linked } from '../pace/when-linked.js';
import { SHOW, SHOW_ROWS } from './signs.js';
import { CITY_UNIFORMS } from './uniforms.js';

/**
 * What runs on the walls of light: one texture, drawn anew thirty times a second while a place
 * with screens is near, and read by every screen of the town (material.js). Each field of it is
 * a channel with a programme of its own: advertisements cut from the drawn pictures of the sign
 * sheets, waves, colour that flows, rings, bars, a train of pictures, running letters.
 * First-party throughout: no real brand, no picture from elsewhere.
 */
const FRAGMENT = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DArray;
uniform sampler2DArray uArt; // signs.js SHEETS
uniform float uT;
uniform vec2 uYear; // seconds to a New Year's midnight, below 0 after it, and that year (new-year.js)
in vec2 vP; flat in vec4 vWhat; // 0..1 in the channel; kind, number, width / height, seed
layout(location = 0) out vec4 o;
#define TAU 6.2831853
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 hue(float t) { return .5 + .5 * cos(TAU * (t + vec3(0., .33, .67))); }
/** Picture n of the wide (0) or the tall sheets (1), q 0..1 in it. */
vec3 art(float n, vec2 q, float tall, float zoom) {
  vec4 s = tall > .5 ? vec4(2., 4., 2., 8.) : vec4(0., 2., 4., 8.);
  float in1 = mod(n, s.w); vec2 cell = vec2(mod(in1, s.y), floor(in1 / s.y));
  return textureLod(uArt, vec3((cell + clamp(q, .006, .994)) / s.yz, s.x + floor(mod(n, 16.) / s.w)), max(0., log2(zoom))).rgb;
}
/** Neon lines that swing through each other. */
vec3 waves(vec2 p, float a, float t, float seed) {
  vec3 c = mix(vec3(.004, .010, .035), vec3(.03, .0, .06), p.y);
  for (int i = 0; i < 7; i++) {
    float f = float(i), y = .5 + (.16 + .20 * sin(t * .31 + f * .5)) * sin(TAU * p.x * floor(a * .5 + 1.) * .5 + t * (.7 + .07 * f) + f * .45) * cos(TAU * p.x + t * .23 + f * .2), d = abs(p.y - y);
    c += hue(seed + f * .07 + t * .02) * max(0., .012 / (d + .009) - .036);
  }
  return max(c, 0.);
}
/** Colour that flows like oil. */
vec3 flow(vec2 p, float a, float t, float seed) {
  vec2 q = vec2(p.x * a, p.y) * 1.5 + seed * 9.;
  for (int i = 0; i < 4; i++) q += .62 * vec2(sin(q.y * 1.7 + t * .7 + seed * 5.), cos(q.x * 1.5 - t * .55));
  float s = sin(q.x * 1.3 + q.y * .8); vec3 c = hue(seed + .19 * s + .06 * sin(q.y * 1.7));
  return c * c * (.45 + .75 * smoothstep(-1., .9, sin(q.x * 2.1 + q.y)));
}
/** Frames that come out of the depth. */
vec3 rings(vec2 p, float a, float t, float seed) {
  vec2 q = abs(p - .5) * vec2(a, 1.); float d = mix(max(q.x, q.y), length(q), step(.5, seed)), r = log(max(d, .004)) * 1.7 - t * .9, k = floor(r), f = fract(r);
  vec3 c = mix(hue(seed + k * .09), vec3(1.), step(.90, h1(k + 3.)) * .6) * step(.5, fract(k * .5 + .25)) * smoothstep(0., .06, f) * smoothstep(1., .94, f);
  return c * smoothstep(.0, .25, d);
}
/** The town's music, as bars. */
vec3 bars(vec2 p, float a, float t, float seed) {
  float n = floor(12. * a), i = floor(p.x * n), f = abs(fract(p.x * n) - .5), beat = floor(t * 6.), hi = mix(h2(vec2(i, beat)), h2(vec2(i, beat + 1.)), smoothstep(0., 1., fract(t * 6.)));
  hi = .10 + .80 * hi * (.45 + .55 * sin(p.x * 3.1416)) * (.7 + .3 * sin(t * 2.6));
  float cell = floor(p.y * 16.) / 16., on = step(cell, hi) * step(f, .38) * step(abs(fract(p.y * 16.) - .5), .38);
  return mix(hue(seed), hue(seed + .35), p.y) * (on + .05 * step(f, .38) * step(abs(fract(p.y * 16.) - .5), .38));
}
const int LAMPS[10] = int[10](31599, 9362, 29671, 29391, 23497, 31183, 31215, 29257, 31727, 31695); // a digit in 3 x 5 lamps, from its lower right corner
float digit(float n, vec2 q) {
  vec2 c = floor(q); if (c.x < 0. || c.x > 2. || c.y < 0. || c.y > 4.) return 0.;
  vec2 f = abs(q - c - .5); return float((LAMPS[int(n)] >> (int(c.y) * 3 + 2 - int(c.x))) & 1) * smoothstep(.50, .42, max(f.x, f.y));
}
/** A number of so many digits in the middle of a field, \`high\` lamps from its foot to its top. */
float number(float n, float digits, vec2 p, float a, float high) {
  vec2 q = vec2((p.x - .5) * a, p.y - .5) * high + vec2(2. * digits - .5, 2.5); float i = floor(q.x / 4.);
  return i < 0. || i >= digits ? 0. : digit(mod(floor(n / pow(10., digits - 1. - i) + .001), 10.), vec2(q.x - 4. * i, q.y));
}
/** The last minute counts itself down, every second with a beat; then the year stands in gold, and paper falls. */
vec3 eve(vec2 p, float n, float a, float seed) {
  float t = uYear.x, wide = step(1., a);
  if (t > 0.) {
    float left = ceil(t), beat = 1. - fract(t), many = left > 9.5 ? 2. : 1., ring = abs(length((p - .5) * vec2(a, 1.)) - .2 - 1.6 * beat);
    float big = number(left, many, p, a, (wide > .5 ? 6.6 : many > 1.5 ? 16. : 9.) * (1. + .22 * exp(-7. * beat)));
    return mix(hue(seed + left * .13) * (.05 + .5 * exp(-ring * ring * 260.) * (1. - beat)), left < 10.5 ? vec3(1.) : vec3(1., .74, .22), big);
  }
  float big = wide > .5 ? number(uYear.y, 4., p, a, 8.6) : number(floor(uYear.y / 100.), 2., vec2(p.x, p.y - .16), a, 17.) + number(mod(uYear.y, 100.), 2., vec2(p.x, p.y + .16), a, 17.);
  vec3 c = flow(p, a, -t * .5, seed) * .35;
  for (int i = 0; i < 3; i++) { // paper, near and far
    float s = 9. + 6. * float(i); vec2 q = vec2(p.x * a, p.y) * s + vec2(sin(t * .7 + float(i) + p.y * 5.), -t * (1.3 + .5 * float(i))), k = floor(q); float r = h2(k + float(i) * 7.);
    vec2 f = abs(fract(q) - .5) * vec2(1., 1.6 + sin(t * 5. + r * 40.)); c = mix(c, hue(r * 5.), step(.72, r) * smoothstep(.24, .18, max(f.x, f.y)));
  }
  return mix(c, vec3(1., .80, .32) * (.85 + .15 * sin(uT * 3. + p.x * 9.)), min(big, 1.));
}
/** One scene after the other; an advertisement is three cuts: close, the stripes of its colours, the whole of it. */
vec3 programme(vec2 p, float n, float a, float seed) {
  float tall = step(a, 1.), len = 6. + 3. * h1(seed + 1.), T = uT / len + h1(seed) * 40., k = floor(T), f = fract(T), t = uT + seed * 100., pick = mod(n * 7. + k * 5., 16.), type = h1(k * 3.1 + seed * 17.);
  vec3 c;
  if (uYear.x < 60. && uYear.x > -1800. && (uYear.x < 10. && uYear.x > 0. || mod(n, 3.) != 1.)) return eve(p, n, a, seed);
  if (n < 1.5) type = .68 + .10 * n; // two channels never sell anything: all waves, all colour
  if (type < .66) {
    vec2 dir = vec2(cos(k), sin(k)) * .12;
    float cut = f < .30 ? 0. : f < .40 ? 1. : 2., s = cut < .5 ? f / .30 : cut < 1.5 ? (f - .30) / .10 : (f - .40) / .60;
    if (cut == 1.) { // stripes in two of its own colours rush by
      vec3 one = art(pick, vec2(.06, .5), tall, 40.), two = art(pick, vec2(.5, .62), tall, 40.);
      c = mix(one, two, step(.5, fract((p.x * a + p.y) * 2.2 - s * 2.4))) * 1.15;
    } else {
      float zoom = cut < .5 ? 2.3 - .25 * s : 1.05 - .05 * s;
      vec2 at = cut < .5 ? mix(vec2(.70, .52), vec2(.74, .55), h1(k)) + dir * (s - .5) : vec2(.5);
      if (tall > .5 && cut < .5) at = vec2(.5, .62) + dir * (s - .5);
      c = art(pick, (p - .5) / zoom + at, tall, 1. / zoom);
      float shine = p.x * a + p.y * .6 - 6. * fract(s * 1.5) + 1.5; c += c * .7 * exp(-shine * shine * 9.) * step(1.5, cut);
    }
  } else if (type < .75) c = waves(p, a, t, seed);
  else if (type < .87) c = flow(p, a, t * .8, seed);
  else if (type < .94) c = rings(p, a, t, seed);
  else c = bars(p, a, t, seed);
  // From one scene to the next: shutters in white, fast.
  float shut = max(smoothstep(.97, 1., f), smoothstep(.03, .0, f)), slat = tall > .5 ? p.y * 6. : p.x * 6.;
  return mix(c, vec3(1.), step(fract(slat), shut) * step(.001, shut));
}
/** Pictures side by side that travel along a long wall; every second band of the time it is a sea of light. */
vec3 train(vec2 p, float n, float seed) {
  if (n < .5) { float u = p.x * 8. - uT * .055, i = mod(floor(u), 8.) + 8. * mod(floor(uT / 47.), 2.); vec2 q = vec2(fract(u), p.y); vec3 c = art(i, q, 0., 1.); return c * step(.01, q.x) * step(q.x, .99); }
  float t = uT * .6; vec3 c = vec3(0.);
  for (int i = 0; i < 6; i++) { float f = float(i), y = .5 + .30 * sin(TAU * p.x * (4. + mod(f, 3.)) + t * (.5 + .13 * f) + f * 1.7) * cos(TAU * 2. * p.x + t * .2 + f), d = abs(p.y - y); c += hue(.55 + .09 * f + .05 * sin(t * .3)) * max(0., .022 / (d + .018) - .06); }
  return c + vec3(.004, .008, .03);
}
/** Running letters: rows of the last sheet, one after the other. */
vec3 letters(vec2 p, float n) {
  if (uYear.x < 3600. && uYear.x > -1800.) { // the year, or its wish
    float s = p.x * 4. + uT * .10; return textureLod(uArt, vec3(fract(s), (14. + mod(floor(s), 2.) + clamp(p.y, .03, .97)) / 16., 8.), 0.).r * (uYear.x > 0. ? vec3(1., .40, .03) : vec3(1., .80, .32));
  }
  vec2 rows = n < .5 ? vec2(0., 10.) : n < 1.5 ? vec2(4., 10.) : n < 2.5 ? vec2(10., 2.) : vec2(12., 2.); // first row, rows until they begin again
  float s = p.x * 4. + uT * (n < 1.5 ? .16 : .10), at = mod(s, n < 1.5 ? 10. : rows.y), row = floor(at);
  row = n < 1.5 ? mod(row + rows.x, 10.) : rows.x + row;
  vec3 a = textureLod(uArt, vec3(fract(at), (row + clamp(p.y, .03, .97)) / 16., 8.), 0.).rgb;
  return n < .5 ? a.r * vec3(1., .40, .03) : n < 1.5 ? mix(vec3(.55, .0, .012), vec3(1.), a.r) : n < 2.5 ? a : mix(vec3(0., .015, .10), vec3(.35, .95, 1.), a.r);
}
void main() {
  vec3 c = vWhat.x < 1.5 ? programme(vP, vWhat.y, vWhat.z, vWhat.w) : vWhat.x < 2.5 ? train(vP, vWhat.y, vWhat.w) : letters(vP, vWhat.y);
  o = vec4(clamp(c, 0., 1.), 1.);
}`;

/** Every channel of the texture: its field and what runs there. */
export function channels() {
  const list = [];
  SHOW_ROWS.forEach(([across, w, h, y0, count], kind) => { for (let n = 0; n < count; n++) list.push({ rect: [(n % across) * w, y0 + Math.floor(n / across) * h, w, h], what: [kind, n, (w * SHOW[0]) / (h * SHOW[1]), (list.length * 0.618034 + 0.137) % 1] }); });
  return list;
}

export class Show {
  constructor(gl) {
    this.gl = gl; this.at = -1;
    const target = this.target = new WebGLRenderTarget(...SHOW, { colorSpace: SRGBColorSpace, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: ClampToEdgeWrapping, anisotropy: 8 });
    target.texture.name = 'city-show';
    const list = channels(), g = this.geometry = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aRect', new InstancedBufferAttribute(new Float32Array(list.flatMap((c) => c.rect)), 4)); g.setAttribute('aWhat', new InstancedBufferAttribute(new Float32Array(list.flatMap((c) => c.what)), 4));
    g.instanceCount = list.length;
    this.material = new RawShaderMaterial({
      name: 'city-show', glslVersion: GLSL3, blending: NoBlending, depthTest: false, depthWrite: false, uniforms: { uArt: CITY_UNIFORMS.uKitS, uT: { value: 0 }, uYear: { value: new Vector2(1e9, 0) } },
      vertexShader: 'in vec3 position; in vec4 aRect, aWhat; out vec2 vP; flat out vec4 vWhat; void main() { vP = position.xy; vWhat = aWhat; gl_Position = vec4((aRect.xy + position.xy * aRect.zw) * 2. - 1., 0., 1.); }', fragmentShader: FRAGMENT,
    });
    this.scene = new Scene(); this.scene.matrixWorldAutoUpdate = false; this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mesh = new Mesh(g, this.material); mesh.frustumCulled = false; this.scene.add(mesh);
  }

  /** seconds: the city's clock; eve: new-year.js. Draws at most thirty times a second; answers whether there is a picture. */
  update(seconds, eve) {
    const { gl } = this;
    if (!linked(gl, this.scene, this.camera, this.target)) return false;
    if (Math.abs(seconds - this.at) < 0.031) return true;
    this.at = seconds;
    this.material.uniforms.uT.value = seconds;
    this.material.uniforms.uYear.value.set(eve.to, eve.year);
    const before = gl.getRenderTarget();
    gl.setRenderTarget(this.target);
    gl.render(this.scene, this.camera);
    gl.setRenderTarget(before);
    CITY_UNIFORMS.uCityShow.value = this.target.texture;
    return true;
  }

  dispose() { this.target.dispose(); this.geometry.dispose(); this.material.dispose(); }
}
