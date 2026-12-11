import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Texture, TextureLoader } from 'three';
import { installFlightCloudRelief } from '../lib/fly/flight-cloud-relief.js';
import { SCENERY_DEPTH } from '../lib/fly/fly-constants.js';
import { installUrlFlags } from '../lib/fly/fly-pins.js';
import { register } from 'node:module';
import { nearLandmarkBudget, selectMonumentDetails, MonumentDetailCache } from '../lib/fly/monument-detail.js';
import { surfaceWindowStart, WORLD_M } from '../lib/fly/world-detail.js';
import { packedEarthBand } from '../lib/fly/world-detail-material.js';
import { crownAtlas, crownVolume } from '../lib/fly/crown-volume.mjs';
import { applyDistrictLight } from '../lib/fly/district-light.js';
import { bakePage, indexScenery, createPageBaker } from '../lib/fly/world-detail-page.mjs';
import { roofProfile, emitDistrictRoof, dressDistrictRoof } from '../lib/fly/toy-world/worker/sat-buildings/district-roofs.mjs';

register('./_node-resolve.mjs',import.meta.url);
const { aerialClarityK, clarityKeep } = await import('../lib/fly/aerial-clarity.js');

const rect=(x,y,w,d)=>[[x,y],[x+w,y],[x+w,y+d],[x,y+d],[x,y]].map(([x,y])=>({x,y}));
const model=(outer=rect(18,20,36,17),holes=[])=>({polys:[{outer,holes}],h:19});
const style={family:1,region:'europe',seed:91,roofRise:1};
const profile=(item,limit)=>roofProfile(item,style,1,'FRA',4096,limit);
function geometry(p) {
  const mesh={vtx:0,pos:[],uv:[],idx:[]};
  const add=(x,z,y)=>{
    mesh.pos.push([x,y,z]);
    mesh.uv.push(.25,.25);
    return mesh.vtx++;
  };
  emitDistrictRoof(mesh,add,p,19,[.2,.3,.4],1);
  return {mesh,add};
}

test('single-load flag composes the first pass, explicit rollback and phone win',async()=>{
  assert.equal(SCENERY_DEPTH.enabled,false);
  const old=globalThis.window;
  try{
    globalThis.window={location:{search:'?flags=SCENERY_DEPTH'}};
    installUrlFlags();
    const desktop=await import('../lib/fly/world-clarity.js?district');
    assert.ok(desktop.sceneryDepth.roofscape && desktop.sceneryDetail.surface && desktop.FLIGHT_RELIEF_ON);
    assert.equal(desktop.sceneryDepth.colorContinuity,true);
    assert.equal(desktop.FLIGHT_CLARITY_ON,true);
    globalThis.window.__flyFlightClarityOverride={enabled:false};
    assert.equal((await import('../lib/fly/world-clarity.js?noFilter')).FLIGHT_CLARITY_ON,false);
    globalThis.window.__flySceneryDetailOverride={enabled:false};
    assert.equal((await import('../lib/fly/world-clarity.js?rollback')).sceneryDepth,null);
    globalThis.window={location:{search:'?flags=SCENERY_DEPTH'},ontouchstart:null,matchMedia:()=>({matches:true})};
    installUrlFlags();
    const phone=await import('../lib/fly/world-clarity.js?compact');
    assert.equal(phone.sceneryDepth,null);
    assert.equal(phone.sceneryDetail.enabled,true);
    assert.equal(phone.FLIGHT_CLARITY_ON,false);
  }finally{if(old===undefined)delete globalThis.window;else globalThis.window=old;}
});

test('resident surface bands keep their own footprint through street rolls and origin changes',()=>{
  for(const [i,z] of [11,12,14].entries()){
    const band=packedEarthBand(i,128,[0,0],1);
    assert.doesNotMatch(band,/uDetailGrid|viewMatrix|cameraPosition/);
    assert.match(band,/abs\(p-uSurfaceFocus\)/);
    const span=WORLD_M/2**z;
    for(const start of [-4,0,2**(z-1),2**z]){
      for(const offset of [-.500001,-.5,-.499999,0,.499999,.5,.500001]){
        const pos=(start+offset)*span-WORLD_M/2, west=surfaceWindowStart(pos,span);
        const centre=(pos+WORLD_M/2)/span-west;
        assert.ok(centre>=1.5-1e-9 && centre<=2.5+1e-9);
      }
    }
  }
});

