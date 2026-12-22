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
const aircraft=process.env.REVIEW_AIRCRAFT||'prop', activity=process.env.REVIEW_ACTIVITY||'line';
assert.ok(['prop','fighter'].includes(aircraft)&&['line','turn'].includes(activity));
const flags=process.env.REVIEW_FLAGS||'SCENIC_FLIGHTS,DISTANT_CITY';
assert.ok(flags.split(',').includes('SCENIC_FLIGHTS'),'the course tests require the scenic flag');
const viewport=mobile?(layout==='portrait'?{width:390,height:844}:{width:844,height:390}):{width:1440,height:900};
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage({viewport,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,
    reducedMotion:process.env.REVIEW_REDUCED==='1'?'reduce':'no-preference'});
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
      if(!mobile){
        const pad=window.reviewPad={index:0,mapping:'standard',connected:true,axes:[0,0],buttons:Array.from({length:8},()=>({value:0,pressed:false}))};
        Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
      }
      // Seed only the first visit. A reload must read what the game left.
      if(sessionStorage.getItem('seeded'))return;
      sessionStorage.setItem('seeded','1');
      localStorage.setItem('fly-quality-tier',mobile?'medium':'high');
      localStorage.setItem('fly-controls-seen','1');
      localStorage.setItem('fly-last-setup-v1',JSON.stringify({v:1,at:1,flightMode:'free',aircraftId:'prop',dest:'grand-canyon'}));
      localStorage.setItem('fly-f35-view','outside');
      localStorage.setItem('fly-sound-on','0');
      localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'done'}}));
      localStorage.setItem('fly-adventures-v1',JSON.stringify({version:2,progress:{active:{id:'canyon-discovery',index:2,aircraftId:'prop',status:'paused',conditions:'live'}}}));
    },mobile);
    await page.route('**/api/aircraft?*',r=>r.fulfill({json:{ac:[],now:1782046800}}));
    await page.goto(origin+'/?graphicsReview=1&flags='+flags+'&sunUtc=2026-06-21T20:46:00Z&weather=baseline',{waitUntil:'domcontentloaded'});
    const previous=await page.evaluate(()=>localStorage.getItem('fly-last-setup-v1'));
    await click(by('title-explore'));
    await click(by('hangar-pick-'+aircraft));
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
      await click(page.getByRole('button',{name:/Add to favorites.*Manhattan/}));
      await click(page.getByRole('button',{name:'All destinations'}));
      await click(page.getByRole('button',{name:'Favorites',exact:true}));
      await click(by('hangar-dest-manhattan'));
      await page.getByRole('button',{name:/Remove from favorites.*Manhattan/}).waitFor();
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
    await option(activity);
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
    assert.ok(initial.launch.includes('scenic:manhattan-skyline:'+activity+':'+aircraft));
    assert.equal(await page.evaluate(()=>window.__flyStore.getState().soundOn),false);
    const overlaps=await page.locator('.scenic-hud').evaluate(el=>{
      const a=el.getBoundingClientRect(),bad=[];
      for(const node of document.querySelectorAll('.flight-shortcuts button,.flight-power button,[data-testid="touch-joystick"],[data-testid="touch-fab"]')){
        const b=node.getBoundingClientRect();
        if(b.width&&b.height&&b.x<a.right&&a.x<b.right&&b.y<a.bottom&&a.y<b.bottom)bad.push(node.getAttribute('aria-label')||node.dataset.testid);
      }
      return bad;
    });
    assert.deepEqual(overlaps,[]);
    console.log('flight',initial);
    if(!mobile){
      await page.keyboard.press('Escape');
      await click(by('pause-hangar'));
      await click(page.getByRole('button',{name:'Continue flight',exact:true}));
      await by('adventure-hud').waitFor();
      const resumed=await report();
      assert.equal(resumed.epoch,initial.epoch);
      assert.ok(resumed.held>=initial.held);
      await page.keyboard.press('4');
      await page.waitForFunction(initial=>(window.__flyStore.getState().f35PilotSeat?'pilot':'chase')!==initial,initial.camera);
      await page.waitForTimeout(800);
      await shot('cockpit');
      assert.notEqual((await report()).camera,initial.camera);
      if(process.env.REVIEW_MISS==='1'){
        await page.keyboard.down('ArrowLeft');
        await page.waitForTimeout(720);
        await page.keyboard.up('ArrowLeft');
        await page.waitForFunction(()=>!!window.__fly?.scenicRun?.result,null,{timeout:65000});
        await shot('miss');
        const miss=await page.evaluate(()=>({passed:window.__fly.scenicRun.passed,result:window.__fly.scenicRun.result}));
        console.log('First gate',miss);
        assert.equal(miss.passed,0);
        assert.equal(miss.result.kind,'missed');
        assert.match(miss.result.tip,/right/i);
      }
    }
    await click(page.getByRole('button',{name:'Retry flight',exact:true}));
    await page.waitForFunction(epoch=>window.__flyStore.getState().warpEpoch!==epoch && window.__fly?.scenicRun?.progress.active.elapsed>.2,initial.epoch,{timeout:100000});
    await by('warp-hold').waitFor({state:'hidden',timeout:115000});
    if(layout==='desktop' && process.env.REVIEW_COMPLETE==='1'){
      // Drive the browser Gamepad API through the game's native dead zone
      // and response curve. Do not replace a simulation step or edit a pose.
      await page.evaluate(()=>{
        const r=window.__fly, f=r.flight, run=r.scenicRun, pad=window.reviewPad;
        const rad=Math.PI/180,clamp=v=>Math.max(-1,Math.min(1,v));
        const stats=window.__scenicProof={frames:0,minAGL:Infinity,maxBank:0};
        function steer(){
          const target=run.plan.course.points[run.passed];
          if(!target||run.result||run!==r.scenicRun){pad.axes=[0,0];return;}
          const p=r.engine.worldToGeo(f.pos);
          const x=(target.lon-p.x)*111320*Math.cos(p.y*rad),y=(target.lat-p.y)*111320;
          const turnError=(Math.atan2(x,y)-f.heading+Math.PI*5)%(Math.PI*2)-Math.PI;
          const maxTurn=f.cfg.maxYawRateDeg*rad*2.2*(f.speed>f.cfg.highSpeedTurnCutover ? .5 : 1);
          const elevation=Math.atan2(target.altM-p.z,Math.max(250,Math.hypot(x,y)));
          const shape=v=>Math.abs(v)<.001?0:Math.sign(v)*(.025+.975*Math.pow(Math.abs(clamp(v)),1/1.8));
          const turn=shape(turnError*.8/maxTurn),pitch=shape((elevation-f.pitch)*1.5/(f.cfg.maxPitchRateDeg*rad));
          const length=Math.hypot(turn,pitch),k=length ? .86+.14/length : 0;
          pad.axes=[turn*k,pitch*k];
          stats.minAGL=Math.min(stats.minAGL,f.agl);
          stats.maxBank=Math.max(stats.maxBank,Math.abs(f.bank)/rad);
          stats.frames++;
          requestAnimationFrame(steer);
        }
        requestAnimationFrame(steer);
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
      if(activity==='line'&&aircraft==='prop')assert.equal(data.passed,9);
      assert.equal(data.passed,await page.evaluate(()=>window.__fly.scenicRun.plan.course.points.length));
      assert.ok(data.minAGL>100&&data.frames>100&&data.bests);
    }
    await click(page.getByRole('button',{name:'Continue free flight',exact:true}));
    await by('adventure-hud').waitFor({state:'hidden'});
    const final=await report();
    assert.equal(final.journey,'canyon-discovery');
    assert.equal(final.screen,'flight');
    assert.equal(await page.evaluate(()=>localStorage.getItem('fly-last-setup-v1')),previous);
    const best=await page.evaluate(()=>localStorage.getItem('fly-scenic-bests-v1'));
    await page.reload({waitUntil:'domcontentloaded'});
    await by('title-explore').waitFor();
    assert.equal((await report()).journey,'canyon-discovery');
    assert.equal(await page.evaluate(()=>localStorage.getItem('fly-last-setup-v1')),previous);
    assert.equal(await page.evaluate(()=>localStorage.getItem('fly-scenic-bests-v1')),best);
    assert.deepEqual(errors,[]);
    console.log('PASS',layout,final);
  } catch(e) {
    console.error(String(e),await report().catch(()=>null),errors);
    await shot('error').catch(()=>{});
    process.exitCode=1;
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
