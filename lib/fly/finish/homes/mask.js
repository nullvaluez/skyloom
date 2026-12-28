import { DataTexture, InstancedBufferGeometry, NearestFilter, PlaneGeometry, UnsignedByteType, BufferAttribute, LinearFilter, Mesh, NoBlending, NoColorSpace, OrthographicCamera, RedFormat, Scene, ShaderMaterial, Vector4, WebGLRenderTarget } from 'three';
import { linked } from '../pace/when-linked.js';
import { FORM, ROW_W, STEP, TEXELS, TOLD } from './row.js';
import { TILES } from './house-shader.js';

/**
 * Where homes and their drives lie, as a picture from above that a tree's
 * vertex shader may ask before it stands there (finish/nature/tree-material.js).
 * Drawn again only when a tile of homes has come or the player has moved on.
 */
const none = new DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true;
export const HOMES_MASK_UNIFORMS = { uHomesMask: { value: none }, uHomesAt: { value: new Vector4(0, 0, 1, 0) } }; // centre x z (scene), 1 / width, on
export const HOMES_MASK_GLSL = /* glsl */ `
uniform sampler2D uHomesMask; uniform vec4 uHomesAt;
/** True where a home, its drive or an open lawn leaves no room for a tree. */
bool homeStands(vec2 p) { if (uHomesAt.w <= 0.) return false; vec2 uv = (p - uHomesAt.xy) * uHomesAt.z + .5; return max(abs(uv.x - .5), abs(uv.y - .5)) < .5 && textureLod(uHomesMask, uv, 0.).r > .4; }
`;
const SIZE = 2048, WIDE_M = 5600, MOVE_M = 350;

export const VERTEX = /* glsl */ `
precision highp usampler2D;
uniform highp usampler2D uHomeRows; uniform vec4 uTiles[${TILES}]; uniform float uWide, uK;
attribute float aHome;
float f8(uint u, int s) { return float(u >> s & 255u); } float g8(uint u, int s) { return float(int(u << (24 - s)) >> 24); }
void main() {
  int id = int(aHome + .5), v = gl_VertexID % 6; ivec2 at = ivec2((id * ${TEXELS}) & ${ROW_W - 1}, (id * ${TEXELS}) / ${ROW_W});
  uvec4 a = texelFetch(uHomeRows, at, 0), b = texelFetch(uHomeRows, at + ivec2(1, 0), 0), d = texelFetch(uHomeRows, at + ivec2(3, 0), 0); vec4 T = uTiles[int(a.w >> 8 & 255u)];
  gl_Position = vec4(2., 2., 2., 1.); if (T.w <= 0.) return;
  float turn = float(a.y & 65535u) / 65536. * 6.2831853, W = f8(a.z, 0) * ${STEP}, D = f8(a.z, 8) * ${STEP}; vec2 f = vec2(sin(turn), cos(turn)), mid = vec2(0.), half_ = vec2(W, D) * .5 + 2.4;
  if (gl_VertexID > 5) { // the garage wing and its drive; where a laser has told the roofs the other two bodies as well, for they may stand anywhere
    bool told = (a.w >> 28 & 3u) == ${TOLD}u; int n = gl_VertexID < 12 ? 1 : gl_VertexID < 18 ? 2 : 3; uint q = n == 1 ? b.x : n == 2 ? b.y : d.w; if (n > 1 && !told || (n == 3 ? f8(q, 8) < .5 : (d.x >> (n == 1 ? 16 : 24) & 8u) == 0u)) return;
    float t = told && (a.w & ${FORM.wide}u) != 0u ? .2 : .1, deep = (n == 1 ? f8(d.x, 0) : n == 2 ? f8(d.x, 8) : floor(f8(d.y, 16) * .5) * 2.) * t, front = told ? g8(q, 16) * t + deep * .5 : D * .5 + g8(q, 16) * .05, z1 = front + (n == 1 ? min(30., f8(d.w, 24) * .25) : 1.2), z0 = front - deep - (n == 1 ? 0. : 1.2); mid = vec2(g8(q, 0) * t, (z0 + z1) * .5); half_ = vec2(f8(q, 8) * (told ? t * .5 : .03) + 1.2, (z1 - z0) * .5);
  }
  vec2 c = mid + (vec2(v == 1 || v == 2 || v == 4 ? 1. : 0., v == 2 || v == 4 || v == 5 ? 1. : 0.) * 2. - 1.) * half_;
  vec2 p = T.xy + vec2(float(a.x & 65535u), float(a.x >> 16)) / 65536. * T.z + vec2(c.x * f.y + c.y * f.x, -c.x * f.x + c.y * f.y) * uK;
  gl_Position = vec4(p / uWide * 2., 0., 1.);
}`;

