import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {Box3, Vector3} from 'three';
import {MONUMENT_DETAIL, selectMonumentDetails} from '../lib/fly/monument-detail.js';
import {resolveLandmarkEntry} from '../lib/fly/landmark-fidelity.js';

const name='Empire State Building';
const entry=resolveLandmarkEntry({poi:name});
assert.equal(entry.file,'/models/landmark-empire-state-far-v2.glb');
const paths=['/models/empire-distant.glb', entry.file, entry.detail.medium.file, entry.detail.high.file];
const triangles=[];
for (const [i,file] of paths.entries()) {
  const bytes=await readFile(new URL('../public'+file,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  const bounds=new Box3().setFromObject(scene), size=bounds.getSize(new Vector3());
  // The existing V2 sources are in unit space, Blender exports metres.
  // monument-loader rescales both by their bounding height before placement.
  assert.ok(Math.abs(bounds.min.y)<1e-4 && Math.abs(size.y-(i ? 1 : 443))<1e-4);
  size.multiplyScalar(443 / size.y);
  assert.ok(Math.abs(bounds.getCenter(new Vector3()).x)<.05 && Math.abs(size.x-120.5)<.05);
  const meshes=[];
  scene.traverse(o=>{if(o.isMesh)meshes.push(o)});
  triangles.push(meshes.reduce((s,m)=>s+(m.geometry.index?.count??m.geometry.attributes.position.count)/3,0));
  if (i) continue;
  assert.equal(meshes.length,1);
  assert.ok(!Array.isArray(meshes[0].material) && !meshes[0].material.map);
  assert.ok(Math.abs(size.z-62.5)<.01 && Math.abs(bounds.getCenter(new Vector3()).z)<.01);
  const {position,normal,color,_model_light:light,_model_surface:surface}=meshes[0].geometry.attributes;
  for (const a of [normal,color,light,surface]) {
    assert.equal(a.count,position.count);
    assert.ok(a.array.every(Number.isFinite));
  }
  assert.ok(surface.itemSize===2 && light.itemSize===3);
  assert.ok(Math.max(...light.array)>.25 && Math.min(...light.array)>0);
  assert.ok(new Set(surface.array).size>=5);
  for(let j=0;j<position.count;j++) assert.ok(Math.abs(new Vector3().fromBufferAttribute(normal,j).length()-1)<1e-5);
}
assert.deepEqual(triangles,[374,376,11302,23634]);
const pick=(distanceM,last)=>selectMonumentDetails([{name,entry,distanceM}],last,'high');
assert.equal(pick(MONUMENT_DETAIL.enterM+1,new Map()).size,0);
const entered=pick(MONUMENT_DETAIL.enterM,new Map());
assert.equal(entered.get(name),'high');
assert.equal(pick(MONUMENT_DETAIL.exitM,entered).get(name),'high');
assert.equal(pick(MONUMENT_DETAIL.exitM+1,entered).size,0);
console.log('PASS ground pivot, metric bounds, normals, one material, masks and original LOD transitions',triangles);
