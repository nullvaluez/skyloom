/** PACE: the ground after a jump (finish/pace/dive.js) against three-tile's own way down, on the real tile tree with a loader that answers after a while: the same tree in the end, in a third of the time, with fewer tiles asked for and nothing left open. */
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
const T = await import('three'), { TileMap, TileSource, TileMesh, R24_SWITCHES, setFlyPatch } = await import('../../lib/fly/vendor/three-tile/index.js');
const { Dive } = await import('../../lib/fly/finish/pace/dive.js');
globalThis.ImageBitmap ??= class ImageBitmap {};
Object.assign(R24_SWITCHES, { mergeHysteresis: true, keepResident: true, walkWhileSaturated: true, bboxCache: true, parkOffscreen: true, mergeHysteresisK: 1.6 });
setFlyPatch({ parallelFetch: true, lodBailFix: true, rasterMark: true, unlockOnReject: true, mergeDwellMs: 1500 });
let now = 1e6; const clock = performance.now; performance.now = () => now;
const WORLD = 40075016.68557849, LINES = 9, TILE_MS = 250; // so many tiles at once, each so long
const hills = (x, z) => 900 + 700 * Math.sin(x / 9000) * Math.cos(z / 7000);

function world({ dive, high = false }) {
  const map = TileMap.create({ imgSource: new TileSource({ url: 'x/{z}/{x}/{y}', minLevel: 0, maxLevel: 18 }), minLevel: 2 }), jobs = [], asked = [];
  map.rotateX(-Math.PI / 2); map.updateMatrixWorld(true); map.LODThreshold = 0.86; map.maxThreads = 16;
  let fail = null;
  map.loader._downloadingCount = 0;
  map.loader.update = (tile, mesh) => { map.loader._downloadingCount++; asked.push(`${tile.z}/${tile.x}/${tile.y}`); return new Promise((ok, no) => jobs.push({ tile, mesh, ok, no, at: null })); };
  const land = async () => {
    jobs.slice(0, LINES).forEach((j) => { j.at ??= now + TILE_MS; });
    for (const j of jobs.filter((x) => x.at !== null && x.at <= now)) {
      jobs.splice(jobs.indexOf(j), 1); map.loader._downloadingCount--;
      if (fail?.(j.tile)) { j.no(new Error('no line')); continue; }
      const span = WORLD / 2 ** j.tile.z, x = (j.tile.x + 0.5) * span - WORLD / 2, z = (j.tile.y + 0.5) * span - WORLD / 2, top = high ? hills(x, z) : 20;
      const g = new T.PlaneGeometry(1, 1, 1, 1); g.attributes.position.setZ(0, top); j.mesh.setGeometry(g); j.mesh.syncMaterials([new T.MeshBasicMaterial()]); j.ok(true);
    }
    for (let i = 0; i < 20; i++) await Promise.resolve();
  };
  const camera = new T.PerspectiveCamera(55, 32 / 9, 1, 400000), root = map.rootTile, d = dive ? new Dive(map, TileMesh) : null;
  const fly = async (x, y, z, heading, { most = 1200, until = () => false, open = false } = {}) => {
    camera.position.set(x, y, z); camera.rotation.set(-0.12, -heading, 0, 'YXZ'); camera.updateMatrixWorld(true);
    root.flyArrivalGround = open ? null : { x, z, radius: 1300, zoom: 15 };
    let ms = 0, quiet = 0, near = null;
    for (; ms < most * 50 && quiet < 40 && !until(); ms += 50, now += 50) {
      if (d) d.covered = !open;
      map.updateMatrixWorld(true); // as three does before every walk
      const before = asked.length;
      root.update({ camera, loader: map.loader, minLevel: 2, maxLevel: 18, LODThreshold: map.LODThreshold });
      await land();
      quiet = jobs.length || asked.length !== before ? 0 : quiet + 1;
      if (near === null && leaves().some((t) => t.z >= 15 && t.model?.parent === t && over(t, x, z))) near = ms;
    }
    return { ms: ms - quiet * 50, near };
  };
  const over = (t, x, z) => { const s = WORLD / 2 ** t.z; return Math.floor((x + WORLD / 2) / s) === t.x && Math.floor((z + WORLD / 2) / s) === t.y; };
  const leaves = () => { const out = []; root.traverse((t) => { if (t.isTile && t.isLeaf) out.push(t); }); return out; };
  const whole = () => leaves().every((t) => t.model?.parent === t || t.z < 2); // above zoom 2 three-tile keeps no pictures: the far side of the world
  const names = () => leaves().map((t) => `${t.z}/${t.x}/${t.y}`).sort();
  return { map, root, camera, fly, leaves, whole, names, asked, dive: d, failWith: (f) => { fail = f; }, jobs };
}

