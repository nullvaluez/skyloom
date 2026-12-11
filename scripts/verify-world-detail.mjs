// Offline checks for the same worker, residency and shadow code used in flight.
// node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test scripts/verify-world-detail.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3, Vector4 } from 'three';
import { SCENERY_DETAIL } from '../lib/fly/fly-constants.js';
import { DETAIL_GRID, DETAIL_SURFACE, detailLayout, detailWindow, detailZoom, WORLD_M } from '../lib/fly/world-detail.js';
import { WorldDetailStream } from '../lib/fly/world-detail-stream.js';
import { bakePage, indexScenery, createPageBaker, DETAIL_REVISION } from '../lib/fly/world-detail-page.mjs';
import { recordReflection, reuseReflection, scheduleWorldShadows } from '../lib/fly/world-shadow-cache.js';
import { installUrlFlags } from '../lib/fly/fly-pins.js';
import { standPixels } from '../lib/fly/stand-impostor.js';

const feature = (type,properties,...rings) => ({ type,properties,
  loadGeometry:()=>rings.map(r=>r.map(([x,y])=>({x,y}))) });
const layer = (...rows) => ({ extent:2048, length:rows.length, feature:i=>rows[i] });
const square = (x,y,w) => [[x,y],[x+w,y],[x+w,y+w],[x,y+w],[x,y]];
const road = (props={}, y=80) => feature(2,{class:'primary',...props},[[0,y],[512,y]]);
const page = (layers,tx=0,ty=0,image) => bakePage(indexScenery({layers}),image,65536+tx,65536+ty,17);
const pixel = (p,x,y,c) => p.pixels[(y*256+x)*4+c];

