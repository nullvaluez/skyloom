import { CustomBlending, DoubleSide, GLSL3, GreaterEqualDepth, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, PlaneGeometry, RawShaderMaterial, Scene, Vector2, Vector3, Vector4, WebGLRenderTarget, ZeroFactor } from 'three';
import { compileSceneAsync } from '../../compile-scene-safe.js';
import { createGlassState, stepGlass } from './glass-state.js';
import { HAIR_M, hairOf } from './hair.js';
import { MIRROR, OUTSIDE, PANE, VERT } from './material.js';
import { PANES } from './panes.js';
import { DEPTH_MIN, inBand } from './scene-pass.js';
import { createWiper, stepWiper, SWEEP } from './wiper.js';

/**
 * The canopy, drawn once over the rebuilt picture: the glareshield mirrored in it, a soft light of the lit pages low beside
 * the panel, a few hair scratches that wake up close round the sun, and what the weather leaves on it. Drops, ice and mist live in metres on the glass, never on the screen.
 * vUv: metres across from the crown and metres aft from the bow. vMap.x: distance to the seal, 1 = 0.6 m.
 * Loops count to a uniform (uOne = 1): Direct3D's compiler writes fixed loops out in full and takes seven seconds.
 */
/** The sun on a scratched and dusty pane, shares of its irradiance: hairs within some ten degrees of it (deep), hairs right beside it (close), dust (veil) and single specks (mote). wide, near, haze: powers of the cosine, so how far each reaches. */
export const HALO = { deep: 0.09, close: 0.28, veil: 0.0032, mote: 0.03, wide: 220, near: 1400, haze: 90 };
const FRAG = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp samplerCube;
#define HAIR_M ${HAIR_M}
in vec3 vPos, vNrm; in vec2 vUv, vMap; flat in int vMat;
uniform vec3 uKeyDir, uKey, uL0, uLx, uLy, uLz, uZenith, uHorizon, uGround, uUp, uEye, uCabinTone;
uniform samplerCube uCabin; uniform sampler2DArray uDetailD; uniform sampler2D uPicture; uniform vec2 uScreen; uniform vec4 uState; uniform float uSky, uInside, uFast, uWhole; uniform vec3 uRight, uTop; uniform int uOne;
uniform sampler2D uHair, uDash, uDashDepth, uPages; uniform mat4 uDashTo; uniform vec4 uDashAt, uHalo; uniform vec3 uDashZ, uLip; uniform float uDisplay, uPaneLod[${PANES}]; ${PANE} // the picture of what lies under the windscreen: its lens, where that stands (w: 1 once it is drawn), its depth in metres; the lip of the glareshield, height and place, and how high the eyes are; uHalo: what the sun makes of the glass (HALO)
uniform vec4 uWipe; uniform vec3 uWiper[6]; uniform vec2 uReach; // stroke of the wipers: time in it, its length, how long before it the last one began, 1 where there are any; pivot, way when parked and axis of both; from where to where the blade reaches
out vec4 outColor;
${OUTSIDE}${MIRROR}
vec4 rnd(vec2 p) { vec4 q = fract(vec4(p.xyx, p.y) * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
/** Hair scratches (hair.js): each only shines while it lies across the way to the sun, so they gather into rings round it. */
float scratches(vec4 hair, vec2 toSun, float turned) { vec2 way = (hair.rg * 2. - hair.b) * turned; float deep = max(length(way), 1e-4), across = dot(way / deep, vec2(toSun.y * toSun.y - toSun.x * toSun.x, -2. * toSun.x * toSun.y)); return smoothstep(.10, .62, deep) * smoothstep(.80, 1., across); } // only the deepest of them
/** Where the pane may give back what is lit inside: low beside the panel. Overhead and ahead, where one looks out, it stays clear. */
float beside(vec3 p) { vec3 d = p - uEye; return smoothstep(.035, -.060, p.y - uLip.z) * smoothstep(.42, .80, abs(d.x) / max(length(d.xz), .05)); }
/** The lit pages in the pane: a curved one gives back their light and no line of what they say, each with an edge one can just make out. What the lip of the glareshield hides from this spot stays dark. */
vec4 pagesIn(vec3 p, vec3 r) {
  vec4 got = vec4(0.); if (p.z < uLip.y || r.z >= 0.) return got; float under = smoothstep(.030, -.030, p.y + r.y * (uLip.y - p.z) / r.z - uLip.x);
  for (int i = 0; i < uPanes; i++) {
    vec3 U = uPaneU[i], V = uPaneV[i], n = cross(U, V); float d = dot(r, n), t = dot(uPaneAt[i] - p, n) / min(d, -1e-6); vec3 h = p + r * t - uPaneAt[i]; vec2 q = vec2(dot(h, U) / dot(U, U), dot(h, V) / dot(V, V));
    vec2 soft = smoothstep(vec2(1.10), vec2(.86), abs(q)); float in_ = step(d, 0.) * step(0., t) * soft.x * soft.y; vec3 c = textureLod(uPages, uPaneUv[i].xy + clamp(q, -.84, .84) * uPaneUv[i].zw, max(uPaneLod[i] - 2., 0.)).rgb; got = mix(got, vec4(c * sqrt(c) * 1.5, 1.), in_);
  }
  return got * under;
}
/** The top of the glareshield in the windscreen: the way of the light is followed down to the surface it meets, by the depth of the picture taken from under the glass. */
vec4 dashIn(vec3 p, vec3 r) {
  if (uDashAt.w < .5 || r.y > -.05) return vec4(0.);
  float t = (uDashAt.y - .30 - p.y) / r.y; vec2 uv = vec2(.5);
  for (int i = 0; i < 3 + uOne; i++) { vec4 c = uDashTo * vec4(p + r * max(t, .01), 1.); uv = c.xy / max(c.w, 1e-3) * .5 + .5; t = (uDashAt.y - uDashZ.x / (uDashZ.y + uDashZ.z * textureLod(uDashDepth, uv, 0.).r) - p.y) / r.y; }
  vec2 e = smoothstep(vec2(0.), vec2(.05), min(uv, 1. - uv)); vec4 c = textureLod(uDash, uv, .6); return vec4(c.rgb, min(c.a, 1.) * e.x * e.y * smoothstep(-.05, -.22, r.y));
}
/** Dust and what flies leave: small soft spots, still on the glass while the world goes by. */
float specks(vec2 p, float px) { const float cell = .023; vec2 c = floor(p / cell); vec4 r = rnd(c + 311.); float size = .00016 + .0008 * r.z * r.z * r.z * r.z, d = length((p - (c + .15 + .7 * r.xy) * cell) * vec2(1., .55 + .45 * r.x)); return step(r.w, .22) * smoothstep(size * 1.7 + max(px, .0004), size * .1, d) * min(1., size / px); }
/** Beads standing on the glass: slope of the lens (xy) and cover (z). None reaches further than half a cell into the next, so four cells are asked: this one and those on the nearer side. */
vec3 beads(vec2 p, float cell, float amount, float seed, float t) {
  vec2 c = floor(p / cell - .5); vec3 best = vec3(0.);
  for (int y = 0; y <= uOne; y++) for (int x = 0; x <= uOne; x++) { vec2 g = c + vec2(x, y); vec4 r = rnd(g + seed); if (r.w > amount) continue;
    float size = cell * (.13 + .27 * r.z); vec2 q = p - (g + .2 + .6 * r.xy) * cell; q.y *= .82; if (dot(q, q) > 1.8 * size * size) continue; // most of the glass is dry: the rest is only worked out where a bead can be
    float life = fract(t * (.05 + .09 * r.z) + r.x); size *= smoothstep(0., .10, amount - r.w) * smoothstep(0., .12, life) * (1. - smoothstep(.94, 1., life)); q += (rnd(g + seed + 9.).xy - .5) * abs(q.yx) * .5;
    float d = length(q) / max(size, 1e-5); if (d < 1.) { float k = smoothstep(1., .84, d); if (k > best.z) best = vec3(q / size, k); } }
  return best;
}
/** Runners: heads drawn aft by the airflow, each at the end of a narrow wet track that breaks into beads. */
vec3 runners(vec2 p, float W, float amount, float seed, float run) {
  const float L = .34; float col = floor(p.x / W - .5); vec3 best = vec3(0.);
  for (int i = 0; i <= uOne; i++) { float cx = col + float(i); vec4 r = rnd(vec2(cx, seed)); float y = p.y - run * (.55 + .9 * r.x) + r.y * 7., cy = floor(y / L); vec4 s = rnd(vec2(cx * 7. + seed, cy)); if (s.w > amount) continue;
    float x0 = (cx + .5 + (s.x - .5) * .6 + .12 * sin(p.y * 71. + s.y * 40.) + .22 * sin(p.y * 19. + s.x * 9.)) * W; if (abs(p.x - x0) > .0031) continue; // none is wider
    float w = fract(y / L) * L, head = L * (.70 + .27 * s.z), size = (.0013 + .0017 * s.y) * smoothstep(0., .08, amount - s.w); vec2 q = vec2(p.x - x0, w - head); q.y *= q.y > 0. ? 1. : .42;
    float d = length(q) / size; if (d < 1.) { float k = smoothstep(1., .8, d); if (k > best.z) best = vec3(q / size, k); }
    float back = (head - w) / (L * .7); if (back > 0. && back < 1.) { float thick = size * (.55 - .40 * back) * (.62 + .38 * sin(w * 900. + s.x * 30.) * sin(w * 310. + s.z * 20.)), f = abs(p.x - x0) / max(thick, 1e-5), broken = smoothstep(.25, .75, back + .5 * sin(w * 430. + s.y * 50.)); if (f < 1. && broken < .98) { float k = smoothstep(1., .6, f) * (1. - broken); if (k > best.z) best = vec3((p.x - x0) / thick, .3 * sin(w * 900.), k); } } }
  return best;
}
/** x: how wet a spot of the windscreen is again since a blade passed it, y: the streaks it leaves. */
vec2 wiped(vec3 p) {
  vec2 best = vec2(1., 0.); if (uWipe.w < .5) return best;
  for (int i = 0; i <= uOne; i++) {
    vec3 d = p - uWiper[i * 3], x = uWiper[i * 3 + 1], y = uWiper[i * 3 + 2]; if (abs(dot(d, y)) > .06) continue;
    float r = length(d), a = atan(dot(d, cross(y, x)), dot(d, x)), in_ = smoothstep(uReach.x - .002, uReach.x + .002, r) * smoothstep(uReach.y + .002, uReach.y - .002, r) * step(0., a) * step(a, ${SWEEP.toFixed(3)});
    float go = acos(clamp(1. - 2. * a / ${SWEEP.toFixed(3)}, -1., 1.)) / 6.2831853 * uWipe.y, back = uWipe.y - go, t = uWipe.x, since = t > back ? t - back : t > go ? t - go : t + uWipe.z - back;
    if (in_ > 0.) best = vec2(mix(1., smoothstep(.05, 2.2, since), in_), in_ * exp(-since * 2.4) * (.25 + .75 * smoothstep(.45, .8, textureLod(uDetailD, vec3(r * 5., a * .6, 5.), 1.).r)));
  }
  return best;
}
/** Layers too fine for the screen fade out instead of flickering. */
float clear(float size, float pix) { return smoothstep(1.6, 4.5, size / pix); }
void main() {
  vec2 sc = gl_FragCoord.xy / uScreen;
  vec3 N = normalize(vNrm), V = normalize(uEye - vPos); if (dot(N, V) < 0.) N = -N; float NV = max(dot(N, V), .02), seal = vMap.x * .6;
  if (vMat == 53) { outColor = vec4(mirror(vPos, reflect(-V, N), .1, 1., uInside) * (.035 + .5 * pow(1. - NV, 4.)) + vec3(.0035, .0050, .0042) * uKey, .70) * uWhole; return; } // a visor's smoked plate
  vec2 at = vUv * 8.;
  // Tangents of the glass, for everything that is measured on it.
  vec3 px = dFdx(vPos), py = dFdy(vPos), r1 = cross(py, N), r2 = cross(N, px); vec2 ux = dFdx(at), uy = dFdy(at); vec3 T = normalize(r1 * ux.x + r2 * uy.x), B = normalize(r1 * ux.y + r2 * uy.y); float pix = max(length(ux), length(uy));
  // Two faces, each mirrors its share; a little less than all of it at the flattest, or the far end of the canopy shuts.
  vec3 R = reflect(-V, N); float F = .043 + .957 * pow(1. - NV, 5.), both = min(1. - (1. - F) * (1. - F), .42);
  float low = beside(vPos); vec3 seen = mirror(vPos, R, .45, 1., uInside * (.10 + .90 * low)); vec4 dash = dashIn(vPos, R), page = vec4(0.); seen = mix(seen, dash.rgb, dash.a);
  if (low > .01) { page = mix(pagesIn(vPos, R), pagesIn(vPos + N * .021, R), .38) * low; seen = seen * (1. - page.a) + page.rgb * uDisplay; } // two faces: a second, fainter edge beside the first
  vec3 col = seen * both; float cover = min(both * .75, .16) + .02;
  // At the seal one looks into the thickness of the pane: a green edge, and a thread of light in it.
  float rim = exp(-seal / .006), thread = exp(-pow((seal - .0042) / .0011, 2.)); col += outside(N) * (vec3(.035, .060, .048) * rim + .16 * thread); cover += .34 * rim * (1. - cover);
  float s = max(dot(-V, uKeyDir), 0.); vec2 toSun = vec2(dot(uKeyDir + V * s, T), dot(uKeyDir + V * s, B)); toSun /= max(length(toSun), 1e-4);
  vec4 film = texture(uDetailD, vec3(at * .9, 1.)), smear = texture(uDetailD, vec3(at.yx * vec2(.55, 2.1) + .3, 5.));
  float glare = uHalo.x * pow(s, ${HALO.wide.toFixed(1)}) + uHalo.y * pow(s, ${HALO.near.toFixed(1)});
  float line = scratches(texture(uHair, at / HAIR_M), toSun, 1.) + .8 * scratches(texture(uHair, at.yx * vec2(1., -1.) / (HAIR_M * .61) + .37), toSun, -1.); // the second time a quarter turned
  float haze = pow(s, ${HALO.haze.toFixed(1)}); col += uKey * (line * glare + uHalo.z * haze * (.25 + .55 * smoothstep(.45, 1., film.a) + .20 * smear.g)); // dust: a breath of light close round the sun, never a veil over the land
  float spot = specks(at, pix) * smoothstep(.966, .935, V.z); col += uKey * spot * (.003 + uHalo.w * haze); cover += .10 * spot * (1. - cover); // none within fifteen degrees of the sight, and before a clear sky no more than a breath
  vec3 soft = max(vec3(0.), uL0 + uLx * N.x + uLy * N.y + uLz * N.z) * uSky; // what lights ice and mist from outside
  float wet = uState.x, ice = uState.y, mist = uState.z;
#ifdef WEATHER
  float t = uState.w, skin = 0., band = 0.; vec2 blade = vec2(1., 0.);
  if (wet > .003) { // water in motion lies on the glass as a skin: bands of it run aft and pull the picture sideways
    skin = texture(uDetailD, vec3(at.x * 8.3, at.y * .42 - t * .55, 1.)).a; band = texture(uDetailD, vec3(at.x * 2.9 + .4, at.y * .21 - t * .34, 1.)).a; blade = wiped(vPos); wet *= blade.x;
  }
  if (wet > .003 || blade.y > .003) {
    // Standing drops while slow, runners when fast. The large ones swallow the small: big drops, two widths of runners, middling and small drops.
    float fast = uFast; vec3 drop = vec3(0.);
    for (int i = 0; i <= 4 * uOne && drop.z <= 0.; i++) {
      bool big = i == 0, mid = i == 3; float k = clear(big ? .006 : i < 3 ? .0026 : mid ? .0030 : .0014, pix); if (k <= 0. || (big && fast >= 1.)) continue;
      if (i == 1 || i == 2) { bool wide = i == 1; drop = runners(at + vec2(wide ? 0. : .0061, 0.), wide ? .0135 : .0085, wet * (wide ? .25 + .95 * fast : .10 + .50 * fast), wide ? 5. : 23., t * (wide ? 1. : 1.37)); }
      else drop = beads(at + (big ? 5.3 : mid ? 1.7 : 0.), big ? .021 : mid ? .0100 : .0048, wet * (big ? .34 * (1. - fast) : mid ? .62 - .50 * fast : 1.1 - .80 * fast), big ? 41. : mid ? 17. : 3., t * (big ? .5 : mid ? .7 : 1.));
      drop.z *= k;
    }
    float thick = fast * smoothstep(.42, .78, .55 * skin + .45 * band);
    float film_ = min(wet * (.24 + 1.1 * thick) + blade.y * .55, .85); vec2 pull = vec2(dot(T, uRight), dot(T, uTop)) * (skin - .5) * .010 * fast;
    vec3 behind = textureLod(uPicture, clamp(sc + pull * vec2(uScreen.y / uScreen.x, 1.), .002, .998), 1.2 + .8 * thick).rgb; col = mix(col, behind * (1. - .10 * thick), film_); cover = mix(cover, 1., film_); // a wet pane is never quite clear
    if (drop.z > 0.) { // a small lens: the world upside down, so its upper rim holds the dark ground and its lower one the sky
      float r = min(length(drop.xy), 1.); vec3 n = normalize(N * -.9 + (T * drop.x + B * drop.y) * 1.2), ray = -V - (T * drop.x + B * drop.y) * (.35 + 1.1 * r * r);
      vec2 shift = vec2(dot(T, uRight) * drop.x + dot(B, uRight) * drop.y, dot(T, uTop) * drop.x + dot(B, uTop) * drop.y) * -(.05 + .10 * r);
      vec3 near = textureLod(uPicture, clamp(sc + shift * vec2(uScreen.y / uScreen.x, 1.), .002, .998), .8 + 1.4 * r).rgb, wide = outside(normalize(ray)); float day = clamp(dot(uHorizon, vec3(2.)), 0., 1.);
      vec3 lens = mix(near, wide, day * smoothstep(.15, .75, r)) * (1. - .24 * smoothstep(.72, 1., r)); vec3 h = normalize(uKeyDir + V); lens += uKey * pow(max(dot(-n, h), 0.), 260.) * 5.;
      col = mix(col, lens, drop.z); cover = mix(cover, 1., drop.z);
    }
  }
  if (ice > .003) { // ferns grow in from the seal and leave the middle free
    vec4 near = texture(uDetailD, vec3(at * 9.77, 8.)), large = texture(uDetailD, vec3(at.yx * 3.9 + .37, 8.)); float reach = ice * .125, edge = seal + (film.a - .5) * .09, in_ = smoothstep(reach, reach * .25, edge);
    float fern = max(large.r, near.r * .8), k = clamp(in_ * in_ * .55 * (.55 + .45 * near.a) + fern * smoothstep(reach * 1.25, reach * .55, edge + (1. - fern) * .035) * .85, 0., .94) * min(1., ice * 3.);
    vec3 frost = soft * (.42 + .40 * fern) + uKey * (.015 + .05 * fern + .16 * pow(s, 5.)); col = mix(col, frost, k); cover = mix(cover, 1., k);
  }
  if (mist > .003) { float k = mist * smoothstep(.24, .0, seal + (film.a - .5) * .03) * smoothstep(.10, -.16, vPos.y) * .62; col = mix(col, soft * .62 + uKey * .02, k); cover = mix(cover, 1., k); }
#endif
  outColor = vec4(col, cover) * uWhole;
}`;

/** Half the picture, four pixels averaged into one: what the drops look at. */
const HALF = `precision highp float; uniform sampler2D uFull; out vec4 o;
void main() { ivec2 p = ivec2(gl_FragCoord.xy) * 2; vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += min(texelFetch(uFull, p + ivec2(i & 1, i >> 1), 0).rgb, vec3(24.)); o = vec4(c * .25, 1.); }`;
const sceneOf = (geometry, material) => {
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  const s = new Scene();
  s.matrixWorldAutoUpdate = false;
  s.add(mesh);
  return s;
};

export class CanopyGlass {
  /** wiper: from where to where the blades reach, metres from their pivots, and how both stand when parked (pivot, way, axis); null: there are none. */
  constructor(geometry, shared, wiper, reversed, parts) {
    this.state = createGlassState();
    this.wiper = wiper ? createWiper() : null;
    this.uniforms = { ...shared, uPicture: { value: null }, uScreen: { value: new Vector2() }, uState: { value: new Float32Array(4) }, uSky: { value: 1 }, uInside: { value: 1 }, uFast: { value: 0 }, uWhole: { value: 1 }, uOne: { value: 1 }, uHair: { value: null }, uDash: { value: null }, uDashDepth: { value: null }, uDashTo: { value: new Matrix4() }, uDashAt: { value: new Vector4() }, uDashZ: { value: new Vector3() }, uHalo: { value: new Vector4(HALO.deep, HALO.close, HALO.veil, HALO.mote) }, uWipe: { value: new Float32Array(4) }, uWiper: { value: wiper ? wiper.stands : Array.from({ length: 6 }, () => new Vector3()) }, uReach: { value: new Vector2(...(wiper?.reach ?? [0, 0])) }, uRight: { value: new Vector3() }, uTop: { value: new Vector3() }, uViewProj: { value: new Matrix4() } };
    const make = (name, defines) => new RawShaderMaterial({ name, glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, defines: { PARTS: parts, ...defines }, side: DoubleSide, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
    this.materials = [make('canopy', {}), make('canopy-weather', { WEATHER: 1 })];
    this.half = new WebGLRenderTarget(8, 8, { type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
    this.uniforms.uPicture.value = this.half.texture;
    this.quad = new PlaneGeometry(2, 2);
    this.materials.push(new RawShaderMaterial({ name: 'canopy-half', glslVersion: GLSL3, vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: HALF, uniforms: { uFull: { value: null } }, depthTest: false, depthWrite: false }));
    // What stands in the cabin's slice of the depth is the cabin. An alpha below 0, which nothing else writes into the rebuilt picture, tells the display stage how far lamps light it (rodsSee in image/display.js).
    this.materials.push(new RawShaderMaterial({ name: 'canopy-cabin', glslVersion: GLSL3, vertexShader: `in vec3 position; void main() { gl_Position = vec4(position.xy, ${(reversed ? DEPTH_MIN : 1 - 2 * DEPTH_MIN).toFixed(4)}, 1.); }`, fragmentShader: 'precision highp float; uniform float uNight; out vec4 o; void main() { o = vec4(0., 0., 0., -uNight); }', uniforms: { uNight: { value: 0 } }, depthFunc: GreaterEqualDepth, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: ZeroFactor }));
    this.scenes = this.materials.map((m, i) => sceneOf(i < 2 ? geometry : this.quad, m));
    this.camera = new OrthographicCamera();
    this.rainy = 0; // 0 while the weather's program is on its way, then up to 1 in a second
  }

  /** The weather on the glass is a long program: the seat never waits for it, drops fade in once it is there. */
  prepare(gl, signal) {
    this.comb(gl);
    Promise.all(this.scenes.slice(1).map((s) => compileSceneAsync(gl, s, this.camera, s, { signal }))).then(() => { this.rainy = 1e-3; }, (error) => { if (error.name !== 'AbortError') console.error('canopy weather', error); });
  }

  /** The hair scratches: drawn once a renderer, and again after a lost context. */
  comb(gl) { hairOf(gl).then((tile) => { this.uniforms.uHair.value = tile; }, (error) => console.error('canopy hair', error)); }

  /** Is anything on the glass that bends or hides the view? */
  get weather() { const { wet, ice, frost, mist } = this.state; return this.rainy > 0 && Math.max(wet, ice, frost, mist) > 0.003; }

  step(dt, air, airspeed) {
    if (this.rainy > 0) this.rainy = Math.min(1, this.rainy + dt);
    this.uniforms.uFast.value = Math.min(1, Math.max(0, (airspeed - 40) / 90));
    stepGlass(this.state, dt, { rain: Math.max(air.rain, 0.6 * air.snow), inCloud: air.inCloud, tempC: air.tempC, humid: air.humid, airspeed });
    const w = this.wiper;
    if (w) { stepWiper(w, dt, this.state.wet * this.rainy); this.uniforms.uWipe.value.set([w.t, w.stroke, w.before, 1]); }
  }

  /** Blends the canopy onto the picture in `target`, whose depth still holds the cabin in front of it. whole: below 1 it fades (through.js). */
  draw(gl, target, viewProj, { lift, night }, whole = 1) {
    const { state, uniforms: u, half } = this;
    u.uWhole.value = whole;
    const { width, height } = target;
    const k = this.rainy;
    u.uState.value.set([state.wet * k, Math.max(state.ice, state.frost) * k, state.mist * k, state.run]);
    u.uScreen.value.set(width, height);
    // The cabin's shade is lifted for the eye. Neither the outside of the glass is, nor by day the cabin mirrored in it: that would lie over the ground like a veil.
    u.uSky.value = 1 / lift;
    u.uInside.value = u.uSky.value + (1 - u.uSky.value) * night;
    u.uViewProj.value.copy(viewProj);
    // The screen's right and up in cabin axes, for the way a drop bends the picture.
    const e = viewProj.elements;
    u.uRight.value.set(e[0], e[4], e[8]).normalize();
    u.uTop.value.set(e[1], e[5], e[9]).normalize();
    const old = gl.getRenderTarget();
    const auto = gl.autoClear;
    gl.autoClear = false;
    if (k > 0 && state.wet > 0.003) {
      if (half.width !== width >> 1 || half.height !== height >> 1) half.setSize(width >> 1, height >> 1);
      this.materials[2].uniforms.uFull.value = target.texture;
      gl.setRenderTarget(half);
      gl.render(this.scenes[2], this.camera);
      this.materials[2].uniforms.uFull.value = null;
    }
    gl.setRenderTarget(target);
    if (night > 0) { this.materials[3].uniforms.uNight.value = night; gl.render(this.scenes[3], this.camera); }
    inBand(gl, () => gl.render(this.scenes[this.weather ? 1 : 0], this.camera));
    gl.setRenderTarget(old);
    gl.autoClear = auto;
  }

  dispose() { for (const m of this.materials) m.dispose(); this.half.dispose(); this.quad.dispose(); }
}
