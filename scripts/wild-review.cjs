/** WILD EARTH review harness: fixed poses and moving flights on a production build (installed Chrome, D3D11).
 *
 *   node scripts/wild-review.cjs --url=http://127.0.0.1:3410 --out=<dir> --shots=yosemite@noon,rio@golden
 *        [--fly=yosemite:20:220]   fly a pose for N seconds at V m/s after its still and meter pops
 *        [--flags=NAME,-NAME] [--quality=ultra|high] [--view=outside|cockpit] [--hide-plane] [--settle=3500]
 *        [--init=file.js] (runs before the game: window.__fly*Override pins) [--weather=baseline|live] [--wx='{"found":true,...}'] (the /api/weather answer)
 *        [--size=1600x900] [--dpr=1] [--uncapped] (no vsync: frame cost) [--slots=2] (GPU lock shared by every worktree) [--exclusive] (take every slot: use it for frame cost)
 *
 * The pop meter copies every presented frame to a 192x108 canvas and compares 16x9 blocks with the
 * previous frame after removing the frame's global change. A block that jumps by more than --pop luma
 * levels inside one frame is a pop; the frame before and after are written side by side.
 * Frame times come from requestAnimationFrame on a headless hardware Chrome: compare arms, never quote as fps on a display.
 */
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const { pathToFileURL } = require('node:url');
const { register } = require('node:module');
const args = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const POSES = {
  yosemite: [37.72, -119.66, 2350, 76], elcap: [37.715, -119.675, 1950, 85], canyon: [36.098, -112.101, 2050, 300], napali: [22.175, -159.665, 700, 60],
  rio: [-22.94, -43.14, 700, 260], alps: [46.5935, 7.9091, 2700, 185], alpsforest: [46.62, 7.90, 2350, 150], cruise: [46.3, 8.4, 9500, 10], sahara: [25.2, 8.6, 1500, 80],
  amazon: [-3.3, -60.55, 420, 60], farm: [41.95, -93.6, 560, 45], powell: [40.199, -83.0811, 520, 339], smokies: [35.61, -83.48, 1900, 140],
  rainier: [46.80, -121.90, 2300, 80], fjord: [62.08, 7.03, 900, 100], zion: [37.23, -112.96, 1900, 10], tokyo: [35.67, 139.73, 650, 20],
  nyc: [40.7311, -73.9892, 543, 6], centralpark: [40.760, -73.985, 420, 30], paris: [48.853, 2.286, 420, 57], blackforest: [48.05, 8.05, 1000, 160],
  bigsur: [36.24, -121.82, 450, 330], cruiseocean: [38.0, -124.5, 9500, 80], cruisefarm: [41.0, -98.0, 9500, 80], nycown: [40.7205, -74.0225, 975, 39], nycbay: [40.697, -74.024, 975, 39], nyclow: [40.698, -74.020, 305, 32], geiranger: [62.115, 7.10, 1100, 135], patagonia: [-50.95, -73.10, 1500, 320],
};
if (typeof args.posefile === 'string') Object.assign(POSES, JSON.parse(fs.readFileSync(args.posefile, 'utf8')));
// Degrees of sun. `morning`, golden, dusk and night are the falling sun of the afternoon; the AM list is the rising one.
const TIMES = { noon: null, morning: 25, golden: 7, dusk: -3, night: -20, predawn: -5, dawn: 2, sunrise: 6, early: 14, forenoon: 30 };
const AM = new Set(['predawn', 'dawn', 'sunrise', 'early', 'forenoon']);
const url = args.url || 'http://127.0.0.1:3410', out = path.resolve(args.out || '.graphics-review/wild/run');
fs.mkdirSync(out, { recursive: true });
const [width, height] = String(args.size || '1600x900').split('x').map(Number);
const shots = String(args.shots || 'yosemite@noon').split(',').map(s => s.split('@'));
const fly = Object.fromEntries(String(args.fly || '').split(',').filter(Boolean).map(s => { const [p, sec, v] = s.split(':'); return [p, { sec: +sec || 15, v: +v || 220 }]; }));
// GPU lock: at most --slots captures at once across all worktrees of this repository.
const lockRoot = path.join(path.resolve(require('node:child_process').execSync('git rev-parse --path-format=absolute --git-common-dir', { encoding: 'utf8' }).trim(), '..'), '.graphics-review', 'wild-locks');
const slot = [];
async function lock() {
  fs.mkdirSync(lockRoot, { recursive: true });
  for (const t0 = Date.now(); Date.now() - t0 < 20 * 60000;) {
    for (let i = 0; i < Number(args.slots || 2); i++) {
      const p = path.join(lockRoot, 'slot-' + i);
      if (slot.includes(p)) continue;
      try { fs.mkdirSync(p); slot.push(p); if (slot.length >= (args.exclusive ? Number(args.slots || 2) : 1)) return; } catch { try { if (Date.now() - fs.statSync(p).mtimeMs > 10 * 60000) fs.rmdirSync(p); } catch {} }
    }
    await new Promise(r => setTimeout(r, 1500));
  }
  throw Error('no GPU slot');
}
process.on('exit', () => { for (const p of slot) try { fs.rmdirSync(p); } catch {} });
process.on('SIGINT', () => process.exit(130));
const HIDE = 'body *{visibility:hidden!important}canvas[data-look-canvas]{visibility:visible!important}';
const report = { url, flags: args.flags || '', shots: [], flights: [], errors: [] };
const save = () => fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));

