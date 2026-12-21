// Headless production browser. Capture only Skyloom's master bus in a fresh
// profile. The route and switches below never touch a player's saved flight.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { attachFixture, fixturePin } = require('./_fixture');
const [base, label, mode = 'fleet'] = process.argv.slice(2);
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.match(label, /^[\w-]+$/);
assert.ok(['fleet', 'touch', 'warp'].includes(mode));
const dir = '.graphics-review/beta/' + label + '/' + mode;
fs.mkdirSync(dir, { recursive: true });
const phone = mode === 'touch';
const rows = [], errors = [];
const ids = ['fighter','military','warbird-jet','warbird-prop','f35','prop','glider',
  'bizjet','airliner','c17','cargo','flying-wing','concorde'];

async function fly(page) {
  const wait = (fn, arg) => page.waitForFunction(fn, arg, {timeout:90000});
  const shot = name => page.screenshot({path:dir+'/'+name+'.png'});
  const seat = async on => {
    if (phone) await page.getByTestId('quick-seat').tap();
    else await page.keyboard.press('4');
    await wait(value=>window.__fly.input.pilotLook===value,on);
  };
  await page.goto(base+'/?fly=manhattan&graphicsReview=1&aircraft=fighter&sunUtc=2026-12-14T17%3A30%3A00Z&weather=clear',
    {waitUntil:'domcontentloaded'});
  await wait(()=>window.__flyBoot?.pct===100 && window.__flyStore?.getState().screen==='flight' &&
    !window.__fly.worldLoading && !window.__fly.arrival?.veil);
  await page.keyboard.press('2');
  await page.evaluate(()=>window.__flyStore.getState().setHudMode('clean'));
  if(mode==='warp'){
    await seat(true);
    for(const [lat,lon,altM] of [[37.74,-119.59,3400],[40.7033,-74.017,950],[37.74,-119.59,3400],[40.7033,-74.017,950]]){
      const start=await page.evaluate(([lat,lon,altM])=>{
        const rt=window.__fly;
        rt.input.setTouchSteer(.8,.4,true);
        rt.input.setBoost(true);
        rt.input.press('x');
        if(rt.warpToGeo(lat,lon,{altM})===false)throw Error('Warp refused');
        return performance.now();
      },[lat,lon,altM]);
      await wait(()=>window.__fly.worldLoading);
      await wait(()=>!window.__fly.worldLoading);
      const liveMs=await page.evaluate(start=>performance.now()-start,start);
      await wait(()=>!window.__fly.arrival?.veil);
      const row=await page.evaluate(start=>{
        const r=window.__fly, f=r.flight, g=window.__graphicsReview;
        return {clearMs:performance.now()-start,lat:f.latDeg,bank:f.bank,boost:f.boosting,recovery:f.dynamics?.recovering,
          held:r.input.touch.active,seat:r.input.pilotLook,programs:g.programs,textures:g.textures,heap:performance.memory.usedJSHeapSize};
      },start);
      rows.push({lat,liveMs,...row});
      assert.ok(Math.abs(row.lat-lat)<.1 && !row.held && !row.boost && !row.recovery && Math.abs(row.bank)<.01 && row.seat);
      await shot('arrival-'+rows.length);
    }
    return;
  }
  await wait(()=>window.__fly.audio?.ctx?.state==='running');
  for(const id of phone ? ['fighter','warbird-prop','f35','c17'] : ids){
    await page.evaluate(id=>window.__flyStore.getState().setAircraftId(id),id);
    await wait(id=>{
      const rt=window.__fly;
      return rt.flight.cfg.aircraftId===id && rt.flight.aircraftVisual?.id===id && rt.audio.recording.voice &&
        !rt.input.pilotLook && rt.boost?.frac>.55;
    },id);
    await page.evaluate(()=>{
      const r=window.__fly, f=r.flight;
      f.speed=f.cfg.speeds.cruise;
      f.pos.y=Math.min(9000,f.cfg.ceiling-3000);
      f.armWarpTrim(f.pos.y);
      r.chaseRig.snap();
    });
    await page.waitForTimeout(1400);
    const record = await page.evaluate(()=>{
      const r=window.__fly, a=r.audio;
      const out=a.ctx.createMediaStreamDestination(), meter=a.ctx.createAnalyser();
      a.master.connect(out); a.master.connect(meter);
      meter.fftSize=4096;
      const rec=new MediaRecorder(out.stream,{mimeType:'audio/webm;codecs=opus'}),chunks=[];
      rec.ondataavailable=e=>chunks.push(e.data);
      rec.start();
      const samples=new Float32Array(meter.fftSize),trace=[];
      let phase='cruise';
      const t0=performance.now();
      const timer=setInterval(()=>{
        meter.getFloatTimeDomainData(samples);
        let peak=0,sum=0;
        for(const x of samples){peak=Math.max(peak,Math.abs(x));sum+=x*x;}
        const f=r.flight, voice=a.recording.voice;
        trace.push({phase,ms:performance.now()-t0,speed:f.speed,accel:f.airspeedRate,load:f.dynamics?.load,
          spool:f.engineSpool,voice:voice?.spool,exhaust:voice?.exhaust.gain.gain.value,
          boost:f.boosting,fov:r.camera.fov,punch:r.chaseRig._punchDeg,alt:f.pos.y,
          wind:a.windGain.gain.value,inside:r.input.pilotLook,peak,rms:Math.sqrt(sum/samples.length)});
      },50);
      window.changePhase=name=>{phase=name;};
      window.finishRecording=async()=>{
        clearInterval(timer);
        await new Promise(resolve=>{rec.onstop=resolve;rec.stop();});
        a.master.disconnect(meter);a.master.disconnect(out);
        for(const track of out.stream.getTracks())track.stop();
        const url=await new Promise(resolve=>{
          const reader=new FileReader();reader.onload=()=>resolve(reader.result);
          reader.readAsDataURL(new Blob(chunks));
        });
        return {trace,encoded:url.split(',')[1]};
      };
      return a.recording.url;
    });
    await shot(id+'-cruise');
    await page.waitForTimeout(850);
    await page.evaluate(()=>window.changePhase('fast'));
    if(phone)await page.getByTestId('touch-throttle-boost').tap();
    else await page.keyboard.down('Shift');
    await page.waitForTimeout(2000);
    if(phone)await page.getByTestId('touch-throttle-cruise').tap();
    else await page.keyboard.up('Shift');
    await page.evaluate(()=>window.changePhase('release'));
    await page.waitForTimeout(1150);
    await seat(true);
    await page.evaluate(()=>window.changePhase('cockpit'));
    await page.waitForTimeout(950);
    await shot(id+'-cockpit');
    await page.evaluate(()=>{window.changePhase('mute');window.__flyStore.getState().setSoundOn(false);});
    await page.waitForTimeout(780);
    const {trace,encoded}=await page.evaluate(()=>window.finishRecording());
    fs.writeFileSync(dir+'/'+id+'.webm',Buffer.from(encoded,'base64'));
    const peak=Math.max(...trace.map(t=>t.peak)), kick=Math.max(...trace.map(t=>t.punch));
    // On a busy renderer protocol delivery of the key-up can precede
    // the phase marker. Sample the powered interval itself.
    const cruise=trace.filter(t=>t.phase==='cruise').at(-1);
    const powered=trace.filter(t=>t.phase==='fast' && (id==='glider'||t.boost));
    const fast=powered.at(-1);
    assert.ok(fast && fast.ms-powered[0].ms>=1000,id+' sustained Fast');
    const result={id,record,peak,kick,cruiseRms:cruise?.rms,from:cruise?.speed,to:fast?.speed,spool:fast?.spool,
      muted:trace.at(-1).rms,recordedSpool:fast.voice};
    console.log(JSON.stringify(result));
    rows.push({...result,trace});
    assert.ok(peak<1 && cruise.rms>.0001 && fast.speed>cruise.speed && trace.at(-1).rms<.0001,id+' levels and speed');
    assert.ok(id==='glider' ? kick===0 && !fast.boost && !fast.spool : fast.boost && kick>1 && Math.abs(fast.spool-fast.voice)<.1,id+' delivered power');
    await seat(false);
    await page.evaluate(()=>window.__flyStore.getState().setSoundOn(true));
  }
  assert.equal(new Set(rows.map(r=>r.record)).size,rows.length);
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome',args:['--use-angle=d3d11']});
  const context=await browser.newContext({viewport:phone?{width:844,height:390}:{width:1280,height:800},
    hasTouch:phone,isMobile:phone});
  const fixture=await attachFixture(context);
  try {
    await context.addInitScript(pin=>{
      window.__flyTileFixture=pin;
      localStorage.setItem('fly-sound-on','1');
      localStorage.setItem('fly-f35-view','outside');
      localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'done',steeringInput:'keyboard'}}));
    },fixturePin(fixture.url));
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',msg=>{if(msg.type()==='error'&&/WebGLProgram|Shader Error/.test(msg.text()))errors.push(msg.text().slice(0,180));});
    await fly(page);
    assert.deepEqual(errors,[]);
  } finally {
    fs.writeFileSync(dir+'/review.json',JSON.stringify({browser:browser.version(),mode,rows,errors},null,2));
    await browser.close();await fixture.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
