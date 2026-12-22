/** WILD_COVER: how long after a warp the forest is full, and what it waited for.
 *
 *   node scripts/wild/cover-time.cjs --port=3452 --out=<dir> --rounds=3 [--arms=off,on,cdn] [--places=smokies,zion,...] [--dumps=<dir>]
 *        [--dist=.next] [--fault=blocked|hang|rubbish|limited] (what the page gets from our route) [--fly=smokies:60:250,...] (place:seconds:m/s, after the visits)
 *
 * It runs its own `next start` on --port. Every round of an arm is a new browser profile: the first visit to each place is
 * cold, the second (after all the others) is warm. Arms are interleaved, and the places start one further along each round.
 *   off  ?flags=-WILD_COVER: the map service, asked directly
 *   on   our route, the server restarted first, so it has nothing: the first player ever to go there
 *   cdn  our route with the server's answers already made: every later player
 * "Full" is every wanted tile of both rings live or known empty, nothing left to upload and every tree grown.
 */
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../..');
const args = Object.fromEntries(process.argv.slice(2).map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const PLACES = { smokies: [35.61, -83.48, 1900, 140], zion: [37.23, -112.96, 1900, 10], alps: [46.5935, 7.9091, 2700, 185], blackforest: [48.05, 8.05, 1000, 160], powell: [40.199, -83.0811, 520, 339] };
const port = Number(args.port || 3452), base = `http://127.0.0.1:${port}`, out = path.resolve(args.out || '.graphics-review/cover/time');
const arms = String(args.arms || 'off,on').split(','), names = String(args.places || Object.keys(PLACES).join(',')).split(','), limit = Number(args.limit || 90) * 1000;
fs.mkdirSync(out, { recursive: true });
const report = { arms, names, jumps: 0, crashes: [], errors: [], runs: [] }, save = () => fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let server = null;
async function restart() {
  if (server) { server.kill(); await new Promise((r) => server.once('exit', r)); }
  server = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(port)], { cwd: root, stdio: 'ignore', env: { ...process.env, ...(args.dist ? { FLY_BUILD_DIR: args.dist } : {}) } });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/robots.txt')).status) return; } catch { await wait(250); } }
  throw Error('server did not start');
}
process.on('exit', () => server?.kill());

const lockRoot = path.resolve(require('node:child_process').execSync('git rev-parse --path-format=absolute --git-common-dir', { encoding: 'utf8', cwd: root }).trim(), '..', '.graphics-review', 'wild-locks');
let slot = null;
async function lock() {
  fs.mkdirSync(lockRoot, { recursive: true });
  for (;;) { for (const i of [0, 1]) { const p = path.join(lockRoot, 'slot-' + i); try { fs.mkdirSync(p); slot = p; return; } catch { try { if (Date.now() - fs.statSync(p).mtimeMs > 10 * 60000) fs.rmdirSync(p); } catch { /* held */ } } } await wait(1500); }
}
const unlock = () => { if (slot) try { fs.rmdirSync(slot); } catch { /* gone */ } slot = null; };
process.on('exit', unlock); process.on('SIGINT', () => process.exit(130));

