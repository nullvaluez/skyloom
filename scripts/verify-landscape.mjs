import assert from 'node:assert/strict';
import { register } from 'node:module';
import { Mesh, Box3, BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, Texture, Vector3, PerspectiveCamera } from 'three';
import { TileGeometry } from '../lib/fly/vendor/three-tile/index.js';

register('./_node-resolve.mjs', import.meta.url);
globalThis.window = {
  __flyWorldPassTierOverride: { preset: 'high', mobile: false },
  __flyWoodlandOverride: { enabled: true }, __flyCityCharacterOverride: { enabled: true },
  __flyRidgeFlowOverride: { enabled: true }, location: { search: '' }, matchMedia: () => ({ matches: false }),
};
globalThis.ImageBitmap ??= class {};
const flags = await import('../lib/fly/fly-constants.js');
for (const f of [flags.RIDGE_FLOW, flags.WOODLAND, flags.CITY_CHARACTER]) assert.equal(f.enabled, false);
const { worldPassRequest } = await import('../lib/fly/world-pass.js');
const request = worldPassRequest();
assert(request.ground.worker.woodland && request.ground.worker.terrainForest && request.truth.worker.cityCharacter);

const { attachLodFade, tickLodFades, lodFadeHook, lodStats, lodUvRect } = await import('../lib/fly/lod-crossfade.js');
const { prepareRidge, parentSurface } = await import('../lib/fly/ridge-flow.js');
const { ForestSurface, invalidateForestHeights } = await import('../lib/fly/forest-surface.js');
const near = (a,b) => assert(Math.abs(a-b)<1e-4, a+' differs from '+b);
function tile(x,y,z,base) {
  const pos=[],uv=[],normals=[],indices=[];
  for(let j=0;j<=4;j++) for(let i=0;i<=4;i++){
    const u=i/4-.5, v=j/4-.5;
    pos.push(u,v,base+u*80+v*40);uv.push(u+.5,v+.5);normals.push(0,0,1);
    if(i<4 && j<4){const a=j*5+i;indices.push(a,a+1,a+5,a+1,a+6,a+5);}
  }
  const attr=(arr,size)=>({value:Float32Array.from(arr),size});
  const geometry=new TileGeometry().setAttributes({
    attributes:{position:attr(pos,3),texcoord:attr(uv,2),normal:attr(normals,3)},
    indices:Uint32Array.from(indices)
  },z);
  const mat=new MeshBasicMaterial({map:new Texture()});
  attachLodFade(mat);
  return {x,y,z,parent:{},model:{geometry,material:[mat]}};
}
const parent=tile(685,1584,12,400);
const siblings = p => [0,1,2,3].map(i=>tile(p.x*2+i%2,p.y*2+(i>>1),p.z+1,700+i));
const kids=siblings(parent);
const source=kids[0].model.geometry.attributes.position.array.slice();
tickLodFades(7);
lodFadeHook.onRefine(parent,kids,false);
for(const [i,t] of kids.entries()){
  const {geometry:g,material:m}=t.model, pos=g.attributes.position, off=g.attributes.aRidgeOffset;
  assert.equal(m[0].userData.__lodFade.ridge.value,1);
  assert.equal(off.count,pos.count);
  assert(pos.count>25,'vendor generated skirts');
  for(let j=0;j<25;j++){
    const x=pos.getX(j)/2+(i%2 ? .25 : -.25), y=pos.getY(j)/2+(i<2 ? .25 : -.25);
    near(pos.getZ(j)+off.getX(j),400+x*80+y*40);
  }
  for(let j=25;j<pos.count;j++){
    const edge=Math.round((pos.getY(j)+.5)*4)*5+Math.round((pos.getX(j)+.5)*4);
    near(off.getX(j),off.getX(edge));
  }
}
tickLodFades(flags.LOD_CROSSFADE.fadeSec/2);
const slot=kids[0].model.material[0].userData.__lodFade;
near(slot.ridge.value,.5);near(slot.ridge.value,slot.mix.value);
const next=siblings(kids[0]);
assert(prepareRidge(kids[0],next,lodUvRect));
near(parentSurface(next[0].model.geometry,1)(.5,-.5), (390+700)/2);
tickLodFades(1);
assert.equal(lodStats.retained,0); assert.equal(slot.ridge.value,0);
assert.deepEqual(kids[0].model.geometry.attributes.position.array,source);
const bad=siblings(parent); bad[3].model.geometry.setIndex(null);
assert.equal(prepareRidge(parent,bad,lodUvRect),false);
assert(!bad.some(t=>t.model.geometry.attributes.aRidgeOffset));
console.log('PASS parent projection, skirt depth, chained refinement, atomic fallback and unchanged ground buffers');

