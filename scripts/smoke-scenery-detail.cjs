// Mobile graphics policy and cold launch only. Chrome touch emulation cannot
// certify Safari, device memory pressure or an actual handset's frame rate.
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const origin=process.argv[2] || 'http://127.0.0.1:3785';
const flags=process.env.FLY_REVIEW_FLAGS||'SCENERY_DETAIL';
const depth=flags.split(',').includes('SCENERY_DEPTH');
const out=path.resolve('.graphics-review',depth?'depth-smoke':'scenery-smoke');
const site=path.resolve('docs/reviews/world-detail',depth?'depth':'.','index.html');

async function run(){
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
  try {
    fs.mkdirSync(out,{recursive:true});
    const page=await browser.newPage({viewport:{width:852,height:393},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const errors=[];
    page.on('pageerror',err=>errors.push(String(err)));
    page.on('console',msg=>{if(msg.type()==='error'&&/WebGLProgram|shader error|context lost/i.test(msg.text()))errors.push(msg.text());});
    await page.addInitScript(()=>{
      localStorage.setItem('fly-controls-seen','1');
      localStorage.setItem('fly-sound-on','0');
      localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'done'}}));
    });
    await page.route('**/api/aircraft?*',r=>r.fulfill({json:{ac:[],now:1782046800}}));
    await page.goto(origin+'/?graphicsReview=1&flags='+encodeURIComponent(flags)+'&at=40.0321,-82.8892,1650&aircraft=prop&sunUtc=2026-06-21T20:30:00Z&weather=baseline',
      {waitUntil:'domcontentloaded',timeout:100000});
    try {
      await page.waitForFunction(()=>{
        const r=window.__fly;
        return window.__flyStore?.getState().screen==='flight' && !r?.worldLoading && r?.criticalTerrain?.status==='ready' &&
          r.earthSurface?.detail?.ready>=6 && r.earthSurface?.detail?.uploads>0;
      },null,{timeout:150000});
    } finally {
      const state=await page.evaluate(()=>{
        const r=window.__fly,s=window.__flyStore?.getState();
        return {screen:s?.screen,quality:s?.qualityTier,coarse:matchMedia('(pointer: coarse)').matches,touch:navigator.maxTouchPoints,
          boot:window.__flyBoot?.pct,terrain:r?.criticalTerrain?.status,terrainError:r?.criticalTerrain?.error,
          clouds:r?.cloudWarm?.status,flags:window.__flyUrlFlags,detail:r?.earthSurface?.detail};
      });
      fs.writeFileSync(path.join(out,'phone.json'),JSON.stringify({state,errors},null,2));
      console.log(JSON.stringify(state));
      assert.ok(state.touch>0 && state.coarse);
      assert.equal(state.detail?.grid,3);
      assert.ok(state.detail.peakPending<=1);
      assert.deepEqual(errors,[]);
    }
    await page.screenshot({path:path.join(out,'phone.png')});
    if(fs.existsSync(path.join(path.dirname(site),depth?'blocks-after.webp':'ohio-after.webp'))){
      const url=require('node:url').pathToFileURL(site).href;
      await page.goto(url);
      const places=depth?[['Columbus','creek'],['Manhattan','midtown'],['Paris','blocks']]:[['Columbus','ohio'],['Paris','seine']];
      for(const [name,stem] of places) {
        await page.getByRole('button',{name:new RegExp(name)}).click();
        await page.waitForFunction(stem=>Array.from(document.images).every(img=>img.complete&&img.naturalWidth===1600&&img.src.includes(stem+'-')),stem);
        assert.ok(await page.evaluate(stem=>['before','after'].every(arm=>{
          const link=document.querySelector('#full'+arm[0].toUpperCase()+arm.slice(1));
          return link.href.endsWith(stem+'-'+arm+'.webp');
        }),stem));
      }
      await page.getByRole('slider').press('Home');
      assert.equal(await page.getByRole('slider').inputValue(),'0');
      await page.getByRole('slider').press('End');
      assert.equal(await page.getByRole('slider').inputValue(),'100');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      console.log('Review viewer passed on '+places.length+' routes');
    }
  }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