const init = () => {
  Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false });
  Object.assign(window, { __flyGovPin: 'hold', __flyVisualsOverride: 'enhanced', __flyTitleBypass: true, __flyBoostInfinite: true, __flyWeatherOverride: 'baseline' });
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* no storage */ } };
  for (const [k, v] of Object.entries({ 'fly-map-style-2': 'satellite', 'fly-quality-tier': 'ultra', 'fly-controls-seen': '1', 'fly-sound-on': '0', 'fly-visuals': 'enhanced', 'fly-f35-view': 'outside' })) put(k, v);
  put('fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } }));
};
const enter = () => {
  const r = window.__fly, s = window.__flyStore.getState();
  r.operations.phase = 'airborne'; r.operations.profile = null; r.operations.warp(r.flight); s.setHangarOpen(false); s.setPhase('flying');
  const f = r.flight, step = f.step.bind(f);
  f.step = (dt, c) => { const h = window.__hold; step(dt, { ...c, turn: 0, pitch: 0, boost: false }); if (h) { if (h.v) { const k = h.v * dt / Math.max(.05, Math.cos(f.latDeg * Math.PI / 180)); h.x += Math.sin(h.heading) * k; h.z -= Math.cos(h.heading) * k; h.y = Math.max(h.y, (f.groundElev || 0) + 250); } f.pos.set(h.x, h.y, h.z); f.heading = h.heading; f.bank = f.pitch = 0; f.agl = f.pos.y - f.groundElev; f.view?.pos?.copy(f.pos); f.dynamics?.reset?.(); } };
};
/** Warp, then watch the engine until the forest is full. Worker calls are timed on the way through. */
const visit = async ({ p, limit }) => {
  const r = window.__fly, forest = window.__wildForest, e = forest.engine, calls = window.__calls = [];
  if (!e.__timed) {
    e.__timed = true;
    const timed = (w) => new Proxy(w, { get: (t, k) => (k === 'buildTile' || k === 'forestPhoto' ? async (...a) => {
      const c = { k, ring: k === 'buildTile' ? a[3 + 1].wildForest.ring : null, sketch: !!a[4]?.wildForest?.noCover, t0: performance.now() }; window.__calls.push(c);
      try { const q = await t[k](...a); c.worker = q?.wildForest?.stats?.ms ?? q?.ms ?? 0; c.reason = q?.reason; return q; } finally { c.t1 = performance.now(); }
    } : t[k]) });
    e.setWorkers(timed(e.worker.near), timed(e.worker.far));
  }
  window.__hold = null; const t0 = performance.now(), at = {}; const mark = (k) => { at[k] ??= Math.round(performance.now() - t0); };
  r.warpToGeo(p[0], p[1], { altM: p[2], headingRad: p[3] * Math.PI / 180, name: null }); r.autopilot?.disengage?.();
  const f = r.flight; window.__hold = { x: f.pos.x, y: p[2], z: f.pos.z, heading: p[3] * Math.PI / 180 }; r.chaseCam?.snap?.();
  const before = e.stats(); let still = 0;
  while (performance.now() - t0 < limit) {
    await new Promise((go) => setTimeout(go, 50));
    const g = e.progress(), tiles = [...e.tiles.values()].filter((t) => t.dying === null);
    if (forest.ground.ready) mark('ground');
    if (tiles.some((t) => t.askedAt !== undefined)) mark('asked');
    if (tiles.some((t) => t.state === 'live')) mark('first');
    if (g.far[1] && g.far[0] === g.far[1]) mark('far');
    if (g.near[1] && g.near[0] === g.near[1]) mark('near');
    if (e.stood() > .85) mark('stands');
    if (!r.worldLoading) mark('revealed');
    const full = g.far[1] && g.near[1] && g.far[0] === g.far[1] && g.near[0] === g.near[1] && !e.uploads.length && tiles.every((t) => t.state !== 'live' || t.birth >= 1) && !tiles.some((t) => t.sketch && t.state !== 'empty');
    if (!full) still = 0; else { still ||= performance.now(); if (performance.now() - still > 1500) { at.full = Math.round(still - t0); break; } }
  }
  const s = e.stats(), sum = (list, k) => { const v = list.map(k).filter(Number.isFinite).sort((a, b) => a - b); return v.length ? { n: v.length, med: Math.round(v[v.length >> 1]), max: Math.round(v.at(-1)) } : null; };
  const done = window.__calls.filter((c) => c.t1), build = done.filter((c) => c.k === 'buildTile');
  return { at, near: s.near, far: s.far, trees: s.trees, misses: s.coverMisses - before.coverMisses, sketches: s.sketches - before.sketches, errors: s.errors - before.errors,
    build: sum(build, (c) => c.t1 - c.t0), worker: sum(build, (c) => c.worker), photo: sum(done.filter((c) => c.k === 'forestPhoto'), (c) => c.t1 - c.t0), retried: build.filter((c) => c.reason === 'cover').length };
};

