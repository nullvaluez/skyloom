import { ExternalTexture, GLSL3, Mesh, NoColorSpace, OrthographicCamera, PlaneGeometry, RawShaderMaterial, RED_GREEN_RGTC2_Format, RGBA_BPTC_Format, RGBAFormat, RGBAIntegerFormat, Scene, SRGBColorSpace, UnsignedIntType, WebGLRenderTarget } from 'three';
import { compileSceneAsync } from '../../compile-scene-safe.js';
import { budgetK } from '../../harness-budget.js';
import { fetchAgain } from '../fetch-again.js';

/**
 * The pictures of a cabin: the light of a first edition, the five of a second one's surface (docs/finish-line/cockpit-v2.md),
 * 4096 wide. They do not wait in the line of the world's texture packs (28 s in the game). A worker only decodes
 * them; the graphics card makes the smaller sizes and the blocks, in a few milliseconds where four processor threads
 * took half a minute. The blocks never visit the game's own thread: they go from the picture they were drawn into
 * through a buffer on the card into the texture that stays. Same blocks as bcn.js: BC7 mode 6, and BC5 for the normals.
 */
export const VERT = 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }';
const HEAD = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uSource; uniform int uLevel, uRow; uniform float uCurve; layout(location = 0) out highp uvec4 outBlock; vec4 px[16];
void load() {
  ivec2 at = (ivec2(gl_FragCoord.xy) + ivec2(0, uRow)) * 4, last = textureSize(uSource, uLevel) - 1;
  for (int i = 0; i < 16; i++) { vec4 c = texelFetch(uSource, min(at + ivec2(i & 3, i >> 2), last), uLevel); if (uCurve > .5) c.rgb = mix(c.rgb * 12.92, 1.055 * pow(c.rgb, vec3(1. / 2.4)) - .055, step(.0031308, c.rgb)); px[i] = c * 255.; }
}`;
/** One block of colours on the line that fits it best: sixteen steps between two ends, all four channels at once. */
export const BC7 = /* glsl */ `${HEAD}
const float STEP[16] = float[16](0., 4., 9., 13., 17., 21., 26., 30., 34., 38., 43., 47., 51., 55., 60., 64.);
/** An end is seven bits a channel and one low bit they share. */
ivec4 stored(vec4 e) { e = clamp(e, 0., 255.); vec4 a = floor(e * .5 + .5) * 2. - e, b = floor(e * .5) * 2. + 1. - e; int p = dot(a, a) < dot(b, b) ? 0 : 1; return clamp(ivec4(floor((e - float(p)) * .5 + .5)), 0, 127) * 2 + p; }
float fit(ivec4 from, ivec4 to, out int step_[16]) {
  vec4 a = vec4(from), d = vec4(to) - a; float l = dot(d, d), k = 15. / max(l, 1e-6), off = 0.;
  for (int i = 0; i < 16; i++) { int n = int(clamp(dot(px[i] - a, d) * k, 0., 15.) + .5); step_[i] = n; vec4 e = a + d * (STEP[n] / 64.) - px[i]; off += dot(e, e); }
  return off;
}
void main() {
  load();
  vec4 mean = vec4(0.); for (int i = 0; i < 16; i++) mean += px[i] / 16.;
  mat4 m = mat4(0.); for (int i = 0; i < 16; i++) { vec4 d = px[i] - mean; m += outerProduct(d, d); }
  vec4 spread = vec4(m[0][0], m[1][1], m[2][2], m[3][3]); float top = max(max(spread.x, spread.y), max(spread.z, spread.w));
  vec4 way = top == spread.x ? m[0] : top == spread.y ? m[1] : top == spread.z ? m[2] : m[3];
  ivec4 a, b; int best[16]; float off;
  if (top < .5) { a = b = stored(mean); off = fit(a, b, best); }
  else {
    for (int i = 0; i < 4; i++) { way = m * way; vec4 s = abs(way); way /= max(max(max(s.x, s.y), max(s.z, s.w)), 1e-20); }
    way /= sqrt(dot(way, way)); float lo = 1e9, hi = -1e9; for (int i = 0; i < 16; i++) { float t = dot(px[i] - mean, way); lo = min(lo, t); hi = max(hi, t); }
    a = stored(mean + way * lo); b = stored(mean + way * hi); off = fit(a, b, best);
    for (int turn = 0; turn < 2 && off > 48.; turn++) { // with the steps known, the ends that suit them best
      float uu = 0., uv = 0., vv = 0.; vec4 x = vec4(0.), y = vec4(0.);
      for (int i = 0; i < 16; i++) { float v = STEP[best[i]] / 64., u = 1. - v; uu += u * u; uv += u * v; vv += v * v; x += u * px[i]; y += v * px[i]; }
      float det = uu * vv - uv * uv; if (det < 1e-4) break;
      ivec4 c = stored((vv * x - uv * y) / det), d = stored((uu * y - uv * x) / det); int now[16]; float e = fit(c, d, now); if (e >= off) break;
      off = e; a = c; b = d; best = now;
    }
  }
  int turned = best[0] > 7 ? 15 : 0; if (turned > 0) { ivec4 c = a; a = b; b = c; } // the first step is stored in three bits
  uvec4 A = uvec4(a), B = uvec4(b), q = A >> 1, r = B >> 1;
  outBlock = uvec4(0x40u | q.r << 7 | r.r << 14 | q.g << 21 | r.g << 28, r.g >> 4 | q.b << 3 | r.b << 10 | q.a << 17 | r.a << 24 | (A.r & 1u) << 31, (B.r & 1u) | uint(best[0] ^ turned) << 1, uint(best[8] ^ turned));
  for (int i = 1; i < 8; i++) { outBlock.z |= uint(best[i] ^ turned) << (4 * i); outBlock.w |= uint(best[i + 8] ^ turned) << (4 * i); }
}`;
/** Two channels, each with ends of its own and eight steps between them. */
export const BC5 = /* glsl */ `${HEAD}
uvec2 channel(int c) {
  float hi = 0., lo = 255.; for (int i = 0; i < 16; i++) { float v = floor(px[i][c] + .5); hi = max(hi, v); lo = min(lo, v); }
  uvec2 w = uvec2(uint(hi) | uint(lo) << 8, 0u); if (hi <= lo) return w;
  for (int i = 0; i < 16; i++) { int t = int((hi - px[i][c]) * 7. / max(hi - lo, 1.) + .5), bit = 16 + i * 3; uint code = t <= 0 ? 0u : t >= 7 ? 1u : uint(t + 1); if (bit < 32) { w.x |= code << bit; if (bit > 29) w.y |= code >> (32 - bit); } else w.y |= code << (bit - 32); }
  return w;
}
void main() { load(); outBlock = uvec4(channel(0), channel(1)); }`;

const ROWS = 1024, SLICE = 4 << 20; // rows of the picture one drawing turns into blocks; bytes that go to the card at once
const breathe = () => new Promise((resolve) => { requestAnimationFrame(resolve); });
/** A little of it a picture, more behind the loading curtain (harness-budget.js). */
let since = 0;
const turn = async () => { if (performance.now() - since > 2 * budgetK()) { await breathe(); since = performance.now(); } };

const presses = new WeakMap(); // renderer -> promise of the two programs and what they need; they stay for the next cabin
function press(renderer) {
  if (!presses.has(renderer)) presses.set(renderer, (async () => {
    const gl = renderer.getContext(), bptc = gl.getExtension('EXT_texture_compression_bptc'), rgtc = gl.getExtension('EXT_texture_compression_rgtc');
    if (!bptc || !rgtc) return null; // then the pictures stay as they come
    const uniforms = { uSource: { value: null }, uLevel: { value: 0 }, uRow: { value: 0 }, uCurve: { value: 0 } }, quad = new PlaneGeometry(2, 2), camera = new OrthographicCamera();
    const [colour, normal] = [['skin-bc7', BC7], ['skin-bc5', BC5]].map(([name, fragmentShader]) => { const mesh = new Mesh(quad, new RawShaderMaterial({ name, glslVersion: GLSL3, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false })), scene = new Scene(); mesh.frustumCulled = false; scene.add(mesh); return scene; });
    const target = new WebGLRenderTarget(1024, ROWS / 4, { format: RGBAIntegerFormat, type: UnsignedIntType, internalFormat: 'RGBA32UI', depthBuffer: false });
    await Promise.all([colour, normal].map((s) => compileSceneAsync(renderer, s, camera, s, {})));
    return { uniforms, camera, target, buffer: null, bytes: 0, srgb: bptc.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT, plain: bptc.COMPRESSED_RGBA_BPTC_UNORM_EXT, two: rgtc.COMPRESSED_RED_GREEN_RGTC2_EXT, colour, normal };
  })());
  return presses.get(renderer);
}

const decode = (message) => new Promise((resolve, reject) => {
  const worker = new Worker(new URL('./skin.worker.js', import.meta.url), { type: 'module' }), done = (settle, value) => { worker.terminate(); settle(value); };
  worker.onmessage = ({ data }) => (data.error ? done(reject, new Error(`cockpit skin ${data.error}`)) : done(resolve, data.pixels));
  worker.onerror = (e) => done(reject, new Error(`cockpit skin: ${e.message || 'no worker'}`));
  worker.postMessage(message);
});

function texture(renderer, m, internal) {
  const gl = renderer.getContext(), handle = gl.createTexture(), levels = Math.floor(Math.log2(Math.max(m.w, m.h))) + 1;
  renderer.state.bindTexture(gl.TEXTURE_2D, handle);
  gl.texStorage2D(gl.TEXTURE_2D, levels, internal, m.w, m.h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const far = gl.getExtension('EXT_texture_filter_anisotropic');
  if (far) gl.texParameterf(gl.TEXTURE_2D, far.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(renderer.capabilities.getMaxAnisotropy(), m.aniso ?? 8));
  renderer.state.unbindTexture();
  return { handle, levels };
}
const wrapped = (handle, m, name, format) => {
  const t = new ExternalTexture(handle);
  t.name = name; t.format = format; t.colorSpace = m.kind === 'color' ? SRGBColorSpace : NoColorSpace; t.flipY = false; t.image = { width: m.w, height: m.h, depth: 1 };
  return t;
};

/** One picture onto the card, and as blocks into the texture that stays. */
async function lay(renderer, it, m, name, pixels, gone) {
  const gl = renderer.getContext(), { state } = renderer, colour = m.kind === 'color', plain = texture(renderer, m, colour ? gl.SRGB8_ALPHA8 : gl.RGBA8);
  const row = m.w * 4, rows = Math.max(4, Math.floor(SLICE / row));
  for (let y = 0; y < m.h && !gone(); y += rows) {
    state.bindTexture(gl.TEXTURE_2D, plain.handle);
    state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, m.w, Math.min(rows, m.h - y), gl.RGBA, gl.UNSIGNED_BYTE, pixels, y * row);
    state.unbindTexture();
    await turn();
  }
  state.bindTexture(gl.TEXTURE_2D, plain.handle); gl.generateMipmap(gl.TEXTURE_2D); state.unbindTexture();
  const source = wrapped(plain.handle, m, name, RGBAFormat);
  if (!it || m.raw) return source;
  const internal = colour ? it.srgb : m.kind === 'normal' ? it.two : it.plain, made = texture(renderer, m, internal);
  for (let level = 0; level < plain.levels && !gone(); level++) {
    const w = Math.max(1, m.w >> level), h = Math.max(1, m.h >> level), wide = Math.max(1, (w + 3) >> 2);
    for (let y = 0; y < h && !gone(); y += ROWS) {
      const n = Math.min(ROWS, h - y), high = Math.max(1, (n + 3) >> 2), bytes = wide * high * 16, { uniforms: u, target } = it;
      u.uSource.value = source; u.uLevel.value = level; u.uRow.value = y >> 2; u.uCurve.value = Number(colour);
      const old = renderer.getRenderTarget(), auto = renderer.autoClear;
      target.viewport.set(0, 0, wide, high); target.scissor.set(0, 0, wide, high);
      renderer.autoClear = false; renderer.setRenderTarget(target); renderer.render(m.kind === 'normal' ? it.normal : it.colour, it.camera);
      if (!it.buffer) { it.buffer = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, it.buffer); gl.bufferData(gl.PIXEL_PACK_BUFFER, 1024 * (ROWS / 4) * 16, gl.STREAM_COPY); } else gl.bindBuffer(gl.PIXEL_PACK_BUFFER, it.buffer);
      gl.readPixels(0, 0, wide, high, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); renderer.setRenderTarget(old); renderer.autoClear = auto; u.uSource.value = null;
      state.bindTexture(gl.TEXTURE_2D, made.handle); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, it.buffer);
      gl.compressedTexSubImage2D(gl.TEXTURE_2D, level, 0, y, w, n, internal, bytes, 0);
      gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); state.unbindTexture();
      await turn();
    }
  }
  gl.deleteTexture(plain.handle);
  return wrapped(made.handle, m, name, m.kind === 'normal' ? RED_GREEN_RGTC2_Format : RGBA_BPTC_Format);
}

/** The pictures of `/finish/cockpit/<id>-skin/` or `-map/`: { maps: { col, nrm, orm, sky, lamp } or { light }: each a list of one texture }. Resolves when all of them may be sampled. */
export async function openSkin(url, renderer) {
  const base = url.slice(0, url.lastIndexOf('/') + 1), at = (file) => new URL(base + file, window.location.href).href, maps = {}; let left = false;
  const it = press(renderer);
  const { maps: list } = await fetchAgain(url, 'json');
  const drop = () => { left = true; for (const [t] of Object.values(maps)) renderer.getContext().deleteTexture(t.sourceTexture); };
  try {
    await Promise.all(Object.entries(list).map(async ([name, m]) => {
      const pixels = await decode({ file: at(m.files[0]), alpha: m.alpha ? at(m.alpha[0]) : null, planes: m.planes, w: m.w, h: m.h });
      maps[name] = [await lay(renderer, await it, m, `${url}#${name}`, pixels, () => left)];
    }));
  } catch (error) { drop(); throw error; }
  return { maps, dispose: drop };
}
