import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
import { BufferAttribute, BoxGeometry, Vector3 } from 'three';
import { GLTFLoader } from 'three-stdlib';
import { streetGeometry, groundGeometry, nearTreeGeometry } from '../lib/fly/scenery-geometry.js';
import * as models from '../lib/fly/scenery-meshes.mjs';
import { compactStaticMesh } from '../lib/fly/static-mesh.js';
import { MeshWriter } from '../lib/fly/airport-set/mesh-writer.js';
import { TRAFFIC_MODELS } from '../lib/fly/assets.js';
register('./_node-resolve.mjs', import.meta.url);
const { GSE_KIT } = await import('../lib/fly/airport-set/gse.js');
const { loadTrafficGeometries } = await import('../lib/fly/model-loader.js');
const { buildLiveAirframe, FLEET_FAMILIES } = await import('../lib/fly/live-aircraft-geometry.js');

function check(g, triangles) {
  assert.equal(g.index.count, triangles*3);
  for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite));
  const p=g.attributes.position;
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  for(let i=0;i<g.index.count;i+=3){
    const point=(v,j)=>v.fromBufferAttribute(p,g.index.getX(i+j));
    point(a,0);point(b,1);point(c,2);
    assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-14,'degenerate triangle');
  }
}

test('eight Blender templates, positive area and exact GLB budgets',()=>{
  const file=readFileSync(new URL('../art/scenery/export/scenery.glb',import.meta.url));
  const json=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)).toString());
  assert.equal(json.meshes.length,8);
  assert.equal(json.animations?.length??0,0);
  let sum=0;
  for(const m of json.meshes){
    const {points,faces}=models[m.name];
    const count=faces.reduce((n,f)=>n+f.length-3,0);
    assert.equal(m.primitives.reduce((n,p)=>n+json.accessors[p.indices].count/3,0),count);
    assert.ok(m.primitives.every(p=>p.attributes.TEXCOORD_0!=null));
    for(const [,a,...rest] of faces) {
      const start=new Vector3(...points[a]);
      for(let i=1;i<rest.length;i++){
        const b=new Vector3(...points[rest[i-1]]).sub(start);
        const c=new Vector3(...points[rest[i]]).sub(start);
        assert.ok(b.cross(c).lengthSq()>1e-14,m.name);
      }
    }
    sum+=count;
  }
  assert.equal(sum,175);
});

test('day/night atlas roles, a solid stripe, and four crown views on a fixed root',()=>{
  const car=streetGeometry('sedan',true),parked=streetGeometry('sedan');
  assert.deepEqual(car.attributes.position.array,parked.attributes.position.array);
  const atlas=g=>new Set(Array.from({length:g.attributes.uv.count},(_,i)=>
    [g.attributes.uv.getX(i),g.attributes.uv.getY(i)].join(',')));
  assert.deepEqual(atlas(parked),new Set(['0.75,0.75']));
  assert.deepEqual(atlas(car),new Set(['0.25,0.75','0.75,0.25','0.75,0.75']));
  const light=streetGeometry('streetlight'),home=streetGeometry('home');
  assert.ok(atlas(light).has('0.25,0.25'));
  const w=new MeshWriter();GSE_KIT.cone.build(w);
  const cone=w.toGeometry(),tree=nearTreeGeometry(136);
  assert.equal(tree.attributes.aCanopyPhase.count,136);
  assert.equal(new Set([...tree.attributes.uv.array].filter((_,i)=>i%2===0).map(v=>Math.floor(v*4))).size,4);
  for(const [g,n] of [[cone,50],[tree,12],[home,22],[light,18],[car,22],[parked,22],[groundGeometry(true),28],[groundGeometry(false),15]]) {
    check(g,n);
    g.computeBoundingBox();
    if(g===tree||g===home) {
      assert.equal(g.boundingBox.min.y,0);assert.equal(g.boundingBox.max.y,1);
    }
    g.dispose();
  }
});

test('packed normals, 16-bit restart boundary and untouched skinning',()=>{
  const g=new BoxGeometry();
  g.setIndex(new BufferAttribute(Uint32Array.from(g.index.array),1));
  const old=g.attributes.normal;
  g.setAttribute('skinIndex',new BufferAttribute(new Uint16Array(old.count*4),4));
  assert.equal(compactStaticMesh(g).attributes.normal,old);
  g.deleteAttribute('skinIndex');
  compactStaticMesh(g);
  assert.ok(g.index.array instanceof Uint16Array);
  assert.ok(g.attributes.normal.normalized && g.attributes.normal.array instanceof Int16Array);
  g.setAttribute('position',new BufferAttribute(new Float32Array(65536*3),3));
  g.setIndex(new BufferAttribute(new Uint32Array([0,1,65535]),1));
  assert.ok(compactStaticMesh(g).index.array instanceof Uint32Array);
  g.dispose();
});

test('live traffic on all three LODs retains exact indices and decoded normals',()=>{
  let saved=0, count=0;
  for(const f of FLEET_FAMILIES) for(const lod of ['hero','mid','far']){
    const {hull:g}=buildLiveAirframe(f,lod);
    const original=g.attributes.normal;
    const indices=g.index.array.slice();
    compactStaticMesh(g);
    const packed=g.attributes.normal;
    assert.ok(packed.array instanceof Int16Array);
    assert.deepEqual(g.index.array,indices);
    for(let i=0;i<packed.count;i++) for (const k of ['getX','getY','getZ'])
      assert.ok(Math.abs(original[k](i)-packed[k](i))<.000016);
    saved+=original.array.byteLength-packed.array.byteLength;
    count++;
    g.dispose();
  }
  console.log({airframes:count,normalBytesSaved:saved});
  assert.ok(saved>0);
});

test('shipped GLB traffic keeps hull indexing, light channels and scale',async()=>{
  const load=GLTFLoader.prototype.loadAsync;
  let bytes=0,expanded=0;
  try{
    GLTFLoader.prototype.loadAsync=function(path){
      const buf=readFileSync(new URL('../public'+path,import.meta.url));
      return this.parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),'');
    };
    const fleet=await loadTrafficGeometries();
    for(const [i,g] of fleet.entries()){
      const entry=TRAFFIC_MODELS[i];
      if(!entry)continue;
      assert.ok(g?.index,entry.url);
      assert.equal(g.attributes.aEmissive.count,g.attributes.position.count);
      assert.ok(g.attributes.aEmissive.array.some(v=>v>0));
      // The last six 24-vertex light octahedra extend past the scaled hull.
      let min=Infinity,max=-Infinity;
      for(let j=0;j<g.index.count-6*24;j++){
        const z=g.attributes.position.getZ(g.index.getX(j));
        min=Math.min(min,z);max=Math.max(max,z);
      }
      assert.ok(Math.abs(max-min-entry.targetLenM)<.001,entry.url);
      bytes+=Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,g.index.array.byteLength);
      expanded+=g.index.count*(3+3+3+4)*4;
      g.dispose();
    }
  }finally{ GLTFLoader.prototype.loadAsync=load; }
  console.log({expandedBytes:expanded,packedBytes:bytes});
  assert.ok(bytes<expanded);
});
