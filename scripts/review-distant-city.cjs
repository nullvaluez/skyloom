// Matched Enhanced Satellite sweeps. Run against a local production build.
// node scripts/review-distant-city.cjs 4098 sample midtown:high:off midtown:high:on
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const [port,label,...tests]=process.argv.slice(2);
assert.match(port,/^\d{4,5}$/);
assert.match(label,/^[\w-]+$/);
const routes={
  midtown:[40.743,-73.9918,264,29,68,1.2,-12,'20:46'],
  bay:[40.6404,-74.076,905,23,110,1.4,-7,'20:46'],
  ohio:[40.288379,-83.056641,900,180,96,-1.2,-10,'20:30'],
  paris:[48.854,2.3021,165,305,59,1.3,-14,'16:30'],
  dubai:[25.2082,55.2709,802,3,130,1.7,-9,'18:30'],
  yosemite:[37.72,-119.66,3230,76,86,1.25,-10,'20:10'],
  high:[40.59,-74.13,3500,28,163,1.3,-14,'20:46'],
};
const root=path.join('.graphics-review','gp-6c0d84896',label);
fs.mkdirSync(root,{recursive:true});
const seconds=Number(process.env.REVIEW_SEC||20);
function init({route,tier,seat}){
  const [lat,lon,alt,azimuth,speed,rate,pitch]=route;
  const rad=Math.PI/180,k=1/Math.cos(lat*rad),h=azimuth*rad,turn=rate*rad;
  const x=6378137*lon*rad,z=-6378137*Math.asinh(Math.tan(lat*rad));
  localStorage.setItem('fly-quality-tier',tier);
  localStorage.setItem('fly-controls-seen','1');
  localStorage.setItem('fly-encounters','0');
  localStorage.setItem('fly-sound-on','0');
  localStorage.setItem('fly-f35-view',seat);
  localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'done'}}));
  window.__flyWeatherOverride={cloudCoverPct:14,visM:45000,windMps:4,windDirDeg:156,precip:'none',precipMm:0,tempC:23};
  window.__flyGovPin='hold';
  window.__flyCloudFreeze=true;
  const fetchReal=window.fetch.bind(window);
  window.fetch=(url,opts)=>new URL(url.url||url,location.href).pathname==='/api/aircraft'
    ? Promise.resolve(Response.json({ac:[],now:1782046800,source:'Review'})) : fetchReal(url,opts);
  const s=window.__sceneryReview={time:0,start:null,duration:0};
  const timer=setInterval(()=>{
    const r=window.__fly;
    if(!r?.flight||window.__flyStore?.getState().screen!=='flight')return;
    clearInterval(timer);
    const f=r.flight,step=f.step.bind(f);
    f.step=(dt,cmd)=>{
      step(dt,cmd);
      const time=s.start==null?s.time:Math.min(s.duration,(performance.now()-s.start)/1000);
      const heading=h+turn*time;
      f.pos.set(x+k*speed*(Math.cos(h)-Math.cos(heading))/turn,alt,z-k*speed*(Math.sin(heading)-Math.sin(h))/turn);
      f.heading=heading;f.pitch=pitch*rad;f.bank=Math.atan(speed*turn/9.80665);
      f.turnRate=turn;f.pitchRate=0;f.speed=speed;
    };
    s.installed=true;
  },60);
}

