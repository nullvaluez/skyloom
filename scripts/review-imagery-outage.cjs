// Local production server, real WebGL, synthetic geography. Only imagery fails.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { attachFixture, fixturePin } = require('./_fixture');

const [base, label, scenario = 'launch'] = process.argv.slice(2);
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.match(label, /^[\w-]+$/);
assert.ok(['normal', 'launch', 'flight', 'touch', 'desktop'].includes(scenario));
const dir = '.graphics-review/beta/' + label + '/' + scenario;
fs.mkdirSync(dir, { recursive: true });

async function review(browser) {
  const phone = scenario !== 'desktop';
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
  await context.addInitScript(pin => {
    window.__flyTileFixture = pin;
    window.intervals = [];
    let previous;
    function tick(t) {
      if (previous && !document.hidden) window.intervals.push(t - previous);
      previous = t;
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }, fixturePin(fx.url));
  const page = await context.newPage();
  page.on('pageerror', e => { errors++; if (messages.size < 4) messages.add(e.message.slice(0, 180)); });
  page.on('console', msg => {
    if (msg.type() === 'error' && /THREE.WebGLProgram|Shader Error/.test(msg.text())) {
      errors++; messages.add(msg.text().slice(0, 150));
    }
  });
  const measureWindow = ms => page.evaluate(duration => new Promise(resolve => {
    requestAnimationFrame(start => {
      window.intervals.length = 0;
      const sample = now => {
        if (now - start < duration) requestAnimationFrame(sample);
        else {
          window.measured = window.intervals.splice(0);
          resolve();
        }
      };
      requestAnimationFrame(sample);
    });
  }), ms);
  const capture = async name => {
    const data = await page.evaluate(() => {
      const rt = window.__fly, s = window.__flyStore?.getState();
      const g = window.__graphicsReview ?? {};
      const frames = (window.measured ?? window.intervals.splice(0)).sort((a,b) => a-b);
      window.measured = null;
      const quantile = n => frames[Math.ceil(n * frames.length)-1];
      return { ms: performance.now(), boot: window.__flyBoot?.pct, screen: s?.screen,
        loading: rt?.worldLoading, camera: s?.cameraMode, aircraft: s?.aircraftId,
        tier: s?.qualityTier, style: s?.mapStyle, visuals: s?.visuals, dpr: devicePixelRatio,
        position: rt?.flight?.pos?.toArray(), bank: rt?.flight?.bank, imagery: rt?.terraStats?.imageryLost,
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
    if (scenario === 'touch') {
      await page.goto(base+'/?graphicsReview=1&flags=FLIGHT_IMMERSION', {waitUntil:'domcontentloaded'});
      await page.getByTestId('title-tour-next').tap();
      await page.getByTestId('title-fly-here').tap();
      await page.getByRole('button',{name:'Cancel',exact:true}).tap({timeout:6000});
      await page.getByTestId('title-tour-next').tap();
      await capture('choice');
      await page.getByTestId('title-fly-here').tap();
    } else {
      const flags = phone ? '' : '&flags=FLIGHT_IMMERSION';
      await page.goto(base+'/?fly=manhattan&graphicsReview=1&aircraft=fighter'+flags, {waitUntil:'domcontentloaded'});
    }
    await page.waitForFunction(() => window.__flyBoot?.pct === 100 && window.__flyStore?.getState().screen === 'flight' &&
      !window.__fly?.worldLoading, null, { timeout: 120000 });
    if (scenario === 'normal' && process.env.FLY_TIMING === '1') {
      await measureWindow(12000);
      await capture('first-12s');
      await measureWindow(60000);
      await capture('next-60s');
    } else await page.waitForTimeout(5300);
    if (scenario !== 'normal' || process.env.FLY_TIMING !== '1') await capture('arrival');
    if (scenario === 'touch' || scenario === 'desktop') {
      const recover = page.getByTestId('flight-recover');
      await recover.waitFor({timeout:8000});
      if (phone) {
        await page.setViewportSize({width:844,height:390});
        await page.waitForTimeout(750);
        await capture('landscape');
        await page.getByTestId('touch-fab').tap();
        await capture('actions');
        await page.getByRole('button',{name:'Close',exact:true}).tap();
        await page.getByRole('button',{name:'Roll stick',exact:true}).tap();
        const bounds = await page.getByTestId('touch-joystick').boundingBox();
        const cdp = await context.newCDPSession(page);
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
  }
}
(async () => {
  const browser = await chromium.launch({channel:'chrome',args:['--use-angle=d3d11','--enable-unsafe-swiftshader']});
  try { await review(browser); } finally { await browser.close(); }
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
