/**
 * NATURE: what is submitted. Far from the eye the CPU looks at blocks of trees:
 * which are in view, how near their nearest corner is, and so how long a prefix
 * of each block can hold a drawn tree; they go out as impostors in one
 * multi-draw. Within the reach of the models it looks at every tree, so that
 * each is submitted once, to the level it shows at its distance: one instanced
 * draw per form and level. The shader decides again, to the pixel.
 */
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, Sphere, Vector3 } from 'three';
import { registerRangeHooks } from '../../ultra-shadow-list.js';
import { createBareMaterials } from './bare-crowns.js';
import { CELLS } from './near-list.js';
import { LONE } from './forest-config.js';
import { BARE_OF, FORMS, HAZE, TREE_FORMS } from './species.js';
import { createImpostorMaterials, createModelMaterials } from './tree-material.js';
import { LEVELS } from './trees.js';

const MAX_DRAWS = 4096, MAX_CELLS = 512, CAPS = [512, 1536, 4096], LAST = LEVELS - 1, CAST = LEVELS;
const DEPTH_M = 1300; // past it a crown and the ground behind it go the same way on the screen
const _m = new Matrix4();
const len2 = (x, y) => Math.sqrt(x * x + y * y); // the library's own two-argument form costs many times as much

/** Side planes of a camera (scene space), widened by nothing: callers add their own radius. */
function sidePlanes(m, out) {
  const e = m.elements;
  for (let i = 0; i < 4; i++) { const a = i >> 1, s = i & 1 ? -1 : 1, o = i * 4; for (let c = 0; c < 4; c++) out[o + c] = e[c * 4 + 3] + s * e[c * 4 + a]; const l = Math.sqrt(out[o] ** 2 + out[o + 1] ** 2 + out[o + 2] ** 2) || 1; for (let c = 0; c < 4; c++) out[o + c] /= l; }
  return out;
}
const outside = (p, x, y, z, r) => { for (let o = 0; o < 16; o += 4) if (p[o] * x + p[o + 1] * y + p[o + 2] * z + p[o + 3] < -r) return true; return false; };

/** Six vertices a tree, numbered by gl_VertexID; what three's multi-draw path asks of a mesh. */
const cardGeometry = () => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3)); g.setDrawRange(0, 3); g.boundingSphere = new Sphere(new Vector3(), Infinity); return g; };
function multiDraw(mesh, starts, counts) {
  mesh.isBatchedMesh = true; mesh._matricesTexture = mesh._indirectTexture = mesh._colorsTexture = mesh.colorTexture = null;
  mesh._multiDrawStarts = starts; mesh._multiDrawCounts = counts; mesh._multiDrawCount = 0;
}

/** The pictures of all trees but the bare ones, and everybody's shadows. */
class ImpostorMesh extends Mesh {
  constructor(geometry, material) {
    super(geometry, material);
    multiDraw(this, new Int32Array(MAX_DRAWS), new Int32Array(MAX_DRAWS));
    this.shadow = { starts: new Int32Array(MAX_DRAWS), counts: new Int32Array(MAX_DRAWS), at: new Float64Array(MAX_DRAWS * 4), n: 0, on: true };
    this.frustumCulled = false; this.matrixAutoUpdate = true; this.name = 'nature-impostors';
    const planes = new Float64Array(16), view = { s: new Int32Array(MAX_DRAWS), c: new Int32Array(MAX_DRAWS) }; let saved = null;
    this.onBeforeShadow = (_r, _o, _c, light) => {
      saved = [this._multiDrawStarts, this._multiDrawCounts, this._multiDrawCount];
      const S = this.shadow; let n = 0;
      if (S.on && S.n) { sidePlanes(_m.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse), planes); for (let i = 0; i < S.n; i++) if (!outside(planes, S.at[i * 4], S.at[i * 4 + 1], S.at[i * 4 + 2], S.at[i * 4 + 3])) { view.s[n] = S.starts[i]; view.c[n++] = S.counts[i]; } }
      this._multiDrawStarts = view.s; this._multiDrawCounts = view.c; this._multiDrawCount = n;
    };
    this.onAfterShadow = () => { if (saved) [this._multiDrawStarts, this._multiDrawCounts, this._multiDrawCount] = saved; saved = null; };
    registerRangeHooks(this);
  }
  raycast() {}
}

