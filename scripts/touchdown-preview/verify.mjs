import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { example, sample, result, pullBand, releaseBand, dt } from './approach.mjs';

globalThis.window = { __flyRunwayFlightOverride:{enabled:true} };
const demo = example();
const end = demo.frames.at(-1);
assert.ok(result(demo).hit);
assert.ok(!result(example(6)).hit);
assert.ok(!result(example(1)).hit);
const missed = example(-1);
assert.ok(missed.bounce.t < missed.touchdown);
assert.equal(result(missed).sink, missed.bounce.sink);
assert.ok(!result(missed).hit);
assert.deepEqual(sample(demo, -5), demo.frames[0]);
assert.deepEqual(sample(demo, end.t + 1), end);
assert.equal(sample(demo, demo.touchdown).h, 0);
assert.equal(sample(demo, demo.touchdown).along, demo.score.alongM);
assert.deepEqual(example(),demo);
assert.ok(!result(example(2.2,.10)).hit);
assert.ok(!result(example(2.2,Infinity)).hit);
assert.ok(result(example(2.2,.76)).perfect);
for(let i=0;i<6;i++){
  assert.ok(result(example(2.2,.65,i)).hit);
  assert.ok(!result(example(20,Infinity,i)).hit);
}
const green=missed.frames.filter(p=>p.h>=pullBand[0] && p.h<=pullBand[1]);
for (const f of green) {
  for(const d of releaseBand) assert.ok(result(example(f.h+.00001,d)).hit);
}
const sampleTimes=missed.frames.filter(p=>p.h>=1.4 && p.h<=3.25);
const wins=sampleTimes.filter(p=>result(example(p.h+.00001,.65)).hit);
assert.ok(wins.length>5 && wins.length<=20);
console.log('PASS   real-time green band',Math.round(green.length*dt*1000),'ms, qualifying start window with 0.65 s pull',Math.round(wins.length*dt*1000),'ms');
console.log('PASS   six approaches, short tap, held through contact, perfect, bounce and seek');

const url = new URL('../../.graphics-review/touchdown/Skyloom-Touchdown.html',import.meta.url).href;
const revision = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const browser = await chromium.launch({channel:'chrome'});
try {
  for(const phone of [false,true]){
    const page = await browser.newPage({
      viewport:phone ? {width:390,height:844} : {width:1440,height:900},
      hasTouch:phone, isMobile:phone, reducedMotion:phone?'reduce':'no-preference',
    });
    const problems=[];
    page.on('pageerror',e=>problems.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))problems.push('External request');});
    page.on('console',m=>{if(m.type()==='error')problems.push(m.text().slice(0,300));});
    const click = selector => phone ? page.tap(selector) : page.click(selector);
    const id = selector=>page.locator('#'+selector);
    const finished = ()=>id('review').waitFor({state:'visible',timeout:18000});
    await page.goto(url);
    await id('loading').waitFor({state:'hidden',timeout:15000});
    assert.equal(await page.locator('meta[name="skyloom-revision"]').getAttribute('content'),revision);
    await click('[data-camera=gear]');
    await click('[data-camera=chase]');
    await click('#flareMark');
    assert.ok(Math.abs(Number(await id('seek').inputValue())-demo.flare.t)<.002);
    await click('#touchMark');
    assert.ok(Math.abs(Number(await id('seek').inputValue())-demo.touchdown)<.002);
    await click('#speed');
    await click('#play');
    await page.waitForFunction(t=>Number(document.getElementById('seek').value)>t+.04,demo.touchdown);
    await click('#play');
    await click('#fly');
    if(phone) await click('#exit');
    else await page.keyboard.press('Escape');
    assert.equal(await id('mode').textContent(),'Sample replay');
    if(!phone){
      await click('#sound');
      await page.waitForSelector('#play[aria-pressed=true]');
      assert.equal(await id('sound').getAttribute('aria-pressed'),'true');
      await click('#sound');
    }
    // Drive the two edges from the actual gauge. No flight/clock overrides.
    const cdp=phone ? await page.context().newCDPSession(page) : null;
    const land = async () => {
      const b=await id('flare').boundingBox();
      const touch={x:b.x+b.width/2,y:b.y+b.height/2};
      await page.waitForFunction(()=>document.querySelector('#flare.armed')!==null,null,{timeout:6000});
      if(phone)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touch]});
      else await page.keyboard.down('Space');
      await page.waitForFunction(()=>document.querySelector('#practice.lifting #flare.armed')!==null,null,{timeout:3500});
      if(phone)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      else await page.keyboard.up('Space');
      await finished();
      assert.match(await id('quality').textContent(),/Smooth touchdown|Perfect landing/);
    };
    await click('#fly');
    if (!phone) {
      await land();
      assert.equal(await id('play').getAttribute('aria-pressed'),'true');
      await click('#fly');
      assert.equal(await id('personal').isVisible(),true);
      await finished();
      assert.equal(await id('quality').textContent(),'Recovered bounce');
      assert.equal(await id('sinkLabel').textContent(),'First impact');
    } else {
      await click('#flare');
      await finished();
      assert.doesNotMatch(await id('quality').textContent(),/Smooth touchdown|Perfect landing/);
      assert.equal(await id('play').getAttribute('aria-pressed'),'false');
      await page.setViewportSize({width:844,height:390});
      await click('#fly');
      await land();
    }
    for(const [width,height] of [[320,568],[390,844],[844,390],[1024,768],[1440,900]]){
      await page.setViewportSize({width,height});
      await page.waitForTimeout(120);
      const layout=await page.evaluate(()=>{
        const rect=id=>document.getElementById(id).getBoundingClientRect();
        return [...document.querySelectorAll('button:not([hidden]),#metrics,#quality')].filter(node=>{
          const b=node.getBoundingClientRect();
          return b.width && (b.right>innerWidth+1 || b.left<0 || b.top<0 || b.bottom>innerHeight+1);
        }).map(n=>n.id).concat(rect('flareMark').right>rect('touchMark').left?['markers overlap']:[]);
      });
      assert.deepEqual(layout,[],'Control layout '+width+'×'+height+' '+layout);
    }
    assert.deepEqual(problems,[]);
    console.log('PASS  ',phone?'touch, landscape, reduced motion':'keyboard, audio, bounce and retry','/ seeking, cameras, layout and offline loading');
    await page.close();
  }
} finally {
  await browser.close();
}
