import { LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, OrthographicCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, UnsignedByteType, WebGL3DRenderTarget } from 'three';

/**
 * The one noise of everything that drifts: 64 cubed, it repeats, drawn once on the graphics card.
 * r billows, g fine billows, b and a two smooth fields to bend coordinates with.
 */
const SIZE = 64;
const fragmentShader = /* glsl */ `
uniform float uZ;
varying vec2 vUv;
vec3 h3(vec3 p, float n){ p = mod(p, n); p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
float cells(vec3 p, float n){ // distance to the nearest of one point a cell
  p *= n; vec3 i = floor(p), f = fract(p); float d = 1.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x, y, z), q = o + h3(i + o, n) - f; d = min(d, dot(q, q)); }
  return 1. - sqrt(d);
}
float waves(vec3 p, float n){ // gradient noise, 0..1
  p *= n; vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); float v[8];
  for (int k = 0; k < 8; k++) { vec3 o = vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1); v[k] = dot(h3(i + o, n) * 2. - 1., f - o); }
  return .5 + .62 * mix(mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y), mix(mix(v[4], v[5], u.x), mix(v[6], v[7], u.x), u.y), u.z);
}
void main(){
  vec3 p = vec3(vUv, uZ);
  float w = cells(p, 4.) * .6 + cells(p + .37, 8.) * .28 + cells(p + .71, 16.) * .12;
  float s = waves(p, 4.) * .6 + waves(p + .13, 8.) * .28 + waves(p + .57, 16.) * .12;
  gl_FragColor = vec4(clamp((s - 1. + w) / w, 0., 1.), cells(p + .19, 8.) * .55 + cells(p + .43, 16.) * .3 + cells(p + .83, 24.) * .15, waves(p + .31, 3.), waves(p + .77, 3.));
}`;

let shared = null;
/** The texture, or null until a renderer has asked for it. */
export const noiseTexture = () => shared?.texture ?? null;

function fill(renderer, t, scene, camera, material) {
  const target = renderer.getRenderTarget();
  const { autoClear } = renderer;
  renderer.autoClear = false;
  for (let i = 0; i < SIZE; i++) {
    material.uniforms.uZ.value = (i + 0.5) / SIZE;
    t.texture.generateMipmaps = i === SIZE - 1;
    renderer.setRenderTarget(t, i);
    renderer.render(scene, camera);
  }
  renderer.setRenderTarget(target);
  renderer.autoClear = autoClear;
}

export function makeNoise(renderer) {
  if (shared) return shared.texture;
  const t = new WebGL3DRenderTarget(SIZE, SIZE, SIZE, { depthBuffer: false, type: UnsignedByteType });
  Object.assign(t.texture, { name: 'effects-noise', minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, wrapR: RepeatWrapping });
  const material = new ShaderMaterial({ name: 'effects-noise', vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader, uniforms: { uZ: { value: 0 } }, depthTest: false, depthWrite: false, blending: NoBlending });
  const quad = new Mesh(new PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // The texture is there at once and stays black until its program has linked: nobody waits for the compiler in the middle of a frame.
  renderer.initRenderTarget(t);
  shared = t;
  const target = renderer.getRenderTarget();
  renderer.setRenderTarget(t);
  renderer.compileAsync(scene, camera).then(() => {
    if (shared === t) fill(renderer, t, scene, camera, material);
    quad.geometry.dispose();
    material.dispose();
  });
  renderer.setRenderTarget(target);
  // A lost context takes the picture with it; draw it again when somebody asks.
  renderer.domElement?.addEventListener?.('webglcontextlost', () => { shared = null; }, { once: true });
  return t.texture;
}
