import { DepthTexture, FloatType, FramebufferTexture, HalfFloatType, LinearFilter, NearestFilter, Scene, Vector2, Vector4, WebGLRenderTarget } from 'three';

/**
 * Depth and picture as textures for the volumes, copied from the target they are about to be drawn into. Only the
 * rectangle they cover: at 5120 wide the whole picture would cost more than the volumes themselves. And a small
 * target for what is soft enough to be marched at half size.
 */
const size = new Vector2();
let copy = null;
let picture = null;
export const DEPTH = { uDepth: { value: null }, uDepthAt: { value: new Vector2() } };

const WIDE = 2048; // px: an aircraft from FLIGHT's camera on the widest screen, so that nothing is made anew in flight
const HIGH = 1024;

/** rect: [x, y, w, h] in pixels of the bound target, already inside it. */
export function grabDepth(renderer, [x, y, w, h]) {
  const gl = renderer.getContext();
  const target = renderer.getRenderTarget();
  const W = Math.min(2 ** Math.ceil(Math.log2(Math.max(WIDE, w))), 8192);
  const H = Math.min(2 ** Math.ceil(Math.log2(Math.max(HIGH, h))), 4096);
  if (!copy || copy.width < w || copy.height < h) {
    copy?.depthTexture.dispose();
    copy?.dispose();
    const depthTexture = new DepthTexture(W, H, FloatType);
    depthTexture.minFilter = depthTexture.magFilter = NearestFilter;
    copy = new WebGLRenderTarget(W, H, { depthTexture });
    renderer.initRenderTarget(copy);
    renderer.setRenderTarget(copy); // makes three build the framebuffer with its depth
    renderer.setRenderTarget(target);
  }
  const from = renderer.properties.get(target).__webglFramebuffer;
  const to = renderer.properties.get(copy).__webglFramebuffer;
  const { state } = renderer;
  state.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
  state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
  gl.blitFramebuffer(x, y, x + w, y + h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  state.bindFramebuffer(gl.FRAMEBUFFER, from);
  DEPTH.uDepth.value = copy.depthTexture;
  DEPTH.uDepthAt.value.set(x, y);
}

/** What stands behind, for hot air to bend. */
export const PICTURE = { uPicture: { value: null }, uPictureAt: { value: new Vector2() } };
export function grabPicture(renderer, [x, y, w, h]) {
  if (!picture || picture.image.width < w || picture.image.height < h) {
    picture?.dispose();
    picture = new FramebufferTexture(128 * Math.ceil(Math.max(WIDE, w) / 128), 128 * Math.ceil(Math.max(HIGH, h) / 128));
    Object.assign(picture, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter });
  }
  renderer.copyFramebufferToTexture(picture, PICTURE.uPictureAt.value.set(x, y));
  PICTURE.uPicture.value = picture;
}

/** What was marched in a target of its own: the corner of the picture it covers and how large it is, in pixels of the picture; how many of those one of its pixels is wide. */
export const HALF = { uHalf: { value: null }, uFrame: { value: new Vector4(0, 0, 1, 1) }, uWhole: { value: new Vector2(1, 1) }, uStep: { value: 1 } };
const FINE = 1.7e6; // px: up to here it is marched pixel for pixel
let half = null;
const holder = new Scene();
holder.matrixWorldAutoUpdate = false;
function makeHalf(W, H) {
  if (half && half.width >= W && half.height >= H) return;
  const wide = 64 * Math.ceil(Math.max(half?.width ?? WIDE, W) / 64);
  const high = 64 * Math.ceil(Math.max(half?.height ?? HIGH, H) / 64);
  half?.dispose();
  half = new WebGLRenderTarget(wide, high, { type: HalfFloatType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter });
  half.texture.name = 'effects-half';
  half.scissorTest = true;
}

/** Asks for the program such a mesh is drawn with here; true as soon as it is linked. */
export function readySmall(renderer, mesh, camera) {
  if (!mesh.userData.asked) {
    mesh.userData.asked = true;
    makeHalf(1, 1);
    holder.children = [mesh];
    mesh.visible = true;
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(half);
    renderer.compile(holder, camera);
    renderer.setRenderTarget(target);
    mesh.visible = false;
    return false;
  }
  return renderer.properties.get(mesh.material).currentProgram?.isReady() !== false;
}

