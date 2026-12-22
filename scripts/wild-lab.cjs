/** WILD EARTH lab: one hardware Chrome page on a built game, driven over HTTP, so a look can be tuned live.
 *
 *   node scripts/wild-lab.cjs --url=http://127.0.0.1:3431 --port=9401 [--flags=NAME,-NAME] [--quality=ultra|high|medium]
 *        [--init=file.js] [--size=1600x900] [--weather=baseline|live|...] [--uncapped]
 *   curl -s http://127.0.0.1:9401/ --data-binary '[{"cmd":"pose","at":"nycown","sun":"noon"},{"cmd":"shot","file":"C:/x.png"}]'
 *
 * Commands: pose {at: name | [lat, lon, altM, headingDeg], sun: name | {el, am} | utcMs, settle}, shot {file, ms}, eval {js},
 * wait {ms}, time {frames}, fly {v} (m/s along the heading, 0 stops), wx {reply} (the /api/weather answer), errors, quit.
 * Between requests the page is paused, so an idle lab costs no GPU. Run it from the root of a worktree.
 */
const { chromium } = require('playwright');
const root = require('node:path').resolve(__dirname, '..');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { pathToFileURL } = require('node:url');
const { register } = require('node:module');
const args = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const POSES = {
  nycbay: [40.697, -74.024, 975, 39], nycown: [40.7205, -74.0225, 975, 39], nyclow: [40.698, -74.020, 305, 32], nycmid: [40.735, -74.012, 305, 60],
  zion: [37.23, -112.96, 1900, 10], rainier: [46.80, -121.90, 2300, 80], smokies: [35.61, -83.48, 1900, 140], alps: [46.5935, 7.9091, 2700, 185],
  napali: [22.175, -159.665, 700, 60], rio: [-22.94, -43.14, 700, 260], cruise: [46.3, 8.4, 9500, 10], fjord: [62.08, 7.03, 900, 100], geiranger: [62.115, 7.10, 1100, 135],
  powell: [40.199, -83.0811, 520, 339], blackforest: [48.05, 8.05, 1000, 160], cruiseocean: [38.0, -124.5, 9500, 80], cruisefarm: [41.0, -98.0, 9500, 80], yosemite: [37.72, -119.66, 2350, 76], tokyo: [35.67, 139.73, 650, 20], sahara: [25.2, 8.6, 1500, 80],
};
const TIMES = { noon: null, morning: [25, 0], golden: [7, 0], sunset: [1, 0], dusk: [-3, 0], night: [-20, 0], dawn: [2, 1], sunrise: [6, 1], early: [14, 1], am: [30, 1], predawn: [-5, 1] };
const [width, height] = String(args.size || '1600x900').split('x').map(Number);
const HIDE = 'body *{visibility:hidden!important}canvas[data-look-canvas]{visibility:visible!important}';
const errors = [];
(async () => {
  register(pathToFileURL(path.join(root, 'scripts/_node-resolve.mjs')).href, pathToFileURL(path.join(root, 'scripts/x.cjs')).href);
  const { computeSun } = await import(pathToFileURL(path.join(root, 'lib/fly/sun-model.js')).href);
  const day = Date.parse((args.date || '2026-09-22') + 'T00:00:00Z');
  const utcFor = ([lat, lon], t) => {
    if (typeof t === 'number') return t;
    const noon = day + (12 - lon / 15) * 3600000;
    const want = typeof t === 'string' ? TIMES[t] : [t.el, t.am ? 1 : 0];
    if (!want) return noon + 2 * 3600000;
    const [el, am] = want, s = am ? -1 : 1;
    let lo = 0, hi = 12 * 3600000;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (Math.asin(computeSun(lon, lat, noon + s * m).sinEl) * 180 / Math.PI > el) lo = m; else hi = m; }
    return Math.round(noon + s * lo);
  };
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-gpu-benchmarking', ...(args.uncapped ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errors.push('pageerror ' + e.message.slice(0, 800)));
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' && /shader|WebGL|GLSL|ReferenceError|TypeError/i.test(t)) errors.push(t.slice(0, 4000)); });
  const init = typeof args.init === 'string' ? fs.readFileSync(args.init, 'utf8') : '';
  await page.addInitScript(({ quality, sun, view, weather }) => {
    Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false });
    window.__flyGovPin = 'hold'; window.__flyVisualsOverride = 'enhanced'; window.__flyTitleBypass = true; window.__flyBoostInfinite = true;
    window.__flySunOverride = sun; if (weather !== 'live') window.__flyWeatherOverride = weather;
    const raf = window.requestAnimationFrame.bind(window); let q = [];
    window.__paused = false;
    window.requestAnimationFrame = cb => { if (window.__paused) { q.push(cb); return -1; } return raf(cb); };
    window.__resume = () => { window.__paused = false; const p = q; q = []; p.forEach(cb => raf(cb)); };
    try {
      localStorage.setItem('fly-map-style-2', 'satellite'); localStorage.setItem('fly-quality-tier', quality); localStorage.setItem('fly-controls-seen', '1');
      localStorage.setItem('fly-sound-on', '0'); localStorage.setItem('fly-visuals', 'enhanced'); localStorage.setItem('fly-f35-view', view);
      localStorage.setItem('fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } }));
    } catch {}
  }, { quality: args.quality || 'ultra', sun: utcFor(POSES.nycown, 'noon'), view: 'outside', weather: args.weather || 'baseline' });
  if (init) await page.addInitScript({ content: init });
  await page.route('**/api/aircraft?**', r => r.fulfill({ json: { ac: [], now: Date.now(), total: 0, source: 'review' } }));
  let wxReply = { found: false };
  await page.route('**/api/weather**', r => r.fulfill({ json: wxReply }));
  const u = new URL(args.url || 'http://127.0.0.1:3431'); u.searchParams.set('graphicsReview', '1'); if (args.flags) u.searchParams.set('flags', args.flags);
  await page.goto(u.href, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => !!window.__fly?.operations && !!window.__flyStore, undefined, { timeout: 180000 });
  await page.evaluate(() => {
    const r = window.__fly, s = window.__flyStore.getState();
    r.operations.phase = 'airborne'; r.operations.profile = null; r.operations.warp(r.flight); s.setHangarOpen(false); s.setPhase('flying');
    const f = r.flight, step = f.step.bind(f);
    f.step = (dt, c) => {
      const h = window.__hold; step(dt, { ...c, turn: 0, pitch: 0, boost: false }); if (!h) return;
      if (h.v) { const k = h.v * dt / Math.max(.05, Math.cos(f.latDeg * Math.PI / 180)); h.x += Math.sin(h.heading) * k; h.z -= Math.cos(h.heading) * k; h.y = Math.max(h.y, (f.groundElev || 0) + (h.agl || 120)); }
      f.pos.set(h.x, h.y, h.z); f.heading = h.heading; f.bank = 0; f.pitch = 0.0; f.agl = f.pos.y - f.groundElev;
      if (f.view?.pos) f.view.pos.copy(f.pos);
      f.dynamics?.reset?.();
    };
    let scene = r.engine.object; while (scene.parent) scene = scene.parent;
    window.__scene = scene; window.__gl = scene.__r3f.root.getState().gl;
    window.__gl.domElement.setAttribute('data-look-canvas', '');
  });
  let last = null;
  const settled = () => page.waitForFunction(() => {
    const r = window.__fly; if (!r || r.worldLoading || !r.terraStats?.sharp) return false;
    for (const k of ['satBuildings', 'satSkyline', 'satRoads', 'satVeg']) { const s = r[k]?.stats; if (s && ['queued', 'building', 'sampling', 'draping', 'births', 'dying'].some(f => Number(s[f] || 0) !== 0)) return false; }
    return true;
  }, undefined, { timeout: Number(args.world || 45000), polling: 400 }).then(() => true, () => false);
  const cmds = {
    async pose({ at, sun = 'noon', settle = 3000 }) {
      const p = Array.isArray(at) ? at : POSES[at], key = JSON.stringify(p), utc = utcFor(p, sun);
      await page.evaluate(() => window.__resume());
      let ok = true;
      if (last !== key) {
        await page.evaluate(({ p, sun }) => {
          const r = window.__fly; window.__hold = null; window.__flySunOverride = sun;
          r.warpToGeo(p[0], p[1], { altM: p[2], headingRad: p[3] * Math.PI / 180, name: null }); r.autopilot?.disengage?.();
          const f = r.flight; window.__hold = { x: f.pos.x, y: p[2], z: f.pos.z, heading: p[3] * Math.PI / 180, v: 0 }; r.chaseCam?.snap?.();
        }, { p, sun: utc });
        await page.waitForTimeout(2500); ok = await settled(); last = key;
      } else await page.evaluate(v => { window.__flySunOverride = v; }, utc);
      await page.waitForTimeout(settle);
      return { ok, utc };
    },
    async eval({ js }) { return page.evaluate(js); },
    async wait({ ms }) { await page.evaluate(() => window.__resume()); await page.waitForTimeout(ms); return 1; },
    async shot({ file, ms = 0 }) { await page.evaluate(() => window.__resume()); if (ms) await page.waitForTimeout(ms); fs.mkdirSync(path.dirname(file), { recursive: true }); await page.screenshot({ path: file, style: HIDE, timeout: 60000 }); return file; },
    async fly({ v = 0 }) { await page.evaluate(v => { window.__resume(); if (window.__hold) window.__hold.v = v; }, v); if (v) last = null; return 1; },
    async wx({ reply }) { wxReply = reply; return 1; },
    async time({ frames = 200 }) {
      await page.evaluate(() => window.__resume());
      return page.evaluate(async n => { const t = []; let l = performance.now(); await new Promise(res => { let i = 0; const f = now => { t.push(now - l); l = now; if (++i < n) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); }); t.shift(); t.sort((a, b) => a - b); return { med: +t[t.length >> 1].toFixed(2), p95: +t[Math.floor(t.length * .95)].toFixed(2) }; }, frames);
    },
    async errors() { return errors; },
    async quit() { setTimeout(async () => { await browser.close(); process.exit(0); }, 50); return 1; },
  };
  let chain = Promise.resolve();
  http.createServer((q, s) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { chain = chain.then(async () => {
    let out; try { let list = JSON.parse(b); const many = Array.isArray(list); if (!many) list = [list]; out = []; for (const c of list) out.push(await cmds[c.cmd](c)); if (!many) out = out[0]; await page.evaluate(() => { window.__paused = true; }).catch(() => {}); } catch (e) { out = { error: String(e.message || e).slice(0, 2000) }; }
    s.setHeader('content-type', 'application/json'); s.end(JSON.stringify(out ?? null)); }); }); }).listen(Number(args.port || 9401), '127.0.0.1', () => console.log('LAB READY'));
})().catch(e => { console.error('LAB FAIL', e); process.exit(1); });