let loaded=[parent];
const terrain={map:{projection:{ID:'3857'}},forEachLoadedTile:fn=>loaded.forEach(fn)};
const surface=new ForestSurface(terrain);
const world=2*Math.PI*6378137, span=world/4096;
const cx=(parent.x+.5)*span-world/2, cz=(parent.y+.5)*span-world/2;
const height=()=>surface.height(cx-.25*span,cz-.25*span);
near(height(),390);loaded=kids;surface.invalidate();near(height(),700);
kids[0].model.geometry=tile(0,0,13,94).model.geometry;near(height(),94);
terrain._groundProvider={};assert(Number.isNaN(height()));terrain._groundProvider=null;
kids[0].parent=null;assert(Number.isNaN(height()));
console.log('PASS local root lookup follows terrain replacements and respects provider fallback');

const cache={epoch:1,heights:new Float32Array(128).fill(42),box:[-1,-1,1,1]};
const stems=new Float32Array(128*5);
for(let i=0;i<128;i++)stems[5*i]=i<64?-400:400;
const chunk={canopy:{l0:stems},span:2000,cx:0,cz:0};
invalidateForestHeights(chunk,cache,{changedSince:(epoch,west)=>west<0},2);
assert(cache.heights.subarray(0,64).every(Number.isNaN));
assert(cache.heights.subarray(64).every(v=>v===42));
invalidateForestHeights(chunk,cache,{changedSince:()=>true},3);
assert(cache.heights.every(Number.isNaN));
console.log('PASS local terrain edits preserve distant root heights and global changes invalidate all');

const { buildCanopyLattice }=await import('../lib/fly/toy-world/worker/ground-canopy.js');
const cover=new Uint8Array(256*256).fill(10);
for(let i=0;i<cover.length;i++) if(i%256>=175)cover[i]=60;
const k=Math.cosh(cz/6378137);
const forest=()=>buildCanopyLattice({x:parent.x*4,y:parent.y*4,z:14,cx,cz,k,tileSpan:span/4,
  mercX0:cx-span/8,mercYTop:span/8-cz,worldCover:cover,vt:{layers:{}},worldPass:request});
const {l0,roots}=forest();
assert(roots && l0.length>5000); assert.deepEqual(forest().l0,l0);
const sorted=[];
for(let i=0;i<l0.length;i+=5) sorted.push([l0[i]/k,l0[i+1]/k]);
sorted.sort((a,b)=>a[0]-b[0]);
for(const [i,[x,z]] of sorted.entries()){
  assert((x*k/(span/4)+.5)*256<175);
  for(let j=i+1;j<sorted.length && sorted[j][0]-x<4.6;j++)
    assert(Math.hypot(sorted[j][0]-x,sorted[j][1]-z)>=4.5998);
}
console.log('PASS repeatable woodland, bare ground exclusion and within-tile spacing for',sorted.length,'stems');