/** Bare crowns, or their depth: the same blocks, those that hold any, the farthest first. */
class BareMesh extends Mesh {
  constructor(geometry, material, name, order) {
    super(geometry, material);
    multiDraw(this, new Int32Array(MAX_DRAWS), new Int32Array(MAX_DRAWS));
    this.frustumCulled = false; this.receiveShadow = true; this.name = name; this.renderOrder = order; this.visible = false;
  }
  raycast() {}
}

/** The trees of one form at one level. `slot` CAST: those that throw shadows near the eye, in the last level, which only the sun sees. */
class ModelMesh extends Mesh {
  constructor(form, slot, uniforms, source) {
    const level = Math.min(slot, LAST), cast = slot === CAST, g = new InstancedBufferGeometry(), { color, depth } = createModelMaterials(uniforms, form, level), cap = CAPS[level];
    for (const k of ['aPos', 'aUv', 'aOpen', 'aKind']) g.setAttribute(k, source.attributes[k]);
    g.setIndex(source.index);
    g.setAttribute('aTree', new InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(DynamicDrawUsage)); g.instanceCount = 0; g.boundingSphere = new Sphere(new Vector3(), Infinity);
    super(g, color);
    this.form = form; this.level = level; this.cast = cast; this.cap = cap; this.count = 0; this.frustumCulled = false; this.visible = false; this.name = `nature-tree-${form}-${cast ? 'cast' : level}`;
    this.castShadow = cast; this.receiveShadow = true;
    if (cast) { this.customDepthMaterial = depth; this.onBeforeShadow = () => { g.instanceCount = this.count; }; this.onAfterShadow = () => { g.instanceCount = 0; }; registerRangeHooks(this); this.userData.paceRange = true; } else depth.dispose();
  }
  raycast() {}
  push(ids, n) { n = Math.min(n, this.cap - this.count); if (n > 0) this.geometry.attributes.aTree.array.set(ids.subarray(0, n), this.count); this.count += Math.max(0, n); }
  end() {
    const g = this.geometry, a = g.attributes.aTree, n = this.count; this.visible = n > 0; if (!this.cast) g.instanceCount = n;
    if (n) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; }
  }
}

export class TreeDraw {
  constructor(uniforms, shadows, trees) {
    this.uniforms = uniforms; this.trees = trees; this.group = new Group(); this.group.name = 'nature-forest'; this.shadows = shadows;
    const m = createImpostorMaterials(uniforms), cards = cardGeometry();
    this.far = new ImpostorMesh(cards, m.color); this.far.customDepthMaterial = m.depth; this.far.castShadow = shadows; this.far.receiveShadow = true; this.group.add(this.far);
    const wood = createBareMaterials(uniforms); // with a reversed depth buffer three draws the larger order first
    this.bare = new BareMesh(cards, wood.color, 'nature-bare', -1); this.bareDepth = new BareMesh(cards, wood.mask, 'nature-bare-depth', -1.5); this.bare.userData.warmForLaunch = this.bareDepth.userData.warmForLaunch = true; // the first jump into a winter does not wait for their programs
    this.group.add(this.bare, this.bareDepth); this.leafless = new Uint8Array(MAX_DRAWS);
    this.models = new Map(); this.key = new Float64Array(MAX_DRAWS); this.s = new Int32Array(MAX_DRAWS); this.c = new Int32Array(MAX_DRAWS); this.planes = new Float64Array(16);
    this.slots = shadows ? LEVELS + 1 : LEVELS; this.cellOf = []; this.cellAt = new Int32Array(MAX_CELLS); this.cellKey = new Float64Array(MAX_CELLS); this.cells = 0; this.picked = Array.from({ length: this.slots }, () => new Float32Array(CAPS[LAST]));
    this.stats = { blocks: 0, trees: 0, models: 0, tris: 0, draws: 0, shadowBlocks: 0, cast: 0, ms: 0 };
  }
  model(form, slot) {
    const k = form * this.slots + slot; let m = this.models.get(k);
    if (!m) { this.models.set(k, m = new ModelMesh(form, slot, this.uniforms, this.trees.geometry(form, Math.min(slot, LAST)))); this.group.add(m); }
    return m;
  }

