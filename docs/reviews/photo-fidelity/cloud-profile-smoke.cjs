// Real Enhanced scene in desktop Chrome. 'touch' selects the game's genuine
// phone material and march profile through touch/viewport emulation on this
// host. No claim about Safari, device temperature or an actual iPhone.
// node .../cloud-profile-smoke.cjs <URL> <report folder> <build ID> [touch|high]
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{flightBuildId}=require('../../../scripts/fidelity-run-meta.cjs');
const {captureStreamersSettled}=require('../../../scripts/graphics-capture-census.cjs');
const {inspectCloudIBL}=require('./cloud-ibl-proof.cjs');
const [url,out,id,mode='touch']=process.argv.slice(2),touch=mode==='touch';assert.ok(url&&out&&id&&['touch','high'].includes(mode));
const flags=['BAY_LIGHT','BAY_CLOUDS','BAY_SURFACES','PHOTO_LIGHT','PHOTO_CLOUDS','PHOTO_SURFACES'];
const utc='2026-09-22T19:20:41.832Z',link=new URL(url);for(const [k,v] of Object.entries({at:'25.7623,-80.1743,1837',aircraft:'prop',sunUtc:utc,weather:'broken',graphicsReview:1,flags:flags.join(',')}))link.searchParams.set(k,v);
fs.mkdirSync(out,{recursive:true});const report={status:'INCOMPLETE',physicalPhone:false,method:'Normal Enhanced Satellite flight in desktop Chrome. Weather is held, traffic is empty, and the aircraft is held still during the proof. PMREM data is read from the actual linked GPU program after a live bake.',url:link.href,expectedBuild:id,profile:mode,pageErrors:[],shaderErrors:[]};
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
 try{
  report.chrome=browser.version();const page=await browser.newPage(touch?{viewport:{width:844,height:390},deviceScaleFactor:3,isMobile:true,hasTouch:true}:{viewport:{width:1600,height:900},deviceScaleFactor:1});page.setDefaultTimeout(120000);
  page.on('pageerror',e=>report.pageErrors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/WebGLProgram|GLSL|Shader Error|GL_INVALID|CONTEXT_LOST/i.test(m.text()))report.shaderErrors.push(m.text().slice(0,1400));});
  await page.addInitScript(t=>{for(const [k,v] of Object.entries({'fly-quality-tier':t?'medium':'high','fly-map-style-2':'satellite','fly-visuals':'enhanced','fly-controls-seen':'1','fly-sound-on':'0'}))localStorage.setItem(k,v);localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'done'}}));window.__flyGovPin='hold';},touch);
  await page.route('**/api/aircraft?**',r=>r.fulfill({json:{ac:[],total:0,now:Date.parse(utc)/1000,source:'empty traffic smoke'}}));await page.route('**/api/weather**',r=>r.fulfill({json:{found:false}}));
  const res=await page.goto(link.href,{waitUntil:'domcontentloaded'});report.build=flightBuildId(await res.text());assert.equal(report.build,id);
  await page.waitForFunction(()=>window.__flyStore?.getState().screen==='flight'&&window.__flyBoot?.pct===100);
  await page.evaluate(()=>{const r=window.__fly;window.__flyStore.getState().selectF35View(false);r.autopilot.disengage();if(!r.warpToGeo(25.7623,-80.1743,{altM:560,headingRad:306*Math.PI/180,name:null}))throw Error('Warp failed');r.flight.step=()=>{};r.chaseCam?.snap();});
  await page.waitForFunction(()=>{const r=window.__fly;return r.terraStats?.sharp&&!r.worldLoading&&r.weather.wx.state==='broken'&&r.satBuildings?.stats?.ready>0&&r.earthSurface?.ready>0;},null,{polling:300});await page.waitForFunction(captureStreamersSettled,null,{polling:300});
  // Keep diagnostics out of frame timing. Poll the reference and actual
  // upload on this one dedicated context after the visible cloud draw starts.
  await page.waitForFunction(()=>window.__fly?.cinemaIBL?.cloudField>.98,null,{polling:300,timeout:180000});
  for(let i=0;i<40;i++){report.cloudIBL=await page.evaluate(inspectCloudIBL);if(report.cloudIBL.ready)break;await page.waitForTimeout(350);}
  const {image,...obs}=await page.evaluate(async()=>{
   const r=window.__fly,c=window.__flyComposer,R=c.getRenderer(),g=R.getContext(),cloud=c.passes.find(p=>p.r25&&p.uniforms?.phase),s=window.__flyStore.getState();
   const image=await new Promise((ok,fail)=>{const old=c.render,t=setTimeout(()=>{c.render=old;fail(Error('No native frame'));},10000);c.render=function(...args){c.render=old;const x=old.apply(this,args);clearTimeout(t);ok(R.domElement.toDataURL('image/png').split(',')[1]);return x;};});
   const programs=R.info.programs.filter(x=>x.program),errors=programs.filter(x=>!g.getProgramParameter(x.program,g.LINK_STATUS)).map(x=>g.getProgramInfoLog(x.program));
   return{image,gpu:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),buffer:[g.drawingBufferWidth,g.drawingBufferHeight],composer:[c.inputBuffer.width,c.inputBuffer.height],profile:r.cinemaProfile.name,coarse:matchMedia('(pointer:coarse)').matches,touchPoints:navigator.maxTouchPoints,
    world:{terrainSharp:r.terraStats.sharp,buildingChunks:r.satBuildings.stats.ready,waterTiles:r.earthSurface.ready,loading:r.worldLoading,degraded:!!r.worldDegraded,geo:r.engine.worldToGeo(r.flight.pos).toArray()},mainDraws:R.__flyMainDraw?.frames,mode:s.visuals,map:s.mapStyle,pins:window.__flyUrlFlags,
    totalPrograms:programs.length,unlinkedPrograms:errors,glError:g.getError(),lost:g.isContextLost(),cloud:{field:cloud.stats.densityModel,volume:cloud.volumeReady,steps:cloud.uniforms.steps.value,lightSamples:cloud.uniforms.lightSamples.value,target:[cloud.target.width,cloud.target.height],march:cloud.r25.march.fragmentShader.includes('photoWaterLight(p,d,'),caster:cloud.r25.composite.fragmentShader.includes('uniform sampler2D uPhotoWeather;'),filtered:cloud.r25.filter.fragmentShader.includes('vec4 centre=texture2D(clouds,vUv);')}};
  });report.observed=obs;const bytes=Buffer.from(image,'base64');fs.writeFileSync(path.join(out,'world.png'),bytes);report.image={path:'world.png',width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),sha256:createHash('sha256').update(bytes).digest('hex')};
  assert.ok(report.cloudIBL.ready,'A live sky bake must upload the available cloud field');assert.equal(report.cloudIBL.deviceCubeFaceSize,touch?128:256);
  assert.deepEqual(obs.composer,obs.buffer);assert.deepEqual(obs.buffer,[report.image.width,report.image.height]);assert.equal(obs.mode,'enhanced');assert.equal(obs.map,'satellite');assert.ok(obs.cloud.filtered&&obs.cloud.caster&&obs.cloud.march&&obs.cloud.volume);assert.equal(obs.cloud.field,'photo-water-clouds');
  assert.equal(obs.profile.startsWith('phone'),touch);if(touch)assert.ok(obs.coarse&&obs.touchPoints>0&&obs.cloud.lightSamples<=2);for(const k of flags)assert.equal(obs.pins[k],true);
  assert.deepEqual(obs.unlinkedPrograms,[]);assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.shaderErrors,[]);assert.equal(obs.glError,0);assert.ok(!obs.lost&&!obs.world.degraded);report.status='PASS';
  console.log('PASS',obs.profile,obs.buffer,obs.cloud,report.cloudIBL.deviceCubeFaceSize);
 }catch(e){report.status='FAIL';report.failure=e.stack;console.error(e);process.exitCode=1;}finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