// Outside the timer window. Projected centre counts estimate legibility before
// occlusion or haze. Count a single representation per instance, never pixels.
function snapshot(){
  const r=window.__fly,s=window.__flyStore.getState(),c=r.camera,sky=r.satSkyline,fill=r.horizonFill;
  const gl=window.__flyComposer.renderer,context=gl.getContext(),device=context.getExtension('WEBGL_debug_renderer_info');
  const result={gpu:device?context.getParameter(device.UNMASKED_RENDERER_WEBGL):null,seat:s.f35PilotSeat,tier:s.qualityTier,preset:s.qualityPreset,
    camera:c?.fov,position:r.flight.pos.toArray(),heading:r.flight.heading,weather:r.weather?.wx?.visM,
    render:[context.drawingBufferWidth,context.drawingBufferHeight],gov:window.__flyGov?.state?.().rung,
    textures:gl.info.memory.textures,geometries:gl.info.memory.geometries,
    buildings:r.satBuildings?.stats?.ready,skyline:sky?.stats?.ready,standIns:sky?._standInStat,
    state:window.__flyStats?.horizonFill?.state,fill:fill?.stats,flags:window.__flyUrlFlags,
    rendererPaths:gl.__flyUltraCPU?.paths,submissions:gl.__flyUltraCPU?.stats};
  if(!c||!fill?.object||!r.origin?.anchor)return result;
  const v=c.projectionMatrix.clone().multiply(c.matrixWorldInverse).elements;
  const anchor=r.origin.anchor,cam=c.position;
  const counts={};
  function inspect(mesh,params,key){
    const attrs=mesh.geometry.attributes;
    const pos=attrs.aBendAnchor?.array,base=attrs.aStandInBase?.array,dims=attrs.aStandInDim?.array,rank=attrs.aCityRank?.array;
    if(!pos||!base||!dims||!rank||!mesh.visible)return;
    const row=counts[key]??={submitted:0,eligible:0,underFloor:0,ranges:[0,0,0,0]};
    const n=Math.min(base.length,mesh.geometry.instanceCount);
    row.submitted+=n;
    for(let i=0;i<n;i++){
      const x=mesh.position.x+pos[i*2]-anchor.x,z=mesh.position.z+pos[i*2+1]-anchor.z;
      const h=dims[4*i+2]*1000/65535, y=base[i]+.5*h;
      const dx=(x-cam.x)/params.w,dz=(z-cam.z)/params.w,d=Math.hypot(dx,dz,y-cam.y);
      const size=Math.max(h,.9*2*Math.sqrt(dims[i*4]*dims[i*4+1])*1000/65535/params.w);
      const physical=params.x*size/d,rankPx=params.x*rank[i]/d;
      if(rankPx<params.y||physical<.8){row.underFloor++;continue;}
      if(physical<1.2||rankPx<params.y+.4)continue;
      const w=x*v[3]+y*v[7]+z*v[11]+v[15];
      if(w<=0||Math.abs(x*v[0]+y*v[4]+z*v[8]+v[12])>w||Math.abs(x*v[1]+y*v[5]+z*v[9]+v[13])>w)continue;
      if(d<4000)continue;
      row.eligible++;
      row.ranges[d<8000?0:d<12000?1:d<24000?2:3]++;
    }
  }
  for(const tile of fill.tiles.values())for(const m of tile.live)if(m.mesh)inspect(m.mesh,fill.uniforms.uStandInView.value,'survey');
  if(sky?._standInU)for(const group of sky.chunks.values())if(group.mesh)inspect(group.mesh,sky._standInU.uStandInView.value,'mapped');
  result.counts=counts;
  return result;
}
// Extra diagnostics on request only; leave the acceptance path clean.
function profileCosts() {
  const r=window.__fly,counts={};
  for(const [key,object,names] of [
    ['fill',r.horizonFill,['update','_refine','_lod','_upload','_refresh']],
    ['mapped',r.satSkyline,['update','_refineStandIns','_updateStandInCounts','_pumpPhotos','_finalizePending','_patchPhotos']],
    ['detail',r.satBuildings,['update']],
    ['reflect',r.coastalReflection,['update']],
  ])for(const name of names){
    if(typeof object?.[name]!=='function')continue;
    const times=counts[key+'.'+name]=[],fn=object[name];
    object[name]=function(...args){
      if(window.__sceneryReview.start==null)return fn.apply(this,args);
      const t=performance.now();
      try{return fn.apply(this,args);}finally{times.push(performance.now()-t);}
    };
  }
  window.__sampleCosts=counts;
}
async function measure(duration){
  const s=window.__sceneryReview,composer=window.__flyComposer,renderer=composer.renderer,gl=renderer.getContext();
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const pending=[],gpu=[],frames=[],cpu=[],calls=[],triangles=[],mem=[],original=composer.render;
  let last=null,seq=0;
  s.duration=duration;s.start=performance.now();
  await new Promise(resolve=>{
    composer.render=function(...args){
      let query=null;
      if(ext&&++seq%8===0){
        if(gl.getParameter(ext.GPU_DISJOINT_EXT))for(const q of pending.splice(0))gl.deleteQuery(q);
        while(pending.length&&gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){
          const q=pending.shift();gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(q);
        }
        if(pending.length<8&&!gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){
          query=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,query);
        }
      }
      const begin=performance.now(),result=original.apply(this,args),now=performance.now();
      if(query){gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push(query);}
      if(last!=null)frames.push(now-last);
      last=now;cpu.push(now-begin);
      const info=renderer.info;
      calls.push(info.render.calls);triangles.push(info.render.triangles);
      if(frames.length%60===0)mem.push([info.memory.textures,info.memory.geometries,window.__fly?.horizonFill?.stats?.pending]);
      if(now-s.start>=duration*1000){composer.render=original;s.time=duration;s.start=null;resolve();}
      return result;
    };
  });
  for(const q of pending)gl.deleteQuery(q);
  const q=(a,k)=>a.length?[...a].sort((a,b)=>a-b)[Math.floor((a.length-1)*k)]:null;
  const summary={fps:1000*frames.length/frames.reduce((s,v)=>s+v,0),p50:q(frames,.5),p95:q(frames,.95),p99:q(frames,.99),worst:Math.max(...frames),
    missed:frames.filter(v=>v>1000/60).length/frames.length,stalls:frames.filter(v=>v>=50).length,
    gpu:q(gpu,.5),gpu95:q(gpu,.95),cpu:q(cpu,.5),cpu95:q(cpu,.95),
    calls:q(calls,.5),tris:q(triangles,.5),samples:frames.length};
  return {summary,gpu,frames,cpu,mem};
}
async function run(browser,token,index){
  const [name,tier,arm,seat='outside']=token.split(':');
  const route=routes[name];
  assert.ok(route&&['high','ultra','low','medium'].includes(tier)&&['on','off','world','scenic','fast'].includes(arm)&&['outside','cockpit'].includes(seat));
  const file=path.join(root,index+'-'+token.replaceAll(':','-'));
  const flags={on:'DISTANT_CITY,SCENIC_FLIGHTS',world:'DISTANT_CITY',fast:'DISTANT_CITY,ULTRA_TERRAIN,ULTRA_CITY',scenic:'SCENIC_FLIGHTS',off:''}[arm];
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1});
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message.slice(0,220)));
  page.on('console',m=>{if(m.type()==='error'&&/WebGLProgram|shader error|context lost/i.test(m.text()))errors.push(m.text().slice(0,550))});
  await page.addInitScript(init,{route,tier,seat});
  const url='http://127.0.0.1:'+port+'/?graphicsReview=1&at='+[route[0],route[1],Math.round(route[2]/.3048)].join(',')+'&aircraft=prop&sunUtc=2026-06-21T'+route[7]+':00Z'+(flags?'&flags='+flags:'');
  const start=Date.now();
  try{
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:90000});
    await page.waitForFunction(({name,seat,tier})=>{
      const r=window.__fly,s=window.__flyStore?.getState();
      return window.__sceneryReview?.installed && s?.screen==='flight' && s.aircraftId==='prop' && !!s.f35PilotSeat===(seat==='cockpit') &&
        !r.worldLoading && !document.querySelector('[data-testid="warp-hold"]') &&
        r.criticalTerrain?.status==='ready' && r.terraStats?.sharp && r.immersiveClouds?.r25===true &&
        ['ready','unsupported'].includes(r.cloudWarm?.status) &&
        (name==='yosemite'||((name==='high'||r.satBuildings?.stats?.ready>=(tier==='low'?3:7))&&
          r.satSkyline?.stats?.ready>=(tier==='low'?4:7)));
    },{name,seat,tier},{timeout:155000});
    const ready=Date.now()-start;
    await page.waitForTimeout(10000);
    if(process.env.REVIEW_PROFILE==='1')await page.evaluate(profileCosts);
    const before=await page.evaluate(snapshot);
    assert.equal(before.preset,tier);
    assert.equal(before.tier,tier==='ultra'?'high':tier);
    assert.equal(!!before.state?.distantCity,['high','ultra'].includes(tier)&&['world','on','fast'].includes(arm));
    await page.screenshot({path:file+'-start.png'});
    await page.waitForTimeout(1500);
    const trace=await page.evaluate(measure,seconds);
    await page.waitForTimeout(1400);
    const after=await page.evaluate(snapshot);
    if(arm==='fast'){
      assert.ok(after.rendererPaths?.city&&after.rendererPaths?.terrain);
      assert.ok(after.submissions?.reused>before.submissions?.reused);
    }
    assert.equal(before.tier,after.tier);
    assert.deepEqual(before.render,after.render);
    assert.equal(before.gov,after.gov);
    await page.screenshot({path:file+'-end.png'});
    const profile=await page.evaluate(()=>window.__sampleCosts);
    const out={token,ready,seconds,route,before,after,errors,profile,...trace};
    fs.writeFileSync(file+'.json',JSON.stringify(out));
    console.log(token,JSON.stringify(trace.summary),JSON.stringify(after.counts),errors);
    assert.deepEqual(errors,[]);
  } catch(e){
    const failure={reason:String(e),errors,info:await page.evaluate(snapshot).catch(()=>null)};
    fs.writeFileSync(file+'-failure.json',JSON.stringify(failure));
    await page.screenshot({path:file+'-failure.png'}).catch(()=>{});
    throw e;
  } finally{await ctx.close();}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--disable-blink-features=AutomationControlled']});
  try{for(const [i,test] of tests.entries())await run(browser,test,i);}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
