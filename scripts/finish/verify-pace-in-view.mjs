/** PACE: ground that comes into the picture is drawn in that picture (finish/pace/in-view.js). The game's own terrain engine with a loader that answers late: the look swings as it does after a leap, and no tile that is there may stay hidden, neither between two walks nor below one that is just being folded together. --old shows the engine without it. */
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
globalThis.ImageBitmap ??= class ImageBitmap {};
const OLD = process.argv.includes('--old');
globalThis.window ??= Object.assign(globalThis, { location: { search: '' }, matchMedia: () => ({ matches: false, addEventListener() {} }), __flyFinishPaceOverride: OLD ? { inView: false } : {} });
const T = await import('three');
const { TileSource } = await import('../../lib/fly/vendor/three-tile/index.js');
const { TerrainEngine } = await import('../../lib/fly/terrain-engine.js');
let now = 1e6; const clock = performance.now; performance.now = () => now;
const WORLD = 40075016.68557849, PICTURE = 1000 / 60, AT = [-8239500, 1400, -4970000];

function world() {
  const engine = new TerrainEngine({ imgSource: new TileSource({ url: 'x/{z}/{x}/{y}', minLevel: 0, maxLevel: 17 }), minLevel: 2, lodThreshold: 0.86, maxThreads: 16 });
  const { map } = engine, jobs = [], camera = new T.PerspectiveCamera(55, 32 / 9, 1, 400000);
  map.loader._downloadingCount = 0;
  map.loader.update = (tile, mesh) => { map.loader._downloadingCount++; return new Promise((ok) => jobs.push({ tile, mesh, ok })); };
  const land = async () => {
    for (const j of jobs.splice(0)) {
      map.loader._downloadingCount--;
      const g = new T.PlaneGeometry(1, 1, 1, 1); g.attributes.position.setZ(0, 20); j.mesh.setGeometry(g); j.mesh.syncMaterials([new T.MeshBasicMaterial()]); j.ok(true);
    }
    for (let i = 0; i < 20; i++) await Promise.resolve();
  };
  const look = (heading, pitch) => { camera.position.set(...AT); camera.rotation.set(pitch, -heading, 0, 'YXZ'); camera.updateMatrixWorld(true); };
  const picture = () => { now += PICTURE; map.updateMatrixWorld(true); map.update(camera); };
  const tiles = (f) => { const out = []; map.rootTile.traverse((t) => { if (t.isTile && f(t)) out.push(t); }); return out; };
  const stands = (t) => t._model?.parent === t;
  /** Tiles whose ground is there and lies in the picture, but is not drawn. */
  const holes = () => { const f = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); return tiles((t) => stands(t) && !t._model.visible && f.intersectsBox(t.BBox)); };
  return { engine, map, jobs, land, look, picture, tiles, stands, holes };
}
const none = (n, say) => (OLD ? console.log(`${n ? 'RED  ' : 'GREEN'} ${say}`) : assert.equal(n, 0, say));
const settle = async (w) => { for (const h of [0, 1.6, 3.1, 4.7, 0]) { w.look(h, -0.5); for (let i = 0; i < 260; i++) { w.picture(); await w.land(); } } };

// 1. The look swings by 70 degrees in a third of a second, as after a leap. Nothing is being loaded.
{
  const w = world(); await settle(w);
  assert.ok(w.tiles((t) => w.stands(t) && !t._model.visible).length > 40, 'the ground behind one is hidden: that is what is tried here');
  let most = 0, late = 0;
  for (let i = 0; i < 40; i++) { w.look(Math.min(1, i / 20) * 1.22, -0.5 - Math.min(1, i / 20) * 0.7); w.picture(); const n = w.holes().length; most = Math.max(most, n); late += n > 0; }
  none(most, `a swing over whole ground: up to ${most} tiles missing, in ${late} of 40 pictures`);
}
// 2. The ground behind one is being folded together (tile-residency.js frees memory) and the coarse tile has not come yet when one looks there.
{
  const w = world(); await settle(w);
  const behind = w.tiles((t) => t.subTiles && t.z >= 11 && t.z <= 13 && !t.inFrustum); assert.ok(behind.length > 3);
  for (const t of behind) t._r24Collapse = now + 2000;
  for (let i = 0; i < 6; i++) w.picture();
  const folding = behind.filter((t) => t.loadState === 'loading'); assert.ok(folding.length > 3, 'they are being folded together');
  let most = 0, late = 0;
  for (let i = 0; i < 40; i++) { w.look(Math.min(1, i / 20) * 3.1, -0.6); w.picture(); const n = w.holes().length; most = Math.max(most, n); late += n > 0; }
  none(most, `a look at ground that is being folded together: up to ${most} tiles missing, in ${late} of 40 pictures`);
  assert.ok(folding.some((t) => t.children.some((c) => c.isTile)), 'and what stood there still stands');
  for (let i = 0; i < 200; i++) { w.picture(); await w.land(); } assert.equal(w.holes().length, 0);
}
// 3. New photos are on their way for every tile (an epoch), the line is full: what is hidden comes all the same.
{
  const w = world(); await settle(w); w.map.rootTile.markTreeNeedUpdate(); for (let i = 0; i < 4; i++) w.picture();
  let most = 0; for (let i = 0; i < 40; i++) { w.look(Math.min(1, i / 20) * 3.1, -0.6); w.picture(); most = Math.max(most, w.holes().length); }
  none(most, `a look while every tile waits for a new photo: up to ${most} tiles missing`);
}
// 4. What lies outside is still hidden: the draws stay what they were.
{
  const w = world(); await settle(w); w.look(2.2, -0.5); for (let i = 0; i < 12; i++) w.picture();
  const f = w.tiles((t) => w.stands(t) && t._model.visible && !t.inFrustum); assert.equal(f.length, 0, 'nothing outside the view stays drawn');
}
performance.now = clock;
if (!OLD) console.log('PASS  ground that comes into the picture is drawn in that picture');
