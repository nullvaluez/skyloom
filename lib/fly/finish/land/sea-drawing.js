import { CustomBlending, DataTexture, FrontSide, Mesh, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, SRGBColorSpace } from 'three';
import { dressGround } from '../../r25-ground.js';
import { tileHoldsWater } from './tile-hook.js';

/** The tile's own vertex program, so its depth is the ground's to the last bit, and the short fragment of sea-part.js. */
export function buildSeaMaterial() {
  const map = new DataTexture(new Uint8Array([90, 90, 90, 255]), 1, 1); map.colorSpace = SRGBColorSpace; map.needsUpdate = true; // nobody reads it: it keeps the vertex text the same
  const m = new MeshStandardMaterial({ map, side: FrontSide, roughness: 1, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true });
  m.name = 'land-sea'; m.userData.groundPart = 'sea';
  return dressGround(m);
}
let material = null;
/** One for the sea of every tile. */
export const seaMaterial = () => (material ??= buildSeaMaterial());

const fresh = new Set();
/** Every satellite tile comes by here once, when it has loaded (tile-hook.js). */
export const seaTile = (model) => { if (fresh.size > 999) fresh.clear(); fresh.add(model); }; // a style without this layer never asks for them

const ORDER = -60; // after every tile of the ground (terrain-order.js), which stands behind all that hides it
/** Hangs the sea on the tiles that hold water, as a child with the tile's own geometry. The maps come later than the tiles, so a few tiles are asked again every frame. */
export class SeaDrawing {
  constructor() { this.tiles = []; this.turn = 0; this.stats = { tiles: 0, wet: 0 }; }

  _ask(tile, runtime, anchor) {
    if (!tile.model.parent) { tile.gone(); return; }
    const { model, sea } = tile, e = model.matrixWorld.elements, h = Math.abs(e[0]) / 2, v = (Math.abs(e[2]) + Math.abs(e[6])) / 2, x = e[12] + anchor.x, z = e[14] + anchor.z;
    const wet = tileHoldsWater(runtime, x - h, z - v, x + h, z + v);
    if (sea.geometry !== model.geometry) sea.geometry = model.geometry;
    if (wet !== !!sea.parent) { if (wet) model.add(sea); else sea.removeFromParent(); this.stats.wet += wet ? 1 : -1; }
  }

  _take(model) {
    const sea = new Mesh(model.geometry, seaMaterial()), tile = { model, sea };
    sea.name = 'land-sea'; sea.renderOrder = ORDER; sea.receiveShadow = model.receiveShadow; sea.frustumCulled = model.frustumCulled; sea.raycast = () => {};
    sea.userData.__terrainPreview = true; // whoever walks the tiles passes it by (critical-terrain-prewarm.mjs)
    // three-tile takes the model out before it disposes of what hangs on it: the material here is everybody's.
    const gone = () => { model.removeEventListener('removed', gone); if (sea.parent) { sea.removeFromParent(); this.stats.wet--; } const i = this.tiles.indexOf(tile); if (i >= 0) this.tiles.splice(i, 1); };
    tile.gone = gone; model.addEventListener('removed', gone);
    this.tiles.push(tile); return tile;
  }

  update(runtime) {
    const anchor = runtime.origin?.anchor; if (!anchor) return;
    for (const model of fresh) if (model.parent) { model.updateWorldMatrix(true, false); this._ask(this._take(model), runtime, anchor); }
    fresh.clear();
    for (let n = Math.min(this.tiles.length, 6); n > 0 && this.tiles.length; n--) this._ask(this.tiles[(this.turn = (this.turn + 1) % this.tiles.length)], runtime, anchor);
    this.stats.tiles = this.tiles.length;
  }

  dispose() { while (this.tiles.length) this.tiles[0].gone(); }
}
