/**
 * WILD EARTH B (FOREST): what is submitted. Per frame the CPU looks at blocks
 * of trees, never at a tree: which are in view, how near their nearest corner
 * is, and so how long a prefix of each block can hold a drawn tree. Impostors
 * go out in one multi-draw; the models close to the eye in one instanced draw
 * per form and level.
 */
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, Sphere, Vector3 } from 'three';
import { registerRangeHooks } from '../ultra-shadow-list.js';
import { BARE, DECIDUOUS, TREE_FORMS } from './forest-species.js';
import { buildTreeModel } from './forest-models.js';
import { createImpostorMaterials, createModelMaterials } from './forest-material.js';

const MAX_DRAWS = 4096, MODEL_CAP = 6144;
const _m = new Matrix4();

/** Side planes of a camera (scene space), widened by nothing: callers add their own radius. */
function sidePlanes(m, out) {
  const e = m.elements;
  for (let i = 0; i < 4; i++) { const a = i >> 1, s = i & 1 ? -1 : 1, o = i * 4; for (let c = 0; c < 4; c++) out[o + c] = e[c * 4 + 3] + s * e[c * 4 + a]; const l = Math.hypot(out[o], out[o + 1], out[o + 2]) || 1; for (let c = 0; c < 4; c++) out[o + c] /= l; }
  return out;
}
const outside = (p, x, y, z, r) => { for (let o = 0; o < 16; o += 4) if (p[o] * x + p[o + 1] * y + p[o + 2] * z + p[o + 3] < -r) return true; return false; };

/** A Mesh Three submits through its multi-draw path: six vertices a tree, numbered by gl_VertexID. */
class ImpostorMesh extends Mesh {
  constructor(material) {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3)); g.setDrawRange(0, 3); g.boundingSphere = new Sphere(new Vector3(), Infinity);
    super(g, material);
    this.isBatchedMesh = true; this._matricesTexture = this._indirectTexture = this._colorsTexture = this.colorTexture = null;
    this._multiDrawStarts = new Int32Array(MAX_DRAWS); this._multiDrawCounts = new Int32Array(MAX_DRAWS); this._multiDrawCount = 0;
    this.shadow = { starts: new Int32Array(MAX_DRAWS), counts: new Int32Array(MAX_DRAWS), at: new Float64Array(MAX_DRAWS * 4), n: 0, on: true };
    this.frustumCulled = false; this.matrixAutoUpdate = true; this.name = 'wild-forest-impostors';
    const planes = new Float64Array(16), view = { s: new Int32Array(MAX_DRAWS), c: new Int32Array(MAX_DRAWS) }; let saved = null;
    this.onBeforeShadow = (_r, _o, _c, light) => {
      saved = [this._multiDrawStarts, this._multiDrawCounts, this._multiDrawCount];
      const S = this.shadow; let n = 0;
      if (S.on && S.n) { sidePlanes(_m.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse), planes); for (let i = 0; i < S.n; i++) if (!outside(planes, S.at[i * 4], S.at[i * 4 + 1], S.at[i * 4 + 2], S.at[i * 4 + 3])) { view.s[n] = S.starts[i]; view.c[n++] = S.counts[i]; } }
      this._multiDrawStarts = view.s; this._multiDrawCounts = view.c; this._multiDrawCount = n; S.log?.push([light.right - light.left, n]); // log: probes only
    };
    this.onAfterShadow = () => { if (saved) [this._multiDrawStarts, this._multiDrawCounts, this._multiDrawCount] = saved; saved = null; };
    registerRangeHooks(this);
  }
  raycast() {}
  // Mesh.copy would share the draw arrays; nothing clones this mesh.
}

