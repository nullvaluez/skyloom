// Offline camera, geometry and cache gates for the desktop distant city default.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { deserialize } from 'node:v8';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { PerspectiveCamera, ShaderLib, UniformsUtils } from 'three';
register('./_node-resolve.mjs',import.meta.url);
globalThis.window={location:{search:''},__flyWorldPassTierOverride:true};
const {installUrlFlags}=await import('../lib/fly/fly-pins.js');
installUrlFlags();
const {horizonFillRequest,horizonFillConfig,horizonFillState}=await import('../lib/fly/horizon-fill.js');
const {worldPassConfig,worldPassRequest}=await import('../lib/fly/world-pass.js');
const {districtMask,GAP,GAP_END}=await import('../lib/fly/horizon-fill/district-mask.js');
const {generateFillChunk,normaliseFillConfig}=await import('../lib/fly/horizon-fill/fill-gen.js');
const {FillCoverage}=await import('../lib/fly/horizon-fill/coverage.js');
const {CarpetEngine,buildCarpetPrewarm}=await import('../lib/fly/horizon-fill/carpet-engine.js');
const {createTileCtx}=await import('../lib/fly/toy-world/worker/tile-ctx.js');
const {buildSatSkyline}=await import('../lib/fly/toy-world/worker/sat-skyline.js');
const {bundleKey,encodeBundle,decodeBundle}=await import('../lib/fly/toy-world/worker/bundle-cache.js');
const {BUILDING_APPROACH}=await import('../lib/fly/fly-constants.js');
const {NEIGHBORHOODS_ON}=await import('../lib/fly/scenic-flags.js');
const cfg=horizonFillConfig(),request=horizonFillRequest(),reach=worldPassConfig('reach');
assert.deepEqual(request.horizonFill,{v:1,cells:true,bundleCache:true,distantCity:true});
assert.equal(horizonFillState().distantCity,true);

const cells=new Uint8Array(256),anchor=new Uint8Array(256),centre=8*16+8;
for (let r=7;r<=9;r++) for (let i=7;i<=9;i++) cells[16*r+i]=3;
anchor[centre]=GAP+12;
const mask=(layers={},si={n:0},roads=null)=>districtMask(cells,{anchor},si,{tileSpan:1600,vt:{layers}},roads);
assert.equal(mask()[centre],GAP+12);
assert.equal(mask({}, {n:1,pos:[50,50],dim:[6,9,10,0]})[centre],3);
const feature=(type,points,kind)=>({length:1,extent:1600,feature:()=>({
  type,properties:{class:kind},loadGeometry:()=>[points.map(([x,y])=>({x,y}))],
})});
const forbidden=[[800,800],[890,800],[890,890],[800,890],[800,800]];
for (const name of ['park','aeroway','water','landuse']) {
  assert.ok(mask({[name]:feature(3,forbidden,'farmland')})[centre]<GAP);
}
const road=new Uint8Array(256*256);
road[136*256+136]=1;
assert.equal(mask({},undefined,{G:256,grid:road})[centre],3);
assert.ok(mask({transportation:feature(2,[[700,850],[950,850]],'service')})[centre]<GAP);
cells[centre]=1;
assert.equal(mask()[centre],1);
cells[centre]=254;
anchor[centre]=0;
assert.ok(mask()[centre]<GAP);
console.log('PASS protected areas, streets, overlap and saturated count guard');

