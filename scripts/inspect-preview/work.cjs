// Count renderer transfers and hidden HUD work in a fixed three-second window.
// node scripts/inspect-preview/work.cjs [origin] [optional flags]
const { chromium } = require('playwright');
const path = require('node:path');
const assert = require('node:assert/strict');

async function run() {
  const browser = await chromium.launch({ channel:'chrome', headless:true, args:['--enable-gpu','--ignore-gpu-blocklist'] });
  try {
    const p = await browser.newPage({ viewport:{width:1440,height:900} });
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript({path:path.join(__dirname,'scenario.js')});
    await p.addInitScript(() => {
      const stats = window.inspectWork = { reads:0, dial:0, writes:0 };
      const gpu = WebGL2RenderingContext.prototype;
      const read = gpu.readPixels;
      gpu.readPixels = function(x,y,w,h,...args) {
        if (w === 960 && h === 480) stats.reads++;
        return read.call(this,x,y,w,h,...args);
      };
      const cpu = CanvasRenderingContext2D.prototype;
      // Sample on the first canvas write. Waiting for a Playwright query can
      // include the separate next-contact prefetch when the GPU is busy.
      const put = cpu.putImageData;
      cpu.putImageData = function(...args) {
        if (this.canvas.closest('[data-testid="inspect-turntable"]')) stats.readsAtPaint ??= stats.reads;
        return put.apply(this,args);
      };
      const clear = cpu.clearRect;
      cpu.clearRect = function(...args) {
        if (this.canvas.closest('[data-zone="minimap"]')) stats.dial++;
        return clear.apply(this,args);
      };
    });
    await p.goto((process.argv[2] || 'http://127.0.0.1:3260') + '/?graphicsReview=1&measure=1&flags=' + (process.argv[3] || ''), {waitUntil:'domcontentloaded'});
    await p.waitForFunction(()=>window.inspectReady && window.__fly.liveFleetReady,null,{timeout:180000});
    await p.waitForTimeout(1500);
    const warmup = await p.evaluate(() => {
      const reads = window.inspectWork.reads;
      // A tap during a speculative request should join the single readback.
      window.__fly.inspectModel.request(window.__fly.traffic.tracks.get('a01c01'));
      window.__flyStore.getState().setInspectHex('a01c01');
      return reads;
    });
    await p.waitForSelector('[data-testid="inspect-turntable"][data-ready="a01c01"]',{timeout:15000});
    const result = await p.evaluate(async () => {
      const stats = window.inspectWork;
      const dial = document.querySelector('[data-zone="minimap"]');
      const canvas = document.querySelector('[data-testid="inspect-turntable"] canvas');
      const strip = document.querySelector('[data-testid="flight-stats-strip"]');
      const mo = new MutationObserver(rows => { stats.writes += rows.length; });
      mo.observe(strip, {subtree:true,childList:true,characterData:true});
      const hidden = !dial.getClientRects().length || getComputedStyle(dial).visibility === 'hidden';
      stats.dial = 0;
      await new Promise(resolve => setTimeout(resolve,3000));
      mo.disconnect();
      return { hidden, size:[canvas.width,canvas.height], ...stats };
    });
    await p.keyboard.press('Escape');
    const atExit = result.dial;
    await p.waitForFunction(n => window.inspectWork.dial > n, atExit, {timeout:4000});
    console.log(JSON.stringify({warmup,...result, resumed:true, errors}));
    assert.deepEqual(errors,[]);
    assert.deepEqual(result.size,[960,480]);
    assert.ok(result.hidden);
    if (!process.argv[3]) {
      assert.equal(warmup,0);
      assert.equal(result.readsAtPaint,1);
      assert.equal(result.dial,0);
    }
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode=1; });
