// Measure actual frames over a fixed-distance, low-level flight. One browser
// at a time. Every arm loads the same simulated flight, without live traffic.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const [origin, ...arms] = process.argv.slice(2);
const out = path.resolve('.graphics-review/inspect/hills');
fs.mkdirSync(out,{recursive:true});

function markRenderedFrames(locked){
  if (locked) window.__flyGovPin='hold';
  const gl = WebGL2RenderingContext.prototype;
  const clear = gl.clear;
  const lookup = gl.getUniformLocation;
  window.roofShaders = 0;
  gl.getUniformLocation = function(program,name) {
    const location=lookup.call(this,program,name);
    if (location && name.startsWith('uCityRoofFinish')) window.roofShaders++;
    return location;
  };
  gl.clear = function(...args){
    if (this.drawingBufferWidth>800 && this.drawingBufferHeight>550) window.hadRender = true;
    return clear.apply(this,args);
  };
}

function capture(seconds, move){
  return new Promise(resolve=>{
    let last, start;
    const times=[], tiers=new Set(), work=[], widths=new Set();
    let next=0;
    function frame(ts){
      if (start===undefined) start=ts;
      const elapsed = (ts-start)/1000;
      if (move) window.reviewDistance = Math.min(seconds,elapsed)*400/1.943844;
      if (window.hadRender) {
        if (last!=null) times.push(ts-last);
        last=ts;
        window.hadRender=false;
      }
      if (elapsed >= next) {
        next+=.5;
        const r=window.__graphicsReview;
        tiers.add([r.tier,r.effectsTier,r.dpr].join('/'));
        widths.add([...document.querySelectorAll('canvas')].reduce((w,c)=>Math.max(w,c.width),0));
        work.push([r.drawCalls,r.triangles,r.terrain?.camTileZ]);
      }
      if (elapsed < seconds) return requestAnimationFrame(frame);
      const round=x=>Math.round(x*10)/10;
      const quantile=(a,f)=>a.sort((x,y)=>x-y)[Math.floor((a.length-1)*f)];
      resolve({seconds:round(elapsed),frames:times.length,fps:round(times.length/elapsed),
        p50Ms:round(quantile(times,.5)), p95Ms:round(quantile(times,.95)),p99Ms:round(quantile(times,.99)),
        over50:times.filter(t=>t>50.5).length, maxMs:round(Math.max(...times)),tiers:[...tiers], widths:[...widths],
        medianDraws:quantile(work.map(a=>a[0]),.5), medianTris:quantile(work.map(a=>a[1]),.5),
        tileZ:[...new Set(work.map(a=>a[2]))]});
    }
    requestAnimationFrame(frame);
  });
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist']});
  try {
    for (const arm of arms) {
      const p=await browser.newPage({viewport:{width:1749,height:1267}});
      const errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      p.on('console',m=>{if (m.type()==='error' && /GLSL|Shader Error|WebGLProgram/.test(m.text())) errors.push(m.text().slice(0,500))});
      const locked=arm.includes('locked');
      await p.addInitScript(markRenderedFrames,locked);
      await p.addInitScript({path:path.join(__dirname,'scenario.js')});
      const flags=arm.startsWith('off')?'-CITY_MATERIALS':arm.startsWith('legacy')?'-CITY_MATERIALS,-CITY_DAYLIGHT,-QUICK_INSPECT':'';
      await p.goto(origin+'/?graphicsReview=1&measure=1&cityReview=hills'+(arm.includes('high')?'-high':'')+(flags?'&flags='+flags:''),{waitUntil:'domcontentloaded'});
      await p.waitForFunction(()=>window.inspectReady,null,{timeout:180000});
      if (locked) await p.waitForFunction(()=>window.__graphicsReview.terrain?.camTileZ>=15,null,{timeout:25000}).catch(()=>{});
      await p.waitForTimeout(locked?10000:7000);
      const fixed=await p.evaluate(capture,8);
      await p.screenshot({path:path.join(out,arm+'.png')});
      await p.waitForTimeout(800);
      const moving=await p.evaluate('('+capture.toString()+')(18,true)');
      await p.screenshot({path:path.join(out,arm+'-end.png')});
      let repeat;
      if (arm.includes('repeat')) {
        await p.evaluate(()=>{window.reviewDistance=0});
        await p.waitForTimeout(8000);
        repeat=await p.evaluate('('+capture.toString()+')(18,true)');
      }
      const roofShaders=await p.evaluate(()=>window.roofShaders);
      const result={arm,fixed,moving,repeat,roofShaders,errors};
      fs.writeFileSync(path.join(out,arm+'.json'),JSON.stringify(result,null,2)+'\n');
      console.log(JSON.stringify(result));
      assert.deepEqual(errors,[]);
      assert.ok(moving.frames>0 && fixed.frames>0);
      await p.close();
    }
  } finally { await browser.close() }
})().catch(e=>{console.error(e);process.exitCode=1})