const fixture=name=>gunzipSync(readFileSync(new URL('./fixtures/horizon-fill/'+name,import.meta.url)));
const tiles=deserialize(fixture('flight-powell.pack.gz'));
const height=fixture('height-powell-551-774.bin.gz');
const wp=worldPassRequest(),control=new FillCoverage(),preview=new FillCoverage();
// A row of tall, isolated mapped rectangles. Compare the field itself,
// including centroid, order, surveyed top and footprint containment.
{
  const extent=4096, span=2*Math.PI*6378137/16384, x=4823, y=6157;
  const cx=(x+.5-8192)*span,cz=(y+.5-8192)*span;
  const frame={tileSpan:span,cx,cz,mercX0:cx-span/2,mercYTop:-cz+span/2,
    k:Math.cosh(cz/6378137),t0:performance.now(),visuals:true,trueAreas:true,
    cityHorizon:{maxTriangles:1536,maxBodies:192,compact:false,footprintK:BUILDING_APPROACH.footprintK}};
  const building={extent,length:36,feature(i){
    const u=400+(i%6)*540, v=400+Math.floor(i/6)*540;
    return {type:3,id:i+1,properties:{render_height:82+i,building:'office'},
      loadGeometry:()=>[[[u,v],[u+95,v],[u+95,v+100],[u,v+100],[u,v]].map(([x,y])=>({x,y}))]};
  }};
  const build=crowns=>{
    const worldPass=structuredClone(wp);
    worldPass.reach.worker.crowns=crowns;
    return buildSatSkyline(createTileCtx({layers:{building}},frame,
      {z:14,x,y,v:1,detail:'sat-skyline',options:{worldPass,...request}})).satStandIns;
  };
  const flat=build(false), stepped=build(true);
  assert.equal(flat.n,building.length);
  assert.ok(stepped.n>flat.n && stepped.n<=flat.n+24);
  let j=0;
  for(let i=0;i<flat.n;i++,j++){
    const k=4*j;
    assert.equal(stepped.size[j],flat.size[i]);
    assert.equal(stepped.pos[j*2],flat.pos[i*2]);
    assert.equal(stepped.pos[j*2+1],flat.pos[i*2+1]);
    if(stepped.parentOffsets?.[j+1]===1){
      assert.equal(stepped.size[j+1],stepped.size[j]);
      assert.equal(stepped.pos[j*2+2],stepped.pos[j*2]);
      assert.equal(stepped.pos[j*2+3],stepped.pos[j*2+1]);
      assert.ok(stepped.dim[k+4]<stepped.dim[k] && stepped.dim[k+5]<stepped.dim[k+1]);
      assert.ok(stepped.dim[k+2]<stepped.dim[k+6]);
      j++;
    }
    assert.equal(stepped.dim[4*j+2],flat.dim[4*i+2]);
  }
  assert.equal(j,stepped.n);
  console.log('PASS inset skyline volumes, unchanged footprint anchors and measured tops',stepped.n-flat.n);
}
let tileCount=0;
for (const [url,entry] of Object.entries(tiles)){
  const m=url.match(/\/14\/(\d+)\/(\d+)\.pbf/);
  if(!m||(+m[1]>>3)!==551||(+m[2]>>3)!==774)continue;
  const x=+m[1],y=+m[2],span=2*Math.PI*6378137/16384,cx=(x+.5-8192)*span,cz=(y+.5-8192)*span;
  const frame={tileSpan:span,cx,cz,mercX0:cx-span/2,mercYTop:-cz+span/2,
    k:Math.cosh(cz/6378137),t0:performance.now(),visuals:true,trueAreas:true,
    cityHorizon:{maxTriangles:1536,maxBodies:192,compact:false,footprintK:BUILDING_APPROACH.footprintK,
      maxNeighborhoodPerTile:BUILDING_APPROACH.maxNeighborhoodPerTile}};
  const meta={z:14,x,y,v:1,detail:'sat-skyline'};
  const options={worldPass:wp,...request},old=structuredClone(options);
  delete old.horizonFill.distantCity;
  const build=opts=>buildSatSkyline(createTileCtx(new VectorTile(new PbfReader(entry.body)),frame,{...meta,options:opts}));
  const a=build(old),b=build(options);
  const key=opts=>bundleKey({...meta,options:opts,build:'fixture',template:'mvt',protocol:1});
  assert.notEqual(key(options),key(old));
  const si=b.satStandIns;
  assert.deepEqual(si.cells,a.satStandIns.cells);
  assert.equal(a.satStandIns.districts,undefined);
  assert.ok((si.n||0)>=(a.satStandIns.n||0));
  assert.ok((si.n||0)<=reach.worker.maxPerTile);
  const cached=decodeBundle(encodeBundle(b,key(options)));
  assert.deepEqual(cached.result.satStandIns.districts,si.districts);
  control.setTile(x,y,si.cells);
  preview.setTile(x,y,si.districts??si.cells);
  tileCount++;
}
assert.equal(tileCount,32);
const gen=normaliseFillConfig({...cfg,footprintK:reach.worker.footprintK});
const generate=(c,g,level=1)=>generateFillChunk(height,{tx:551,ty:774,level,qx:0,qy:0,mask:c.maskFor(551,774)},g);
const a=generate(control,{...gen,distantCity:false}),b=generate(preview,gen);
assert.ok(b.districts>0);
assert.equal(b.n-a.n,b.districts);
assert.deepEqual(b,generate(preview,gen));
assert.ok(b.n<=cfg.data.caps[1]);
assert.ok(b.size.every((s,i)=>!i||s<=b.size[i-1]));
const held=generateFillChunk(height,{tx:551,ty:774,level:1,mask:new Uint8Array(16384).fill(255)},gen);
assert.equal(held.n,0);
console.log('PASS 32 Ohio tiles, preserved census and cold/warm cache, extra blocks',b.districts);

