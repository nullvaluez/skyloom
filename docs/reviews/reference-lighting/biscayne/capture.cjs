// Native production game evidence. All scene and camera construction stays in the game.
// node docs/reviews/reference-lighting/biscayne/capture.cjs <origin> <new arm> <base|off|on> [comma-separated scene IDs] [stills]
const fs = require('node:fs');
const path = require('node:path');
const {spawn, execFileSync} = require('node:child_process');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {flightBuildId} = require('../../../../scripts/fidelity-run-meta.cjs');
const {captureStreamersSettled} = require('../../../../scripts/graphics-capture-census.cjs');
// Three city entry poses from the December 9 exterior reference recipe.
// Keep the capture executable even when the separate reference board is archived.
const poses={
  'miami-causeway':{lat:25.7484,lon:-80.1587,altM:230,headingDeg:284},
  'miami-bay':{lat:25.7623,lon:-80.1743,altM:440,headingDeg:286},
  'miami-overhead':{lat:25.7662,lon:-80.1952,altM:420,headingDeg:8}
};
const baselineBuildId=process.env.BISCAYNE_BASE_BUILD_ID||'fp-XvZZ9uZxdIvBppGVha';
const [origin, arm, mode, selected, stills] = process.argv.slice(2);
assert.ok(origin && /^[\w-]+$/.test(arm) && ['base','off','on'].includes(mode));
const width=1600,height=900,fps=30,frames=12*fps;
const flags=(process.env.BISCAYNE_FLAGS||'BAY_LIGHT,BAY_SURFACES,BAY_CLOUDS').split(',');
assert.ok(flags.every(k=>/^[A-Z][A-Z0-9_]*$/.test(k)));
const allBayFlags=['BAY_LIGHT','BAY_SURFACES','BAY_CLOUDS'];
const flagSettings=Object.fromEntries([...new Set([...flags,...allBayFlags])].map(k=>[k,mode==='on'&&flags.includes(k)]));
const flagQuery=Object.entries(flagSettings).map(([k,on])=>on?k:'-'+k).join(',');
const daylight='2026-09-22T19:20:41.832Z', sunset='2026-09-22T22:42:11.177Z';
const scenes=[
  {id:'daylight',...poses['miami-causeway'],aircraft:'prop',utc:daylight,wx:'baseline',turn:.14,movie:true},
  {id:'broken',...poses['miami-bay'],altM:1650,headingDeg:310,orbit:[-30,9,33],aircraft:'prop',utc:daylight,wx:'broken',turn:.18,movie:true},
  {id:'sunset',...poses['miami-bay'],headingDeg:203,orbit:[63,4,29],aircraft:'prop',utc:sunset,wx:'few',turn:-.16,movie:true},
  {id:'airliner',lat:25.7656,lon:-80.1871,altM:215,headingDeg:72,orbit:[-102,10,72],aircraft:'airliner',utc:daylight,wx:'baseline',turn:0},
  {id:'overhead',...poses['miami-overhead'],orbit:[34,79,31],aircraft:'prop',utc:daylight,wx:'baseline',turn:0},
  {id:'edge',...poses['miami-bay'],altM:1650,headingDeg:310,orbit:[-30,-4,33],aircraft:'prop',utc:daylight,wx:'broken',turn:0,supplemental:true},
  // Additional ref-7 composition, independent of the fixed three routes. The bay
  // extends toward the evening sun here, with several kilometres of real water.
  {id:'sunline',lat:25.6815,lon:-80.1770,altM:155,headingDeg:205,
    orbit:[Number(process.env.BISCAYNE_HERO_YAW||62.3),Number(process.env.BISCAYNE_HERO_PITCH||-.8),25],
    aircraft:'prop',utc:process.env.BISCAYNE_HERO_UTC||'2026-09-22T23:00:00.000Z',wx:'few',
    leadTurn:.105,turn:0,movie:true,openWater:true,supplemental:true},
].filter(s=>!selected || selected==='all' ? !s.supplemental : selected.split(',').includes(s.id));
if(selected && selected!=='all')scenes.sort((a,b)=>selected.split(',').indexOf(a.id)-selected.split(',').indexOf(b.id));
assert.ok(scenes.length);
const reviewRoot=path.resolve(process.env.FLY_BISCAYNE_REVIEW_DIR||process.env.BISCAYNE_REVIEW_ROOT||'.graphics-review/biscayne-lighting');
const out=path.join(reviewRoot,arm);
const pjson=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const write=(file,data)=>fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const isSameTiles=(a,b)=>JSON.stringify(a.visibleTileModels)===JSON.stringify(b.visibleTileModels);
function init(){
  localStorage.setItem('fly-quality-tier','high');
  localStorage.setItem('fly-map-style-2','satellite');
  localStorage.setItem('fly-visuals','enhanced');
  localStorage.setItem('fly-controls-seen','1');
  localStorage.setItem('fly-sound-on','0');
  localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'done'}}));
  window.__flyGovPin='hold';
  window.__flyCloudFreeze=true;
}
function stage(s){
  const r=window.__fly,f=r.flight,state=window.__flyStore.getState(),a=s.headingDeg*Math.PI/180;
  state.selectF35View(false);r.autopilot.disengage();
  if(!r.warpToGeo(s.lat,s.lon,{altM:s.altM,headingRad:a,name:null}))throw Error('warp refused');
  // A second, stock FlightModel integrates the review stick at a fixed dt in both camera modes.
  // Photo normally holds flight; it still runs its own unmodified orbit rig on the replayed pose.
  const model=new f.constructor(f.cfg);
  model.pos.copy(f.pos);model.heading=a;model.pitch=.02;model.latDeg=s.lat;
  model.speed=f.cfg.speeds.cruise;model.groundElev=f.groundElev;
  if(s.leadTurn){
    // Establish a natural coordinated turn with the stock instructor. Translate
    // and orient the resulting initial condition to the marked position/bearing.
    const start=model.pos.clone();
    for(let i=0;i<90;i++)model.step(1/30,{turn:s.leadTurn,pitch:0,speedPreset:'cruise',boost:false});
    model.pos.copy(start);model.heading=a;
  }
  const apply=()=>{
    f.pos.copy(model.pos);
    for(const key of ['heading','pitch','bank','speed','turnRate','pitchRate','boosting'])f[key]=model[key];
    f.agl=f.pos.y-f.groundElev;
  };
  apply();f.step=apply;r.chaseCam?.snap();
  let root=r.engine.object;while(root.parent)root=root.parent;
  const store=root.__r3f.root,renderer=store.getState().gl;
  renderer.domElement.dataset.biscayneWorld='1';
  window.__bayTake={s,r,model,apply,store,root,renderer,states:[]};
}
function hold(){
  const q=window.__bayTake,{store,apply,model,r,s,renderer}=q;
  const state=store.getState();
  state.setFrameloop('never');
  const enforce=()=>{const a=store.getState();if(a.frameloop!=='never')a.setFrameloop('never');a.internal.frames=0;};
  store.subscribe(enforce);enforce();
  const dt=1/30;
  const clockSets={uEarthTime:new Set(),uWaterTime:new Set()};
  q.root.traverse(o=>{for(const m of (Array.isArray(o.material)?o.material:o.material?[o.material]:[])){
    for(const u of [m.uniforms,renderer.properties.get(m)?.uniforms,m.userData?.satelliteWaterUniforms])
      for(const name of Object.keys(clockSets))if(typeof u?.[name]?.value==='number')clockSets[name].add(u[name]);
  }});
  q.shaderClocks=()=>Object.fromEntries(Object.entries(clockSets).map(([name,hs])=>[name,[...hs].map(h=>h.value)]));
  q.ms=600000;
  Object.defineProperty(performance,'now',{value:()=>q.ms,configurable:true});
  // EarthSurfaceEngine uses performance.now for wave phase and the ages of the streamed masks.
  // Start after the warm-up clock. Every shutter now sees the same map and cloud shader time.
  state.clock.elapsedTime=600;state.clock.running=false;state.clock.autoStart=false;
  r.explorerVisualTime=0;
  r.chaseCam?.snap(); if(r.chaseCam)r.chaseCam.fov=60;
  r.camera.fov=60;r.camera.updateProjectionMatrix();
  const cloud=window.__flyComposer?.passes.find(p=>p.uniforms?.phase&&typeof p.driftX==='number');
  q.cloud=cloud;
  if(cloud){
    cloud.elapsed=0;cloud.driftX=0;cloud.driftZ=0;
    cloud.r25?.uniforms?.uLivCirrusPhase?.value.set(0,0);
  }
  if(q.cameraReference){
    if(!q.cameraReference.length||(s.movie&&q.cameraReference.length!==360))throw Error('A complete original stock camera recording is required');
    const rig=s.orbit?r.photoRig:r.chaseRig,update=rig.update.bind(rig);
    rig.update=(dt,f,cam,...rest)=>{
      update(dt,f,cam,...rest);
      const row=q.cameraReference[q.shutterIndex];
      // FlyScene calls this stock rig at priority -50 in absolute coordinates, before
      // rebasing the camera, rebuilding its matrices, updating shadows, or rendering a pass.
      // The recorded positions below include the original local origin, as the rig expects.
      if(row){
        if(Math.hypot(...row.position.map((v,j)=>v-[f.pos.x,f.pos.y,f.pos.z][j]))>.001)throw Error('Reference camera and aircraft times disagree');
        cam.position.fromArray(row.camera).add({x:row.origin[0],y:row.origin[1],z:row.origin[2]});
        cam.quaternion.fromArray(row.quaternion);
        if(cam.fov!==row.fov){cam.fov=row.fov;cam.updateProjectionMatrix();}
      }
    };
  }
  q.advance=(i=-1,mime=null)=>{
    q.ms+=1000/30;
    const t=i<0 ? 0 : i/30;q.shutterIndex=i;
    const turn=s.leadTurn ? s.leadTurn*Math.max(0,1-t/7) : i>0 ? s.turn*(Math.sin(Math.PI*Math.max(0,Math.min(1,(t-1.5)/8)))**2) : 0;
    const cmd={turn,pitch:0,speedPreset:'cruise',boost:false};
    if(i>0){model.latDeg=r.engine.worldToGeo(model.pos).y;model.groundElev=r.flight.groundElev;model.step(dt,cmd);}
    apply();
    // Match review-time water and winds across Photo and chase. Both are sampled from the
    // stock uniforms. Cloud advection normally stops in Photo. Advance it identically in
    // these moving replays using the game's wind and Mercator scale.
    if(cloud && i>=0){
      const k=r.cinemaGeography?.worldUnitsPerMetre??1/Math.cos(s.lat*Math.PI/180),wx=r.weather.wx;
      // The stock camera tape also contains the actual projected wind offset at every
      // shutter. Replaying it avoids a tiny phase error from the periodic geographic sample.
      const drift=q.cameraReference?.[i]?.cloudDrift;
      cloud.elapsed=t;cloud.driftX=drift?.[0]??t*wx.windX*k;cloud.driftZ=drift?.[1]??t*wx.windZ*k;
    }
    r.explorerVisualTime=t;
    const before=renderer.__flyMainDraw?.frames;
    state.advance(q.ms/1000,false);
    const after=renderer.__flyMainDraw?.frames;
    if(after===before && Number.isFinite(before))throw Error('R3F did not submit a new world image');
    if(i>=0){
      const f=r.flight;
      q.states.push({i,t,cmd,position:f.pos.toArray(),h:f.heading,b:f.bank,p:f.pitch,speed:f.speed,
        camera:r.camera.position.toArray(),quaternion:r.camera.quaternion.toArray(),fov:r.camera.fov,
        origin:r.origin.anchor.toArray(),geo:r.engine.worldToGeo(f.pos).toArray(),sun:[r.sun.az,r.sun.sinEl],
        wind:[r.weather.wx.windX,r.weather.wx.windZ],waveTime:q.ms/1000,cloudDrift:cloud?[cloud.driftX,cloud.driftZ]:null,
        cloudPhase:cloud?.uniforms.phase.value.toArray(),waterTime:r.explorerVisualTime,
        near:r.satBuildings.stats.ready,far:r.satSkyline.stats.ready,sharp:r.terraStats.sharp,loading:!!r.worldLoading,
        ...(q.cameraReference?{cameraMatrixWorld:r.camera.matrixWorld.toArray(),projection:r.camera.projectionMatrix.toArray()}:{}),
        observedShaderTime:q.shaderClocks(),aircraftSunTransmission:r.immersiveClouds?.aircraftSunTransmission??null,
        buffer:[renderer.domElement.width,renderer.domElement.height]});
    }
    return mime?renderer.domElement.toDataURL(mime,.97).split(',')[1]:null;
  };
}
async function observe(){
  const q=window.__bayTake,{r,s,renderer:gl,cloud}=q,state=window.__flyStore.getState(),ctx=gl.getContext(),ext=ctx.getExtension('WEBGL_debug_renderer_info');
  const ids=[],drawn=[];
  r.engine.map.rootTile.traverse(o=>{if(o.isTile && o.model?.geometry){const id=o.z+'/'+o.x+'/'+o.y;ids.push(id);if(o.model.visible && o.visible)drawn.push(id);}});
  const stats={};for(const name of ['satBuildings','satSkyline','satVeg','satRoads']){
    const v=r[name]?.stats||{};stats[name]=Object.fromEntries(['ready','queued','building','sampling','draping','births','dying','failed','columns'].map(k=>[k,v[k]??null]));}
  const code=new Set(),tags=new Set();
  const keyParts=k=>(k||'').match(/\bbay[-_][\w-]{2,64}/gi)||[];
  for(const p of gl.info.programs||[]){for(const t of keyParts(p.cacheKey))tags.add(t);for(const shader of [p.fragmentShader,p.vertexShader]){
    if(!shader)continue;
    try{const source=ctx.getShaderSource(shader)||'';for(const t of [...source.matchAll(/\b(?:uBay[A-Z]\w*|bay[A-Z]\w*|BAY_[A-Z_]+)\b/g)].slice(0,80))code.add(t[0]);}catch{}
  }}
  const pins=Object.fromEntries(['Light','Surfaces','Clouds'].map(k=>[k,window['__flyBay'+k+'Override']?.enabled??null]));
  const casters={};
  for(const name of ['satBuildings','satSkyline']){
    const v={meshes:0,visibleMeshes:0,visibleCasters:0,visibleReceivers:0,totalCasters:0,totalReceivers:0};
    r[name]?.object?.traverse(m=>{if(!m.isMesh)return;v.meshes++;v.totalCasters+=+m.castShadow;v.totalReceivers+=+m.receiveShadow;
      let visible=true;for(let a=m;a;a=a.parent)visible=visible&&a.visible!==false;
      if(visible){v.visibleMeshes++;v.visibleCasters+=+m.castShadow;v.visibleReceivers+=+m.receiveShadow;}});casters[name]=v;
  }
  const ao=r.aoPass?.configuration;
  // Read the actual filtered cloud attachment once, after the shutter. A linked
  // WebGLProgram or a non-zero step count can also belong to a pass still warming.
  const cloudTarget=cloud?.target,cloudRead={};
  if(cloudTarget){
    const w=cloudTarget.width,h=cloudTarget.height,previous=gl.getRenderTarget();
    try{
      const floats=cloudTarget.texture.type===1015,bytes=floats?new Float32Array(w*h*4):new Uint16Array(w*h*4);
      gl.setRenderTarget(cloudTarget);cloudRead.framebufferComplete=ctx.checkFramebufferStatus(ctx.FRAMEBUFFER)===ctx.FRAMEBUFFER_COMPLETE;
      gl.readRenderTargetPixels(cloudTarget,0,0,w,h,bytes);
      const half=n=>{const sign=n>>15?-1:1,e=n>>10&31,m=n&1023;return e===31?NaN:sign*(e?2**(e-15)*(1+m/1024):m/16777216);};
      const alpha=[];let radiating=0;
      for(let y=0;y<h;y+=3)for(let x=0;x<w;x+=3){const i=4*(y*w+x),a=bytes[i+3],r=bytes[i];alpha.push(floats?a:half(a));if((floats?r:half(r))>.005)radiating++;}
      alpha.sort((a,b)=>a-b);Object.assign(cloudRead,{size:[w,h],channel:'alpha = transmittance; 1 = clear',samples:alpha.length,lowerThanHalf:alpha.filter(x=>x<.5).length,overHalf:alpha.filter(x=>x>.5).length,radiating,p05:alpha[Math.floor(alpha.length*.05)],p50:alpha[Math.floor(alpha.length*.5)],p95:alpha[Math.floor(alpha.length*.95)],maximum:alpha.at(-1)});
    }catch(e){cloudRead.error=e.message;}finally{gl.setRenderTarget(previous);}
  }
  const warm=cloud?.programWarm?.state;
  const cloudExecution={warm:warm?{required:warm.required,status:warm.status,reportedCompileMs:warm.ms,error:warm.error}:null,
    volume:!!cloud?.volumeReady,noiseReady:cloud?.uniforms?.cinemaNoiseReady?.value,cloudMix:cloud?.uniforms?.cloudMix?.value,fields:cloud?.stats?{...cloud.stats}:null,needsSwap:cloud?.needsSwap,target:cloudRead};
  const digest=async bytes=>bytes?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join(''):null;
  const shaderHash=async material=>material?.fragmentShader?digest(new TextEncoder().encode(material.fragmentShader)):null;
  const fieldHashes=await Promise.all([shaderHash(cloud?.r25?.march),shaderHash(cloud?.r25?.composite),
    digest(cloud?.banks?.image?.data),digest(cloud?.cinemaNoise?.image?.data)]);
  return {gpu:ext&&ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL),buffer:[ctx.drawingBufferWidth,ctx.drawingBufferHeight],
    map:state.mapStyle,visuals:state.visuals,quality:state.qualityTier,preset:state.qualityPreset,governor:window.__flyGov?.state?.()?.rung,
    aircraft:state.aircraftId,livery:r.adventures?.controller?.progress?.liveries?.[s.aircraft]??'standard',
    cameraMode:state.cameraMode,seated:state.f35PilotSeat,chaseFraming:state.chaseFraming,photo:r.photoRig.telemetry(),lens:r.camera.fov,
    geo:r.engine.worldToGeo(r.flight.pos).toArray(),terrainSharp:r.terraStats?.sharp,worldLoading:!!r.worldLoading,boot:window.__flyBoot?.pct,
    sun:{az:r.sun.az,sinEl:r.sun.sinEl,utc:window.__flySunOverride},weather:{...r.weather.wx},clouds:cloud?{drift:[cloud.driftX,cloud.driftZ],phase:cloud.uniforms.phase.value.toArray(),steps:cloud.uniforms.steps.value,coverage:cloud.uniforms.coverage.value,elapsed:cloud.elapsed,scale:cloud.uniforms.metricScale.value,base:cloud.uniforms.base.value,thickness:cloud.uniforms.thickness.value,cirrus:cloud.r25?.uniforms?.uLivCirrusPhase?.value.toArray()}:null,
    surface:{ready:r.earthSurface?.ready,pending:r.earthSurface?.pending,failed:r.earthSurface?.failed,waterCells:r.earthSurface?.waterCells},
    settledStreamers:stats,resident:ids.sort(),visibleTileModels:drawn.sort(),traffic:r.traffic?.tracks?.size,draws:gl.__flyMainDraw?.frames,
    flagOverrides:window.__flyUrlFlags??{},pins,compiledTags:[...tags].sort(),compiledBaySymbols:[...code].sort(),
    activeMarch:{visibleBank:!!cloud?.r25?.march?.fragmentShader?.includes('vec4 caps='),interior:!!cloud?.r25?.march?.fragmentShader?.includes('float skyAccess='),
      casterBank:!!cloud?.r25?.composite?.fragmentShader?.includes('vec4 caps='),marchShaderSHA256:fieldHashes[0],
      casterShaderSHA256:fieldHashes[1],bankSeedTableSHA256:fieldHashes[2],noiseVolumeSHA256:fieldHashes[3]},
    environment:{key:r.cinemaEnvironment?.keyColor,fill:r.cinemaEnvironment?.fillColor,horizon:r.cinemaEnvironment?.horizon},
    cloudExecution,shadowStudy:{csm:r.cinemaShadows?{...r.cinemaShadows}:null,ao:ao?{radius:ao.aoRadius,intensity:ao.intensity,distanceFalloff:ao.distanceFalloff,samples:ao.aoSamples,halfRes:ao.halfRes}:null,rings:casters}};
}
function cloudReady(){
  const c=window.__flyComposer?.passes.find(p=>p.uniforms?.phase&&typeof p.driftX==='number'),w=c?.programWarm?.state;
  return !!c?.volumeReady&&(!w?.required||w.status==='ready')&&c.stats?.r25&&c.needsSwap;
}
function assertState(o,s){
  assert.match(o.gpu,/ RTX 5080 /);assert.deepEqual(o.buffer,[width,height]);assert.equal(o.visuals,'enhanced');assert.equal(o.map,'satellite');
  assert.equal(o.quality,'high');assert.equal(o.preset,'high');assert.equal(o.aircraft,s.aircraft);assert.equal(o.cameraMode,s.orbit?'photo':'chase');
  assert.ok(!o.seated && o.terrainSharp && !o.worldLoading && o.boot===100 && o.resident.length && o.visibleTileModels.length);
  if(s.openWater)assert.ok(o.surface.ready>=32&&o.surface.waterCells>0,'Expected mapped bay water');
  else assert.ok(o.settledStreamers.satBuildings.ready>=1&&o.settledStreamers.satSkyline.ready>=1,'Expected city rows');
  assert.equal(o.weather.state,s.wx);assert.ok(o.draws>0);assert.equal(o.livery,'standard');
  assert.ok(o.cloudExecution?.target.framebufferComplete&&o.cloudExecution?.fields.r25&&o.cloudExecution?.volume&&o.cloudExecution.needsSwap,'Cloud compositor did not draw');
  if(o.cloudExecution?.warm?.required)assert.equal(o.cloudExecution.warm.status,'ready');
  if(s.wx==='broken')assert.ok(o.cloudExecution.target.lowerThanHalf>=100&&o.cloudExecution.target.radiating>=100,'Broken clouds missing from their render target');
  if(mode!=='base')for(const [flag,on] of Object.entries(flagSettings)){assert.equal(o.flagOverrides[flag],on);if(allBayFlags.includes(flag))assert.equal(o.pins[flag.slice(4).toLowerCase().replace(/^./,s=>s.toUpperCase())],on);}
  if(mode!=='base'){
    for(const [key,f] of [['bay-paint-','BAY_LIGHT'],['bay-architecture-','BAY_SURFACES'],['bay-water-v','BAY_SURFACES']])assert.equal(o.compiledTags.some(t=>t.startsWith(key)),flagSettings[f],'Rendered program variant '+key);
    for(const key of ['visibleBank','interior','casterBank'])assert.equal(o.activeMarch[key],flagSettings.BAY_CLOUDS,'Live cloud shader variant '+key);
  }
}
async function shoot(browser,s){
  const dir=path.join(out,s.id),man=path.join(dir,'manifest.json');
  fs.mkdirSync(dir,{recursive:true});
  if(fs.existsSync(man)&&pjson(man).complete){
    const old=pjson(man);
    assert.ok(old.mode===mode&&old.origin===origin,'Use a new arm for a different capture configuration');
    assert.ok(!s.movie||stills||old.probe?.nb_read_frames===String(frames),'Use a new arm to record the movie after a stills-only trial');
    assert.equal(flightBuildId(await (await fetch(old.url)).text()),old.build,'The served build changed. Supply a new arm name.');
    console.log('Already measured '+man);return;
  }
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
  const m={scene:s,arm,mode,origin,chrome:browser.version(),recordedAt:new Date().toISOString(),captureScriptSHA256:hash(fs.readFileSync(__filename)),fps,outputSeconds:s.movie&&!stills?12:null,
    method:'Stock Playwright Chrome/D3D11 Enhanced Satellite rendering, native canvas readback, fixed time and unmodified FlightModel stick integration at 30 Hz; no image grade. Appearance evidence, not real-time throughput.',errors:[],failedProviders:{}};
  let encoder,closed=false;
  try{
    await page.addInitScript(init);
    page.on('pageerror',e=>m.errors.push(e.message));page.on('console',msg=>{if(msg.type()==='error'&&/WebGLProgram|GLSL|Shader Error|CONTEXT_LOST/i.test(msg.text()))m.errors.push(msg.text().slice(0,800));});
    page.on('response',r=>{if(r.status()>=400){const u=new URL(r.url());const key=u.host+' '+r.status();m.failedProviders[key]=(m.failedProviders[key]||0)+1;}});
    page.on('requestfailed',r=>{const u=new URL(r.url());if(r.failure()?.errorText!=='net::ERR_ABORTED'){const key=u.host+' '+r.failure()?.errorText;m.failedProviders[key]=(m.failedProviders[key]||0)+1;}});
    await page.route('**/api/aircraft?**',r=>r.fulfill({json:{ac:[],total:0,now:Date.parse(s.utc)/1000,source:'matched empty traffic'}}));
    await page.route('**/api/weather**',r=>r.fulfill({json:{found:false}}));
    const u=new URL(origin);Object.entries({at:[s.lat,s.lon,Math.round(s.altM/.3048)].join(','),aircraft:s.aircraft,sunUtc:s.utc,weather:s.wx,graphicsReview:'1'}).forEach(([k,v])=>u.searchParams.set(k,v));
    if(mode!=='base')u.searchParams.set('flags',flagQuery);
    m.url=u.href; console.log('Opening '+s.id+' '+u);
    const response=await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:120000});
    m.build=flightBuildId(await response.text());assert.ok(m.build);if(mode==='base')assert.equal(m.build,baselineBuildId);
    await page.waitForFunction(()=>window.__flyStore?.getState().screen==='flight'&&window.__flyBoot?.pct===100,undefined,{timeout:180000});
    await page.evaluate(stage,s);
    await page.waitForFunction(()=>window.__fly.terraStats?.sharp&&!window.__fly.worldLoading&&!document.querySelector('[data-testid="warp-hold"],[data-testid="boot-screen"],[data-testid="boot-strip"]'),undefined,{timeout:150000});
    if(s.orbit){
      await page.evaluate(()=>window.__flyStore.getState().setCameraMode('photo'));
      await page.waitForFunction(()=>window.__fly.photoRig?._initialized&&window.__fly.input.photoLook);
      await page.evaluate(([yaw,pitch,dist])=>{const r=window.__fly,p=r.photoRig,d=Math.PI/180;r.input.addLook(-(yaw*d-p._look.yaw)/6,-(pitch*d-p._look.pitch)/3);p._distTarget=dist;},s.orbit);
      await page.waitForFunction(([yaw,pitch,dist])=>{const p=window.__fly.photoRig.telemetry(),d=Math.PI/180;return Math.abs(p.yaw-yaw*d)<.002&&Math.abs(p.pitch-pitch*d)<.002&&Math.abs(dist-p.dist)<.11;},s.orbit);
    }
    await page.waitForFunction(wx=>window.__fly.weather.wx.state===wx,s.wx);
    await page.waitForTimeout(4000);await page.waitForFunction(captureStreamersSettled,undefined,{timeout:90000,polling:250});
    await page.waitForFunction(()=>window.__fly.earthSurface?.ready>=32&&window.__fly.earthSurface?.pending===0,undefined,{timeout:90000,polling:250});
    await page.waitForFunction(cloudReady,undefined,{timeout:150000,polling:250});
    const sourceArm=process.env.BISCAYNE_CAMERA_REFERENCE_ARM;
    if(sourceArm){
      assert.match(sourceArm,/^[\w-]+$/);
      const refDir=path.join(path.dirname(out),sourceArm,s.id),trackFile=path.join(refDir,'track.json'),ref=pjson(path.join(refDir,'manifest.json'));
      assert.ok(ref.complete&&ref.scene.id===s.id&&ref.frames===(s.movie?frames:1));
      m.cameraReplay={sourceArm,sourceBuild:ref.build,trackSha256:hash(fs.readFileSync(trackFile)),cloudAdvection:'Original projected wind offset at each shutter',at:'Stock '+(s.orbit?'Photo':'chase')+' rig output before the -50 FlyScene camera rebase and rendering passes'};
      await page.evaluate(rows=>{window.__bayTake.cameraReference=rows;},pjson(trackFile));
    }
    await page.evaluate(hold);
    for(let i=0;i<90;i+=6) await page.evaluate(()=>{for(let j=0;j<6;j++)window.__bayTake.advance();});
    const shot=await page.evaluate(()=>window.__bayTake.advance(0,'image/png'));
    fs.writeFileSync(path.join(dir,'still.png'),Buffer.from(shot,'base64'));
    m.first=await page.evaluate(observe);write(man,m);assertState(m.first,s);assert.deepEqual(m.errors,[]);
    const tileArm=process.env.BISCAYNE_MATCH_VISIBLE_TILE_ARM;
    if(tileArm){
      assert.match(tileArm,/^[\w-]+$/);
      const ref=pjson(path.join(path.dirname(out),tileArm,s.id,'manifest.json'));
      m.tileReference={sourceArm:tileArm,sourceBuild:ref.build,identicalInitialIDs:isSameTiles(m.first,ref.first)};
      assert.ok(m.tileReference.identicalInitialIDs,'The streamer selected a different terrain LOD; preserve this diagnostic.');
    }
    console.log('Native image: '+path.join(dir,'still.png')+' ('+m.first.gpu+')');
    await page.screenshot({path:path.join(dir,'hud.png'),timeout:30000});
    if(process.env.BISCAYNE_FACADE_DIAGNOSTIC==='1'){
      assert.ok(['airliner','overhead'].includes(s.id)&&mode!=='on'&&!['before','after','repeat','off'].includes(arm));
      const {inspectAirlinerGeometry}=require('./airliner-geometry.cjs');
      const evidence=await page.evaluate(inspectAirlinerGeometry);
      write(path.join(dir,'geometry.json'),evidence);m.facadeDiagnostic='geometry.json';
    }
    if(process.env.BISCAYNE_RECEIVER_PROOF==='1'){
      // Explicitly isolated diagnostic boot only. No draws are added to an
      // accepted movie or normal still. Retain the first and last depth tests.
      assert.ok(stills&&s.id==='broken'&&mode==='on'&&!['before','after','off','repeat'].includes(arm));
      const {measureAircraftReceiver}=require('./receiver-proof.cjs');
      const entry=await page.evaluate(measureAircraftReceiver);
      for(let i=1;i<frames;i+=6)await page.evaluate(({i,n})=>{for(let j=i;j<Math.min(n,i+6);j++)window.__bayTake.advance(j);},{i,n:frames});
      const exit=await page.evaluate(measureAircraftReceiver);
      assert.ok(entry?.groups.sunFacing.n>0&&exit?.groups.sunFacing.n>0&&entry.groups.awayFacing.n>0&&exit.groups.awayFacing.n>0,'The diagnostic must see actual aircraft surfaces at both shutters');
      const data={scene:s.id,build:m.build,frames:[0,frames-1],entry,exit};
      write(path.join(dir,'receiver.json'),data);m.receiverProof={file:'receiver.json',frames:data.frames,method:'Separate test boot. No file from this arm is used as a delivered movie.'};
    }
    if(s.movie&&!stills){
      const mp4=path.join(dir,'flight.mp4'),fileLog=fs.openSync(path.join(dir,'encode.log'),'w');
      encoder=spawn('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-y','-f','image2pipe','-vcodec','mjpeg','-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','veryfast','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',mp4],{windowsHide:true,stdio:['pipe','ignore',fileLog]});fs.closeSync(fileLog);
      const exited=new Promise((resolve,reject)=>{encoder.once('exit',c=>{closed=true;c?reject(Error('ffmpeg exit '+c)):resolve();});encoder.once('error',reject);});
      // The saved PNG is lossless. The movie uses that image at frame zero and
      // native canvas reads thereafter. JPEG staging and H.264 encoding are lossy.
      const frame=await require('sharp')(Buffer.from(shot,'base64')).jpeg({quality:97,chromaSubsampling:'4:4:4'}).toBuffer();
      const send=b=>new Promise((res,rej)=>encoder.stdin.write(b,e=>e?rej(e):res()));
      await send(frame);
      for(let i=1;i<frames;i++){
        const jpg=await page.evaluate(i=>window.__bayTake.advance(i,'image/jpeg'),i);
        await send(Buffer.from(jpg,'base64'));
        if(i%120===0)console.log(s.id+' '+i+'/'+frames);
      }
      encoder.stdin.end();await exited;
      m.probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,width,height,pix_fmt,avg_frame_rate,nb_read_frames,duration','-of','json',mp4],{encoding:'utf8',windowsHide:true})).streams[0];
      assert.equal(+m.probe.nb_read_frames,frames);assert.equal(+m.probe.duration,12);
      assert.equal(m.probe.width,width);assert.equal(m.probe.height,height);m.videoSha256=hash(fs.readFileSync(mp4));
    }
    m.last=await page.evaluate(observe);
    const track=await page.evaluate(()=>window.__bayTake.states);
    if(tileArm){
      const ref=pjson(path.join(path.dirname(out),tileArm,s.id,'manifest.json'));
      // A still captured from a flight recipe has only its first shutter.
      // The last terrain in the reference movie is hundreds of metres away.
      assert.ok(track.length===1||track.length===ref.frames,'Unsupported partial flight for terrain comparison');
      m.tileReference.finalReferenceShutter=track.length-1;
      m.tileReference.identicalFinalIDs=isSameTiles(m.last,track.length===1?ref.first:ref.last);
      assert.ok(m.tileReference.identicalFinalIDs,'The streamer ended on a different terrain LOD.');
    }
    write(path.join(dir,'track.json'),track);
    m.frames=track.length;m.trackSha256=hash(fs.readFileSync(path.join(dir,'track.json')));
    m.distanceMetres=track.length<2?0:Math.hypot(...track.at(-1).position.map((v,i)=>(v-track[0].position[i])*(i===1?1:Math.cos(s.lat*Math.PI/180))));
    assert.ok(track.every(x=>!x.loading&&x.buffer[0]===width&&x.buffer[1]===height));if(track.length>1)assert.ok(m.distanceMetres>200);
    if(s.id==='overhead' && mode==='base'){
      const diag=await page.evaluate(()=>{const q=window.__bayTake,changed=[];for(const key of ['satBuildings','satSkyline'])q.r[key]?.object?.traverse(o=>{if(o.isMesh && o.receiveShadow){changed.push(o);o.receiveShadow=false;}});
        const png=q.advance(-1,'image/png');for(const m of changed)m.receiveShadow=true;return {count:changed.length,png};});
      m.shadowDiagnostic={meshes:diag.count};fs.writeFileSync(path.join(dir,'diagnostic-no-city-receive.png'),Buffer.from(diag.png,'base64'));
    }
    assert.deepEqual(m.errors,[]);m.stillSha256=hash(fs.readFileSync(path.join(dir,'still.png')));m.complete=true;console.log('Complete '+s.id+' '+(m.distanceMetres||0).toFixed(0)+'m');
  }catch(e){m.failure=e.stack;console.error(s.id+' '+e.stack);process.exitCode=1;}
  finally{if(encoder&&!closed)encoder.kill();write(man,m);await page.close();}
}
module.exports={shoot,init,stage,observe,assertState,cloudReady,scenes,flags,flagQuery,reviewRoot,origin,out,arm,mode,width,height,fps,frames};
if(require.main===module)(async()=>{const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist']});try{for(const s of scenes)await shoot(b,s);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
