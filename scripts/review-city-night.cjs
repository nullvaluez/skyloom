// Local matched-camera review. Run with an isolated Next build and Chrome.
// node scripts/review-city-night.cjs http://127.0.0.1:3427 creek:off creek:on phone:default
// Set FLIGHT_MS=12000 to sample rendered frames while moving at the recorded speed.
const { chromium } = require('playwright');
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const origin = process.argv[2] || 'http://127.0.0.1:3427';
const runName=process.env.CITY_NIGHT_RUN || '';
assert.match(runName,/^[a-z0-9_-]*$/i);
const root = path.resolve('.graphics-review/city-night',runName);
const coast = { lat:25.2082, lon:55.2709, altM:801.624, headingDeg:3, speed:388, tier:'medium' };
const creek = { lat:25.2317, lon:55.2852, altM:853.44, headingDeg:109, speed:376, tier:'low' };
const scenes = {
  coast, creek, high:{ ...coast, tier:'high' }, ultra:{ ...coast, tier:'ultra' },
  adaptive:{ ...creek, tier:'high', step:'low' },
  moon:{ ...creek, date:24 }, towers:{ ...coast, headingDeg:213 },
  storm:{ ...creek, cloud:100, vis:1200 }, day:{ ...creek, hour:8 },
  phone:{ ...creek, phone:true }, mobileHigh:{ ...coast, tier:'high', phone:true },
  mobileAuto:{ ...coast, tier:'high', phone:true, auto:true },
  overcast:{ ...coast, cloud:100 },
  desert:{ ...coast, lat:24.53, lon:54.96, headingDeg:145, cloud:0 },
};
function install(pose) {
  window.__flySunOverride = Date.UTC(2026,11,pose.date ?? 14,pose.hour ?? 18,30);
  window.__flyWeatherOverride = {cloudCoverPct:pose.cloud ?? 38, visM:pose.vis ?? 24000,
    windMps:4,windDirDeg:156,precip:'none',precipMm:0,tempC:23};
  if (!pose.auto) window.__flyGovPin = 'hold';
  localStorage.setItem('fly-controls-seen', '1');
  localStorage.setItem('fly-sound-on', '0');
  localStorage.setItem('fly-f35-view', 'outside');
  localStorage.setItem('fly-quality-tier', pose.tier);
  localStorage.setItem('fly-explorer-preferences-v1', JSON.stringify({version:1, settings:{tutorial:'done'}}));
  const real = window.fetch.bind(window);
  window.fetch = (url,opts) => new URL(url.url || url,location.href).pathname === '/api/aircraft'
    ? Promise.resolve(Response.json({ac:[],now:Date.now(),source:'Review'})) : real(url,opts);
  const dest = {id:'poi:night-review',kind:'city',name:'Dubai',region:'UAE',
    lat:pose.lat,lon:pose.lon,headingDeg:pose.headingDeg,altM:pose.altM};
  let launched = false;
  const tick = setInterval(() => {
    const sim = window.__fly, store = window.__flyStore?.getState();
    if (!sim?.launchSetup || !store) return;
    if (!launched) {
      launched = !!sim.launchSetup({flightMode:'free',aircraftId:'f35',dest});
      return;
    }
    if (store.screen !== 'flight' || sim.worldLoading || window.__flyBoot?.pct !== 100) return;
    clearInterval(tick);
    if (pose.step) store.setQualityTier(pose.step);
    if (sim.chaseRig) sim.chaseRig.zoom = 2.75;
    const hold = () => {
      const f = sim.flight;
      const distance = window.reviewDistance || 0, a = dest.headingDeg*Math.PI/180;
      const lat = dest.lat+Math.cos(a)*distance/111320;
      const lon = dest.lon+Math.sin(a)*distance/(111320*Math.cos(dest.lat*Math.PI/180));
      f.pos.copy(sim.engine.geoToWorld(lon,lat,dest.altM));
      f.heading = a;
      f.pitch = f.bank = 0;
      f.speed = pose.speed / 1.943844;
      requestAnimationFrame(hold);
    };
    hold();
    window.reviewReady = true;
  },150);
}
async function measure({duration,speed}) {
  const composer=window.__flyComposer, renderer=composer.renderer;
  const gl=renderer.getContext(), ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const frameTimes=[], draws=[], tris=[], gpu=[], pending=[], tiers=new Set();
  const original=composer.render;
  let i=0, prev;
  // Sample the existing compositor, including the world render. Never wait
  // for query results on the critical path. Discard disjoint measurements.
  composer.render=function(...args){
    const t=performance.now();
    if (prev!=null) frameTimes.push(t-prev);
    prev=t;
    const tier=window.__flyStore.getState().qualityTier;
    tiers.add([tier,renderer.getPixelRatio(),window.__fly.cinemaProfile?.name].join('/'));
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
    medianMs:q(frameTimes,.5),p95Ms:q(frameTimes,.95),gpuSamples:gpu.length,medianGpuMs:q(gpu,.5),p95GpuMs:q(gpu,.95),
    p99Ms:q(frameTimes,.99),worstMs:q(frameTimes,1),missed:frameTimes.filter(t=>t>25).length,
    medianDraws:q(draws,.5),peakDraws:q(draws,1),medianTriangles:q(tris,.5),peakTriangles:q(tris,1),
    textures:renderer.info.memory.textures,programs:renderer.info.programs.length};
}
async function run(browser, spec) {
  const [name,arm] = spec.split(':');
  const pose = scenes[name];
  assert.ok(pose && ['off','on','default'].includes(arm));
  const page = await browser.newPage(pose.phone
    ? {viewport:{width:844,height:390},deviceScaleFactor:2,isMobile:true,hasTouch:true}
    : {viewport:{width:1668,height:1260}});
  const errors = [];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
  page.on('console',m=>{if (m.type()==='error' && /WebGLProgram|Shader Error|GLSL|INVALID_/.test(m.text())) {
    console.error(m.text().slice(-1800)); errors.push(m.text());
  }});
  const file = path.join(root,name+'-'+arm);
  try {
    await page.addInitScript(install,pose);
    const flag = arm==='default' ? '' : '&flags='+(arm==='on'?'':'-')+'CITY_NIGHT';
    await page.goto(origin+'/?graphicsReview=1'+flag,{waitUntil:'domcontentloaded',timeout:120000});
    await page.waitForFunction(()=>window.reviewReady,null,{timeout:140000});
    // The production cloud pass publishes r25 once the sky can render.
    // Some development builds also report pending frames explicitly.
    await page.waitForFunction(()=>{
      const sky = window.__fly?.immersiveClouds;
      return sky?.r25 && sky.presented!==false && !!window.__flyComposer?.renderer;
    },null,{timeout:80000});
    await page.waitForTimeout(Number(process.env.SETTLE_MS || 16000));
    const info = await page.evaluate(()=>{
      const rt = window.__fly, e = rt.cinemaEnvironment, s = window.__flyStore.getState();
      const gl = document.querySelector('canvas[data-engine]')?.getContext('webgl2');
      const debug = gl?.getExtension('WEBGL_debug_renderer_info');
      const bloom=window.__flyComposer.passes.flatMap(p=>p.effects||[]).find(e=>e.name==='BloomEffect');
      const targets=bloom?[bloom.luminancePass.renderTarget,...bloom.mipmapBlurPass.downsamplingMipmaps,...bloom.mipmapBlurPass.upsamplingMipmaps]:[];
      return {tier:s.qualityTier,preset:s.qualityPreset,flags:window.__flyUrlFlags,
        bloomPixels:[...new Set(targets)].reduce((n,t)=>n+t.width*t.height,0),
        profile:rt.cinemaProfile?.name,cloudSteps:rt.immersiveClouds?.steps,worldDegraded:rt.worldDegraded,
        renderer:debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),width:gl?.drawingBufferWidth,
        night:e.night, day:e.day, cover:e.overcast, fog:e.fog, key:e.sun, fill:e.fill, moon:e.moonW,
        exposure:e.exposure,horizon:e.horizon,zenith:e.zenith,cloud:e.cloudLower,city:e.cityBounce,
        nightLights:window.__flyLivingGround?.stats()?.nightLights?.params,
        zoom:rt.chaseRig?.zoom, roads:rt.satRoads?.stats?.chunks, bearing:rt.nightBearing,
        altM:rt.flight.pos.y,heading:rt.flight.heading*180/Math.PI,
        sky:rt.immersiveClouds?.r25,cloudWarm:rt.cloudWarm?.status,
        calls:window.__graphicsReview?.drawCalls,buildings:rt.satBuildings?.stats?.chunks};
    });
    await page.screenshot({path:file+'.png'});
    const duration=Number(process.env.FLIGHT_MS);
    if (duration>0) {
      info.flight=await page.evaluate(measure,{duration,speed:pose.speed});
      await page.screenshot({path:file+'-end.png'});
    }
    console.log(spec, JSON.stringify(info));
    writeFileSync(file+'.json',JSON.stringify({...info,errors},null,2)+'\n');
    assert.deepEqual(errors,[]);
    assert.equal(info.flags?.CITY_NIGHT,arm==='default' ? undefined : arm==='on');
    assert.equal(Number.isFinite(info.city),arm!=='off','Check the active lighting in the rendered scene');
    assert.equal(info.preset,pose.tier);
    if(!pose.auto)assert.equal(info.tier,pose.step || (pose.tier==='ultra'?'high':pose.tier));
    assert.ok(Math.abs(info.altM-pose.altM)<4 && Math.abs(info.heading-pose.headingDeg)<1);
    assert.equal(info.night, name==='day'?0:1);
    if (duration>0) assert.ok(info.flight.frames>1 && (pose.auto || info.flight.tiers.length===1));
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
    for (const spec of process.argv.length>3 ? process.argv.slice(3) : ['creek:off','creek:on','coast:off','coast:on']) await run(browser,spec);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
