import { BufferAttribute, BufferGeometry, CustomBlending, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, RawShaderMaterial, RepeatWrapping, Scene, WebGLRenderTarget } from 'three';
import { compileSceneAsync } from '../../compile-scene-safe.js';

/**
 * The hair scratches of a polished canopy, drawn once into a tile of twenty centimetres: thousands of fine lines, each with
 * the way it runs. rg: that way as a double angle, so that both ends are the same and neighbours can be averaged; its
 * length and b say how deep the line is. A line shines only while it lies across the way to a light (glass.js).
 */
export const HAIR_M = 0.205;
const SIZE = 1024, LINES = 3600;

const VERT = /* glsl */ `
precision highp float; in vec4 aLine; in vec4 aLook; out vec2 vAt; flat out vec3 vLook;
void main() {
  vec2 d = vec2(cos(aLook.x), sin(aLook.x)); float s = aLine.w, k = aLine.z, l = aLook.y;
  vec2 p = aLine.xy + d * k * l + vec2(-d.y, d.x) * (s * aLook.z * 1.5 + aLook.w * k * k * l * l);
  float a = aLook.x + 2. * aLook.w * k * l; vAt = vec2(k, s * 1.5); vLook = vec3(cos(2. * a), sin(2. * a), aLook.z); gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;
const FRAG = /* glsl */ `
precision highp float; in vec2 vAt; flat in vec3 vLook; out vec4 outColor;
void main() { float deep = clamp(1.5 - abs(vAt.y), 0., 1.) * smoothstep(1., .55, abs(vAt.x)) * clamp(vLook.z * ${SIZE}. * .9, .25, 1.); outColor = vec4(vec2(vLook.xy * .5 + .5) * deep, deep, deep); }`;

/** An even, repeatable chance: the same canopy every day. */
function chance(seed) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

async function lines() {
  const next = chance(2027), line = [], look = [], index = [];
  const put = (x, y, angle, half, wide, bend) => {
    const n = line.length / 4, steps = half > 0.05 ? 6 : 2;
    for (let i = 0; i <= steps; i++) for (const s of [-1, 1]) { line.push(x, y, (2 * i) / steps - 1, s); look.push(angle, half, wide, bend); }
    for (let i = 0; i < steps; i++) { const a = n + 2 * i; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  };
  for (let i = 0; i < LINES; i++) {
    if (i % 300 === 299) await new Promise((go) => { setTimeout(go); }); // in a dozen pieces: this is the game's own thread
    const x = next(), y = next(), long = next(), half = 0.012 + 0.05 * long * long + (long > 0.985 ? 0.2 * next() : 0), wide = (0.4 + 0.6 * next() ** 3) / SIZE, angle = next() * Math.PI, bend = (next() - 0.5) * (half > 0.05 ? 1.2 : 4);
    // What runs over the edge of the tile comes in again on the other side.
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) if (x + dx > -half && x + dx < 1 + half && y + dy > -half && y + dy < 1 + half) put(x + dx, y + dy, angle, half, wide, bend);
  }
  const g = new BufferGeometry();
  g.setAttribute('aLine', new BufferAttribute(new Float32Array(line), 4)); g.setAttribute('aLook', new BufferAttribute(new Float32Array(look), 4)); g.setIndex(index);
  return g;
}

const made = new WeakMap(); // renderer -> promise of the tile: every canopy shares it
export function hairOf(gl) {
  if (!made.has(gl)) gl.domElement?.addEventListener('webglcontextlost', () => made.delete(gl), { once: true }); // the tile goes with the context
  if (!made.has(gl)) made.set(gl, (async () => {
    const target = new WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: 8 });
    const material = new RawShaderMaterial({ name: 'canopy-hair', glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, transparent: true, side: 2, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
    const mesh = new Mesh(await lines(), material), scene = new Scene(), camera = new OrthographicCamera();
    mesh.frustumCulled = false; scene.add(mesh);
    await compileSceneAsync(gl, scene, camera, scene, {});
    const old = gl.getRenderTarget(), auto = gl.autoClear, alpha = gl.getClearAlpha();
    gl.autoClear = false; gl.setClearAlpha(0); gl.setRenderTarget(target); gl.clear(true, false, false); gl.setClearAlpha(alpha); gl.render(scene, camera); gl.setRenderTarget(old); gl.autoClear = auto;
    mesh.geometry.dispose(); material.dispose();
    return target.texture;
  })());
  return made.get(gl);
}
