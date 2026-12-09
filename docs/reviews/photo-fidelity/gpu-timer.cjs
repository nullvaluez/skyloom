// Separate capture-free WebGL2 GPU measurement. Never wrap the clean pace runs.
// node docs/reviews/photo-fidelity/gpu-timer.cjs ORIGIN BUILD [off,previous,candidate]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{flightBuildId}=require('../../../scripts/fidelity-run-meta.cjs');
const [origin,build,selection='off,previous,candidate']=process.argv.slice(2);assert.ok(origin&&build);
const root=path.resolve(process.env.FLY_PHOTO_REVIEW_DIR||'.graphics-review/photo-fidelity'),out=path.join(root,'timing');
fs.mkdirSync(out,{recursive:true});const bay=['BAY_LIGHT','BAY_SURFACES','BAY_CLOUDS'],photo=['PHOTO_LIGHT','PHOTO_SURFACES','PHOTO_CLOUDS'],all=bay.concat(photo),arms={off:[],previous:bay,candidate:all};
const plan={lat:25.7623,lon:-80.1743,feet:5413,heading:310,knots:108,turn:1.6,pitch:1.15,iso:'2026-09-22T19:20:41.832Z',weather:'broken'};
function init(){
 localStorage.setItem('fly-quality-tier','high');localStorage.setItem('fly-map-style-2','satellite');localStorage.setItem('fly-visuals','enhanced');localStorage.setItem('fly-f35-view','outside');
 localStorage.setItem('fly-controls-seen','1');localStorage.setItem('fly-sound-on','0');localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'done'}}));window.__flyGovPin='hold';
}
function drive(route){
 const r=window.__fly,flight=r.flight,step=flight.step.bind(flight),rad=Math.PI/180,x=6378137*route.lon*rad,z=-6378137*Math.asinh(Math.tan(route.lat*rad));
 const h0=route.heading*rad,k=1/Math.cos(route.lat*rad),omega=route.turn*rad,v=route.knots/1.94384449;
 const state=window.__photoProfile={phase:'warm',since:0};flight.step=(dt,cmd)=>{step(dt,cmd);const t=state.phase==='moving'?(performance.now()-state.since)/1000:0,h=h0+omega*t;
  flight.pos.set(x+k*v*(Math.cos(h0)-Math.cos(h))/omega,route.feet*.3048,z-k*v*(Math.sin(h)-Math.sin(h0))/omega);
  flight.heading=h;flight.pitch=route.pitch*rad;flight.bank=t?Math.atan(v*omega/9.80665):0;flight.turnRate=omega;flight.pitchRate=0;flight.speed=v;};
}
function installTimer(detailedErrors){
 const c=window.__flyComposer,renderer=c.renderer,gl=renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2'),r=window.__fly,s=window.__photoProfile;
 const dev=gl.getExtension('WEBGL_debug_renderer_info'),report={gpu:dev?gl.getParameter(dev.UNMASKED_RENDERER_WEBGL):null,extension:!!ext,clock:'EXT_disjoint_timer_query_webgl2 TIME_ELAPSED_EXT in nanoseconds',rendererSize:[gl.drawingBufferWidth,gl.drawingBufferHeight],pixelRatio:renderer.getPixelRatio(),
  submitted:0,completed:0,disjointPolls:0,preexistingDisjoint:ext?!!gl.getParameter(ext.GPU_DISJOINT_EXT):null,skippedForActiveQuery:0,unavailableQueries:0,invalidResults:0,draws:0,glErrors:[],results:{},order:[],samples:[]};
 const drain=()=>{const found=[];for(let i=0;i<16;i++){const err=gl.getError();if(err===gl.NO_ERROR)break;found.push(err);}return found;};
 // WebGL error flags are sticky. A boot-time error is not evidence that a
 // later query was invalid. Keep that earlier observation in the same receipt.
 report.preexistingGlErrors=drain();report.detailedErrors=detailedErrors;report.queryErrors=[];report.drawErrors=[];report.unsampledErrors=[];
 s.receipt=report;s.pendingCount=()=>0;if(!ext)return report;
 const pending=[],wrapped=new WeakMap();let frame=0,active=false,passName='',running=true,group=-1;
 function poll(){if(gl.getParameter(ext.GPU_DISJOINT_EXT))report.disjointPolls++;while(pending.length&&gl.getQueryParameter(pending[0].q,gl.QUERY_RESULT_AVAILABLE)){
   const {key,q,frame,phase}=pending.shift(),ns=gl.getQueryParameter(q,gl.QUERY_RESULT);gl.deleteQuery(q);report.completed++;
   if(!Number.isFinite(ns)||ns<0){report.invalidResults++;continue;}
   (report.results[phase+'/'+key]??=[]).push(ns/1e6);report.samples.push([frame,phase,key,ns/1e6]);
  }}
 function time(key,fn){if(!running||s.phase!=='moving')return fn();
   if(active||gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){report.skippedForActiveQuery++;return fn();}
   const q=gl.createQuery();if(!q){report.unavailableQueries++;return fn();}
   const remember=(out,op)=>{if(detailedErrors){const e=drain();if(e.length&&out.length<40)out.push({frame,key,op,codes:e});}};
   remember(report.unsampledErrors,'before query');active=true;gl.beginQuery(ext.TIME_ELAPSED_EXT,q);remember(report.queryErrors,'begin');
   try{return fn();}finally{remember(report.drawErrors,'sampled draw');gl.endQuery(ext.TIME_ELAPSED_EXT);remember(report.queryErrors,'end');active=false;report.submitted++;pending.push({q,key,frame,phase:s.phase});}
 }
 const draw=renderer.render;renderer.render=function(scene,cam){if(group!==2||s.phase!=='moving')return draw.call(this,scene,cam);
  const mesh=scene.children.find(o=>o.isMesh),key='draw/'+(passName||'outside')+'/'+(scene.name||mesh?.material?.name||'scene');
  return time(key,()=>draw.call(this,scene,cam));};
 const render=c.render;c.render=function(...args){
   poll();frame++;group=s.phase==='moving'?({0:0,4:1,8:2}[frame%12]??-1):-1;
   for(const [idx,p] of this.passes.entries())if(!wrapped.has(p)){
    const name=idx+' '+(p.name||p.constructor.name)+(p.effects?.length?' ['+p.effects.map(e=>e.name||e.constructor.name).join(', ')+']':''),old=p.render;
    wrapped.set(p,old);report.order.push(name);
    p.render=function(...a){const prior=passName;passName=name;try{return group===1?time('pass/'+name,()=>old.apply(this,a)):old.apply(this,a);}finally{passName=prior;}};
   }
   if(s.phase==='moving')report.draws++;try{return group===0?time('composer',()=>render.apply(this,args)):render.apply(this,args);}finally{group=-1;}
 };
 s.pendingCount=()=>{poll();return pending.length;};
 s.close=()=>{running=false;poll();report.outstanding=pending.length;let e;while((e=gl.getError())!==gl.NO_ERROR&&report.glErrors.length<12)report.glErrors.push(e);
  report.actual={gov:window.__flyGov?.state?.()?.rung,flags:window.__flyUrlFlags,wx:r.weather.wx.state,shaderState:r.cloudWarm?.status,cloudsSubmitted:!!r.immersiveClouds?.r25,cloudProfile:r.immersiveClouds,photo:r.photoLighting??null};
  return report;};
 return {gpu:report.gpu,extension:report.extension};
}
const quant=(s,x)=>s[Math.floor((s.length-1)*x)],file=path.join(out,'gpu-summary.json');
const summary=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{build,origin,plan,arms:{},policy:'No screenshots, profiler or recording. Total compositor, each real pass, and individual renderer draws use distinct frames on a 12-frame cycle, so GPU timer queries never nest. One disjoint poll, a missing result or zero total samples invalidates the run. Per-pass values may not add to a total measured on another frame.'};assert.equal(summary.build,build);
async function main(){
 for(const arm of selection.split(',')){assert.ok(arm in arms);const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist','--disable-blink-features=AutomationControlled']});
  try{
   const page=await b.newPage({viewport:{width:2560,height:1440},deviceScaleFactor:1}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/WebGLProgram|shader error|context lost/i.test(m.text()))errors.push(m.text());});
   await page.addInitScript(init);await page.route('**/api/aircraft?**',e=>e.fulfill({json:{ac:[],now:Date.parse(plan.iso)/1000,total:0}}));await page.route('**/api/weather**',e=>e.fulfill({json:{found:false}}));
   const u=new URL(origin);for(const [k,v] of Object.entries({graphicsReview:'1',at:[plan.lat,plan.lon,plan.feet].join(','),aircraft:'prop',sunUtc:plan.iso,weather:plan.weather,flags:all.map(f=>(arms[arm].includes(f)?'':'-')+f).join(',')}))u.searchParams.set(k,v);
   const response=await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:120000});assert.equal(flightBuildId(await response.text()),build);
   await page.waitForFunction(()=>window.__flyStore?.getState().screen==='flight'&&window.__fly?.flight&&window.__fly?.engine&&window.__flyComposer?.renderer,null,{timeout:120000});await page.evaluate(drive,plan);
   await page.waitForFunction(()=>{const r=window.__fly;return !r.worldLoading&&r.criticalTerrain?.status==='ready'&&r.terraStats?.sharp&&r.weather?.wx.state==='broken'&&r.immersiveClouds?.r25===true&&['ready','unsupported'].includes(r.cloudWarm?.status)&&r.satBuildings?.stats.ready>=8&&r.satSkyline?.stats.ready>=8;},null,{timeout:180000});
   await page.waitForTimeout(3500);const installed=await page.evaluate(installTimer,process.env.FLY_GPU_QUERY_DIAGNOSTIC==='1');assert.match(installed.gpu,/RTX 5080/);
   if(installed.extension){
    await page.evaluate(()=>{const s=window.__photoProfile;s.since=performance.now();s.phase='moving';});await page.waitForTimeout(24000);
    await page.evaluate(()=>window.__photoProfile.phase='done');await page.waitForFunction(()=>!window.__photoProfile.pendingCount(),null,{timeout:15000,polling:150});
   }
   const d=await page.evaluate(()=>window.__photoProfile.close?.()??window.__photoProfile.receipt);d.errors=errors;d.url=u.href;d.build=build;d.arm=arm;d.chrome=b.version();
   d.valid=!!d.extension&&!d.preexistingDisjoint&&d.disjointPolls===0&&d.submitted===d.completed&&d.outstanding===0&&!d.invalidResults&&!d.unavailableQueries&&!d.glErrors.length&&!d.queryErrors.length&&!d.drawErrors.length&&!d.unsampledErrors.length&&!errors.length&&(d.results['moving/composer']||[]).length>=2;
   const raw=arm+'-gpu-queries.json';fs.writeFileSync(path.join(out,raw),JSON.stringify(d)+'\n');const stats={};if(d.valid){assert.equal(d.actual.gov,0);assert.deepEqual(d.rendererSize,[2560,1440]);assert.ok(d.actual.cloudsSubmitted);
    for(const f of all)assert.equal(d.actual.flags[f],arms[arm].includes(f));
    for(const [key,a] of Object.entries(d.results)){const sorted=a.slice().sort((x,y)=>x-y);stats[key]={samples:a.length,p50ms:quant(sorted,.5),p95ms:quant(sorted,.95),p99ms:quant(sorted,.99),minMs:sorted[0],maxMs:sorted.at(-1)};}
   }
   summary.arms[arm]={raw,valid:d.valid,extension:d.extension,gpu:d.gpu,rendererSize:d.rendererSize,disjointPolls:d.disjointPolls,preexistingDisjoint:d.preexistingDisjoint,preexistingGlErrors:d.preexistingGlErrors,queryErrors:d.queryErrors,sampledDrawErrors:d.drawErrors,unsampledDrawErrors:d.unsampledErrors,glErrors:d.glErrors,submitted:d.submitted,completed:d.completed,errors,stats:d.valid?stats:null};
   fs.writeFileSync(file,JSON.stringify(summary,null,2)+'\n');console.log(arm,summary.arms[arm].valid,stats['moving/composer']);
  }finally{await b.close();}
 }
}main().catch(e=>{console.error(e);process.exitCode=1;});