const PLACES = { NEWYORK: [-8239500, 440, -4970000, 0.5], COLUMBUS: [-9241000, 520, -4858000, 0.2], HIGH: [-13320000, 2350, -4540000, 1.3] };
const say = [];
for (const [name, high] of [['COLUMBUS', false], ['HIGH', true]]) {
  const a = world({ dive: false, high }), b = world({ dive: true, high });
  for (const w of [a, b]) { await w.fly(...PLACES.NEWYORK); w.asked.length = 0; }
  const A = await a.fly(...PLACES[name]), B = await b.fly(...PLACES[name]), na = a.names(), nb = b.names();
  const miss = na.filter((n) => !nb.includes(n)).length, more = nb.filter((n) => !na.includes(n)).length;
  say.push(`${name}: the street after ${B.near} ms instead of ${A.near}, all of it after ${B.ms} instead of ${A.ms}, ${b.asked.length} tiles instead of ${a.asked.length}`);
  assert.ok(miss + more <= 0.06 * na.length, `${name}: the tree three-tile would have reached (${na.length} leaves, ${miss} missing, ${more} more)`);
  assert.ok(b.whole(), 'no leaf without its ground'); assert.equal(b.dive.whole, true); assert.equal(b.dive.open.length, 0);
  assert.ok(B.near <= 0.15 * A.near && B.ms < 0.8 * A.ms && b.asked.length < 0.9 * a.asked.length, say.at(-1));
}
// Jumping on before the first place has landed: what was on its way is let go, and nothing of it stays in the tree.
{
  const w = world({ dive: true }); let n = 0;
  await w.fly(...PLACES.NEWYORK, { until: () => ++n > 12 }); assert.equal(w.dive.whole, false);
  await w.fly(...PLACES.COLUMBUS); const calm = world({ dive: true }); await calm.fly(...PLACES.NEWYORK); await calm.fly(...PLACES.COLUMBUS);
  assert.ok(w.dive.stats.left > 0); assert.deepEqual(w.names(), calm.names()); assert.ok(w.whole()); assert.equal(w.map.loader._downloadingCount, 0);
}
// A tile that never comes: the one above it takes the place of the four; with no line at all the curtain does not open on a hole.
{
  const w = world({ dive: true }); w.failWith((t) => t.z >= 14); await w.fly(...PLACES.COLUMBUS);
  assert.ok(w.whole() && w.leaves().every((t) => t.z < 14), 'coarser, but whole');
  const dead = world({ dive: true }); dead.failWith(() => true); await dead.fly(...PLACES.COLUMBUS, { most: 100 }); assert.equal(dead.dive.whole, false);
}
// The curtain opens early: three-tile walks again, and the leaves without ground still get theirs.
{
  const w = world({ dive: true }); let n = 0; await w.fly(...PLACES.COLUMBUS, { until: () => ++n > 20 });
  assert.ok(!w.whole());
  await w.fly(...PLACES.COLUMBUS, { open: true }); assert.ok(w.whole(), 'no hole stays');
}
performance.now = clock;
console.log('PASS  the ground after a jump\n      ' + say.join('\n      '));
