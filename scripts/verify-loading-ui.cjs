// Production preview, real app. Hold scripts only for the first HTML check.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = process.env.FLY_URL || 'http://127.0.0.1:3095';
const out = process.env.FLY_LOADING_OUT || '.graphics-review/loading-pass/layout';
const sizes = [[320,568], [390,844], [568,320], [844,390]];

async function checkLayout(page, state) {
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(220);
    const report = await page.evaluate(state => {
      const q = selector => document.querySelector(selector);
      const main = q(state === 'shell' ? '.launch-screen' : state === 'menu' ? '.tcn' : '.arrival-cover');
      if (!main) return {error:'missing '+state};
      const problems = [];
      const nodes = main.querySelectorAll(state === 'menu'
        ? '.loading-status, .launch-view button, .launch-place h2, .tcn-attr, .lwt-thread-over'
        : '.loading-credit, .loading-name, .loading-caption');
      const rects = [];
      for (const el of nodes) {
        const r = el.getBoundingClientRect();
        const label = el.dataset.testid || el.className;
        if (!r.width || r.left < -1 || r.top < -1 || r.right > innerWidth+1 || r.bottom > innerHeight+1)
          problems.push(label+' outside viewport');
        if (el.matches('button') && !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
          problems.push(label+' covered');
        for (const b of rects) if (r.x < b.right-1 && r.right > b.x+1 && r.top < b.bottom-1 && r.bottom > b.top+1)
          problems.push(label+' overlaps '+b.label);
        rects.push({...r.toJSON(),label});
      }
      const photo = main.querySelector('.loading-photo');
      const image = photo && getComputedStyle(photo).backgroundImage;
      const overflow = document.documentElement.scrollWidth > innerWidth || main.scrollWidth > innerWidth+1;
      return {problems, overflow, image, rects};
    },state);
    const name = state+'-'+width;
    await page.screenshot({path:path.join(out,name+'.png'),scale:'css'});
    assert.ok(report.rects?.length >= (state==='menu' ? 10 : 3), JSON.stringify(report));
    assert.match(report.image || '', /adventures\/.+\.webp/);
    assert.equal(report.overflow,false,name);
    assert.deepEqual(report.problems,[],name+' '+JSON.stringify(report.problems));
    console.log('PASS',name);
  }
}

(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu']});
  let release;
  const scripts = new Promise(resolve=>{release=resolve;});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
    page.setDefaultTimeout(90000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      localStorage.setItem('fly-quality-tier','high');
      localStorage.setItem('fly-sound-on','0');
      localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'skipped'}}));
      window.__flyWeatherOverride='baseline';
      window.__flySunOverride=Date.UTC(2026,9,14,17);
      window.bootSamples=[];
      const sample=()=>{
        const pct=window.__flyBoot?.pct;
        if (pct!=null && window.bootSamples.at(-1)!==pct) window.bootSamples.push(pct);
        if(pct!==100)requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await page.route('**/_next/static/**/*.js',async route=>{await scripts;await route.continue();});
    await page.goto(new URL('/?graphicsReview=1',root).href,{waitUntil:'commit'});
    await page.getByTestId('launch-screen').waitFor();
    await page.evaluate(async()=>{
      const image=new Image();
      image.src='/adventures/yosemite-valley.webp';
      await image.decode();
    });
    await checkLayout(page,'shell');
    release();
    await page.getByTestId('boot-strip').waitFor();
    await checkLayout(page,'menu');
    await page.getByTestId('title-settings').tap();
    await page.getByTestId('settings-close').tap();
    await page.waitForFunction(()=>window.__flyBoot?.pct===100);
    await page.getByTestId('boot-screen').waitFor({state:'detached'});
    const samples=await page.evaluate(()=>window.bootSamples);
    assert.equal(samples.at(-1),100);
    assert.ok(samples.every((pct,i)=>pct>=0 && pct<=100 && (!i || samples[i-1]<pct)));
    console.log('PASS interactive menu, monotonic loading',samples);
    await require('./_skip-menus').enterFlight(page,{name:'John F. Kennedy International Airport'});
    await page.locator('.arrival-cover').waitFor();
    await page.getByText('Flying to John F. Kennedy International Airport',{exact:true}).waitFor();
    await checkLayout(page,'arrival');
    await page.getByTestId('warp-hold').waitFor({state:'detached'});
    assert.deepEqual(errors,[]);
    console.log('PASS arrival and no runtime errors');
  } finally {
    release();
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