(async () => {
  register('./_node-resolve.mjs', pathToFileURL(__filename));
  const { computeSun } = await import('../lib/fly/sun-model.js');
  const day = Date.parse((args.date || '2026-09-22') + 'T00:00:00Z');
  const utcFor = ([lat, lon], t) => {
    const noon = day + (12 - lon / 15) * 3600000;
    if (TIMES[t] == null) return noon + 2 * 3600000;
    const side = AM.has(t) ? -1 : 1; let lo = 0, hi = 12 * 3600000;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (Math.asin(computeSun(lon, lat, noon + side * m).sinEl) * 180 / Math.PI > TIMES[t]) lo = m; else hi = m; }
    return Math.round(noon + side * lo);
  };
  await lock();
  const browser = await chromium.launch({ channel: 'chrome', headless: !args.headed, ...(args.dumps ? { ignoreDefaultArgs: ['--disable-breakpad'] } : {}), args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-gpu-benchmarking', ...(args.dumps ? ['--enable-crash-reporter', '--crash-dumps-dir=' + path.resolve(args.dumps)] : []), ...(args.uncapped ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(args.dpr || 1) });
  page.on('pageerror', e => { report.errors.push('pageerror ' + e.message.slice(0, 600)); save(); });
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' && /shader|WebGL|GLSL|ReferenceError|TypeError/i.test(t)) { report.errors.push(t.slice(0, 3000)); save(); } });
  const watch = await browser.newBrowserCDPSession();
  await watch.send('Target.setDiscoverTargets', { discover: true });
  watch.on('Target.targetCrashed', e => { report.errors.push(`page crashed: ${e.status} ${e.errorCode} (0x${(e.errorCode >>> 0).toString(16)})`); save(); console.log(report.errors.at(-1));
    // The profile, and the dump in it, are deleted when the browser closes.
    if (args.dumps) watch.send('Browser.getBrowserCommandLine').then(async ({ arguments: a }) => {
      const dir = (a.find(x => x.startsWith('--user-data-dir=')) || '').slice(16);
      await new Promise(r => setTimeout(r, 1500));
      for (const f of fs.readdirSync(dir, { recursive: true })) if (String(f).endsWith('.dmp')) fs.copyFileSync(path.join(dir, String(f)), path.join(args.dumps, Date.now() + '-' + path.basename(String(f))));
    }).catch(x => console.log('no dump: ' + x.message)); });
  const first = shots[0];
  await page.addInitScript(({ quality, sun, view, weather }) => {
    Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false });
    window.__flyGovPin = 'hold'; window.__flyVisualsOverride = 'enhanced'; window.__flyTitleBypass = true; window.__flyBoostInfinite = true;
    window.__flySunOverride = sun; if (weather !== 'live') window.__flyWeatherOverride = weather;
    try {
      localStorage.setItem('fly-map-style-2', 'satellite'); localStorage.setItem('fly-quality-tier', quality); localStorage.setItem('fly-controls-seen', '1');
      localStorage.setItem('fly-sound-on', '0'); localStorage.setItem('fly-visuals', 'enhanced'); localStorage.setItem('fly-f35-view', view);
      localStorage.setItem('fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } }));
    } catch {}
  }, { quality: args.quality || 'ultra', sun: utcFor(POSES[first[0]], first[1]), view: args.view || 'outside', weather: args.weather || 'baseline' });
  if (typeof args.init === 'string') await page.addInitScript({ content: fs.readFileSync(args.init, 'utf8') });
  await page.route('**/api/aircraft?**', r => r.fulfill({ json: { ac: [], now: Date.now(), total: 0, source: 'review' } }));
  await page.route('**/api/weather**', r => r.fulfill({ json: typeof args.wx === 'string' ? JSON.parse(args.wx) : { found: false } }));
  const u = new URL(url); u.searchParams.set('graphicsReview', '1'); if (args.flags) u.searchParams.set('flags', args.flags);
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
      if (f.view?.pos) { f.view.pos.copy(f.pos); }
      f.dynamics?.reset?.();
    };
    let scene = r.engine.object; while (scene.parent) scene = scene.parent;
    window.__scene = scene; window.__gl = scene.__r3f.root.getState().gl;
    window.__gl.domElement.setAttribute('data-look-canvas', '');
  });
  let lastPose = null;
  for (const [name, time] of shots) {
    const p = POSES[name]; if (!p) { console.log('no pose', name); continue; }
    const sun = utcFor(p, time);
    if (lastPose !== name) {
      const t0 = Date.now();
      await page.evaluate(({ p, sun }) => {
        const r = window.__fly; window.__hold = null; window.__flySunOverride = sun;
        r.warpToGeo(p[0], p[1], { altM: p[2], headingRad: p[3] * Math.PI / 180, name: null }); r.autopilot?.disengage?.();
        const f = r.flight; window.__hold = { x: f.pos.x, y: p[2], z: f.pos.z, heading: p[3] * Math.PI / 180, v: 0 }; r.chaseCam?.snap?.();
      }, { p, sun });
      await page.waitForTimeout(2500);
      const ok = await page.waitForFunction(() => {
        const r = window.__fly; if (!r || r.worldLoading || !r.terraStats?.sharp) return false;
        for (const k of ['satBuildings', 'satSkyline', 'satRoads', 'satVeg']) { const s = r[k]?.stats; if (s && ['queued', 'building', 'sampling', 'draping', 'births', 'dying'].some(f => Number(s[f] || 0) !== 0)) return false; }
        return true;
      }, undefined, { timeout: Number(args.world || 45000), polling: 500 }).then(() => true, () => false);
      console.log(`POSE ${name} settled=${ok} ${Date.now() - t0}ms`); lastPose = name;
    } else await page.evaluate(v => { window.__flySunOverride = v; }, sun);
    if (args['hide-plane']) await page.evaluate(() => { if (window.__flyPlayer) window.__flyPlayer.visible = false; });
    await page.waitForTimeout(Number(args.settle || 3500));
    const file = `${name}__${time}.png`;
    await page.screenshot({ path: path.join(out, file), style: HIDE, timeout: 60000 });
    const stat = await page.evaluate(async () => {
      const gl = window.__gl, r = window.__fly, t = []; let last = performance.now();
      await new Promise(res => { let n = 0; const f = now => { t.push(now - last); last = now; if (++n < 90) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      t.shift(); t.sort((a, b) => a - b);
      return { calls: gl.info.render.calls, tris: gl.info.render.triangles, programs: gl.info.programs.length, tex: gl.info.memory.textures, geo: gl.info.memory.geometries,
        medMs: +t[t.length >> 1].toFixed(2), p95Ms: +t[Math.floor(t.length * .95)].toFixed(2), agl: Math.round(r.flight.pos.y - r.flight.groundElev), heapMB: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6), wild: window.__flyStats?.wild ?? null };
    });
    report.shots.push({ name, time, file, ...stat }); save();
    console.log(`SHOT ${file} calls=${stat.calls} tris=${stat.tris} med=${stat.medMs} p95=${stat.p95Ms} agl=${stat.agl}${stat.wild ? ' wild=' + JSON.stringify(stat.wild) : ''}`);
    if (fly[name] && !report.flights.some(f => f.name === name && f.time === time)) {
      const { sec, v } = fly[name], res = await page.evaluate(async ({ sec, v, thr }) => {
        const plain = await new Promise(done => { window.__hold.v = v; const t = []; let l = performance.now(); const s0 = l, f = n => { t.push(n - l); l = n; if (n - s0 < sec * 500) requestAnimationFrame(f); else done(t.slice(2).sort((a, b) => a - b)); }; requestAnimationFrame(f); });
        const gl = window.__gl, src = gl.domElement, W = 192, H = 108, BX = 16, BY = 9, c = document.createElement('canvas'); c.width = W; c.height = H;
        const g = c.getContext('2d', { willReadFrequently: true }), prev = new Float32Array(BX * BY), cur = new Float32Array(BX * BY);
        const mk = () => { const x = document.createElement('canvas'); x.width = 800; x.height = 450; return x; };
        let A = mk(), B = mk(), have = false, last = performance.now(); const t0 = last, times = [], pops = [], film = [];
        window.__hold.v = v; let nextFilm = 0;
        await new Promise(done => {
          const raf = now => {
            times.push(now - last); last = now; const el = (now - t0) / 1000;
            [A, B] = [B, A]; B.getContext('2d').drawImage(src, 0, 0, 800, 450); g.drawImage(src, 0, 0, W, H);
            const d = g.getImageData(0, 0, W, H).data; cur.fill(0);
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; cur[Math.floor(y / 12) * BX + Math.floor(x / 12)] += (.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]) / 144; }
            if (have) {
              const diff = Array.from(cur, (q, i) => q - prev[i]), med = diff.slice().sort((a, b) => a - b)[diff.length >> 1], hits = [];
              diff.forEach((q, i) => { const by = Math.floor(i / BX), bx = i % BX; if (Math.abs(q - med) > thr && !(bx >= 6 && bx <= 9 && by >= 4 && by <= 7)) hits.push([bx, by, +(q - med).toFixed(1)]); });
              if (hits.length) { const e = { t: +el.toFixed(2), dt: +times.at(-1).toFixed(1), blocks: hits.length, max: hits.reduce((m, h) => Math.max(m, Math.abs(h[2])), 0), at: hits.slice(0, 4) };
                if (pops.filter(p => p.a).length < 8) { e.a = A.toDataURL('image/jpeg', .85); e.b = B.toDataURL('image/jpeg', .85); } pops.push(e); }
            }
            prev.set(cur); have = true;
            if (el >= nextFilm) { film.push(B.toDataURL('image/jpeg', .9)); nextFilm += Math.max(1, sec / 8); }
            if (el < sec) requestAnimationFrame(raf); else done();
          };
          requestAnimationFrame(raf);
        });
        window.__hold.v = 0; const s = times.slice(2).sort((a, b) => a - b);
        return { frames: plain.length, medMs: +plain[plain.length >> 1].toFixed(2), p95Ms: +plain[Math.floor(plain.length * .95)].toFixed(2), maxMs: +plain.at(-1).toFixed(1), over50: plain.filter(x => x > 50).length, meteredMedMs: +s[s.length >> 1].toFixed(2), pops, film };
      }, { sec, v, thr: Number(args.pop || 9) });
      res.film.forEach((d, i) => fs.writeFileSync(path.join(out, `${name}__${time}__film${i}.jpg`), Buffer.from(d.split(',')[1], 'base64')));
      let n = 0; for (const p of res.pops) if (p.a) { for (const k of ['a', 'b']) { fs.writeFileSync(path.join(out, `${name}__${time}__pop${n}${k}.jpg`), Buffer.from(p[k].split(',')[1], 'base64')); delete p[k]; } p.file = n++; }
      delete res.film; report.flights.push({ name, time, sec, v, ...res }); save(); lastPose = null;
      console.log(`FLY ${name}@${time} ${sec}s ${v}m/s med=${res.medMs} p95=${res.p95Ms} max=${res.maxMs} >50ms=${res.over50} popFrames=${res.pops.length} worst=${Math.max(0, ...res.pops.map(p => p.max)).toFixed(1)}`);
    }
  }
  save(); await browser.close(); console.log(`DONE errors=${report.errors.length} -> ${out}`);
})().catch(async e => { report.errors.push('fatal ' + e.message); if (args.dumps) await new Promise(r => setTimeout(r, 4000)); save(); console.error(e); process.exit(1); });
