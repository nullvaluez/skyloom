// Walks the real player path (title -> hangar -> flight -> menus) on a production build and photographs every screen.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const a = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const out = path.resolve(a.out); fs.mkdirSync(out, { recursive: true });
const [width, height] = String(a.size || '2560x1440').split('x').map(Number);
const log = []; const note = (...x) => { const s = x.join(' '); log.push(s); console.log(s); };
(async () => {
  await require('./slot.cjs').take('gpu');
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-gpu-benchmarking'] });
  const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  p.on('pageerror', e => note('PAGEERROR', e.message.slice(0, 200)));
  await p.addInitScript(({ returning, aircraft }) => {
    Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false });
    try { localStorage.setItem('fly-sound-on', '0'); localStorage.setItem('fly-quality-tier', 'ultra');
      if (aircraft) localStorage.setItem('fly-aircraft', aircraft);
      if (returning) { localStorage.setItem('fly-controls-seen', '1'); localStorage.setItem('fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } })); } } catch {}
  }, { returning: a.fresh ? 0 : 1, aircraft: typeof a.aircraft === 'string' ? a.aircraft : '' });
  const t0 = Date.now(); let n = 0;
  const shot = async name => { const f = String(n++).padStart(2, '0') + '-' + name + '.png'; await p.screenshot({ path: path.join(out, f), timeout: 60000 }).catch(e => note('shot failed', name, e.message.slice(0, 80))); note(((Date.now() - t0) / 1000).toFixed(1) + 's', f); };
  await p.goto(a.url + '/?graphicsReview=1' + (a.q ? '&' + a.q : ''), { waitUntil: 'domcontentloaded', timeout: 120000 });
  if (!a.q) {
    await p.waitForTimeout(700); await shot('boot-early'); await p.waitForTimeout(2500); await shot('boot-later');
    await p.waitForFunction(() => { const v = document.querySelector('[data-testid="title-screen"]')?.getAttribute('data-ready'); return v === 'true' || v === '1'; }, undefined, { timeout: 120000 }).catch(() => note('title never ready'));
    await p.waitForTimeout(5000); await shot('title');
    const ids = await p.evaluate(() => [...document.querySelectorAll('[data-testid^="title"]')].map(e => e.dataset.testid)); note('title ids', ids.join(' '));
    for (const id of (a.titleclicks ? String(a.titleclicks).split(',') : [])) { await p.locator(`[data-testid="${id}"]`).first().click({ timeout: 8000 }).catch(e => note('no', id)); await p.waitForTimeout(2500); await shot('title-' + id); await p.keyboard.press('Escape'); await p.waitForTimeout(900); }
    await p.locator('[data-testid="title-explore"]').first().click({ timeout: 10000 }).catch(e => note('no title-explore')); await p.waitForTimeout(1200); await shot('hangar-early'); await p.waitForTimeout(6000); await shot('hangar');
    const h = await p.evaluate(() => [...document.querySelectorAll('[data-testid^="hangar"],[data-testid^="scenic"]')].map(e => e.dataset.testid)); note('hangar ids', h.join(' '));
    for (const id of (a.hangarclicks ? String(a.hangarclicks).split(',') : [])) { await p.locator(`[data-testid="${id}"]`).first().click({ timeout: 8000 }).catch(e => note('no', id)); await p.waitForTimeout(3500); await shot('hangar-' + id); }
    await p.locator('[data-testid="hangar-fly"]').first().click({ timeout: 15000 }).catch(e => note('no hangar-fly')); await p.waitForTimeout(700); await shot('launch-a'); await p.waitForTimeout(1500); await shot('launch-b');
  }
  await p.waitForFunction(() => { const s = window.__flyStore?.getState(), r = window.__fly; return s && s.phase === 'flying' && !s.hangarOpen && s.screen !== 'title' && r && !r.worldLoading; }, undefined, { timeout: 120000 }).catch(() => note('never flying'));
  await p.waitForTimeout(6000); await shot('flight-hud'); await p.waitForTimeout(5000); await shot('flight-hud-2');
  const steps = String(a.steps || 'cockpit,inspect,atlas,logbook,photo,pause').split(',');
  for (const s of steps) {
    if (s === 'cockpit') { await p.keyboard.press('c').catch(() => {}); await p.waitForTimeout(3500); await shot('key-c'); await p.evaluate(() => { const st = window.__flyStore.getState(); st.selectF35View?.(true); }).catch(() => {}); await p.waitForTimeout(4000); await shot('cockpit'); await p.evaluate(() => window.__flyStore.getState().selectF35View?.(false)).catch(() => {}); await p.waitForTimeout(1500); }
    if (s === 'atlas') { await p.keyboard.press('m'); await p.waitForTimeout(2500); await shot('atlas'); await p.keyboard.press('Escape'); await p.waitForTimeout(800); }
    if (s === 'logbook') { await p.keyboard.press('l'); await p.waitForTimeout(1800); await shot('logbook'); await p.keyboard.press('Escape'); await p.waitForTimeout(800); }
    if (s === 'photo') { await p.keyboard.press('p'); await p.waitForTimeout(2500); await shot('photo'); await p.keyboard.press('Escape'); await p.waitForTimeout(800); }
    if (s === 'pause') { await p.keyboard.press('Escape'); await p.waitForTimeout(1800); await shot('pause'); }
    if (s === 'nearby') { await p.keyboard.press('n'); await p.waitForTimeout(2000); await shot('nearby'); await p.keyboard.press('Escape'); await p.waitForTimeout(800); }
    if (s === 'inspect') { const ok = await p.evaluate(() => { const r = window.__fly, t = r.traffic?.tracks ? [...r.traffic.tracks.values()] : []; const x = t.find(q => q.hex) || null; if (x) window.__flyStore.getState().setInspectHex(x.hex); return t.length; }).catch(() => -1); note('tracks', ok); await p.waitForTimeout(3500); await shot('inspect'); await p.keyboard.press('Escape'); await p.waitForTimeout(800); }
  }
  note('state', JSON.stringify(await p.evaluate(() => { const s = window.__flyStore.getState(); return { screen: s.screen, phase: s.phase, q: s.qualityPreset, tier: s.qualityTier, aircraft: s.aircraftId }; }).catch(() => null)));
  fs.writeFileSync(path.join(out, 'log.txt'), log.join('\n')); await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
