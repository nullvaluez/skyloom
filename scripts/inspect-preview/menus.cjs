// Exercise the default UI on the player origin, without debug flags.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const origin = process.argv[2] || 'http://127.0.0.1:3256';

async function run() {
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist']});
  try {
    for(const touch of [true,false]) {
      const view = touch ? 'phone' : 'desktop';
      const page = await browser.newPage({
        viewport:touch?{width:390,height:844}:{width:1440,height:900},
        isMobile:touch, hasTouch:touch, deviceScaleFactor:touch?2:1,
      });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      const shot = async name => {
        await page.waitForTimeout(800);
        await page.screenshot({path:path.resolve('.graphics-review/inspect/menus',view+'-'+name+'.png')});
      };
      const press = async id => {
        const button = page.getByTestId(id);
        if (touch) await button.tap({timeout:10000});
        else await button.click({timeout:10000});
      };
      const back = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(600); };
      await page.goto(origin,{waitUntil:'domcontentloaded'});
      await page.locator('[data-flight-ui] [data-testid="title-screen"][data-ready="true"]').waitFor({timeout:180000});
      await shot('title');
      assert.equal(await page.locator('.tcn-row-no svg').count(),await page.locator('.tcn-row').count());
      await press('title-logbook');
      await page.getByTestId('logbook-close').waitFor();
      await shot('journal');
      const tabs = await page.locator('[data-testid="logbook"] > div > div:first-child button[aria-pressed]').evaluateAll(buttons =>
        buttons.map(button => {
          const r = button.getBoundingClientRect();
          return r.left>=0 && r.right<=innerWidth && button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }));
      assert.ok(tabs.length>=6 && tabs.every(Boolean),'Every journal tab must be reachable');
      await press('logbook-close');
      await press('watch-airport');
      await page.getByTestId('airport-browser').waitFor();
      await shot('airport');
      await back();
      await press('title-settings');
      await shot('settings');
      await back();
      await press('title-adventures');
      await page.locator('.journey-route').first().waitFor();
      await shot('journeys');
      await back();
      if (touch) {
        await page.setViewportSize({width:844,height:390});
        await shot('landscape');
      }
      await press('title-explore');
      await page.getByTestId('hangar-customize').waitFor();
      await shot('hangar');
      await press('hangar-customize');
      await shot('liveries');
      assert.deepEqual(errors,[]);
      console.log('PASS',view,'title, journal, airports, settings, journeys, hangar, liveries');
      await page.close();
    }
  } finally { await browser.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1});
