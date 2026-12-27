// Playwright drives the program as it drives the page: open, follow a link, read, take a picture, close.
//   GAME_DIR=<checkout with a production build> node drive.cjs <path of electron> [lat,lon] [seconds] [picture.png]     (Linux without a card: LOOK=soft, under xvfb-run)
const { _electron } = require('playwright'), path = require('node:path');
const [binary, at, seconds = '20', picture = 'program.png'] = process.argv.slice(2), T0 = Date.now(), say = (...x) => console.log(`${((Date.now() - T0) / 1000).toFixed(1)} s`, ...x);
(async () => {
  const args = [...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), path.join(__dirname, 'main.mjs')], app = await _electron.launch({ executablePath: binary, args, env: process.env, timeout: 30000 });
  const page = await app.firstWindow(); await page.waitForLoadState('load'); say('open', page.url(), await page.title());
  if (at) { await page.goto(`skyloom://game/?at=${at}`); say('link', page.url()); }
  await page.waitForTimeout(+seconds * 1000);
  say(await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 200)));
  await page.screenshot({ path: picture, timeout: 60000 }).then(() => say('picture', picture), (e) => say('no picture:', e.message.split('\n')[0]));
  await app.close(); say('closed');
})().catch((e) => { console.error(e.message.slice(0, 400)); process.exit(1); });
