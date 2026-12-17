import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

register('./_node-resolve.mjs', import.meta.url);
const full = await import('../lib/fly/building-contact.js');
globalThis.window = { __flyLandmarkContactsOverride: { enabled: true } };
const fast = await import('../lib/fly/building-contact.js?indexed');
delete globalThis.window;

const loader = new GLTFLoader();
for (const slug of ['eiffel', 'empire-state', 'burj-khalifa']) {
  const data = readFileSync(new URL('../public/models/landmark-' + slug + '-high-v2.glb', import.meta.url));
  const gltf = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  let geom;
  gltf.scene.traverse(o => { if (o.isMesh && (!geom || geom.attributes.position.count < o.geometry.attributes.position.count)) geom = o.geometry; });
  geom.computeBoundingBox();
  const box = geom.boundingBox, centre = box.getCenter(new Vector3()), size = box.getSize(new Vector3());
  const model = new Matrix4().makeRotationY(.73).scale(new Vector3(1.32, 1, 1.32));
  const anchor = [3200000, -4700000];
  const build = performance.now();
  const column = fast.placedBuilding(geom, model, ...anchor);
  const indexMs = performance.now() - build;
  const world = model.clone().setPosition(anchor[0], 0, anchor[1]);
  const sweeps = [];
  const add = (x, y, z, dx, dy, dz) => {
    const point = (x,y,z) => new Vector3(x,y,z).multiply(size).add(centre).applyMatrix4(world);
    sweeps.push([point(x,y,z), point(x+dx,y+dy,z+dz)]);
  };
  for (let i = 0; i < 60; i++) {
    const y = (i + .5) / 60 - .5;
    add(-.8, y, 0, 1.6, 0, 0);
    add(.25, y, -.1, .02, .005, .03);
    add(.1, y, .25, -.13, .01, -.4);
    add(-.48 + i / 60, .6, .02, 0, -1.2, 0);
  }
  add(0,0,0,0,0,0);
  add(-.5,.5,-.5,1,0,1);
  const trace = fn => sweeps.map(([a,b]) => fn(a,b,column));
  const expected = trace(full.buildingHit);
  const hits = expected.filter(Number.isFinite).length;
  assert.ok(hits > 0 && hits < sweeps.length);
  assert.deepEqual(trace(fast.buildingHit), expected);
  const times = [];
  for (const fn of [full.buildingHit, fast.buildingHit, fast.buildingHit, full.buildingHit]) {
    const start = performance.now();
    const result = trace(fn);
    times.push(+(performance.now() - start).toFixed(2));
    assert.deepEqual(result, expected);
  }
  const p = geom.attributes.position;
  p.setY(1, p.getY(1) + size.y);
  p.needsUpdate = true;
  assert.deepEqual(trace(fast.buildingHit), trace(full.buildingHit));
  if (geom.index) {
    geom.index.array.reverse();
    geom.index.needsUpdate = true;
    assert.deepEqual(trace(fast.buildingHit), trace(full.buildingHit));
  }
  console.log('PASS', slug, { triangles: (geom.index?.count ?? p.count) / 3, sweeps: sweeps.length, hits, indexMs, times });
}
