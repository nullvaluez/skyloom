import { Color, DoubleSide, CustomBlending, FloatType, MaxEquation, Mesh, NearestFilter, OneFactor, OrthographicCamera, RGFormat, Scene, ShaderMaterial, Vector4, WebGLRenderTarget } from 'three';
import { PLAIN } from '../landmarks/surfaces.js';
import { linked } from '../pace/when-linked.js';
import { Among, shown } from './by-name.js';

/**
 * How high the road lies on the bridges that are drawn: a look straight down on
 * the ordinary decks (WpBridgeLayer) and on the lanes of the famous bridges
 * (finish/landmarks), taken again only when they change or the eye has moved
 * on. Whoever drives over a bridge reads it (traffic-shaders.js). Two heights: the
 * highest road and the lowest, for bridges with two decks.
 */
const SIZE = 2048, HALF_M = 4000, NONE = -1e5, ROAD = PLAIN.findIndex((p) => p.name === 'road');
const _was = new Color(), _empty = new Float32Array([NONE, NONE, 0, 0]);

const seen = (vertexShader, uniforms = {}) => new ShaderMaterial({
  uniforms, vertexShader, side: DoubleSide, depthTest: false, depthWrite: false, blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor,
  fragmentShader: 'varying float vH; void main() { gl_FragColor = vec4(vH, -vH, 0., 1.); }',
});

