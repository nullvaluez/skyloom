/**
 * NATURE: where trees really stand, as a picture from above for the ground to
 * read: how closed the crowns are over a place, and how much of them is needles.
 * The land classes say "wood" over whole lawns, in squares of ten metres. Leaf
 * litter and the shade of crowns lay there in brown pools with hard rims and not
 * a tree on them. They follow the trees now, and end where the last one drops
 * its leaves.
 *
 * Two states in one array texture: the ground eases from the last to the new one.
 */
import { AddEquation, BufferAttribute, BufferGeometry, Color, CustomBlending, LinearFilter, Mesh, OneFactor, OrthographicCamera, RGBAFormat, RawShaderMaterial, GLSL3, Scene, Sphere, UnsignedByteType, Vector3, Vector4, WebGLArrayRenderTarget } from 'three';
import { MAX_TILES } from '../../wild/forest-engine.js';
import { linked } from '../pace/when-linked.js';
import { CYPRESS, FIR, JUNIPER, PINE, SHRUB, SNAG, SPRUCE, STAND, STONE_PINE, YOUNG, SCRUB, HEDGE, COW, LOG } from './species.js';

const SIZE = 1024, WIDE_M = 6400, MOVE_M = 260, EVERY_S = 1.2, EASE_S = 0.8;
export const CANOPY_UNIFORMS = {
  uNatCanopy: { value: null }, uNatCanopyAt: { value: [new Vector4(0, 0, 1, 0), new Vector4(0, 0, 1, 0)] }, // now, then: centre x z (scene), 1 / width, layer
  uNatCanopyOn: { value: [0, 0] }, // how much of the new state shows; whether there is any
};
/** natUnder: x how closed the crowns over this place are, y the share of needles, z how far the map is to be trusted. */
export const CANOPY_DECL = /* glsl */ `
uniform highp sampler2DArray uNatCanopy; uniform vec4 uNatCanopyAt[2]; uniform float uNatCanopyOn[2];
vec3 natUnder = vec3(0.);
vec3 natCanopyTap(vec4 at, vec2 p) { vec2 uv = (p - at.xy) * at.z + .5; float in_ = 1. - smoothstep(.40, .48, max(abs(uv.x - .5), abs(uv.y - .5))); return in_ <= 0. ? vec3(0.) : vec3(textureLod(uNatCanopy, vec3(uv, at.w), 0.).rg, 1.) * in_; }
void natCanopy(vec2 p) {
  if (uNatCanopyOn[1] < .5) return;
  vec3 c = mix(natCanopyTap(uNatCanopyAt[1], p), natCanopyTap(uNatCanopyAt[0], p), uNatCanopyOn[0]);
  natUnder = vec3(c.x / max(c.z, .001), c.y / max(c.x, .001), c.z);
}
`;

const list = (...ids) => ids.map((i) => `form == ${i}`).join(' || ');
const VERTEX = /* glsl */ `precision highp float; precision highp int; precision highp usampler2D;
in vec3 position; uniform highp usampler2D uWfRows, uWfTable; uniform highp sampler2D uWfCover; uniform vec4 uWfTile[${MAX_TILES}], uWfTileB[${MAX_TILES}], uAt;
out vec2 vQ; flat out vec2 vHow;
void main() {
  int c = gl_VertexID % 6, id = gl_VertexID / 6; vQ = vec2(c == 1 || c == 2 || c == 4 ? 1. : -1., c == 2 || c == 4 || c == 5 ? 1. : -1.); vHow = vec2(0.); gl_Position = vec4(2., 2., 2., 1.);
  ivec2 at = ivec2(id & 2047, id >> 11); uvec4 m = texelFetch(uWfTable, at, 0); if ((m.y & 64u) == 0u) return;
  int form = int(m.y & 63u); if (form >= ${STAND} || ${list(SHRUB, SCRUB, HEDGE, COW, LOG, SNAG)}) return;
  uvec4 t = texelFetch(uWfRows, at, 0); int line = 2048 + at.y, slot = int(texelFetch(uWfCover, ivec2(line & 63, line >> 6), 0).r * 255. + .5); vec4 A = uWfTile[slot]; if (A.w <= 0.) return;
  float wide = (float(t.y & 255u) * .12 * 1.1 + 6.) * uWfTileB[slot].z; // its crown, and as far again as leaves blow
  vec2 p = A.xy + vec2(float(t.x & 65535u), float(t.x >> 16)) / 65536. * A.z + vQ * wide; // scene
  gl_Position = vec4((p - uAt.xy) * uAt.z * 2., 0., 1.); vHow = vec2(.82 * A.w, ${list(SPRUCE, FIR, PINE, STONE_PINE, CYPRESS, JUNIPER, YOUNG)} ? 1. : 0.);
}`;
const FRAGMENT = /* glsl */ `precision highp float; in vec2 vQ; flat in vec2 vHow; layout(location = 0) out vec4 oC;
void main() { float a = vHow.x * (1. - smoothstep(.18, 1., length(vQ))); oC = vec4(a, a * vHow.y, 0., 0.); }`;

