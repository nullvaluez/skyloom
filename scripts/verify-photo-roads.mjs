// Real worker and material factory. Ordinary pavement, a separately tagged
// bridge and runway carry three different, independently verified meanings.
import {register} from 'node:module';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
register('./_node-resolve.mjs',import.meta.url);
const arm=process.argv.find(s=>s.startsWith('--arm='))?.slice(6);
if(arm){
 const active=arm==='alone'||arm==='full',flags=['PHOTO_SURFACES','PHOTO_LIGHT','PHOTO_CLOUDS','BAY_SURFACES','BAY_LIGHT','BAY_CLOUDS'];
 globalThis.window={location:{search:'?flags='+flags.map(k=>((arm==='full'||arm==='classic'||(k==='PHOTO_SURFACES'&&arm==='alone'))?'':'-')+k).join(',')},matchMedia:()=>({matches:false})};
 (await import('../lib/fly/fly-pins.js')).installUrlFlags();
 const {useFlyStore}=await import('../stores/fly-store.js');useFlyStore.setState({mapStyle:'satellite',visuals:arm==='classic'?'classic':'enhanced',qualityPreset:'high',qualityTier:'high'});
 const {SatRoadEngine}=await import('../lib/fly/toy-world/sat-road-engine.js'),{ShaderLib,UniformsUtils}=await import('three');
 const e=new SatRoadEngine({groundAt:()=>null});assert.equal(e.photoGroundRoads,active);
 const s={uniforms:UniformsUtils.clone(ShaderLib.basic.uniforms),fragmentShader:ShaderLib.basic.fragmentShader,vertexShader:ShaderLib.basic.vertexShader};
 e.material.onBeforeCompile(s);assert.equal(s.fragmentShader.includes('float photoPavement'),active);
 const day='*(1.-photoPavement)',decode='\n  float photoPavement=step(8.,rc); rc-=8.*photoPavement;';
 if(active){assert.equal(s.fragmentShader.split(day).length-1,2);assert(s.fragmentShader.includes('uRoadDay'+day+' * uRoadDaySeam')&&s.fragmentShader.includes('uRoadDay'+day+' * uRoadDayGlint'));}
 const hash=a=>createHash('sha256').update(a).digest('hex');
 const normalized=s.fragmentShader.replace(decode,'').split(day).join('');
 const {buildSatRoads}=await import('../lib/fly/toy-world/worker/sat-roads.js'),{createTileCtx}=await import('../lib/fly/toy-world/worker/tile-ctx.js');
 const layer=features=>({length:features.length,extent:4096,feature:i=>features[i]});
 const feature=(cls,y,extra={})=>({type:2,properties:{class:cls,...extra},loadGeometry:()=>[[{x:300,y},{x:760,y}]]});
 const roads=Array.from({length:12},(_,i)=>feature('primary',200+72*i));
 roads.push(feature('trunk',1600,{brunnel:'bridge'}));
 const vt={layers:{transportation:layer(roads),aeroway:layer([feature('runway',3000)])}};
 const ctx=createTileCtx(vt,{visuals:true,tileSpan:4096,mercX0:0,mercYTop:0,cx:2048,cz:2048,k:1,t0:performance.now()},{z:13,x:0,y:0,detail:'sat-roads',options:active?{photoGroundRoads:true}:{},v:18});
 const r=buildSatRoads(ctx).satRoads;assert(r);
 const distinct=[...new Set(r.cls)].sort((a,b)=>a-b);assert.deepEqual(distinct,active?[2,7,11]:[2,3,7]);
 const reverted=Float32Array.from(r.cls,v=>v>8?v-8:v);
 const geom=hash(Buffer.concat([r.pos,r.col,r.arc,r.idx,reverted].map(v=>Buffer.from(v.buffer,v.byteOffset,v.byteLength))));
 console.log(JSON.stringify({arm,active,classes:distinct,key:e.material.customProgramCacheKey(),geom,normalizedShader:hash(normalized)}));process.exit(0);
}
const rows=['off','alone','full','classic'].map(a=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(import.meta.url),'--arm='+a],{env:{...process.env,NODE_NO_WARNINGS:'1'},encoding:'utf8'}).trim().split('\n').at(-1)));
assert(rows.every(v=>v.geom===rows[0].geom));assert.equal(rows[0].normalizedShader,rows[1].normalizedShader);assert.equal(rows[0].normalizedShader,rows[2].normalizedShader);
for(const row of rows)assert.equal(row.key.includes('|photo-pavement-v1'),row.active);console.log(JSON.stringify(rows));console.log('PASS three Enhanced shader arms and Classic, same decoded geometry, original bridge / runway codes and all night shader terms.');
// Optional genuine downloaded MVT replay from wp-ground-bridges-node.
// No requests or changing upstream tiles during this comparison.
if(process.argv.includes('--biscayne')){
 const fs=await import('node:fs'),path=await import('node:path');
 const {VectorTile}=await import('@mapbox/vector-tile'),{PbfReader}=await import('pbf');
 const {createTileCtx}=await import('../lib/fly/toy-world/worker/tile-ctx.js'),{buildSatRoads}=await import('../lib/fly/toy-world/worker/sat-roads.js');
 const dir=path.resolve('.graphics-review/world-pass/ground/node-inputs'),index=JSON.parse(fs.readFileSync(path.join(dir,'index.json')));
 const {WORLD_GROUND}=await import('../lib/fly/fly-constants.js');
 const wp={any:true,ground:{on:true,trees:false,bridges:true,worker:WORLD_GROUND.worker}};
 const n=8192,span=2*Math.PI*6378137/n,digest=createHash('sha256');let tiles=0,chains=0,overWater=0,taggedGround=0,preserved=0;
 for(let x=2270;x<=2272;x++)for(let y=3488;y<=3490;y++){
  const rec=Object.entries(index).find(([u])=>u.includes('openfreemap')&&u.endsWith('/13/'+x+'/'+y+'.pbf'))?.[1];
  assert(rec,'Cached Biscayne tile missing '+x+'/'+y);if(rec.status===204){tiles++;continue;}assert.equal(rec.status,200);
  const bytes=fs.readFileSync(path.join(dir,rec.file));const lat=Math.atan(Math.sinh(Math.PI*(1-2*(y+.5)/n))),k=1/Math.cos(lat),X=(x-.5*n)*span,Y=(.5*n-y)*span;
  const build=photo=>buildSatRoads(createTileCtx(new VectorTile(new PbfReader(bytes)),{tileSpan:span,mercX0:X,mercYTop:Y,cx:X+span/2,cz:-Y+span/2,k,t0:0,visuals:true},
   {z:13,x,y,detail:'sat-roads',options:{worldPass:wp,...(photo?{photoGroundRoads:true}:{})},v:18}));
  const off=build(false),on=build(true);tiles++;
  assert.deepEqual(on.wpBridges,off.wpBridges,'Bridge points, chain data, clearance, raised-ribbon ownership, statistics');
  if(on.wpBridges){chains+=on.wpBridges.stats.chains;overWater+=on.wpBridges.stats.water;for(const a of ['pts','chains','clr','ribbon']){const v=on.wpBridges[a];if(v)digest.update(Buffer.from(v.buffer,v.byteOffset,v.byteLength));}}
  if(!off.satRoads){assert.equal(on.satRoads,undefined);continue;}
  for(const a of ['pos','col','arc','idx'])assert.deepEqual(off.satRoads[a],on.satRoads[a]);
  assert.equal(on.satRoads.cls.length,off.satRoads.cls.length);
  for(let i=0;i<on.satRoads.cls.length;i++){const a=on.satRoads.cls[i],b=off.satRoads.cls[i];assert.equal(a>8?a-8:a,b);if(a>8)taggedGround++;else preserved++;}
 }
 assert(tiles===9&&chains>10&&overWater>0&&taggedGround>0&&preserved>0);console.log(JSON.stringify({tiles,chains,overWater,taggedGroundVertices:taggedGround,preservedBridgeAndRunwayClassVertices:preserved,bridgeSha256:digest.digest('hex')}));
}
