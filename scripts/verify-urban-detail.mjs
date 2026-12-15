// No browser or network. Check the exact runtime factory and worker bundles.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { ShaderLib } from 'three';

register('./_node-resolve.mjs',import.meta.url);
globalThis.window={location:{search:''}};
const { useFlyStore } = await import('../stores/fly-store.js');
useFlyStore.setState({mapStyle:'satellite',visuals:'enhanced',qualityPreset:'high',qualityTier:'high'});
const { worldPassRequest, __resetWorldPassLatchForTests: reset }=await import('../lib/fly/world-pass.js');
const { createSatelliteArchitectureMaterial }=await import('../lib/fly/satellite-architecture-material.js');
const { createTileCtx }=await import('../lib/fly/toy-world/worker/tile-ctx.js');
const { buildSatBuildings }=await import('../lib/fly/toy-world/worker/sat-buildings/index.js');

function arm(enabled,preset='high',mobile=false){
  window.__flyWorldPassTierOverride={preset,mobile};
  if(enabled===undefined) delete window.__flyUrbanDetailOverride;
  else window.__flyUrbanDetailOverride={enabled};
  reset();
  return worldPassRequest();
}
function program(distant=false){
  const material=createSatelliteArchitectureMaterial({distant});
  const shader={...ShaderLib.standard,uniforms:{}};
  material.onBeforeCompile(shader);
  const key=material.customProgramCacheKey();
  material.dispose();
  return {key,vs:shader.vertexShader,fs:shader.fragmentShader};
}
const base=arm(undefined), stock=program();
assert.equal(base.truth.worker.urbanDetail,undefined);
assert.deepEqual(arm(false),base);
assert.deepEqual(program(),stock);
for(const [tier,phone] of [['low',false],['medium',false],['high',true],['ultra',true]]){
  const off=arm(false,tier,phone), shader=program();
  assert.deepEqual(arm(true,tier,phone),off);
  assert.deepEqual(program(),shader);
}
for(const pin of ['__flyWorldTruthOverride','__flyWorldLookOverride']){
  window[pin]={enabled:false};
  assert.equal(arm(true).truth.worker?.urbanDetail,undefined);
  delete window[pin];
}
assert.equal(arm(true,'ultra').truth.worker.urbanDetail,1);
const urban=arm(true);
assert.notEqual(urban.key,base.key);
for(const other of ['look','arrival','ground','reach'])assert.deepEqual(urban[other],base[other]);
const near=program(), far=program(true);
assert.equal(near.vs,stock.vs);
assert.match(near.fs,/vec2 distances=/);
assert.match(near.fs,/lamp\*=mix/);
assert.doesNotMatch(far.fs,/vec2 distances=|lamp\*=mix/);
for(const {fs,key} of [near,far]){
  assert.match(key,/urban-detail/);
  assert.match(fs,/float urbanBand/);
  assert.ok(fs.indexOf('dFdx(vFacadeMetres)')<fs.indexOf('float urbanCurtain='));
}
useFlyStore.setState({qualityTier:'low'});
assert.strictEqual(worldPassRequest(),urban);

const dir=new URL('./fixtures/horizon-fill/',import.meta.url);
let changes=0;
for(const file of readdirSync(dir).filter(f=>f.endsWith('.pbf'))){
  const [z,x,y]=file.match(/\d+/g).map(Number), span=40075016.68557849/2**z;
  const mercX0=-20037508.342789244+x*span, mercYTop=20037508.342789244-y*span;
  function build(worldPass){
    const data=new VectorTile(new PbfReader(readFileSync(new URL(file,dir))));
    const frame={visuals:true,trueAreas:true,tileSpan:span,mercX0,mercYTop,
      cx:mercX0+span/2,cz:-mercYTop+span/2,k:Math.cosh(Math.PI*(1-2*(y+.5)/2**z)),t0:performance.now()};
    return buildSatBuildings(createTileCtx(data,frame,{z,x,y,detail:'sat-buildings',v:18,options:{worldPass}})).satBuilding;
  }
  const a=build(base), b=build(urban), d=b.meta.district;
  assert.equal(a.meta.district,undefined);
  assert.equal(a.meta.kept,b.meta.kept);
  assert.deepEqual(a.housePts,b.housePts);
  // Shared-wall repair can append a second run for the same building.
  // Compare the actual drape sites independent of run splitting.
  const anchors=g=>{
    const sites=new Set(), points=g.prep.runAnchor;
    for(let i=0;i<points.length;i+=2)sites.add(points[i]+','+points[i+1]);
    return sites;
  };
  assert.deepEqual(anchors(a),anchors(b));
  assert.equal(b.prep.posQ,a.prep.posQ);
  // Drape anchors alone would miss a wall sliding about a fixed centroid.
  // Compare each building's actual bottom vertices on the packed lattice.
  const feet=g=>{
    const points=new Set(), stride=g.prep.posComps||3;
    for(const i of g.prep.footBottom){
      points.add([g.anchor[2*i],g.anchor[2*i+1],g.pos[stride*i],g.pos[stride*i+2]].join(','));
    }
    return points;
  };
  assert.deepEqual(feet(a),feet(b));
  assert.equal(b.idx.length%3,0);
  assert.ok(b.idx.every(i=>i<b.style.length/3));
  assert.ok(b.meta.auxiliaryIndexCount<=b.idx.length);
  let next=0;
  const regions=b.prep.regions;
  assert.ok(regions.length<=16*12);
  const stride=b.prep.posComps||3, scale=b.prep.posQ||1;
  for(let i=0;i<regions.length;i+=12){
    assert.equal(regions[i],next);
    assert.equal(regions[i+1]%3,0);
    // The index reordering must keep the culling box and its triangles
    // together, even on a partially occupied 4x4 tile.
    for(let j=next;j<next+regions[i+1];j++){
      for(let axis=0;axis<3;axis++){
        const p=b.pos[stride*b.idx[j]+axis]/scale;
        assert.ok(p>=regions[i+2+axis] && p<=regions[i+5+axis]);
      }
    }
    next+=regions[i+1];
  }
  assert.equal(next,b.meta.auxiliaryIndexCount);
  assert.equal(b.meta.provenance.reliefBodies,0);
  assert.ok(d.triangles<=4200 && d.equipment.banks<=4 && d.balconies<=64);
  changes+=d.profiles+d.setbacks+d.balconies+d.equipment.banks;
  console.log(file,a.idx.length/3,'->',b.idx.length/3,'triangles',d);
}
assert.ok(changes>0);
console.log('PASS urban detail defaults, compact fallback, keys, shaders, anchors and budgets');
