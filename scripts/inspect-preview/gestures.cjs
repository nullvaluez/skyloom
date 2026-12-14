// Run against the automatic replay. Exercise touch only, including rotation
// of the viewport and a second contact immediately beside the selected label.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

function visibleContacts() {
  const f = window.__fly;
  return f.traffic.items.map(t => {
    const d = Math.hypot(t.rx-f.flight.pos.x, t.rz-f.flight.pos.z);
    const pt = f.flight.pos.clone().set(
      t.rx-f.origin.anchor.x, t.ryd-window.__flyAirDrop(d,t.ryd), t.rz-f.origin.anchor.z,
    ).project(f.camera);
    return { hex:t.hex, x:(pt.x+1)*innerWidth/2, y:(1-pt.y)*innerHeight/2 };
  }).filter(t => t.x>5 && t.x<406 && t.y>26 && t.y<345);
}

(async () => {
  const browser = await chromium.launch({channel:'chrome', headless:true, args:['--enable-gpu','--ignore-gpu-blocklist']});
  const page = await browser.newPage({viewport:{width:390,height:844}, deviceScaleFactor:2, hasTouch:true, isMobile:true});
  try {
    const cdp = await page.context().newCDPSession(page);
    const finger = (type,x,y) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y}]:[]});
    const selected = () => page.evaluate(() => window.__flyStore.getState().inspectHex);
    async function swipe(dx,dy) {
      const rect = await page.locator('.qi-flight').boundingBox();
      const x = rect.x+130, y = rect.y+30;
      await finger('touchStart',x,y);
      for (let i=1; i<=7; i++) await finger('touchMove',x+dx*i/7,y+dy*i/7);
      await finger('touchEnd');
      await page.waitForTimeout(320);
    }
    await page.goto(process.argv[2] || 'http://127.0.0.1:3255/',{waitUntil:'domcontentloaded'});
    await page.locator('.qi [data-ready="a01c01"]').waitFor({timeout:170000});
    await page.waitForTimeout(1200);
    await swipe(-90,0);
    assert.equal(await selected(),'a01c02');
    await swipe(85,0);
    assert.equal(await selected(),'a01c01');
    await swipe(0,90);
    assert.equal(await selected(),null);
    console.log('PASS swipe next, previous and down');
    await page.setViewportSize({width:844,height:390});
    await page.waitForTimeout(1200);
    for (const hex of ['a01c01','a01c03']) {
      const t = (await page.evaluate(visibleContacts)).find(contact => contact.hex===hex);
      assert.ok(t, 'Expected visible contact '+hex);
      await page.touchscreen.tap(t.x,t.y);
      await page.waitForTimeout(400);
      assert.equal(await selected(),hex);
    }
    await page.getByRole('button',{name:'Close aircraft details'}).tap();
    await page.waitForTimeout(300);
    assert.equal(await selected(),null);
    console.log('PASS tap, switch directly to adjacent contact, dismiss');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode=1; });
