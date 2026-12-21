// Production or development loopback preview. Use fresh contexts so the
// inspection, livery and departure checks cannot affect a player's saves.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const out = process.env.FLY_APRON_OUT || '.graphics-review/apron';
const root = process.env.FLY_URL || 'http://127.0.0.1:3000';
const errors = [];

async function check(browser, phone) {
  const device = phone ? 'mobile' : 'desktop';
  const page = await browser.newPage({
    viewport: phone ? {width:390,height:844} : {width:1440,height:900},
    hasTouch: phone, isMobile: phone, reducedMotion: phone ? 'reduce' : 'no-preference',
  });
  const by = id => page.getByTestId(id);
  const wait = ms => page.waitForTimeout(ms);
  const press = locator => phone ? locator.tap({timeout:12000}) : locator.click({timeout:12000});
  const ready = () => page.locator('[data-testid="hangar"][data-bay="presented"]').waitFor({timeout:50000});
  const shot = async (name,w,h) => {
    if (w) await page.setViewportSize({width:w,height:h});
    await wait(500);
    const issues = await page.evaluate(() => {
      const issues = [];
      const current = document.querySelector('.apron .scenic-places [aria-pressed=true]');
      if (current?.offsetWidth) {
        const r = current.getBoundingClientRect();
        const strip = current.closest('.ops-dispatch-scroll').getBoundingClientRect();
        if (r.x < strip.x-1 || r.right > strip.right+1) issues.push('selected destination clipped horizontally');
      }
      const controls = document.querySelectorAll('.apron .ops-heading button,.apron .ops-views button,.apron [data-testid=hangar-fly],.apron .ops-fleet [aria-pressed=true],.apron .skin-done');
      for (const el of controls) {
        const r = el.getBoundingClientRect();
        if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
        const name = el.dataset.testid || el.innerText;
        if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) issues.push(name+' off screen');
        if (!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) issues.push(name+' blocked');
      }
      return issues;
    });
    errors.push(...issues.map(i=>device+' '+name+' '+i));
    await page.screenshot({path:path.join(out,device+'-'+name+'.png'),scale:'css'});
    console.log(device,name,issues);
  };
  page.setDefaultTimeout(85000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
    if (m.type()==='error' && /shader error|program not valid/i.test(m.text())) errors.push(m.text().slice(0,500));
  });
  try {
    await page.addInitScript(()=>{localStorage.setItem('fly-sound-on','0');});
    await page.goto(root, {waitUntil:'domcontentloaded'});
    await by('title-explore').waitFor();
    await press(by('title-explore'));
    await ready();
    await wait(2400);
    await shot('stand');
    if (phone) {
      await shot('small',320,568);
      await shot('landscape',844,390);
      await shot('short',568,320);
      await page.setViewportSize({width:390,height:844});
    } else {
      await page.keyboard.press('ArrowRight');
      await page.locator('[data-testid=hangar-pick-military][aria-pressed=true]').waitFor({timeout:5000});
      await ready();
      await page.keyboard.press('ArrowLeft');
      await page.locator('[data-testid=hangar-pick-fighter][aria-pressed=true]').waitFor({timeout:5000});
      await ready();
    }
    await press(by('hangar-inspect'));
    await wait(1300);
    await shot('inspect');
    assert.equal(await by('hangar-fly').isVisible(),false);
    if (!phone) {
      await page.mouse.move(740,410);
      await page.mouse.down();
      await page.mouse.move(840,452,{steps:10});
      await page.mouse.up();
      await page.mouse.wheel(0,-120);
    }
    await press(by('hangar-view-field'));
    await wait(1500);
    await shot('field');
    await press(by('hangar-view-canopy'));
    await wait(1300);
    await shot('detail');
    if (phone) await press(by('hangar-inspect'));
    else await page.keyboard.press('Escape');
    await press(by('hangar-view-quarter'));
    await press(by('hangar-pick-c17'));
    await ready();
    await wait(1450);
    await shot('heavy');
    await press(by('hangar-customize'));
    await by('aircraft-customization').waitFor();
    await shot('finish');
    await press(page.locator('.skin-choices button:enabled').nth(1));
    await press(page.locator('.skin-done'));
    await press(by('hangar-dest-manhattan'));
    await by('scenic-picker').waitFor();
    await shot('trips');
    await press(page.getByRole('button',{name:'All destinations'}));
    await by('hangar-dest-search').fill('Tokyo');
    await shot('search');
    await by('hangar-dest-search').press('Enter');
    await press(by('hangar-back'));
    await press(by('title-takeoff-landing'));
    await ready();
    await wait(1850);
    await shot('runway');
    await press(page.locator('label').filter({hasText:'Approach'}).first());
    await press(by('hangar-fly'));
    await by('hangar').waitFor({state:'hidden',timeout:12000});
    console.log(device,'launch OK');
  } catch(error) {
    console.log(device, error.message.slice(0,550),(await page.locator('body').innerText()).slice(0,280));
    errors.push(device+' '+error.message.slice(0,250));
  } finally {await page.close();}
}

(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu']});
  try {
    await check(browser,false);
    await check(browser,true);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
