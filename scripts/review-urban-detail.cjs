// Run with a local production build and Chrome, on an otherwise idle GPU.
// node scripts/review-urban-detail.cjs http://127.0.0.1:3920 manhattan:default manhattan:on
// Set FLIGHT_MS=8500 to measure a 1,049 m flight and REPEAT_FLIGHTS=2
// to add two revisits. URBAN_RUN selects a subfolder for the PNG and JSON.
// Urban route review adapted from scripts/review-city-night.cjs.
const { chromium } = require('playwright');
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const origin = process.argv[2] || 'http://127.0.0.1:3920';
const runName=process.env.URBAN_RUN || 'local';
const repeats=Number(process.env.REPEAT_FLIGHTS || 0);
assert.ok(Number.isInteger(repeats) && repeats>=0 && repeats<=10);
assert.match(runName,/^[a-z0-9_-]*$/i);
const root = path.resolve('.graphics-review/urban-15',runName);

const base={lat:40.7311,lon:-73.9892,headingDeg:6,altM:542.544,tier:'high',hour:19,cloud:14,speed:240};
const lower={...base,lat:40.7441,lon:-73.9866,headingDeg:26,altM:195};
const scenes={
  manhattan:base,
  gahanna:{...base,lat:40.0119,lon:-82.8946,headingDeg:68,altM:358},
  paris:{...base,lat:48.8675,lon:2.3072,headingDeg:68,altM:140,hour:13},
  lower, night:{...lower,hour:2},
  street:{...base,lat:40.7536,lon:-73.984,headingDeg:29,altM:38},
  phone:{...base,tier:'low',phone:true},
  medium:{...base,tier:'medium'},ultra:{...base,tier:'ultra'}
};
function install(pose) {
  window.__flySunOverride = Date.UTC(2026,11,pose.date ?? 14,pose.hour ?? 18,30);
  window.__flyWeatherOverride = {cloudCoverPct:pose.cloud ?? 38, visM:pose.vis ?? 24000,
    windMps:4,windDirDeg:156,precip:'none',precipMm:0,tempC:23};
  window.__flyGovPin = 'hold';
  window.__flyCloudFreeze=true;
  localStorage.setItem('fly-map-style-2','satellite');
  localStorage.setItem('fly-visuals','enhanced');
  localStorage.setItem('fly-controls-seen', '1');
  localStorage.setItem('fly-sound-on', '0');
  localStorage.setItem('fly-f35-view', 'outside');
  localStorage.setItem('fly-quality-tier', pose.tier);
  localStorage.setItem('fly-explorer-preferences-v1', JSON.stringify({version:1, settings:{tutorial:'done'}}));
  const real = window.fetch.bind(window);
  window.fetch = (url,opts) => new URL(url.url || url,location.href).pathname === '/api/aircraft'
    ? Promise.resolve(Response.json({ac:[],now:Date.now(),source:'Review'})) : real(url,opts);
  const dest = {id:'poi:urban-review',kind:'city',name:'Review',region:'',
    lat:pose.lat,lon:pose.lon,headingDeg:pose.headingDeg,altM:pose.altM};
  let launched = false;
  const tick = setInterval(() => {
    const sim = window.__fly, store = window.__flyStore?.getState();
    if (!sim?.launchSetup || !store) return;
    if (!launched) {
      // Only the test camera may go below the player launch floor.
      launched = !!sim.launchSetup({flightMode:'free',aircraftId:'f35',dest:{...dest,altM:Math.max(100,dest.altM)}});
      return;
    }
    if (store.screen !== 'flight' || sim.worldLoading || window.__flyBoot?.pct !== 100) return;
    clearInterval(tick);
    if (pose.step) store.setQualityTier(pose.step);
    if (sim.chaseRig) {
      sim.chaseRig.zoom = 2.75;
      // Remove the chase camera's half-tenth-degree settling tolerance.
      const update = sim.chaseRig.update.bind(sim.chaseRig);
      sim.chaseRig.update = (...args) => {
        update(...args);
        if (sim.camera.fov !== 59) {
          sim.camera.fov=59;
          sim.camera.updateProjectionMatrix();
        }
      };
    }
    store.selectF35View(false);
    sim.autopilot.disengage();
    // A prescribed pose must also release the separate interpolated F-35 view.
    sim.flight.resetRoll();
    sim.flight.renderPos=null;
    sim.flight.renderAtt=null;
    const hold = () => {
      const f = sim.flight;
      const distance = window.reviewDistance || 0, a = dest.headingDeg*Math.PI/180;
      const lat = dest.lat+Math.cos(a)*distance/111320;
      const lon = dest.lon+Math.sin(a)*distance/(111320*Math.cos(dest.lat*Math.PI/180));
      f.pos.copy(sim.engine.geoToWorld(lon,lat,dest.altM));
      f.heading = a;
      f.pitch = f.bank = 0;
      f.speed = pose.speed / 1.943844;
      f.agl=f.pos.y-f.groundElev;
    };
    hold();
    sim.flight.step=hold;
    sim.chaseCam?.snap();
    window.readyMs=Math.round(performance.now());
    window.reviewReady = true;
  },150);
}
async function measure({duration,speed}) {
  const composer=window.__flyComposer, renderer=composer.renderer;
  const gl=renderer.getContext(), ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const frameTimes=[], draws=[], tris=[], gpu=[], cpu=[], pending=[], tiers=new Set();
  const original=composer.render;
  let i=0, prev;
  // Sample the existing compositor, including the world render. Never wait
  // for query results on the critical path. Discard disjoint measurements.
  composer.render=function(...args){
    const t=performance.now();
    if (prev!=null) frameTimes.push(t-prev);
    prev=t;
    const tier=window.__flyStore.getState().qualityTier;
    tiers.add([tier,renderer.getPixelRatio()].join('/'));
    let query;
    if (ext && ++i%8===0) {
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        pending.splice(0).forEach(q=>gl.deleteQuery(q));
      }
      while (pending.length && gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)) {
        const q=pending.shift();
        gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
        gl.deleteQuery(q);
      }
      if (pending.length<4 && !gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)) {
        query=gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT,query);
      }
    }
    try { return original.apply(this,args); }
    finally {
      cpu.push(performance.now()-t);
      if (query) {gl.endQuery(ext.TIME_ELAPSED_EXT); pending.push(query);}
      if (!renderer.info.autoReset) {
        draws.push(renderer.info.render.calls);
        tris.push(renderer.info.render.triangles);
      }
    }
  };
  try {
    const start=performance.now();
    await new Promise(resolve=>{
      function fly(t){
        const elapsed=Math.max(0,t-start);
        window.reviewDistance=Math.min(duration,elapsed)*speed/1943.844;
        if (elapsed>=duration) resolve();
        else requestAnimationFrame(fly);
      }
      requestAnimationFrame(fly);
    });
  } finally {
    composer.render=original;
    pending.forEach(q=>gl.deleteQuery(q));
  }
  const q=(a,p)=>a.length ? +a.sort((x,y)=>x-y)[Math.floor((a.length-1)*p)].toFixed(2) : null;
  return {duration,metres:Math.round(window.reviewDistance),tiers:[...tiers],frames:frameTimes.length,
    fps:+(1000*frameTimes.length/frameTimes.reduce((a,b)=>a+b,0)).toFixed(1),
    medianMs:q(frameTimes,.5),p95Ms:q(frameTimes,.95),p99Ms:q(frameTimes,.99),worstMs:q(frameTimes,1),late:frameTimes.filter(t=>t>20).length,gpuSamples:gpu.length,medianGpuMs:q(gpu,.5),p95GpuMs:q(gpu,.95),
    medianDraws:q(draws,.5),medianTriangles:q(tris,.5),programs:renderer.info.programs.length,
    medianSubmit:q(cpu,.5),p95Submit:q(cpu,.95),missed:frameTimes.filter(t=>t>1000/60).length};
}
async function run(browser, spec) {
  const [name,arm] = spec.split(':');
  const pose = scenes[name];
  assert.ok(pose && ['off','on','default'].includes(arm));
  const page = await browser.newPage(pose.phone
    ? {viewport:{width:844,height:390},deviceScaleFactor:2,isMobile:true,hasTouch:true}
    : {viewport:{width:1440,height:900}});
  const errors = [];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
  page.on('console',m=>{if (m.type()==='error' && /WebGLProgram|Shader Error|GLSL|INVALID_/.test(m.text())) {
    console.error(m.text().slice(-1800)); errors.push(m.text());
  }});
  const file = path.join(root,name+'-'+arm);
  try {
    await page.addInitScript(install,pose);
    const flag = arm==='default' ? '' : '&flags='+(arm==='on'?'':'-')+'URBAN_DETAIL';
    await page.goto(origin+'/?graphicsReview=1'+flag,{waitUntil:'domcontentloaded',timeout:120000});
    await page.waitForFunction(()=>window.reviewReady,null,{timeout:140000});
    // The production cloud pass publishes r25 once the sky can render.
    // Some development builds also report pending frames explicitly.
    await page.waitForFunction(()=>{
      const sky = window.__fly?.immersiveClouds;
      return sky?.r25 && sky.presented!==false && !!window.__flyComposer?.renderer;
    },null,{timeout:80000});
    await page.waitForTimeout(Number(process.env.SETTLE_MS || 12000));
    await page.waitForFunction(()=>{const b=window.__fly.satBuildings.stats;return b.ready>0&&!b.queued&&!b.draping&&!b.building&&!b.births&&!b.dying},null,{timeout:45000,polling:300});
    const info = await page.evaluate(()=>{
      const rt = window.__fly, e = rt.cinemaEnvironment, s = window.__flyStore.getState();
      const gl = document.querySelector('canvas[data-engine]')?.getContext('webgl2');
      const debug = gl?.getExtension('WEBGL_debug_renderer_info');
      const r=window.__flyComposer.renderer,b=rt.satBuildings;
      const tiles=Array.from(b.chunks).filter(([,c])=>c.mesh).map(([k,c])=>[k,c.mesh.geometry.index?.count,Object.values(c.mesh.geometry.attributes).reduce((n,a)=>n+a.array.byteLength,0)+c.mesh.geometry.index.array.byteLength]).sort();
      const districts=Array.from(b.chunks.values()).map(c=>c.meta?.district).filter(Boolean);
      const meshes=Array.from(b.chunks.values()).filter(c=>c.mesh);
      const aux=meshes.reduce((n,c)=>n+c.mesh.geometry.userData.auxiliaryIndexCount/3,0);
      return {districts,aux,areas:meshes.map(c=>c.mesh.geometry.userData.architectureRegions?.length),readyMs:window.readyMs,tiles,bytes:tiles.reduce((a,row)=>a+row[2],0),memory:{...r.info.memory},detail:b.material.userData.architecture?.uniforms?.uArchitectureDetail?.value,
        camera:rt.camera.position.toArray(),origin:[rt.origin.anchor.x,rt.origin.anchor.z],rotation:rt.camera.quaternion.toArray(),fov:rt.camera.fov,
        key:b.material.customProgramCacheKey(),stats:b.stats,quality:s.visuals,tier:s.qualityTier,preset:s.qualityPreset,flags:window.__flyUrlFlags,
        renderer:debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),width:gl?.drawingBufferWidth,
        night:e.night, day:e.day, cover:e.overcast, fog:e.fog, sun:e.sun, fill:e.fill, moon:e.moonW,
        exposure:e.exposure,horizon:e.horizon,zenith:e.zenith,cloud:e.cloudLower,city:e.cityBounce,
        nightLights:window.__flyLivingGround?.stats()?.nightLights?.params,
        zoom:rt.chaseRig?.zoom, roads:rt.satRoads?.stats?.chunks, bearing:rt.nightBearing,
        altM:rt.flight.pos.y,heading:rt.flight.heading*180/Math.PI,
        sky:rt.immersiveClouds?.r25,cloudWarm:rt.cloudWarm?.status,
        calls:window.__graphicsReview?.drawCalls,buildings:rt.satBuildings?.stats?.chunks};
    });
    await page.screenshot({path:file+'.png'});
    await page.waitForTimeout(1200);
    const duration=Number(process.env.FLIGHT_MS);
    if (duration>0) {
      info.flight=await page.evaluate(measure,{duration,speed:pose.speed});
      await page.waitForTimeout(1500);
      info.end=await page.evaluate(()=>{const r=window.__fly;return {camera:r.camera.position.toArray(),origin:[r.origin.anchor.x,r.origin.anchor.z],stats:r.satBuildings.stats}});
      info.flight.cameraM=Math.round(Math.hypot(...[0,2].map((i,j)=>info.end.camera[i]-info.camera[i]+info.end.origin[j]-info.origin[j]))*Math.cos(pose.lat*Math.PI/180));
      await page.screenshot({path:file+'-end.png'});
      // Revisit the same kilometre with the flight's tile cache warm. Keep
      // this separate from first traversal and do not time the reset.
      if (repeats) info.replays=[];
      for(let i=0;i<repeats;i++){
        await page.evaluate(()=>{window.reviewDistance=0;});
        await page.waitForTimeout(4200);
        const atStart=await page.evaluate(()=>{
          const r=window.__fly;
          return {camera:r.camera.position.toArray(),origin:[r.origin.anchor.x,r.origin.anchor.z],
            fov:r.camera.fov,ready:r.satBuildings.stats.ready};
        });
        function distanceFromStart(sample){
          return Math.hypot(...[0,2].map((k,j)=>sample.camera[k]-info.camera[k]+sample.origin[j]-info.origin[j]))*Math.cos(pose.lat*Math.PI/180);
        }
        assert.ok(distanceFromStart(atStart)<1 && atStart.fov===59);
        const replay=await page.evaluate(measure,{duration,speed:pose.speed});
        await page.waitForTimeout(700);
        const end=await page.evaluate(()=>{const r=window.__fly;return {camera:r.camera.position.toArray(),origin:[r.origin.anchor.x,r.origin.anchor.z]}});
        replay.cameraM=Math.round(distanceFromStart(end));
        assert.ok(replay.frames>1 && replay.tiers.length===1 && Math.abs(replay.cameraM-replay.metres)<20);
        info.replays.push({...replay,atStart});
        console.log(spec,'warm',i+1,replay.fps,replay.p95Ms,replay.worstMs);
      }
    }
    console.log(spec, info.renderer,info.tier,info.detail,info.key.includes('urban-detail'),info.readyMs,info.tiles.length,info.bytes, info.memory, info.flight);
    writeFileSync(file+'.json',JSON.stringify({...info,errors,pose,arm,browser:browser.version(),settleMs:Number(process.env.SETTLE_MS||12000)},null,2)+'\n');
    assert.deepEqual(errors,[]);
    assert.equal(info.flags?.URBAN_DETAIL,arm==='default' ? undefined : arm==='on');
    const active=arm==='on' && ['high','ultra'].includes(pose.tier) && !pose.phone;
    assert.equal(info.key.includes('urban-detail'),active);
    assert.equal(info.districts.length>0,active);
    assert.equal(info.preset,pose.tier);
    assert.equal(info.tier,pose.step || (pose.tier==='ultra'?'high':pose.tier));
    assert.ok(Math.abs(info.altM-pose.altM)<4 && Math.abs(info.heading-pose.headingDeg)<1);
    assert.equal(info.night, name==='night'?1:0);
    if (duration>0) assert.ok(info.flight.frames>1 && info.flight.tiers.length===1 && Math.abs(info.flight.cameraM-info.flight.metres)<20);
  } catch(e) {
    console.error(await page.evaluate(()=>({url:location.search,ready:window.reviewReady,
      warm:window.__fly?.cloudWarm?.status,sky:window.__fly?.immersiveClouds?.presented,
      waiting:window.__fly?.immersiveClouds?.waitingFor,composer:!!window.__flyComposer?.renderer})).catch(()=>null));
    await page.screenshot({path:file+'-check.png'}).catch(()=>{});
    throw e;
  } finally { await page.close(); }
}
(async()=>{
  mkdirSync(root,{recursive:true});
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist']});
  try {
    for (const spec of process.argv.length>3 ? process.argv.slice(3) : ['manhattan:default']) await run(browser,spec);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
