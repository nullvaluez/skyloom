// Run against a production build. Real tiles, pinned time and weather,
// same aircraft and fixed Manhattan pose. Outputs stay in the review folder.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const sharp = require('sharp');
const origin = process.argv[2] || 'http://127.0.0.1:3275';
const out = path.resolve('.graphics-review/weather');
fs.mkdirSync(out, {recursive:true});

// Distant Manhattan, above the nearby rooftops and left of the aircraft.
// Eight-pixel horizontal separation puts less weight on film grain.
async function skylineContrast(file) {
  const region = {left:200,top:640,width:480,height:100};
  const pixels = await sharp(file).extract(region).greyscale().raw().toBuffer();
  let total = 0;
  for (let y=0; y<region.height; y++) for (let x=0; x<region.width-8; x++) {
    const i = y*region.width+x;
    total += Math.abs(pixels[i]-pixels[i+8]);
  }
  return total / ((region.width-8)*region.height);
}

async function capture(browser, arm) {
  const phone = arm === 'landscape';
  const page = await browser.newPage(phone
    ? {viewport:{width:844,height:390},deviceScaleFactor:2,isMobile:true,hasTouch:true}
    : {viewport:{width:1758,height:1263}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type()==='error' && /WebGLProgram|Shader Error|GLSL/.test(m.text())) errors.push(m.text().slice(0,500));
  });
  try {
    await page.addInitScript({path:path.join(__dirname,'scenario.js')});
    const override = arm==='previous'?'&flags=-WEATHER_VISIBILITY':'';
    await page.goto(origin+'/?graphicsReview=1&measure=1&weatherReview='+arm+override,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.inspectReady,null,{timeout:180000});
    await page.waitForTimeout(16500);
    const info = await page.evaluate(()=>{
      const rt = window.__fly, e = rt.cinemaEnvironment, wx = rt.weather.wx;
      const gl = document.querySelector('canvas[data-engine]')?.getContext('webgl2');
      const debug = gl?.getExtension('WEBGL_debug_renderer_info');
      return {tier:window.__flyStore.getState().qualityTier,renderer:debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
        visM:wx.visM, overcast:e.overcast, fog:e.fog, weight:e.visibilityWeight, sun:e.sun, height:e.heightM,
        air:e.extinction, time:window.__flySunOverride, observed:wx.visibilityT, altM:rt.flight.pos.y,
        heading:rt.flight.heading*180/Math.PI, buildings:rt.buildings?.size};
    });
    const file = path.join(out,arm+'.png');
    await page.screenshot({path:file});
    if (!phone) info.contrast = await skylineContrast(file);
    console.log(arm,JSON.stringify({...info,errors}));
    fs.writeFileSync(path.join(out,arm+'.json'),JSON.stringify({...info,errors},null,2)+'\n');
    assert.deepEqual(errors,[]);
    assert.ok(Math.abs(info.altM-728.472)<3);
    assert.ok(Math.abs(info.heading-55)<1);
    assert.ok(Math.abs(info.weight-(arm==='previous'?0:1))<.02);
    assert.equal(info.visM,arm==='fog'?1200:23900);
    assert.ok(Math.abs(info.overcast-(arm==='clear'?0:1))<.02);
    assert.ok(arm==='fog'?info.fog>.9:info.fog===0);
    return info;
  } finally { await page.close(); }
}
async function run(){
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist']});
  try {
    const runs = {};
    for (const arm of process.argv.length>3?process.argv.slice(3):['previous','corrected','clear','fog','landscape']) {
      assert.ok(['previous','corrected','clear','fog','landscape'].includes(arm));
      runs[arm] = await capture(browser,arm);
    }
    if (runs.previous && runs.corrected) {
      assert.equal(runs.previous.tier,runs.corrected.tier);
      assert.ok(Math.abs(runs.previous.sun-runs.corrected.sun)<.001);
      assert.ok(runs.corrected.contrast>runs.previous.contrast);
    }
    if (runs.clear && runs.corrected) assert.equal(runs.clear.air,runs.corrected.air);
    if (runs.fog && runs.corrected) assert.ok(runs.fog.contrast<runs.corrected.contrast);
  } finally { await browser.close(); }
}
run().catch(e=>{ console.error(e); process.exitCode=1; });