const engine=new CarpetEngine({config:cfg,reachCfg:reach,tier:'high',lighting:true,hold:false});
const camera=new PerspectiveCamera(59,1.6,1,80000);
camera.position.set(0,900,0);
const origin={x:123456,z:345678};
const chunks=[-1,1].map(direction=>({
  n:30000,size:new Float32Array(30000).fill(90),span:1500,level:1,cx:origin.x,cz:origin.z+direction*12500,
  yLo:0,yHi:100,maxH:120,mesh:{geometry:{instanceCount:0},userData:{bendMarginM:200}},
}));
engine.tiles.set('test',{live:chunks});
engine._eyeAgl=900;
engine._agl=1;
for(let i=0;i<12;i++){
  camera.rotation.y=i*Math.PI;
  camera.updateMatrixWorld();
  engine.setView(795,900,camera,origin);
  assert.ok(engine._lodDirty);
  engine._lod(i/30,origin.x,origin.z);
  assert.equal(engine.stats.outsideView,1);
  assert.equal(chunks[i%2].count,30000);
  assert.equal(chunks[1-i%2].count,0);
  assert.ok(engine.stats.triangles<=cfg.budget.maxTriangles.high);
}
camera.position.x+=2500;
engine.setView(795,900,camera,origin);
assert.ok(engine._lodDirty,'large position-only camera cut must refresh visibility');
engine.tiles.clear();
const warm=buildCarpetPrewarm({reachCfg:reach,lighting:true,distantCity:true});
assert.equal(warm.material.customProgramCacheKey(),engine.material.customProgramCacheKey());
function shaders(material){
  const s=ShaderLib.standard;
  const input={uniforms:UniformsUtils.clone(s.uniforms),vertexShader:s.vertexShader,fragmentShader:s.fragmentShader};
  material.onBeforeCompile(input,null);
  return [input.vertexShader,input.fragmentShader];
}
const [vs,fs]=shaders(warm.material);
assert.deepEqual(shaders(engine.material),[vs,fs]);
assert.match(vs,/uniform vec4 uDistrictCoverage/);
assert.match(vs,/aCityRank \/ max\(sDist, 1.0\)/);
assert.ok(!vs.includes('float sSlot =')&&!fs.includes('texture(uStandInPhotos'));
engine.dispose();warm.geometry.dispose();warm.material.dispose();
console.log('PASS 12 immediate camera reversals, triangle cap, prewarm shader parity and no survey atlas fetch');

// A heavy arrival can leave the budget at its startup threshold. In the
// Powell replay a full 25% step would overshoot even while a smaller step fit.
const stepTest=new CarpetEngine({config:cfg,reachCfg:reach,tier:'high',lighting:true,hold:false});
const ranked=new Float32Array(33295);
ranked.fill(19,0,23292);ranked.fill(16.3,23292,28730);ranked.fill(15,28730);
const mass={n:ranked.length,size:ranked,span:1500,level:1,cx:0,cz:11050,
  yLo:0,yHi:100,maxH:120,mesh:{geometry:{instanceCount:0},userData:{bendMarginM:200}}};