export class DeckHeights {
  constructor() {
    this.target = new WebGLRenderTarget(SIZE, SIZE, { format: RGFormat, type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false, depthBuffer: false });
    this.uniforms = { uDecks: { value: this.target.texture }, uDeckAt: { value: new Vector4(0, 0, 1, 0) } }; // centre x z (scene), 1 / width, on
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 1, 40000); this.camera.matrixAutoUpdate = this.camera.matrixWorldAutoUpdate = false;
    this.camera.matrixWorld.set(1, 0, 0, 0, 0, 0, 1, 20000, 0, -1, 0, 0, 0, 0, 0, 1); // looking down, north up
    this.scene = new Scene(); this.scene.matrixWorldAutoUpdate = false;
    this.plain = seen('attribute vec3 aDeck; varying float vH; void main() { vec4 w = modelMatrix * vec4(position, 1.); vH = w.y; gl_Position = aDeck.z > .5 && aDeck.z < 1.5 ? projectionMatrix * viewMatrix * w : vec4(2., 2., 2., 1.); }');
    this.sources = new Map(); this.roads = new Among((o) => o.isMesh === true && (o.name === 'wp-bridge-decks' || (o.name.startsWith('landmarks-') && o.name.endsWith('-solid')))); this.centre = null; this.searched = -9; this.key = '';
  }

  /** A stand-in for a drawn mesh that shows only its road, as a height. */
  _source(mesh) {
    if (mesh.name === 'wp-bridge-decks') return new Mesh(mesh.geometry, this.plain);
    const { uLmSite, uLmK } = mesh.userData.placeUniforms ?? {};
    if (!uLmSite) return null;
    return new Mesh(mesh.geometry, seen(`attribute vec4 aLmA, aLmB; uniform vec4 uLmSite[${uLmSite.value.length}]; uniform float uLmK; varying float vH;
void main() { int slot = int(aLmB.z * 255. + .5); vec4 foot = uLmSite[slot]; vec4 w = modelMatrix * vec4(position.x * uLmK + foot.x, position.y + foot.y, position.z * uLmK + foot.z, 1.); vH = w.y; gl_Position = slot % 3 == 0 && aLmA.z * 255. < .5 && abs(aLmA.x * 255. - ${ROAD}.) < .5 ? projectionMatrix * viewMatrix * w : vec4(2., 2., 2., 1.); }`, { uLmSite, uLmK })); // slot % 3: its finest level
  }

  update({ renderer, scene, anchor, eye, k, now }) {
    const ex = eye.x + anchor.x, ez = eye.z + anchor.z, half = HALF_M * k, at = this.uniforms.uDeckAt.value;
    if (now - this.searched > 1.5) {
      this.searched = now;
      for (const [mesh, own] of this.sources) if (!mesh.parent) { if (own?.material !== this.plain) own?.material.dispose(); this.sources.delete(mesh); }
      for (const o of this.roads.of(scene)) if (!this.sources.has(o) && shown(o)) this.sources.set(o, this._source(o));
      const key = [...this.sources].map(([m, own]) => (own && m.visible ? `${m.geometry.id}.${Math.min(m.geometry.index?.count ?? 0, m.geometry.drawRange.count)}` : '')).join('|'), moved = this.centre ? Math.max(Math.abs(ex - this.centre.x), Math.abs(ez - this.centre.z)) : Infinity;
      if (key !== this.key || moved > half * 0.3) { if (this._draw(renderer, ex, ez, half, anchor)) this.key = key; else this.searched = -9; } // again in the next picture
    }
    if (this.centre) at.set(this.centre.x - anchor.x, this.centre.z - anchor.z, 0.5 / half, this.any ? 1 : 0);
  }

  /** False: a program is still linking, and nothing has been drawn. */
  _draw(renderer, x, z, half, anchor) {
    const c = this.camera, list = [];
    for (const [mesh, own] of this.sources) if (own && mesh.visible && mesh.geometry.attributes.position?.count) { own.geometry = mesh.geometry; own.matrixAutoUpdate = false; own.frustumCulled = false; own.matrixWorld.copy(mesh.matrixWorld); list.push(own); }
    if (list.length) { this.scene.children = list; const ready = linked(renderer, this.scene, c, this.target); this.scene.children = []; if (!ready) return false; }
    this.centre = { x, z }; this.any = list.length > 0; if (!list.length) return true;
    c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.updateProjectionMatrix();
    c.matrixWorld.elements[12] = x - anchor.x; c.matrixWorld.elements[14] = z - anchor.z; c.matrixWorldInverse.copy(c.matrixWorld).invert();
    const gl = renderer.getContext(), target = renderer.getRenderTarget(), auto = renderer.autoClear, alpha = renderer.getClearAlpha(); renderer.getClearColor(_was);
    gl.getExtension('EXT_float_blend'); this.scene.children = list;
    try { renderer.setRenderTarget(this.target); renderer.autoClear = false; renderer.state.buffers.color.setMask(true); gl.clearBufferfv(gl.COLOR, 0, _empty); renderer.render(this.scene, c); } finally {
      this.scene.children = []; renderer.setRenderTarget(target); renderer.setClearColor(_was, alpha); renderer.autoClear = auto;
    }
    return true;
  }

  dispose() { this.target.dispose(); this.plain.dispose(); for (const own of this.sources.values()) if (own && own.material !== this.plain) own.material.dispose(); }
}

/** Height of the deck over a point of the scene, the lower road's if asked for `low`; below -9000 where none is drawn. The texels are 4 m, so neighbours are asked too. */
export const DECK_GLSL = /* glsl */ `
uniform highp sampler2D uDecks; uniform vec4 uDeckAt;
float deckTap(vec2 uv, bool low) { vec2 h = textureLod(uDecks, uv, 0.).rg; return low && h.g > -9e3 ? -h.g : h.r; }
float deckHeight(vec2 p, bool low) {
  vec2 uv = vec2(p.x - uDeckAt.x, uDeckAt.y - p.y) * uDeckAt.z + .5; if (uDeckAt.w < .5 || min(uv.x, uv.y) < .002 || max(uv.x, uv.y) > .998) return -1e5;
  float h = deckTap(uv, low); if (h > -9e3) return h;
  vec2 e = vec2(${(1.2 / SIZE).toFixed(7)}, 0.); return max(max(deckTap(uv + e.xy, low), deckTap(uv - e.xy, low)), max(deckTap(uv + e.yx, low), deckTap(uv - e.yx, low)));
}
`;
