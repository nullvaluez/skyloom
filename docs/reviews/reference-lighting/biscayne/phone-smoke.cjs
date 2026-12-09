// Frame and shader evidence from desktop Chrome's touch emulation. It cannot
// measure iOS Safari performance, battery, temperature or its GPU driver.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const { flightBuildId } = require('../../../../scripts/fidelity-run-meta.cjs');
const { captureStreamersSettled } = require('../../../../scripts/graphics-capture-census.cjs');

const origin = process.argv[2] || 'http://127.0.0.1:3666';
const reviewRoot = path.resolve(process.env.FLY_BISCAYNE_REVIEW_DIR || '.graphics-review/biscayne-lighting-v2');
const out = path.resolve(process.argv[3] || path.join(reviewRoot,'checks/phone-emulation'));
const finalManifest=path.join(reviewRoot,'after/broken/manifest.json');
const expectedBuild=process.argv[4]||(fs.existsSync(finalManifest)?JSON.parse(fs.readFileSync(finalManifest)).build:null);
const url = new URL(origin);
const pose = {lat:25.7623, lon:-80.1743, altM:560, headingDeg:306};
const utc = '2026-09-22T19:20:41.832Z';
const flags = ['BAY_LIGHT', 'BAY_SURFACES', 'BAY_CLOUDS'];
Object.entries({at:[pose.lat,pose.lon,Math.round(pose.altM/.3048)].join(','),sunUtc:utc,
  aircraft:'prop',weather:'broken',graphicsReview:1,flags:flags.join(',')}).forEach(([k,v])=>url.searchParams.set(k,v));
fs.mkdirSync(out,{recursive:true});
const report = {status:'INCOMPLETE',physicalPhone:false,method:'Desktop Chromium touch and mobile viewport on the host GPU. Native world canvas from an ordinary presented flight frame, with the flight parked during the smoke. The imagery, OSM tiles and render programs are live. Only weather and traffic API replies are held for repeatability.',
  utc,pose,url:url.href,suppliedSettings:{qualityPreset:'medium',governor:'hold',viewport:[844,390],deviceScaleFactor:3,isMobile:true,hasTouch:true},
  recordedAt:new Date().toISOString(),pageErrors:[],shaderErrors:[],failedRequests:{}};