stepTest.tiles.set('test',{live:[mass]});
stepTest.setView(1000,900);
stepTest._eyeAgl=0;stepTest._agl=1;stepTest._f=1.86/.8;
for(let i=0;i<130;i++){
  stepTest._lod(i*.1,0,0);
  assert.ok(stepTest.stats.triangles<=cfg.budget.maxTriangles.high);
}
assert.ok(mass.count>=28730,'recover a safe band while the old 25% step would overshoot');
stepTest.tiles.clear();
stepTest.dispose();

// Compare the lower bound with every unmasked anchor, with partial fades,
// banked camera offsets, a large rebased origin and fully covered bins.
const {createStandInPreparation,advanceStandInPreparation,uncoveredDistance}=
  await import('../lib/fly/toy-world/sat-stand-in-prep.js');
const {setDistrictCoverage}=await import('../lib/fly/sat-stand-in-material.js');
const {Vector4}=await import('three');
const count=4096,span=8000;
const si={n:count,pos:new Float32Array(count*2),size:new Float32Array(count),dim:new Float32Array(count*4),
  col:new Uint8Array(count*8),gnd:new Uint8Array(count*4)};
for(let i=0;i<count;i++){
  si.pos[2*i]=(i%64-31.5)*125;
  si.pos[2*i+1]=((i>>6)-31.5)*125;
  si.size[i]=20-i/count;
}
const build=createStandInPreparation([{si,dx:0,dz:0}],new Float32Array(9),2,span,null,-1,1,true);
advanceStandInPreparation(build,Infinity);
const {occupied}=build.result;
const side=NEIGHBORHOODS_ON?8:4; // the finer grid carries each bin's widest roof, for the view test
assert.equal(occupied.length,side*side*4);
assert.equal(build.result.radii?.length,NEIGHBORHOODS_ON?side*side:undefined);
const rectangles=Array.from({length:16},(_,i)=>{
  const x=(i%4-2)*2000,z=((i>>2)-2)*2000;
  return new Vector4(x,z,x+2000,z+2000);
});
const coverage={uArchitectureNearFade:{value:1},uArchitectureTileCount:{value:16},
  uArchitectureTiles:{value:rectangles},uArchitectureTileK:{value:new Float32Array(16).fill(1)}};
assert.equal(uncoveredDistance(occupied,0,0,0,0,1,coverage),Infinity);
coverage.uArchitectureTileK.value[0]=.999;
assert.ok(uncoveredDistance(occupied,0,0,0,0,1,coverage)>2800);
coverage.uArchitectureNearFade.value=.999;
assert.equal(uncoveredDistance(occupied,0,0,0,0,1,coverage),Math.hypot(62.5,62.5));
coverage.uArchitectureNearFade.value=1;
const u={uDistrictCoverage:{value:new Vector4()}};
setDistrictCoverage(u,{userData:{architecture:{uniforms:coverage}}});
assert.deepEqual(u.uDistrictCoverage.value.toArray(),[-4000,-4000,4000,4000]);
for(let sample=0;sample<128;sample++){
  const px=11000*Math.sin(sample*1.7),pz=9000*Math.cos(sample*.63),k=1+(sample%5)*.25;
  const visible=sample%16;
  coverage.uArchitectureTileK.value.fill(1);
  coverage.uArchitectureTileK.value[visible]=0;
  const lower=uncoveredDistance(occupied,-px,-pz,0,0,k,coverage)-300;
  const cx=px+Math.sin(sample)*300*k,cz=pz+Math.cos(sample)*300*k;
  for(let i=0;i<count;i++){
    const x=si.pos[i*2],z=si.pos[i*2+1],bin=Math.floor(2+x/2000)+4*Math.floor(2+z/2000);
    if(bin===visible)assert.ok(lower<=Math.hypot(cx-x,cz-z)/k+1e-6);
  }
}
console.log('PASS anchor bounds, coverage precision, partial reveal and 128 chase poses');

