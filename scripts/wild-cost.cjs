/** WILD EARTH frame cost: two or more looks open in one browser, taking turns, so clocks, heat and streaming fall on all alike.
 *
 *   node scripts/wild-cost.cjs --port=3432 [--arms=today,new] [--pose=valley] [--time=forenoon] [--wx=wet|base] [--quality=ultra]
 *        [--rounds=6] [--fly=0|only] (parked only, flight only) [--prof] (a CPU profile of each arm) [--out=dir] [--cores=0xFFFF] [--yield=3431]
 *
 * An arm may name its own port, to compare two builds: --arms=new@3432,new@3433. A name that is no look is a flag list.
 * The last line of each pair is the difference to the first arm round by round, with its standard error: trust that one.
 * Prints JavaScript ms, the frame interval with vsync off, and the GPU ms of each full-screen pass (a timer query round that
 * draw alone), parked and in flight. The game is limited by its main thread, and Windows moves a hidden browser between fast
 * and slow cores: --cores is the affinity mask of the fast ones (0xFFFF on an i9-14900KF). One page load after another, unpinned,
 * once read 4 to 7 ms where there were 0.2. Stops with exit 9 when anyone connects to the --yield port.
 */
const { chromium } = require('playwright'), fs = require('node:fs'), path = require('node:path'), { execSync } = require('node:child_process');
const { pathToFileURL } = require('node:url'), { register } = require('node:module');
const args = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const POSES = { valley: [35.585, -83.454, 1900, 140, 200], nycown: [40.7205, -74.0225, 975, 39, 180], nyclow: [40.698, -74.020, 305, 32, 120], rainier: [46.80, -121.90, 2300, 80, 220], smokies: [35.61, -83.48, 1900, 140, 220], harlem: [40.83, -73.945, 305, 200, 120], alps: [46.5935, 7.9091, 2700, 185, 220] };
const FLAGS = { today: '', new: 'WILD_MOOD,WILD_MIST,WILD_CITY', mist: 'WILD_MIST', mood: 'WILD_MOOD', city: 'WILD_CITY', moodmist: 'WILD_MOOD,WILD_MIST' };
const WX = { wet: { found: true, cloudCoverPct: 45, visM: 24000, windMps: 1.5, windDirDeg: 200, precip: 'none', tempC: 11, humidityPct: 92, wetMm: 6 }, base: null };
const TIMES = { noon: null, golden: 7, sunrise: 6, forenoon: 30 }, AM = new Set(['sunrise', 'forenoon']);
const p = POSES[args.pose || 'valley'], time = args.time || 'forenoon', wx = WX[args.wx || 'wet'], arms = String(args.arms || 'today,new').split(','), rounds = Number(args.rounds || 6), out = path.resolve(args.out || '.graphics-review/cost');
fs.mkdirSync(out, { recursive: true });
if (process.platform === 'win32' && args.cores !== '0') execSync(`powershell -NoProfile -Command "(Get-Process -Id ${process.pid}).ProcessorAffinity = [IntPtr]${args.cores || '0xFFFF'}"`); // the browser inherits it
const busy = () => { try { return !!args.yield && new RegExp(`127\\.0\\.0\\.1:${args.yield}\\s+\\S+\\s+ESTABLISHED`).test(execSync('netstat -ano -p tcp', { encoding: 'utf8' })); } catch { return false; } };
if (busy()) { console.log(`port ${args.yield} is in use, not started`); process.exit(9); }
(async () => {
  register('./_node-resolve.mjs', pathToFileURL(__filename));
  const { computeSun } = await import('../lib/fly/sun-model.js');
  const noon = Date.parse('2026-09-22T00:00:00Z') + (12 - p[1] / 15) * 3600000; let sun = noon + 2 * 3600000;
  if (TIMES[time] != null) { const side = AM.has(time) ? -1 : 1; let lo = 0, hi = 12 * 3600000; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (Math.asin(computeSun(p[1], p[0], noon + side * m).sinEl) * 180 / Math.PI > TIMES[time]) lo = m; else hi = m; } sun = Math.round(noon + side * lo); }
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-gpu-benchmarking', '--enable-webgl-developer-extensions', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const guard = setInterval(() => { if (busy()) { console.log(`port ${args.yield} is in use, stopped`); browser.close().finally(() => process.exit(9)); } }, 3000);
  const boot = async arm => {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 }), page = await ctx.newPage(); page.errors = [];
    page.on('pageerror', e => page.errors.push(e.message.slice(0, 200)));
    await page.addInitScript(({ quality, sun, live }) => {
      Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false });
      window.__flyGovPin = 'hold'; window.__flyVisualsOverride = 'enhanced'; window.__flyTitleBypass = true; window.__flyBoostInfinite = true; window.__flySunOverride = sun; if (!live) window.__flyWeatherOverride = 'baseline';
      try { for (const [k, v] of [['fly-map-style-2', 'satellite'], ['fly-quality-tier', quality], ['fly-controls-seen', '1'], ['fly-sound-on', '0'], ['fly-visuals', 'enhanced'], ['fly-f35-view', 'outside'], ['fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } })]]) localStorage.setItem(k, v); } catch {}
      // The turn gate: a page whose turn it is not holds its animation callbacks.
      const raf = window.requestAnimationFrame.bind(window), held = []; window.__turn = true;
      const M = window.__m = { on: false, js: [], gpu: {}, iv: [], last: 0 };
      window.requestAnimationFrame = cb => { if (!window.__turn) { held.push(cb); return -1; } return raf(now => { if (!window.__turn) { held.push(cb); return; } window.__frame(cb, now); }); };
      window.__frame = (cb, now) => cb(now); window.__resume = () => { window.__turn = true; M.last = 0; held.splice(0).forEach(cb => window.requestAnimationFrame(cb)); }; window.__pause = () => { window.__turn = false; };
    }, { quality: args.quality || 'ultra', sun, live: !!wx });
    await page.route('**/api/aircraft?**', r => r.fulfill({ json: { ac: [], now: Date.now(), total: 0, source: 'review' } }));
    await page.route('**/api/weather**', r => r.fulfill({ json: wx || { found: false } }));
    const [look, at] = arm.split('@'), u = new URL(`http://127.0.0.1:${at || args.port || 3432}/?graphicsReview=1`), flags = FLAGS[look] ?? look; if (flags) u.searchParams.set('flags', flags);
    await page.goto(u.href, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => !!window.__fly?.operations && !!window.__flyStore && !!window.__fly.engine?.object, undefined, { timeout: 120000 });
    await page.evaluate((p) => {
      const r = window.__fly, s = window.__flyStore.getState(); r.operations.phase = 'airborne'; r.operations.profile = null; r.operations.warp(r.flight); s.setHangarOpen(false); s.setPhase('flying');
      const f = r.flight, step = f.step.bind(f);
      f.step = (dt, c) => { const h = window.__hold; step(dt, { ...c, turn: 0, pitch: 0, boost: false }); if (!h) return;
        if (h.v) { const k = h.v * dt / Math.max(.05, Math.cos(f.latDeg * Math.PI / 180)); h.x += Math.sin(h.heading) * k; h.z -= Math.cos(h.heading) * k; h.y = Math.max(h.y, (f.groundElev || 0) + 120); }
        f.pos.set(h.x, h.y, h.z); f.heading = h.heading; f.bank = 0; f.pitch = 0; f.agl = f.pos.y - f.groundElev; if (f.view?.pos) f.view.pos.copy(f.pos); f.dynamics?.reset?.(); };
      window.__hold = null; r.warpToGeo(p[0], p[1], { altM: p[2], headingRad: p[3] * Math.PI / 180, name: null }); r.autopilot?.disengage?.(); window.__hold = { x: f.pos.x, y: p[2], z: f.pos.z, heading: p[3] * Math.PI / 180, v: 0 }; r.chaseCam?.snap?.();
      let scene = r.engine.object; while (scene.parent) scene = scene.parent;
      const R = scene.__r3f.root.getState().gl, gl = R.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), M = window.__m, pending = []; window.__gl = R;
      // Full-screen passes: a program whose name says effect, shader pass or sampling. One of them is timed per frame, in turn.
      const name = q => { const n = R.info.programs.find(x => x.program === q); return n ? n.name || n.type || '' : ''; }, full = /^(EffectMaterial|ShaderMaterial|N8|.*aerial)/i; let cur = null, seen = [], want = 0, order = 0, cache = new Map();
      const use = gl.useProgram.bind(gl); gl.useProgram = q => { cur = q; use(q); };
      for (const k of ['drawArrays', 'drawElements']) { const o = gl[k].bind(gl); gl[k] = (...a) => {
        if (!M.on) return o(...a); let n = cache.get(cur); if (n === undefined) cache.set(cur, n = name(cur)); if (!full.test(n)) return o(...a);
        const i = order++, key = n + '@' + i; if (i !== want || pending.length > 10) return o(...a);
        const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); o(...a); gl.endQuery(ext.TIME_ELAPSED_EXT); pending.push([q, key]); }; }
      window.__frame = (cb, now) => {
        if (!M.on) return cb(now); order = 0; const t = performance.now(); cb(now); const js = performance.now() - t; if (js > 1) { M.js.push(js); if (M.last) M.iv.push(now - M.last); M.last = now; if (order) want = (want + 1) % order; }
        while (pending.length && gl.getQueryParameter(pending[0][0], gl.QUERY_RESULT_AVAILABLE)) { const [q0, k0] = pending.shift(), ns = gl.getQueryParameter(q0, gl.QUERY_RESULT); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) (M.gpu[k0] ??= []).push(ns / 1e6); gl.deleteQuery(q0); }
      };
    }, p);
    await page.waitForTimeout(2500);
    const ok = await page.waitForFunction(() => { const r = window.__fly; if (!r || r.worldLoading || !r.terraStats?.sharp) return false; for (const k of ['satBuildings', 'satSkyline', 'satRoads', 'satVeg']) { const s = r[k]?.stats; if (s && ['queued', 'building', 'births', 'dying'].some(f => Number(s[f] || 0) !== 0)) return false; } return true; }, undefined, { timeout: Number(args.world || 30000), polling: 400 }).then(() => true, () => false);
    await page.waitForTimeout(Number(args.settle || 6000));
    return { arm, page, ok };
  };
  const t0 = Date.now(), P = await Promise.all(arms.map(async a => { const x = await boot(a); await x.page.evaluate(() => window.__pause()); return x; }));
  const med = (a, q = .5) => { const s = a.slice().sort((x, y) => x - y); return s.length ? +s[Math.floor((s.length - 1) * q)].toFixed(2) : null; };
  const turns = async (v, ms) => {
    const acc = P.map(() => ({ js: [], frame: [], gpu: {}, perRound: [], perFrame: [] }));
    for (let r = 0; r < rounds; r++) for (let j = 0; j < P.length; j++) {
      const i = r % 2 ? P.length - 1 - j : j, { page } = P[i];
      const m = await page.evaluate(async ({ v, ms }) => { const M = window.__m; window.__resume(); await new Promise(r => setTimeout(r, 250)); M.js = []; M.iv = []; M.gpu = {}; M.last = 0; window.__hold.v = v; M.on = true; await new Promise(r => setTimeout(r, ms)); M.on = false; window.__hold.v = 0; window.__pause(); return { js: M.js, iv: M.iv, gpu: M.gpu }; }, { v, ms });
      const A = acc[i]; A.js.push(...m.js); A.frame.push(...m.iv); A.perRound.push(med(m.js)); A.perFrame.push(med(m.iv)); for (const [k, x] of Object.entries(m.gpu)) (A.gpu[k] ??= []).push(...x);
    }
    return acc.map(A => ({ js: med(A.js), js90: med(A.js, .9), frame: med(A.frame), rounds: A.perRound, frames: A.perFrame, gpu: Object.fromEntries(Object.entries(A.gpu).map(([k, x]) => [k, med(x)])), n: A.js.length }));
  };
  const parked = args.fly === 'only' ? null : await turns(0, 1400), flown = args.fly === '0' ? null : await turns(p[4], 1600);
  if (args.prof) for (const { arm, page } of P) { // each parked for 4 s, sampled every 0.1 ms
    const cdp = await page.context().newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 100 });
    await page.evaluate(() => { window.__m.js = []; window.__m.on = true; window.__resume(); }); await page.waitForTimeout(300); await cdp.send('Profiler.start'); const n0 = await page.evaluate(() => window.__m.js.length); await page.waitForTimeout(4000);
    const n1 = await page.evaluate(() => window.__m.js.length), { profile } = await cdp.send('Profiler.stop'); await page.evaluate(() => window.__pause()); profile.frames = n1 - n0; fs.writeFileSync(path.join(out, `${arm}.cpuprofile`), JSON.stringify(profile));
  }
  clearInterval(guard); const errors = P.map(x => x.page.errors.length).join('/'); await browser.close();
  const sum = g => +Object.values(g).reduce((a, b) => a + b, 0).toFixed(2), show = (t, R) => R && R.forEach((r, i) => console.log(`  ${t} ${P[i].arm.padEnd(9)} js ${r.js} (p90 ${r.js90}) frame ${r.frame} rounds ${r.rounds.join(' ')} | full-screen GPU ${sum(r.gpu)}: ${Object.entries(r.gpu).filter(([, x]) => x >= .05).map(([k, x]) => k.replace('Material', '') + ' ' + x).join(', ')}`));
  const versus = (t, R) => R?.slice(1).forEach((r, i) => { const d = r.frames.map((x, j) => x - R[0].frames[j]), m = d.reduce((a, b) => a + b, 0) / d.length, e = Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, d.length - 1) / d.length); console.log(`  ${t} ${P[i + 1].arm} against ${P[0].arm}: ${m >= 0 ? '+' : ''}${m.toFixed(2)} ms a frame, give or take ${e.toFixed(2)}; GPU ${(sum(r.gpu) - sum(R[0].gpu)).toFixed(2)}`); });
  console.log(`${args.pose || 'valley'}@${time} ${args.wx || 'wet'} ${args.quality || 'ultra'} settled=${P.map(x => x.ok).join('/')} errors=${errors} ${((Date.now() - t0) / 1000).toFixed(0)} s`); show('parked', parked); versus('parked', parked); show('flight', flown); versus('flight', flown);
  fs.appendFileSync(path.join(out, 'cost.jsonl'), JSON.stringify({ at: new Date().toISOString(), args, arms, parked, flown }) + '\n'); process.exit(0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
