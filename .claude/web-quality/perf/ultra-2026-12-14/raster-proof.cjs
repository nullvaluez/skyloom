// Check the complete loading plate with and without the production warmer.
const { chromium }=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const sharp=require('sharp');
const id=process.argv[2];
assert.match(id,/^[a-z0-9-]+$/);
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--use-angle=d3d11']});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    await page.setContent('<style>body{margin:0;height:100vh;background:radial-gradient(ellipse at 50% 62%,#0a0f22 0%,#04060f 62%,#02030a 100%)}#raster{position:absolute}</style><div id="raster" inert aria-hidden="true"></div>');
    const script=fs.readFileSync('lib/fly/ultra-place-raster.js','utf8').replace('export function preparePlaceRaster','function preparePlaceRaster');
    await page.addScriptTag({content:script});
    const snap=async()=>sharp(await page.screenshot()).raw().toBuffer();
    const ref=await snap();
    await page.evaluate(()=>{window.cleanup=preparePlaceRaster(document.querySelector('#raster'))});
    const shots=[];
    for(let i=0;i<3;i++){
      const state=await page.evaluate(()=>({n:document.querySelector('#raster').childElementCount,animations:document.getAnimations().length,
        current:document.getAnimations()[0]?.currentTime,mask:getComputedStyle(document.querySelector('#raster')).maskImage}));
      const actual=await snap();
      shots.push({...state,changed:ref.reduce((n,v,i)=>n+(v!==actual[i]),0)});
    }
    await page.evaluate(()=>window.cleanup());
    assert.ok(ref.equals(await snap()));
    assert.equal(await page.evaluate(()=>document.getAnimations().length),0);
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await page.evaluate(()=>{preparePlaceRaster(document.querySelector('#raster'));return document.querySelector('#raster').childElementCount}),0);
    console.table(shots);
    fs.writeFileSync(path.join(__dirname,'raw',id+'-raster.json'),JSON.stringify(shots),{flag:'wx'});
    assert.ok(shots.every(x=>x.changed===0)&&shots.filter(x=>x.n&&x.animations).length>=2);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
