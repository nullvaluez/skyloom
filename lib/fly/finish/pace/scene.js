import { Frustum, Material, Matrix4, Object3D, Scene, VSMShadowMap, WebGLCoordinateSystem } from 'three';
import { steady } from './steady.js';
import { onTheCard } from './submit.js';

/**
 * One membership of the scene (audit/pace.md, section 3.2).
 *
 * three walks the whole tree for every render: once to compose and multiply
 * all matrices, once to cull, once more for every shadow cascade. Of 430
 * objects 40 move. Here the tree is a flat list in drawing order that follows
 * its child events; a matrix is composed again only when position, rotation or
 * scale differ from the last time, and three gets a scene whose children are
 * exactly what the camera sees, or what casts a shadow.
 *
 * The result is three's own, bit for bit: the same matrices, the same draws in
 * the same order (scripts/finish/verify-pace.mjs). Subtrees that bring their
 * own matrix code (cameras, skins, text) are handed to it as before.
 */
const PLAIN = Object3D.prototype.updateMatrixWorld, COMPOSE = Object3D.prototype.updateMatrix, FIELDS = 16, BALL = 20;
const LOOSE = 1, LOD = 2, LIGHT = 4, DRAWN = 8, WHOLE = 16, SPRITE = 32, MOVER = 64, GROUP = 128, STILL = 256, AFRESH = 4; // STILL: a tile of the ground or something on it, which stands where it was put (AFRESH: asked in so many pictures after it came, then in every sixteenth); LOOSE: below a node with matrix code of its own (MOVER); WHOLE: three walks the subtree itself
const drawable = (o) => o.isMesh || o.isLine || o.isPoints || o.isSprite;
const indexes = new WeakMap();

/** The index of a scene that has one: { nodes, seen, moved, version, see(), castersIn(frustum, out), drawablesIn(frustum, out) }. */
export const sceneIndex = (scene) => indexes.get(scene) ?? null;

export class SceneIndex {
  constructor(scene) {
    this.scene = scene;
    this.children = scene.children; // the tree's own list; three only ever changes what is in it
    /** Raised whenever something is added to the tree, removed from it or moved within it. */
    this.version = 0;
    this.nodes = [];
    this.parents = new Int32Array(0);
    this.kinds = new Uint16Array(0);
    this.asks = new Uint8Array(0); // by slot: in how many more pictures a STILL one is asked
    /** 1 while a node and all above it are visible, by position in `nodes`. */
    this.seen = new Uint8Array(0);
    this.moved = new Uint8Array(0);
    this.slots = new Int32Array(0);
    this.last = new Float64Array(0); // position, quaternion and scale, or a matrix set by hand, as they were last time; from 12 on four numbers of the world matrix they gave
    this.balls = new Float64Array(0); // world sphere and what it was made from
    this.free = [];
    this.slotCount = 0;
    this.slotOf = new Map();
    this.under = []; // the parent a node had when its matrix was made, by slot
    this.holder = []; // who has the slot
    this.met = []; // the rebuild that met him last
    this.builds = 0;
    this.drawn = [];
    this.casters = [];
    this.dirty = true;
    this.turn = 0;
    this.part = 0;
    this.visitor = null;
    this.items = []; // by slot: the line three's render list gets for a drawable
    this.chosen = []; // levels of detail already updated in this pass
    this.touched = () => { this.dirty = true; };
    indexes.set(scene, this);
  }

