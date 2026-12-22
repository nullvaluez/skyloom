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
const fs = require('node:fs'), path = require('node:path');
const { PLACES, wait, restart, running, lock, touch, unlock, init, enter, visit } = require('./cover-page.cjs');
const args = Object.fromEntries(process.argv.slice(2).map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const port = Number(args.port || 3452), base = `http://127.0.0.1:${port}`, out = path.resolve(args.out || '.graphics-review/cover/time');
const arms = String(args.arms || 'off,on').split(','), names = String(args.places || Object.keys(PLACES).join(',')).split(','), limit = Number(args.limit || 90) * 1000;
fs.mkdirSync(out, { recursive: true });
const report = { arms, names, jumps: 0, crashes: [], errors: [], runs: [] }, save = () => fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));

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
    const arm = arms[(a + round) % arms.length]; if (arm !== 'cdn' || !running()) await restart(port, args.dist);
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
        touch();
        net = []; report.jumps++;
        const v = await Promise.race([page.evaluate(visit, { p: PLACES[name], limit }), crash]), by = {};
        for (const k of ['wmts', 'route', 'vector']) { const l = net.filter((q) => q.k === k), ms = l.map((q) => q.ms).filter(Boolean).sort((x, y) => x - y); if (l.length) by[k] = { n: l.length, bad: l.filter((q) => q.s !== 200).length, med: Math.round(ms[ms.length >> 1] ?? 0), max: Math.round(ms.at(-1) ?? 0) }; }
        report.runs.push({ round, arm, visit: visitNo, name, ...v, net: by }); save();
        console.log(`${arm} r${round} ${visitNo} ${name} full=${v.at.full ?? '>' + limit} far=${v.at.far} near=${v.at.near} first=${v.at.first} reveal=${v.at.revealed} near ${v.near} far ${v.far} build=${JSON.stringify(v.build)} worker=${JSON.stringify(v.worker)} miss=${v.misses} net=${JSON.stringify(by)}`);
      }
      for (const [name, sec, v] of String(args.fly || '').split(',').filter(Boolean).map((x) => x.split(':'))) {
        touch(); report.jumps++; const [lat, lon, alt, h] = PLACES[name];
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
