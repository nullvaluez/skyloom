import assert from 'node:assert/strict';
import { register } from 'node:module';
import { BufferAttribute, BufferGeometry, PlaneGeometry } from 'three';
import { R24_WORKER_SKIRT_TAIL } from '../lib/fly/vendor/three-tile/workers/skirt-tail.built.js';

register('./_node-resolve.mjs', import.meta.url);
const { primeTerrainIndex, triangleBuckets } = await import('../lib/fly/terrain-ground-query.js');

// Exercise the same handler and transfers as a cached LERC tile, using a
// synthetic decoded mesh. Compare against the unchanged synchronous builder.
function request(n, enabled) {
  const plane = new PlaneGeometry(1, 1, n, n);
  const { position, normal, uv } = plane.attributes;
  for (let i = 0; i < position.count; i++) position.setZ(i, Math.sin(i * .19) * 150);
  const attr = a => ({ value: a.array, size: a.itemSize });
  const input = { attributes: { position: attr(position), normal: attr(normal), texcoord: attr(uv) }, indices: plane.index.array };
  let data;
  const worker = { postMessage(value, transfer) { data = structuredClone(value, { transfer }); } };
  const code = R24_WORKER_SKIRT_TAIL.replaceAll('__DECODE__','decode').replaceAll('__R24_NORMALS__','false');
  new Function('self','decode',code)(worker, () => input);
  worker.onmessage({ data: { z: 14, terrainIndex: enabled } });
  return data;
}

const stats = { prepared: 0, used: 0, bytes: 0 };
for (const n of [8, 16, 32, 64, 128, 192, 256]) {
  const off = request(n, false), on = request(n, true);
  const { terrainIndex, ...payload } = on;
  assert.deepEqual(payload, off, 'Geometry and all existing payloads stay identical');
  if (n === 8 || n === 256) { assert.equal(terrainIndex, undefined); continue; }
  assert.ok(terrainIndex);
  const build = data => {
    const g = new BufferGeometry();
    g.setIndex(new BufferAttribute(data.indices, 1));
    g.setAttribute('position', new BufferAttribute(data.attributes.position.value, 3));
    g.computeBoundingBox();
    return g;
  };
  const read = g => triangleBuckets(g, g.attributes.position.array, g.index.array, g.index.count);
  const ref = read(build(off)), live = build(on);
  primeTerrainIndex(live, on, stats);
  const got = read(live);
  assert.equal(got.items, terrainIndex.items);
  assert.deepEqual(got.items, ref.items);
  assert.deepEqual(got.starts, ref.starts);
  for (let i = 0; i < 1000; i++) {
    const x = Math.sin(i * .71), y = Math.cos(i * .13);
    assert.equal(got.cellOf(x, y), ref.cellOf(x, y));
  }
  live.attributes.position.needsUpdate = true;
  assert.notEqual(read(live).items, got.items);
  const again = build(on);
  primeTerrainIndex(again, on, stats);
  again.boundingBox.min.x -= .01;
  assert.notEqual(read(again).items, terrainIndex.items);
  console.log('PASS', n, 'segments,', got.items.byteLength + got.starts.byteLength, 'bytes');
}
assert.equal(stats.used, 5);
