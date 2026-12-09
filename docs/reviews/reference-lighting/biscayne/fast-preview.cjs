// Native trial stills, many warps in a single production game boot.
// FLY_BISCAYNE_REVIEW_DIR selects the evidence folder containing before/<scene>/track.json.
// node docs/reviews/reference-lighting/biscayne/fast-preview.cjs <origin> <arm> <base|off|on> <scene,scene,...>
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const {init,stage,observe,assertState,cloudReady,scenes,flagQuery,reviewRoot,origin,out,arm,mode,width,height}=require('./capture.cjs');
const {captureStreamersSettled}=require('../../../../scripts/graphics-capture-census.cjs');
const {flightBuildId}=require('../../../../scripts/fidelity-run-meta.cjs');
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const write=(p,o)=>fs.writeFileSync(p,JSON.stringify(o,null,2)+'\n');
const rad=Math.PI/180;
// Frame zero of an original stock rig supplies the native shutter pose. Temporarily
// replay the measured shader times and camera inside the ordinary scene's own loop.
// The browser wall clock and the streamers' scheduling clocks stay monotone.
function peg(ref){
 const q=window.__bayTake,{r,renderer:gl,store}=q,rig=q.s.orbit?r.photoRig:r.chaseRig,old=rig.update;
 const cloud=window.__flyComposer?.passes.find(p=>p.uniforms?.phase&&typeof p.driftX==='number');q.cloud=cloud;
 if(cloud){cloud.elapsed=0;cloud.driftX=ref.cloudDrift[0];cloud.driftZ=ref.cloudDrift[1];cloud.r25?.uniforms?.uLivCirrusPhase?.value.set(0,0);}
 rig.update=function(dt,f,camera,...rest){
   old.call(this,dt,f,camera,...rest);
   camera.position.fromArray(ref.camera);camera.position.x+=ref.origin[0];camera.position.y+=ref.origin[1];camera.position.z+=ref.origin[2];
   camera.quaternion.fromArray(ref.quaternion);
   if(camera.fov!==ref.fov){camera.fov=ref.fov;camera.updateProjectionMatrix();}
 };
 const refs=new Map(),names=new Set(),add=(u,name,value)=>{
   const x=u?.[name];if(x&&typeof x.value==='number'){refs.set(x,value);names.add(name);}
 };
 q.root.traverse(o=>{for(const m of (Array.isArray(o.material)?o.material:o.material?[o.material]:[])){
   for(const u of [m.uniforms,gl.properties.get(m)?.uniforms,m.userData?.satelliteWaterUniforms]){
     add(u,'uEarthTime',ref.waveTime);add(u,'uWaterTime',ref.waterTime);
   }
 }});
 const local={ref:{current:()=>{for(const [x,v] of refs)x.value=v;}},priority:.99,store},rows=store.getState().internal.subscribers;
 const where=rows.findIndex(x=>x.priority>local.priority);rows.splice(where<0?rows.length:where,0,local);
 window.__bayUnpeg=()=>{rig.update=old;const i=rows.indexOf(local);if(i>=0)rows.splice(i,1);delete window.__bayUnpeg;};
 q.times={expected:{surface:ref.waveTime,water:ref.waterTime},holders:refs.size,uniforms:[...names]};
}
function shutter(){
 const q=window.__bayTake,{r,renderer,store}=q,old=renderer.__flyMainDraw.frames;
 store.getState().advance(undefined,false);
 if(renderer.__flyMainDraw.frames<=old)throw Error('The shutter did not submit a world draw');
 return {data:renderer.domElement.toDataURL('image/png').split(',')[1],
  camera:r.camera.position.toArray(),rotation:r.camera.quaternion.toArray(),origin:r.origin.anchor.toArray(),fov:r.camera.fov,
  position:r.flight.pos.toArray(),heading:r.flight.heading,bank:r.flight.bank,pitch:r.flight.pitch,shaderTime:q.times,
  matrixWorld:r.camera.matrixWorld.toArray(),projection:r.camera.projectionMatrix.toArray()};
}
async function main(){
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
 const page=await b.newPage({viewport:{width,height},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/WebGLProgram|GLSL|Shader Error|CONTEXT_LOST/i.test(m.text()))errors.push(m.text());});
 const providers={};page.on('response',r=>{if(r.status()>=400){const key=new URL(r.url()).host+' '+r.status();providers[key]=(providers[key]||0)+1;}});
 try{
  await page.addInitScript(init);
  await page.route('**/api/aircraft?**',r=>r.fulfill({json:{ac:[],now:1790104800,total:0,source:'matched empty traffic'}}));
  await page.route('**/api/weather**',r=>r.fulfill({json:{found:false}}));
  const first=scenes[0],url=new URL(origin);for(const [k,v] of Object.entries({aircraft:first.aircraft,at:[first.lat,first.lon,Math.round(first.altM/.3048)].join(','),sunUtc:first.utc,weather:first.wx,graphicsReview:'1'}))url.searchParams.set(k,v);
  if(mode!=='base')url.searchParams.set('flags',flagQuery);
  console.log('Opening one production game world at '+url);
  const t0=Date.now(),resp=await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000}),build=flightBuildId(await resp.text());
  assert.ok(build);if(mode==='base')assert.equal(build,process.env.BISCAYNE_BASE_BUILD_ID||'fp-XvZZ9uZxdIvBppGVha');
  await page.waitForFunction(()=>window.__flyStore?.getState().screen==='flight'&&window.__flyBoot?.pct===100,undefined,{timeout:150000});
  for(const s of scenes){
   const dir=path.join(out,s.id),file=path.join(dir,'manifest.json'),source=path.join(reviewRoot,'before',s.id),ref=json(path.join(source,'track.json'))[0],control=json(path.join(source,'manifest.json'));
   if(fs.existsSync(file)&&json(file).complete){assert.equal(json(file).build,build,'Preserve the earlier preview and choose a new arm');continue;}
   fs.mkdirSync(dir,{recursive:true});const errorsAt=errors.length,m={scene:s,arm,mode,origin,url:url.href,build,chrome:b.version(),recordedAt:new Date().toISOString(),
    preview:true,boot:'One game instance for all rows',sourceCameraBuild:control.build,sourceTrackSHA256:control.trackSha256,method:'Stock FlightModel and in-game Photo/chase, original shutter pose, matched sun/weather and cloud phase. Native ungraded final buffer.'};
   try{
    console.log('Staging '+s.id);
    await page.evaluate(s=>{
     window.__bayUnpeg?.();const st=window.__flyStore.getState();
     window.__flyWeatherOverride=s.wx;window.__flySunOverride=Date.parse(s.utc);
     st.setCameraMode('chase');if(st.aircraftId!==s.aircraft)st.setAircraftId(s.aircraft);
    },s);
    await page.waitForFunction(id=>window.__flyStore.getState().aircraftId===id&&window.__fly.input.photoLook===false,s.aircraft);
    await page.evaluate(stage,s);
    await page.waitForFunction(({s,sun})=>{const r=window.__fly;return r.weather?.wx.state===s.wx&&Math.abs(r.sun?.sinEl-sun.sinEl)<.0005&&Math.abs(r.sun?.az-sun.az)<.001&&r.terraStats?.sharp&&!r.worldLoading&&!document.querySelector('[data-testid="warp-hold"],[data-testid="boot-screen"],[data-testid="boot-strip"]');},{s,sun:control.first.sun},{timeout:80000,polling:150});
    if(s.orbit){
     await page.evaluate(()=>window.__flyStore.getState().setCameraMode('photo'));
     await page.waitForFunction(()=>window.__fly.photoRig._initialized&&window.__fly.input.photoLook);
     await page.evaluate(([yaw,pitch,dist])=>{const r=window.__fly,p=r.photoRig,k=Math.PI/180;r.input.addLook(-(yaw*k-p._look.yaw)/6,-(pitch*k-p._look.pitch)/3);p._distTarget=dist;},s.orbit);
     await page.waitForFunction(([a,b,c])=>{const p=window.__fly.photoRig.telemetry();return Math.abs(p.yaw-a*Math.PI/180)<.002&&Math.abs(p.pitch-b*Math.PI/180)<.002&&Math.abs(c-p.dist)<.15;},s.orbit);
    }
    await page.evaluate(peg,ref);await page.waitForTimeout(1500);
    m.warmOnArrival=await page.evaluate(()=>{const c=window.__bayTake.cloud;return {state:c?.programWarm?.state,drawn:c?.stats.r25,needsSwap:c?.needsSwap};});
    await page.waitForFunction(cloudReady,undefined,{timeout:150000,polling:250});
    let f;
    for(let attempt=0;attempt<4;attempt++){
     await page.waitForFunction(captureStreamersSettled,undefined,{timeout:60000,polling:250});
     await page.waitForFunction(()=>window.__fly.terraStats?.sharp&&!window.__fly.worldLoading&&window.__fly.earthSurface?.ready>=32&&window.__fly.earthSurface?.pending===0,undefined,{timeout:60000,polling:250});
     f=await page.evaluate(shutter);m.first=await page.evaluate(observe);
     if(m.first.terrainSharp&&!m.first.worldLoading&&m.first.surface.pending===0)break;
    }
    const bytes=Buffer.from(f.data,'base64');delete f.data;m.shutter=f;
    fs.writeFileSync(path.join(dir,'still.png'),bytes);m.stillSha256=crypto.createHash('sha256').update(bytes).digest('hex');
    m.errors=errors.slice(errorsAt);m.failedProviders={...providers};m.secondsFromFirstNavigation=(Date.now()-t0)/1000;
    const rc=ref.camera.map((x,j)=>x+ref.origin[j]),xc=f.camera.map((x,j)=>x+f.origin[j]);
    const dot=Math.abs(f.rotation.reduce((acc,v,j)=>acc+v*ref.quaternion[j],0)/(Math.hypot(...f.rotation)*Math.hypot(...ref.quaternion)));
    const common=m.first.visibleTileModels.filter(k=>control.first.visibleTileModels.includes(k)).length;
    m.alignment={worldPositionM:Math.hypot(...f.position.map((v,j)=>v-ref.position[j])),
      cameraWorldM:Math.hypot(...xc.map((v,j)=>(v-rc[j])*(j===1?1:Math.cos(s.lat*rad)))),
      cameraAngleDeg:2*Math.acos(Math.min(1,dot))/rad,fovDelta:Math.abs(f.fov-ref.fov),windDelta:Math.hypot(m.first.weather.windX-ref.wind[0],m.first.weather.windZ-ref.wind[1]),
      visibleTileCounts:[control.first.visibleTileModels.length,m.first.visibleTileModels.length],commonTileIDs:common};
    assertState(m.first,s);assert.deepEqual(m.errors,[]);assert.ok(m.alignment.worldPositionM<.25&&m.alignment.cameraWorldM<.01&&m.alignment.cameraAngleDeg<.02&&m.alignment.fovDelta<.01&&m.alignment.windDelta<.001);
    m.complete=true;console.log('Native preview '+s.id+' ready at '+m.secondsFromFirstNavigation.toFixed(1)+'s. Water clock holders '+f.shaderTime.holders);
   }catch(e){m.failure=e.stack;console.error(s.id+' '+e.stack);process.exitCode=1;}
   finally{write(file,m);}
  }
 }finally{await b.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