class ModelMesh extends Mesh {
  constructor(form, lod, uniforms) {
    const src = buildTreeModel(form, lod), g = new InstancedBufferGeometry(), { color, depth } = createModelMaterials(uniforms, form, lod);
    for (const k of ['position', 'normal', 'uv', 'aCard']) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index);
    g.setAttribute('aTree', new InstancedBufferAttribute(new Float32Array(MODEL_CAP), 1).setUsage(DynamicDrawUsage)); g.instanceCount = 0; g.boundingSphere = new Sphere(new Vector3(), Infinity);
    super(g, color);
    this.customDepthMaterial = depth; this.form = form; this.lod = lod; this.seen = 0; this.all = 0; this.frustumCulled = false; this.visible = false; this.name = `wild-forest-model-${form}-${lod}`;
    this.castShadow = lod === 1; this.receiveShadow = true;
    // Trees beside and behind the camera follow the visible ones: only the sun sees them.
    this.onBeforeShadow = () => { g.instanceCount = this.all; }; this.onAfterShadow = () => { g.instanceCount = this.seen; };
    if (lod === 1) registerRangeHooks(this);
  }
  raycast() {}
  push(ids, a, b, seen) {
    const n = Math.min(b - a, MODEL_CAP - this.all); if (n <= 0) return; this.geometry.attributes.aTree.array.set(n === b - a ? ids.subarray(a, b) : ids.subarray(a, a + n), this.all); this.all += n; if (seen) this.seen = this.all;
  }
  begin() { this.all = this.seen = 0; }
  end() {
    const g = this.geometry, a = g.attributes.aTree; g.instanceCount = this.seen; this.visible = this.lod === 1 ? this.all > 0 : this.seen > 0;
    if (this.all) { a.clearUpdateRanges(); a.addUpdateRange(0, this.all); a.needsUpdate = true; }
  }
}

export class ForestDraw {
  constructor(uniforms, shadows) {
    this.uniforms = uniforms; this.group = new Group(); this.group.name = 'wild-forest'; this.shadows = shadows;
    const m = this.materials = createImpostorMaterials(uniforms);
    this.far = new ImpostorMesh(m.color); this.far.customDepthMaterial = m.depth; this.far.castShadow = shadows; this.far.receiveShadow = true; this.group.add(this.far);
    this.models = new Map(); this.key = new Float64Array(MAX_DRAWS); this.s = new Int32Array(MAX_DRAWS); this.c = new Int32Array(MAX_DRAWS); this.planes = new Float64Array(16);
    this.stats = { blocks: 0, trees: 0, models: 0, tris: 0, draws: 0, shadowBlocks: 0, ms: 0 };
  }
  model(form, lod) {
    const k = form * 2 + lod; let m = this.models.get(k);
    if (!m) { this.models.set(k, m = new ModelMesh(form, lod, this.uniforms)); m.castShadow = lod === 1 && this.shadows; this.group.add(m); }
    return m;
  }

  /** One model a frame, so none is built or compiled the first time a tree comes near. True when all are made. */
  warm() {
    if (this.models.size < TREE_FORMS * 2) { const i = this.models.size; this.model(i >> 1, i & 1); this.warmed = 0; return false; }
    return ++this.warmed > 3;
  }