export class HomesMask {
  constructor(rows) {
    this.target = new WebGLRenderTarget(SIZE, SIZE, { format: RedFormat, depthBuffer: false, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: NoColorSpace });
    this.u = { uHomeRows: { value: rows }, uTiles: { value: Array.from({ length: TILES }, () => new Vector4()) }, uWide: { value: 1 }, uK: { value: 1 } };
    this.geometry = new InstancedBufferGeometry(); this.geometry.setAttribute('position', new BufferAttribute(new Float32Array(72), 3)); // the body, and up to three wings
    this.mesh = new Mesh(this.geometry, new ShaderMaterial({ name: 'homes-mask', uniforms: this.u, vertexShader: VERTEX, fragmentShader: 'void main() { gl_FragColor = vec4(1.); }', depthTest: false, depthWrite: false, blending: NoBlending, side: 2 }));
    this.mesh.frustumCulled = false; this.scene = new Scene(); this.scene.add(this.mesh); this.scene.matrixWorldAutoUpdate = false; this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    // The lawns of each tile lie under its homes.
    this.lawns = Array.from({ length: TILES }, () => { const m = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ uniforms: { uMap: { value: none }, uAt: { value: new Vector4() } }, vertexShader: 'uniform vec4 uAt; varying vec2 vUv; void main() { vUv = position.xy + .5; gl_Position = vec4((uAt.xy + vUv * uAt.z) * 2., 0., 1.); }', fragmentShader: 'uniform sampler2D uMap; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(uMap, vUv).r); }', depthTest: false, depthWrite: false, blending: NoBlending, side: 2 })); m.frustumCulled = false; m.renderOrder = 1; this.scene.add(m); return m; }); // depth is reversed: the larger order is drawn first
    this.version = -1; this.x = this.z = NaN;
  }
  /** x, z: the player on the map. ids: the far level's list of homes. */
  update(renderer, engine, ids, count, x, z, k, anchor) {
    const wide = WIDE_M * k;
    if (!linked(renderer, this.scene, this.camera, this.target)) return;
    if (engine.version !== this.version ? engine.left-- > 0 : !(Math.hypot(x - this.x, z - this.z) < MOVE_M * k)) {
      const texel = wide / SIZE; this.x = Math.round(x / texel) * texel; this.z = Math.round(z / texel) * texel; this.version = engine.version; this.wide = wide;
      engine.slots.forEach((t, i) => { const v = this.u.uTiles.value[i]; if (t) v.set((t.tx - 8192) * t.span - this.x, (t.ty - 8192) * t.span - this.z, t.span, 1); else v.w = 0; });
      engine.slots.forEach((t, i) => {
        const m = this.lawns[i]; m.visible = !!t?.lawns; if (!t?.lawns) return;
        if (!t.lawnMap) { t.lawnMap = new DataTexture(t.lawns, 256, 256, RedFormat, UnsignedByteType); t.lawnMap.minFilter = t.lawnMap.magFilter = NearestFilter; t.lawnMap.needsUpdate = true; }
        const v = this.u.uTiles.value[i]; m.material.uniforms.uMap.value = t.lawnMap; m.material.uniforms.uAt.value.set(v.x / wide, v.y / wide, v.z / wide, 0);
      });
      this.u.uWide.value = wide; this.u.uK.value = k;
      if (this.geometry.attributes.aHome !== ids) { this.geometry.dispose(); this.geometry.setAttribute('aHome', ids); }
      this.geometry.instanceCount = count;
      const target = renderer.getRenderTarget(), auto = renderer.autoClear, alpha = renderer.getClearAlpha();
      try { renderer.autoClear = true; renderer.setClearAlpha(0); renderer.setRenderTarget(this.target); renderer.clear(true, false, false); renderer.render(this.scene, this.camera); } finally { renderer.setRenderTarget(target); renderer.setClearAlpha(alpha); renderer.autoClear = auto; }
      HOMES_MASK_UNIFORMS.uHomesMask.value = this.target.texture;
    }
    if (this.wide) HOMES_MASK_UNIFORMS.uHomesAt.value.set(this.x - anchor.x, this.z - anchor.z, 1 / this.wide, count ? 1 : 0);
  }
  reset() { this.version = -1; }
  dispose() { this.target.dispose(); this.geometry.dispose(); this.mesh.material.dispose(); for (const m of this.lawns) { m.geometry.dispose(); m.material.dispose(); } HOMES_MASK_UNIFORMS.uHomesMask.value = none; HOMES_MASK_UNIFORMS.uHomesAt.value.w = 0; }
}
