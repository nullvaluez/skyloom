// Native trial stills, many warps in a single production game boot.
// FLY_PHOTO_REVIEW_DIR selects the evidence folder containing original/<scene>/track.json.
// node docs/reviews/photo-fidelity/fast-preview.cjs <origin> <arm> <base|off|on> <scene,scene,...>
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const {init,setReviewTone,stage,observe,assertState,cloudReady,scenes,flagQuery,reviewRoot,origin,out,arm,mode,width,height}=require('./capture.cjs');
const {captureStreamersSettled}=require('../../../scripts/graphics-capture-census.cjs');
const {flightBuildId}=require('../../../scripts/fidelity-run-meta.cjs');
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const write=(p,o)=>fs.writeFileSync(p,JSON.stringify(o,null,2)+'\n');
const digest=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const rad=Math.PI/180;
const diagnosticFile=process.env.FLY_PHOTO_TRIAL_MARCH||null;let trialMarch;
if(diagnosticFile){
 assert.ok(path.isAbsolute(diagnosticFile)&&/^(diagnostic-|march-)/.test(arm),'Use an isolated march-* arm and absolute shader file');
 const source=fs.readFileSync(diagnosticFile,'utf8'),sha=crypto.createHash('sha256').update(source).digest('hex');assert.ok(source.includes('void main()'));
 if(process.env.FLY_PHOTO_TRIAL_MARCH_SHA256)assert.equal(sha,process.env.FLY_PHOTO_TRIAL_MARCH_SHA256);
 trialMarch={source,sha,marker:'photo review march '+sha,file:path.basename(diagnosticFile)};
}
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
 const refs=new Map(),names=new Set(),clockGroups={uEarthTime:new Set(),uWaterTime:new Set()},add=(u,name,value)=>{
   const x=u?.[name];if(x&&typeof x.value==='number'){refs.set(x,value);names.add(name);clockGroups[name].add(x);}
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
 q.actualClocks=()=>Object.fromEntries(Object.entries(clockGroups).map(([key,holders])=>[key,[...holders].map(h=>h.value)]));
 q.shutterCommand=ref.cmd;
}
function shutter(){
 const q=window.__bayTake,{r,renderer,store}=q,old=renderer.__flyMainDraw.frames;
 store.getState().advance(undefined,false);
 if(renderer.__flyMainDraw.frames<=old)throw Error('The shutter did not submit a world draw');
 const f=r.flight,cloud=q.cloud,clocks=q.actualClocks();
 const track={i:0,t:0,cmd:q.shutterCommand,position:f.pos.toArray(),h:f.heading,b:f.bank,p:f.pitch,speed:f.speed,
   camera:r.camera.position.toArray(),quaternion:r.camera.quaternion.toArray(),fov:r.camera.fov,origin:r.origin.anchor.toArray(),geo:r.engine.worldToGeo(f.pos).toArray(),
   sun:[r.sun.az,r.sun.sinEl],wind:[r.weather.wx.windX,r.weather.wx.windZ],waveTime:clocks.uEarthTime[0]??q.times.expected.surface,waterTime:clocks.uWaterTime[0]??q.times.expected.water,
   cloudDrift:[cloud.driftX,cloud.driftZ],cloudPhase:cloud.uniforms.phase.value.toArray(),sharp:r.terraStats.sharp,loading:!!r.worldLoading,near:r.satBuildings?.stats.ready??0,far:r.satSkyline?.stats.ready??0,
   cameraMatrixWorld:r.camera.matrixWorld.toArray(),projection:r.camera.projectionMatrix.toArray(),observedShaderTime:clocks,aircraftSunTransmission:r.immersiveClouds?.aircraftSunTransmission??null,exposure:r.photoLighting?.exposure??null,exposureStops:r.photoLighting?.stops??null,buffer:[renderer.domElement.width,renderer.domElement.height]};
 return {data:renderer.domElement.toDataURL('image/png').split(',')[1],track,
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
  await page.addInitScript(init);await setReviewTone(page);
  await page.route('**/api/aircraft?**',r=>r.fulfill({json:{ac:[],now:1790104800,total:0,source:'matched empty traffic'}}));
  await page.route('**/api/weather**',r=>r.fulfill({json:{found:false}}));
  const first=scenes[0],url=new URL(origin);for(const [k,v] of Object.entries({aircraft:first.aircraft,at:[first.lat,first.lon,Math.round(Math.max(155,first.altM)/.3048)].join(','),sunUtc:first.utc,weather:first.wx,graphicsReview:'1'}))url.searchParams.set(k,v);
  if(mode!=='base')url.searchParams.set('flags',flagQuery);
  console.log('Opening one production game world at '+url);
  const t0=Date.now(),resp=await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000}),build=flightBuildId(await resp.text());
  assert.ok(build);if(mode==='base')assert.equal(build,process.env.BISCAYNE_BASE_BUILD_ID||'fp-XvZZ9uZxdIvBppGVha');
  await page.waitForFunction(()=>window.__flyStore?.getState().screen==='flight'&&window.__flyBoot?.pct===100,undefined,{timeout:150000});
  for(const s of scenes){
   const dir=path.join(out,s.id),file=path.join(dir,'manifest.json'),source=path.join(reviewRoot,'original',s.id),ref=json(path.join(source,'track.json'))[0],control=json(path.join(source,'manifest.json'));
   if(fs.existsSync(file)&&json(file).complete){assert.equal(json(file).build,build,'Preserve the earlier preview and choose a new arm');continue;}
   const location=new URL(origin);for(const [k,v] of Object.entries({aircraft:s.aircraft,at:[s.lat,s.lon,Math.round(Math.max(155,s.altM)/.3048)].join(','),sunUtc:s.utc,weather:s.wx,graphicsReview:'1'}))location.searchParams.set(k,v);if(mode!=='base')location.searchParams.set('flags',flagQuery);
   fs.mkdirSync(dir,{recursive:true});const errorsAt=errors.length,m={scene:s,arm,mode,origin,url:url.href,locationURL:location.href,build,chrome:b.version(),recordedAt:new Date().toISOString(),captureScriptSHA256:digest(__filename),sharedSceneScriptSHA256:digest(require.resolve('./capture.cjs')),
    preview:true,boot:'One game instance for all rows',sourceCameraBuild:control.build,sourceTrackSHA256:control.trackSha256,method:'Stock FlightModel and in-game Photo/chase, original shutter pose, matched sun/weather and cloud phase. Native ungraded final buffer.'};
   try{
    console.log('Staging '+s.id);
    await page.evaluate(s=>{
     window.__bayUnpeg?.();const st=window.__flyStore.getState();
     window.__flyWeatherOverride=s.wx;window.__flySunOverride=Date.parse(s.utc);
     st.setCameraMode('chase');if(st.aircraftId!==s.aircraft)st.setAircraftId(s.aircraft);
    },s);
    await page.waitForFunction(id=>window.__flyStore.getState().aircraftId===id&&window.__fly.input.photoLook===false,s.aircraft);
    // The weather publisher runs at ~1 Hz and a stock warp snaps wx to its
    // current targets. Wait for the actual new targets *before* that warp.
    // Entering Photo during the eight-second damper would freeze a hybrid sky.
    await page.waitForFunction(ref=>{const t=window.__fly.weather?.targets;return t&&Object.keys(ref).every(k=>t[k]===ref[k]);},control.first.weather,{timeout:45000,polling:150});
    await page.evaluate(stage,s);
    await page.waitForFunction(ref=>{const t=window.__fly.weather?.wx;return t&&Object.keys(ref).every(k=>t[k]===ref[k]);},control.first.weather,{timeout:12000,polling:100});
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
    if(trialMarch){
     await page.evaluate(({source,marker})=>{const q=window.__bayTake,c=q.cloud,m=c.r25.march;
      if(!m.fragmentShader.includes(marker)){m.fragmentShader=source+'\n// '+marker+'\n';m.needsUpdate=true;}},
      {source:trialMarch.source,marker:trialMarch.marker});
     await page.waitForFunction(marker=>{const q=window.__bayTake,g=q.renderer,gl=g.getContext(),p=g.properties.get(q.cloud.r25.march)?.currentProgram;const ext=gl.getExtension('KHR_parallel_shader_compile');
      return !!(p?.program&&(!ext||gl.getProgramParameter(p.program,ext.COMPLETION_STATUS_KHR))&&gl.getProgramParameter(p.program,gl.LINK_STATUS)&&gl.getShaderSource(p.fragmentShader)?.includes(marker));},trialMarch.marker,{timeout:160000,polling:250});
     m.experimentalMarch={baseBuild:build,sourceFile:trialMarch.file,sourceSHA256:trialMarch.sha,compiled:true,marker:trialMarch.marker,method:'Isolated diagnostic replacement of the real R25 march material. The unmodified production B game provides all other components. The compiled WebGL source contains the recorded marker. This row is not evidence for a rebuilt candidate.'};
    }
    if(flagQuery.split(',').includes('PHOTO_LIGHT'))await page.waitForFunction(()=>{const p=window.__fly.photoLighting;return p?.enabled&&Math.abs(p.targetStops-p.stops)<.01;},null,{timeout:35000,polling:150});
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
    assertState(m.first,s);assert.deepEqual(m.errors,[]);assert.deepEqual(m.first.weather,control.first.weather,'All ambient, deck, wind and precipitation scalars must match the original shutter');assert.ok(m.alignment.worldPositionM<.25&&m.alignment.cameraWorldM<.01&&m.alignment.cameraAngleDeg<.02&&m.alignment.fovDelta<.01&&m.alignment.windDelta<.001);
    if(process.env.FLY_PHOTO_ROAD_DIAGNOSTIC==='1'&&s.id==='overhead'){
     const d=await page.evaluate(require('./road-diagnostic.cjs').sampleRoadLayer),folder=path.join(dir,'roads-study');fs.mkdirSync(folder,{recursive:true});
     for(const [key,res] of Object.entries(d.rows)){const file=key+'.png';fs.writeFileSync(path.join(folder,file),Buffer.from(res.data,'base64'));delete res.data;res.file=file;}
     write(path.join(folder,'observation.json'),d);
    }
    if(process.env.FLY_PHOTO_SAMPLING_DIAGNOSTIC==='1'){
     const d=await page.evaluate(require('./cloud-sampling.cjs').sampleCloudSettings),folder=path.join(dir,'sampling');fs.mkdirSync(folder,{recursive:true});
     for(const [key,r] of Object.entries(d.rows)){const file=key+'.png',bytes=Buffer.from(r.png,'base64');fs.writeFileSync(path.join(folder,file),bytes);delete r.png;r.file=file;r.sha256=crypto.createHash('sha256').update(bytes).digest('hex');}
     write(path.join(folder,'observation.json'),d);
    }
    if(process.env.FLY_PHOTO_RECEIVE_DIAGNOSTIC==='1'&&s.id==='airliner'){
     const d=await page.evaluate(require('./receive-diagnostic.cjs').sampleCityReception),folder=path.join(dir,'receive-study');fs.mkdirSync(folder,{recursive:true});
     const info={counts:d.counts,rows:{}};for(const name of ['normal','withoutCityReception','restored']){const bytes=Buffer.from(d[name],'base64'),file=name+'.png';fs.writeFileSync(path.join(folder,file),bytes);info.rows[name]={file,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};}
     write(path.join(folder,'observation.json'),info);
    }
    if(process.env.FLY_PHOTO_BUDGET_SOURCES){
     assert.ok(arm.startsWith('diagnostic-')&&['broken','sunset'].includes(s.id));await require('./ray-budgets.cjs').survey(page,dir,JSON.parse(process.env.FLY_PHOTO_BUDGET_SOURCES),s.id);
    }
    if(process.env.FLY_PHOTO_HOUSE_DIAGNOSTIC==='1'&&s.id==='city-sun'){
     assert.ok(arm.startsWith('diagnostic-'));await require('./house-probe.cjs').saveHouseProbe({page,out:dir,frame:f,cfg:s});
    }
    if(process.env.PHOTO_FAST_CANONICAL==='1'){
     // A one-shutter study has no moving interval. Record the actual state
     // of the same stock shader/camera path used by the fully stepped films.
     assert.ok(!s.movie||['checkout-control','previous-final','off-final'].includes(arm),'A standalone still cannot replace a native flight');
     write(path.join(dir,'track.json'),[f.track]);m.trackSha256=crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,'track.json'))).digest('hex');
     if(f.track.observedShaderTime.uEarthTime.length)assert.ok(f.track.observedShaderTime.uEarthTime.every(v=>Math.abs(v-ref.waveTime)<1e-6));
     if(f.track.observedShaderTime.uWaterTime.length)assert.ok(f.track.observedShaderTime.uWaterTime.every(v=>Math.abs(v-ref.waterTime)<1e-6));
     await page.screenshot({path:path.join(dir,'hud.png'),timeout:30000});
     m.preview=false;m.frames=1;m.fps=30;m.distanceMetres=0;m.last=m.first;
     if(flagQuery.split(',').includes('PHOTO_CLOUDS'))m.first.cloudIBL=await page.evaluate(require('./cloud-ibl-proof.cjs').inspectCloudIBL);
    }
    m.complete=true;console.log('Native preview '+s.id+' ready at '+m.secondsFromFirstNavigation.toFixed(1)+'s. Water clock holders '+f.shaderTime.holders);
   }catch(e){m.failure=e.stack;console.error(s.id+' '+e.stack);process.exitCode=1;}
   finally{write(file,m);}
  }
 }finally{await b.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
