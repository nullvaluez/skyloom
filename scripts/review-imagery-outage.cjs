// Local production server, real WebGL, synthetic geography. Only imagery fails.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { attachFixture, fixturePin } = require('./_fixture');

const [base, label, scenario = 'launch'] = process.argv.slice(2);
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.match(label, /^[\w-]+$/);
assert.ok(['normal', 'launch', 'flight', 'touch', 'desktop'].includes(scenario));
async function review(browser, warm = false) {
  const dir = '.graphics-review/beta/' + label + '/' + scenario + (warm ? '-warm' : '');
  fs.mkdirSync(dir, { recursive: true });
  const phone = scenario !== 'desktop' && !(scenario === 'normal' && process.env.FLY_DESKTOP === '1');
  const context = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: phone, hasTouch: phone });
  const fx = await attachFixture(context);
  let offline = scenario === 'launch', blocked = 0, loaded = 0, errors = 0;
  const messages = new Set();
  await context.route(fx.url + '/img/**', route => {
    if (offline) { blocked++; return route.abort('failed'); }
    loaded++;
    return route.continue();
  });
  const timing = scenario === 'normal' && process.env.FLY_TIMING === '1';
  const profileFlight = timing && process.env.FLY_PROFILE === '1';
  await context.addInitScript(({pin, timing, profileFlight, saver}) => {
    window.__flyTileFixture = pin;
    if (saver) localStorage.setItem('fly-frame-rate-v1','30');
    window.intervals = [];
    window.renderIntervals = [];
    window.hitches = [];
    window.longFrames = [];
    window.glWaits = [];
    if (profileFlight) {
      const proto = WebGL2RenderingContext.prototype;
      for (const name of ['linkProgram','compileShader','getProgramInfoLog','getShaderInfoLog','getProgramParameter','getUniformLocation',
        'getShaderParameter','texImage2D','texSubImage2D','generateMipmap','bufferData',
        'readPixels','getParameter','checkFramebufferStatus','clientWaitSync','getError']) {
        const call = proto[name];
        proto[name] = function(...args) {
          const start = performance.now();
          const result = call.apply(this,args);
          const dt = performance.now()-start;
          if (dt > 5) window.glWaits.push([start,dt,name,args[1] instanceof Object ? null : args[1]]);
          return result;
        };
      }
    }
    if (timing && PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) {
      new PerformanceObserver(list => {
        for (const e of list.getEntries()) window.longFrames.push(e.toJSON());
      }).observe({type:'long-animation-frame'});
    }
    let previous, lastRender;
    function tick(t) {
      if (timing && !window.ready && window.__flyBoot?.pct === 100 &&
          window.__flyStore?.getState().screen === 'flight' && !window.__fly?.worldLoading) {
        window.ready = t;
        window.bootIntervals = window.intervals;
        window.intervals = [];
        previous = 0;
      }
      const frame = window.__flyStats?.frame;
      if (timing && frame && frame.count !== lastRender) {
        if (window.ready && previous && !document.hidden) window.renderIntervals.push(frame.lastDt);
        lastRender = frame.count;
      }
      if (previous && !document.hidden) window.intervals.push(t - previous);
      if (previous && t - previous > 50) {
        const g = window.__graphicsReview;
        window.hitches.push([t,t-previous,g?.programs,g?.textures,g?.dpr]);
      }
      previous = t;
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }, {pin:fixturePin(fx.url), timing, profileFlight, saver:process.env.FLY_SAVER==='1'});
  const page = await context.newPage();
  const profiler = profileFlight && await context.newCDPSession(page);
  page.on('pageerror', e => { errors++; if (messages.size < 4) messages.add(e.message.slice(0, 180)); });
  page.on('console', msg => {
    if (msg.type() === 'error' && /THREE.WebGLProgram|Shader Error/.test(msg.text())) {
      errors++; messages.add(msg.text().slice(0, 150));
    }
  });
  const measureWindow = (ms, first = false) => page.evaluate(([duration,first]) => new Promise(resolve => {
    requestAnimationFrame(t => {
      if (!first) window.intervals.length = window.renderIntervals.length = 0;
      const start = window.windowStart = first ? window.ready : t;
      const clock = window.__fly?.flight?.dynamics?.clock;
      const dropped = first ? 0 : clock?.stats().dropped;
      const sample = now => {
        if (now - start < duration) requestAnimationFrame(sample);
        else {
          window.measured = window.intervals.splice(0);
          window.rendered = window.renderIntervals.splice(0);
          const stats = clock?.stats();
          window.simulation = stats && { ...stats, droppedMs: (stats.dropped - dropped) * 1000 / stats.hz };
          resolve();
        }
      };
      requestAnimationFrame(sample);
    });
  }), [ms,first]);
  const capture = async name => {
    const data = await page.evaluate(() => {
      const rt = window.__fly, s = window.__flyStore?.getState();
      const g = window.__graphicsReview ?? {};
      const frames = (window.measured ?? window.intervals.splice(0)).sort((a,b) => a-b);
      const draws = window.rendered?.sort((a,b)=>a-b);
      const ms = draws?.reduce((sum,dt)=>sum+dt,0);
      const render = draws?.length ? {frames:draws.length, fps:1000*draws.length/ms,
        median:draws[Math.ceil(draws.length*.5)-1],p95:draws[Math.ceil(draws.length*.95)-1],
        p99:draws[Math.ceil(draws.length*.99)-1],worst:draws.at(-1),over100:draws.filter(dt=>dt>100).length} : null;
      window.measured = null;
      const quantile = n => frames[Math.ceil(n * frames.length)-1];
      return { ms: performance.now(), boot: window.__flyBoot?.pct, screen: s?.screen,
        loading: rt?.worldLoading, camera: s?.cameraMode, aircraft: s?.aircraftId,
        tier: s?.qualityTier, style: s?.mapStyle, visuals: s?.visuals, dpr: devicePixelRatio,
        position: rt?.flight?.pos?.toArray(), bank: rt?.flight?.bank, imagery: rt?.terraStats?.imageryLost,
        start: window.windowStart, simulation:window.simulation, render,
        graphics: { drawCalls:g.drawCalls, triangles:g.triangles, dpr:g.dpr, textures:g.textures,
          geometries:g.geometries, programs:g.programs, heap:performance.memory?.usedJSHeapSize },
        flags: location.search, viewport: [innerWidth,innerHeight],
        recovery: !!rt?.flight?.dynamics?.recovering, scene: rt?.flightPlanDest?.name,
        text: document.body.innerText.slice(0,350), frames: frames.length,
        durationMs: frames.reduce((a,b)=>a+b,0), fps: 1000 * frames.length / frames.reduce((a,b)=>a+b,0),
        median: quantile(.5), p95: quantile(.95), p99: quantile(.99), worst: frames.at(-1),
        over: [33.3,50,100].map(ms=>frames.filter(t=>t>ms).length) };
    });
    const row = { name, scenario, browser: browser.version(), blocked, loaded, errors, messages: [...messages], ...data };
    fs.writeFileSync(dir+'/'+name+'.json', JSON.stringify(row,null,2));
    console.log(JSON.stringify(row));
    await page.screenshot({path:dir+'/'+name+'.png',timeout:20000}).catch(e=>console.warn(e.message));
  };
  try {
    if (profiler) {
      await profiler.send('Profiler.enable');
      await profiler.send('Profiler.start');
    }
    if (scenario === 'touch') {
      await page.goto(base+'/?graphicsReview=1', {waitUntil:'domcontentloaded'});
      await page.getByTestId('title-tour-next').tap();
      await page.getByTestId('title-fly-here').tap();
      await page.getByRole('button',{name:'Cancel',exact:true}).tap({timeout:6000});
      await page.getByTestId('title-tour-next').tap();
      await capture('choice');
      await page.getByTestId('title-fly-here').tap();
    } else {
      const flags = process.env.FLY_ROLLBACK === '1' ? '&flags=-FLIGHT_FEEL' :
        timing ? '&sunUtc=2026-12-14T17%3A30%3A00Z&weather=scattered' : '';
      await page.goto(base+'/?fly=manhattan&graphicsReview=1&aircraft=fighter'+flags, {waitUntil:'domcontentloaded'});
    }
    await page.waitForFunction(() => window.__flyBoot?.pct === 100 && window.__flyStore?.getState().screen === 'flight' &&
      !window.__fly?.worldLoading, null, { timeout: 120000 });
    if (timing) {
      const steadyMs = Number(process.env.FLY_STEADY_MS || 60000);
      await page.waitForFunction(() => window.ready);
      await measureWindow(12000,true);
      await capture('first-12s');
      await measureWindow(steadyMs);
      if (profiler) {
        const {profile} = await profiler.send('Profiler.stop');
        fs.writeFileSync(dir+'/flight.cpuprofile', JSON.stringify(profile));
      }
      await capture('next-'+steadyMs/1000+'s');
      fs.writeFileSync(dir+'/hitches.json', JSON.stringify(await page.evaluate(() => ({
        ready:window.ready, boot:window.bootIntervals, hitches:window.hitches,
        longFrames:window.longFrames, glWaits:window.glWaits,
        programs:window.__flyStats?.census?.programs?.afterReveal,
        stalls:window.__flyStats?.census?.stalls?.summary?.()
      }))));
    } else await page.waitForTimeout(5300);
    if (!timing) await capture('arrival');
    if (process.env.FLY_ROLLBACK === '1') {
      assert.equal(await page.evaluate(()=>window.__fly.flight.dynamics),null);
      assert.equal(await page.getByTestId('flight-recover').count(),0);
    }
    if (scenario === 'touch' || scenario === 'desktop') {
      const recover = page.getByTestId('flight-recover');
      await recover.waitFor({timeout:8000});
      if (phone) {
        await page.setViewportSize({width:844,height:390});
        await page.waitForTimeout(750);
        await capture('landscape');
        await page.getByTestId('touch-fab').tap();
        await page.waitForTimeout(350);
        await capture('actions');
        assert.ok(await page.getByTestId('touch-fab').evaluate(button=>{
          const style=getComputedStyle(button), b=button.getBoundingClientRect();
          const luminance=color=>Array.from(color.matchAll(/\d+/g),m=>Number(m[0])/255).slice(0,3)
            .reduce((sum,v,i)=>sum+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4),0);
          const a=luminance(style.color), c=luminance(style.backgroundColor);
          return b.width>=44 && b.height>=44 && (Math.max(a,c)+.05)/(Math.min(a,c)+.05)>=3;
        }),'expanded Actions icon needs a visible 44px target');
        await page.getByRole('button',{name:'Close',exact:true}).tap();
        await page.getByRole('button',{name:'Roll stick',exact:true}).tap();
        const bounds = await page.getByTestId('touch-joystick').boundingBox();
        const cdp = await context.newCDPSession(page);
        const boost = await page.getByTestId('touch-boost').boundingBox();
        const fingers = [{x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2,id:1},
          {x:boost.x+boost.width/2,y:boost.y+boost.height/2,id:2}];
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:fingers});
        fingers[0].x+=38;
        fingers[0].y-=38;
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:fingers});
        await page.waitForFunction(()=>{
          const f=window.__fly.flight;
          return f.boosting && f.rollRate>.1 && f.pitchRate>.01;
        },null,{timeout:2500});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
        await page.waitForFunction(()=>!window.__fly.input.touch.active && !window.__fly.flight.boosting);
        await recover.tap();
        await page.waitForFunction(()=>Math.abs(window.__fly.flight.bank)<.02 && !window.__fly.flight.dynamics.recovering);
        const stick = (type, dx, dy) => cdp.send('Input.dispatchTouchEvent',{type,
          touchPoints: type === 'touchEnd' ? [] : [{x:bounds.x+bounds.width/2+dx,y:bounds.y+bounds.height/2+dy,id:1}]});
        await stick('touchStart',0,0);
        await stick('touchMove',65,0);
        await page.waitForFunction(()=>Math.abs(window.__fly.flight.bank)>2.73,null,{timeout:9000});
        await stick('touchEnd');
      } else {
        // End the keypress on the target frame even when a busy GPU delays
        // the browser protocol round trip by several seconds.
        await page.evaluate(() => {
          window.releasedAt = null;
          const watch = () => {
            if (Math.abs(window.__fly.flight.bank) < 2.73) return requestAnimationFrame(watch);
            window.dispatchEvent(new KeyboardEvent('keyup',{key:'e',code:'KeyE',bubbles:true}));
            window.releasedAt = window.__fly.flight.bank;
          };
          requestAnimationFrame(watch);
        });
        await page.keyboard.down('e');
        await page.waitForFunction(()=>window.releasedAt !== null,null,{timeout:9000});
        await page.keyboard.up('e');
      }
      await page.waitForTimeout(1700);
      await capture('inverted');
      assert.ok(await page.evaluate(()=>Math.cos(window.__fly.flight.bank)<-.97));
      const changeSeat = () => phone ? page.getByTestId('quick-seat').tap() : page.keyboard.press('4');
      await changeSeat();
      await page.waitForFunction(()=>window.__fly.input.pilotLook);
      await capture('inverted-cockpit');
      if (phone) await page.getByTestId('quick-pause').tap();
      else await page.keyboard.press('Escape');
      const resume=page.getByRole('button',{name:'Resume',exact:true});
      await resume.waitFor();
      const frozen=await page.evaluate(()=>window.__fly.flight.pos.toArray());
      await page.waitForTimeout(500);
      assert.deepEqual(await page.evaluate(()=>window.__fly.flight.pos.toArray()),frozen);
      if (phone) await resume.tap(); else await resume.click();
      await changeSeat();
      await page.waitForFunction(()=>!window.__fly.input.pilotLook);
      assert.ok(await page.evaluate(()=>Math.cos(window.__fly.flight.bank)<-.97));
      if (phone) await recover.tap();
      else await page.keyboard.press('x');
      await page.waitForFunction(()=>Math.abs(window.__fly.flight.bank)<.01,null,{timeout:12000});
      await capture('upright');
      if (phone) await page.getByTestId('quick-pause').tap();
      else await page.keyboard.press('Escape');
      await page.waitForFunction(()=>window.__flyStore.getState().phase==='paused',null,{timeout:4000});
    }
    if (scenario === 'flight') {
      offline = true;
      await page.keyboard.down('Shift');
      await page.waitForTimeout(9000);
      await page.keyboard.up('Shift');
      await capture('interruption');
    }
    if (offline) {
      if (scenario === 'launch') {
        assert.ok(await page.getByTestId('quick-pause').isVisible());
        assert.ok(await page.getByRole('button',{name:'Retry',exact:true}).isVisible());
      }
      offline = false;
      const retry = page.getByRole('button', {name:/retry/i}).first();
      if (await retry.isVisible()) await retry.tap({timeout:5000});
      await page.waitForTimeout(18000);
      await capture('restored');
      assert.ok(blocked > 0 && loaded > 0);
      assert.equal(await page.evaluate(()=>window.__fly.terraStats.imageryLost),false);
    }
    assert.equal(errors,0);
  } catch (e) {
    await capture('failure').catch(console.warn);
    throw e;
  } finally {
    await context.close();
  }
}
(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:process.env.FLY_HEADED !== '1',args:['--use-angle=d3d11','--enable-unsafe-swiftshader']});
  try {
    await review(browser);
    // Keep the browser/GPU process warm while giving each pass fresh saves.
    if (scenario==='normal' && process.env.FLY_WARM==='1') await review(browser,true);
  } finally { await browser.close(); }
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
