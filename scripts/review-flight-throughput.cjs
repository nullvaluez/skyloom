// Run against a local production build. The same real flight pipeline flies
// a timed route after the local tiles have settled, with a fixed quality rung.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const { replayPoll } = require('./fidelity-traffic-replay.cjs');
const { flightBuildId } = require('./fidelity-run-meta.cjs');
const { captureMotion } = require('./fidelity-motion.cjs');
const [origin, label, preset='high', kind='timing', size='1440x900'] = process.argv.slice(2);
assert.ok(/^[\w-]+$/.test(label) && ['ultra','high','medium','low'].includes(preset) && ['timing','profile','pixels','adaptive','player'].includes(kind));
const dimensions = /^(\d{3,4})x(\d{3,4})$/.exec(size);
assert.ok(dimensions, 'Expected a viewport such as 2560x1440');
const viewport = {width: Number(dimensions[1]), height: Number(dimensions[2])};
const out=path.resolve('.graphics-review/flight-throughput',label,preset,kind);
fs.mkdirSync(out,{recursive:true});
const routes = {
  'hudson-east': {lat:40.7515,lon:-73.9805,feet:1240,heading:270,knots:134,
    iso:'2026-12-11T16:55:00Z',weather:'baseline',aircraft:'cargo',view:'outside',pitch:-10},
  'hudson-crossing': {lat:40.75198,lon:-73.99522,feet:1160,heading:273.2,knots:132,
    iso:'2026-12-11T16:55:00Z',weather:'baseline',aircraft:'cargo',view:'outside',pitch:-10},
  'hudson-west': {lat:40.7521,lon:-73.9989,feet:1140,heading:274,knots:132,
    iso:'2026-12-11T16:55:00Z',weather:'baseline',aircraft:'cargo',view:'outside',pitch:-10},
  'midtown': {lat:40.7430,lon:-73.9918,feet:865,heading:29,knots:132,turn:1.2,
    iso:'2026-06-21T20:46:00Z',weather:'baseline',aircraft:'prop',view:'outside',pitch:-12},
  'paris-blocks': {lat:48.8540,lon:2.3021,feet:540,heading:305,knots:114,turn:1.3,
    iso:'2026-06-21T16:30:00Z',weather:'baseline',aircraft:'prop',view:'outside',pitch:-15},
  'alum-creek': {lat:40.0321,lon:-82.8892,feet:1270,heading:43,knots:112,turn:1.5,
    iso:'2026-06-21T20:30:00Z',weather:'baseline',aircraft:'prop',view:'outside',pitch:-13},
  'ohio-detail': {lat:40.0321,lon:-82.8892,feet:1650,heading:43,knots:112,turn:1.5,
    iso:'2026-06-21T20:30:00Z',weather:'baseline',aircraft:'prop',view:'outside',pitch:-14},
  'seine-detail': {lat:48.853,lon:2.286,feet:1210,heading:57,knots:144,turn:2,
    iso:'2026-06-21T16:30:00Z',weather:'baseline',aircraft:'prop',view:'outside',pitch:-13},
  paris: {lat:48.889, lon:2.246, feet:2072, heading:37, utc:'13:00', knots:399},
  'paris-turn': {lat:48.855, lon:2.302, feet:2340, heading:120, utc:'13:00', knots:285, turn:3},
  'paris-sunset': {lat:48.889, lon:2.246, feet:2072, heading:295, utc:'19:15', knots:399},
  innsbruck: {lat:47.265, lon:11.254, feet:4100, heading:82, utc:'12:00', knots:178},
  'jfk-night': {lat:40.673, lon:-73.854, feet:2100, heading:134, utc:'04:15', knots:161},
  'biscayne-broken': {lat:25.7623, lon:-80.1743, feet:5413, heading:310, knots:108, turn:1.6,
    iso:'2026-09-22T19:20:41.832Z', weather:'broken', aircraft:'prop', view:'outside', pitch:1.15},
};
const routeName = process.env.FLY_REVIEW_ROUTE || 'paris', route = routes[routeName];
assert.ok(route, 'Unknown FLY_REVIEW_ROUTE');
const reviewUrban = process.env.FLY_REVIEW_URBAN === '1' && kind === 'timing';