test('a tier change holds the previous model until decoding completes and Low reserves just one',async()=>{
  const entry={detail:{medium:{},high:{}}};
  const list=[{name:'Tower',distanceM:1200,entry},{name:'Bridge',distanceM:1340,entry}];
  const held=new Map([['Bridge','high']]);
  assert.equal(selectMonumentDetails(list,held,'low').size,0);
  assert.equal(nearLandmarkBudget(list,new Map())[0].name,'Tower');
  const budget=nearLandmarkBudget(list,held);
  assert.deepEqual([...selectMonumentDetails(budget,held,'medium')],[['Bridge','medium']]);
  assert.equal(nearLandmarkBudget([{...list[1],distanceM:4100}],held).length,0);
  const freed=[], cache=new MonumentDetailCache((_,level)=>({dispose:()=>freed.push(level)}));
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  cache.request(budget,'high');
  await settle();
  cache.request(budget,'medium');
  assert.equal(cache.drawable('Bridge','medium',false),null);
  assert.equal(cache.drawable('Bridge','medium',true).level,'high');
  assert.equal(cache.drawable('Bridge',null,true),null);
  await settle();
  assert.deepEqual(freed,['high']);
  assert.equal(cache.drawable('Bridge','medium',true).level,'medium');
  cache.request(budget,'high');
  assert.equal(cache.drawable('Bridge','high',true).level,'medium');
  await settle();
  cache.dispose();
  assert.deepEqual(freed,['high','medium','high']);
});

test('clear low flight shares its haze budget without clearing fog, night or the horizon',()=>{
  const day={day:1,overcast:0,fog:0};
  const k=env=>aerialClarityK(360,env,true,true);
  assert.equal(aerialClarityK(360,day,true,false),0);
  assert.ok(k(day)>0 && k(day)<aerialClarityK(2800,day,true,true));
  for(const variant of [{fog:1},{overcast:1},{day:0}])assert.equal(k({...day,...variant}),0);
  assert.equal(clarityKeep(k(day),50),1);
});

