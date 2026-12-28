/**
 * WILD EARTH B (FOREST): the ground the trees stand on, read back from the
 * terrain that is drawn.
 *
 * Three nested, camera-centred height maps (R32F, metres above the sea, before
 * the world bend). Each is a straight-down render of the resident terrain tile
 * meshes, taken again only when the tiles under it change or the camera has
 * moved off its centre. Every map keeps its previous state and eases to the
 * new one, so a refining tile lifts its trees instead of popping them, and the
 * centre is snapped to texels, so nothing swims.
 */
import { Color, CustomBlending, DoubleSide, FloatType, LinearFilter, MaxEquation, OneFactor, OrthographicCamera, RedFormat, Scene, ShaderMaterial, Vector3, Vector4, WebGLArrayRenderTarget } from 'three';
import { gatherTerrainMeshes } from '../terrain-shadow.js';
import { linked } from '../finish/pace/when-linked.js';
import { FOOT_GROUND_ON } from '../finish-line.js';
import { RAISE_GLSL } from '../finish/foot/ground/lift.js';

export const GROUND_LEVELS = 3;
export const NO_GROUND = -1e5;
/** Share of a map's half width that may be read from the eye outward. */
const REACH = .74;

export const GROUND_GLSL = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uWfHeights; // two states of each map
uniform vec4 uWfNowAt[3], uWfWasAt[3]; // centre x z (scene), 1 / width, layer (-1: not there)
uniform vec4 uWfGround; // ease of each map; w: how far and how high the land stands up round whoever is on foot (finish/foot/ground/lift.js)
uniform vec3 uWfReach; // scene distance from the eye each map serves
float wfTap(vec4 at, vec2 p) {
  vec2 uv = vec2(p.x - at.x, at.y - p.y) * at.z + .5;
  if (at.w < 0. || min(uv.x, uv.y) < .002 || max(uv.x, uv.y) > .998) return -1e5;
  return textureLod(uWfHeights, vec3(uv, at.w), 0.).r;
}
${FOOT_GROUND_ON ? RAISE_GLSL : ''}float wfEase(float was, float now, float t) { return was < -9e3 ? now : now < -9e3 ? was : mix(was, now, t); }
float wfHeight(vec2 p, float d) {
  float b = smoothstep(uWfReach.x * .72, uWfReach.x, d), c = smoothstep(uWfReach.y * .72, uWfReach.y, d), h = -1e5;
  if (b < 1.) h = wfEase(wfTap(uWfWasAt[0], p), wfTap(uWfNowAt[0], p), uWfGround.x);
  if ((b > 0. || h < -9e3) && c < 1.) { float m = wfEase(wfTap(uWfWasAt[1], p), wfTap(uWfNowAt[1], p), uWfGround.y); h = h < -9e3 ? m : m < -9e3 ? h : mix(h, m, b); }
  if (c > 0. || h < -9e3) { float f = wfEase(wfTap(uWfWasAt[2], p), wfTap(uWfNowAt[2], p), uWfGround.z); h = h < -9e3 ? f : f < -9e3 ? h : mix(h, f, c); }
  return h${FOOT_GROUND_ON ? ' + (h < -9e3 ? 0. : wfRaise(d))' : ''};
}
`;

const heightMaterial = () => new ShaderMaterial({
  name: 'wild-forest-ground', side: DoubleSide, depthTest: false, depthWrite: false, toneMapped: false,
  blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor,
  vertexShader: 'varying float vH; void main(){ vec4 w=modelMatrix*vec4(position,1.); vH=w.y; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: 'varying float vH; void main(){ gl_FragColor=vec4(vH,0.,0.,1.); }',
});

const _c = new Color();

export class ForestGround {
  /** halves: half width of each map in true metres, near to far. */
  constructor(halves, size = 1024, easeSec = .45) {
    this.size = size; this.easeSec = easeSec;
    this.target = new WebGLArrayRenderTarget(size, size, halves.length * 2, { format: RedFormat, type: FloatType, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false, depthBuffer: false }); this.target.texture.name = 'wild-forest-ground';
    this.levels = halves.map((halfM, i) => ({ halfM, now: i * 2, was: i * 2 + 1, nowAt: null, wasAt: null, ease: 1, sig: null, at: -Infinity }));
    this.uniforms = { uWfHeights: { value: this.target.texture }, uWfNowAt: { value: halves.map(() => new Vector4()) }, uWfWasAt: { value: halves.map(() => new Vector4()) }, uWfGround: { value: new Vector4(1, 1, 1, 0) }, uWfReach: { value: new Vector3() } };
    this.scene = new Scene(); this.scene.matrixWorldAutoUpdate = false; this.scene.overrideMaterial = heightMaterial();
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 1, 40000); this.camera.matrixAutoUpdate = false; this.camera.matrixWorldAutoUpdate = false;
    this.camera.matrixWorld.set(1, 0, 0, 0, 0, 0, 1, 20000, 0, -1, 0, 0, 0, 0, 0, 1); // looking down, north up
    this.root = null; this.gathered = { meshes: [], parked: [] }; this.boxes = new WeakMap(); this.lastGather = -Infinity; this.epoch = null;
    this.stats = { captures: 0, ms: 0, msMax: 0, tiles: [0, 0, 0] };
  }
  get ready() { return this.levels.every((l) => l.nowAt); }
  /** No map is on its way from its last state to the new one. */
  get settled() { return this.levels.every((l) => l.ease >= 1); }
  /** The GPU copy is gone (context loss): draw every map again. */
  reset() { this.epoch = undefined; this.blend = false; }

  /** Bounds of a tile mesh: absolute x and z, height above the sea. */
  _bounds(m) {
    const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox, e = m.matrixWorld.elements, ox = this.root.matrixWorld.elements[12], oz = this.root.matrixWorld.elements[14];
    let r = this.boxes.get(m); if (!r) this.boxes.set(m, r = { x0: 0, x1: 0, z0: 0, z1: 0, lo: 0, hi: 0 });
    r.x0 = r.z0 = Infinity; r.x1 = r.z1 = -Infinity;
    for (let i = 0; i < 4; i++) { const x = i & 1 ? b.max.x : b.min.x, y = i & 2 ? b.max.y : b.min.y, wx = e[0] * x + e[4] * y + e[12] - ox, wz = e[2] * x + e[6] * y + e[14] - oz; r.x0 = Math.min(r.x0, wx); r.x1 = Math.max(r.x1, wx); r.z0 = Math.min(r.z0, wz); r.z1 = Math.max(r.z1, wz); }
    const up = e[9] * b.min.z, top = e[9] * b.max.z; r.lo = Math.min(up, top) + e[13]; r.hi = Math.max(up, top) + e[13];
    return r;
  }

  /** Lowest and highest drawn ground over a rectangle (absolute metres), or null: what block culling may trust. */
  range(x0, z0, x1, z1) {
    let lo = Infinity, hi = -Infinity;
    for (const m of this.gathered.meshes) { const b = this.boxes.get(m); if (b && b.x1 > x0 && b.x0 < x1 && b.z1 > z0 && b.z0 < z1) { if (b.lo < lo) lo = b.lo; if (b.hi > hi) hi = b.hi; } }
    return hi > -Infinity ? { lo, hi } : null;
  }
  /** Height near a point, from the closest of a few hundred vertices of the finest tile over it; NaN where no tile up to `widest` across is resident. For climate, not for contact. */
  height(x, z, widest = Infinity) {
    if (!this.root) return NaN; const w = this.root.matrixWorld.elements, sx = x + w[12], sz = z + w[14]; let best = null, size = Infinity;
    for (const m of this.gathered.meshes) { const b = this.boxes.get(m); if (b && b.x1 >= x && b.x0 <= x && b.z1 >= z && b.z0 <= z && b.x1 - b.x0 < size) { size = b.x1 - b.x0; best = m; } }
    if (!best || size > widest) return NaN;
    const p = best.geometry.attributes.position, a = p.array, n = p.count, e = best.matrixWorld.elements, step = Math.max(1, Math.floor(n / 240)) * p.itemSize; let d2 = Infinity, h = NaN;
    for (let i = 0; i < a.length; i += step) { const dx = e[0] * a[i] + e[4] * a[i + 1] + e[12] - sx, dz = e[2] * a[i] + e[6] * a[i + 1] + e[14] - sz, d = dx * dx + dz * dz, y = e[1] * a[i] + e[5] * a[i + 1] + e[9] * a[i + 2] + e[13]; if (d < d2 - 1e-6 || d <= d2 && y > h) { d2 = d; h = y; } } // of a skirt pair, the upper
    return h;
  }

  /** FINISH LINE (NATURE): n x n heights over a square of side `span` about (cx, cz), row 0 north, from the vertices of the drawn terrain, finest tile last; NaN where none lies. */
  relief(cx, cz, span, n) {
    const out = new Float32Array(n * n).fill(NaN), half = span / 2, x0 = cx - half, z0 = cz - half, list = []; if (!this.root) return out;
    for (const m of this.gathered.meshes) { const b = this.boxes.get(m); if (b && b.x1 > x0 && b.x0 < x0 + span && b.z1 > z0 && b.z0 < z0 + span) list.push([b.x1 - b.x0, m]); }
    list.sort((a, b) => b[0] - a[0]);
    const w = this.root.matrixWorld.elements, own = new Uint16Array(n * n);
    list.forEach(([, m], i) => {
      const p = m.geometry.attributes.position, a = p.array, e = m.matrixWorld.elements, step = Math.max(1, Math.floor(p.count / 3000)) * p.itemSize;
      for (let v = 0; v < a.length; v += step) {
        const q = Math.floor((e[0] * a[v] + e[4] * a[v + 1] + e[12] - w[12] - x0) / span * n), r = Math.floor((e[2] * a[v] + e[6] * a[v + 1] + e[14] - w[14] - z0) / span * n); if (q < 0 || r < 0 || q >= n || r >= n) continue;
        const at = r * n + q, h = e[1] * a[v] + e[5] * a[v + 1] + e[9] * a[v + 2] + e[13];
        if (own[at] !== i + 1 || h > out[at]) { own[at] = i + 1; out[at] = h; } // the upper one of a skirt pair
      }
    });
    return out;
  }

  /**
   * ctx: { renderer, map, root (the terrain's rebased parent), eye (scene), vel (scene units / s), k, now, dt, epoch }.
   * At most one map is captured a frame. All positions kept here are absolute (float64).
   */
  update(ctx) {
    const { renderer, map, root, eye, vel, k, now, dt, epoch } = ctx, w = root.matrixWorld.elements, ox = w[12], oz = w[14], ex = eye.x - ox, ez = eye.z - oz; this.root = root;
    if (epoch !== this.epoch) { this.epoch = epoch; for (const l of this.levels) { l.nowAt = l.wasAt = null; l.ease = 1; l.sig = null; l.at = -Infinity; } this.lastGather = -Infinity; }
    for (const l of this.levels) if (l.ease < 1) l.ease = Math.min(1, l.ease + dt / this.easeSec);
    if (now - this.lastGather > .18) {
      this.lastGather = now; gatherTerrainMeshes(map, this.gathered);
      for (const m of this.gathered.meshes) this._bounds(m);
      for (const l of this.levels) l.tiles = null;
    }
    let due = null, best = 0;
    for (let i = 0; i < this.levels.length; i++) {
      const l = this.levels[i], half = l.halfM * k, moved = l.nowAt ? Math.max(Math.abs(ex - l.nowAt.x), Math.abs(ez - l.nowAt.z)) / half : 9;
      if (l.ease < 1 && l.nowAt) continue;
      if (!l.tiles) {
        const x = l.nowAt?.x ?? ex, z = l.nowAt?.z ?? ez, list = []; let sig = 0;
        for (const m of this.gathered.meshes) { const b = this._bounds(m); if (b.x1 > x - half * 1.1 && b.x0 < x + half * 1.1 && b.z1 > z - half * 1.1 && b.z0 < z + half * 1.1) { list.push(m); sig = (Math.imul(sig ^ m.id, 0x01000193) + m.geometry.id) | 0; } }
        l.tiles = list; l.nextSig = sig;
      }
      if (!l.tiles.length) continue;
      const age = now - l.at, stale = l.nextSig !== l.sig && age > .25 + i * .35, drift = moved > .10;
      const want = (l.nowAt ? 0 : 50 - i) + (drift ? 4 + moved * 10 : 0) + (stale ? 1 + Math.min(3, age) : 0);
      if (want > best) { best = want; due = l; }
    }
    if (due && this._linked(renderer, due)) this._capture(renderer, due, ex, ez, ox, oz, vel, k, now);
    const u = this.uniforms, near = .5 * this.easeSec + .2;
    this.levels.forEach((l, i) => {
      const half = l.halfM * k, inv = .5 / half;
      for (const [at, key, layer] of [[l.nowAt, 'uWfNowAt', l.now], [l.wasAt, 'uWfWasAt', l.was]]) if (at) u[key].value[i].set(at.x + ox, at.z + oz, inv, layer); else u[key].value[i].w = -1;
      const e = l.ease; u.uWfGround.value.setComponent(i, e * e * (3 - 2 * e));
      // A fast pass reads less of the small maps: they must still cover it when the next one lands.
      u.uWfReach.value.setComponent(i, Math.max(half * .2, half * REACH - Math.hypot(vel.x, vel.z) * near));
    });
  }

  /** Its program is asked for with the first tile of the map; every tile has the same form. */
  _linked(renderer, l) {
    this.scene.children = l.tiles.slice(0, 1);
    try { return linked(renderer, this.scene, this.camera, this.target); } finally { this.scene.children = []; }
  }

  _capture(renderer, l, ex, ez, ox, oz, vel, k, now) {
    const t0 = performance.now(), half = l.halfM * k, texel = 2 * half / this.size, lead = Math.min(half * .12, Math.hypot(vel.x, vel.z) * .3), sp = Math.hypot(vel.x, vel.z) || 1;
    const x = Math.round((ex + vel.x / sp * lead) / texel) * texel, z = Math.round((ez + vel.z / sp * lead) / texel) * texel;
    [l.now, l.was] = [l.was, l.now]; l.wasAt = l.nowAt; l.nowAt = { x, z };
    const i = this.levels.indexOf(l);
    const sx = x + ox, sz = z + oz, list = [], c = this.camera; let sig = 0;
    for (const m of this.gathered.meshes) {
      if (!m.parent) continue; const b = this._bounds(m);
      const near = (d) => b.x1 > x - half * d && b.x0 < x + half * d && b.z1 > z - half * d && b.z0 < z + half * d;
      if (near(1.1)) sig = (Math.imul(sig ^ m.id, 0x01000193) + m.geometry.id) | 0;
      if (near(1.0)) list.push(m);
    }
    c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.updateProjectionMatrix();
    c.matrixWorld.elements[12] = sx; c.matrixWorld.elements[14] = sz; c.matrixWorldInverse.copy(c.matrixWorld).invert();
    const hidden = list.filter((m) => !m.visible); for (const m of hidden) m.visible = true;
    const target = renderer.getRenderTarget(), auto = renderer.autoClear, alpha = renderer.getClearAlpha(), gl = renderer.getContext(); renderer.getClearColor(_c);
    if (!this.blend) { this.blend = true; gl.getExtension('EXT_float_blend'); }
    this.scene.children = list;
    try {
      renderer.setRenderTarget(this.target, l.now); renderer.autoClear = false; renderer.state.buffers.color.setMask(true);
      gl.clearBufferfv(gl.COLOR, 0, [NO_GROUND, 0, 0, 0]);
      renderer.render(this.scene, c);
    } finally {
      this.scene.children = []; for (const m of hidden) m.visible = false;
      renderer.setRenderTarget(target); renderer.setClearColor(_c, alpha); renderer.autoClear = auto;
    }
    l.sig = sig; l.at = now; l.ease = l.wasAt ? 0 : 1; l.tiles = null;
    const s = this.stats, ms = performance.now() - t0; s.captures++; s.ms += (ms - s.ms) * .1; s.msMax = Math.max(s.msMax, ms); s.tiles[i] = list.length;
  }

  dispose() { this.target.dispose(); this.scene.overrideMaterial.dispose(); }
}