// Called only outside the measured window. End the moving window and read its
// actual endpoint in one browser task, before the next simulation tick can park.
function timingScene({end,reviewUrban}) {
  if(end)window.__throughput.phase='done';
  const r=window.__fly,gl=window.__flyComposer?.renderer,tiles=[];
  r?.engine?.map?.rootTile?.traverse(o=>{
    if(o.isTile&&o.model?.geometry&&o.visible&&o.model.visible)tiles.push(o.z+'/'+o.x+'/'+o.y);
  });
  const kit={}, chunks={};
  if(reviewUrban) for(const [name,c] of r.satBuildings.chunks){
    if(!c.mesh) continue;
    const g=c.mesh.geometry;
    const bytes=Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,g.index.array.byteLength);
    chunks[name]=[g.index.count/3,bytes,c.meta?.kept];
    for(const [key,n] of Object.entries(c.meta?.urbanKit??{})) kit[key]=(kit[key]||0)+n;
  }
  return {...(reviewUrban?{kit,chunks}:{}),worldDetail:r?.earthSurface?.detail,worldShadows:r?.cinemaShadows?.worldCache,
    reflections:r?.coastalReflection && {captures:r.coastalReflection.captures,reused:r.coastalReflection.reused},
    geo:r?.engine?.worldToGeo(r.flight.pos).toArray(),terrainSharp:r?.terraStats?.sharp,
    visibleTileModels:tiles.sort(),surfaceReady:r?.earthSurface?.ready,surfaceFailed:r?.earthSurface?.failed,
    cloudsSubmitted:r?.immersiveClouds?.r25===true,cloudProgram:r?.cloudWarm?.status,cloudCompileMs:r?.cloudWarm?.ms,
    textures:gl?.info.memory.textures,geometries:gl?.info.memory.geometries};
}

