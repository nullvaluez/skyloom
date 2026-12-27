import '../finish/airports/worker-shim.js';
import '../finish/pace/give-back.js';
import { buildLoungeRoom } from './room-build.js';
import { applyVertexAO, loadBake } from './room-ao.js';
import { buildWalkSpace } from './room-walk.mjs';

/**
 * Builds the lounge off the main thread, where it would hold everything up for a second. Ask { variant }; the answer is the
 * room of room-build.js with its geometries as plain arrays (handed over), the baked shade already in them, and where one
 * can walk in it: room-store.js.
 */
self.onmessage = async ({ data: { variant } }) => {
  try {
    const { buckets, ...room } = buildLoungeRoom({ variant }), bake = await loadBake(variant), ao = applyVertexAO(buckets, bake), give = [];
    const plain = Object.fromEntries(Object.entries(buckets).map(([name, g]) => [name, {
      index: g.index.array, attributes: Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, [a.array, a.itemSize]])),
      sphere: [...g.boundingSphere.center, g.boundingSphere.radius], box: [...g.boundingBox.min, ...g.boundingBox.max],
    }]));
    for (const g of Object.values(plain)) give.push(g.index.buffer, ...Object.values(g.attributes).map(([a]) => a.buffer));
    self.postMessage({ room, walk: buildWalkSpace(room.blockers, { variant }), buckets: plain, bake: ao ? bake : null }, [...new Set(give)]);
  } catch (e) { self.postMessage({ error: String(e?.message ?? e) }); }
};
