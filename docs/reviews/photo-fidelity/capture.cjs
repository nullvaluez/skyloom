// Native production game evidence. All scene and camera construction stays in the game.
// Photographic validation, based on the original matched stock-game shutter.
// node docs/reviews/photo-fidelity/capture.cjs <origin> <new arm> <base|off|on> [comma-separated scene IDs] [stills]
const fs = require('node:fs');
const path = require('node:path');
const {spawn, execFileSync} = require('node:child_process');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {flightBuildId} = require('../../../scripts/fidelity-run-meta.cjs');
const {captureStreamersSettled} = require('../../../scripts/graphics-capture-census.cjs');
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
const flags=(process.env.FLY_PHOTO_FLAGS||'BAY_LIGHT,BAY_SURFACES,BAY_CLOUDS').split(',');
const tone=process.env.PHOTO_REVIEW_TONE||null;assert.ok(!tone||['AgX','ACES','Neutral'].includes(tone));
async function setReviewTone(page){if(tone)await page.addInitScript(v=>{window.__flyToneOverride=v;},tone);}
assert.ok(flags.every(k=>/^[A-Z][A-Z0-9_]*$/.test(k)));
const allBayFlags=['BAY_LIGHT','BAY_SURFACES','BAY_CLOUDS'];
const otherPins=process.env.FLY_PHOTO_PIN_INACTIVE==='1'?['PHOTO_LIGHT','PHOTO_CLOUDS','PHOTO_SURFACES']:[];
const flagSettings=Object.fromEntries([...new Set([...flags,...allBayFlags,...otherPins])].map(k=>[k,mode==='on'&&flags.includes(k)]));
const flagQuery=Object.entries(flagSettings).map(([k,on])=>on?k:'-'+k).join(',');
const daylight='2026-09-22T19:20:41.832Z', sunset='2026-09-22T22:42:11.177Z';
const scenes=[
  {id:'daylight',...poses['miami-causeway'],aircraft:'prop',utc:daylight,wx:'baseline',turn:.14,movie:true},
  {id:'broken',...poses['miami-bay'],altM:1650,headingDeg:310,orbit:[-30,9,33],aircraft:'prop',utc:daylight,wx:'broken',turn:.18,movie:true},
  {id:'sunset',...poses['miami-bay'],headingDeg:203,orbit:[63,4,29],aircraft:'prop',utc:sunset,wx:'few',turn:-.16,movie:true},
  {id:'airliner',lat:25.7656,lon:-80.1871,altM:215,headingDeg:72,orbit:[-102,10,72],aircraft:'airliner',utc:daylight,wx:'baseline',turn:0},
  {id:'overhead',...poses['miami-overhead'],orbit:[34,79,31],aircraft:'prop',utc:daylight,wx:'baseline',turn:0},
  {id:'edge',...poses['miami-bay'],altM:1650,headingDeg:310,orbit:[-30,-4,33],aircraft:'prop',utc:daylight,wx:'broken',turn:0,supplemental:true},
  {id:'high-ridge',lat:39.916,lon:-105.318,altM:8200,headingDeg:285,orbit:[-12,12,85],aircraft:'airliner',utc:'2026-09-22T19:20:41.832Z',wx:'few',turn:0,terrainStudy:true,
    study:'Denver foothills looking across the Colorado Front Range from 8.2 km ASL; terrain contrast and multiple ridge distances.'},
  {id:'low-bay',lat:25.7489,lon:-80.158,altM:65,headingDeg:277,aircraft:'prop',utc:daylight,wx:'baseline',turn:0,
    study:'Normal low chase, 65 m above the bay; shoreline, bridge approach and lit water at player scale.'},
  {id:'cloud-portrait',lat:25.7623,lon:-80.1743,altM:1320,headingDeg:247,orbit:[45,8,25],aircraft:'prop',utc:daylight,wx:'broken',turn:0,
    study:'Reference 6, tight rear-quarter on the Skylark beneath the cloud base, urban terrain behind the wing.'},
  {id:'cloud-bank',lat:25.7623,lon:-80.1743,altM:1560,headingDeg:266,orbit:[28,1,25],aircraft:'prop',utc:daylight,wx:'broken',leadTurn:-.105,turn:0,
    study:'Reference 6, left bank at the edge of the deck, stock rear-quarter lens with the near wing against sky.'},
  {id:'clear-port',lat:25.7656,lon:-80.1871,altM:215,headingDeg:72,orbit:[-102,10,72],aircraft:'airliner',utc:daylight,wx:'clear',turn:0,
    study:'Explicit clear-weather control over the close waterfront, identical airframe and camera to the fair daylight run.'},
  {id:'banked-stratoliner',lat:25.7695,lon:-80.1779,altM:220,headingDeg:135,orbit:[110,12,77],aircraft:'airliner',utc:daylight,wx:'clear',turn:0,leadTurn:.38,
    study:'Reference 1, a banked Stratoliner over real Biscayne water with the Miami waterfront behind its engine and belly.'},
  {id:'overcast-city',lat:25.7623,lon:-80.1743,altM:600,headingDeg:266,orbit:[28,1,25],aircraft:'prop',utc:daylight,wx:'overcast',leadTurn:-.105,turn:0,
    study:'Below the overcast deck in the urban bay; diffuse illumination on the same banked wing.'},
  {id:'city-sun',lat:25.76671,lon:-80.1905,altM:420,headingDeg:205,orbit:[63,2,25],aircraft:'prop',utc:'2026-09-22T23:02:00.000Z',wx:'few',leadTurn:.105,turn:0,
    study:'Reference 7, a naturally banked and backlit Skylark looking west along the Miami River and city.'},
  {id:'twilight',lat:25.7656,lon:-80.1871,altM:215,headingDeg:72,orbit:[-102,10,72],aircraft:'airliner',utc:'2026-09-22T23:28:00.000Z',wx:'few',turn:0,
    study:'The waterfront after sunset, at civil twilight. Look away from the previous solar highlight to compare reflected sky and shadow legibility.'},
  // Additional ref-7 composition, independent of the fixed three routes. The bay
  // extends toward the evening sun here, with several kilometres of real water.
  {id:'sunline',lat:25.6815,lon:-80.1770,altM:155,headingDeg:205,
    orbit:[Number(process.env.BISCAYNE_HERO_YAW||62.3),Number(process.env.BISCAYNE_HERO_PITCH||-.8),25],
    aircraft:'prop',utc:process.env.BISCAYNE_HERO_UTC||'2026-09-22T23:00:00.000Z',wx:'few',
    leadTurn:.105,turn:0,movie:true,openWater:true,supplemental:true},
].filter(s=>!selected || selected==='all' ? !s.supplemental : selected.split(',').includes(s.id));
if(selected && selected!=='all')scenes.sort((a,b)=>selected.split(',').indexOf(a.id)-selected.split(',').indexOf(b.id));
assert.ok(scenes.length);
const reviewRoot=path.resolve(process.env.FLY_PHOTO_REVIEW_DIR||'.graphics-review/photo-fidelity');
const out=path.join(reviewRoot,arm);
const pjson=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const write=(file,data)=>fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const captureScriptSHA256=hash(fs.readFileSync(__filename));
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
        near:r.satBuildings?.stats.ready??0,far:r.satSkyline?.stats.ready??0,sharp:r.terraStats.sharp,loading:!!r.worldLoading,
        ...(q.cameraReference?{cameraMatrixWorld:r.camera.matrixWorld.toArray(),projection:r.camera.projectionMatrix.toArray()}:{}),
        observedShaderTime:q.shaderClocks(),aircraftSunTransmission:r.immersiveClouds?.aircraftSunTransmission??null,
        exposure:r.photoLighting?.exposure??null,exposureStops:r.photoLighting?.exposureStops??r.photoLighting?.stops??null,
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
  const keyParts=k=>(k||'').match(/\b(?:bay|photo)[-_][\w-]{2,64}/gi)||[];
  for(const p of gl.info.programs||[]){for(const t of keyParts(p.cacheKey))tags.add(t);for(const shader of [p.fragmentShader,p.vertexShader]){
    if(!shader)continue;
    try{const source=ctx.getShaderSource(shader)||'';for(const t of [...source.matchAll(/\b(?:uBay[A-Z]\w*|bay[A-Z]\w*|BAY_[A-Z_]+|uPhoto[A-Z]\w*|photo[A-Z]\w*|PHOTO_[A-Z_]+)\b/g)].slice(0,320))code.add(t[0]);}catch{}
  }}
  const pins=Object.fromEntries(['Light','Surfaces','Clouds'].map(k=>[k,window['__flyBay'+k+'Override']?.enabled??null]));
  const photoPins=Object.fromEntries(['Light','Surfaces','Clouds'].map(k=>[k,window['__flyPhoto'+k+'Override']?.enabled??null]));
  const V=r.flight.pos.constructor,dir=r.camera.getWorldDirection(new V()),ce=Math.sqrt(1-r.sun.sinEl*r.sun.sinEl),sun=new V(-Math.sin(r.sun.az)*ce,r.sun.sinEl,Math.cos(r.sun.az)*ce);
  const ll=r.engine.worldToGeo(r.flight.pos),ground=r.engine.getGroundAt(ll.x,ll.y),composer=window.__flyComposer;
  const targets=['inputBuffer','outputBuffer','readBuffer','writeBuffer'].map(key=>{const t=composer?.[key];return t?.texture?{key,w:t.width,h:t.height,type:t.texture.type,colorSpace:t.texture.colorSpace,format:t.texture.format}:null;}).filter(Boolean);
  const plain=(v,depth=0)=>{if(v==null||['boolean','number','string'].includes(typeof v))return v;if(depth>3)return null;if(v.isTexture)return {texture:v.name||v.type};if(v.toArray&&typeof v.toArray==='function')return v.toArray();if(Array.isArray(v)||ArrayBuffer.isView(v))return Array.from(v).slice(0,32).map(x=>plain(x,depth+1));return Object.fromEntries(Object.entries(v).filter(([k,x])=>typeof x!=='function').slice(0,70).map(([k,x])=>[k,plain(x,depth+1)]));};
  const photographic={heightMSLMetres:ll.z,groundAtAircraft:ground,actualAGLMetres:ground&&Number.isFinite(ground.elev)?ll.z-ground.elev:null,
    cameraForward:dir.toArray(),sunDirection:sun.toArray(),viewToSunDeg:Math.acos(Math.max(-1,Math.min(1,dir.dot(sun))))*180/Math.PI,
    sunElevationDeg:Math.asin(r.sun.sinEl)*180/Math.PI,near:r.camera.near,far:r.camera.far,outputColorSpace:gl.outputColorSpace,rendererToneMapping:gl.toneMapping,rendererExposure:gl.toneMappingExposure,
    composerTargets:targets,tone:composer?.passes?.flatMap(p=>p.effects||[]).filter(e=>e.name==='ToneMappingEffect').map(e=>({mode:e.mode,defines:Object.fromEntries(e.defines)})),
    passOrder:composer?.passes?.map(p=>({pass:p.name||p.constructor.name,enabled:p.enabled,screen:p.renderToScreen,effects:p.effects?.map?.(e=>e.name||e.constructor.name)})),
    glTimerQueryAvailable:!!ctx.getExtension('EXT_disjoint_timer_query_webgl2'),photoPins,toneOverride:window.__flyToneOverride??null,photoLighting:plain(r.photoLighting)??null,
    irradianceProbe:plain(r.cinemaIBL)??null,photoContactHardening:plain(r.cinemaShadows)??null,photoClouds:plain(r.photoClouds)??null,photoSurfaces:plain(r.photoSurfaces)??null};
  const casters={};
  for(const name of ['satBuildings','satSkyline']){
    const v={meshes:0,visibleMeshes:0,visibleCasters:0,visibleReceivers:0,totalCasters:0,totalReceivers:0};
    r[name]?.object?.traverse(m=>{if(!m.isMesh)return;v.meshes++;v.totalCasters+=+m.castShadow;v.totalReceivers+=+m.receiveShadow;
      let visible=true;for(let a=m;a;a=a.parent)visible=visible&&a.visible!==false;
      if(visible){v.visibleMeshes++;v.visibleCasters+=+m.castShadow;v.visibleReceivers+=+m.receiveShadow;}});casters[name]=v;
  }
  const ao=r.aoPass?.configuration;
  const makeCount=()=>({chunks:0,banks:0,units:0,triangles:0}),roofPlant={loaded:makeCount(),inFrustum:makeCount(),worldRenderList:makeCount(),method:'Host tile mesh bounding sphere in actual camera frustum. The submitted bucket is an independent check on Three world render-list membership. Totals count whole chunks, not individual visible plant triangles.'};
  const proj=r.camera.projectionMatrix.clone().multiply(r.camera.matrixWorldInverse).elements,row=i=>[proj[i],proj[4+i],proj[8+i],proj[12+i]],plus=(a,b,k)=>a.map((x,j)=>x+k*b[j]);
  const planes=[plus(row(3),row(0),1),plus(row(3),row(0),-1),plus(row(3),row(1),1),plus(row(3),row(1),-1),plus(row(3),row(2),-1),gl.capabilities.reversedDepthBuffer?row(2):plus(row(3),row(2),1)];
  const renderList=gl.renderLists?.get(q.root,0),listed=new Set([...(renderList?.opaque||[]),...(renderList?.transmissive||[]),...(renderList?.transparent||[])].map(v=>v.object));
  const add=(bucket,meta)=>{bucket.chunks++;for(const k of ['banks','units','triangles'])bucket[k]+=meta[k]||0;};
  for(const c of r.satBuildings?.chunks?.values()||[]){const m=c.mesh,p=c.meta?.photoRoofPlant;if(!m||!p)continue;
    add(roofPlant.loaded,p);const bs=m.geometry?.boundingSphere;if(!bs)continue;const ctr=bs.center.clone().applyMatrix4(m.matrixWorld),rad=bs.radius*m.matrixWorld.getMaxScaleOnAxis();
    let visible=true;for(let o=m;o&&visible;o=o.parent)visible=o.visible!==false;
    if(visible&&planes.every(([a,b,c,d])=>a*ctr.x+b*ctr.y+c*ctr.z+d>=-rad*Math.hypot(a,b,c)))add(roofPlant.inFrustum,p);if(listed.has(m))add(roofPlant.worldRenderList,p);
  }
  photographic.roofPlant=roofPlant;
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
    flagOverrides:window.__flyUrlFlags??{},pins,photographic,compiledTags:[...tags].sort(),compiledBaySymbols:[...code].sort(),
    activeMarch:{photoField:!!cloud?.r25?.march?.fragmentShader?.includes('float photoHG('),photoCaster:!!cloud?.r25?.composite?.fragmentShader?.includes('photoColumn'),weatherTexture:!!cloud?.photoWeather,visibleBank:!!cloud?.r25?.march?.fragmentShader?.includes('vec4 caps='),interior:!!cloud?.r25?.march?.fragmentShader?.includes('float skyAccess='),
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
  if(s.terrainStudy)assert.ok(o.resident.length>0&&o.visibleTileModels.length>0,'Expected real high-altitude terrain');
  else if(s.openWater)assert.ok(o.surface.ready>=32&&o.surface.waterCells>0,'Expected mapped bay water');
  else assert.ok(o.settledStreamers.satBuildings.ready>=1&&o.settledStreamers.satSkyline.ready>=1,'Expected city rows');
  assert.equal(o.weather.state,s.wx);assert.ok(o.draws>0);assert.equal(o.livery,'standard');
  assert.ok(o.cloudExecution?.target.framebufferComplete&&o.cloudExecution?.fields.r25&&o.cloudExecution?.volume&&o.cloudExecution.needsSwap,'Cloud compositor did not draw');
  if(o.cloudExecution?.warm?.required)assert.equal(o.cloudExecution.warm.status,'ready');
  if(s.wx==='broken')assert.ok(o.cloudExecution.target.lowerThanHalf>=100&&o.cloudExecution.target.radiating>=100,'Broken clouds missing from their render target');
  if(mode!=='base')for(const [flag,on] of Object.entries(flagSettings)){assert.equal(o.flagOverrides[flag],on);const [family,name]=flag.split('_'),pins=family==='PHOTO'?o.photographic.photoPins:o.pins;assert.equal(pins[name.toLowerCase().replace(/^./,s=>s.toUpperCase())],on);}
  if(mode!=='base'){
    for(const [key,enabled] of [['bay-paint-',flagSettings.BAY_LIGHT&&!flagSettings.PHOTO_LIGHT],['photo-finish-',!!flagSettings.PHOTO_LIGHT],['bay-architecture-',flagSettings.BAY_SURFACES],['bay-water-v',flagSettings.BAY_SURFACES],['photo-surfaces-building-',!!flagSettings.PHOTO_SURFACES],['photo-surfaces-water-',!!flagSettings.PHOTO_SURFACES]])assert.equal(o.compiledTags.some(t=>t.startsWith(key)),enabled,'Rendered program variant '+key);
    if(flagSettings.PHOTO_LIGHT){assert.equal(o.photographic.photoLighting?.enabled,true,'Live physical irradiance');assert.ok(o.photographic.photoLighting.groundSkyIrradiance.every(Number.isFinite),'Sky irradiance');assert.equal(o.photographic.tone?.[0].mode,({AgX:7,ACES:6,Neutral:8}[tone||'AgX']),'Actual tone curve');}
    if(flagSettings.PHOTO_CLOUDS)for(const k of ['photoField','photoCaster','weatherTexture'])assert.equal(o.activeMarch[k],true,'Photographic cloud '+k);
    else for(const key of ['visibleBank','interior','casterBank'])assert.equal(o.activeMarch[key],flagSettings.BAY_CLOUDS,'Live cloud shader variant '+key);
  }
}
async function shoot(browser,s){
  const dir=path.join(out,s.id),man=path.join(dir,'manifest.json');
  const n=Number(process.env.FLY_PHOTO_STUDY_FRAMES||frames);
  assert.ok(Number.isInteger(n)&&n>=30&&n<=360&&(n===360||((/^(march-|diagnostic-)/.test(arm)||arm==='checkpoint-motion')&&s.movie&&!stills)),'Short films are for isolated review arms');
  fs.mkdirSync(dir,{recursive:true});
  if(fs.existsSync(man)&&!pjson(man).complete){const previous=pjson(man);if(previous.failure)write(path.join(dir,'attempt-'+String(previous.recordedAt||Date.now()).replace(/[^\dA-Za-z]/g,'-')+'.json'),previous);}
  if(fs.existsSync(man)&&pjson(man).complete){
    const old=pjson(man);
    assert.ok(old.mode===mode&&old.origin===origin,'Use a new arm for a different capture configuration');
    assert.ok(!s.movie||stills||old.probe?.nb_read_frames===String(n),'Use a new arm to record the movie after a stills-only trial');
    assert.equal(flightBuildId(await (await fetch(old.url)).text()),old.build,'The served build changed. Supply a new arm name.');
    console.log('Already measured '+man);return;
  }
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
  const m={scene:s,arm,mode,origin,chrome:browser.version(),recordedAt:new Date().toISOString(),captureScriptSHA256,fps,outputSeconds:s.movie&&!stills?n/fps:null,
    method:'Stock Playwright Chrome/D3D11 Enhanced Satellite rendering, native canvas readback, fixed time and unmodified FlightModel stick integration at 30 Hz; no image grade. Appearance evidence, not real-time throughput.',errors:[],failedProviders:{}};
  let encoder,closed=false;
  try{
    await page.addInitScript(init);await setReviewTone(page);
    m.chromeArguments=process.env.FLY_PHOTO_NO_WATCHDOG==='1'?['--use-angle=d3d11','--ignore-gpu-blocklist','--disable-gpu-watchdog']:['--use-angle=d3d11','--ignore-gpu-blocklist'];
    await page.exposeFunction('__photoContextEvent',e=>{(m.contextEvents??=[]).push(e);console.error(JSON.stringify(e));write(path.join(dir,'context-events.json'),m.contextEvents);});
    await page.addInitScript(()=>{for(const name of ['webglcontextlost','webglcontextrestored'])document.addEventListener(name,e=>{
      const r=window.__fly;window.__photoContextEvent({name,t:performance.now(),message:e.statusMessage,cloud:r?.cloudWarm?.status,critical:r?.criticalTerrain?.status,buffer:[e.target.width,e.target.height]});},true);});
    page.on('pageerror',e=>{if(m.errors.length<3)console.error('Game error: '+e.message);if(m.errors.length<40)m.errors.push(e.message);});page.on('console',msg=>{if(msg.type()==='error'&&/WebGLProgram|GLSL|Shader Error|CONTEXT_LOST/i.test(msg.text())){const t=msg.text().slice(0,3600);if(m.errors.length<3)console.error(t);if(m.errors.length<40)m.errors.push(t);}});
    page.on('response',r=>{if(r.status()>=400){const u=new URL(r.url());const key=u.host+' '+r.status();m.failedProviders[key]=(m.failedProviders[key]||0)+1;}});
    page.on('requestfailed',r=>{const u=new URL(r.url());if(r.failure()?.errorText!=='net::ERR_ABORTED'){const key=u.host+' '+r.failure()?.errorText;m.failedProviders[key]=(m.failedProviders[key]||0)+1;}});
    await page.route('**/api/aircraft?**',r=>r.fulfill({json:{ac:[],total:0,now:Date.parse(s.utc)/1000,source:'matched empty traffic'}}));
    await page.route('**/api/weather**',r=>r.fulfill({json:{found:false}}));
    // Some low water starts are held by the front-door deep link. Enter at
    // cruise height first, then use warpToGeo for the true 65 m shutter.
    m.entryAltitudeM=Math.max(155,s.altM);
    const u=new URL(origin);Object.entries({at:[s.lat,s.lon,Math.round(m.entryAltitudeM/.3048)].join(','),aircraft:s.aircraft,sunUtc:s.utc,weather:s.wx,graphicsReview:'1'}).forEach(([k,v])=>u.searchParams.set(k,v));
    if(mode!=='base')u.searchParams.set('flags',flagQuery);
    m.url=u.href; console.log('Opening '+s.id+' '+u);
    const response=await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:120000});
    m.build=flightBuildId(await response.text());assert.ok(m.build);if(mode==='base')assert.equal(m.build,baselineBuildId);
    await page.waitForFunction(()=>window.__flyStore?.getState().screen==='flight'&&window.__flyBoot?.pct===100,undefined,{timeout:180000});
    await page.evaluate(stage,s);
    if(arm==='checkpoint-motion'){const diagnostics=async()=>{try{console.log('Checkpoint world '+JSON.stringify(await page.evaluate(()=>{const r=window.__fly;return {sharp:r.terraStats?.sharp,loading:r.worldLoading,critical:r.criticalTerrain?.status,program:r.cloudWarm,drawn:r.immersiveClouds?.r25,sun:[r.sun.az,r.sun.sinEl],geo:r.engine.worldToGeo(r.flight.pos).toArray(),photo:r.photoLighting?.enabled,draws:window.__bayTake.renderer.__flyMainDraw?.frames};})));}catch{}};await diagnostics();const timer=setInterval(diagnostics,20000);timer.unref();page.once('close',()=>clearInterval(timer));}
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
    if(process.env.FLY_PHOTO_TRIAL_MARCH)m.experimentalMarch=await require('./march-study.cjs').applyStudy(page,arm,m.build);
    if(flagSettings.PHOTO_LIGHT)await page.waitForFunction(()=>{const p=window.__fly.photoLighting;return p?.enabled&&Math.abs(p.targetStops-p.stops)<.01;},null,{timeout:35000,polling:150});
    const sourceArm=process.env.FLY_PHOTO_CAMERA_ARM;
    if(sourceArm){
      assert.match(sourceArm,/^[\w-]+$/);
      const refDir=path.join(path.dirname(out),sourceArm,s.id),trackFile=path.join(refDir,'track.json'),ref=pjson(path.join(refDir,'manifest.json'));
      assert.ok(ref.complete&&ref.scene.id===s.id&&ref.frames===(s.movie?frames:1));
      m.cameraReplay={sourceArm,sourceBuild:ref.build,trackSha256:hash(fs.readFileSync(trackFile)),cloudAdvection:'Original projected wind offset at each shutter',at:'Stock '+(s.orbit?'Photo':'chase')+' rig output before the -50 FlyScene camera rebase and rendering passes'};
      await page.evaluate(rows=>{window.__bayTake.cameraReference=rows;},pjson(trackFile));
    }
    await page.evaluate(hold);
    for(let i=0;i<90;i+=6) await page.evaluate(()=>{for(let j=0;j<6;j++)window.__bayTake.advance();});
    const toneStudy=process.env.FLY_PHOTO_TONE_STUDY==='1';
    if(toneStudy){assert.ok(stills&&flagSettings.PHOTO_LIGHT&&arm.startsWith('tone-'));await page.evaluate(require('./tone-sample.cjs').takeToneInput);}
    const shot=await page.evaluate(()=>window.__bayTake.advance(0,'image/png'));
    fs.writeFileSync(path.join(dir,'still.png'),Buffer.from(shot,'base64'));
    m.first=await page.evaluate(observe);if(flagSettings.PHOTO_CLOUDS)m.first.cloudIBL=await page.evaluate(require('./cloud-ibl-proof.cjs').inspectCloudIBL);
    if(sourceArm){const reference=pjson(path.join(reviewRoot,sourceArm,s.id,'manifest.json'));assert.deepEqual(m.first.weather,reference.first.weather,'Weather state differs from original at first shutter');}
    write(man,m);assertState(m.first,s);assert.deepEqual(m.errors,[]);
    const tileArm=process.env.FLY_PHOTO_MATCH_VISIBLE_TILE_ARM;
    if(tileArm){
      assert.match(tileArm,/^[\w-]+$/);
      const ref=pjson(path.join(path.dirname(out),tileArm,s.id,'manifest.json'));
      m.tileReference={sourceArm:tileArm,sourceBuild:ref.build,identicalInitialIDs:isSameTiles(m.first,ref.first)};
      assert.ok(m.tileReference.identicalInitialIDs,'The streamer selected a different terrain LOD; preserve this diagnostic.');
    }
    console.log('Native image: '+path.join(dir,'still.png')+' ('+m.first.gpu+')');
    await page.screenshot({path:path.join(dir,'hud.png'),timeout:30000});
    if(toneStudy){
      const probe=await page.evaluate(require('./tone-sample.cjs').sampleTones);m.toneStudy={info:probe.info,settings:probe.settings,images:{}};
      const native=await require('sharp')(Buffer.from(shot,'base64')).removeAlpha().raw().toBuffer();
      for(const [name,data] of Object.entries(probe.images)){const buf=Buffer.from(data,'base64'),file=name+'.png';fs.writeFileSync(path.join(dir,file),buf);
        const rgb=await require('sharp')(buf).removeAlpha().raw().toBuffer();assert.equal(rgb.length,native.length);let mae=0;for(let i=0;i<rgb.length;i++)mae+=Math.abs(rgb[i]-native[i]);mae/=rgb.length;m.toneStudy.images[name]={file,sha256:hash(buf),meanAbsoluteRGBvsOriginalShutter:mae};}
      write(path.join(dir,'tone.json'),m.toneStudy);
      assert.ok(m.toneStudy.images[tone||'AgX'].meanAbsoluteRGBvsOriginalShutter<2,'Replayed default display differs from the native renderer');
      if(process.env.FLY_PHOTO_SKY_DIAGNOSTIC==='1'&&s.id==='sunset'){
       const z=await page.evaluate(require('./sky-diagnostic.cjs').sampleFarLayers),folder=path.join(dir,'sky-diagnostic');fs.mkdirSync(folder,{recursive:true});
       for(const [name,v] of Object.entries(z)){const f=path.join(folder,name+'.png');fs.writeFileSync(f,Buffer.from(v.png,'base64'));delete v.png;v.file=name+'.png';v.sha256=hash(fs.readFileSync(f));}
       write(path.join(folder,'diagnostic.json'),{utc:s.utc,build:m.build,method:'Unmodified stock composer with delta zero. The frame, camera and water clocks are held. The three existing uniforms are temporarily overridden only during the designated real cloud-marching draw and restored before returning to the game.',rows:z});
      }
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
      for(let i=1;i<n;i++){
        const jpg=await page.evaluate(i=>window.__bayTake.advance(i,'image/jpeg'),i);
        await send(Buffer.from(jpg,'base64'));
        if(i%120===0)console.log(s.id+' '+i+'/'+n);
      }
      encoder.stdin.end();await exited;
      m.probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,width,height,pix_fmt,avg_frame_rate,nb_read_frames,duration','-of','json',mp4],{encoding:'utf8',windowsHide:true})).streams[0];
      assert.equal(+m.probe.nb_read_frames,n);assert.equal(+m.probe.duration,n/fps);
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
    assert.ok(track.every(x=>!x.loading&&x.buffer[0]===width&&x.buffer[1]===height));if(track.length>1)assert.ok(m.distanceMetres>200*track.length/frames);
    if(s.id==='overhead' && mode==='base'){
      const diag=await page.evaluate(()=>{const q=window.__bayTake,changed=[];for(const key of ['satBuildings','satSkyline'])q.r[key]?.object?.traverse(o=>{if(o.isMesh && o.receiveShadow){changed.push(o);o.receiveShadow=false;}});
        const png=q.advance(-1,'image/png');for(const m of changed)m.receiveShadow=true;return {count:changed.length,png};});
      m.shadowDiagnostic={meshes:diag.count};fs.writeFileSync(path.join(dir,'diagnostic-no-city-receive.png'),Buffer.from(diag.png,'base64'));
    }
    assert.deepEqual(m.errors,[]);m.stillSha256=hash(fs.readFileSync(path.join(dir,'still.png')));m.complete=true;console.log('Complete '+s.id+' '+(m.distanceMetres||0).toFixed(0)+'m');
  }catch(e){m.failure=e.stack;try{m.failureState=await page.evaluate(()=>{const r=window.__fly;return {screen:window.__flyStore?.getState().screen,boot:window.__flyBoot?.pct,deepLink:window.__flyDeepLink?.state,warp:!!document.querySelector('[data-testid="warp-hold"]'),worldLoading:r?.worldLoading,terrain:r?.terraStats,critical:r?.criticalTerrain,surface:r?.earthSurface,geo:r?.engine.worldToGeo(r.flight.pos).toArray(),clouds:r?.cloudWarm?.status};});}catch{}console.error(s.id+' '+e.stack);process.exitCode=1;}
  finally{if(encoder&&!closed)encoder.kill();write(man,m);await page.close();}
}
module.exports={shoot,init,setReviewTone,stage,observe,assertState,cloudReady,scenes,flags,flagQuery,reviewRoot,origin,out,arm,mode,width,height,fps,frames};
if(require.main===module)(async()=>{const args=['--use-angle=d3d11','--ignore-gpu-blocklist'];if(process.env.FLY_PHOTO_NO_WATCHDOG==='1')args.push('--disable-gpu-watchdog');const b=await chromium.launch({channel:'chrome',headless:true,args});try{for(const s of scenes)await shoot(b,s);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