/** Draws meshes one over the other into the small target; their shaders map themselves there with HALF_GLSL. coarse: at half size in any case. Leaves the bound target bound. */
export function drawSmall(renderer, meshes, camera, [x, y, w, h], coarse = false) {
  const target = renderer.getRenderTarget();
  // An aircraft that comes nearer does not change back and forth between the two.
  const step = coarse || w * h > (HALF.uStep.value === 1 ? FINE : 0.8 * FINE) || w > WIDE || h > HIGH ? 2 : 1;
  const W = Math.ceil(w / step);
  const H = Math.ceil(h / step);
  makeHalf(W, H);
  half.viewport.set(0, 0, W, H);
  half.scissor.set(0, 0, W, H);
  HALF.uStep.value = step;
  HALF.uHalf.value = half.texture;
  HALF.uFrame.value.set(x, y, step * W, step * H);
  if (target) HALF.uWhole.value.set(target.width, target.height); else renderer.getDrawingBufferSize(HALF.uWhole.value);
  const { autoClear } = renderer;
  const alpha = renderer.getClearAlpha();
  renderer.setClearAlpha(0);
  renderer.autoClear = true;
  renderer.setRenderTarget(half);
  for (const mesh of meshes) {
    holder.children = [mesh];
    mesh.visible = true;
    renderer.render(holder, camera);
    mesh.visible = false;
    renderer.autoClear = false;
  }
  renderer.setRenderTarget(target);
  renderer.autoClear = autoClear;
  renderer.setClearAlpha(alpha);
}
export const HALF_GLSL = /* glsl */ `
uniform vec4 uFrame; uniform vec2 uWhole;
vec4 halfPlace(vec4 p){ p.xy = ((p.xy + p.w) * .5 * uWhole - uFrame.xy * p.w) / uFrame.zw * 2. - p.w; return p; }`;

/** The pixels a box in body metres covers, as [x, y, w, h], clipped; null when it is not in the picture. */
const corner = { x: 0, y: 0, z: 0, w: 0 };
export function screenRect(renderer, lo, hi, matrixWorld, camera, out) {
  const target = renderer.getRenderTarget();
  if (target) size.set(target.width, target.height); else renderer.getDrawingBufferSize(size);
  const m = matrixWorld.elements; const v = camera.matrixWorldInverse.elements; const p = camera.projectionMatrix.elements;
  let x0 = 1; let y0 = 1; let x1 = -1; let y1 = -1;
  for (let i = 0; i < 8; i++) {
    const x = i & 1 ? hi[0] : lo[0]; const y = i & 2 ? hi[1] : lo[1]; const z = i & 4 ? hi[2] : lo[2];
    const wx = m[0] * x + m[4] * y + m[8] * z + m[12]; const wy = m[1] * x + m[5] * y + m[9] * z + m[13]; const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
    corner.x = v[0] * wx + v[4] * wy + v[8] * wz + v[12]; corner.y = v[1] * wx + v[5] * wy + v[9] * wz + v[13]; corner.z = v[2] * wx + v[6] * wy + v[10] * wz + v[14];
    if (corner.z > -0.5) { x0 = y0 = -1; x1 = y1 = 1; break; } // beside or behind the eye: all of it
    const nx = (p[0] * corner.x + p[8] * corner.z) / -corner.z; const ny = (p[5] * corner.y + p[9] * corner.z) / -corner.z;
    x0 = Math.min(x0, nx); x1 = Math.max(x1, nx); y0 = Math.min(y0, ny); y1 = Math.max(y1, ny);
  }
  const l = Math.max(0, Math.floor((x0 * 0.5 + 0.5) * size.x) - 1); const b = Math.max(0, Math.floor((y0 * 0.5 + 0.5) * size.y) - 1);
  const r = Math.min(size.x, Math.ceil((x1 * 0.5 + 0.5) * size.x) + 1); const t = Math.min(size.y, Math.ceil((y1 * 0.5 + 0.5) * size.y) + 1);
  if (r <= l || t <= b) return null;
  out[0] = l; out[1] = b; out[2] = r - l; out[3] = t - b;
  return out;
}

/** GLSL: how far the ray may run before it meets something solid. row = third row of view x model, z = projection [2][2] and [3][2]. */
export const DEPTH_GLSL = /* glsl */ `
uniform highp sampler2D uDepth;
uniform vec2 uDepthAt;
#ifdef HALF_SIZE
  uniform int uStep; uniform vec4 uFrame;
#endif
float solidAt(vec3 d, vec3 row, vec2 z){
  #ifdef HALF_SIZE
    float e = texelFetch(uDepth, ivec2(gl_FragCoord.xy) * uStep + ivec2(uFrame.xy - uDepthAt), 0).r;
  #else
    float e = texelFetch(uDepth, ivec2(gl_FragCoord.xy - uDepthAt), 0).r;
  #endif
  #ifndef USE_REVERSED_DEPTH_BUFFER
    e = e * 2. - 1.;
  #endif
  return z.y / ((e + z.x) * max(-dot(row, d), 1e-5));
}`;
