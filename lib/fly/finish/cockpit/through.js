import { BufferAttribute, BufferGeometry, CustomBlending, DepthTexture, FloatType, FrontSide, GLSL3, Matrix4, Mesh, NearestFilter, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, RawShaderMaterial, Scene, Vector2, Vector3, WebGLRenderTarget } from 'three';
import { compileSceneAsync } from '../../compile-scene-safe.js';
import { OPENED, partsOf, PLACE_VERT, VERT } from './material.js';

/**
 * Looking through the aircraft, as the helmet of a new fighter shows it: cameras in the hull see what the floor hides.
 * A front runs from the bow to behind the seat. What it has passed is neither depth nor colour any more, so the world is
 * simply drawn there; over the finished picture lie the edges of what one looks through, and the pages of the displays.
 */
const BOW = -1.3, STERN = 1.65; // metres in the cabin, aft is positive: where the front starts and ends, ahead of the panel and behind the last wall
const OPEN_S = 1.35, SHUT_S = 0.9;

export const createThrough = () => ({ want: false, k: 0 });
/** k: 0 a closed aircraft .. 1 an open one. */
export function stepThrough(t, dt) {
  t.k = Math.min(1, Math.max(0, t.k + (t.want ? dt / OPEN_S : -dt / SHUT_S)));
  return t.k;
}
/** Where the front stands. */
export const frontOf = (k) => BOW + (STERN - BOW) * (k * k * (3 - 2 * k));

const FORM = /* glsl */ `
precision highp float; precision highp int;
in vec3 vPos, vNrm; flat in int vMat; uniform float uSoft[32]; out vec4 outColor;
${OPENED}void main() { if (opened(vPos) >= 0.) discard; outColor = vec4(normalize(vNrm) * .5 + .5, uSoft[vMat]); }`;

/** Edges belong to what stands nearer. A point lies on one where the next pixel leaves the plane of its surface, or turns another way. */
const LINES = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uForm, uFar; uniform mat4 uInverse; uniform vec3 uEye, uLine; uniform vec2 uSize; uniform float uReversed, uFront; out vec4 outColor;
vec3 place(ivec2 p) { float d = texelFetch(uFar, p, 0).r; vec4 q = uInverse * vec4((vec2(p) + .5) / uSize * 2. - 1., uReversed > .5 ? d : d * 2. - 1., 1.); return q.xyz / q.w; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); vec4 c = texelFetch(uForm, p, 0); if (c.a < .01) discard;
  vec3 N = normalize(c.xyz * 2. - 1.), P = place(p), V = uEye - P; float far = length(V), line = 0.; V /= far;
  for (int i = 0; i < 4; i++) {
    ivec2 q = clamp(p + ivec2((i & 1) * (i - 2), (1 - (i & 1)) * (i - 1)), ivec2(0), ivec2(uSize) - 1); vec4 g = texelFetch(uForm, q, 0);
    if (g.a < .01) { line = 1.; continue; }
    float step_ = -dot(N, place(q) - P) / far, turn = 1. - dot(N, normalize(g.xyz * 2. - 1.));
    line = max(line, max(smoothstep(.004, .012, step_), smoothstep(.06, .45, turn) * .55 * c.a));
  }
  float rim = pow(1. - abs(dot(N, V)), 3.), fresh = exp(-max(uFront - P.z, 0.) * 5.);
  float light = line * (.34 + 1.6 * fresh) + rim * (.05 + .4 * fresh);
  outColor = vec4(uLine * light, min(line * .30 + rim * .06, .5));
}`;
const FULL = 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }';
/** The displays stand on in the air, a dark pane with their page on it. */
const PAGE = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
in vec3 vPos; in vec2 vUv; uniform sampler2D uPages; uniform float uDisplay; out vec4 outColor;
${OPENED}void main() { if (opened(vPos) >= 0.) discard; vec3 p = texture(uPages, vUv, -.5).rgb; outColor = vec4(p * p * uDisplay, .74); }`;

const sceneOf = (geometry, material) => {
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  const s = new Scene();
  s.matrixWorldAutoUpdate = false;
  s.add(mesh);
  return s;
};