test('both ring orders preserve ridge, roof area, UV scale and triangle winding',()=>{
  const outer=rect(18,20,36,17);
  for(const ring of [outer,[...outer].reverse()]){
    const p=profile(model(ring));
    assert.equal(p.cost,8);
    const {mesh,add}=geometry(p);
    assert.ok(mesh.uv.every(Number.isFinite));
    assert.equal(Math.max(...mesh.pos.map(v=>v[1])),19);
    assert.ok(Math.min(...mesh.pos.map(v=>v[1]))>=15);
    let total=0;
    for(let i=0;i<mesh.idx.length;i+=3){
      const [a,b,c]=mesh.idx.slice(i,i+3).map(k=>mesh.pos[k]);
      const ny=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
      assert.ok(ny>0,'upward surface');
      total+=ny/2;
    }
    assert.ok(Math.abs(total-36*17)<.0001);
    const start=mesh.idx.length,n=dressDistrictRoof(mesh,add,p,19,1,19);
    assert.equal(n,18);
    assert.equal((mesh.idx.length-start)/3,n);
    assert.ok(mesh.pos.every(([x,y,z])=>x>=18&&x<=54&&z>=20&&z<=37&&y<=19));
  }
});
test('offset keeps a courtyard open, refuses collapsed returns, seams and unsupported cases',()=>{
  const p=profile(model(rect(10,10,45,36),[rect(24,23,8,7)]));
  assert.ok(p);
  const {mesh}=geometry(p);
  let area=0;
  for(let i=0;i<mesh.idx.length;i+=3){
    const [a,b,c]=mesh.idx.slice(i,i+3).map(k=>mesh.pos[k]);
    const y=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
    assert.ok(y>0);
    area+=y/2;
  }
  assert.ok(Math.abs(area-(45*36-8*7))<.001);
  assert.equal(profile(model(rect(10,10,45,36),[rect(10.1,12,8,7)])),null);
  assert.equal(profile(model(rect(0,20,36,17))),null);
  assert.equal(profile({...model(),elevated:true}),null);
  assert.equal(profile(model(),5),null);
  assert.equal(profile(model(rect(10,10,50,1.1))),null);
});
test('front and overhead foliage share 34 triangles and reproducible filtered masks',()=>{
  const g=crownVolume(230);
  assert.equal(g.index.count,34*3);
  assert.equal(g.attributes.aCanopyPhase.count,230);
  for(const v of g.attributes.normal.array)assert.ok(Number.isFinite(v));
  const a=crownAtlas(),b=crownAtlas();
  assert.deepEqual(a.texture.image.data,b.texture.image.data);
  assert.ok(a.coverageRatio>.2&&a.coverageRatio<.95);
  const {data,width}=a.texture.image;
  for(let i=0;i<data.length;i+=4){
    assert.ok(data[i]<=data[i+1]);
    if((i/4)%width>=width/2)assert.equal(data[i],255);
  }
  g.dispose();a.texture.dispose();b.texture.dispose();
});
test('walkways, surface rail, exclusions and page-cache separation',async()=>{
  const features=[
    {class:'path',subclass:'footway'}, {class:'rail',subclass:'rail'},
    {class:'rail',subclass:'subway'},{class:'path',subclass:'steps',layer:1},
    {class:'path',subclass:'path',brunnel:'tunnel'}, {class:'primary'},
  ];
  const vt={layers:{transportation:{extent:2048,length:features.length,feature:i=>({
    type:2,properties:features[i],loadGeometry:()=>[[{x:0,y:30+i*32},{x:256,y:30+i*32}]]
  })}}};
  const page=bakePage(indexScenery(vt,true),null,65536,65536,17);
  const cover=y=>page.pixels[4*(y*256+90)+2];
  assert.equal(page.roads,3);
  assert.ok(cover(30)>0&&cover(62)>0&&cover(190)>225);
  for(const y of [94,126,158])assert.equal(cover(y),0);
  const read=createPageBaker(async()=>vt);
  assert.equal((await read(65536,65536,17,null,false)).roads,1);
  assert.equal((await read(65536,65536,17,null,true)).roads,3);
});
test('elevation shader refuses missing or duplicate material hooks',()=>{
  const s={fragmentShader:'void main() {\n#include <opaque_fragment>\n}'};
  applyDistrictLight(s);
  assert.match(s.fragmentShader,/vec2 distances=/);
  const far={fragmentShader:'void main() {\n#include <opaque_fragment>\n}'};
  applyDistrictLight(far,true);
  assert.match(far.fragmentShader,/float stripe=/);
  assert.doesNotMatch(far.fragmentShader,/vec2 distances=|textureCubeUV/);
  assert.ok(s.fragmentShader.indexOf('dFdx(vFacadeMetres)')<s.fragmentShader.indexOf('vec2 distances='));
  assert.throws(()=>applyDistrictLight({fragmentShader:'void main() {}'}));
  assert.throws(()=>applyDistrictLight({fragmentShader:'void main() {\n#include <opaque_fragment>\n#include <opaque_fragment>\n}'}));
});

test('surface air follows daylight, altitude and weather without changing the control shader',t=>{
  t.mock.method(TextureLoader.prototype,'load',(_url,ready)=>{
    const texture=new Texture();
    ready(texture);
    return texture;
  });
  for(const enabled of [false,true]){
    const setup={uniforms:{},composite:{fragmentShader:`void main(){
  scene=cinemaSky(skyRay)*uR25Exposure;
  vec3 p=metric(eye+ray*dist);
  float casterVisibility=cloudShadowVisibility(projected,metric(eye),rangeM);
}`},march:{fragmentShader:'void main(){float d=densityAt(p,footprint);if(d<.002)continue;}'}};
    const stats={};
    const pass=installFlightCloudRelief(setup,stats,enabled);
    const src=setup.composite.fragmentShader;
    assert.equal(src.split('vec3 airPath=').length,enabled?2:1);
    assert.equal(src.includes('float sunward='),enabled);
    const clear={cameraHeight:140,state:{cloudBase:1250,cloudThickness:600,overcast:0},
      sun:.82,wx:{presenceFrac:1,fogT:0},worldX:10000,worldZ:10000,dt:1};
    pass.update(clear);
    assert.equal(stats.reliefDaylight,1);
    for(const change of [{sun:-.2},{cameraHeight:4200},{wx:{fogT:1}},{state:{...clear.state,overcast:1}}]){
      pass.update({...clear,...change});
      assert.equal(stats.reliefDaylight,0);
    }
    pass.dispose();
  }
});
