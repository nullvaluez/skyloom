// Chrome, real title and hangar, actual controls. No simulator time/pose overrides.
const { chromium } = require('playwright');
const { pickDeparture, pickStart } = require('./_hangar-pick');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const [, , server='http://127.0.0.1:3396/', mode='desktop', sun='day', airport='KCMH', aircraft='bizjet', start='runway'] = process.argv;
const touch = mode === 'phone' || mode === 'thumb', holds = mode === 'pointer' || mode === 'thumb';
const original = mode === 'original', circuit=mode==='circuit';
const url = new URL(server);
if (!original) url.searchParams.set('flags',circuit?'RUNWAY_FLIGHT':'RUNWAY_FLIGHT,LOUNGE_GALLERY');
url.searchParams.set('graphicsReview','1');
url.searchParams.set('sunUtc',new Date(Date.UTC(2026,5,21,sun==='night'?5:17)).toISOString());
url.searchParams.set('weather','baseline');
const dir = '.graphics-review/runway-'+[mode,sun,airport,aircraft,start].join('-').replaceAll(':','_');
fs.mkdirSync(dir,{recursive:true});
(async()=>{
  const browser = await chromium.launch({channel:'chrome', args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
  const page = await browser.newPage({isMobile:touch,hasTouch:touch,deviceScaleFactor:1,
    viewport:touch?{width:390,height:844}:{width:1440,height:900}});
  const errors=[], steps=[];
  const cdp=touch?await page.context().newCDPSession(page):null;
  const hold=async (key,locator,stick=false)=>{
    if (!touch && !holds) return page.keyboard.down(key);
    if (holds && stick) {
      locator = button(key === 's' ? 'Hold to rotate' : 'Hold to flare');
      await locator.waitFor({state:'visible',timeout:6500});
      stick = false;
    }
    if (!touch) {
      await locator.hover();
      return page.mouse.down();
    }
    const b=await locator.boundingBox();assert.ok(b);
    const point={x:b.x+b.width/2,y:b.y+b.height/2};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    if (stick) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...point,y:point.y-46}]});
  };
  const release=key=>touch?cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}):holds?page.mouse.up():page.keyboard.up(key);
  page.on('pageerror', e=>{errors.push(e.message); console.log('page error',String(e.stack||e.message).slice(0,1200));});
  page.on('console', m=>{if(m.type()==='error'&&/Shader Error|WebGLProgram|context lost/i.test(m.text()))errors.push(m.text());});
  page.setDefaultTimeout(45000);
  const id = x=>page.getByTestId(x);
  const button = name=>page.getByRole('button',{name,exact:true});
  const press = x=>touch?x.tap():x.click();
  const wait = (fn,timeout=90000)=>page.waitForFunction(fn,null,{timeout});
  const checkControls=async()=>{
    const faults=await page.evaluate(()=>{
      const faults=[];
      const rect=sel=>document.querySelector(sel)?.getBoundingClientRect();
      const status=rect('.rwy-guide'), controls=rect('.rwy-controls');
      const stick=rect('[data-testid="touch-joystick"]'), menu=rect('[data-testid="touch-fab"]');
      const overlaps=(a,b)=>a?.width&&b?.width&&a.left<b.right&&a.right>b.left&&a.bottom>b.top&&a.top<b.bottom;
      if (!controls?.width) faults.push('missing controls');
      if (overlaps(status,menu)) faults.push('menu obscures cue');
      if (overlaps(controls,stick)) faults.push('stick obscures controls');
      for (const el of document.querySelectorAll('.rwy-dial,.rwy-controls button,.rwy-guide')) {
        const b=el.getBoundingClientRect();
        if(b.left<0 || b.right>innerWidth+1 || b.bottom>innerHeight+1 || b.top<0) faults.push('clipped '+el.className);
        if(el.matches('.rwy-dial') && (overlaps(b,status)||overlaps(b,controls))) faults.push('obscured '+el.className);
        if(el.matches('.rwy-dial') && b.left<.5*innerWidth && b.right>.5*innerWidth) faults.push('blocked centreline');
        if(el.matches('button') && stick?.width && (b.width<44||b.height<44)) faults.push('touch target '+el.textContent);
      }
      return faults;
    });
    assert.deepEqual(faults,[]);
  };
  const shot = async name=>{
    const row = await page.evaluate(()=>{
      const r=window.__fly,o=r?.operations,f=r?.flight;
      return {phase:o?.phase,speed:f?.speed,agl:f?.agl,alt:f?.pos.y,heading:f?.heading,pitch:f?.pitch,
        prefetch:r?.airports?.prefetchState(o?.airport?.id?.split(':')[0]),terminal:!!r?.runwayTerminal, elapsed:o?.elapsed, active:o?.runway, path:o?.profile&&o?.airport&&o?.runway?o.approachGuidance(f):null,
        contacts:o?.contactCount,touchdown:o?.lastTouchdown,reason:o?.reason,field:r?.runwayField?.stats,
        ground:r?.runwayField?.surfaceY(f.pos.x,f.pos.z,'runway'),gear:o?.gear,clearance:o?.profile?.clearance,throttle:o?.throttle};
    });
    steps.push({name,...row});
    console.log(name,row.phase,row.speed?.toFixed(2),row.agl?.toFixed(2),row.field?.state,row.reason||'');
    await page.screenshot({path:dir+'/'+name+'.jpg',quality:90,timeout:20000});
    if(!original&&!['failure','hangar','retry','depart-again','go-around'].includes(name)) await checkControls();
    return row;
  };
  try{
    await page.addInitScript(phone=>{
      localStorage.setItem('fly-controls-seen','1');
      localStorage.setItem('fly-sound-on','0');
      localStorage.setItem('fly-quality-tier',phone?'medium':'high');
      window.__flyGovPin='hold';
      window.__flyCloudFreeze=true;
    },touch);
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:250000});
    await id('title-takeoff-landing').waitFor({timeout:160000});
    await press(id('title-takeoff-landing'));
    await press(id('hangar-pick-'+aircraft));
    await pickDeparture(page,airport);
    await pickStart(page,start);
    await page.waitForFunction(()=>!document.querySelector('[data-testid="hangar-fly"]')?.disabled);
    await page.waitForTimeout(850);
    await shot('hangar');
    await press(id('hangar-fly'));
    await wait(()=>window.__flyBoot?.pct===100&&window.__fly?.worldLoading===false&&window.__fly?.operations?.phase!=='hangar',200000);
    await id('warp-hold').waitFor({state:'hidden'});
    await page.waitForTimeout(3200);
    const first=await shot('start');
    if (!original) {
      assert.equal(first.field?.state,'ready',first.field?.error);
      assert.ok(first.field.geometry.runway>0);
      console.log('Airfield',first.field.data?.tiles,first.field.taxiways,first.field.dataError,first.prefetch);
      if (start==='runway') assert.ok(Math.abs(first.alt-first.ground-first.clearance)<.002);
      await page.evaluate(()=>{
        window.runwaySurvey={wheelError:0,wheels:0,maxContact:0,points:0,frames:0,minDistance:Infinity,maxDistance:0,invalid:0,stale:0,high:0};
        const check=()=>{
          const {flight:f,operations:o,runwayField:g}=window.__fly, s=window.runwaySurvey;
          if(g?.state==='ready'&&o.runway&&o.profile) {
            const p=o.approachGuidance(f);
            s.minDistance=Math.min(s.minDistance,p.distance);
            s.maxDistance=Math.max(s.maxDistance,p.distance);
            s.frames++;
            if(g.uploadedVersion!==g.heights.version) s.stale++;
            if(o.grounded&&o.telemetry.surface==='runway') {
              const y=g.surfaceY(f.pos.x,f.pos.z,'runway');
              s.maxContact=Math.max(s.maxContact,Math.abs(f.pos.y-o.profile.clearance-y));
              const m=f.playerRig?.matrix;
              if (m && o.gear>.999) for(const [i,[x,y,z]] of o.profile.gearPoints.slice(0,2).entries()) {
                const hub=f.pos.clone().set(x,y+(f.presentation?.oleo[i]||0),z).applyMatrix4(m);
                const surface=g.surfaceY(hub.x,hub.z,'runway');
                s.wheelError=Math.max(s.wheelError,Math.abs(hub.y-o.profile.wheelRadius-surface));
                s.wheels++;
              }
            }
            if(s.frames%15===1){
              const r=g.activeRunway,k=g.site.k;
              for(let i=0;i<=40;i++) for(const side of [-.97,0,.97]){
                const x=g.site.x+(r.ax+r.ux*r.length*i/40+r.uz*r.halfW*side)*k;
                const z=g.site.z+(r.az+r.uz*r.length*i/40-r.ux*r.halfW*side)*k;
                const h=g.surfaceY(x,z,'runway');
                const expected=r.elevA+(r.elevB-r.elevA)*i/40+.09;
                s.points++;
                if(!Number.isFinite(h)||Math.abs(h-expected)>.003) s.invalid++;
                if(g.heights.zoomAt((x-g.site.x)/k,(z-g.site.z)/k)<12) s.high++;
              }
            }
          }
          requestAnimationFrame(check);
        };
        check();
      });
    }
    if (start==='apron') {
      await press(button('Taxi'));
      await wait(()=>window.__fly.flight.speed>2);
      await shot('taxi');
      await press(button('Line up on runway'));
      await wait(()=>!window.__fly.worldLoading&&window.__fly.operations.phase==='parked');
    }
    if(start!=='approach'){
      if (holds) {
        const power=page.locator('#flight-throttle');
        if (touch) await power.tap();
        else {
          const box=await power.boundingBox();
          await page.mouse.move(box.x+5,box.y+box.height/2);
          await page.mouse.down();
          await page.mouse.move(box.x+box.width*.5,box.y+box.height/2,{steps:7});
          await page.mouse.up();
        }
        const level=await page.evaluate(()=>window.__fly.operations.throttle);
        assert.ok(level>.4 && level<.6,'power did not track pointer');
        await press(button('Idle'));
      }
      if (circuit) await page.keyboard.press('3');
      else await press(button('Begin takeoff'));
      await wait(()=>window.__fly.flight.speed>=window.__fly.operations.profile.rotate*.68);
      await shot('roll');
      await wait(()=>window.__fly.flight.speed>=window.__fly.operations.profile.rotate);
      if(touch) {
        await page.setViewportSize({width:844,height:390});
        await page.waitForTimeout(400);
        await shot('landscape');
      }
      if (holds) await shot('rotation-cue');
      await hold('s',id('touch-joystick'),true);
      await wait(()=>window.__fly.operations.phase==='airborne',10000);
      if (holds) {
        await page.waitForTimeout(420);
        assert.equal(await page.evaluate(()=>window.__fly.input.runwayPull),null);
      }
      await release('s');
      if (holds) {
        await page.waitForTimeout(200);
        assert.equal(await page.evaluate(()=>window.__fly.operations.approachRequested),false,'rotation release selected guidance');
        assert.equal(await page.evaluate(()=>window.__fly.operations.phase),'airborne','rotation release selected practice');
      }
      await shot('rotate');
      await page.waitForTimeout(4200);
      await shot('climb');
      if (!original) {
        if (!touch) await page.keyboard.press('4');
        await page.waitForTimeout(750);
        await shot('outside');
        if(circuit) {
          await page.keyboard.down('s');
          await wait(()=>window.__fly.flight.pitch>=.25,12000);
          await page.keyboard.up('s');
          await wait(()=>!window.__fly.operations.lowSpeed,75000);
          const high=await shot('cruise');
          assert.equal(high.gear,0);
          await press(page.getByRole('button',{name:/^Guide to /}));
          await wait(()=>window.__fly.operations.approachRequested,5000);
          await shot('inbound');
          await press(button('End guidance'));
        }
        await press(button('Practice landing'));
        await wait(()=>window.__fly.operations.phase==='approach'&&!window.__fly.worldLoading);
        await page.waitForTimeout(2500);
        const initial=await shot('final');
        if(holds) {
          await press(button('Flight setup'));
          await shot('flight-setup');
          const airportSelect=page.locator('#arrival-airport');
          const dest=await airportSelect.inputValue();
          await airportSelect.selectOption({index:dest===await airportSelect.locator('option').first().getAttribute('value')?1:0});
          if (touch) await press(button('Close flight setup'));
          else {
            await page.keyboard.press('Escape');
            assert.ok(await button('Flight setup').evaluate(el=>document.activeElement===el));
          }
          await id('runway-setup').waitFor({state:'hidden',timeout:2500});
          assert.equal(await page.evaluate(()=>window.__fly.operations.destination),dest);
          assert.equal(await page.evaluate(()=>window.__fly.operations.phase),'approach');
        }
        if(circuit) {
          await press(button('Flight setup'));
          await shot('flight-setup');
          await press(page.getByRole('button',{name:/^Practice runway /}));
          await wait(()=>window.__fly.operations.phase==='approach'&&!window.__fly.worldLoading);
          await page.waitForTimeout(2200);
          const reciprocal=await shot('reciprocal');
          assert.ok(Math.cos(initial.heading-reciprocal.heading)<-.99);
        }
        await press(button('Go around'));
        await wait(()=>window.__fly.operations.vy>1);
        await shot('go-around');
        await press(button('Practice landing'));
        await wait(()=>window.__fly.operations.phase==='approach'&&!window.__fly.worldLoading);
      }
    }
    if (!original) {
      if (touch) await page.setViewportSize({width:390,height:844});
      await page.waitForTimeout(1600);
      await shot('approach');
      await wait(()=>{const r=window.__fly;return r.operations.approachGuidance(r.flight).distance<1250;},120000);
      await shot('short-final');
      if (!touch && start!=='approach') await page.keyboard.press('4');
      await wait(()=>{const r=window.__fly;return r.operations.approachGuidance(r.flight).distance<235;});
      await shot('threshold');
      await wait(()=>{const r=window.__fly;return r.operations.approachGuidance(r.flight).height<15;});
      if(circuit) await page.keyboard.press('1');
      else if (!holds) await press(button('Idle'));
      await wait(()=>{const r=window.__fly;return r.operations.approachGuidance(r.flight).height<6;});
      await hold(holds?'flare':'s',id('touch-joystick'),true);
      await shot('flare');
      await wait(()=>['landingRoll','taxiIn','crashed'].includes(window.__fly.operations.phase),22000);
      if (holds) {
        await page.waitForTimeout(420);
        assert.equal(await page.evaluate(()=>window.__fly.input.runwayPull),null);
      }
      await release('s');
      const touchdown=await shot('touchdown');
      assert.equal(touchdown.contacts,1,touchdown.reason||'contact');
      assert.equal(touchdown.phase,'landingRoll');
      if (holds) {
        assert.equal(touchdown.active.reverse,false,'flare release activated reverse');
        assert.equal(touchdown.throttle,0,'flare must select idle');
      }
      if(holds&&aircraft!=='prop') await press(button('Reverse'));
      else if(!touch&&aircraft!=='prop') await page.keyboard.press('r');
      await hold(' ',button('Hold brakes'));
      await wait(()=>window.__fly.flight.speed<.5,42000);
      if (touch || holds) {
        // Release after the HUD has had time to show the next action.
        await page.waitForTimeout(370);
        assert.ok(await button('Hold brakes').isVisible());
      }
      await release(' ');
      await page.waitForTimeout(440);
      const stopped=await shot('stopped');
      assert.equal(stopped.contacts,1);
      assert.ok(['taxiIn','landingRoll'].includes(stopped.phase),'brake release activated another control');
      if(stopped.phase==='taxiIn') await press(button('Finish here'));
      else await press(button('Parking brake off'));
      await wait(()=>window.__fly.operations.phase==='completed',4000);
      await page.waitForTimeout(350);
      await shot('complete');
      if (touch) assert.ok(await id('touch-joystick').isHidden(),'stick covers the debrief');
      if (holds) {
        await press(button('Retry approach'));
        await wait(()=>window.__fly.operations.phase==='approach'&&!window.__fly.worldLoading);
        await shot('retry');
      }
      if(circuit) {
        await press(button('Depart again'));
        await wait(()=>window.__fly.operations.phase==='parked'&&!window.__fly.worldLoading);
        await shot('depart-again');
      }
      const survey=await page.evaluate(()=>window.runwaySurvey);
      console.log('Final field',stopped.field?.data?.tiles,stopped.field?.fixtures,stopped.field?.recovered);
      console.log('Survey',survey);
      steps.push({survey});
      assert.ok(survey.wheels>0&&survey.wheelError<.035,'main wheel gap '+survey.wheelError);
      assert.ok(survey.points>0 && survey.maxContact<.002 && survey.invalid===0 && survey.stale===0);
    }
    assert.deepEqual(errors,[]);
  } catch(e) {
    await shot('failure').catch(()=>{});
    console.log((await page.locator('body').innerText().catch(()=>'' )).slice(0,1300));
    throw e;
  } finally {
    fs.writeFileSync(dir+'/review.json',JSON.stringify({steps,errors,url:url.href},null,2));
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