export class Through {
  /** solid: the interior's geometry; info: its header; uniforms: those its own materials share. */
  constructor(solid, info, uniforms) {
    this.state = createThrough();
    this.ready = false;
    this.camera = new OrthographicCamera();
    const make = (name, vertexShader, fragmentShader, own, more) => new RawShaderMaterial({ name, glslVersion: GLSL3, vertexShader, fragmentShader, uniforms: own, side: FrontSide, ...more });
    const defines = { PARTS: partsOf(info) };
    const over = { transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor };
    // Cloth and skin show their outline only: a sleeve full of folds would be a scribble.
    const soft = Float32Array.from({ length: 32 }, (_, i) => (SOFT.has(i) ? 0.2 : 1));
    this.page = { value: 1 };
    this.lines = { uForm: { value: null }, uFar: { value: null }, uInverse: { value: new Matrix4() }, uEye: uniforms.uEye, uLine: { value: new Vector3() }, uSize: { value: new Vector2() }, uReversed: { value: 0 }, uFront: uniforms.uFront };
    this.quad = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.pages = pagesOf(solid, info);
    this.materials = [make('cockpit-form', PLACE_VERT, FORM, { ...uniforms, uSoft: { value: soft } }, { defines: { ...defines, ...(info.v === 2 ? { SKIN: 1 } : null) } }), make('cockpit-lines', FULL, LINES, this.lines, over), make('cockpit-pages', VERT, PAGE, { ...uniforms, uDisplay: this.page }, { ...over, defines })];
    this.scenes = [solid, this.quad, this.pages].map((g, i) => sceneOf(g, this.materials[i]));
    this.target = null;
  }

  /** Its programs are asked for once somebody sits there; until they stand the aircraft stays closed. */
  prepare(gl, signal, extra) {
    this.asked = true;
    Promise.all([...this.scenes, ...extra].map((s) => compileSceneAsync(gl, s, this.camera, s, { signal }))).then(() => { this.ready = true; }, (error) => { if (error.name !== 'AbortError') console.error('looking through', error); });
  }

  /** audio: FLIGHT's (runtime.audio): a relay falls, and the front rushes by. */
  toggle(audio) {
    if (!this.ready) return;
    const open = (this.state.want = !this.state.want);
    audio?.ui?.('contactor');
    audio?.cue?.(open ? 'whoosh-2' : 'whoosh-1', { level: 0.2, rate: open ? 1.3 : 0.95, wait: 0.05 });
  }
  /** At once, for one who leaves the seat. */
  shut() { Object.assign(this.state, createThrough()); }
  get k() { return this.state.k; }

  /** Lays the edges and the pages over the finished picture. */
  draw(gl, target, viewProj, exposure, night) {
    const { width, height } = target;
    if (!this.target || this.target.width !== width || this.target.height !== height) {
      this.target?.dispose();
      this.target = new WebGLRenderTarget(width, height, { minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false, depthTexture: new DepthTexture(width, height, FloatType) });
      this.lines.uForm.value = this.target.texture;
      this.lines.uFar.value = this.target.depthTexture;
      this.lines.uSize.value.set(width, height);
    }
    this.lines.uReversed.value = gl.capabilities.reversedDepthBuffer ? 1 : 0;
    this.lines.uInverse.value.copy(viewProj).invert();
    this.lines.uLine.value.set(0.42 - 0.34 * night, 1, 0.66 - 0.4 * night).multiplyScalar((1.5 - 0.35 * night) / exposure);
    this.page.value = (1.1 - 0.1 * night) / exposure; // by night the city shines through them: brighter than on a dark panel
    const old = gl.getRenderTarget(), auto = gl.autoClear, alpha = gl.getClearAlpha();
    gl.autoClear = false;
    gl.setClearAlpha(0);
    gl.setRenderTarget(this.target);
    gl.clear();
    gl.setClearAlpha(alpha);
    gl.render(this.scenes[0], this.camera);
    gl.setRenderTarget(target);
    gl.render(this.scenes[1], this.camera);
    gl.render(this.scenes[2], this.camera);
    gl.setRenderTarget(old);
    gl.autoClear = auto;
  }

  /** Nothing of it stays while the aircraft is closed: at the owner's size its picture is 60 MB. */
  rest() { this.target?.dispose(); this.target = null; }

  dispose() { this.rest(); for (const m of this.materials) m.dispose(); this.quad.dispose(); this.pages.setIndex(null); this.pages.dispose(); }
}

// Places in MATERIALS (art/finish/cockpit/kit.py): vinyl, cloth, webbing, glove, suit, quilt, leather, canvas, fleece, skin.
const SOFT = new Set([8, 9, 10, 15, 16, 20, 21, 22, 27, 30]);
/** The triangles of the displays alone, over the same buffers. */
export function pagesOf(solid, info) {
  const g = new BufferGeometry();
  for (const [name, a] of Object.entries(solid.attributes)) g.setAttribute(name, a);
  const { array } = solid.index, kinds = solid.attributes.aAlb.array, list = [];
  for (let i = 0; i < info.opaque; i += 3) if (info.glow[kinds[array[i] * 4 + 3]] > 2.5) list.push(array[i], array[i + 1], array[i + 2]);
  g.setIndex(new BufferAttribute(new Uint32Array(list), 1));
  return g;
}
