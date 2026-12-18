// FAST_START production gate. A separate browser context keeps the real
// profile untouched. FLY_BUILD_DIR and FLY_URL identify the measured server.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { register } = require('node:module');
const { pathToFileURL } = require('node:url');

const root = process.env.FLY_URL;
const dir = '.graphics-review/beta/launch-a';
const build = fs.readFileSync(path.join(process.env.FLY_BUILD_DIR, 'BUILD_ID'), 'utf8').trim();
const url = root + '/?graphicsReview=1&flags=FAST_START&sunUtc=2026-09-22T22:28:26Z&weather=baseline';
const report = { build, url };

async function run(browser, phone) {
  const label = phone ? 'phone' : 'desktop';
  const context = await browser.newContext(phone
    ? { viewport:{width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor:2 }
    : { viewport:{width:1440,height:900} });
  const page = await context.newPage();
  const errors = [];
  const loads = [];
  const state = report[label] = { errors };
  page.setDefaultTimeout(100000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => loads.push(new URL(r.url()).pathname));
  const cdp = phone ? await context.newCDPSession(page) : null;
  if (phone) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate:4 });
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline:false, latency:20, downloadThroughput:10000000/8, uploadThroughput:5000000/8,
    });
  }
  await page.addInitScript(() => {
    localStorage.setItem('fly-last-setup-v1', JSON.stringify({ v:1,flightMode:'free',aircraftId:'fighter',dest:'grand-canyon',at:1 }));
    localStorage.setItem('fly-quality-tier','ultra');
    localStorage.setItem('fly-sound-on','0');
    localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'skipped'}}));
  });
  try {
    await page.goto(url, { waitUntil:'commit' });
    await page.waitForFunction(() => {
      const button = document.querySelector('[data-testid=title-explore]');
      if (!button) return false;
      const r = button.getBoundingClientRect();
      if (!button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) return false;
      window.__firstTitle = document.querySelector('[data-testid=title-screen]');
      window.__firstButton = button;
      return true;
    }, null, {timeout:45000});
    state.titleMs = await page.evaluate(() => performance.now());
    const image = page.locator('[data-testid=title-screen] picture img');
    await image.evaluate(img => img.decode(), null, { timeout:12000 });
    state.stillMs = await page.evaluate(() => performance.now());
    state.navigation = await page.evaluate(() => {
      const { responseEnd, domInteractive } = performance.getEntriesByType('navigation')[0];
      return { responseEnd, domInteractive, paint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime };
    });
    await page.screenshot({path:dir+'/'+label+'-early.png',scale:'css'});
    assert.match(await image.evaluate(img => img.currentSrc),/grand-canyon-day-/);
    if (phone) {
      assert.equal(await page.locator('canvas[data-engine]').count(),0);
      assert.equal(loads.some(p=>p.includes('earth-scans')||p.endsWith('/runways/v1/index.json')),false);
      await page.setViewportSize({width:844,height:390});
      await page.getByTestId('title-tour-next').tap();
      await image.evaluate(img => img.decode());
      assert.match(await image.evaluate(img => img.currentSrc),/manhattan-/);
      await page.screenshot({path:dir+'/landscape.png',scale:'css'});
      await page.getByTestId('title-tour-prev').tap();
      await page.setViewportSize({width:390,height:844});
      await page.getByTestId('title-explore').tap();
      assert.equal(await page.getByTestId('title-screen').getAttribute('data-pass-state'),'boarding');
      // Record the constrained startup separately from the desktop GPU work.
      await cdp.send('Emulation.setCPUThrottlingRate', { rate:1 });
      await cdp.send('Network.emulateNetworkConditions', { offline:false, latency:0, downloadThroughput:-1, uploadThroughput:-1 });
    }
    await page.waitForFunction(() => window.__flyBoot?.pct===100);
    state.engineMs = await page.evaluate(() => performance.now());
    state.release = await page.evaluate(() => window.__flyStats.oneReveal.hold?.released);
    if (!phone) {
      assert(await page.evaluate(() => window.__firstTitle===document.querySelector('[data-testid=title-screen]') &&
        window.__firstButton===document.querySelector('[data-testid=title-explore]')));
      assert(!loads.some(p=>p.endsWith('/runways/v1/index.json')));
      state.textures = await page.evaluate(() => performance.getEntriesByType('resource')
        .filter(e=>e.name.includes('earth-scans') && e.name.endsWith('.ktx2')).map(e=>[e.name,e.transferSize]));
      assert(state.textures.some(([name])=>name.endsWith('-512.ktx2')));
      assert(state.textures.reduce((n,[,bytes])=>n+bytes,0)<=6000000);
      await page.waitForTimeout(1350);
      await page.screenshot({path:dir+'/desktop-live.png',scale:'css'});
      await page.getByTestId('title-explore').click({timeout:8000});
    }
    await page.getByTestId('hangar').waitFor({timeout:15000});
    state.destination = await page.getByTestId('hangar-dest-selected').getAttribute('data-dest');
    assert.equal(state.destination,'grand-canyon');
    await page.getByTestId('hangar-back').click();
    await page.getByTestId('title-screen').waitFor({timeout:8000});
    if (!phone) {
      await page.getByTestId('title-continue').click();
      await page.waitForFunction(() => window.__flyStore.getState().screen === 'flight');
      await page.reload({waitUntil:'domcontentloaded'});
      await page.getByTestId('title-explore').waitFor();
      state.reload = await page.evaluate(() => {
        const { responseEnd, domInteractive, unloadEventStart, unloadEventEnd } = performance.getEntriesByType('navigation')[0];
        return { responseEnd, domInteractive, unloadEventStart, unloadEventEnd, menu: performance.now() };
      });
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',label,JSON.stringify(state));
  } finally {
    await context.close();
  }
}

async function main() {
  assert((await fetch(root+'/_next/static/'+build+'/_buildManifest.js')).ok);
  fs.mkdirSync(dir,{recursive:true});
  register(pathToFileURL(path.resolve('scripts/_node-resolve.mjs')));
  const { useTitleShellStore: store } = await import('../stores/title-shell-store.js');
  const { commit, takeIntent, resetPass } = store.getState();
  assert(commit('mode','free'));
  assert(!commit('continue'));
  assert.equal(takeIntent(),null);
  store.setState({engine:'ready'});
  assert.deepEqual(takeIntent(),{kind:'mode',id:'free'});
  assert(!commit('continue'));
  resetPass();
  assert(commit('continue'));
  const browser = await chromium.launch({channel:'chrome', headless:true, args:['--use-angle=d3d11']});
  try {
    for (const phone of [false,true]) {
      try { await run(browser, phone); }
      catch(e) { process.exitCode=1; console.error(e.message,report[phone?'phone':'desktop']); }
      fs.writeFileSync(dir+'/fast-start.json',JSON.stringify(report,null,2));
    }
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