  /** view: { camera, ax, az (anchor), eye (scene), k, bend {cx, cz, k}, tier, weight } */
  update(engine, view) {
    const t0 = performance.now(), { camera, ax, az, eye, k, bend, tier: T } = view, P = sidePlanes(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), this.planes);
    const far = this.far, S = far.shadow; let n = 0, trees = 0; S.n = 0;
    for (const m of this.models.values()) m.begin();
    const list = (t, b, count, x, y, z, r, d, seen) => {
      const start = (t.start + t.blocks[b * 2]) * 6;
      if (seen && n < MAX_DRAWS) { this.s[n] = start; this.c[n] = count * 6; this.key[n] = Math.floor(Math.min(1e6, d)) * MAX_DRAWS + n; n++; trees += count; }
      if (t.ring === 'near' && d < T.cast[1] * 1.16 && S.n < MAX_DRAWS) { S.starts[S.n] = start; S.counts[S.n] = count * 6; S.at[S.n * 4] = x; S.at[S.n * 4 + 1] = y; S.at[S.n * 4 + 2] = z; S.at[S.n * 4 + 3] = r; S.n++; }
    };
    if (view.weight > 0) for (const t of engine.tiles.values()) {
      if (t.slot < 0 || !t.shape || t.birth <= 0) continue;
      const B = t.B, bs = t.span / B, reach = bs * .7072, near = t.ring === 'near', flat = Math.hypot(t.cx - ax - eye.x, t.cz - az - eye.z) - t.span * .7072;
      if (flat / k > (near ? T.hand[1] : T.edge[1])) continue;
      for (let b = 0; b < B * B; b++) {
        const count = t.blocks[b * 2 + 1]; if (!count) continue;
        const x = t.shape[b * 4] - ax, z = t.shape[b * 4 + 2] - az, dx = x - eye.x, dz = z - eye.z, h = Math.hypot(dx, dz), bd = (x - bend.cx) ** 2 + (z - bend.cz) ** 2;
        const g = t.shape[b * 4 + 1], known = Number.isFinite(g), y = (known ? g : eye.y - 200) + 12 - bd * bend.k, half = t.shape[b * 4 + 3] / 2 + 26, r = Math.hypot(reach + 14 * k, half);
        // True metres to the nearest and farthest a tree of this block can be.
        const lo = Math.hypot(Math.max(0, h - reach) / k, known ? Math.max(0, Math.abs(y - eye.y) - half) : 0), hi = Math.hypot((h + reach) / k, Math.abs(y - eye.y) + half);
        let share;
        if (near) { if (lo > T.hand[1]) continue; share = lo < T.dense ? 1 : (T.dense / lo) ** T.thin; if (lo > T.hand[0]) { const q = (lo - T.hand[0]) / (T.hand[1] - T.hand[0]); share *= 1 - q * q * (3 - 2 * q); } }
        else { if (lo > T.edge[1] || hi < T.hand[0] && view.covered(t, b)) continue; share = lo < T.standDense ? 1 : (T.standDense / lo) ** T.standThin; if (lo > T.edge[0]) { const q = (lo - T.edge[0]) / (T.edge[1] - T.edge[0]); share *= 1 - q * q * (3 - 2 * q); } }
        const draw = Math.min(count, Math.ceil(count * share * 1.115 + 1)), seen = !outside(P, x, y, z, r);
        // Impostors take over inside the model band; a block wholly nearer has none to draw.
        if (hi > T.model[0] * .9 || !near) list(t, b, draw, x, y, z, r, lo, seen);
        if (near && lo < T.model[1] * 1.1) this._models(t, b, view, P, x, z, y, half);
      }
    }
    this.flush();
    this.key.subarray(0, n).sort();
    for (let i = 0; i < n; i++) { const j = this.key[i] % MAX_DRAWS; far._multiDrawStarts[i] = this.s[j]; far._multiDrawCounts[i] = this.c[j]; }
    far._multiDrawCount = n; far.visible = n > 0 || S.n > 0; S.on = this.shadows;
    let models = 0, tris = trees * 2, draws = n ? 1 : 0;
    const warming = !(this.warmed > 3);
    for (const m of this.models.values()) { m.end(); if (warming) m.visible = true; models += m.seen; if (m.seen) { draws++; tris += m.seen * m.geometry.index.count / 3; } }
    Object.assign(this.stats, { blocks: n, trees, models, tris, draws, shadowBlocks: S.n }); this.stats.ms += (performance.now() - t0 - this.stats.ms) * .05;
  }

  /** The 2 x 2 near cells of a block, to the form lists of both levels. */
  _models(t, b, view, P, bx, bz, y, half) {
    const { eye, k, tier: T } = view, B = t.B, cs = t.span / 16, per = 16 / B, i0 = (b % B) * per, j0 = Math.floor(b / B) * per, reach = cs * .7072, r = Math.hypot(reach + 9 * k, half), leaf = t.leaf ?? 1;
    for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) {
      const x = bx + (i + .5 - per / 2) * cs, z = bz + (j + .5 - per / 2) * cs, h = Math.hypot(x - eye.x, z - eye.z), lo = Math.hypot(Math.max(0, h - reach) / k, Math.max(0, Math.abs(y - eye.y) - half));
      if (lo > T.model[1] * 1.1) continue;
      const hi = Math.hypot((h + reach) / k, Math.abs(y - eye.y) + half), seen = !outside(P, x, y, z, r), at = (j0 + j) * 16 + i0 + i, cell = at * TREE_FORMS, ids = view.nearCell(t, at);
      for (const f of t.formsIn) {
        const a = t.nearAt[cell + f], e = t.nearAt[cell + f + 1]; if (e <= a) continue;
        for (const form of DECIDUOUS[f] && leaf < .995 ? [f, BARE] : [f]) {
          if (seen && lo < T.modelNear[1] * 1.1) this.model(form, 0).push(ids, a, e, true);
          this._later(form, ids, a, e, seen && hi > T.modelNear[0] * .9);
        }
      }
    }
  }
  /** Level 1 keeps what is seen first; the rest waits until every seen cell is in. */
  _later(form, ids, a, b, seen) { const m = this.model(form, 1); if (seen) m.push(ids, a, b, true); else (this.wait ??= []).push(m, ids, a, b); }
  flush() { const w = this.wait; if (!w) return; for (let i = 0; i < w.length; i += 4) w[i].push(w[i + 1], w[i + 2], w[i + 3], false); w.length = 0; }

  dispose() { for (const m of [this.far, ...this.models.values()]) { m.geometry.dispose(); m.material.dispose(); m.customDepthMaterial?.dispose(); } this.models.clear(); this.group.clear(); }
}
