// Local production smoke. Playwright's temporary profiles do not touch player saves.
// node scripts/review-scenic-flights.cjs http://127.0.0.1:4097 run-label desktop
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const [origin,label,layout='desktop']=process.argv.slice(2);
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
assert.match(label,/^[\w-]+$/);
const folder=path.join('.graphics-review','gp-6c0d84896',label);
fs.mkdirSync(folder,{recursive:true});
const mobile=layout!=='desktop';
const viewport=mobile?(layout==='portrait'?{width:390,height:844}:{width:844,height:390}):{width:1440,height:900};
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage({viewport,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile});
  page.setDefaultTimeout(65000);
  const errors=[];
  page.on('pageerror',e=>errors.push((e.stack||e.message).slice(0,1000)));
  page.on('console',m=>{if(m.type()==='error'&&/WebGLProgram|shader error|context lost/i.test(m.text()))errors.push(m.text().slice(0,250))});
  const shot=name=>page.screenshot({path:path.join(folder,name+'.png'),timeout:15000});
  const by=id=>page.getByTestId(id);
  const click=locator=>mobile?locator.tap():locator.click();
  const report=async()=>page.evaluate(()=>{
    const r=window.__fly,s=window.__flyStore?.getState();
    const el=document.querySelector('.scenic-hud');
    return {screen:s?.screen,phase:s?.phase,camera:s?.f35PilotSeat?'pilot':s?.cameraMode,boot:window.__flyBoot?.pct,
      heading:r?.flight?.heading,altitude:r?.flight?.pos?.y,agl:r?.flight?.agl,
      launch:r?.lastLaunch?.destId,hud:el?.textContent,worldLoading:r?.worldLoading,
      epoch:s?.warpEpoch,held:r?.scenicRun?.progress.active.elapsed,
      journey:JSON.parse(localStorage.getItem('fly-adventures-v1')||'null')?.progress?.active?.id,
      fill:window.__flyStats?.horizonFill,flags:window.__flyUrlFlags};
  });
  try {
    await page.addInitScript(mobile=>{
      localStorage.setItem('fly-quality-tier',mobile?'medium':'high');
      localStorage.setItem('fly-controls-seen','1');
      localStorage.setItem('fly-last-setup-v1',JSON.stringify({v:1,at:1,flightMode:'free',aircraftId:'prop',dest:'grand-canyon'}));
      localStorage.setItem('fly-f35-view','outside');
      localStorage.setItem('fly-sound-on','0');
      localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'done'}}));
      localStorage.setItem('fly-adventures-v1',JSON.stringify({version:2,progress:{active:{id:'canyon-discovery',index:2,aircraftId:'prop',status:'paused',conditions:'live'}}}));
    },mobile);
    await page.route('**/api/aircraft?*',r=>r.fulfill({json:{ac:[],now:1782046800}}));
    await page.goto(origin+'/?graphicsReview=1&flags=SCENIC_FLIGHTS,DISTANT_CITY&sunUtc=2026-06-21T20:46:00Z&weather=baseline',{waitUntil:'domcontentloaded'});
    const previous=await page.evaluate(()=>localStorage.getItem('fly-last-setup-v1'));
    await click(by('title-explore'));
    await click(by('hangar-pick-prop'));
    await page.locator('[data-testid="hangar"][data-exterior-ready="true"]').waitFor({timeout:65000});
    await page.waitForTimeout(450);
    await shot('destinations');
    await click(by('hangar-dest-manhattan'));
    await by('scenic-picker').waitFor();
    await page.waitForTimeout(1300);
    await shot('picker');
    const option=key=>layout==='landscape'?page.getByRole('combobox',{name:'Flight options'}).selectOption('manhattan-skyline:'+key):click(by('scenic-'+key));
    await option('turn');
    await page.waitForTimeout(400);
    if(!mobile) {
      await page.keyboard.press('Escape');
      await by('hangar-dest-search').fill('Manhattan');
      await page.keyboard.press('Enter');
    }
    if(!mobile){
      await click(by('scenic-journey'));
      await click(by('hangar-fly'));
      assert.match(await by('scenic-picker').getByRole('alert').innerText(),/replaces your saved/);
      assert.equal((await report()).journey,'canyon-discovery');
    }
    await option('line');
    await page.waitForTimeout(1500);
    await shot('choice');
    console.log('picker',await report());
    await click(by('hangar-fly'));
    await page.waitForFunction(()=>window.__fly?.scenicRun?.progress.active.elapsed>.3,null,{timeout:150000});
    await by('adventure-hud').waitFor();
    await by('warp-hold').waitFor({state:'hidden',timeout:115000});
    await page.waitForTimeout(1100);
    await shot('flight');
    const initial=await report();
    assert.equal(initial.journey,'canyon-discovery');
    assert.match(initial.launch,/scenic:manhattan-skyline:line:prop/);
    console.log('flight',initial);
    if(!mobile){
      await page.keyboard.press('4');
      await page.waitForFunction(initial=>(window.__flyStore.getState().f35PilotSeat?'pilot':'chase')!==initial,initial.camera);
      await page.waitForTimeout(800);
      await shot('cockpit');
      assert.notEqual((await report()).camera,initial.camera);
    }
    await click(page.getByRole('button',{name:'Retry flight',exact:true}));
    await page.waitForFunction(epoch=>window.__flyStore.getState().warpEpoch!==epoch && window.__fly?.scenicRun?.progress.active.elapsed>.2,initial.epoch,{timeout:100000});
    await by('warp-hold').waitFor({state:'hidden',timeout:115000});
    if(layout==='desktop' && process.env.REVIEW_COMPLETE==='1'){
      // Fly the live controller through the real steering path. Only the
      // stick signal changes. No pose override or direct progress writes.
      await page.evaluate(()=>{
        const r=window.__fly, f=r.flight, step=f.step.bind(f), run=r.scenicRun;
        const rad=Math.PI/180,clamp=v=>Math.max(-1,Math.min(1,v));
        const stats=window.__scenicProof={frames:0,minAGL:Infinity,maxBank:0};
        f.step=(dt,cmd)=>{
          const target=run.plan.course.points[run.passed];
          if(!target||run.result)return step(dt,cmd);
          const p=r.engine.worldToGeo(f.pos);
          const x=(target.lon-p.x)*111320*Math.cos(p.y*rad),y=(target.lat-p.y)*111320;
          const turnError=(Math.atan2(x,y)-f.heading+Math.PI*5)%(Math.PI*2)-Math.PI;
          const maxTurn=f.cfg.maxYawRateDeg*rad*2.2*(f.speed>f.cfg.highSpeedTurnCutover?.5:1);
          const elevation=Math.atan2(target.altM-p.z,Math.max(250,Math.hypot(x,y)));
          stats.minAGL=Math.min(stats.minAGL,f.agl);
          stats.maxBank=Math.max(stats.maxBank,Math.abs(f.bank)/rad);
          stats.frames++;
          return step(dt,{...cmd,turn:clamp(turnError*.8/maxTurn),pitch:clamp((elevation-f.pitch)*1.5/(f.cfg.maxPitchRateDeg*rad)),speedPreset:'cruise'});
        };
      });
      await page.waitForFunction(()=>window.__fly.scenicRun.passed>=3||window.__fly.scenicRun.result,null,{timeout:100000});
      await shot('turn');
      await page.waitForFunction(()=>!!window.__fly.scenicRun.result,null,{timeout:110000});
      await page.waitForTimeout(500);
      await shot('result');
      const data=await page.evaluate(()=>({...window.__scenicProof,score:window.__fly.scenicRun.result,
        passed:window.__fly.scenicRun.passed,bests:localStorage.getItem('fly-scenic-bests-v1')}));
      console.log('Flying result',JSON.stringify(data));
      assert.equal(data.score.kind,'complete');
      assert.equal(data.passed,9);
      assert.ok(data.minAGL>100&&data.frames>100&&data.bests);
    }
    await click(page.getByRole('button',{name:'Continue free flight',exact:true}));
    await by('adventure-hud').waitFor({state:'hidden'});
    const final=await report();
    assert.equal(final.journey,'canyon-discovery');
    assert.equal(final.screen,'flight');
    assert.equal(await page.evaluate(()=>localStorage.getItem('fly-last-setup-v1')),previous);
    assert.deepEqual(errors,[]);
    console.log('PASS',layout,final);
  } catch(e) {
    console.error(String(e),await report().catch(()=>null),errors);
    await shot('error').catch(()=>{});
    process.exitCode=1;
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