export class CanopyMap {
  constructor(uniforms) {
    this.target = new WebGLArrayRenderTarget(SIZE, SIZE, 2, { format: RGBAFormat, type: UnsignedByteType, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false, depthBuffer: false });
    this.target.texture.name = 'nature-canopy'; CANOPY_UNIFORMS.uNatCanopy.value = this.target.texture;
    this.at = new Vector4(); const { uWfRows, uWfTable, uWfCover, uWfTile, uWfTileB } = uniforms;
    this.material = new RawShaderMaterial({ name: 'nature-canopy', glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uWfRows, uWfTable, uWfCover, uWfTile, uWfTileB, uAt: { value: this.at } }, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor });
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3)); g.setDrawRange(0, 3); g.boundingSphere = new Sphere(new Vector3(), Infinity);
    const m = (this.mesh = new Mesh(g, this.material)); m.frustumCulled = false; m.isBatchedMesh = true; m._matricesTexture = m._indirectTexture = m._colorsTexture = m.colorTexture = null; m._multiDrawStarts = new Int32Array(MAX_TILES); m._multiDrawCounts = new Int32Array(MAX_TILES); m._multiDrawCount = 0;
    this.scene = new Scene(); this.scene.matrixWorldAutoUpdate = false; this.scene.add(m); this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.clear = new Color(); this.states = []; this.layer = 0; this.last = -Infinity; this.ease = 1; this.sig = null; this.ready = false;
  }
  /** tiles: the forest's; eye: scene; ax, az: the origin's anchor; k: scene units a metre; stood: how far the trees are there at all. After the table is drawn. */
  update(renderer, tiles, eye, ax, az, k, now, dt, stood) {
    const on = CANOPY_UNIFORMS.uNatCanopyOn.value, at = CANOPY_UNIFORMS.uNatCanopyAt.value, x = eye.x + ax, z = eye.z + az; // absolute: what the scene shows, and where its origin lies
    if (this.ease < 1) { this.ease = Math.min(1, this.ease + dt / EASE_S); on[0] = this.ease * this.ease * (3 - 2 * this.ease); }
    this.states.forEach((q, i) => at[i].set(q[0] - ax, q[1] - az, q[2], q[3])); // the origin moves under them
    if (stood < 0.5) { on[1] = 0; this.sig = null; return; }
    if (this.ease < 1 || now - this.last < EVERY_S || !(this.ready ||= linked(renderer, this.scene, this.camera, this.target))) return;
    let sig = 0, n = 0; const M = this.mesh, wide = WIDE_M * k, moved = Math.hypot(x - this.cx, z - this.cz) > MOVE_M * k;
    for (const t of tiles.values()) {
      if (t.ring !== 'near' || t.slot < 0 || t.state !== 'live' || t.birth <= 0 || Math.max(Math.abs(t.cx - x), Math.abs(t.cz - z)) > (wide + t.span) / 2 + MOVE_M * k) continue;
      sig = (Math.imul(sig, 31) + t.slot * 977 + Math.round(t.birth * 8) + t.line) | 0; M._multiDrawStarts[n] = t.start * 6; M._multiDrawCounts[n++] = t.nLines * 2048 * 6;
    }
    if (sig === this.sig && this.sig !== null && !moved && now - this.last < 6) return;
    M._multiDrawCount = n; const first = this.sig === null; this.sig = sig; this.last = now; this.cx = x; this.cz = z; this.layer ^= 1;
    this.at.set(eye.x, eye.z, 1 / wide, 0); const now1 = [x, z, 1 / wide, this.layer]; this.states = [now1, first ? now1 : this.states[0]]; this.states.forEach((q, i) => at[i].set(q[0] - ax, q[1] - az, q[2], q[3]));
    const target = renderer.getRenderTarget(), auto = renderer.autoClear, color = renderer.getClearColor(this.clear), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.target, this.layer); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false); renderer.autoClear = false;
    try { renderer.render(this.scene, this.camera); } finally { renderer.setRenderTarget(target); renderer.autoClear = auto; renderer.setClearColor(color, alpha); }
    this.ease = first ? 1 : 0; on[0] = first ? 1 : 0; on[1] = 1;
  }
  reset() { this.sig = null; this.last = -Infinity; CANOPY_UNIFORMS.uNatCanopyOn.value[1] = 0; }
  dispose() { this.reset(); this.target.dispose(); this.material.dispose(); this.mesh.geometry.dispose(); }
}