const save = ()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
  try{
    report.chrome=browser.version();
    const page=await browser.newPage({viewport:{width:844,height:390},deviceScaleFactor:3,isMobile:true,hasTouch:true});
    page.setDefaultTimeout(120000);
    page.on('pageerror',e=>report.pageErrors.push(e.message));
    page.on('console',m=>{if(m.type()==='error'&&/WebGLProgram|GLSL|Shader Error|CONTEXT_LOST|GL_INVALID/i.test(m.text()))report.shaderErrors.push(m.text().slice(0,1000));});
    page.on('response',r=>{if(r.status()>=400){const key=new URL(r.url()).host+' '+r.status();report.failedRequests[key]=(report.failedRequests[key]||0)+1;}});
    await page.addInitScript(()=>{
      for(const [k,v] of Object.entries({'fly-quality-tier':'medium','fly-map-style-2':'satellite','fly-visuals':'enhanced','fly-controls-seen':'1','fly-sound-on':'0'}))localStorage.setItem(k,v);
      localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'done'}}));
      window.__flyGovPin='hold';
    });
    await page.route('**/api/aircraft?**',r=>r.fulfill({json:{ac:[],total:0,now:Date.parse(utc)/1000,source:'empty traffic smoke'}}));
    await page.route('**/api/weather**',r=>r.fulfill({json:{found:false}}));
    const response=await page.goto(url.href,{waitUntil:'domcontentloaded'});
    report.build=flightBuildId(await response.text());report.expectedBuild=expectedBuild;assert.ok(report.build);if(expectedBuild)assert.equal(report.build,expectedBuild);
    await page.waitForFunction(()=>window.__flyStore?.getState().screen==='flight'&&window.__flyBoot?.pct===100);
    await page.evaluate(p=>{
      const r=window.__fly;window.__flyStore.getState().selectF35View(false);r.autopilot.disengage();
      if(!r.warpToGeo(p.lat,p.lon,{altM:p.altM,headingRad:p.headingDeg*Math.PI/180,name:null}))throw Error('Warp failed');
      r.flight.step=()=>{};r.chaseCam?.snap();
    },pose);
    await page.waitForFunction(()=>{
      const r=window.__fly;return r.terraStats?.sharp&&!r.worldLoading&&r.weather.wx.state==='broken'&&r.satBuildings?.stats?.ready>0&&
        r.satSkyline?.stats?.ready>0&&r.earthSurface?.ready>0&&!document.querySelector('[data-testid="warp-hold"],[data-testid="boot-screen"],[data-testid="boot-strip"]');
    },undefined,{polling:250});
    await page.waitForFunction(captureStreamersSettled,undefined,{polling:250});
    // The world boot and map readiness can precede the very first cloud
    // program link on a cold driver. Wait for an actual submitted R25 pass.
    await page.waitForFunction(()=>{
      const c=window.__flyComposer?.passes.find(p=>p.uniforms?.phase&&typeof p.driftX==='number'),w=c?.programWarm?.state;
      return !!c?.volumeReady&&(!w?.required||w.status==='ready')&&c.stats?.r25&&c.needsSwap&&c.uniforms.cinemaNoiseReady.value>.99;
    },undefined,{polling:250,timeout:180000});
    const {image,...observed}=await page.evaluate(async()=>{
      const r=window.__fly,state=window.__flyStore.getState(),c=window.__flyComposer,renderer=c.getRenderer(),gl=renderer.getContext();
      const image=await new Promise((ok,fail)=>{
        const old=c.render,timeout=setTimeout(()=>{c.render=old;fail(Error('No presented world frame'));},10000);
        c.render=function(...args){c.render=old;const v=old.apply(this,args);clearTimeout(timeout);ok(renderer.domElement.toDataURL('image/png').split(',')[1]);return v;};
      });
      const ext=gl.getExtension('WEBGL_debug_renderer_info'),keys=renderer.info.programs.map(p=>p.cacheKey||''),programs=renderer.info.programs.filter(p=>p.program);
      const cloud=c.passes.find(p=>p.r25?.march&&p.uniforms?.coverage);
      let resident=0,visible=0;r.engine.map.rootTile.traverse(o=>{if(o.isTile&&o.model?.geometry){resident++;if(o.visible&&o.model.visible)visible++;}});
      const tileStats=Object.fromEntries(['satBuildings','satSkyline','satRoads','satVeg'].map(k=>{const s=r[k]?.stats||{};return[k,Object.fromEntries(['ready','queued','building','sampling','failed'].map(n=>[n,s[n]??null]))];}));
      const canvas=renderer.domElement,progs=programs.filter(p=>!gl.getProgramParameter(p.program,gl.LINK_STATUS)).map(p=>gl.getProgramInfoLog(p.program));
      return {image,gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
        ua:navigator.userAgent,touchPoints:navigator.maxTouchPoints,coarse:matchMedia('(pointer:coarse)').matches,dpr:devicePixelRatio,
        cssViewport:[innerWidth,innerHeight],rendererDpr:renderer.getPixelRatio(),worldBuffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
        canvas:[canvas.width,canvas.height],composerBuffer:[c.inputBuffer.width,c.inputBuffer.height],contextLost:gl.isContextLost(),glError:gl.getError(),
        scene:state.screen,map:state.mapStyle,visuals:state.visuals,quality:state.qualityTier,preset:state.qualityPreset,camera:state.cameraMode,
        engineProfile:r.cinemaProfile,flags:window.__flyUrlFlags,pins:[window.__flyBayLightOverride?.enabled,window.__flyBaySurfacesOverride?.enabled,window.__flyBayCloudsOverride?.enabled],
        aircraft:state.aircraftId,sun:{sinEl:r.sun.sinEl,az:r.sun.az},weather:r.weather.wx.state,geo:r.engine.worldToGeo(r.flight.pos).toArray(),
        worldCurrentlyLoading:!!r.worldLoading,degraded:!!r.worldDegraded,boot:window.__flyBoot.pct,terrainSharp:!!r.terraStats.sharp,
        residentTerrainModels:resident,visibleTerrainModels:visible,streamers:tileStats,surfaceReady:r.earthSurface?.ready,surfacePending:r.earthSurface?.pending,
        drawFrames:renderer.__flyMainDraw?.frames,programsLinked:programs.length-progs.length,programLinkErrors:progs,
        compiledTags:[...new Set(keys.flatMap(k=>k.match(/\bbay[-_][\w-]{2,64}/gi)||[]))].sort(),
        cloud:cloud&&{march:cloud.r25.march.fragmentShader.includes('vec4 caps='),recess:cloud.r25.march.fragmentShader.includes('float recess='),
          r25Drawn:!!cloud.stats?.r25&&cloud.needsSwap,warm:cloud.programWarm?.state?.status,noiseReady:cloud.uniforms.cinemaNoiseReady.value,
          aircraftSunTransmission:cloud.stats?.aircraftSunTransmission,localReceiver:cloud.r25.composite.fragmentShader.includes('uniform vec4 uBayNearbySun;'),
          caster:cloud.r25.composite.fragmentShader.includes('vec4 caps='),steps:cloud.uniforms.steps.value,coverage:cloud.uniforms.coverage.value,
          lightTaps:cloud.r25.uniforms?.uLivTaps?.value}};
    });
    report.observed=observed;
    const bytes=Buffer.from(image,'base64');fs.writeFileSync(path.join(out,'world.png'),bytes);
    report.image={file:'world.png',sha256:createHash('sha256').update(bytes).digest('hex'),width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};
    assert.ok(observed.coarse&&observed.touchPoints>0&&observed.engineProfile?.name.startsWith('phone'),'stock phone profile');
    assert.deepEqual(observed.canvas,observed.worldBuffer);assert.deepEqual(observed.worldBuffer,[report.image.width,report.image.height]);
    assert.deepEqual(observed.worldBuffer,observed.composerBuffer);assert.ok(observed.visibleTerrainModels&&observed.residentTerrainModels&&observed.drawFrames);
    assert.equal(observed.visuals,'enhanced');assert.equal(observed.map,'satellite');assert.equal(observed.degraded,false);
    for(const f of flags)assert.equal(observed.flags[f],true);
    assert.deepEqual(observed.pins,[true,true,true]);
    for(const k of ['bay-architecture-','bay-water-','bay-paint-'])assert.ok(observed.compiledTags.some(t=>t.startsWith(k)),k);
    assert.ok(observed.cloud?.march&&observed.cloud.caster&&observed.cloud.recess,'candidate low-budget cloud programs');
    assert.ok(!observed.contextLost);assert.equal(observed.glError,0);assert.deepEqual(observed.programLinkErrors,[]);assert.ok(observed.programsLinked>0);
    assert.deepEqual(report.shaderErrors,[]);assert.deepEqual(report.pageErrors,[]);report.status='PASS';
    console.log('PASS',observed.engineProfile.name,observed.worldBuffer,observed.gpu,observed.programsLinked,'linked programs');
  } catch(e){report.status='FAIL';report.failure=e.stack;console.error(e);process.exitCode=1;}
  finally {save();await browser.close();}
})().catch(e=>{report.status='FAIL';report.failure=e.stack;save();console.error(e);process.exitCode=1;});
