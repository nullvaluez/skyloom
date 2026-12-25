import { Frustum, Matrix4, Vector3 } from 'three';

/**
 * A jump asks for the ground it needs, not for the way there.
 *
 * three-tile goes down one zoom after the other: each level is fetched, meshed and shown before the next is asked for,
 * thirteen times from the whole world to the street, and all that stands on the ground waits for the last one. Behind a
 * curtain nobody sees the way. So while one is down the tree is cut at once, by three-tile's own measure, and only its
 * leaves ask for photo and heights, the nearest first. It is the tree three-tile would have reached.
 *
 * covered: the curtain is down (terrain-engine.js says so before every walk). Afterwards three-tile walks as ever, and
 * the dive only still brings the leaves that have nothing yet.
 */
const AT_ONCE = 24, AT_ONCE_SEEN = 12;
const LATER_M = 4000; // what lies outside the view counts as so much further away
const NEAR_M = 1500;
const WORLD_M = 40075016.68557849;
const frustum = new Frustum(), matrix = new Matrix4(), eye = new Vector3();

export class Dive {
  constructor(map, TileMesh) {
    Object.assign(this, { root: map.rootTile, TileMesh, covered: false, open: [], out: 0, near: 0, params: null, at: null, groundM: 0, nearest: Infinity });
    this.stats = { cut: 0, asked: 0, landed: 0, left: 0, failed: 0 };
    const { root } = this, walk = Object.getPrototypeOf(root)._update;
    root._update = (params) => {
      this.params = params;
      if (this.covered) this.descend(params); else walk.call(root, params);
      this.ask();
    };
  }

  /** Nothing is missing of the ground one sees, nor of what lies within LATER_M, as far as the last walk saw. */
  get whole() { return this.at !== null && !this.near && !this.open.some((t) => t._inFrustum || t._rank < 2 * LATER_M); }

  descend({ camera, loader, minLevel, maxLevel, LODThreshold }) {
    const { root } = this, open = this.open = [], now = performance.now(), to = root.flyArrivalGround ?? this.at ?? { x: 0, z: 0 };
    if (!this.at || Math.hypot(to.x - this.at.x, to.z - this.at.z) > 20000) { this.groundM = 0; this.nearest = Infinity; }
    this.at = { x: to.x, z: to.z };
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    camera.getWorldPosition(eye);
    const visit = (tile) => {
      if (tile._loadState === 'loading') return;
      if (tile._needVersionUpdate) { tile._updateModel(loader); return; }
      // Nobody knows the hills of a tile that has only been cut: for the distance the ground here, for the view up to the eye.
      const guess = tile._cut && !tile._model, topM = guess ? tile._topM ?? this.groundM : tile._maxZ;
      if (guess) tile._maxZ = Math.max(topM, eye.y);
      tile._inFrustum = frustum.intersectsBox(tile.BBox) || tile._arrivalGroundRequired();
      tile._maxZ = topM;
      if (tile._model) tile._model.visible = tile._inFrustum;
      tile._getTileSize();
      const want = tile._LODEvaluate(minLevel, maxLevel, LODThreshold);
      if (!tile.isLeaf) {
        if (want !== 2) { for (const c of [...tile.children]) if (c.isTile) visit(c); return; }
        tile.unloadSubTiles(); // the place one has left
      } else if (tile._subTiles) return; // three-tile was fetching its children when the curtain fell: they land by themselves
      else if (want === 1 && tile._inFrustum && !(tile._rasterLodAt > now)) { this.cut(tile, loader).forEach(visit); return; }
      if (!tile._model && tile.z >= minLevel) { tile._rank = this.far(tile); open.push(tile); }
    };
    visit(root);
    open.sort((a, b) => a._rank - b._rank);
  }

  cut(tile, loader) {
    const kids = tile._createChildren(loader);
    if (tile._model) tile.unloadModel();
    tile._subTiles = kids;
    tile.add(...kids);
    for (const c of kids) { c._cut = true; c.updateMatrix(); c.updateMatrixWorld(true); }
    this.stats.cut++;
    return kids;
  }

  /** Scene metres from the aircraft to a tile. */
  far(tile) {
    const span = WORLD_M / 2 ** tile.z, off = (i, at) => Math.max(0, Math.abs((i + 0.5) * span - WORLD_M / 2 - at) - span / 2);
    return Math.hypot(off(tile.x, this.at.x), off(tile.y, this.at.z)) + (tile._inFrustum ? 0 : LATER_M);
  }

  ask() {
    if (!this.open.length) return;
    const now = performance.now(), most = this.covered ? AT_ONCE : AT_ONCE_SEEN;
    this.open = this.open.filter((t) => t.parent && t.isLeaf && !t._model && !t._subTiles);
    for (const t of this.open) { if (this.out >= most) break; if (!(t._askAt > now)) this.bring(t); }
    this.open = this.open.filter((t) => !t._model);
  }

  async bring(tile) {
    const { root } = this, model = new this.TileMesh(), epoch = root._epoch;
    let came = true;
    tile._model = model;
    tile._loadState = 'loading';
    const near = tile._inFrustum || tile._rank < 2 * LATER_M ? 1 : 0;
    this.out++; this.near += near;
    this.stats.asked++;
    try { await this.params.loader.update(tile, model); } catch { came = false; }
    this.out--; this.near -= near;
    if (tile._model !== model) { model.dispose(); this.stats.left++; } // one has jumped on
    else if (!came || model.material.some((m) => m.userData?.flyError)) this.back(tile);
    else {
      tile._loadState = 'loaded';
      tile._loadedEpoch = epoch;
      tile._maxZ = model.maxHeight;
      for (let t = tile; t?.isTile; t = t.parent) { t._topM = Math.max(t._topM ?? -Infinity, tile._maxZ); if (!t._model) t._maxZ = Math.max(t._maxZ, tile._maxZ); }
      if (tile._rank < NEAR_M && tile._rank < this.nearest) { this.nearest = tile._rank; this.groundM = tile._maxZ; }
      tile.add(model);
      tile._updateShadow();
      this.stats.landed++;
      root.dispatchEvent({ type: 'tile-loaded', tile });
    }
    this.ask();
  }

  /** No picture at this depth: the tile above takes the place of the four, and is not cut again for a while. */
  back(tile) {
    const up = tile.parent, now = performance.now();
    this.stats.failed++;
    tile.unloadModel();
    if (up.z < this.params.minLevel) { tile._askAt = now + 2000; this.open.push(tile); return; }
    up.unloadSubTiles();
    up._rasterLodAt = now + 30000;
    up._rank = tile._rank;
    this.open.unshift(up);
  }
}