// Exercise the actual main and water draw counts, not just the bound.
const {SatSkylineEngine}=await import('../lib/fly/toy-world/sat-skyline-engine.js');
const skyline=new SatSkylineEngine({groundAt:()=>null});
const maskUniforms=skyline.material.userData.architecture.uniforms;
for(let i=0;i<16;i++){
  maskUniforms.uArchitectureTiles.value[i].copy(rectangles[i]);
  maskUniforms.uArchitectureTileK.value[i]=1;
}
maskUniforms.uArchitectureTileCount.value=16;
maskUniforms.uArchitectureNearFade.value=1;
const mesh={visible:true,geometry:{instanceCount:0}};
const group={mesh,group:{z:14,gx:2048,gy:2048},cx:0,cz:0,standIns:{n:count,size:si.size,occupied}};
skyline.chunks.set('test',group);
skyline.setStandInView(795,{x:0,z:0},900,{active:true,height:512});
const renderer={getRenderTarget:()=>({texture:{name:'coastal-city-reflection'},height:512})};
skyline._updateStandInCounts(0,0,0,500);
assert.equal(mesh.geometry.instanceCount,0);
skyline._standInPass(renderer,group,mesh.geometry);
assert.equal(mesh.geometry.instanceCount,0);
maskUniforms.uArchitectureTileK.value[10]=.8;
skyline._updateStandInCounts(.01,0,0,500);
assert.equal(mesh.geometry.instanceCount,count);
skyline._standInPass(renderer,group,mesh.geometry);
assert.ok(mesh.geometry.instanceCount>0);
assert.ok((mesh.geometry.instanceCount+group.standInCount)*6<=reach.maxTriangles.high);
skyline.chunks.clear();
// Harbor camera. The mapped tower has a roof in the 416 m band, centred
// about 37 m away from its landmark point. A separate generic marker would
// hide it. A low block, stale tile or a fading edge cannot claim the site.
const landmark={wx:37,wz:0,hM:541};
const tower={cx:0,cz:0, standInCount:1, mesh:{visible:true,material:skyline.material,geometry:{attributes:{
  aStandInDim:{array:new Uint16Array([3200,3200,27262,0])},
}}},standIns:{gspan:8000,ax:[0],az:[0],size:[416],n:1}};
skyline.chunks.set('tower',tower);
skyline._skyFade=1;
skyline._horizonLiveEnd=18000;
assert.ok(skyline.hasMappedTower(landmark,9000),'prefer mapped tower over duplicate generic marker');
tower.standInCount=0;
assert.equal(skyline.hasMappedTower(landmark,9000),false,'a resident but undrawn tower cannot suppress a landmark');
tower.standInCount=1;
tower.mesh.visible=false;
assert.equal(skyline.hasMappedTower(landmark,9000),false,'a parked group cannot claim a landmark');
tower.mesh.visible=true;
assert.equal(skyline.hasMappedTower({...landmark,wx:300},9000),false);
assert.equal(skyline.hasMappedTower(landmark,17500),false);
tower.mesh.geometry.attributes.aStandInDim.array[2]=4000;
assert.equal(skyline.hasMappedTower(landmark,9000),false);
skyline.chunks.clear();
skyline.dispose();
console.log('PASS same-frame uncovered main and reflection restore');

const {__resetHorizonFillLatchForTests}=await import('../lib/fly/horizon-fill.js');
const {__resetWorldPassLatchForTests}=await import('../lib/fly/world-pass.js');
for (const patch of [{__flyWorldPassTierOverride:false},{__flyHorizonFillOverride:{enabled:false}},
  {__flyHorizonFillOverride:{coverage:false}},{__flyWorldReachOverride:{standIns:false}}]){
  Object.assign(window,patch);
  __resetWorldPassLatchForTests();
  __resetHorizonFillLatchForTests();
  assert.equal(horizonFillConfig().distantCity,undefined);
  assert.equal(horizonFillRequest().horizonFill?.distantCity,undefined);
  for(const key of Object.keys(patch))delete window[key];
  window.__flyWorldPassTierOverride=true;
}
console.log('PASS compact tier and dependency gates');
