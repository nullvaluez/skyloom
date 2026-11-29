import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import fixture from './r24-b-fixture.js';
registerHooks({resolve(s,c,n){
  if(s==='comlink')return{url:'data:text/javascript,export const expose=api=>globalThis.__livingWorker=api;export const transfer=value=>value;',shortCircuit:true};
  if(s.startsWith('@/'))s=new URL('../'+s.slice(2),import.meta.url).href;
  if(s.startsWith('.')||s.startsWith('file:')){const u=new URL(s,c.parentURL);if(fs.existsSync(fileURLToPath(u)+'.js'))return n(u.href+'.js',c);}
  return n(s,c);
}});
const {LIVE_AIRCRAFT,resolveLiveAircraft,liveGearDown}=await import('../lib/fly/live-aircraft.js');
const {buildLiveAirframe}=await import('../lib/fly/live-aircraft-geometry.js');
// World Pass ships on since 2026-11-17 (WORLD_GROUND replaces the living
// forest at desktop High/Ultra); this gate certifies the old world, so it
// latches the reader on the five -WORLD_ flags first (FLY_WORLD_PASS.md).
await (await import('./_world-pass-off.mjs')).latchWorldPassOff();
const {buildForestCluster,LivingForest}=await import('../lib/fly/living-forest.js');
const {deriveWorldContent}=await import('../lib/fly/world-content.js');
const {architectureRegion}=await import('../lib/fly/living-regions.js');
const {inferBuildingStyle}=await import('../lib/fly/building-profiles.js');
const {localRingReadiness,worldReadiness}=await import('../lib/fly/world-readiness.js');const {noDataCountsReady}=await import('../lib/fly/load-guard.js');
const {steppedBuildingLevels,emitSteppedBuilding}=await import('../lib/fly/living-architecture.js');
const {buildRoadsideInfill}=await import('../lib/fly/settlement-infill.js');
const {buildSceneryClearance,buildEarthSurfaceMask}=await import('../lib/fly/earth-surface-mask.js');
const {buildAirportSurfaces}=await import('../lib/fly/airport-surfaces.js');
const {LivingAirports}=await import('../lib/fly/living-airports.js');
const {DetailedTraffic}=await import('../lib/fly/detailed-traffic.js');
const {GroundSupportView}=await import('../lib/fly/ground-support-view.js');
const {PerspectiveCamera}=await import('three');
const {Tile}=await import('../lib/fly/vendor/three-tile/index.js');
const {TerrainEngine}=await import('../lib/fly/terrain-engine.js');
const {SEAT}=await import('../lib/fly/observation-config.js');
const {livingSkyPalette}=await import('../lib/fly/living-sky.js');
const {immersiveLighting}=await import('../lib/fly/immersive.js');
const {livingAirProfile,livingAirTransmission}=await import('../lib/fly/living-atmosphere.js');
const {VectorTile}=await import('@mapbox/vector-tile');const {PbfReader}=await import('pbf');
const decode=layers=>new VectorTile(new PbfReader(fixture.encodeTile(layers)));
let checks=0;const check=(name,fn)=>{fn();checks++;console.log(`PASS ${name}`);};
check('atmospheric depth protects the foreground and separates distant terrain across weather and latitude',()=>{
  const clear=livingAirProfile(),fog=livingAirProfile({fogT:1});
  assert.equal(livingAirTransmission(250,100,0,clear),1,'Nearby detail remains clear');
  const near=livingAirTransmission(1000,100,0,clear),far=livingAirTransmission(6000,100,0,clear);
  assert.ok(near>.9&&far<.55,'The landscape has real distance separation');
  assert.ok(livingAirTransmission(6000,2000,2000,clear)>far,'High terrain emerges from the denser low air');
  assert.ok(livingAirTransmission(6000,100,0,fog)<far,'Reported fog thickens the same depth law');
  for(const latitude of [0,40,60,85]){
    const profile=livingAirProfile({},latitude),mapDistance=6000*profile.metricScale;
    assert.ok(Math.abs(livingAirTransmission(mapDistance/profile.metricScale,100,0,profile)-far)<1e-12);
    assert.ok(Number.isFinite(profile.metricScale));
  }
});
check('sky and surface light respond continuously to the same weather without changing night illumination',()=>{
  const sun={sinEl:.7},clearLight=immersiveLighting(sun,{overcastT:0}),cloudLight=immersiveLighting(sun,{overcastT:1});
  const clear=livingSkyPalette(clearLight),cloud=livingSkyPalette(cloudLight);
  const chroma=color=>Math.max(...color)-Math.min(...color);
  assert.ok(cloudLight.sun<clearLight.sun*.25,'Overcast loses the directional key');
  assert.ok(chroma(cloud.zenith)<chroma(clear.zenith)*.3,'Its background must also lose the clear blue sky');
  assert.equal(cloud.sunVisibility,0,'A solid overcast does not expose the solar disc');
  assert.equal(livingSkyPalette(clearLight,{fogT:1}).sunVisibility,0);
  let previous=clear;
  for(let i=0;i<=100;i++){
    const sky=livingSkyPalette(immersiveLighting(sun,{overcastT:i/100}));
    for(const name of ['horizon','zenith'])for(let c=0;c<3;c++){
      assert.ok(Number.isFinite(sky[name][c])&&sky[name][c]>=0&&sky[name][c]<=1);
      assert.ok(Math.abs(sky[name][c]-previous[name][c])<.01,'Weather reports cannot switch sky buckets');
    }
    previous=sky;
  }
  const night=immersiveLighting({sinEl:-.4});
  assert.equal(night.day,0);assert.equal(night.sun,.09);assert.equal(night.fill,.10);assert.equal(night.environment,.14);
});
check('arrival terrain refinement is local, bounded in zoom, wraps longitude and retires cleanly',()=>{
  const world=40075016.68557849,span=world/2**14,root={flyArrivalGround:{x:span/2,z:span/2,radius:1000,zoom:15}};
  const tile={_root:root,x:8192,y:8192,z:14};
  assert.equal(Tile.prototype._arrivalGroundRequired.call(tile),true);
  assert.equal(Tile.prototype._arrivalGroundRequired.call({...tile,x:8100}),false);
  assert.equal(Tile.prototype._arrivalGroundRequired.call({...tile,z:15,x:16384,y:16384}),false);
  root.flyArrivalGround.x=world/2-1;
  assert.equal(Tile.prototype._arrivalGroundRequired.call({...tile,x:0}),true);
  root.flyArrivalGround=null;assert.equal(Tile.prototype._arrivalGroundRequired.call(tile),false);
});
check('a waiting Sydney lounge requests its existing ground-validation level and releases it after placement',()=>{
  const previous = globalThis.window;
  const site = {x:16828064.09,z:4020476.89};
  const watch = {active:true,validated:false,seatPending:false,site,frame:{k:1.2}};
  const rootTile = {};
  const engine = {map:{rootTile,maxLevel:18,update(){}},_style:'satellite',_pace:{enabled:false},_tick(){},
    _runtime:{airportWatch:watch,worldLoading:false,flight:{pos:{x:0,z:0},latDeg:0}}};
  try {
    globalThis.window = {...previous,__flyLoungeSmoothOverride:{enabled:false}};
    TerrainEngine.prototype._installUpdateHook.call(engine);
    const tick = () => { engine.map.update({}); return rootTile.flyArrivalGround; };
    assert.equal(tick(),null);
    window.__flyLoungeSmoothOverride = {enabled:true};
    assert.deepEqual(tick(),{...site,radius:64*watch.frame.k,zoom:SEAT.groundMinZoom});
    const world = 40075016.68557849;
    for (const zoom of [11,12]) {
      const span = world/2**zoom;
      const tile = {_root:rootTile,z:zoom,x:Math.floor((site.x+world/2)/span),y:Math.floor((site.z+world/2)/span)};
      assert.equal(Tile.prototype._arrivalGroundRequired.call(tile),zoom<SEAT.groundMinZoom);
      assert.equal(Tile.prototype._arrivalGroundRequired.call({...tile,x:tile.x+2}),false);
    }
    watch.seatPending = true; assert.equal(tick(),null);
    watch.seatPending = false; watch.validated = true; assert.equal(tick(),null);
    watch.validated = false; watch.active = false; assert.equal(tick(),null);
    engine._runtime.worldLoading = true;
    assert.equal(tick().x,0); assert.equal(tick().zoom,15);
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});
check('arrival support waits for visible terrain with normal and reversed depth, including rebases',()=>{
  for(const reversed of [false,true]){
    const camera=new PerspectiveCamera(60,16/9,.1,600000);camera._reversedDepth=reversed;camera.updateProjectionMatrix();
    camera.position.set(0,300,0);camera.lookAt(0,0,-1000);camera.updateMatrixWorld();
    const anchor={x:-9138624,z:-5039936},view=new GroundSupportView();view.update({camera,origin:{anchor}});
    assert.equal(view.visible(anchor.x,anchor.z-600,0,80),true);
    assert.equal(view.visible(anchor.x,anchor.z+600,0,80),false,'Unrefined terrain behind camera must not deadlock entry');
    assert.equal(view.visible(anchor.x,anchor.z-600,-200,80),true);
    const point={x:anchor.x,z:anchor.z-600};anchor.x+=1200;anchor.z-=2400;camera.position.x-=1200;camera.position.z+=2400;camera.updateMatrixWorld();view.update({camera,origin:{anchor}});
    assert.equal(view.visible(point.x,point.z,0,80),true);
  }
});
check('type-code resolver differentiates narrowbody, widebody, regional and prop families',()=>{
  assert.notEqual(resolveLiveAircraft({t:'A320'},0),resolveLiveAircraft({t:'B738'},0));
  assert.notEqual(resolveLiveAircraft({t:'CRJ9'},1),resolveLiveAircraft({t:'E190'},0));
  assert.notEqual(resolveLiveAircraft({t:'AT76'},2),resolveLiveAircraft({t:'DH8D'},2));
  assert.equal(resolveLiveAircraft({t:'ZZZZ'},8),null);assert.equal(resolveLiveAircraft({},3),15);
  assert.equal(liveGearDown({flags:1}),true);assert.equal(liveGearDown({flags:0}),false);
});
check('all 29 family models have finite geometry at three detail levels, lens zones and a cheaper matching distant model',()=>{
  // FLEET & SKY (FLY_OBSERVATION_LOUNGE.md): one geometry per family and LOD;
  // gear, flaps and props are parts of it (aFleetPart), lights are GlowPoints
  // over the LENS zones (lib/fly/aircraft-lights.js). Budgets per LOD live in
  // scripts/verify-fleet-airframes.mjs.
  assert.equal(LIVE_AIRCRAFT.length,29);
  const signatures=new Set();
  for(const f of LIVE_AIRCRAFT){const m=buildLiveAirframe(f),g=m.hull;
    for(const attr of Object.values(g.attributes))for(const n of attr.array)assert.ok(Number.isFinite(n),f.id);
    assert.equal(g.attributes.aFleetUv.count,g.attributes.position.count);assert.equal(g.attributes.aFleetPart.count,g.attributes.position.count);
    assert.ok(m.triangles<=40000,f.id);
    const far=buildLiveAirframe(f,'far');assert.ok(far.triangles<=m.triangles);
    const zones=new Set();const part=g.attributes.aFleetPart.array;for(let i=0;i<part.length;i+=4)zones.add(part[i]);
    assert.ok(zones.has(10)&&zones.has(11),'Navigation lenses (red/green) are part of the airframe');
    g.computeBoundingBox();
    assert.ok(Math.abs(g.boundingBox.max.x-g.boundingBox.min.x-f.span)<f.span*.18||f.helicopter,'Span remains type specific');
    far.hull.dispose();
    const p=g.attributes.position.array;signatures.add(`${p.length}:${Array.from(p.subarray(0,90)).join(',')}`);
    assert.ok(m.groundOffset>0);g.dispose();
  }
  assert.equal(signatures.size,29);
});
check('forest occupancy preserves exclusion holes and is deterministic',()=>{
  const mask=()=>({size:128,classes:new Uint8Array(128*128).fill(2),exclusion:new Uint8Array(128*128)});
  const a=mask();for(let y=0;y<128;y++)a.exclusion[y*128+64]=255;
  const result=deriveWorldContent({layers:{}},a);assert.ok(result.forest.length>0);
  for(let i=0;i<result.forest.length;i+=3){const x=result.forest[i]*128,w=result.forest[i+2]*128;assert.ok(!(x-w/2<=64&&x+w/2>64));}
  assert.deepEqual(result.forest,deriveWorldContent({layers:{}},a).forest);
  const bare=mask();bare.classes.fill(5);assert.equal(deriveWorldContent({layers:{}},bare).forest.length,0);
});
check('forest cluster geometry is finite and under 400 triangles',()=>{
  for(const detail of [true,false]){
    const g=buildForestCluster(detail);assert.ok(g.index.count/3<=400);
    for(const n of g.attributes.normal.array)assert.ok(Number.isFinite(n));
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++)assert.ok(Math.hypot(p.getX(i),p.getZ(i))+.025<.5,'Rotated and jittered crowns remain inside known forest');
    assert.equal(g.attributes.uv.count,p.count);assert.equal(g.attributes.aForestLeaf.count,p.count);
    assert.ok(g.attributes.aForestLeaf.array.some(v=>v===1));if(detail)assert.ok(g.attributes.aForestLeaf.array.some(v=>v===0));g.dispose();
  }
});
check('forest render subdivisions preserve every source stand and absolute position through rebases',()=>{
  const span=40075016.68557849/16384,points=Float32Array.from([.125,.125,.03,.625,.125,.03,.125,.625,.03,.625,.625,.03]);
  const surface={bands:[null,null,{span,slots:[{key:'14/8192/8192',state:'ready',mask:{forest:points}}]}],stats:{commits:1}};
  const rt={flight:{latDeg:0,pos:{x:0,y:100,z:0},groundElev:0},origin:{anchor:{x:0,z:0}},engine:{getGroundAt:()=>({elev:12,tileZ:16})}};
  const layer=new LivingForest();for(let i=0;i<8;i++)layer.update(surface,rt,i/60);
  const coordinates=()=>[...layer.tiles.values()].flatMap(t=>t.rows.map(r=>[r.x,r.z])).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const expected=Array.from({length:4},(_,i)=>[points[i*3]*span,points[i*3+1]*span]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  assert.deepEqual(coordinates(),expected);assert.equal(layer.stats.patches,4);
  rt.origin.anchor={x:5000,z:-5000};layer.update(surface,rt,1);assert.deepEqual(coordinates(),expected);layer.dispose();
});
check('forest birth and repair never upload singular normal transforms',()=>{
  const layer=new LivingForest();let matrix;
  const tile={x:0,z:0,mesh:{setMatrixAt:(_i,m)=>{matrix=m.clone();},
    instanceMatrix:{addUpdateRange(){}},setColorAt(){},instanceColor:{addUpdateRange(){}}}};
  const row={x:10,z:20,width:30,height:24,ground:100,seed:.4};
  for(const fade of [0,Number.EPSILON,.0001,.1,.5,1]){
    layer._place(tile,0,row,1,fade);
    assert.ok(matrix.determinant()>0,`Birth fraction ${fade} must remain invertible`);
    // Match defaultnormal_vertex: divide each normal component by the squared
    // length of the instance matrix column, then multiply by that matrix.
    const e=matrix.elements;
    for(const geometry of [layer.geometry,layer.farGeometry]){
      const n=geometry.attributes.normal;
      for(const index of new Set(geometry.index.array)){
        const v=[n.getX(index),n.getY(index),n.getZ(index)].map((v,c)=>v/(e[c*4]**2+e[c*4+1]**2+e[c*4+2]**2));
        const transformed=[0,1,2].map(r=>e[r]*v[0]+e[4+r]*v[1]+e[8+r]*v[2]);
        assert.ok(transformed.every(Number.isFinite));assert.ok(Math.hypot(...transformed)>0);
      }
    }
    if(fade===0)assert.ok(row.ground-.8+matrix.elements[5]<row.ground,'Birth remains underground');
    if(fade===1)assert.equal(matrix.elements[5],row.height,'Mature forest is unchanged');
  }
  layer.dispose();
});
check('regional context follows country geography and source tags remain authoritative',()=>{
  assert.equal(architectureRegion(35.68,139.76).style,'east-asia');assert.equal(architectureRegion(-8.65,115.22).style,'tropical-asia');
  assert.equal(architectureRegion(40.14,-83.08).country,'USA');assert.equal(architectureRegion(-37.68,144.58).style,'oceania');
  const ohio=inferBuildingStyle({id:9,height:8,region:'temperate'}),bali=inferBuildingStyle({id:9,height:8,region:'tropical-asia'});
  assert.notDeepEqual(ohio.roofs,bali.roofs);assert.equal(inferBuildingStyle({tags:'airport terminal',region:'east-asia'}).family,7);
  assert.equal(inferBuildingStyle({tags:'rowhouse',region:'east-asia'}).family,6);
});
check('stepped massing preserves source envelope and rejects concave courtyards',()=>{
  const p={outer:[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}],holes:[]};
  const levels=steppedBuildingLevels(p,96,{family:3,seed:4,floor:4});assert.equal(levels.at(-1).top,96);
  const vertices=[],mesh={idx:[]},vertex=(x,z,y)=>{vertices.push([x,y,z]);return vertices.length-1;};
  emitSteppedBuilding(mesh,vertex,p,levels,-2,[.2,.2,.2],[.4,.4,.4],[.3,.3,.3],1,26.4,27.2);
  for(const [x,y,z]of vertices){assert.ok(x>=0&&x<=100&&z>=0&&z<=100);assert.ok(y>=-2&&y<=96);}
  assert.ok(vertices.some(([x,y])=>y===96&&x>0&&x<100));
  assert.equal(steppedBuildingLevels({...p,holes:[p.outer]},96,{family:3,seed:4,floor:4}),null);
});
check('readiness covers missing neighbouring tiles and rejects provider failure as empty land',()=>{
  const chunks=new Map(),flight={latDeg:0,pos:{x:0,z:0,y:300}};
  for(const x of [8191,8192])for(const y of [8191,8192])chunks.set(`14/${x}/${y}`,{state:'empty',reason:'zero'});
  assert.equal(localRingReadiness({chunks},flight).ready,true);
  // SHIP PASS RL-1: TRUE EARTH LOAD_GUARD (noDataReady) made a provider-EMPTY
  // tile ('no-data') final, so it counts as ready when the guard says so; a
  // provider FAILURE (state 'error') must still hold the reveal.
  chunks.get('14/8192/8192').reason='no-data';assert.equal(localRingReadiness({chunks},flight).ready,noDataCountsReady());
  chunks.set('14/8192/8192',{state:'error'});assert.equal(localRingReadiness({chunks},flight).ready,false);assert.equal(localRingReadiness({chunks},flight).unavailable,1);
  chunks.delete('14/8192/8192');assert.equal(localRingReadiness({chunks},flight).total,4);assert.equal(localRingReadiness({chunks},flight).ready,false);
  const missing=worldReadiness({flight});assert.equal(missing.ready,false);assert.ok(missing.missing.includes('surfaces'));assert.ok(missing.missing.includes('fleet'));
});
const roadLayer={extent:4096,features:[{id:31,type:2,props:{class:'minor'},rings:[[{x:0,y:2048},{x:4096,y:2048}]]}]};
check('infill requires settlement and roads, and never fills an airfield or unclassified desert',()=>{
  const vt=decode({transportation:roadLayer}),cover=new Uint8Array(65536).fill(50);
  const a=buildRoadsideInfill(vt,cover,2446);assert.ok(a.length>20);assert.deepEqual(a,buildRoadsideInfill(vt,cover,2446));
  const shared=buildSceneryClearance(vt),rendered=buildEarthSurfaceMask(vt);
  assert.deepEqual(shared.classes,rendered.classes);assert.deepEqual(shared.exclusion,rendered.exclusion);
  assert.deepEqual(a,buildRoadsideInfill(vt,cover,2446,384,shared));
  const highway=decode({transportation:{...roadLayer,features:[{...roadLayer.features[0],props:{class:'motorway'}}]}});
  Object.defineProperty(highway.layers,'building',{get(){throw Error('unexpected clearance rasterization');}});
  assert.deepEqual(buildRoadsideInfill(highway,cover,2446),[]);
  assert.equal(buildRoadsideInfill(vt,null,2446).length,0);
  assert.equal(buildRoadsideInfill(decode({}),cover,2446).length,0);
  const airport=decode({transportation:roadLayer,aeroway:{features:[{type:3,props:{class:'apron'},rings:[fixture.rect(0,0,4096,4096,false)]}]}});
  assert.equal(buildRoadsideInfill(airport,cover,2446).length,0);
  cover.fill(80);assert.equal(buildRoadsideInfill(vt,cover,2446).length,0);
});
check('mapped pavement has physical metre UVs, deterministic widths and no zero-area faces',()=>{
  const vt=decode({aeroway:{features:[{type:2,props:{class:'runway',width:50},rings:[[{x:100,y:2048},{x:3996,y:2048}]]}]} });
  const p=buildAirportSurfaces(vt,2446,1);assert.equal(p.evidence.mappedWidths,1);assert.ok(p.pos.length>0);
  assert.equal(Math.max(...p.uv.filter((_,i)=>i%2===0)),25);
  for(let i=0;i<p.pos.length;i+=9){const a=p.pos.subarray(i,i+3),b=p.pos.subarray(i+3,i+6),c=p.pos.subarray(i+6,i+9);assert.ok(Math.abs((b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]))>0);}
});
check('pavement can reveal supported triangles without drawing missing terrain at sea level',()=>{
  const p=buildAirportSurfaces(decode({aeroway:{features:[{type:2,props:{class:'taxiway'},rings:[[{x:0,y:0},{x:200,y:0}]]}]}}),2446,1);
  const surface={bands:[null,null,{span:2446,slots:[{key:'14/8192/8192',state:'ready',mask:{airport:p}}]}],stats:{commits:1}};
  const rt={flight:{latDeg:0,pos:{x:0,z:0}},engine:{getGroundAt:()=>null}};const layer=new LivingAirports();layer.update(surface,rt);assert.equal(layer.stats.draws,0);
  rt.engine.getGroundAt=()=>({elev:-12,tileZ:16});for(let i=0;i<15;i++)layer.update(surface,rt);assert.equal(layer.stats.draws,1);
  for(const t of layer.tiles.values()){
    const geometry=t.mesh.geometry;assert.ok(geometry.attributes.position.array.filter((_,i)=>i%3===1).every(y=>y<0));
    assert.ok(t.supports.length<geometry.attributes.position.count,'Shared triangle edges reuse a terrain query');
    assert.equal(t.indices,geometry.attributes.position.count,'All supported triangles are emitted exactly once');
    assert.ok(geometry.attributes.position.updateRanges.length>0,'Drape uploads identify only changed values');
  }
  layer.dispose();
});
const {airportById,airportPoint,airportFrame}=await import('../lib/fly/operations-airports.js');
check('curated airports suppress duplicate mapped pavement and forest in the surface worker',()=>{
  const airport=airportById('KOSU'),centre=airportPoint(airport,400),span=2000,k=airportFrame(airport).k;
  const frame={tileSpan:span,mercX0:centre.x-span/2,mercYTop:-centre.z+span/2,cx:centre.x,cz:centre.z};
  const point=along=>{const p=airportPoint(airport,along);return {x:Math.round((p.x-frame.mercX0)/span*4096),y:Math.round((p.z+frame.mercYTop)/span*4096)};};
  const vt=decode({aeroway:{features:[{type:2,props:{class:'runway',width:30},rings:[[point(100),point(700)]]}]}});
  assert.ok(buildAirportSurfaces(vt,span,k).pos.length>0);
  assert.equal(buildAirportSurfaces(vt,span,k,frame).pos.length,0,'Mapped runway cannot render over the authored runway');
  const makeMask=()=>({size:64,classes:new Uint8Array(4096).fill(2),exclusion:new Uint8Array(4096)});
  const without=deriveWorldContent({layers:{}},makeMask(),span,k),withAirport=deriveWorldContent({layers:{}},makeMask(),span,k,frame);
  const area=forest=>{let total=0;for(let i=2;i<forest.length;i+=3)total+=forest[i]**2;return total;};
  assert.ok(area(withAirport.forest)<area(without.forest),'Authored corridors clear forest even without provider aeroway data');
  assert.ok(withAirport.forest.length>0,'Unrelated forest remains');
});
check('typed live rendering preserves fixes, hysteresis and true height during a rebase',()=>{
  const renderer=new DetailedTraffic();while(!renderer.prepare()){}
  const item={hex:'abc123',meta:{t:'A320'},archetype:0,opacity:1,distM:700,flags:1,rx:1000,rz:2000,ryd:82,scaleK:1.3,yaw:0,bank:0,fix1:{vE:0,vN:0,vUp:0}};
  const before=JSON.stringify(item.fix1),flight={pos:{x:1000,z:2000}},origin={anchor:{x:1000,z:2000}};
  renderer.update([item],flight,origin,'high',null,true,0);assert.equal(item.livingDetailed,true);assert.equal(renderer.stats.near,1);
  item.distM=1000;renderer.update([item],flight,origin,'high',null,true,1);assert.equal(renderer.stats.near,1);
  item.distM=1300;renderer.update([item],flight,origin,'high',null,true,2);assert.equal(renderer.stats.near,0);assert.equal(renderer.stats.displayed,1);
  assert.equal(JSON.stringify(item.fix1),before);assert.ok(renderer.stats.geometryBytes<32*1024*1024);renderer.dispose();
});
// Real production worker, synthetic data: deliberately > the former 500-body cap.
const buildings={features:Array.from({length:625},(_,i)=>({id:i+1,type:3,props:{render_height:9},rings:[fixture.rect(40+(i%25)*150,40+Math.floor(i/25)*150,30,30,false)]}))};
const restore=fixture.installFetchStub(()=>fixture.encodeTile({building:buildings}));
try{
  await import('../lib/fly/toy-world/vector-tile.worker.js');
  const result=await globalThis.__livingWorker.buildTile(14,7000,7000,'sat-buildings',{visuals:true});
  check('actual worker retains every mapped body after the detailed-building budget fills',()=>{assert.equal(result.v,27);assert.equal(result.satBuilding.meta.kept,625);assert.ok(result.satBuilding.meta.provenance.detailedBodies<625);assert.ok(result.satBuilding.meta.provenance.reliefBodies<=160);assert.ok(result.satBuilding.meta.provenance.detailedBodies>result.satBuilding.meta.provenance.reliefBodies,'Roof variety survives the smaller facade-relief budget');assert.ok(result.satBuilding.pos.length<625*400*3);});
}finally{restore();}
console.log(`Living Earth: ${checks} checks passed`);
