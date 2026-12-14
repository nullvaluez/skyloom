// Compare material response at the two reported flight positions, same light.
// Only the test page gets the fixed pose and empty traffic feed.
const { chromium } = require('playwright');
const { strict: assert } = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const sharp = require('sharp');
const origin = process.argv[2] || 'http://127.0.0.1:3256';
const view = process.argv[3] || 'south';
assert.ok(['west','south','west-high'].includes(view));
const west = view.startsWith('west');
const out = path.resolve('.graphics-review/inspect/city-' + view);
fs.mkdirSync(out, {recursive:true});

// Compare city colour and brightness in the foreground. Warm area by itself
// also falls if all pigment is removed, so record colour spread as well.
async function readCity(file) {
  const data = await sharp(file).removeAlpha().raw().toBuffer();
  let n = 0, delta = 0, warm = 0, pixels = 0, sum = 0, sum2 = 0, spread = 0;
  for (let y=820; y<1090; y++) for (let x=250; x<1560; x++) {
    if (west ? x>1340 : (x>595 && x<1150)) continue;
    const i = (y * 1753 + x) * 3;
    const mean = (data[i] + data[i+1] + data[i+2]) / 3;
    sum+=mean; sum2+=mean*mean; pixels++;
    if (mean>65 && mean<215 && data[i]>data[i+1] && data[i]-data[i+2]>15 && data[i+1]-data[i+2]>5) warm++;
    if (mean < 120 || mean > 220) continue;
    spread+=Math.max(data[i],data[i+1],data[i+2])-Math.min(data[i],data[i+1],data[i+2]);
    delta += data[i]-data[i+2];
    n++;
  }
  assert.ok(n>10000,'Check the city is visible and settled');
  return { samples:n, redMinusBlue:+(delta/n).toFixed(2), warmPercent:+(100*warm/pixels).toFixed(2),
    meanChannelRange:+(spread/n).toFixed(2), brightnessSD:+Math.sqrt(sum2/pixels-(sum/pixels)**2).toFixed(2) };
}
async function run() {
  const browser = await chromium.launch({channel:'chrome', headless:true,args:['--enable-gpu','--ignore-gpu-blocklist']});
  const results = {};
  try {
    for (const arm of (process.argv[4] ? [process.argv[4]] : ['before','default'])) {
      const p = await browser.newPage({viewport:{width:1753,height:1268}});
      const errors = [];
      p.on('pageerror', e => errors.push(e.message));
      p.on('console', m => { if (m.type()==='error' && /WebGLProgram|Shader Error|GLSL/.test(m.text())) errors.push(m.text().slice(0,800)); });
      await p.addInitScript({path:path.join(__dirname,'scenario.js')});
      const query = '?graphicsReview=1&measure=1&cityReview=' + view + (arm==='before'?'&flags=-CITY_DAYLIGHT,-CITY_MATERIALS':'');
      await p.goto(origin+'/'+query,{waitUntil:'domcontentloaded'});
      await p.waitForFunction(()=>window.inspectReady,null,{timeout:180000});
      await p.waitForTimeout(15500);
      const info = await p.evaluate(()=>({
        tier:window.__flyStore.getState().qualityTier, key:window.__fly.cinemaEnvironment.keyColor,
        flightUI:!!document.querySelector('[data-fly-root][data-flight-ui]'),
      }));
      const file = path.join(out,arm+'.png');
      await p.screenshot({path:file});
      results[arm] = {...info,...await readCity(file),errors};
      console.log(arm, results[arm]);
      await p.close();
      assert.equal(info.tier,view==='west-high'?'high':'medium');
      assert.ok(info.flightUI);
      assert.deepEqual(errors,[]);
    }
    if (!process.argv[4]) {
      fs.writeFileSync(path.join(out,'measurements.json'),JSON.stringify(results,null,2)+'\n');
      assert.ok(Math.abs(results.default.redMinusBlue) < Math.abs(results.before.redMinusBlue));
    }
  } finally { await browser.close(); }
}
if (require.main===module) run().catch(e=>{ console.error(e); process.exitCode=1; });
module.exports = { readCity };
