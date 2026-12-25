/**
 * PACE: opens the running game at a pose and hands back a page one can fly and measure.
 * Several pages share one browser and take turns (pause/resume), so clocks, heat and the
 * load of other builders fall on all of them alike. Used by pace.cjs.
 */
const { chromium } = require('playwright'), path = require('node:path'), { execSync } = require('node:child_process');
const { pathToFileURL } = require('node:url'), { register } = require('node:module');

// lat, lon, altitude MSL (m), heading (deg), speed (m/s)
const POSES = {
  nycown: [40.690, -74.0305, 975, 39, 180], nyclow: [40.698, -74.020, 305, 32, 140], midtown: [40.7441, -73.9866, 330, 26, 120],
  paris: [48.853, 2.286, 420, 57, 160], tokyo: [35.67, 139.73, 650, 20, 180], rio: [-22.94, -43.14, 700, 260, 220], suburb: [40.0119, -82.8946, 420, 68, 180],
  yosemite: [37.72, -119.66, 2350, 76, 220], alps: [46.5935, 7.9091, 2700, 185, 220], powelllow: [40.165, -83.08, 340, 20, 160], ocean: [38.0, -124.5, 120, 80, 200], cruise: [46.3, 8.4, 9500, 10, 250],
};
const TIMES = { noon: null, golden: 7, night: -20, forenoon: 30 };

async function sunFor([lat, lon], time, date = '2026-09-22') {
  register('../_node-resolve.mjs', pathToFileURL(__filename));
  const { computeSun } = await import('../../lib/fly/sun-model.js');
  const noon = Date.parse(`${date}T00:00:00Z`) + (12 - lon / 15) * 3600000;
  if (TIMES[time] == null) return noon + 2 * 3600000;
  const side = time === 'forenoon' ? -1 : 1;
  let lo = 0, hi = 12 * 3600000;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (Math.asin(computeSun(lon, lat, noon + side * m).sinEl) * 180 / Math.PI > TIMES[time]) lo = m; else hi = m; }
  return Math.round(noon + side * lo);
}

/** Windows moves a hidden browser between fast and slow cores; the browser inherits this mask. */
function fastCores(mask = '0xFFFF') {
  if (process.platform === 'win32' && mask !== '0') execSync(`powershell -NoProfile -Command "(Get-Process -Id ${process.pid}).ProcessorAffinity = [IntPtr]${mask}"`);
}

const launch = (extra = []) => chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-gpu-benchmarking', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--js-flags=--expose-gc', ...extra] });

