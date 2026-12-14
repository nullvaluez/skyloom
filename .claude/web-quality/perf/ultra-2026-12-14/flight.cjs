// From repo root: node <this file> http://127.0.0.1:3884 paris clean trial1 1440x900
// clean / player (live traffic + flight model) / cpu / livecpu / gpu / detail / pilot. Use fresh Chrome each time.
const { chromium } = require('playwright');
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const { flightBuildId }=require(path.resolve('scripts/fidelity-run-meta.cjs'));
const motion=require(path.resolve('scripts/ultra-motion.cjs'));
const [base,route,mode,id,size='1440x900']=process.argv.slice(2);
const review=['replay','low','warp','soak','recovery'].includes(mode);
const player=review||['player','livecpu','pilot','livegpu','cruise'].includes(mode), dim=size.split('x').map(Number);
const movingTrace=process.env.ULTRA_TRACE==='motion';
const visible=process.env.ULTRA_VISIBLE==='1', tracing=movingTrace||process.env.ULTRA_TRACE==='1';
assert.match(id,/^[a-zA-Z0-9_-]+$/);
assert.ok(player||['clean','gpu','cpu','detail','proof'].includes(mode));
const sites={
  paris:[48.889,2.246,2072,37,399,0,-9,'airliner','2026-06-21T13:00:00Z'],
  midtown:[40.7430,-73.9918,865,29,132,1.2,-12,'prop','2026-06-21T20:46:00Z'],
  valley:[37.722,-119.646,4955,88,262,0,-2.58,'f35','2026-07-26T19:00:00Z','few'],
  coast:[25.7623,-80.1743,5413,310,108,1.6,1.15,'prop','2026-09-22T19:20:41.832Z','broken'],
};
const plan=sites[route], [lat,lon,feet,,,,,aircraft,sunUtc,weather='baseline']=plan;
const url=new URL(base);url.search=new URLSearchParams({...player&&!review?{}:{graphicsReview:'1'},at:[lat,lon,feet].join(','),aircraft,sunUtc,weather});
if(process.env.ULTRA_FLAGS)url.searchParams.set('flags', process.env.ULTRA_FLAGS);
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
// In this local run 3885 is the otherwise identical build with source maps.
if(['detail','livecpu'].includes(mode)&&url.port==='3884')url.port='3885';
const dir=path.join(__dirname,'raw'), save=(suffix,data)=>fs.writeFileSync(path.join(dir,id+suffix),JSON.stringify(data));
fs.mkdirSync(dir,{recursive:true});
fs.mkdirSync(path.join(__dirname,'screenshots'),{recursive:true});
assert.ok(!fs.existsSync(path.join(dir,id+'.json')),'Use a new run id to preserve earlier measurements.');
const setup=({mode,plan,player,benchmark,bare})=>{
  if(benchmark)localStorage.setItem('fly-gpu-benchmark-v1',JSON.stringify(benchmark));
  if(mode==='proof')window.__flyCloudFreeze=true;
  localStorage.setItem('fly-quality-tier','ultra');
  localStorage.setItem('fly-sound-on','0');
  localStorage.setItem('fly-controls-seen','1');
  localStorage.setItem('fly-f35-view','outside');
  localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'done',steeringInput:'keyboard'}}));
  window.__flyGovPin='hold';
  const s=window.audit={phase:'warm',since:0,rows:[],long:[],telemetry:[],inputs:[],disjoint:0,queryCount:0,results:0};
  if (mode==='proof'||mode==='replay'||mode==='low') {
    // Pair the actual incoming masks, including partial neighbouring strips.
    // No comparison, allocation or timing hook on the live or soak routes.
    const m=s.masks={writes:0,pixels:0,diffs:0,control:[],candidate:[]};
    window.__flyCheckMask=(control,test,args)=>{
      const run=(fn,into)=>{
        const t=performance.now(), result=fn(...args);
        into.push(performance.now()-t);
        return result;
      };
      let a,b;
      if (m.writes++%2) {b=run(test,m.candidate);a=run(control,m.control);}
      else {a=run(control,m.control);b=run(test,m.candidate);}
      m.pixels+=a.length;
      if (a.length!==b.length) m.diffs++;
      for(let i=0;i<a.length;i++) if(a[i]!==b[i])m.diffs++;
      return b;
    };
  }
  if(!bare)for (const name of ['keydown','keyup']) addEventListener(name,e=>{
    s.inputs.push({name,code:e.code,t:e.timeStamp,received:performance.now(),seq:sample});
  },true);
  if(mode==='detail'){
    s.layerTimers=plan[7]==='prop';
    // Diagnose errors separately, with the real ANGLE queue isolated per query.
    const proto=WebGL2RenderingContext.prototype,query=proto.getProgramParameter,release=proto.deleteProgram,dead=new WeakMap();
    s.diagnostics=[];s.badPrograms=0;
    proto.deleteProgram=function(program){
      if(program)dead.set(program,new Error().stack);
      return release.apply(this,arguments);
    };
    proto.getProgramParameter=function(program,key){
      if(s.phase!=='warm')return query.apply(this,arguments);
      const before=this.getError(),result=query.apply(this,arguments),after=this.getError();
      if(after||before){
        s.badPrograms++;
        if(s.diagnostics.length<8)s.diagnostics.push({t:performance.now(),before,after,key,deleted:dead.get(program),stack:new Error().stack});
      }
      return result;
    };
  }
  const [lat,lon,ft,heading,knots,turn,pitch]=plan,rad=Math.PI/180,x=6378137*lon*rad,z=-6378137*Math.asinh(Math.tan(lat*rad));
  const h0=heading*rad,k=1/Math.cos(lat*rad),omega=turn*rad,v=knots/1.94384449;
  let flight,composer,gl,ext,prev=0,sample=0,nowRow;
  const queue=[], known=new WeakSet(), raf=window.requestAnimationFrame.bind(window);
  if(!bare)new PerformanceObserver(list=>{for(const t of list.getEntries())s.long.push([t.startTime,t.duration])}).observe({type:'longtask'});
  s.snapshot=()=>{
    const c=window.__flyComposer,r=window.__fly,store=window.__flyStore?.getState(),renderer=c?.renderer,gov=window.__flyGov?.state?.();
    const b=r?.satBuildings?.stats,sky=r?.satSkyline?.stats,sh=r?.cinemaShadows;
    const terra=r?.terraStats??window.__flyStats?.terra;
    // On the ordinary player URL there is no review resource census or
    // runtime handle. Observe the real lights and camera once per second.
    const pass=mode==='cruise'&&c?.passes?.[0];
    const lights=pass?.scene?.getObjectsByProperty('name','cinema-cascade');
    return {t:performance.now(),hidden:document.hidden,boot:window.__flyBoot?.pct,launched:window.__flyDeepLink?.state,ready:!r?.worldLoading,
      screen:store?.screen,aircraft:store?.aircraftId,preset:store?.qualityPreset,tier:store?.qualityTier,camera:store?.cameraMode,
      visuals:store?.visuals,shader:r?.cloudWarm?.status,clouds:r?.immersiveClouds?.r25,terrain:r?.criticalTerrain?.status,sharp:terra?.sharp,
      tileZ:terra?.camTileZ,targetZ:terra?.targetZ,reason:terra?.sharpReason,downloads:terra?.downloading,
      geo:r?.engine?.worldToGeo(r.flight.pos).toArray(),wx:r?.weather?.wx?.state,
      near:b?.ready,far:sky?.ready,columns:b?.columns,tracks:r?.traffic?.tracks?.size,
      dpr:renderer?.getPixelRatio(),buf:renderer&&[renderer.domElement.width,renderer.domElement.height],rung:gov?.rung,
      memory:{heap:performance.memory?.usedJSHeapSize,...renderer?.info.memory},
      ultra:renderer?.__flyUltraCPU && {paths:renderer.__flyUltraCPU.paths, ...renderer.__flyUltraCPU.stats,
        scene:{...window.__flyStats?.composerWarm?.sceneIndex},contacts:b?.contactIndex&&{...b.contactIndex}},
      cascades:sh?.cascades??lights?.length,shadowSize:sh?.size??(lights?.length&&lights.every(l=>l.castShadow&&l.shadow.map?.width===2048&&l.shadow.map.height===2048)?2048:undefined),
      eye:pass?.camera?.matrixWorld.elements.slice(12,15),main:renderer?.__flyMainDraw?.frames,
      cadence:window.__flyFrame?.cadenceTruthState?.(),waiting:!!document.querySelector('[data-testid="warp-hold"]'),
      frames:renderer?.info.render.frame,programs:renderer?.info.programs?.length};
  };
  if(bare)return; // No rAF loop, composer hooks, telemetry or frame retention.
  function poll(){
    if (!ext||!queue.length)return;
    if(gl.getParameter(ext.GPU_DISJOINT_EXT))s.disjoint++;
    while(queue.length&&gl.getQueryParameter(queue[0].q,gl.QUERY_RESULT_AVAILABLE)){
      const {q,row,key}=queue.shift();
      row[key]=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;
      gl.deleteQuery(q);s.results++;
    }
  }
  function begin(){
    if(!ext||queue.length>=8||gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY))return;
    const q=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,q);s.queryCount++;return q;
  }
  function end(q,row,key){
    if(!q)return;
    gl.endQuery(ext.TIME_ELAPSED_EXT);queue.push({q,row,key});
  }
  function observe(){
    const r=window.__fly,c=window.__flyComposer;
    if(!player&&r?.flight&&flight!==r.flight&&window.__flyStore.getState().screen==='flight'){
      flight=r.flight; const step=flight.step.bind(flight);
      flight.step=(dt,cmd)=>{
        step(dt,cmd);
        const t=s.phase==='flight'?(performance.now()-s.since)*.001:(s.phase==='end'?s.last:0)||0,h=h0+omega*t;
        s.last=t;
        const east=omega?(Math.cos(h0)-Math.cos(h))/omega:Math.sin(h)*t;
        const north=omega?(Math.sin(h)-Math.sin(h0))/omega:Math.cos(h)*t;
        flight.pos.set(x+k*v*east,ft*.3048,z-k*v*north);
        flight.heading=h;flight.pitch=pitch*rad;flight.turnRate=omega;flight.speed=v;
        flight.pitchRate=0;flight.bank=t?Math.atan(v*omega/9.80665):0;
      };
    }
    if(c&&c!==composer){
      composer=c;const renderer=c.renderer;gl=renderer.getContext();
      const device=gl.getExtension('WEBGL_debug_renderer_info');
      s.gpu=device&&gl.getParameter(device.UNMASKED_RENDERER_WEBGL);
      ext=(mode==='gpu'||mode==='livegpu')&&gl.getExtension('EXT_disjoint_timer_query_webgl2');s.timer=!!ext;
      const orig=c.render;
      c.render=function(...args){
        const row=nowRow;
        if (!row)return orig.apply(this,args);
        const q=ext&&row.seq%6===2&&begin();
        row.compStart=performance.now();
        if(s.tracing)performance.mark('phase:compose:'+row.seq);
        try{return orig.apply(this,args)}finally{
          if(s.tracing)performance.mark('phase:composed:'+row.seq);
          row.compEnd=performance.now();end(q,row,'gpuComposer');
        }
      };
    }
    if(performance.now()-prev>=1000){prev=performance.now();s.telemetry.push({...s.snapshot(),phase:s.phase})}
    if(s.phase==='end')poll();
    raf(observe);
  }
  raf(observe);
  window.requestAnimationFrame=fn=>raf(time=>{
    const main=composer?.renderer?.__flyMainDraw,before=main?.frames;
    if(!known.has(fn)||!['park','flight'].includes(s.phase)){
      fn(time);if(main?.frames>before)known.add(fn);return;
    }
    poll();
    const row=nowRow={phase:s.phase,seq:++sample};
    const info=composer.renderer.info, reset=info.autoReset, frame=main.frames;
    if(reset){info.autoReset=false;info.reset()}
    const q=ext&&sample%6===0&&begin();
    row.start=performance.now();
    if(s.tracing)performance.mark('phase:start:'+row.seq);
    try{fn(time)}finally{
      if(s.tracing)performance.mark('phase:end:'+row.seq);
      row.end=performance.now();end(q,row,'gpuFrame');
      nowRow=null;
      row.completed=main.frames-frame;
      row.draw=row.completed===1;
      row.tris=info.render.triangles;row.calls=info.render.calls;
      if(reset)info.autoReset=true;
      s.rows.push(row);
      if(mode==='replay')window.replaySnapshot?.(row);
    }
  });
};
function stats(a){
 const values=a.filter(Number.isFinite).sort((a,b)=>a-b), n=values.length;
 if(!n)return;
 const q=p=>+values[Math.floor((n-1)*p)].toFixed(2);
 return {n,mean:+(values.reduce((a,b)=>a+b,0)/n).toFixed(2),med:q(.5),p95:q(.95),p99:q(.99),max:q(1)};
}
function summary(data,phase){
 const rows=data.rows.filter(r=>r.phase===phase),shown=rows.filter(r=>r.draw);
 const gaps=shown.slice(1).map((r,i)=>r.end-shown[i].end), dt=shown.at(-1).end-shown[0].end;
 const {before,after}=data.metrics[phase],diff=k=>after[k]-before[k];
 const metric=k=>+(1000*diff(k)/shown.length).toFixed(2);
 const input=data.inputs.map(e=>shown.find(r=>r.start>=e.received)?.end-e.t);
 return {fps:+(gaps.length*1000/dt).toFixed(2),gaps:stats(gaps),missed:gaps.filter(v=>v>16.67).length,inputToNextDraw:stats(input),
  triangles:stats(shown.map(r=>r.tris)),calls:stats(shown.map(r=>r.calls)),over25:gaps.filter(v=>v>25).length,over50:gaps.filter(v=>v>50).length,
  over100:gaps.filter(v=>v>100).length,held:rows.length-shown.length,raf:stats(shown.map(r=>r.end-r.start)),
  pre:stats(shown.map(r=>r.compStart-r.start)),composer:stats(shown.map(r=>r.compEnd-r.compStart)),post:stats(shown.map(r=>r.end-r.compEnd)),
  gpuFrame:stats(shown.map(r=>r.gpuFrame)),gpuComposer:stats(shown.map(r=>r.gpuComposer)),
  mainBusyPct:+(100*diff('TaskDuration')/diff('Timestamp')).toFixed(1),mainCpuPct:+(100*diff('ThreadTime')/diff('Timestamp')).toFixed(1),
  perDraw:Object.fromEntries(['ThreadTime','TaskDuration','ScriptDuration','RecalcStyleDuration','LayoutDuration'].map(k=>[k,metric(k)]))};
}
(async()=>{
const b=await chromium.launch({channel:'chrome',headless:!visible,args:['--use-angle=d3d11','--disable-blink-features=AutomationControlled','--enable-precise-memory-info']});
const p=await b.newPage({viewport:{width:dim[0],height:dim[1]},deviceScaleFactor:1});
const errors=[],network={},traffic=[],metrics={},phases={};
let phaseName='boot';
const cdp=await p.context().newCDPSession(p);
await cdp.send('Performance.enable');
const read=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
const stopMeter=process.env.ULTRA_DEVICE_LOG==='1'?require('./device-meter.cjs')(path.join(dir,id+'-device-log.json')):null;
try{
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',msg=>{if(/shader error|validate_status|context lost|GL_INVALID|WebGLProgram/i.test(msg.text())||msg.type()==='error'&&!/failed to load resource/i.test(msg.text()))errors.push([phaseName,msg.text().slice(0,240)])});
 p.on('response',async res=>{
   const u=new URL(res.url()),key=u.hostname+' '+res.status();
   network[key]=(network[key]||0)+1;
   if(player&&u.pathname==='/api/aircraft'){try{const r=await res.json();traffic.push({source:res.headers()['x-adsb-source'],n:(r.ac||r.aircraft||[]).length})}catch{}}
 });
 const benchPath=process.env.ULTRA_CALIBRATION;
 const prior=benchPath&&fs.existsSync(benchPath)?JSON.parse(fs.readFileSync(benchPath,'utf8')):null;
 if(prior)assert.equal(prior.benchmark.score.grade,'high');
 const bare=process.env.ULTRA_MEMORY==='bare';
 if(bare)assert.ok(mode==='player'&&!tracing);
 await p.addInitScript(setup,{mode,plan,player,benchmark:prior?.benchmark,bare});
 if(process.env.ULTRA_LABEL_PROOF)await p.addInitScript(require('./place-parity.cjs').observe);
 if(mode==='replay')await p.addInitScript(motion.recordArrivals);
 if(tracing)await p.addInitScript(require(path.resolve('scripts/ultra-entry.cjs')).markFirstUse);
 if(process.env.ULTRA_TEST_LAYER==='1')await p.addInitScript(()=>{
   document.addEventListener('DOMContentLoaded',()=>{
     const sheet=document.createElement('style');
     sheet.textContent='[data-testid="hud-poi"] .calm-place-name{will-change:filter,opacity,transform}';
     document.head.appendChild(sheet);
   },{once:true});
 });
 if(process.env.ULTRA_PROBE_FILTERS){
   const probe=process.env.ULTRA_PROBE_FILTERS;
   const kernels=['grid','animated','edge','spread','pass','sweep','center','bands'].includes(probe);
   const {warmPlaceFilters}=await import(probe==='raster'?'./place-raster-trial.mjs':kernels?'./place-kernel-trial.mjs':'./place-warm-trial.mjs');
   await p.addInitScript({content:`{
     const warm=${warmPlaceFilters};
     const observer=new MutationObserver(()=>{
       const boot=document.querySelector('[data-testid="boot-screen"][data-stage="loading"]');
       if(!boot)return;
       observer.disconnect();
       const group=document.createElement('div');
       group.style.cssText='position:absolute;z-index:41;top:20px;left:20px;width:640px;height:124px;overflow:hidden;pointer-events:none;mask-image:linear-gradient(transparent,transparent)';
       group.setAttribute('aria-hidden','true');
       boot.before(group);
       const stop=warm(group,${JSON.stringify(probe)});
       const remove=new MutationObserver(()=>{if(!boot.isConnected||boot.dataset.stage!=='loading'){
         remove.disconnect();stop?.();group.remove();
       }});
       remove.observe(boot.parentNode,{childList:true,attributes:true,subtree:true,attributeFilter:['data-stage']});
     });observer.observe(document,{childList:true,subtree:true});
   }`});
 }
 if(!player)await p.route('**/api/aircraft?*',r=>r.fulfill({json:{ac:[],now:Date.parse(sunUtc)/1000,total:0}}));
 const html=await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:90000});
 const build=flightBuildId(await html.text());
 await p.waitForFunction(({player,weather})=>{
  const r=window.__fly,s=window.audit.snapshot();
  if(s.boot!==100||s.waiting||!(s.main>5))return false;
  if(player)return !r&&s.launched==='launched'&&!!document.querySelector('[data-testid="flight-stats-strip"]');
  return s.screen==='flight'&&s.ready&&s.terrain==='ready'&&s.sharp&&s.clouds&&s.wx===weather&&['ready','unsupported'].includes(s.shader);
 },{player:player&&!review,weather},{timeout:120000,polling:450});
 await p.waitForTimeout(player?2500:6200);
 if(bare)await p.evaluate(()=>{
   const gl=window.__flyComposer.renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
   window.audit.gpu=gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
 });
 const start=await p.evaluate(()=>window.audit.snapshot());
 start.placeLayer=await p.evaluate(()=>{
   const name=document.querySelector('[data-testid="hud-poi"] .calm-place-name');
   return name&&getComputedStyle(name).willChange;
 });
 if(process.env.ULTRA_FLAGS?.includes('ULTRA_PLACE')&&start.ultra?.paths.place&&route!=='valley')
   assert.equal(start.placeLayer,'filter, opacity, transform');
 const benchmark=await p.evaluate(()=>JSON.parse(localStorage.getItem('fly-gpu-benchmark-v1')||'null'));
 start.grade=benchmark?.score?.grade;
 if(benchPath){
   const gpu=await p.evaluate(()=>window.audit.gpu);
   assert.match(gpu,/RTX 5080/);
   if(prior){
     assert.equal(prior.build,build);assert.equal(prior.gpu,gpu);
     assert.deepEqual(benchmark,prior.benchmark);
   }else if(benchmark?.score?.grade==='high'&&start.dpr===1.5){
     // Carry only the real browser's high benchmark to subsequent disposable
     // contexts. Keep all other storage, shaders and asset caches cold.
     fs.writeFileSync(benchPath,JSON.stringify({build,gpu,benchmark}),{flag:'wx'});
   }
 }
 start.bootGl=await p.evaluate(()=>{const gl=window.__flyComposer.renderer.getContext(),q=[];let v;while((v=gl.getError())&&q.length<8)q.push(v);return q});
 console.log(id,build,'ready',JSON.stringify(start));
 assert.equal(start.rung,0);
 if(process.env.ULTRA_NATIVE==='1'){
   assert.equal(start.dpr,1.5,'Boot did not allocate native Ultra');
   assert.deepEqual(start.buf,dim.map(n=>n*1.5));
 }
 if(process.env.ULTRA_FLAGS==='ULTRA_CPU')assert.ok(start.ultra && Object.values(start.ultra.paths).every(Boolean),'Ultra CPU pin missing');
 if(process.env.ULTRA_FLAGS==='-ULTRA_CPU')assert.ok(!start.ultra,'control unexpectedly enabled');
 if(!player||review)assert.equal(start.preset,'ultra');
 assert.match(await p.evaluate(()=>window.audit.gpu),/RTX 5080/);
 assert.ok(build);
 if(process.env.ULTRA_BUILD)assert.equal(build,process.env.ULTRA_BUILD);
 if(mode==='recovery'){
   const rows=await require(path.resolve('scripts/ultra-recovery.cjs'))(p,rows=>
     save('-recovery.json',{build,route,rows,errors}));
   console.table(rows.map(r=>({stage:r.name,gl:r.gl,sun:r.sun,main:r.scene.main,cascades:r.scene.cascades,lists:r.scene.ultra?.shadowLists})));
   return;
 }
 if(mode==='proof'){
   const proof=await p.evaluate(require(path.resolve('scripts/ultra-frame-proof.cjs')));
   if(proof.pass){
     proof.batches=[];
     for(const on of [false,true,true,false,true,false,false,true]){
       const n=32;
       const before=await read();
       const row=await p.evaluate(args=>window.__ultraBatch(args),{on,n});
       const after=await read();
       row.cpu=(after.ThreadTime-before.ThreadTime)*1000/n;
       proof.batches.push(row);
     }
   }
   proof.masks=await p.evaluate(()=>window.audit.masks);
   if(proof.paths.mask){
     proof.pass &&= !!proof.masks.writes && !proof.masks.diffs;
     proof.masks.control=stats(proof.masks.control);
     proof.masks.candidate=stats(proof.masks.candidate);
   }
   save('-proof.json',{build,url:url.href,gpu:await p.evaluate(()=>window.audit.gpu),...proof});
   console.log(JSON.stringify(proof));
   assert.ok(proof.pass,'Same-frame verification failed');
   if(process.env.ULTRA_LABEL_PROOF){
     const audit=await p.evaluate(()=>window.labelAudit);
     const shots=await require('./place-parity.cjs').verify(p);
     save('-label.json',{build,audit,shots});
     assert.ok(!audit.present&&audit.masked&&!!audit.frames===!!proof.paths.raster);
   }
   if(proof.paths.place||process.env.ULTRA_HUD_MATRIX) {
     const hud=await require('./place-proof.cjs')(p);
     save('-hud.json',{build,hud});
     console.table(hud);
     assert.ok(hud.every(t=>t.stable&&t.style&&t.bounds),'Place label control or styling changed');
   }
   return;
 }
 if(tracing){
   if(mode==='warp'){
     await p.waitForTimeout(15000);
     await p.evaluate(([lat,lon,feet,hdg])=>{
       if(!window.__fly.warpToGeo(lat,lon,{altM:feet*.3048,headingRad:hdg*Math.PI/180}))throw Error('Warm warp refused');
     },plan);
   }
   if(movingTrace){
     if(mode==='warp')await p.waitForFunction(()=>!window.audit.snapshot().waiting && window.__fly.terraStats?.sharp,undefined,{timeout:90000});
     await p.waitForTimeout(8000);
   }
   phaseName=movingTrace?'flight':'park';
   const result=await require(path.resolve('scripts/ultra-entry.cjs'))(p,cdp,dir,id,movingTrace);
   save('-entry.json',{build,url:url.href,visible,mode,gpu:await p.evaluate(()=>window.audit.gpu),buffer:start.buf,
     bootGl:start.bootGl,errors,network,traffic:traffic.map(r=>r.n),...result});
   console.log('Diagnostic only',result.file,result.intervals[0]);
   assert.equal(result.gl,0);
   if(movingTrace)assert.ok(!result.held&&result.inputs.length>=4&&traffic.some(t=>t.n>0)&&result.native);
   return;
 }
 const timed=mode==='cpu'||mode==='livecpu';
 if(timed){await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:650})}
 if(mode==='detail')await p.evaluate(require('./detail.cjs'));
 if(mode==='low')await p.evaluate(require(path.resolve('scripts/ultra-low-pass.cjs')),route);
 if(mode==='replay')await p.evaluate(motion.installMotion,{period:200});
 // A Playwright transfer of thousands of rows stalls the renderer at
 // every minute boundary. Record just the row index while timing. Derive
 // the minute tables from the original full-rate data after the flight.
 const cruiseCuts=mode==='cruise'&&process.env.ULTRA_BULK_CHECKPOINTS!=='1'?[]:null;
 for(const [phase,seconds] of [['park',Number(process.env.STILL||8)],['flight',Number(process.env.MOVE||24)]]){
   if(!seconds)continue;
   phaseName=phase;
   const memory=phase==='flight'&&(bare?'gc':process.env.ULTRA_MEMORY);
   if(memory)await require('./memory.cjs').start(cdp,memory);
   if(timed)await cdp.send('Profiler.start');
   const before=await read();
   const t=await p.evaluate(phase=>{const s=window.audit;s.phase=phase;s.since=performance.now();return s.since},phase);
   const first=bare?await p.evaluate(()=>window.audit.snapshot()):null;
   const wallStart=Date.now();
   if(mode==='low'&&phase==='flight'){
     for(let left=seconds;left>0;left-=20){
       await p.evaluate(()=>window.placeLow());
       await p.waitForTimeout(Math.min(20,left)*1000);
     }
   }else if((mode==='soak'||mode==='cruise')&&phase==='flight'){
     // Maintain a real keyboard turn over the streamed city. Capture a rolling
     // checkpoint without touching the renderer or holding the frame loop.
     await p.keyboard.down('ArrowRight');
     const minutes=[];
     try {
       let from=before, offset=0;
       for(let elapsed=0;elapsed<seconds;elapsed+=60){
         await p.waitForTimeout(Math.min(60,seconds-elapsed)*1000);
         const after=await read();
         if(cruiseCuts){
           const part=await p.evaluate(()=>({offset:window.audit.rows.length,scene:window.audit.snapshot()}));
           cruiseCuts.push({...part,traffic:traffic.length,requests:{...network},wallEnd:Date.now(),after});
           save('-cuts.json',{build,cruiseCuts});
           console.log('checkpoint',cruiseCuts.length,part.offset,part.scene.buf,part.scene.cascades,part.scene.memory);
           continue;
         }
         const part=await p.evaluate(i=>{
           const {rows,snapshot}=window.audit;
           return {rows:rows.slice(i),offset:rows.length,scene:snapshot()};
         },offset);
         const stats=summary({rows:part.rows,inputs:[],metrics:{flight:{before:from,after}}},'flight');
         minutes.push({stats,scene:part.scene,traffic:traffic.length,requests:{...network},wallEnd:Date.now()});
         save('-minutes.json',{build,minutes});
         console.log('minute',minutes.length,stats.fps,stats.gaps.p95,stats.perDraw.ThreadTime,part.scene.memory);
         offset=part.offset;from=after;
       }
     } finally {await p.keyboard.up('ArrowRight');}
   }else if((mode==='pilot'||(player&&process.env.ULTRA_TURNS!=='0'))&&phase==='flight'&&seconds>=15){
     await p.waitForTimeout(3000);await p.keyboard.down('ArrowRight');await p.waitForTimeout(1650);await p.keyboard.up('ArrowRight');
     await p.waitForTimeout(3300);await p.keyboard.down('ArrowLeft');await p.waitForTimeout(1600);await p.keyboard.up('ArrowLeft');
     await p.waitForTimeout(seconds*1000-9550);
   }else await p.waitForTimeout(seconds*1000);
   const stop=await p.evaluate(()=>{const s=window.audit;s.phase='end';return {t:performance.now(),scene:s.snapshot()}});
   const after=await read();metrics[phase]={before,after};phases[phase]={t,stop,wallStart,wallEnd:Date.now()};
   if(bare)phases[phase].first=first;
   if(memory)await require('./memory.cjs').finish(cdp,memory,save);
   if(timed)save('-'+phase+'.cpuprofile',(await cdp.send('Profiler.stop')).profile);
 }
 await p.waitForTimeout(500);
 const data=await p.evaluate(()=>{
   const {snapshot,...report}=window.audit;
   // Take one atomic snapshot. The feed can deliver another response
   // between two separate Playwright reads after the final flying pose.
   return {...report,tape:window.motionTape,glError:window.__flyComposer.renderer.getContext().getError(),webdriver:navigator.webdriver};
 });
 const tape=data.tape;
 delete data.tape;
 Object.assign(data,{start,phases,metrics,network,traffic,errors,build,route,url:url.href,plan,size,mode,visible,chrome:b.version()});
 save('.json',data);
 if(bare){
   const {first,stop}=phases.flight;
   assert.ok(!data.rows.length&&!data.telemetry.length&&!data.glError&&stop.scene.main>first.main&&traffic.some(r=>r.n>0));
   assert.ok([first,stop.scene].every(s=>s.dpr===1.5&&!s.hidden&&!s.waiting&&s.rung===0&&s.buf.join()===start.buf.join()));
   console.log('Bare player, no frame observer, world draws',stop.scene.main-first.main);
   return;
 }
 if(cruiseCuts){
   let prev=0, from=metrics.flight.before;
   const minutes=cruiseCuts.map(({offset,after,...scene})=>{
     const rows=data.rows.slice(prev,offset);
     const stats=summary({rows,inputs:[],metrics:{flight:{before:from,after}}},'flight');
     prev=offset;from=after;
     return {...scene,stats};
   });
   save('-minutes.json',{build,minutes});
 }
 if(mode==='replay'){
   if(process.env.ULTRA_LABEL_PROOF)save('-label.json',{build,audit:await p.evaluate(()=>window.labelAudit)});
   assert.ok(tape.poses.length>0,'Missing replay poses');
   const report=motion.reportMotion(tape,stats);
   if(start.ultra.paths.mask){
     const m=data.masks;
     report.masks={...m,control:stats(m.control),candidate:stats(m.candidate)};
     assert.ok(m.writes>0&&!m.diffs);
   }
   save('-tape.json',{build,plan,inputs:data.inputs,...tape});
   save('-replay.json',report);
   console.log('Render snapshot replays only',JSON.stringify(report));
   assert.ok(!report.failure,JSON.stringify(report.failure));
   assert.ok(tape.poses.length>0&&report.samples>=6&&report.tiles&&report.workers&&data.inputs.length>=4);
   assert.ok(tape.poses.every(p=>p.sun.every(Number.isFinite)&&p.camera.every(Number.isFinite)&&p.tracks>0&&p.tiles>0));
   const consumed=tape.traffic.filter(t=>t[0]<=data.rows.at(-1).end);
   assert.equal(consumed.length,tape.poses.at(-1).arrivals[1],'Missing traffic in final pose');
   assert.deepEqual(consumed.map(t=>t[3].ac?.length),data.traffic.slice(0,consumed.length).map(t=>t.n),
     'Missing traffic replies before final draw');
   assert.ok(tape.traffic.every(r=>r[2]===200&&r[3]?.ac?.length),'Missing or empty recorded reply');
   assert.ok(report.replies && report.traffic.med>0 && tape.traffic.some(r=>r[3]?.ac?.length));
   assert.ok(tape.poses.some(p=>p.sharp)&&data.rows.every(r=>r.draw)&&data.glError===0);
   assert.ok(data.telemetry.filter(t=>t.phase==='flight').every(t=>t.rung===0&&t.preset==='ultra'&&
     t.buf.join()===start.buf.join()&&!t.waiting&&!t.hidden&&t.cascades===3&&t.shadowSize===2048));
   for(const arm of Object.values(report.byPath))assert.ok(arm.pairs.n>=6&&arm.first>=3);
   return;
 }
 if(mode==='low'){
   // The deliberate placements include warp overlays. Keep their durations
   // out of all rate comparisons. Still require complete real world draws.
   const frames=data.telemetry.filter(t=>t.phase==='flight');
   const low={...data.low,contacts:phases.flight.stop.scene.ultra?.contacts,
     overlaySamples:frames.filter(t=>t.waiting).length,held:data.rows.filter(r=>!r.draw).length};
   save('-low.json',low);
   console.log('Low pass',low);
   if(start.ultra.paths.mask)assert.ok(data.masks.writes>0&&!data.masks.diffs);
   assert.ok(low.checks>0&&!low.diffs&&low.minAgl<150&&low.epochs.length);
   assert.ok(!low.held&&!data.glError&&traffic.some(t=>t.n>0));
   assert.ok(frames.length&&frames.every(t=>t.buf.join()===start.buf.join()&&t.rung===0&&t.preset==='ultra'&&!t.hidden));
   assert.ok(low.epochs.every(([at],i)=>frames.some(t=>t.t>=at&&t.t<(low.epochs[i+1]?.[0]??Infinity)&&t.ready&&!t.waiting)));
   return;
 }
 const result=Object.fromEntries(Object.keys(phases).map(k=>[k,summary(data,k)]));
 save('-summary.json',result);
 if(mode==='detail')save('-contacts.json',await p.evaluate(require('./contacts.cjs')));
 console.log(id,JSON.stringify({gpu:data.gpu,errors:errors.slice(0,2),gl:data.glError,traffic,summary:result}));
 if(['clean','player','pilot','soak','cruise'].includes(mode)){
   await p.screenshot({path:path.join(__dirname,'screenshots',id+'.jpg'),quality:90,timeout:15000});
   save('-ui.json',{text:(await p.locator('body').innerText()).slice(0,1400)});
 }
 const frames=data.telemetry.filter(r=>phases[r.phase]);
 assert.ok(frames.length&&frames.every(x=>x.dpr===start.dpr&&x.rung===0&&x.buf.join()===start.buf.join()&&!x.waiting&&!x.hidden));
 assert.match(data.gpu,/RTX 5080/);assert.equal(data.glError,0);
 if(player)assert.ok(traffic.some(t=>t.n>0),'Live aircraft missing');
 if(mode==='soak'){
   assert.ok(frames.every(t=>t.preset==='ultra'&&t.cascades===3&&t.shadowSize===2048&&t.visuals==='enhanced'));
   assert.ok(frames.some(t=>t.sharp)&&result.flight.held===0&&result.flight.triangles.mean>0);
 }
 if(mode==='cruise'){
   const moving=frames.filter(t=>t.phase==='flight');
   assert.ok(moving.every(t=>t.cascades===3&&t.shadowSize===2048&&t.launched==='launched'));
   assert.ok(new Set(moving.map(t=>t.eye?.join())).size>moving.length*.95,'Camera stopped moving');
   assert.ok(moving.some(t=>t.sharp)&&!result.flight.held&&data.rows.every(r=>r.tris>0&&r.draw));
 }
 if(mode==='gpu'||mode==='livegpu')assert.ok(data.queryCount>0&&data.queryCount===data.results&&!data.disjoint);
} catch(e){
 console.error(e.message,await p.evaluate(()=>window.audit?.snapshot()).catch(()=>null),errors.slice(0,3),network);
 await p.screenshot({path:path.join(__dirname,'screenshots',id+'-check.jpg'),timeout:7000}).catch(()=>{});
 throw e;
} finally {try{stopMeter?.()}finally{await b.close()}}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