  /** Something is born or goes every few frames in flight: nothing is made anew here that can be kept. */
  rebuild() {
    const { nodes, slotOf, touched, free, holder, met, under } = this, build = ++this.builds, fresh = []; // fresh: new here, or under a new parent
    let n = 0;
    const visit = (o, parent, loose, whole, still) => {
      const i = n++, custom = (o.updateMatrixWorld !== PLAIN || o.updateMatrix !== COMPOSE) && o !== this.scene;
      let kind = loose || custom ? LOOSE : 0;
      if (custom && !loose) kind |= MOVER;
      if (still) kind |= STILL;
      if (!whole) {
        if (o.isLOD) kind |= LOD;
        else if (o.isLight) kind |= LIGHT;
        if (o.isSprite) kind |= SPRITE;
        if (o.isGroup) kind |= GROUP;
        // Handed over with everything below it: a drawable with children, a group with an order of its own.
        if (drawable(o) || o.isLightProbeGrid || (o.isGroup && o.renderOrder !== 0)) kind |= o.children.length || !drawable(o) ? DRAWN | WHOLE : DRAWN;
        else if (o.isLight && o.children.length) kind |= DRAWN | WHOLE;
      }
      if (i >= this.parents.length) for (const k of ['parents', 'kinds', 'slots', 'moved', 'seen']) { const was = this[k]; this[k] = new was.constructor(Math.ceil(i * 1.5) + 256); this[k].set(was); }
      nodes[i] = o; this.parents[i] = parent; this.kinds[i] = kind;
      let slot = slotOf.get(o);
      if (slot === undefined) {
        slotOf.set(o, slot = free.pop() ?? this.slotCount++);
        holder[slot] = o;
        o.addEventListener('childadded', touched); o.addEventListener('childremoved', touched);
        fresh.push(slot);
      } else if (under[slot] !== o.parent) fresh.push(slot);
      this.slots[i] = slot; met[slot] = build; under[slot] = o.parent;
      const { children } = o === this.scene ? this : o, below = loose || custom, inside = whole || (kind & WHOLE) !== 0;
      for (let c = 0; c < children.length; c++) visit(children[c], i, below, inside, still || o.isTile === true);
    };
    visit(this.scene, -1, false, false, false);
    nodes.length = n;
    for (let slot = 0; slot < this.slotCount; slot++) {
      const o = holder[slot];
      if (o === null || met[slot] === build) continue;
      free.push(slot); under[slot] = holder[slot] = null; this.items[slot] = undefined; slotOf.delete(o); o.removeEventListener('childadded', touched); o.removeEventListener('childremoved', touched);
    }
    this.moved.fill(0, 0, n); this.seen.fill(0, 0, n);
    if (this.last.length < this.slotCount * FIELDS) {
      const room = Math.ceil(this.slotCount * 1.5), last = new Float64Array(room * FIELDS).fill(NaN), balls = new Float64Array(room * BALL).fill(NaN), asks = new Uint8Array(room);
      last.set(this.last); balls.set(this.balls); asks.set(this.asks); this.last = last; this.balls = balls; this.asks = asks;
    }
    for (const slot of fresh) { this.asks[slot] = AFRESH; this.last.fill(NaN, slot * FIELDS, (slot + 1) * FIELDS); this.balls.fill(NaN, slot * BALL, (slot + 1) * BALL); }
    this.dirty = false;
    this.version++;
  }