/** Fly straight on and watch, four times a second, how much of the wanted forest stands. */
const cruise = async ({ sec, v }) => {
  const e = window.__wildForest.engine, s0 = e.stats(), near = [], far = [], frames = []; window.__hold.v = v; let last = performance.now(), live = true;
  (function raf() { requestAnimationFrame(() => { const n = performance.now(); frames.push(n - last); last = n; if (live) raf(); }); })();
  for (const t0 = performance.now(); performance.now() - t0 < sec * 1000;) { await new Promise((go) => setTimeout(go, 250)); const g = e.progress(); if (g.near[1]) near.push(g.near[0] / g.near[1]); if (g.far[1]) far.push(g.far[0] / g.far[1]); }
  live = false; window.__hold.v = 0; const s = e.stats(), mean = (a) => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(3), low = (a) => +a.sort((x, y) => x - y)[Math.floor(a.length * .1)].toFixed(3); frames.sort((a, b) => a - b);
  return { near: mean(near), nearP10: low(near), far: mean(far), farP10: low(far), misses: s.coverMisses - s0.coverMisses, sketches: s.sketches - s0.sketches, frame: +frames[frames.length >> 1].toFixed(1), p99: +frames[Math.floor(frames.length * .99)].toFixed(1), over50: frames.filter((f) => f > 50).length };
};