/** Runs in the page before the game: a settled player, the pinned sun, and the turn gate round requestAnimationFrame. */
function before({ quality, sun, wx, title }) {
  Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false });
  Object.assign(window, { __flyGovPin: 'hold', __flyVisualsOverride: 'enhanced', __flyBoostInfinite: true, __flySunOverride: sun, __flyBoot0: performance.now() });
  if (!title) window.__flyTitleBypass = true;
  if (!wx) window.__flyWeatherOverride = 'baseline';
  try { for (const [k, v] of [['fly-map-style-2', 'satellite'], ['fly-quality-tier', quality], ['fly-controls-seen', '1'], ['fly-sound-on', '0'], ['fly-visuals', 'enhanced'], ['fly-f35-view', 'outside'], ['fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } })]]) localStorage.setItem(k, v); } catch { /* private mode */ }
  const raf = window.requestAnimationFrame.bind(window), held = [];
  const M = window.__m = { turn: true, on: false, js: [], at: [], last: 0 };
  window.requestAnimationFrame = (cb) => {
    if (!M.turn) { held.push(cb); return -1; }
    return raf((now) => {
      if (!M.turn) { held.push(cb); return; }
      if (!M.on) { cb(now); return; }
      const t = performance.now(); cb(now); const js = performance.now() - t;
      if (js > 0.8) { M.js.push(js); M.at.push(t); } // the game's own loop, not the small ones beside it
    });
  };
  window.__pause = () => { M.turn = false; };
  window.__resume = () => { M.turn = true; for (const cb of held.splice(0)) window.requestAnimationFrame(cb); };
}

/** Runs in the page once the game stands: in the air at the pose, held on a straight line of speed __hold.v or flown freely. */
function fly(p) {
  const r = window.__fly, s = window.__flyStore.getState(), f = r.flight;
  r.operations.phase = 'airborne'; r.operations.profile = null; r.operations.warp(f); s.setHangarOpen(false); s.setPhase('flying');
  if (!f.__paceStep) {
    const step = f.__paceStep = f.step.bind(f);
    f.step = (dt, c, floor) => {
      const h = window.__hold;
      if (!h) return step(dt, c, floor);
      if (h.free) return step(dt, { ...c, turn: h.turn || 0, pitch: h.pitch || 0, boost: !!h.boost }, floor);
      step(dt, { ...c, turn: 0, pitch: 0, boost: false }, floor);
      if (h.v) { const k = h.v * dt / Math.max(0.05, Math.cos(f.latDeg * Math.PI / 180)); h.x += Math.sin(h.heading) * k; h.z -= Math.cos(h.heading) * k; h.y = Math.max(h.y, (f.groundElev || 0) + 90); }
      f.pos.set(h.x, h.y, h.z); f.heading = h.heading; f.bank = 0; f.pitch = 0; f.agl = f.pos.y - f.groundElev; if (f.view?.pos) f.view.pos.copy(f.pos); f.dynamics?.reset?.();
    };
  }
  window.__hold = null;
  r.warpToGeo(p[0], p[1], { altM: p[2], headingRad: p[3] * Math.PI / 180, name: null }); r.autopilot?.disengage?.();
  window.__hold = { x: f.pos.x, y: p[2], z: f.pos.z, heading: p[3] * Math.PI / 180, v: 0 }; r.chaseCam?.snap?.();
  let scene = r.engine.object; while (scene.parent) scene = scene.parent;
  window.__scene = scene; window.__gl = scene.__r3f.root.getState().gl;
}
const settled = () => {
  const r = window.__fly;
  if (!r || r.worldLoading || !r.terraStats?.sharp) return false;
  for (const k of ['satBuildings', 'satSkyline', 'satRoads', 'satVeg']) { const s = r[k]?.stats; if (s && ['queued', 'building', 'births', 'dying'].some((f) => Number(s[f] || 0) !== 0)) return false; }
  return true;
};

/**
 * One page of the game. opts: url or port, flags, pose, time, size [w,h], quality, traffic ('live' | recorded list | null),
 * settle ms, review, init (script text run before the game), date, title (stay on the title screen). Returns { page, cdp, ok, bootMs, errors, pause, resume }.
 */
async function open(browser, opts) {
  const [width, height] = opts.size ?? [1600, 900], pose = Array.isArray(opts.pose) ? opts.pose : POSES[opts.pose ?? 'nycown'];
  const ctx = opts.context ?? await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && /shader|WebGL|GLSL|ReferenceError|TypeError|Error:/i.test(t)) errors.push(t.slice(0, 600)); });
  await page.addInitScript(before, { quality: opts.quality || 'ultra', sun: await sunFor(pose, opts.time || 'noon', opts.date), wx: !!opts.wx, title: !!opts.title });
  if (opts.init) await page.addInitScript({ content: opts.init });
  if (opts.traffic !== 'live') await page.route('**/api/aircraft?**', (r) => r.fulfill({ json: { ac: opts.traffic ?? [], now: Date.now(), total: opts.traffic?.length ?? 0, source: 'review' } }));
  await page.route('**/api/weather**', (r) => r.fulfill({ json: opts.wx || { found: false } }));
  const u = new URL(opts.url || `http://127.0.0.1:${opts.port || 3509}`);
  if (opts.review !== false) u.searchParams.set('graphicsReview', '1');
  if (opts.flags) u.searchParams.set('flags', opts.flags);
  const t0 = Date.now();
  await page.goto(u.href, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => !!window.__fly?.operations && !!window.__flyStore && !!window.__fly.engine?.object, undefined, { timeout: 240000 });
  if (opts.title) { await page.waitForFunction(() => window.__flyBoot?.pct === 100, undefined, { timeout: 240000 }); return { page, ok: true, bootMs: Date.now() - t0, errors }; }
  await page.evaluate(fly, pose);
  await page.waitForTimeout(2500);
  const ok = await page.waitForFunction(settled, undefined, { timeout: opts.world ?? 60000, polling: 400 }).then(() => true, () => false);
  const bootMs = Date.now() - t0;
  await page.waitForTimeout(opts.settle ?? 5000);
  const cdp = await ctx.newCDPSession(page);
  // Task time in CPU ticks of the main thread: what others do on this PC does not count into it.
  await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
  return { page, cdp, ok, bootMs, errors, speed: pose[4], pause: () => page.evaluate(() => window.__pause()), resume: () => page.evaluate(() => window.__resume()) };
}

const metrics = async (cdp) => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));

module.exports = { POSES, sunFor, open, launch, fastCores, metrics, settled, fly, root: path.resolve(__dirname, '../..') };