  /**
   * scene.updateMatrixWorld(force), with nothing done for what has not moved.
   * three makes every matrix below a self-composing node again in every frame.
   * So a node counts as changed by its own numbers, by its parent, or by a
   * world matrix that somebody has touched since.
   */
  updateMatrices(force = false) {
    if (this.dirty) this.rebuild();
    const { nodes, parents, kinds, slots, moved, last, asks } = this, part = steady.still && !force ? (this.part = (this.part + 1) & 15) : -1;
    for (let i = 0, n = nodes.length; i < n; i++) {
      const kind = kinds[i], above = parents[i] < 0 ? (force ? 3 : 0) : moved[parents[i]]; // 1: has moved, 2: three would have made it again
      if (part >= 0 && (kind & (STILL | LOOSE)) === STILL && (above & 1) === 0 && (i & 15) !== part) { if (asks[slots[i]] === 0) { moved[i] = 2; continue; } asks[slots[i]]--; }
      const o = nodes[i];
      if (kind & LOOSE) {
        if (kind & MOVER) o.updateMatrixWorld(above !== 0); // and through it everything below
        moved[i] = 3;
        continue;
      }
      const at = slots[i] * FIELDS, w = o.matrixWorld.elements;
      let changed = (above & 1) === 1 || o.matrixWorldNeedsUpdate;
      const would = o.matrixAutoUpdate || changed || above !== 0;
      // Code that measures with a borrowed pose puts the pose back, not the matrices.
      const touched = last[at + 12] !== w[0] || last[at + 13] !== w[12] || last[at + 14] !== w[13] || last[at + 15] !== w[14];
      if (o.matrixAutoUpdate) {
        const p = o.position, q = o.quaternion, s = o.scale;
        if (touched || last[at] !== p.x || last[at + 1] !== p.y || last[at + 2] !== p.z || last[at + 3] !== q.x || last[at + 4] !== q.y || last[at + 5] !== q.z || last[at + 6] !== q.w ||
          last[at + 7] !== s.x || last[at + 8] !== s.y || last[at + 9] !== s.z || o.pivot !== null) {
          last[at] = p.x; last[at + 1] = p.y; last[at + 2] = p.z; last[at + 3] = q.x; last[at + 4] = q.y; last[at + 5] = q.z; last[at + 6] = q.w;
          last[at + 7] = s.x; last[at + 8] = s.y; last[at + 9] = s.z;
          o.updateMatrix();
          changed = true;
        }
      } else if (would) {
        const m = o.matrix.elements;
        if (last[at] !== m[0] || last[at + 1] !== m[1] || last[at + 2] !== m[2] || last[at + 3] !== m[4] || last[at + 4] !== m[5] || last[at + 5] !== m[6] || last[at + 6] !== m[8] || last[at + 7] !== m[9] ||
          last[at + 8] !== m[10] || last[at + 9] !== m[12] || last[at + 10] !== m[13] || last[at + 11] !== m[14]) {
          last[at] = m[0]; last[at + 1] = m[1]; last[at + 2] = m[2]; last[at + 3] = m[4]; last[at + 4] = m[5]; last[at + 5] = m[6]; last[at + 6] = m[8]; last[at + 7] = m[9];
          last[at + 8] = m[10]; last[at + 9] = m[12]; last[at + 10] = m[13]; last[at + 11] = m[14];
          changed = true;
        }
      }
      if (changed || (would && touched)) {
        if (o.matrixWorldAutoUpdate === true) { if (o.parent === null) o.matrixWorld.copy(o.matrix); else o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); }
        o.matrixWorldNeedsUpdate = false;
        last[at + 12] = w[0]; last[at + 13] = w[12]; last[at + 14] = w[13]; last[at + 15] = w[14];
        moved[i] = 3;
      } else moved[i] = would ? 2 : 0;
    }
  }

  /** Who is visible, ancestors included. With a camera, levels of detail are chosen on the way, as three does. */
  see(camera = null) {
    if (this.dirty) this.rebuild();
    const { chosen } = this;
    chosen.length = 0;
    for (let again = true; again;) {
      again = false;
      const { nodes, parents, kinds, seen } = this;
      for (let i = 0, n = nodes.length; i < n; i++) {
        const o = nodes[i], kind = kinds[i];
        seen[i] = o.visible !== false && (parents[i] < 0 || seen[parents[i]] === 1) ? 1 : 0;
        if ((kind & GROUP) && (o.renderOrder !== 0) !== ((kind & WHOLE) !== 0)) { this.rebuild(); again = true; break; }
        if (camera !== null && (kind & LOD) && seen[i] && o.autoUpdate === true && o.layers.test(camera.layers) && !chosen.includes(o)) {
          chosen.push(o);
          o.update(camera);
          if (this.dirty) { this.rebuild(); again = true; break; }
        }
      }
    }
  }

  /** Where the world sphere of node i stands in `balls`. It is made again only when the matrix or the geometry's own sphere has changed. */
  ball(i) {
    const o = this.nodes[i];
    let ball = o.boundingSphere;
    if (ball === undefined) { const g = o.geometry; if (g.boundingSphere === null) g.computeBoundingSphere(); ball = g.boundingSphere; } else if (ball === null) { o.computeBoundingSphere(); ball = o.boundingSphere; }
    const b = this.balls, at = this.slots[i] * BALL, m = o.matrixWorld.elements, c = ball.center;
    if (b[at + 4] !== c.x || b[at + 5] !== c.y || b[at + 6] !== c.z || b[at + 7] !== ball.radius || b[at + 8] !== m[0] || b[at + 9] !== m[1] || b[at + 10] !== m[2] || b[at + 11] !== m[4] || b[at + 12] !== m[5] ||
      b[at + 13] !== m[6] || b[at + 14] !== m[8] || b[at + 15] !== m[9] || b[at + 16] !== m[10] || b[at + 17] !== m[12] || b[at + 18] !== m[13] || b[at + 19] !== m[14]) {
      b[at + 4] = c.x; b[at + 5] = c.y; b[at + 6] = c.z; b[at + 7] = ball.radius; b[at + 8] = m[0]; b[at + 9] = m[1]; b[at + 10] = m[2]; b[at + 11] = m[4]; b[at + 12] = m[5];
      b[at + 13] = m[6]; b[at + 14] = m[8]; b[at + 15] = m[9]; b[at + 16] = m[10]; b[at + 17] = m[12]; b[at + 18] = m[13]; b[at + 19] = m[14];
      // Sphere.applyMatrix4, written out.
      const w = 1 / (m[3] * c.x + m[7] * c.y + m[11] * c.z + m[15]);
      b[at] = (m[0] * c.x + m[4] * c.y + m[8] * c.z + m[12]) * w; b[at + 1] = (m[1] * c.x + m[5] * c.y + m[9] * c.z + m[13]) * w; b[at + 2] = (m[2] * c.x + m[6] * c.y + m[10] * c.z + m[14]) * w;
      b[at + 3] = ball.radius * Math.sqrt(Math.max(m[0] * m[0] + m[1] * m[1] + m[2] * m[2], m[4] * m[4] + m[5] * m[5] + m[6] * m[6], m[8] * m[8] + m[9] * m[9] + m[10] * m[10]));
    }
    return at;
  }
  inside(i, planes) {
    const at = this.ball(i), b = this.balls, x = b[at], y = b[at + 1], z = b[at + 2], r = -b[at + 3];
    for (let k = 0; k < 6; k++) { const p = planes[k], n = p.normal; if (n.x * x + n.y * y + n.z * z + p.constant < r) return false; }
    return true;
  }

  /** Everything a camera with this frustum draws, plus the lights, in the order of the tree. After see(). */
  drawablesIn(frustum, out = []) {
    out.length = 0;
    const { nodes, kinds, seen } = this, { planes } = frustum;
    for (let i = 0, n = nodes.length; i < n; i++) {
      const kind = kinds[i];
      if (!(kind & (DRAWN | LIGHT)) || !seen[i]) continue;
      const o = nodes[i];
      if ((kind & (WHOLE | LIGHT | SPRITE)) || o.frustumCulled === false || this.inside(i, planes)) out.push(o);
    }
    return out;
  }

  /**
   * The same for three's render list. `own` gets the finished lines of whoever is on the card as he is: three would only find that out again, attribute
   * by attribute, and measure his distance. `rest` gets the others, the lights and all that brings rules of its own. projection: of world into clip space.
   */
  listIn(frustum, projection, mask, own, rest) {
    own.length = rest.length = 0;
    const { nodes, kinds, seen, slots, items } = this, { planes } = frustum, e = projection.elements;
    for (let i = 0, n = nodes.length; i < n; i++) {
      const kind = kinds[i];
      if (!(kind & (DRAWN | LIGHT)) || !seen[i]) continue;
      const o = nodes[i];
      if (kind & (WHOLE | LIGHT | SPRITE)) { rest.push(o); continue; }
      if ((o.layers.mask & mask) === 0 || (o.frustumCulled !== false && !this.inside(i, planes))) continue;
      const { material } = o;
      if (o.isMesh !== true || Array.isArray(material) || !material.visible || !onTheCard(o)) { rest.push(o); continue; }
      const at = this.ball(i), b = this.balls, z = e[2] * b[at] + e[6] * b[at + 1] + e[10] * b[at + 2] + e[14];
      if (!(Math.abs(z) < Infinity)) { rest.push(o); continue; }
      let it = items[slots[i]];
      if (it === undefined) it = items[slots[i]] = { id: o.id, object: o, geometry: null, material: null, materialVariant: o.isInstancedMesh === true ? 2 : 0, groupOrder: 0, renderOrder: 0, z: 0, group: null };
      it.geometry = o.geometry; it.material = material; it.renderOrder = o.renderOrder; it.z = z;
      own.push(it);
    }
  }

  /** Everything that throws a shadow into this frustum, or anywhere without one. After see(). */
  castersIn(frustum = null, out = [], receivers = false) {
    out.length = 0;
    const { nodes, kinds, seen } = this;
    for (let i = 0, n = nodes.length; i < n; i++) {
      const kind = kinds[i];
      if (!(kind & DRAWN) || (kind & SPRITE) || !seen[i]) continue;
      const o = nodes[i];
      if ((kind & WHOLE) || ((o.castShadow || (receivers && o.receiveShadow)) && (frustum === null || o.frustumCulled === false || this.inside(i, frustum.planes)))) out.push(o);
    }
    return out;
  }

  /** Calls visit(object) for whoever has a material it has not had before, and for a sixteenth of all others. */
  eachNewMaterial(visit) {
    if (this.dirty) this.rebuild();
    if (this.visitor !== visit) { this.visitor = visit; this.worn = []; }
    const { nodes, slots, worn } = this, turn = (this.turn = (this.turn + 1) & 15);
    for (let i = 0, n = nodes.length; i < n; i++) {
      const { material } = nodes[i];
      if (material === undefined || (worn[slots[i]] === material && (i & 15) !== turn)) continue;
      worn[slots[i]] = material;
      visit(nodes[i]);
    }
  }

  dispose() {
    for (const o of this.slotOf.keys()) { o.removeEventListener('childadded', this.touched); o.removeEventListener('childremoved', this.touched); }
    this.slotOf.clear(); this.nodes.length = 0;
    indexes.delete(this.scene);
  }
}