(async () => {
  for (let round = 0; round < Number(args.rounds || 3); round++) for (let a = 0; a < arms.length; a++) {
    const arm = arms[(a + round) % arms.length]; if (arm !== 'cdn' || !server) await restart();
    await lock();
    const browser = await chromium.launch({ channel: 'chrome', headless: true, ...(args.dumps ? { ignoreDefaultArgs: ['--disable-breakpad'] } : {}), args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', ...(args.dumps ? ['--enable-crash-reporter', '--crash-dumps-dir=' + path.resolve(args.dumps)] : [])] });
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 }); let net = [];
    page.on('pageerror', (e) => report.errors.push(e.message.slice(0, 300)));
    const watch = await browser.newBrowserCDPSession(); await watch.send('Target.setDiscoverTargets', { discover: true });
    let crashed; const crash = new Promise((_, no) => { crashed = no; }); crash.catch(() => {});
    watch.on('Target.targetCrashed', async (e) => {
      const c = { arm, round, jumps: report.jumps, status: e.status, code: '0x' + (e.errorCode >>> 0).toString(16), at: new Date().toISOString(), dumps: [] }; report.crashes.push(c); save(); console.log('PAGE CRASHED', JSON.stringify(c));
      // The profile, and the dump in it, go when the browser closes.
      if (args.dumps) try { const { arguments: a } = await watch.send('Browser.getBrowserCommandLine'), dir = a.find((x) => x.startsWith('--user-data-dir=')).slice(16); await wait(3000); fs.mkdirSync(args.dumps, { recursive: true });
        for (const f of fs.readdirSync(dir, { recursive: true })) if (String(f).endsWith('.dmp')) { const to = path.join(args.dumps, `${Date.now()}-${path.basename(String(f))}`); fs.copyFileSync(path.join(dir, String(f)), to); c.dumps.push(to); } save(); } catch (x) { console.log('no dump', x.message); }
      crashed(Error('page crashed'));
    });
    const log = (kind) => async (q) => { const u = q.url(), k = u.includes('terrascope') ? 'wmts' : u.includes('/api/land-cover') ? 'route' : /openfreemap.*\.pbf/.test(u) ? 'vector' : null; if (!k) return; const s = kind ? await q.response().then((r) => r?.status(), () => 0) : 0, t = q.timing(); net.push({ k, s, ms: t.responseEnd > 0 ? t.responseEnd : null, at: Date.now() }); };
    page.on('requestfinished', log(true)); page.on('requestfailed', log(false));
    await page.addInitScript(init);
    await page.route('**/api/aircraft?**', (r) => r.fulfill({ json: { ac: [], now: Date.now(), total: 0, source: 'review' } }));
    await page.route('**/api/weather**', (r) => r.fulfill({ json: { found: false } }));
    // --fault: what the page gets from our route, instead of it. blocked, hang, rubbish or limited.
    if (args.fault && arm !== 'off') await page.route('**/api/land-cover**', (r) => (args.fault === 'blocked' ? r.abort() : args.fault === 'hang' ? wait(60000).then(() => r.abort()).catch(() => {}) : args.fault === 'limited' ? r.fulfill({ status: 429 }) : r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>nothing here' })));
    try {
      await page.goto(`${base}/?graphicsReview=1&flags=${arm === 'off' ? '-' : ''}WILD_COVER`, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.waitForFunction(() => !!window.__fly?.operations && !!window.__flyStore && !!window.__wildForest?.engine.worker.near, undefined, { timeout: 180000 });
      await page.evaluate(enter); await page.waitForFunction(() => !window.__fly.worldLoading && window.__wildForest.bake?.done, undefined, { timeout: 120000 }).catch(() => {});
      const order = names.map((_, i) => names[(i + round) % names.length]);
      if (arm === 'cdn') for (const n of order) await fetchPlace(PLACES[n]);
      for (const visitNo of ['cold', 'warm']) for (const name of order) {
        if (slot) fs.utimesSync(slot, new Date(), new Date());
        net = []; report.jumps++;
        const v = await Promise.race([page.evaluate(visit, { p: PLACES[name], limit }), crash]), by = {};
        for (const k of ['wmts', 'route', 'vector']) { const l = net.filter((q) => q.k === k), ms = l.map((q) => q.ms).filter(Boolean).sort((x, y) => x - y); if (l.length) by[k] = { n: l.length, bad: l.filter((q) => q.s !== 200).length, med: Math.round(ms[ms.length >> 1] ?? 0), max: Math.round(ms.at(-1) ?? 0) }; }
        report.runs.push({ round, arm, visit: visitNo, name, ...v, net: by }); save();
        console.log(`${arm} r${round} ${visitNo} ${name} full=${v.at.full ?? '>' + limit} far=${v.at.far} near=${v.at.near} first=${v.at.first} reveal=${v.at.revealed} near ${v.near} far ${v.far} build=${JSON.stringify(v.build)} worker=${JSON.stringify(v.worker)} miss=${v.misses} net=${JSON.stringify(by)}`);
      }
      for (const [name, sec, v] of String(args.fly || '').split(',').filter(Boolean).map((x) => x.split(':'))) {
        if (slot) fs.utimesSync(slot, new Date(), new Date()); report.jumps++; const [lat, lon, alt, h] = PLACES[name];
        await Promise.race([page.evaluate(visit, { p: [lat, lon + .35, alt, h], limit: 25000 }), crash]); net = []; // beside the place just visited: new ground
        const c = await Promise.race([page.evaluate(cruise, { sec: +sec, v: +v }), crash]); (report.flights ??= []).push({ round, arm, name, sec: +sec, v: +v, ...c, routes: net.filter((q) => q.k === 'route').length, wmts: net.filter((q) => q.k === 'wmts').length }); save(); console.log(`${arm} r${round} FLY ${name} ${v} m/s`, JSON.stringify(report.flights.at(-1)));
      }
    } catch (e) { report.errors.push(`${arm} r${round}: ${e.message.slice(0, 300)}`); console.log('ERR', e.message.slice(0, 200)); save(); }
    await browser.close().catch(() => {}); unlock();
  }
  save(); console.log(`DONE jumps=${report.jumps} crashes=${report.crashes.length} errors=${report.errors.length}`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

/** Every block within 12 km, as an earlier player would have left them on the CDN. */
async function fetchPlace([lat, lon]) {
  const jobs = new Set();
  for (const z of [11, 12, 14]) { const n = 2 ** z / 4, r = 12000 / (40075016 * Math.cos(lat * Math.PI / 180)), u = (lon + 180) / 360, v = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2; for (let x = Math.floor((u - r) * n); x <= Math.floor((u + r) * n); x++) for (let y = Math.floor((v - r) * n); y <= Math.floor((v + r) * n); y++) jobs.add(`/api/land-cover?v=1&z=${z}&x=${x}&y=${y}`); }
  await Promise.all([...jobs].map((q) => fetch(base + q).then((r) => r.arrayBuffer())));
}
