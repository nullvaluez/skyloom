// Hangar portraits of every aircraft in one page, then cockpit and outside views of each in flight.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const a = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; })); const out = path.resolve(a.out); fs.mkdirSync(out, { recursive: true });
const ids = (a.ids || 'fighter,military,warbird-jet,warbird-prop,prop,glider,bizjet,airliner,cargo,flying-wing,f35,c17,concorde').split(','); const [width, height] = String(a.size || '2560x1440').split('x').map(Number);
(async () => {
  await require('./slot.cjs').take('gpu');
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-gpu-benchmarking'] });
  const open = async (id, view, q) => { const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 1 }), p = await c.newPage(); p.on('pageerror', e => console.log(id, 'ERR', e.message.slice(0, 160)));
    await p.addInitScript(({ id, view }) => { Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false }); try { for (const [k, v] of [['fly-sound-on', '0'], ['fly-quality-tier', 'ultra'], ['fly-aircraft', id], ['fly-f35-view', view], ['fly-controls-seen', '1'], ['fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } })]]) localStorage.setItem(k, v); } catch {} window.__flyWeatherOverride = 'baseline'; }, { id, view });
    await p.goto(`${a.url}/?graphicsReview=1${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 }); return { c, p }; };
  if (!a.skiphangar) { const { c, p } = await open('fighter', 'outside', ''); await p.waitForFunction(() => ['true', '1'].includes(document.querySelector('[data-testid="title-screen"]')?.getAttribute('data-ready')), undefined, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(3000); await p.locator('[data-testid="title-explore"]').first().click().catch(() => {}); await p.waitForTimeout(6000);
    for (const id of ids) { await p.locator(`[data-testid="hangar-pick-${id}"]`).first().click({ timeout: 8000 }).catch(() => console.log('no pick', id)); await p.waitForTimeout(4500); await p.screenshot({ path: path.join(out, `hangar-${id}.png`) }); console.log('hangar', id); } await c.close(); }
  const sun = Date.parse('2026-09-22T20:30:00Z');
  for (const id of ids) for (const view of (a.views || 'cockpit,outside').split(',')) { try {
    const { c, p } = await open(id, view, `&at=40.70,-74.03,2200&aircraft=${id}&sunUtc=2026-09-22T20:30:00Z&weather=baseline`);
    await p.waitForFunction(() => { const s = window.__flyStore?.getState(), r = window.__fly; return s && s.phase === 'flying' && !s.hangarOpen && s.screen !== 'title' && r && !r.worldLoading; }, undefined, { timeout: 90000 }).catch(() => console.log(id, view, 'not flying'));
    await p.evaluate(v => window.__flyStore.getState().selectF35View?.(v === 'cockpit'), view).catch(() => {}); await p.waitForTimeout(6000);
    await p.screenshot({ path: path.join(out, `${view}-${id}.png`) });
    if (view === 'outside') { await p.keyboard.press('p'); await p.waitForTimeout(1500); await p.mouse.move(width / 2, height / 2); await p.mouse.down(); await p.mouse.move(width / 2 + 620, height / 2 + 60, { steps: 12 }); await p.mouse.up(); for (let i = 0; i < 8; i++) await p.mouse.wheel(0, -240); await p.waitForTimeout(2500); await p.screenshot({ path: path.join(out, `photo-${id}.png`) }); }
    console.log(view, id); await c.close(); } catch (e) { console.log(id, view, 'FAIL', e.message.slice(0, 120)); } }
  await b.close(); console.log('DONE');
})();