const { onBeforeRender: NO_HOOK, onAfterRender: NO_AFTER } = Object3D.prototype, NO_MATERIAL_HOOK = Material.prototype.onBeforeRender, NO_SCENE_HOOK = Scene.prototype.onBeforeRender, NO_SCENE_AFTER = Scene.prototype.onAfterRender;
/** Nothing but one full-screen triangle, into a target without samples and mipmaps: then a render is a draw. */
function alone(scene, camera) {
  const { children } = scene, o = children[0];
  return children.length === 1 && scene.isScene === true && scene.matrixWorldAutoUpdate === false && scene.background === null && scene.environment === null && scene.fog === null && scene.overrideMaterial === null &&
    scene.onBeforeRender === NO_SCENE_HOOK && scene.onAfterRender === NO_SCENE_AFTER && camera.isOrthographicCamera === true && camera.parent === null && o.isMesh === true && o.children.length === 0 && o.visible === true && o.frustumCulled === false &&
    o.isInstancedMesh !== true && o.isBatchedMesh !== true && o.isSkinnedMesh !== true && o.layers.mask === 1 && o.onBeforeRender === NO_HOOK && o.onAfterRender === NO_AFTER && o.material.isRawShaderMaterial === true &&
    o.material.visible === true && o.material.transparent === false && o.material.onBeforeRender === NO_MATERIAL_HOOK;
}