  /**
   * Two models a frame, so none is built or compiled the first time a tree comes near. True when all are made. A tree that is already near asks
   * for its own model out of turn: so the next one is the next that is missing, not the one after as many as there are (it stuck there for ever).
   */
  warm() {
    const all = TREE_FORMS * this.slots; this.next ??= 0;
    for (let n = 0; n < 2; n++) { while (this.next < all && this.models.has(this.next)) this.next++; if (this.next >= all) break; this.model(Math.floor(this.next / this.slots), this.next % this.slots); this.warmed = 0; if (n) return false; }
    return ++this.warmed > 3;
  }

  /** view: { camera, ax, az (anchor), eye (scene), k, bend {cx, cz, k}, tier, weight, now, covered(tile, block), nearCell(tile, cell), height(x, z) of the drawn ground or NaN, bare(from, to height), loose: true metres the eye may have moved before this choice is used for the last time (pace/turns.js) } */
  update(engine, view) {
    const t0 = performance.now(), { camera, ax, az, eye, k, bend, tier: T, loose: m = 0 } = view, P = sidePlanes(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), this.planes);
    const far = this.far, S = far.shadow, out = T.lod[LAST]; let n = 0, trees = 0; S.n = this.cells = 0; this.asked = false;
    for (const m of this.models.values()) m.count = 0;
    const list = (t, b, count, x, y, z, r, d, seen) => {
      const start = (t.start + t.blocks[b * 2]) * 6;
      if (seen && n < MAX_DRAWS) { this.leafless[n] = this._bare(t, b, view, y, r) > 0 ? 1 : 0; this.s[n] = start; this.c[n] = count * 6; this.key[n] = Math.floor(Math.min(1e6, d)) * MAX_DRAWS + n; n++; trees += count; }
      if (t.ring === 'near' && d < T.cast[1] * 1.16 && S.n < MAX_DRAWS) { S.starts[S.n] = start; S.counts[S.n] = count * 6; S.at[S.n * 4] = x; S.at[S.n * 4 + 1] = y; S.at[S.n * 4 + 2] = z; S.at[S.n * 4 + 3] = r; S.n++; }
    };
    if (view.weight > 0) for (const t of engine.tiles.values()) {
      if (t.slot < 0 || !t.shape || t.birth <= 0) continue;
      const B = t.B, bs = t.span / B, reach = bs * 0.7072, near = t.ring === 'near', flat = len2(t.cx - ax - eye.x, t.cz - az - eye.z) - t.span * 0.7072;
      if (flat / k - m > (near ? T.hand[1] : T.edge[1])) continue;
      // A whole tile beside or behind the view: only a near one still matters, for the shadows it throws in.
      if (flat / k - m > (near ? T.cast[1] * 1.16 : 0) && this._hidden(t, P, ax, az, bend, k)) continue;
      for (let b = 0; b < B * B; b++) {
        const count = t.blocks[b * 2 + 1]; if (!count) continue;
        const x = t.shape[b * 4] - ax, z = t.shape[b * 4 + 2] - az, dx = x - eye.x, dz = z - eye.z, h = len2(dx, dz), bd = (x - bend.cx) ** 2 + (z - bend.cz) ** 2;
        const g = t.shape[b * 4 + 1], known = Number.isFinite(g), y = (known ? g : eye.y - 200) + 12 - bd * bend.k, half = t.shape[b * 4 + 3] / 2 + 30, r = len2(reach + 16 * k, half);
        // True metres to the nearest and farthest a tree of this block can be.
        const lo = Math.max(0, len2(Math.max(0, h - reach) / k, known ? Math.max(0, Math.abs(y - eye.y) - half) : 0) - m), hi = len2((h + reach) / k, Math.abs(y - eye.y) + half) + m;
        let share;
        if (near) { if (lo > T.hand[1]) continue; share = lo < T.dense ? 1 : (T.dense / lo) ** T.thin; if (lo > T.hand[0]) { const q = (lo - T.hand[0]) / (T.hand[1] - T.hand[0]); share *= 1 - q * q * (3 - 2 * q); } }
        else { if (lo > T.edge[1] || hi < T.hand[0] * LONE[0] && view.covered(t, b)) continue; share = lo < T.standDense ? 1 : (T.standDense / lo) ** T.standThin; if (lo > T.edge[0]) { const q = (lo - T.edge[0]) / (T.edge[1] - T.edge[0]); share *= 1 - q * q * (3 - 2 * q); } }
        const draw = Math.min(count, Math.ceil(count * share * 1.115 + 1)), seen = !outside(P, x, y, z, r);
        // Impostors take over inside the last model band; a block wholly nearer has none to draw, and only those past the casting models throw a shadow.
        if (hi > T.castLod[0] * 0.9 || !near) list(t, b, draw, x, y, z, r, lo, seen && (!near || hi > T.bare[0] * 0.9));
        if (near && lo < out[1] * 1.1) this._cells(t, b, view, P, y, half);
      }
    }
    this.cellKey.subarray(0, this.cells).sort();
    for (let i = 0; i < this.cells; i++) { const j = this.cellKey[i] % MAX_CELLS; this._cell(this.cellOf[j], this.cellAt[j] >> 1, (this.cellAt[j] & 1) === 1, view, P); }
    this.cellOf.length = 0;
    this.key.subarray(0, n).sort();
    for (let i = 0; i < n; i++) { const j = this.key[i] % MAX_DRAWS; far._multiDrawStarts[i] = this.s[j]; far._multiDrawCounts[i] = this.c[j]; }
    far._multiDrawCount = n; far.visible = n > 0 || S.n > 0; S.on = this.shadows;
    let w = 0, z = 0; const B = this.bare, D = this.bareDepth;
    for (let i = n - 1; i >= 0; i--) {
      const j = this.key[i] % MAX_DRAWS; if (!this.leafless[j]) continue;
      B._multiDrawStarts[w] = this.s[j]; B._multiDrawCounts[w++] = this.c[j];
      if (this.key[i] < DEPTH_M * MAX_DRAWS) { D._multiDrawStarts[z] = this.s[j]; D._multiDrawCounts[z++] = this.c[j]; }
    }
    B._multiDrawCount = w; D._multiDrawCount = z; B.visible = w > 0; D.visible = z > 0;
    let models = 0, tris = trees * 2, draws = (n ? 1 : 0) + (w ? 1 : 0) + (z ? 1 : 0), cast = 0;
    const warming = !(this.warmed > 3);
    for (const m of this.models.values()) { m.end(); if (warming) m.visible = true; const size = m.count * m.geometry.index.count / 3; if (m.cast) cast += size; else if (m.count) { models += m.count; draws++; tris += size; } }
    Object.assign(this.stats, { blocks: n, trees, models, tris, draws, shadowBlocks: S.n, cast }); this.stats.ms += (performance.now() - t0 - this.stats.ms) * 0.05;
  }

  /** Is a tile wholly outside the view? Its lowest and highest ground is looked up again only when its shape has changed. */
  _hidden(t, P, ax, az, bend, k) {
    if (t.boxAt !== t.shapedAt) {
      t.boxAt = t.shapedAt; t.lo = Infinity; t.hi = -Infinity;
      for (let b = 0; b < t.B * t.B; b++) if (t.blocks[b * 2 + 1]) {
        const g = t.shape[b * 4 + 1], h = t.shape[b * 4 + 3] / 2 + 30;
        if (!Number.isFinite(g)) { t.lo = -500; t.hi = 6000; break; }
        t.lo = Math.min(t.lo, g - h); t.hi = Math.max(t.hi, g + h);
      }
    }
    const x = t.cx - ax, z = t.cz - az, d = len2(x - bend.cx, z - bend.cz), wide = t.span * 0.7072, near = Math.max(0, d - wide) ** 2 * bend.k, far = (d + wide) ** 2 * bend.k; // how far the bent world has sunk there
    return outside(P, x, (t.lo + t.hi - near - far) / 2, z, len2(wide + 16 * k, (t.hi - t.lo + far - near) / 2));
  }
  /** Whether a block's trees stand in leaf (0), bare (1) or some of each: worked out again only when the season or the ground has changed. */
  _bare(t, b, view, y, half) {
    if (t.bareOf !== view.season || t.bareAt !== t.shapedAt) { t.bareOf = view.season; t.bareAt = t.shapedAt; (t.bare ??= new Float32Array(t.B * t.B)).fill(-1); }
    if (t.bare[b] < 0) t.bare[b] = view.bare(y - half, y + half);
    return t.bare[b];
  }
  /** The near cells of a block that may hold a model in view or a caster beside the eye, with their distance: the nearest are drawn first. */
  _cells(t, b, view, P, y, half) {
    const { eye, k, tier: T, ax, az, loose: m = 0 } = view, per = CELLS / t.B, i0 = (b % t.B) * per, j0 = Math.floor(b / t.B) * per, reach = t.span / CELLS * 0.7072, r = len2(reach + 16 * k, half);
    for (let j = j0; j < j0 + per; j++) for (let i = i0; i < i0 + per && this.cells < MAX_CELLS; i++) {
      const x = t.cx - ax + ((i + 0.5) / CELLS - 0.5) * t.span, z = t.cz - az + ((j + 0.5) / CELLS - 0.5) * t.span, d = Math.max(0, Math.max(0, len2(x - eye.x, z - eye.z) - reach) / k - m);
      if (d > T.lod[LAST][1] * 1.1) continue;
      const seen = !outside(P, x, y, z, r); if (!seen && (!this.shadows || d > T.castLod[1] * 1.1)) continue;
      const n = this.cells++; this.cellOf[n] = t; this.cellAt[n] = (j * CELLS + i) * 2 + (seen ? 1 : 0); this.cellKey[n] = Math.floor(d) * MAX_CELLS + n;
    }
  }
  /** The drawn ground at 3 x 3 points of a near cell, and how far a tree between them may stand from what they say. Asked again every two seconds, one cell a frame: the terrain refines under it. */
  _lie(t, c, view, guess) {
    const H = (t.lie ??= new Float32Array(CELLS * CELLS * 10)), at = (t.lieAt ??= new Float32Array(CELLS * CELLS).fill(-1)), o = c * 10;
    if (at[c] >= 0 && (this.asked || view.now - at[c] < 2)) return o;
    if (at[c] >= 0) this.asked = true;
    let lo = Infinity, hi = -Infinity, all = true; const x0 = t.cx + ((c % CELLS) / CELLS - 0.5) * t.span, z0 = t.cz + (Math.floor(c / CELLS) / CELLS - 0.5) * t.span, s = t.span / CELLS / 2;
    for (let i = 0; i < 9; i++) { let h = view.height(x0 + (i % 3) * s, z0 + Math.floor(i / 3) * s); if (!Number.isFinite(h)) { h = guess; all = false; } H[o + i] = h; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    H[o + 9] = all ? 3 + (hi - lo) * 0.12 : 60; at[c] = all ? view.now : Math.max(0, view.now - 1.5);
    return o;
  }
  /** Every tree of a near cell, to the level it shows and to the casters. */
  _cell(t, c, seen, view, P) {
    const { eye, k, tier: T, ax, az, bend } = view, L = T.lod, [S0, S1, S2, S3] = this.picked, span = t.span, i2 = (c % CELLS) * 2, j2 = Math.floor(c / CELLS) * 2, b = Math.floor(j2 * t.B / CELLS / 2) * t.B + Math.floor(i2 * t.B / CELLS / 2);
    const x0 = t.cx - ax - span / 2 - eye.x, z0 = t.cz - az - span / 2 - eye.z, sink = ((x0 + (i2 + 1) / CELLS / 2 * span + eye.x - bend.cx) ** 2 + (z0 + (j2 + 1) / CELLS / 2 * span + eye.z - bend.cz) ** 2) * bend.k;
    const known = Number.isFinite(t.shape[b * 4 + 1]), mid = known ? t.shape[b * 4 + 1] : eye.y - 200, bare = this._bare(t, b, view, mid, t.shape[b * 4 + 3] / 2 + 30), o0 = this._lie(t, c, view, mid), H = t.lie, near = 1 / (k * k), ids = view.nearCell(t, c), spots = t.nearSpot;
    for (const f of t.formsIn) {
      const from = t.nearAt[c * TREE_FORMS + f], to = t.nearAt[c * TREE_FORMS + f + 1]; if (to <= from) continue;
      const F = FORMS[f], up = F.h * 0.5 - sink - eye.y, slack = H[o0 + 9] + F.h * 0.2 + (view.loose ?? 0), r = (Math.max(F.r * 2.2, F.h * 0.75) + slack) * k;
      const in1 = L[0][0] - slack, in2 = L[1][0] - slack, out0 = L[0][1] + slack, out1 = L[1][1] + slack, out2 = L[2][1] + slack, sun = this.shadows ? T.castLod[1] + slack : 0; let n0 = 0, n1 = 0, n2 = 0, n3 = 0;
      for (let q = from; q < to; q++) {
        const w = spots[q], u = (w >>> 20) / 4096, v = (w >>> 8 & 4095) / 4096, x = x0 + u * span, z = z0 + v * span, p = u * CELLS * 2 - i2, s = v * CELLS * 2 - j2, iu = p < 1 ? 0 : 1, iv = s < 1 ? 0 : 1, a = p - iu, e = s - iv, o = o0 + iv * 3 + iu;
        const y = (H[o] * (1 - a) + H[o + 1] * a) * (1 - e) + (H[o + 3] * (1 - a) + H[o + 4] * a) * e + up, d = Math.sqrt((x * x + z * z) * near + y * y) * (0.91 + (w & 255) * (0.18 / 255)); // wfBand
        if (d < sun) S3[n3++] = ids[q];
        if (!seen || d > out2 || P[0] * x + P[1] * y + P[2] * z < -r || P[4] * x + P[5] * y + P[6] * z < -r || P[8] * x + P[9] * y + P[10] * z < -r || P[12] * x + P[13] * y + P[14] * z < -r) continue; // the four sides meet in the eye
        if (d < out0) S0[n0++] = ids[q];
        if (d > in1 && d < out1) S1[n1++] = ids[q];
        if (d > in2) S2[n2++] = ids[q];
      }
      for (const form of bare > 0 && BARE_OF[f] !== f ? bare >= 1 ? [BARE_OF[f]] : [f, BARE_OF[f]] : [f]) {
        if (n0) this.model(form, 0).push(S0, n0); if (n1) this.model(form, 1).push(S1, n1); if (n2 && !HAZE.includes(form)) this.model(form, 2).push(S2, n2); if (n3) this.model(form, CAST).push(S3, n3);
      }
    }
  }

  dispose() { for (const m of [this.far, this.bare, this.bareDepth, ...this.models.values()]) { m.geometry.dispose(); m.material.dispose(); m.customDepthMaterial?.dispose(); } this.models.clear(); this.group.clear(); }
}
