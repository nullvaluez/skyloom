// Real title → lounge → optics → browser-local journal, in a fresh profile.
// node scripts/verify-lounge-gallery.cjs http://127.0.0.1:3000 [desktop|phone|baseline] [day|night] [airport]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const [, , server = 'http://127.0.0.1:3000', mode = 'desktop', light = 'day', code = 'KCMH'] = process.argv;
const phone = mode === 'phone';
const out = path.join('.graphics-review', 'gallery-' + [mode,light,code].join('-'));
const url = new URL(server);
if (mode !== 'baseline') url.searchParams.set('flags', 'LOUNGE_GALLERY');
url.searchParams.set('graphicsReview', '1');
url.searchParams.set('sunUtc', new Date(Date.UTC(2026, 5, 21, light === 'night' ? 5 : 17)).toISOString());
url.searchParams.set('weather', 'baseline');
fs.mkdirSync(out, { recursive:true });
(async () => {
  const browser = await chromium.launch({ channel:process.env.FLY_BROWSER_CHANNEL || 'chrome',
    args:['--use-angle=d3d11','--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ isMobile:phone, hasTouch:phone, deviceScaleFactor:1,
    viewport:phone ? {width:390,height:844} : {width:1440,height:900} });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error' && /WebGLProgram|Shader Error|context lost/i.test(m.text())) errors.push(m.text());
  });
  page.setDefaultTimeout(20000);
  const id = name => page.getByTestId(name);
  const button = name => page.getByRole('button', { name,exact:true });
  const press = locator => phone ? locator.tap() : locator.click();
  const shot = async name => {
    await page.waitForTimeout(550);
    await page.screenshot({path:path.join(out,name+'.png')});
    console.log('Captured', name);
  };
  const book = id('spotter-journal');
  const receipt = id('journal-receipt');
  const open = async () => {
    if (phone) await press(id('lounge-more'));
    await press(id('lounge-journal'));
    await book.waitFor();
  };
  try {
    await page.addInitScript(() => {
      localStorage.setItem('fly-controls-seen','1');
      localStorage.setItem('fly-sound-on','0');
      localStorage.setItem('fly-quality-tier','high');
      window.__flyGovPin = 'hold';
      window.__flyCloudFreeze = true;
    });
    assert.ok((await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:150000})).ok());
    await id('title-screen').getByTestId('watch-airport').click({timeout:120000});
    await page.locator('#airport-search').fill(code);
    await press(id('airport-result-'+code));
    await page.waitForFunction(() => window.__fly?.airportWatch?.validated && window.__flyBoot?.pct === 100 &&
      !window.__fly.worldLoading && window.__flyComposer?.renderer, null, {timeout:210000});
    await id('lounge-binoculars').waitFor();
    if (mode === 'baseline') {
      assert.equal(await page.locator('.lounge[data-gallery]').count(),0);
      assert.equal(await id('lounge-journal').count(),0);
      await shot('window');
      await press(id('lounge-binoculars'));
      await id('binocular-view').waitFor();
      assert.equal(await id('binocular-shutter').count(),0);
      await shot('optics');
      assert.deepEqual(errors,[]);
      console.log('PASS default lounge without gallery');
      return;
    }
    await page.locator('.lounge[data-gallery]').waitFor();
    await page.waitForTimeout(9200);
    await shot('window');
    await open();
    await button('Capture this view').waitFor();
    await shot('empty');
    await press(button('Close journal'));
    if (phone) await press(id('lounge-more'));
    await press(button(phone ? 'Hide controls' : 'Hide lounge controls'));
    await button('Show lounge controls').waitFor();
    await shot('quiet');
    if (phone) await press(button('Show lounge controls'));
    else await page.keyboard.press('Escape');
    await press(id('lounge-binoculars'));
    await id('binocular-shutter').waitFor();
    if (!phone) await page.keyboard.press('2');
    await page.waitForTimeout(900);
    await shot('optics');
    await press(id('binocular-shutter'));
    await receipt.waitFor();
    await shot('receipt');
    await press(receipt);
    await book.getByText('1 of 1',{exact:true}).waitFor();
    assert.match(await book.locator('figcaption').innerText(), new RegExp(code));
    await shot('journal');
    for (const name of ['Save print','Original']) {
      const [file] = await Promise.all([page.waitForEvent('download'), press(button(name))]);
      const dest = path.join(out, name+'.png');
      await file.saveAs(dest);
      const bytes = fs.readFileSync(dest);
      assert.equal(bytes.readUInt32BE(0),0x89504e47);
      assert.ok(bytes.length > 4000);
    }
    if (phone) {
      await page.setViewportSize({width:844,height:390});
      await shot('landscape-journal');
      await press(button('Close journal'));
      await shot('landscape-optics');
      await press(id('binocular-lower'));
      await shot('landscape');
      await open();
    } else {
      await page.keyboard.press('Escape');
      await book.waitFor({state:'hidden'});
      await id('binocular-shutter').waitFor();
      await page.keyboard.press('b');
      await id('binocular-shutter').waitFor({state:'hidden'});
      await page.keyboard.press('p');
      await receipt.waitFor();
      await page.keyboard.press('j');
      await book.getByText('1 of 2',{exact:true}).waitFor();
      await shot('window-print');
      await press(button('Next photo'));
      await book.getByText('2 of 2',{exact:true}).waitFor();
    }
    await press(button('Remove photo'));
    if (phone) await press(button('Cancel'));
    else await page.keyboard.press('Escape');
    await press(button('Remove photo'));
    await press(button('Remove'));
    await book.getByText(phone ? 'Your first photograph' : '1 of 1',{exact:true}).waitFor();
    await press(button('Close journal'));
    if (!phone) {
      for (const [name, seat, yaw, pitch] of [
        ['desk','window',-.38,-.43], ['salon','window',Math.PI,-.12],
        ['gallery','upper-front',Math.PI,-.25], ['lookout','upper-nook',0,-.19]
      ]) {
        await page.evaluate(([seat,yaw,pitch]) => {
          const w = window.__fly.airportWatch;
          w.clearSelection();
          w.sit(seat,{instant:true});
          w.yaw=yaw;
          w.pitch=pitch;
        }, [seat,yaw,pitch]);
        await page.waitForTimeout(700);
        await shot(name);
        if (name === 'desk') {
          // Exercise the live ray through each prop and the surface click,
          // including closure of a modal opened from the 3D notebook.
          const targets = await page.evaluate(() => {
            const w = window.__fly.airportWatch, hits = {};
            for (let y = 100; y < innerHeight - 160; y += 6) {
              for (let x = 160; x < innerWidth - 30; x += 6) {
                const hit = w.walk.tableAt(x/innerWidth*2-1,1-y/innerHeight*2);
                if (hit) (hits[hit] ??= []).push([x,y]);
              }
            }
            return Object.fromEntries(Object.entries(hits).map(([key,pts]) => [key,pts[pts.length>>1]]));
          });
          assert.deepEqual(Object.keys(targets).sort(), ['binoculars','journal','lamp']);
          await page.mouse.click(...targets.journal);
          await book.waitFor();
          await press(button('Close journal'));
          const lamp = id('observatory-lighting');
          const before = await lamp.getAttribute('aria-pressed');
          await page.mouse.click(...targets.lamp);
          await page.waitForFunction(old => document.querySelector('[data-testid="observatory-lighting"]')?.getAttribute('aria-pressed') !== old, before);
          await shot('reading-light');
          await press(lamp);
          await page.mouse.click(...targets.binoculars);
          await id('binocular-shutter').waitFor();
          await page.keyboard.press('b');
          await id('binocular-shutter').waitFor({state:'hidden'});
        }
      }
      // Fill this test profile to its limit and ensure the next exposure
      // downloads without deleting an earlier shot.
      const records = () => page.evaluate(() => new Promise((resolve,reject) => {
        const req=indexedDB.open('skyloom-lounge-journal',1);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('photos','readwrite');
          const store = tx.objectStore('photos'), keys = store.getAllKeys();
          let ids;
          keys.onsuccess = () => {
            ids = keys.result;
            for (let i=ids.length; i<24; i++) store.add({fixture:true});
          };
          tx.oncomplete = () => resolve(ids);
          tx.onabort = () => reject(tx.error);
          db.close();
        };
      }));
      const first = await records();
      assert.equal(first.length,1);
      const [fallback] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('p')]);
      assert.equal(await fallback.failure(),null);
      const full = await records();
      assert.equal(full.length,24);
      assert.equal(full[0],first[0]);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS', mode, light, code);
  } catch (e) {
    console.error(errors.slice(0,3));
    await shot('failure').catch(() => {});
    throw e;
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