/** Give a renderer the index of its main scene. `lane.on` false is three's own walk. */
export function installScene(renderer, scene) {
  const index = new SceneIndex(scene), lane = { on: true, index, stats: { renders: 0, rebuilds: 0, drawn: 0, own: 0, casters: 0 } };
  const render = renderer.render, update = scene.updateMatrixWorld, shadows = renderer.shadowMap, shadowRender = shadows.render, frustum = new Frustum(), matrix = new Matrix4();
  // three walks this in place of the scene for the shadows: the same nodes would be visited, without the empty branches between them.
  const stage = { visible: true, layers: { test: () => false }, children: index.casters, traverse: (f) => scene.traverse(f) };
  let own = null, auto = true; // the scene's real children while three culls, and whether it makes matrices by itself
  const lines = []; let feed = false, lists = null;
  /** three fills its list with what it walks. Ours go in behind them, before it sorts: its order is one of numbers, not of arrival. */
  function watchLists() {
    if (renderer.renderLists === lists) return;
    lists = renderer.renderLists;
    const get = lists.get;
    lists.get = (of, depth) => {
      const list = get(of, depth);
      if (feed && of === scene) {
        if (list.paceLines === undefined) {
          const { finish } = list;
          list.finish = () => {
            finish();
            for (const it of list.paceLines) (it.material.transmission > 0 ? list.transmissive : it.material.transparent === true ? list.transparent : list.opaque).push(it);
            list.paceLines = [];
          };
        }
        feed = false; list.paceLines = lines;
      }
      return list;
    };
  }
  const restore = () => { if (own !== null) { scene.children = own; own = null; scene.matrixWorldAutoUpdate = auto; } };

  scene.updateMatrixWorld = function indexedUpdate(force) { if (lane.on && scene.children === index.children) index.updateMatrices(force === true); else PLAIN.call(scene, force); };
  shadows.render = function indexedShadows(lights, from, camera) {
    restore(); // three has culled: from here on, also for a render from within this one, the scene is whole again
    if (!lane.on || from !== scene || scene.children !== index.children || lights.length === 0 || !shadows.enabled || (!shadows.autoUpdate && !shadows.needsUpdate)) return shadowRender.call(shadows, lights, from, camera);
    lane.stats.casters = index.castersIn(null, index.casters, shadows.type === VSMShadowMap).length;
    shadowRender.call(shadows, lights, stage, camera);
  };
  renderer.render = function indexedRender(what, camera) {
    if (what !== scene && lane.on && alone(what, camera) && renderer.__flyPace?.quad?.(camera, what, what.children[0])) return;
    // Somebody put another list in the scene's place for one render (finish/land/skyline.js): draw just that.
    if (!lane.on || what !== scene || own !== null || scene.children !== index.children || camera.isArrayCamera || renderer.xr.isPresenting) {
      const waiting = feed;
      feed = false;
      try { return render.call(renderer, what, camera); } finally { feed = waiting; }
    }
    if (scene.matrixWorldAutoUpdate === true) scene.updateMatrixWorld();
    if (camera.parent === null && camera.matrixWorldAutoUpdate === true) camera.updateMatrixWorld();
    index.see(camera);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), WebGLCoordinateSystem, camera.reversedDepth);
    feed = renderer.sortObjects === true;
    if (feed) { watchLists(); index.listIn(frustum, matrix, camera.layers.mask, lines, index.drawn); } else index.drawablesIn(frustum, index.drawn);
    lane.stats.renders++; lane.stats.rebuilds = index.version; lane.stats.own = feed ? lines.length : 0; lane.stats.drawn = index.drawn.length + lane.stats.own;
    // The matrices are done: once a frame is what three does too.
    auto = scene.matrixWorldAutoUpdate;
    own = scene.children; scene.children = index.drawn; scene.matrixWorldAutoUpdate = false;
    try { return render.call(renderer, scene, camera); } finally { feed = false; restore(); }
  };
  lane.dispose = () => { lane.on = false; renderer.render = render; shadows.render = shadowRender; scene.updateMatrixWorld = update; index.dispose(); };
  return lane;
}
