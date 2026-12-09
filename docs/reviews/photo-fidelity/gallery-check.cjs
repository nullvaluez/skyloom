// Check the local review on desktop and a touch-sized browser. This opens
// only the static gallery and its local media. It is not a device game test.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=path.resolve(process.env.FLY_PHOTO_REVIEW_DIR||'.graphics-review/photo-fidelity'),pageName=process.argv[2]||'index';assert.match(pageName,/^[\w-]+$/);
async function main(){
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu']});const proof={file:pageName+'.html',method:'Headless Chrome with graphics acceleration disabled. Static document, local links, native image enlargement, two-column touch layout and decoded H.264 playback. No camera, terrain engine or real phone is involved.',browser:b.version(),devices:{}};
 try{for(const [kind,width,height] of [['desktop',1440,900],['touch',390,844]]){
   const page=await b.newPage({viewport:{width,height},deviceScaleFactor:1,isMobile:kind==='touch',hasTouch:kind==='touch'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(pathToFileURL(path.join(root,pageName+'.html')).href);assert.ok(await page.locator('h1').isVisible());
   const info=await page.evaluate(()=>({sources:document.querySelectorAll('.refs figure').length,rows:document.querySelectorAll('section[id]:not(#reference-sheet)').length,
    opening:document.querySelector('.note').textContent,overflow:document.documentElement.scrollWidth>innerWidth,columns:getComputedStyle(document.querySelector('.grid')).gridTemplateColumns.split(' ').length,
    local:[...document.querySelectorAll('a[href],img[src],video[src]')].map(e=>e.getAttribute(e.hasAttribute('href')?'href':'src')).filter(k=>!k.startsWith('#'))}));
   assert.equal(info.sources,9);assert.ok(info.rows>=15&&!info.overflow);assert.equal(info.columns,kind==='touch'?2:4);
   const missing=[...new Set(info.local)].filter(k=>!fs.existsSync(path.resolve(root,k)));assert.deepEqual(missing,[]);const links=info.local.length;delete info.local;
   await page.locator('button.photo').first().click();assert.equal(await page.locator('dialog').evaluate(e=>e.open),true);
   const first=await page.locator('#big').getAttribute('src');await page.keyboard.press('ArrowRight');const second=await page.locator('#big').getAttribute('src');assert.notEqual(second,first);
   await page.waitForFunction(()=>document.getElementById('big').naturalWidth===1600);await page.locator('dialog .close').click();assert.equal(await page.locator('dialog').evaluate(e=>e.open),false);
   const plays=[];if(kind==='desktop'){const sections=page.locator('section:has(video)');
    for(let i=0;i<await sections.count();i++){const sec=sections.nth(i),buttons=sec.locator('button[data-clip]');for(let j=0;j<await buttons.count();j++){const button=buttons.nth(j);await button.click();const video=sec.locator('video');const p=await video.evaluate(async v=>{
      const t=performance.now();while(v.currentTime<.5&&performance.now()-t<12000){await new Promise(r=>setTimeout(r,60));}
      const out={name:v.getAttribute('src'),duration:v.duration,current:v.currentTime,width:v.videoWidth,height:v.videoHeight,error:v.error?.code??null};v.pause();return out;});
     assert.ok(p.current>=.5&&!p.error&&p.duration===12&&p.width===1920&&p.height===580);plays.push(p);}}
   }
   assert.deepEqual(errors,[]);proof.devices[kind]={width,height,...info,checkedLocalLinks:links,dialogKeys:true,plays,errors};await page.close();
  }}finally{await b.close();}
 const d=path.join(root,'checks');fs.mkdirSync(d,{recursive:true});fs.writeFileSync(path.join(d,'gallery-'+pageName+'.json'),JSON.stringify(proof,null,2)+'\n');
 console.log('Verified '+proof.devices.desktop.rows+' desktop and touch rows with '+proof.devices.desktop.plays.length+' local film playbacks.');
}main().catch(e=>{console.error(e);process.exitCode=1;});
