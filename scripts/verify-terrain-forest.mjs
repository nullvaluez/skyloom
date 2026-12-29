import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
register('./_node-resolve.mjs', import.meta.url);
globalThis.window = { location:{search:''}, matchMedia:()=>({matches:false}), __flyFinishWholeOverride:{enabled:false} }; // Medium and Low below were chosen by the player: the game before the pass, with its compact trees (finish/verify-starts.mjs holds the others)
const { TERRAIN_FOREST_ON, WOODLAND_ON } = await import('../lib/fly/world-clarity.js');
assert.equal(TERRAIN_FOREST_ON,true,'rooted forests should load without a URL flag');
assert.equal(WOODLAND_ON,false,'the distribution preview remains separate');
const { installUrlFlags } = await import('../lib/fly/fly-pins.js');
window.location.search='?flags=-TERRAIN_FOREST,WOODLAND';
installUrlFlags(window);
const rollback=await import('../lib/fly/world-clarity.js?forest-rollback');
assert.equal(rollback.TERRAIN_FOREST_ON,false,'a negative pin must also beat the distribution preview');
delete window.__flyTerrainForestOverride;
delete window.__flyWoodlandOverride;
window.location.search='';
const { buildCanopyLattice } = await import('../lib/fly/toy-world/worker/ground-canopy.js');
const { SatVegEngine } = await import('../lib/fly/toy-world/sat-veg-engine.js');
const { FOREST_ROOTS, forestGrade, woodedSlope } = await import('../lib/fly/terrain-forest.js');
const { sampleElevation } = await import('../lib/fly/showcase-elevation-core.js');
const { canopyRenderProfile } = await import('../lib/fly/ground-canopy-profile.js');
const { ForestContacts } = await import('../lib/fly/forest-contacts.js');
const { BufferAttribute } = await import('three');
const { worldPassRequest, __resetWorldPassLatchForTests } = await import('../lib/fly/world-pass.js');

window.__flyWorldPassTierOverride={preset:'high',mobile:false};
__resetWorldPassLatchForTests();
assert.equal(worldPassRequest().ground.worker.terrainForest,true);
assert(!worldPassRequest().ground.worker.woodland);
const R = 6378137, world = 2*Math.PI*R, z = 14, span = world/2**z;
const x = Math.floor(((-119.638/360+.5)*world)/span);
const y = Math.floor((.5-Math.asinh(Math.tan(37.731*Math.PI/180))/(2*Math.PI))*world/span);
const cx = (x+.5)*span-world/2, cz = (y+.5)*span-world/2, k = Math.cosh(cz/R);
const pixels = new Uint8Array(256*256).fill(10);
for (let i=0;i<pixels.length;i++) if (i%256 >= 200) pixels[i] = 60;
// The western strip has overlapping tree-cover and bare-rock evidence.
const poly = [{x:0,y:0},{x:38,y:0},{x:38,y:256},{x:0,y:256},{x:0,y:0}];
const landcover = {length:1,extent:256,feature:()=>({type:3,properties:{class:'rock',subclass:'bare_rock'},loadGeometry:()=>[poly]})};
function build(enabled, compactSpacing) {
  return buildCanopyLattice({x,y,z,cx,cz,k,tileSpan:span,mercX0:cx-span/2,mercYTop:span/2-cz,
    options:{rootedForestSpacingM:compactSpacing},worldCover:pixels,vt:{layers:{landcover}},worldPass:{ground:{worker:{terrainForest:enabled}}}});
}
const classic = build(false), natural = build(true), repeat = build(true);
assert.equal(classic.roots, undefined);
assert.deepEqual(natural.l0,repeat.l0);
assert.deepEqual(natural.roots,repeat.roots);
assert(natural.l0.length/5 > 3000);
let pines = 0;
for(let i=0;i<natural.l0.length;i+=5) {
  const px=(natural.l0[i]/span+.5)*256;
  assert(px>=38 && px<200, 'all LODs respect the mapped rock and bare cover');
  if([2,3].includes(natural.l0[i+4])) pines++;
}
assert(pines/(natural.l0.length/5)>.65);

for(let level=1; level<=3; level++) {
  const table=natural.roots[level], groups=natural['l'+level], seen=new Set();
  for(let i=0;i<groups.length/7;i++){
    const first=groups[i*7+5], count=groups[i*7+6], children=new Set();
    for(let j=first;j<first+count;j++){
      if(level===1) children.add(j);
      else for(const id of natural.roots[level-1].subarray(j*FOREST_ROOTS,(j+1)*FOREST_ROOTS)) children.add(id);
    }
    for(const id of table.subarray(i*FOREST_ROOTS,(i+1)*FOREST_ROOTS)){
      if(id<0)continue;
      assert(children.has(id)&&!seen.has(id),'a rendered root belongs to its actual descendants exactly once');
      seen.add(id);
    }
  }
}
const period=natural.spacingM*8*k;
function gridSignal(points,axis) {
  let sin=0,cos=0;
  for(const p of points){const a=2*Math.PI*p[axis]/period;sin+=Math.sin(a);cos+=Math.cos(a);}
  return Math.hypot(sin,cos)/points.length;
}
const oldCenters=Array.from({length:classic.l3.length/7},(_,i)=>classic.l3.subarray(7*i,7*i+2));
const newCenters=Array.from(natural.roots[3]).filter(i=>i>=0).map(i=>natural.l0.subarray(i*5,i*5+2));
const oldSignal=[0,1].map(axis=>gridSignal(oldCenters,axis));
const newSignal=[0,1].map(axis=>gridSignal(newCenters,axis));
assert(Math.min(...oldSignal)>.7 && Math.max(...newSignal)<.16);