const {cityLevels}=await import('../lib/fly/toy-world/worker/sat-buildings/city-character.js');
const rect=[{x:100,y:100},{x:160,y:100},{x:160,y:150},{x:100,y:150}];
const levels=(id,outer=rect,holes=[],extra={})=>cityLevels({id,polys:[{outer,holes}],h:90,...extra},{family:2,floor:3},4096,1);
const variants=new Set();
for(let id=1;id<300;id++){
  const result=levels(id);assert.deepEqual(result,levels(id));variants.add(result?.length??0);
  if(!result)continue;
  assert.equal(result.at(-1).top,90); assert.equal(result[0].scale,1);
  for(const [i,l] of result.entries()){
    assert(l.top>(result[i-1]?.top??0) && l.scale>0 && l.scale<=(result[i-1]?.scale??1));
    assert(l.pivot>=0 && l.pivot<4);
  }
  assert.equal(levels(id,rect,[rect]),null);
  assert.equal(levels(id,rect,[],{truthFragment:true}),null);
  assert.equal(levels(id,rect,[],{elevated:true}),null);
  assert.equal(levels(id,[{x:0,y:100},...rect.slice(1)]),null);
  assert.equal(levels(id,[...rect.slice(0,2),{x:120,y:125},...rect.slice(2)]),null);
}
assert.deepEqual([...variants].sort(),[0,2,3]);
console.log('PASS stable tower variants, roof heights and footprint exclusions');

const {installArchitectureShadowRange}=await import('../lib/fly/architecture-draw-range.js');
const block=new BufferGeometry(), street=new Mesh(block,new MeshBasicMaterial());
block.setAttribute('position',new Float32BufferAttribute([0,0,-15,1,0,-15,0,1,-15,1000,0,-15],3));
block.setIndex([0,1,2,3,3,3,0,1,2,0,1,2]);
block.userData.auxiliaryIndexCount=9;
block.userData.architectureRegions=[0,1000,0].map((x,i)=>({start:3*i,count:3,
  bounds:new Box3(new Vector3(x,0,-16),new Vector3(x+1,1,-14))}));
installArchitectureShadowRange(street);
const ranges=[],eye=new PerspectiveCamera(75,1,.1,100);
const renderer={getDrawingBufferSize:s=>s.set(1500,900),renderBufferDirect:()=>ranges.push({...block.drawRange})};
street.onBeforeRender(renderer,null,eye,block,street.material);
renderer.renderBufferDirect();street.onAfterRender();
assert.deepEqual(ranges,[{start:0,count:3},{start:6,count:6}]);
assert.deepEqual(block.drawRange,{start:0,count:Infinity});
console.log('PASS visible trim joins the last block exactly once and hidden blocks stay culled');

const {scheduleWorldShadows,reuseReflection,recordReflection}=await import('../lib/fly/world-shadow-cache.js');
const light=()=>({position:new Vector3(),shadow:{map:{},mapSize:{x:1024},camera:{left:-500,right:500,far:2000,near:1}}});
const rig={lights:[light(),light(),light()],lightDirection:new Vector3(0,1,0)};
const anchor={x:0,z:0}, stats=scheduleWorldShadows(rig,anchor,0);
assert.equal(stats.drawsRequested,2);assert.equal(rig.lights[0].shadow.autoUpdate,undefined);
for(const l of rig.lights.slice(1))l.shadow.needsUpdate=false;
scheduleWorldShadows(rig,anchor,.016); assert.equal(stats.reused,2);
scheduleWorldShadows(rig,anchor,.04);assert.equal(stats.drawsRequested,3);
anchor.x++;scheduleWorldShadows(rig,anchor,.041);assert.equal(stats.drawsRequested,5);
const cam=new PerspectiveCamera(), runtime={warpEpoch:0,origin:{anchor}};
const snapshot=recordReflection(null,cam,runtime,400,200,0);
const reusable=()=>reuseReflection(snapshot,cam,runtime,400,200,.02);
assert(reusable());cam.rotateZ(.14);assert(!reusable());cam.rotateZ(-.14);assert(reusable());
runtime.warpEpoch++;assert(!reusable());
console.log('PASS distant shadow reuse, local shadow ownership, warp, roll and rebase invalidation');