// Optional Windows display measurement. Restrict the ETW session to this
// browser's GPU process and let PresentMon close its own timed session.
async function measurePresentations(browser, page) {
  const executable = process.env.FLY_PRESENTMON;
  if (!executable) return null;
  const session = await browser.newBrowserCDPSession();
  let gpu;
  try {
    const { processInfo } = await session.send('SystemInfo.getProcessInfo');
    gpu = processInfo.find(p=>p.type.toLowerCase()==='gpu');
  } finally { await session.detach(); }
  assert.ok(gpu?.id, 'Chrome did not report its GPU process');
  const file = path.join(out,'display.csv');
  const log = fs.openSync(path.join(out,'display.log'),'w');
  const metrics = await page.evaluate(()=>({screen:[screen.width,screen.height],outer:[outerWidth,outerHeight],position:[screenX,screenY],visibility:document.visibilityState}));
  const child = spawn(executable,['--process_id',String(gpu.id),'--session_name','SkyloomReview'+process.pid,
    '--v1_metrics','--no_track_input','--no_console_stats','--output_file',file,'--timed','19','--terminate_after_timed','--terminate_on_proc_exit'],
  {windowsHide:true,stdio:['ignore',log,log]});
  fs.closeSync(log);
  const completion = new Promise(resolve=>{
    child.on('error',e=>resolve({error:e.message}));
    child.on('exit',(code,signal)=>resolve({code,signal}));
  });
  return { metrics, pid:gpu.id, file:'display.csv', completion };
}
function setup({preset,kind,playerProfile,playerHold,route}){
  if(kind!=='player')localStorage.setItem('fly-quality-tier',preset);
  if(route.view)localStorage.setItem('fly-f35-view',route.view);
  localStorage.setItem('fly-controls-seen','1');
  localStorage.setItem('fly-sound-on','0');
  localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'done'}}));
  if(kind!=='adaptive'&&kind!=='player'||playerHold)window.__flyGovPin='hold';
  if(kind==='pixels')window.__flyCloudFreeze=true;
  const s=window.__throughput={phase:'warm',since:0,times:[],passes:{},rows:[],errors:[]};
  if(playerProfile){
    // Identify the r3f animation callback by the world frame it submits.
    // Only that callback owns the timer, including shadows, post and cockpit.
    const raf=window.requestAnimationFrame.bind(window),known=new WeakSet(),pending=[];
    let sequence=0,lastGl,timer;
    s.work=[];
    window.requestAnimationFrame=fn=>raf(time=>{
      const renderer=window.__flyComposer?.renderer,gl=renderer?.getContext();
      if(gl!==lastGl){
        lastGl=gl;timer=gl?.getExtension('EXT_disjoint_timer_query_webgl2');
        s.playerGpuTimer=!!timer;
      }
      const main=renderer?.__flyMainDraw,before=main?.frames,start=performance.now();
      const measured=known.has(fn)&&s.phase!=='warm'&&s.phase!=='done';
      let item;
      if(measured&&timer){
        while(pending.length&&gl.getQueryParameter(pending[0].query,gl.QUERY_RESULT_AVAILABLE)){
          const prior=pending.shift();
          if(!gl.getParameter(timer.GPU_DISJOINT_EXT))prior.row.gpuMs=gl.getQueryParameter(prior.query,gl.QUERY_RESULT)/1e6;
          gl.deleteQuery(prior.query);
        }
        if(++sequence%12===0&&pending.length<4&&!gl.getQuery(timer.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){
          item={query:gl.createQuery(),row:{t:start,dpr:renderer.getPixelRatio(),phase:s.phase}};
          gl.beginQuery(timer.TIME_ELAPSED_EXT,item.query);
        }
      }
      try{fn(time);}finally{
        if(item){gl.endQuery(timer.TIME_ELAPSED_EXT);pending.push(item);}
        if(main?.frames>before){
          known.add(fn);
          if(measured){
            const row=item?.row??{t:start,dpr:renderer.getPixelRatio(),phase:s.phase};
            row.cpuMs=performance.now()-start;s.work.push(row);
          }
        }
      }
    });
  }
  if(kind==='pixels'){
    s.dem={decoded:0,workerSkirts:0};
    const NativeWorker=window.Worker;
    window.Worker=class extends NativeWorker {
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data})=>{
          if(!data?.attributes?.position?.value||!data.indices)return;
          s.dem.decoded++;
          if(data.r24Skirted)s.dem.workerSkirts++;
        });
      }
    };
  }
  const x=6378137*route.lon*Math.PI/180,z=-6378137*Math.asinh(Math.tan(route.lat*Math.PI/180));
  const heading=route.heading*Math.PI/180,k=1/Math.cos(route.lat*Math.PI/180);
  const turn=(route.turn||0)*Math.PI/180, speed=route.knots/1.94384449;
  let flight,composer,previousRow=0,frame=0;
  function monitor(){
    const r=window.__fly, c=window.__flyComposer;
    if(r?.flight && flight!==r.flight && window.__flyStore?.getState().screen==='flight'){
      flight=r.flight;
      const step=flight.step.bind(flight);
      flight.step=(dt,controls)=>{
        step(dt,controls);
        const t=s.phase==='moving' ? Math.max(0,performance.now()-s.since)*.001 : 0;
        const h=heading+turn*t;
        const east=turn ? (Math.cos(heading)-Math.cos(h))/turn : t*Math.sin(h);
        const north=turn ? (Math.sin(h)-Math.sin(heading))/turn : t*Math.cos(h);
        flight.pos.set(x+k*speed*east,route.feet*.3048,z-k*speed*north);
        flight.heading=h;flight.pitch=(route.pitch ?? -9)*Math.PI/180;
        flight.bank=t ? Math.atan(speed*turn/9.80665) : 0;flight.turnRate=turn;flight.pitchRate=0;flight.speed=speed;
      };
    }
    if(c && c!==composer){
      composer=c;
      const renderer=c.renderer, gl=renderer.getContext(), device=gl.getExtension('WEBGL_debug_renderer_info');
      s.gpu=device ? gl.getParameter(device.UNMASKED_RENDERER_WEBGL) : null;
      const timer=kind==='profile'&&gl.getExtension('EXT_disjoint_timer_query_webgl2');
      s.timer=!!timer;
      const pending=[],wrapped=new WeakSet();
      let active=false,current='outside';
      function measured(key,fn){
        const sample=s.phase!=='warm' && s.phase!=='done';
        const bucket=s.passes[s.phase+'/'+key]??=( {cpu:[],gpu:[]} );
        let query=null;
        if(timer && sample && !active && frame%8===0 && !gl.getQuery(timer.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){
          query=gl.createQuery();gl.beginQuery(timer.TIME_ELAPSED_EXT,query);active=true;
        }
        const start=performance.now();
        try{return fn();}finally{
          if(query){gl.endQuery(timer.TIME_ELAPSED_EXT);active=false;pending.push({query,bucket});}
          if(sample)bucket.cpu.push(performance.now()-start);
        }
      }
      if(kind==='profile'){
        s.emptyCityDraws={count:0,ms:0};
        const submit=renderer.renderBufferDirect;
        renderer.renderBufferDirect=function(camera,scene,g,material,object,group){
          if(s.phase==='warm'||s.phase==='done'||g.drawRange.count!==0||!Number.isInteger(g.userData.auxiliaryIndexCount)){
            return submit.call(this,camera,scene,g,material,object,group);
          }
          const start=performance.now();
          try{return submit.call(this,camera,scene,g,material,object,group);}
          finally{s.emptyCityDraws.count++;s.emptyCityDraws.ms+=performance.now()-start;}
        };
        const render=renderer.render;
        renderer.render=function(scene,cam){
          const name=scene.name||scene.children.find(o=>o.isMesh)?.material?.name||'scene';
          const key=current+'/'+name;
          return measured(key,()=>render.call(this,scene,cam));
        };
      }
      const draw=c.render;
      c.render=function(...args){
        frame++;
        if(kind==='profile'){
          for(const p of this.passes)if(!wrapped.has(p)){
            wrapped.add(p);
            const original=p.render;
            p.render=function(...pargs){
              current=this.name||this.constructor.name;
              try{return original.apply(this,pargs);}finally{current='outside';}
            };
          }
          if(pending.length && gl.getQueryParameter(pending[0].query,gl.QUERY_RESULT_AVAILABLE)){
            const disjoint=gl.getParameter(timer.GPU_DISJOINT_EXT);
            while(pending.length && gl.getQueryParameter(pending[0].query,gl.QUERY_RESULT_AVAILABLE)){
              const {query,bucket}=pending.shift();
              if(!disjoint)bucket.gpu.push(gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6);
              gl.deleteQuery(query);
            }
          }
        }
        const result=draw.apply(this,args), now=performance.now();
        if(s.phase!=='warm'&&s.phase!=='done')s.times.push([s.phase,now]);
        if(now-previousRow>=950){
          const b=r?.satBuildings?.stats,sky=r?.satSkyline?.stats;
          const sh=r?.cinemaShadows,gov=window.__flyGov?.state?.();
          const census=kind==='profile'||kind==='pixels' ? window.__flyStats?.census?.layers : null;
          s.rows.push({phase:s.phase,t:now,columns:b?.columns,near:b?.ready,far:sky?.ready,
            photos:r?.satSkyline?._photos?.stat?.fetched,dpr:renderer.getPixelRatio(),
            lights:sh?.cascades,shadowSize:sh?.size,governor:gov?.rung,
            drawingBuffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
            target:gov?.targetFps,refresh:gov?.refresh,emaFps:gov?.emaFps,longFrac:gov?.longFrac,
            cadence:{...window.__flyFrame?.cadenceState?.()},
            cadenceTruth:window.__flyFrame?.cadenceTruthState ? {...window.__flyFrame.cadenceTruthState()} : null,
            activeTracks:r?.traffic?.tracks?.size,
            geo:r?.engine?.worldToGeo(r.flight.pos).toArray(),terrainSharp:r?.terraStats?.sharp,
            layers:census?.rows,
            calls:renderer.info.autoReset?undefined:renderer.info.render.calls,
            triangles:renderer.info.autoReset?undefined:renderer.info.render.triangles});
          previousRow=now;
        }
        return result;
      };
    }
    requestAnimationFrame(monitor);
  }
  requestAnimationFrame(monitor);
}
(async()=>{
  const args=['--use-angle=d3d11','--ignore-gpu-blocklist'];
  // Use the same production code paths as a player. Skyloom explicitly
  // installs an extra per-draw diagnostic census in WebDriver sessions.
  const playerCounters=kind==='player'||process.env.FLY_CLEAN_TIMING==='1';
  if(playerCounters)args.push('--disable-blink-features=AutomationControlled');
  const headed=process.env.FLY_REVIEW_HEADED==='1';
  if (headed) args.push('--window-position=0,0','--start-fullscreen');
  const browser=await chromium.launch({channel:'chrome',headless:!headed,args});
  try{
    const page=await browser.newPage({viewport,deviceScaleFactor:1});
    const errors=[],traffic=[];
    let emptyDisplay=null, display=null;
    if (headed) {
      await page.goto('about:blank');
      const host=await page.context().newCDPSession(page);
      try {
        const {windowId}=await host.send('Browser.getWindowForTarget');
        await host.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'fullscreen'}});
      } finally { await host.detach(); }
      await page.setContent('<canvas width="32" height="32"></canvas>');
      await page.bringToFront();
      emptyDisplay=await page.evaluate(()=>new Promise(resolve=>{
        const c=document.querySelector('canvas').getContext('2d'),ticks=[];
        function draw(now) {
          c.fillStyle=ticks.length%2?'#444':'#555'; c.fillRect(0,0,32,32);ticks.push(now);
          if(ticks.length<181)return requestAnimationFrame(draw);
          const dt=ticks.slice(1).map((t,i)=>t-ticks[i]).sort((a,b)=>a-b);
          resolve({ intervals:dt.length,medianMs:dt[Math.floor(dt.length*.5)],p95Ms:dt[Math.floor(dt.length*.95)],visible:!document.hidden });
        }requestAnimationFrame(draw);
      }));
    }
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('console',m=>{if(m.type()==='error'&&/WebGLProgram|shader error|context lost/i.test(m.text()))errors.push(m.text());});
    await page.addInitScript(setup,{preset,kind,route,playerProfile:kind==='player'&&process.env.FLY_PLAYER_PROFILE==='1',
      playerHold:kind==='player'&&process.env.FLY_PLAYER_HOLD==='1'});
    if(kind==='player'){
      page.on('response',async response=>{
        if(new URL(response.url()).pathname!=='/api/aircraft')return;
        try{
          const body=await response.json();
          traffic.push({count:(body.ac??body.aircraft??[]).length,source:response.headers()['x-adsb-source']});
        }catch{}
      });
    }else{
      const recording=process.env.FLY_RECORDED_TRAFFIC;
      const feed=recording ? JSON.parse(fs.readFileSync(recording,'utf8')) : {ac:[],now:1782046800};
      assert.ok(Array.isArray(feed.ac ?? feed.aircraft), 'Traffic recording requires an aircraft list');
      traffic.push({source:recording?'recording':'empty control',count:(feed.ac ?? feed.aircraft).length});
      await page.route('**/api/aircraft?*',route=>route.fulfill({json:recording ? replayPoll(feed) : feed}));
    }
    // FLY_REVIEW_FLAGS=-FRAME_LEAN (or any ?flags= list) measures one arm of a flag on the same build.
    const reviewFlags=/^[-A-Za-z0-9_,]+$/.test(process.env.FLY_REVIEW_FLAGS||'')?'flags='+process.env.FLY_REVIEW_FLAGS+'&':'';
    const query=(kind==='player'?'':'graphicsReview=1&')+reviewFlags;
    const coordinates=[route.lat,route.lon,route.feet].join(',');
    const response=await page.goto(origin+'/?'+query+'at='+coordinates+'&aircraft='+(route.aircraft??'airliner')+'&sunUtc='+(route.iso??('2026-06-21T'+route.utc+':00Z'))+'&weather='+(route.weather??'baseline'),{waitUntil:'domcontentloaded',timeout:100000});
    const buildId=flightBuildId(await response.text());
    if (process.env.FLY_DETAIL_REVIEW==='1') {
      // Preserve the actual failure if readiness never arrives. A shader
      // failure used to look like a generic 150 s timeout.
      const diagnostic=setInterval(async()=>{
        try {
          const state=await page.evaluate(()=>{
            const r=window.__fly,s=window.__flyStore?.getState();
            return {boot:window.__flyBoot?.pct,screen:s?.screen,camera:s?.cameraMode,hold:r?.worldLoading,
              sharp:r?.terraStats?.sharp,buildings:r?.satBuildings?.stats?.ready,skyline:r?.satSkyline?.stats?.ready,
              weather:r?.weather?.wx?.state,terrain:r?.criticalTerrain?.status,terrainError:r?.criticalTerrain?.error,
              clouds:r?.cloudWarm?.status,cloudError:r?.cloudWarm?.error};
          });
          fs.writeFileSync(path.join(out,'readiness.json'),JSON.stringify({state,errors},null,2));
          if(state.screen==='flight' && !state.hold && state.sharp && state.buildings>=8 && state.skyline>=(preset==='low'?5:8))clearInterval(diagnostic);
        }catch{clearInterval(diagnostic);}
      },8000);
      diagnostic.unref();
    }
    if(kind==='player'){
      await page.waitForFunction(()=>window.__flyBoot?.pct===100&&window.__flyDeepLink?.state==='launched'&&
        document.querySelector('[data-testid="flight-stats-strip"]')&&!document.querySelector('[data-testid="warp-hold"]')&&
        window.__flyComposer?.renderer.__flyMainDraw?.frames>5,null,{timeout:120000});
      assert.equal(await page.evaluate(()=>!!window.__fly||!!navigator.webdriver),false);
    }else if(route.view==='outside'){
      await page.waitForFunction(({route,preset})=>{
        const r=window.__fly,s=window.__flyStore?.getState();
        return s?.screen==='flight'&&s.aircraftId===route.aircraft&&!s.f35PilotSeat&&s.cameraMode==='chase'&&
          !r?.worldLoading&&r?.criticalTerrain?.status==='ready'&&r.terraStats?.sharp&&r.weather?.wx?.state===route.weather&&
          r.satBuildings?.stats?.ready>=8&&r.satSkyline?.stats?.ready>=(preset==='low'?5:8);
      },{route,preset},{timeout:150000});
    }else{
      await page.waitForFunction(paris=>{const r=window.__fly;return window.__flyStore?.getState().screen==='flight' && !r.worldLoading && r.criticalTerrain?.status==='ready' && r.cockpitPreparation?.status==='ready' && (!paris || r.satBuildings?.stats?.ready>=16 && r.satSkyline?._photos?.stat?.fetched>=23);},routeName==='paris',{timeout:120000});
    }
    // An Enhanced scene may already have sharp tiles while the three cloud
    // programs link asynchronously. A clear-colour pass can run much faster
    // than the completed sky. Opt in when comparing actual renderer costs.
    if(kind==='timing'&&process.env.FLY_WAIT_RENDERED_CLOUDS==='1'){
      await page.waitForFunction(()=>{const r=window.__fly;return r?.immersiveClouds?.r25===true&&
        ['ready','unsupported'].includes(r?.cloudWarm?.status);},null,{timeout:160000});
    }
    await page.waitForTimeout(3500);
    if(reviewUrban){
      await page.screenshot({path:path.join(out,'start.png')});
      await page.waitForTimeout(1000);
    }
    const timingStart=kind==='timing'?await page.evaluate(timingScene,{end:false,reviewUrban}):null;
    let cdp;
    if(kind==='profile'){
      cdp=await page.context().newCDPSession(page);
      await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval',{interval:700});await cdp.send('Profiler.start');
    }
    const still=kind==='pixels' && process.env.FLY_REVIEW_STILL==='1';
    if (still) await page.waitForFunction(()=>{
      const r=window.__fly,d=r?.earthSurface?.detail;
      return r?.immersiveClouds?.r25 && r.cloudWarm?.status==='ready' &&
        (!d || r.sun?.sinEl<=-.14 || d.ready===d.grid*d.grid);
    },null,{timeout:95000});
    const phases=kind==='player'?['entry','moving']:still?['stationary']:['stationary','moving'];
    for(const phase of phases){
      await page.evaluate(phase=>{const s=window.__throughput;s.phase=phase;s.since=performance.now();},phase);
      if (headed && phase==='moving') display=await measurePresentations(browser,page);
      if (kind==='pixels' && phase==='moving' && process.env.FLY_REVIEW_MOTION==='1') {
        await captureMotion(page,out,'approach',()=>page.waitForTimeout(6000));
      } else await page.waitForTimeout(phase==='moving'?24000:11000);
      if(kind==='pixels' && phase==='stationary'){
        if(process.env.FLY_DETAIL_REVIEW==='1'){
          const view=await page.evaluate(()=>{
            const r=window.__fly,renderer=window.__flyComposer.renderer;
            const chunks=Array.from(r.satBuildings?.chunks?.values?.()??[]);
            const roofs=chunks.map(c=>c.meta?.district).filter(Boolean);
            const district=roofs.length ? {
              tiles:roofs.length,profiles:roofs.reduce((s,c)=>s+c.profiles,0),dormers:roofs.reduce((s,c)=>s+c.dormers,0),
              units:roofs.reduce((s,c)=>s+c.equipment.units,0),peakTriangles:Math.max(...roofs.map(c=>c.triangles)),
              roofTriangles:roofs.reduce((s,c)=>s+c.triangles,0),
            } : undefined;
            return {detail:r.earthSurface?.detail,district,canopy:window.__wpCanopy?.stats,
              tier:window.__flyStore?.getState().qualityTier,monuments:window.__flyMonuments?.placed,
              profile:r.cinemaProfile?.name,shadows:r.cinemaShadows,reference:r.r25Ground?.sea,
              waterCells:r.earthSurface?.waterCells,coverage:r.earthSurface?.ready,
              camera:r.camera.matrixWorld.toArray(),origin:r.origin.anchor.toArray(),fov:r.camera.fov,
              frame:renderer.info.render.frame,position:r.flight.pos.toArray(),sun:r.sun?.sinEl};
          });
          fs.writeFileSync(path.join(out,'view.json'),JSON.stringify(view,null,2));
          console.log(JSON.stringify(view.detail??'control'));
        }
        await page.screenshot({path:path.join(out,'cockpit.png')});
        const geometry=await page.evaluate(async()=>{
          const r=window.__fly, tiles=[];
          r.engine.map.rootTile.traverse(tile=>{
            const g=tile.model?.geometry;
            if(tile.isTile&&g)tiles.push([tile.z+'/'+tile.x+'/'+tile.y,g]);
          });
          const rows=await Promise.all(tiles.map(async([key,g])=>{
            const arrays=[g.index,g.attributes.position,g.attributes.normal,g.attributes.uv];
            const digest=await Promise.all(arrays.map(async attr=>{
              const hash=await crypto.subtle.digest('SHA-256',attr.array);
              return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
            }));
            return [key,digest];
          }));
          return Object.fromEntries(rows);
        });
        fs.writeFileSync(path.join(out,'terrain.json'),JSON.stringify(geometry));
      }
    }
    let timingEnd=null;
    if(kind==='timing')timingEnd=await page.evaluate(timingScene,{end:true,reviewUrban});
    else await page.evaluate(()=>window.__throughput.phase='done');
    if(reviewUrban) await page.screenshot({path:path.join(out,'end.png')});
    if(cdp){const data=await cdp.send('Profiler.stop');fs.writeFileSync(path.join(out,'cpu.json'),JSON.stringify(data.profile));}
    if (kind==='pixels' && process.env.FLY_REVIEW_QUALITY_STEPS==='1') {
      // All four selections look through the same stationary pilot eye. The
      // completed timing phases above are already closed.
      const qualityViews=[];
      for (const quality of ['high','ultra','medium','low']) {
        await page.evaluate(quality=>window.__flyStore.getState().setQualityPreset(quality),quality);
        await page.waitForFunction(quality=>window.__flyStore.getState().qualityPreset===quality,quality);
        // Include two full monument selection intervals and a fresh render.
        const frame=await page.evaluate(()=>window.__flyComposer.renderer.info.render.frame);
        await page.waitForTimeout(5500);
        await page.waitForFunction(f=>window.__flyComposer.renderer.info.render.frame>=f+8,frame);
        qualityViews.push(await page.evaluate(()=>{
          const r=window.__fly,s=window.__flyStore.getState(),gl=window.__flyComposer.renderer;
          return {preset:s.qualityPreset,tier:s.qualityTier,dpr:gl.getPixelRatio(),buffer:[gl.domElement.width,gl.domElement.height],
            position:r.flight.pos.toArray(), heading:r.flight.heading, camera:r.camera.quaternion.toArray(), fov:r.camera.fov,
            governor:window.__flyGov?.state?.(),sun:r.sun?.sinEl,profile:r.cinemaProfile?.name,shadows:r.cinemaShadows,
            monuments:window.__flyMonuments?.placed,waterCells:r.earthSurface?.waterCells,coverage:r.earthSurface?.ready,
            reference:r.r25Ground?.sea,detail:r.earthSurface?.detail};
        }));
        await page.screenshot({path:path.join(out,'quality-'+quality+'.png')});
      }
      fs.writeFileSync(path.join(out,'quality-views.json'),JSON.stringify(qualityViews,null,2));
    }
    const data=await page.evaluate(()=>window.__throughput);
    const summary={};
    for(const phase of phases){
      const times=data.times.filter(row=>row[0]===phase).map(row=>row[1]);
      assert.ok(times.length>40,'No flight draws in '+phase);
      const dt=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);
      const durationMs=times.at(-1)-times[0];
      const over25=dt.filter(t=>t>25).length, over100=dt.filter(t=>t>100).length;
      summary[phase]={fps:+((times.length-1)*1000/durationMs).toFixed(2),
        p50:dt[Math.floor(dt.length*.5)],p95:dt[Math.floor(dt.length*.95)],p99:dt[Math.floor(dt.length*.99)],
        worst:dt.at(-1), intervals:dt.length, durationMs, over25, over25Pct:100*over25/dt.length,
        over100, over100PerMinute:60000*over100/durationMs,
        over50:dt.filter(t=>t>50).length,draws:times.length};
    }
    assert.deepEqual(errors,[]);
    if(kind!=='adaptive'&&kind!=='player')assert.ok(data.rows.filter(x=>x.phase==='stationary'||x.phase==='moving').every(x=>x.governor===0));
    if (display) { display.result=await display.completion; delete display.completion; }
    const served=await page.evaluate(buildId=>{
      const r=window.__fly,s=window.__flyStore?.getState(),wx=r?.weather?.wx;
      return {buildId,devicePixelRatio,userAgent:navigator.userAgent,flags:window.__flyUrlFlags,
        observed:s&&{aircraft:s.aircraftId,mode:s.cameraMode,pilotSeat:s.f35PilotSeat,visuals:s.visuals,
          map:s.mapStyle,tier:s.qualityTier,solarElevation:Math.asin(r?.sun?.sinEl)*180/Math.PI,
          weather:wx?.state,windXZ:[wx?.windX,wx?.windZ],terrainSharp:r?.terraStats?.sharp,
          postRunGeo:r?.engine?.worldToGeo(r.flight.pos).toArray()}};
    },buildId);
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({...data,summary,errors,traffic,
      viewport,browser:browser.version(),served,url:page.url(),routeName,route,preset,kind,playerCounters,headed,emptyDisplay,display,timingStart,timingEnd}));
    console.log(JSON.stringify({label,preset,kind,summary,gpu:data.gpu,timer:data.timer}));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