const file = name => new URL('../public/regions/yosemite-v1/'+name,import.meta.url);
const manifest=JSON.parse(fs.readFileSync(file('manifest.json'))), variant=manifest.variants['2048'];
const raw=fs.readFileSync(file(variant.file)), field={...variant,bounds:manifest.bounds,data:new Uint16Array(raw.buffer,raw.byteOffset,raw.byteLength/2)};
const dem=(wx,wz)=>sampleElevation(field,wx,-wz);
let epoch=1;
const engine=new SatVegEngine({groundAt:()=>null,maxChunks:1,groundChanges:{live:()=>true,epoch:()=>epoch,changedSince:e=>e<epoch}});
engine._sampleWorld=(wx,wz)=>({elev:dem(wx,wz),tileZ:16});
engine.wpGridSegments=32;
const chunk={cx,cz,span,canopy:natural,wpGrid:Float32Array.from({length:33*33},(_,i)=>dem(cx+(i%33/32-.5)*span,cz+(Math.floor(i/33)/32-.5)*span))};
engine.prepareForestRoots(chunk);
let accepted=0, cliffs=0;
const d=12*k;
for(let id=0;id<natural.l0.length/5;id+=5){
  const wx=cx+natural.l0[id*5],wz=cz+natural.l0[id*5+1],center=dem(wx,wz);
  const grade=forestGrade(center,dem(wx+d,wz),dem(wx-d,wz),dem(wx,wz+d),dem(wx,wz-d),12);
  const root=engine.forestRootHeight(chunk,id,k,.5);
  if(grade>=1.18){cliffs++;assert.equal(root,-Infinity);}
  if(Number.isFinite(root)){accepted++;assert(Math.abs(root-center)<.001);}
}
assert(accepted>200 && cliffs>20,'exercise both forest floor and granite');
const id=0;
epoch++;engine.prepareForestRoots(chunk);engine._sampleWorld=()=>null;
assert(Number.isNaN(engine.forestRootHeight(chunk,id,k,.3)));
engine._sampleWorld=()=>({elev:75,tileZ:15});
assert.equal(engine.forestRootHeight(chunk,id,k,.3),75);
epoch++;engine.prepareForestRoots(chunk);engine._sampleWorld=(x,z)=>({elev:100+3*(z-cz)/k,tileZ:16});
assert.equal(engine.forestRootHeight(chunk,id,k,.3),-Infinity);
engine.chunks.set('fixture',chunk);
engine._gc.live=()=>false;
const revision=engine.wpRevision;
engine.forestTerrainChanged({x:x+2,y,z});assert.equal(engine.wpRevision,revision);
engine.forestTerrainChanged({x,y,z});assert.equal(engine.wpRevision,revision+1);
engine.prepareForestRoots(chunk);engine._sampleWorld=()=>({elev:91,tileZ:16});
assert.equal(engine.forestRootHeight(chunk,id,k,.3),91);
const pool = () => ({ instanceMatrix:new BufferAttribute(new Float32Array(16),16),
  geometry:{attributes:{aWpDens:new BufferAttribute(new Float32Array([1,1,1]),3)}} });
const meshes={near:pool(),far:pool()}, contacts=new ForestContacts();
const rootX=cx+natural.l0[0],rootZ=cz+natural.l0[1];
contacts.begin();contacts.add(chunk,0,0,rootX,rootZ);contacts.publish();
contacts.begin();contacts.add(chunk,0,~0,rootX,rootZ);
contacts.terrainChanged({x,y,z});
contacts.repair(engine,meshes,k,Infinity);
assert(Math.abs(meshes.near.instanceMatrix.array[13]-90.62)<.001,'drawn root follows a changed tile');
contacts.publish();contacts.repair(engine,meshes,k,Infinity);
assert(Math.abs(meshes.far.instanceMatrix.array[13]-90.62)<.001,'a plan in flight cannot reinstate the stale height');
engine._sampleWorld=(x,z)=>({elev:140+(z-rootZ)*3/k,tileZ:16});
contacts.checkMoving(engine,meshes,rootX,rootZ);contacts.repair(engine,meshes,k,Infinity);
assert.equal(meshes.far.geometry.attributes.aWpDens.array[2],0,'a newly exposed cliff loses its tree');
for(const direction of [0,1,2,3]) {
  const neighbours=[100,100,100,100];neighbours[direction]=123;
  assert.equal(woodedSlope(forestGrade(100,...neighbours,12),.01),false);
}
assert.equal(woodedSlope(forestGrade(100,100,100,100,NaN,12),0),false);
// The compact profile requests only a tree payload, scales both placement
// and draw cost, and observes an explicit Ground-off comparison.
for(const [preset,mobile,spacing] of [['medium',false,13],['low',false,16],['ultra',true,16]]) {
  window.__flyWorldPassTierOverride={preset,mobile};
  __resetWorldPassLatchForTests();
  const profile = canopyRenderProfile();
  assert.equal(worldPassRequest().any,false);assert.equal(profile.spacingM,spacing);
  const compact = build(false,profile.spacingM);
  assert(compact.roots && compact.l0.length<natural.l0.length && profile.tc.farCap<=2200);
}
window.__flyWorldGroundOverride={enabled:false};__resetWorldPassLatchForTests();assert.equal(canopyRenderProfile(),null);
console.log('PASS nested roots, deterministic glades, cover veto, regional mix, compact and mobile budgets, ground retry and refinement.');
console.log('Coarse-grid signal (X/Z)',oldSignal.map(n=>n.toFixed(3)),newSignal.map(n=>n.toFixed(3)));
console.log('Yosemite DEM samples',{accepted,cliffs});
