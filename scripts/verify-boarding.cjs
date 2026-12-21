// Run against a local Skyloom preview with FLY_URL set. No real profile or saves.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = process.env.FLY_URL || 'http://127.0.0.1:3000';
const out = process.env.FLY_BOARDING_OUT || '.graphics-review/boarding';
const errors = [];

async function capture(page, name, width, height) {
  await page.setViewportSize({ width, height });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(380);
  const problems = await page.evaluate(() => {
    const issues = [];
    const visible = el => !!el.getClientRects().length && getComputedStyle(el).visibility === 'visible';
    const nodes = document.querySelectorAll('.launch-view button, .tcn-name, .tcn-attr, .loading-credit, .loading-name, .loading-caption, .loading-copy button');
    for (const el of Array.from(nodes).filter(visible)) {
      const r = el.getBoundingClientRect();
      const label = el.dataset.testid || el.className;
      if (el.matches('.tcn-attr, .loading-credit') && r.height > 30) issues.push(label + ' expanded');
      if (r.x < -1 || r.y < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) issues.push(label + ' off screen');
      if (el.scrollWidth > el.clientWidth + 2) issues.push(label + ' overflows');
      if (el.matches('button')) {
        if (!el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) issues.push(label + ' blocked');
        if (Math.min(r.width, r.height) < 43.9) issues.push(label + ' small');
      }
    }
    return issues;
  });
  await page.screenshot({ path: path.join(out, name + '.png'), scale: 'css' });
  console.log(name, problems.length ? problems : 'OK');
  errors.push(...problems.map(problem => name + ' ' + problem));
}

async function check(browser, phone, saved) {
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: phone, hasTouch: phone, deviceScaleFactor: 1,
  });
  page.setDefaultTimeout(90000);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(saved => {
    localStorage.setItem('fly-sound-on', '0');
    if (saved) localStorage.setItem('fly-last-setup-v1', JSON.stringify({
      v: 1, flightMode: 'free', aircraftId: 'c17', dest: 'manhattan', at: 1,
    }));
  }, saved);
  const byId = id => page.getByTestId(id);
  const menu = byId('title-screen');
  try {
    if (phone && !saved) {
      let release;
      const pause = new Promise(resolve => { release = resolve; });
      await page.route('**/_next/static/**/*.js', async route => { await pause; await route.continue(); });
      try {
        await page.goto(root, { waitUntil: 'commit' });
        // During streaming Next.js can also have a hidden fallback in the DOM.
        await byId('launch-screen').filter({ visible: true }).waitFor();
        await capture(page, 'launch', 390, 844);
        await capture(page, 'launch-landscape', 568, 320);
        await page.setViewportSize({ width: 390, height: 844 });
      } finally {
        release();
      }
    } else await page.goto(root, { waitUntil: 'domcontentloaded' });
    await menu.waitFor();
    assert.equal(await page.locator('.tcn-top [data-testid="title-credits"]').count(), 0);
    await menu.locator('picture img').evaluate(el => el.decode());
    const title = menu.locator('.tcn-name');
    const name = await title.innerText();
    const prefix = saved ? 'saved-' : '';
    if (phone) {
      assert.equal(await page.locator('canvas[data-engine]').count(), 0);
      for (const [key, w, h] of [['mobile',390,844], ['small',320,568], ['landscape',844,390], ['short',568,320]]) {
        await capture(page, prefix + key, w, h);
      }
      await byId('title-tour-next').tap();
      assert.notEqual(await title.innerText(), name);
      await byId('title-tour-prev').tap();
      assert.equal(await title.innerText(), name);
      await page.setViewportSize({width:390, height:844});
      const sources = byId('title-attribution');
      await sources.locator('summary').tap();
      await sources.locator('.map-source-list').waitFor({ state: 'visible' });
      assert.match(await sources.innerText(), /Maxar/);
      assert(await byId('title-credits').isVisible());
      await sources.locator('summary').tap();
      await sources.locator('.map-source-list').waitFor({ state: 'hidden' });
      if (saved) {
        await byId('title-continue').tap();
        await capture(page, 'continue', 390, 844);
      } else {
        await byId('title-fly-here').tap();
        await capture(page, 'pending', 390, 844);
        await capture(page, 'pending-small', 320, 568);
      }
      await page.getByRole('button', { name: 'Cancel', exact: true }).tap();
      await page.locator('.tcn[data-pass-state="idle"]').waitFor({ timeout: 5000 });
      await byId('title-hide-ui').tap();
      await page.locator('.tcn[data-ui="hidden"]').waitFor({ timeout: 5000 });
      await page.touchscreen.tap(120, 180);
      await page.locator('.tcn[data-ui="shown"]').waitFor({ timeout: 5000 });
    } else {
      await capture(page, prefix + 'desktop', 1440, 900);
      await capture(page, prefix + 'laptop', 1200, 720);
      await page.keyboard.press('ArrowDown');
      assert(await byId('title-explore').evaluate(el => document.activeElement === el));
      await page.keyboard.press('h');
      assert.equal(await menu.getAttribute('data-ui'), 'hidden');
      await page.keyboard.press('h');
      assert.equal(await menu.getAttribute('data-ui'), 'shown');
      if (saved) assert.equal(await byId('title-continue').count(), 1);
    }
  } finally {
    await page.close();
  }
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] });
  try {
    for (const phone of [true, false]) {
      for (const saved of [false, true]) await check(browser, phone, saved);
    }
    assert.deepEqual(errors, []);
    console.log('PASS boarding and cancellation');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
