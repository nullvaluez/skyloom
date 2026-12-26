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
let material = null, told = null; // told: its two texts and its uniforms, made once
/** One program for the sea of every tile. */
export function seaMaterial() {
  if (material) return material;
  material = buildSeaMaterial(); const make = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) { make.call(this, shader, renderer); told = { vertexShader: shader.vertexShader, fragmentShader: shader.fragmentShader, uniforms: shader.uniforms }; };
  return material;
}
/** The sea over one tile: the same program, the same uniforms, but the tile's own photograph, which shows what lies under clear water. */
function seaOver(ground) {
  const one = seaMaterial(), fade = ground.userData.__lodFade;
  const m = new MeshStandardMaterial({ map: ground.map, side: FrontSide, roughness: 1, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true });
  m.name = 'land-sea'; m.transparent = one.transparent; m.userData.groundPart = 'sea';
  m.customProgramCacheKey = () => one.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    const map = shader.uniforms.map; if (!told) one.onBeforeCompile(shader, renderer);
    shader.vertexShader = told.vertexShader; shader.fragmentShader = told.fragmentShader;
    shader.uniforms = { ...told.uniforms, map, ...(fade ? { uLodFadeMix: fade.mix, uLodFadeUV: fade.uv, uLodFadeMap: fade.map } : {}) };
  };
  return m;
}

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
    const wet = tileHoldsWater(runtime, x - h, z - v, x + h, z + v), ground = Array.isArray(model.material) ? model.material[0] : model.material;
    if (sea.geometry !== model.geometry) sea.geometry = model.geometry;
    if (wet && ground?.map) { if (sea.material === seaMaterial()) sea.material = seaOver(ground); else if (sea.material.map !== ground.map) sea.material.map = ground.map; }
    if (wet !== !!sea.parent) { if (wet) model.add(sea); else sea.removeFromParent(); this.stats.wet += wet ? 1 : -1; }
  }

  _take(model) {
    const sea = new Mesh(model.geometry, seaMaterial()), tile = { model, sea };
    sea.name = 'land-sea'; sea.renderOrder = ORDER; sea.receiveShadow = model.receiveShadow; sea.frustumCulled = model.frustumCulled; sea.raycast = () => {};
    sea.userData.__terrainPreview = true; // whoever walks the tiles passes it by (critical-terrain-prewarm.mjs)
    // three-tile takes the model out before it disposes of what hangs on it: the material here is everybody's.
    const gone = () => { model.removeEventListener('removed', gone); if (sea.parent) { sea.removeFromParent(); this.stats.wet--; } const i = this.tiles.indexOf(tile); if (i >= 0) this.tiles.splice(i, 1); if (sea.material !== seaMaterial()) { sea.material.dispose(); sea.material = seaMaterial(); } };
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