test('opt in, mobile texture limit, altitude hysteresis and unwrapped date line',()=>{
  assert.equal(SCENERY_DETAIL.enabled,false);
  assert.equal(DETAIL_SURFACE,false);
  assert.equal(detailLayout({height:1796},3).width,1808);
  assert.equal(detailLayout({height:1796},8).height,2048);
  assert.equal(detailZoom(300,1.2),17);
  assert.equal(detailZoom(500,1,17),17);
  assert.equal(detailZoom(600,1,17),16);
  assert.equal(detailZoom(360,1,16),17);
  assert.equal(detailZoom(900,1.5),15);
  for(const n of [3,8]){
    const { cells }=detailWindow(WORLD_M/2,0,0,1,0,17,n);
    assert.equal(new Set(cells.map(c=>c.index)).size,n*n);
    assert.ok(cells.some(c=>c.x===0)&&cells.some(c=>c.x===131071));
    assert.ok(cells.every((c,i)=>!i||c.priority>=cells[i-1].priority));
    assert.ok(detailWindow(0,-WORLD_M/2,0,0,0,16,n).cells.every(c=>c.y>=0));
  }
});
test('scenery review respects an explicit relief pin and the reduced phone path',async()=>{
  const original=globalThis.window;
  try {
    globalThis.window={location:{search:'?flags=SCENERY_DETAIL'}};
    installUrlFlags();
    const review=await import('../lib/fly/world-clarity.js?desktop');
    assert.ok(review.sceneryDetail.enabled && review.FLIGHT_RELIEF_ON);
    globalThis.window.__flyFlightReliefOverride={enabled:false};
    assert.equal((await import('../lib/fly/world-clarity.js?disabled')).FLIGHT_RELIEF_ON,false);
    globalThis.window={location:{search:'?flags=SCENERY_DETAIL'},ontouchstart:null,matchMedia:()=>({matches:true})};
    installUrlFlags();
    assert.equal((await import('../lib/fly/world-clarity.js?phone')).FLIGHT_RELIEF_ON,false);
    assert.equal((await import('../lib/fly/world-detail.js?phone')).DETAIL_GRID,3);
  } finally { if(original===undefined)delete globalThis.window;else globalThis.window=original; }
});
test('real street widths, continuity, water, aeroway, elevated and underground exclusions',()=>{
  const layers={
    transportation:layer(road(),road({brunnel:'bridge'},111),road({brunnel:'tunnel'},133),
      road({layer:-1},157),road({class:'path'},186)),
    water:layer(feature(3,{},square(10,72,16))),
    aeroway:layer(feature(3,{},square(40,72,16))),
  };
  const p=page(layers), next=page(layers,1);
  assert.equal(p.roads,1);
  assert.equal(p.pixels.byteLength,262144);
  assert.ok(pixel(p,88,80,2)>240 && pixel(p,88,80,3)>12);
  assert.equal(pixel(p,88,90,2),0);
  for(const y of [111,133,157,186]) assert.equal(pixel(p,88,y,2),0);
  for(const x of [15,45]) assert.equal(pixel(p,x,80,2),0);
  assert.equal(pixel(p,255,80,2),pixel(next,0,80,2));
  assert.equal(pixel(page(layers,0,1),88,80,2),0);
});
test('ground-floor contact respects holes, cross-page padding and raised structures',()=>{
  const building=layer(feature(3,{},square(15,15,66),square(25,25,46)),
    feature(3,{},square(257,40,15)),feature(3,{render_min_height:4},square(112,42,22)));
  const p=page({building,transportation:layer(road({},48))});
  assert.equal(p.buildings,2);
  assert.equal(pixel(p,18,48,2),0);
  assert.ok(pixel(p,46,48,2)>0);
  assert.ok(pixel(p,14,45,1)>pixel(p,11,45,1));
  assert.equal(pixel(p,46,48,1),0);
  assert.ok(pixel(p,255,46,1)>0);
  assert.equal(pixel(p,122,46,1),0);
});
test('photographic band is neutral on a constant colour, including the border',()=>{
  const img=new Uint8Array(256*256*4).fill(175);
  const p=page({},0,0,img);
  assert.ok(p.photo);
  for(let i=0;i<p.pixels.length;i+=4)assert.equal(p.pixels[i],128);
  img.fill(255,256*128*4,256*129*4);
  const q=page({},0,0,img);
  assert.ok(pixel(q,40,128,0)>128 && pixel(q,40,129,0)<128);
  assert.equal(pixel(page({}),40,128,0),128);
});
test('siblings coalesce a vector decode, failed parents are retryable',async()=>{
  let calls=0;
  const bake=createPageBaker(async()=>{if(++calls===1) throw Error('offline'); return null;});
  await assert.rejects(bake(0,0,17),/offline/);
  const a=await Promise.all([bake(0,0,17),bake(1,0,17),bake(1,1,17)]);
  assert.equal(calls,2);
  assert.ok(a.every(result=>result.revision===DETAIL_REVISION && !result.photo));
});
test('old flights cannot publish after a warp, same slot reuse, hold or unmount',async()=>{
  const u={uDetailGrid:{value:new Vector4()},uDetailSlots:{value:new Vector4()},
    uDetailBorn:{value:new Float32Array(DETAIL_GRID**2)}};
  const api={detailPage:async()=>page({})}, src={getUrl:()=>''};
  let writes=0;
  const stream=new WorldDetailStream(api,async()=>null,()=>writes++,u);
  stream.select(0,0,0,1,0,17,0);
  const old=stream.load(stream.queue.shift(),src);
  stream.select(WORLD_M/4,0,0,1,0,17,.2);
  await old;
  assert.equal(stream.stats.stale,1);
  await Promise.all([stream.load(stream.queue.shift(),src),stream.load(stream.queue.shift(),src)]);
  stream.commit(.4);
  assert.equal(writes,1);
  assert.equal(stream.pending.length,1);
  stream.suspend();
  assert.equal(u.uDetailGrid.value.w,0);
  stream.select(0,0,0,1,0,16,.6);
  stream.commit(.7);
  assert.equal(writes,1);
  assert.ok(u.uDetailBorn.value.every(v=>v>1e6));
  const late=stream.load(stream.queue.shift(),src);
  stream.dispose(); await late;
  stream.commit(.8);
  assert.equal(writes,1);
  assert.equal(stream.active,0);
});
test('far cache preserves near map and refreshes on movement, age, rebase, light or resize',()=>{
  const light=()=>({position:new Vector3(),shadow:{map:{},autoUpdate:true,
    camera:{right:400,left:-400,near:1,far:8000},mapSize:{x:1024}}});
  const rig={lights:[light(),light()],lightDirection:new Vector3(0,-1,0)}, anchor={x:0,z:0};
  const [near,far]=rig.lights;
  const tick=t=>{scheduleWorldShadows(rig,anchor,t);const draw=far.shadow.needsUpdate;far.shadow.needsUpdate=false;return draw;};
  assert.ok(tick(1));assert.equal(tick(1.02),false);assert.ok(tick(1.067));
  assert.equal(near.shadow.autoUpdate,true);
  far.position.z+=12;assert.ok(tick(1.07));
  anchor.x=501;assert.ok(tick(1.08));
  rig.lightDirection.x=.08;assert.ok(tick(1.09));
  far.shadow.mapSize.x=512;assert.ok(tick(1.1));
  far.shadow.needsUpdate=true;assert.ok(tick(1.11));
  rig.shadowPaused=true;assert.equal(tick(2),false);
});
test('planar reflection reuse is bounded by time, pose, lens, resolution and origin',()=>{
  const camera=new PerspectiveCamera(60,1.6,1,9000);
  camera.position.y=320;
  const runtime={origin:{anchor:new Vector3()},warpEpoch:3};
  const snapshot=recordReflection(null,camera,runtime,768,512,11);
  const valid=()=>reuseReflection(snapshot,camera,runtime,768,512,11.02);
  camera.position.x=3;assert.ok(valid());
  assert.equal(reuseReflection(snapshot,camera,runtime,768,512,11.1),false);
  assert.equal(reuseReflection(snapshot,camera,runtime,384,256,11.02),false);
  camera.position.x=17;assert.equal(valid(),false);
  camera.position.x=0;camera.rotation.y=.09;assert.equal(valid(),false);
  camera.rotation.y=0;camera.fov=42;assert.equal(valid(),false);
  camera.fov=60;runtime.origin.anchor.x=100;assert.equal(valid(),false);
  runtime.origin.anchor.x=0;runtime.warpEpoch++;assert.equal(valid(),false);
});
test('sixteen reproducible stand silhouettes have a clear mip guard and lit crowns',()=>{
  const data=standPixels();
  assert.deepEqual(data,standPixels());
  const shapes=new Set();
  for(let j=0;j<16;j++){
    let count=0,hash=0;
    for(let y=0;y<64;y++)for(let x=0;x<64;x++){
      const k=(((j>>2)*64+y)*256+(j%4)*64+x)*4;
      if(x<2||x>61||y<2||y>61)assert.equal(data[k+3],0);
      if(data[k+3]){count++;assert.ok(data[k+2]>40);}
      hash=(Math.imul(31,hash)+data[k+3])|0;
    }
    assert.ok(count>1050&&count<3600);
    shapes.add(hash);
  }
  assert.equal(shapes.size,16);
});
