// Check the offline gallery after its final native stills, films and boards exist.
// Uses software composition. Game performance measurements run separately.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{createHash}=require('node:crypto'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'../../../..'),dir=path.resolve(process.argv[2]||process.env.FLY_BISCAYNE_REVIEW_DIR||'.graphics-review/biscayne-lighting');
const source=fs.readFileSync(path.join(root,'.graphics-review/reference-lighting/comparison.html'),'utf8');
const original=JSON.parse(source.match(/<script id="data" type="application\/json">([\s\S]+?)<\/script>/)[1]).shots;
const sha=v=>createHash('sha256').update(v).digest('hex'),visible=async p=>p.evaluate(el=>({x:el.scrollLeft,y:el.scrollTop,w:el.scrollWidth,h:el.scrollHeight}));
const expected=['daylight','broken','sunset','airliner','overhead'],movies=['daylight','broken','sunset'];
if(fs.existsSync(path.join(dir,'compare/wing-edge.png')))expected.push('edge');
if(fs.existsSync(path.join(dir,'compare/sunline.mp4'))){expected.push('sunline');movies.push('sunline');}

async function inspect(browser,w,h,touch){
  const context=await browser.newContext({viewport:{width:w,height:h},isMobile:touch,hasTouch:touch,deviceScaleFactor:1}),p=await context.newPage(),errors=[];
  try{
    p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
    await p.goto(pathToFileURL(path.join(dir,'index.html')).href);
    const shots=p.locator('.still-viewer'),seen=[];
    assert.equal(await shots.count(),expected.length);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    // The two supplemental studies are inside native <details> disclosures.
    for(const el of await p.locator('details:has(.still-viewer) > summary').all())await el.click();
    for(const f of await shots.all()){
      const port=f.locator('.still-port'),id=(await port.getAttribute('id')).slice(6),flip=f.locator('[data-flip]'),zoom=f.locator('[data-zoom]');
      await port.scrollIntoViewIfNeeded();seen.push(id);
      const pair=await f.locator('img[data-view]').evaluateAll(async imgs=>{await Promise.all(imgs.map(i=>{i.loading='eager';return i.decode()}));return imgs.map(i=>[i.naturalWidth,i.naturalHeight]);});
      assert.deepEqual(pair[0],pair[1]);assert.deepEqual(pair[0],[1600,900]);
      await zoom.click();assert.equal(await zoom.getAttribute('aria-pressed'),'true');
      const initial=await visible(port);assert.equal(initial.w,1600);assert.equal(initial.h,900);
      if(touch)await flip.tap();else await flip.click();
      await p.waitForFunction(el=>el.dataset.side==='before',await f.elementHandle());assert.deepEqual(await visible(port),initial);
      assert.equal(await f.locator('[data-open]').getAttribute('href'),'before/'+id+'/still.png');
      const state=await f.locator('[data-view]').evaluateAll(imgs=>imgs.map(i=>[i.dataset.view,i.getAttribute('aria-hidden'),getComputedStyle(i).visibility]));
      assert.deepEqual(state,[['before','false','visible'],['after','true','hidden']]);
      await port.press('Space');await p.waitForFunction(el=>el.dataset.side==='after',await f.elementHandle());
      assert.deepEqual(await visible(port),initial);assert.equal(await f.locator('[data-open]').getAttribute('href'),'after/'+id+'/still.png');
      if(id==='daylight'){
        await port.scrollIntoViewIfNeeded();const b=await port.boundingBox(),x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2);
        if(touch){const cdp=await context.newCDPSession(p);
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
          for(const off of [12,28,45,65,82])await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-off,y}]});
          await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
        }else{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x-82,y,{steps:5});await p.mouse.up();}
        await p.waitForFunction(({el,x})=>Math.abs(el.scrollLeft-x)>12,{el:await port.elementHandle(),x:initial.x});
      }
      await zoom.click();assert.equal(await zoom.getAttribute('aria-pressed'),'false');
      assert.equal(await port.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
      if(id==='daylight'){
        await f.evaluate(el=>el.scrollIntoView({block:'start'}));
        await p.screenshot({path:path.join(dir,'checks',`gallery-viewer-${w}.png`)});
      }
    }
    assert.deepEqual(seen.sort(),[...expected].sort());
    const refs=await p.locator('.ref-zoom img').evaluateAll(imgs=>imgs.map(i=>i.getAttribute('src')));
    assert.deepEqual(refs.map(sha).sort(),original.map(s=>sha(s.src)).sort());
    const first=p.locator('.ref-zoom').first();await first.click();assert.equal(await p.locator('dialog').isVisible(),true);
    assert.equal(await p.locator('dialog img').getAttribute('src'),refs[0]);await p.locator('dialog #close').click();
    const films=await p.locator('video').evaluateAll(vs=>vs.map(v=>[v.querySelector('source').getAttribute('src'),v.controls,v.playsInline]));
    assert.deepEqual(films,movies.map(id=>['compare/'+id+'.mp4',true,true]));assert.deepEqual(errors,[]);
    return {viewport:[w,h],touch,viewers:seen,samePanAcrossSwitch:true,panWithPointer:true,nativeImages:[1600,900],exactSuppliedImages:refs.length,nativePlayers:films,errors};
  }finally{await context.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu']});
  try{const report={browser:browser.version(),softwareCompositing:true,file:'index.html',sessions:[]};
    fs.mkdirSync(path.join(dir,'checks'),{recursive:true});
    for(const [w,h,t] of [[1440,900,false],[390,844,true]])report.sessions.push(await inspect(browser,w,h,t));
    fs.writeFileSync(path.join(dir,'checks/gallery-viewer.json'),JSON.stringify(report,null,2)+'\n');
    console.log(`Verified ${expected.length} native A/B viewers, ${original.length} unchanged references and ${movies.length} native players on desktop and touch.`);
  }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
