/**
 * PACE: what a player waits for. One visit from the address bar to the flight, in a browser profile of its own, and the same player's next one.
 *
 *   node scripts/finish/pace-visit.cjs --port=3509 [--flags=...] [--size=1600x900] [--title] [--visits=2] [--quality=ultra] [--slow=4] [--pose=nycown]
 *
 * The first visit is a real first one: the profile is empty, and a line in every shader (the same one for all visits of this profile) keeps the
 * graphics driver from knowing any program from earlier runs. --title goes through the title screen and presses its first button as soon
 * as it can be pressed; without it the game opens in the air. --slow=4 makes the main thread four times slower (not the shader compiler).
 * --brief: ends a second after the curtain. --up=10: the browser has been open for ten seconds and has drawn. --alone: every GPU slot, for a number to hand in. --shot: a picture the moment the curtain is up, one 3 s and one 20 s later, to raw/visit-*.png.
 * The texts of all programs of the first visit go to raw/visit-shaders/, for the compile lab.
 * --profile  names the long tasks and the work before the curtain, for the first visit (needs a build with FLY_SOURCE_MAPS=1; --build=DIR says where it lies).
 * --gpu  for the first visit: the shaders that the graphics process compiled a second time on its main thread, while everything stood still (pace-watch.cjs, graphics).
 * --fade  holds the full ground program back until the curtain of the first visit is up, films the change from a standing aircraft
 *         (raw/fade-*.jpg) and says how long every frame of it took, which programs linked and how large the steps in the picture were.
 * Prints when the curtain rose and what it waited for, every program with its link time, the long tasks and what came over the net.
 */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { chromium } = require('playwright'), { watch, sample, graphics, named, askers, filmFade, fadeReport } = require('./pace-watch.cjs');
const args = Object.fromEntries(process.argv.slice(2).map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const [width, height] = String(args.size || '1600x900').split('x').map(Number), out = path.resolve(args.out || path.join(__dirname, '../../../../../.graphics-review/finish/pace/raw')), dirOf = path.join(args.build || path.join(__dirname, '../..', `.next-serve${args.port || 3509}`), 'static', 'chunks');

(async () => {
  await require('./slot.cjs').take('gpu', !!args.alone);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pace-visit-')), salt = Math.floor(Math.random() * 1e6) + 1;
  try {
    for (let visit = 1; visit <= Number(args.visits || 2); visit++) {
      const ctx = await chromium.launchPersistentContext(dir, { channel: 'chrome', headless: true, viewport: { width, height }, deviceScaleFactor: 1, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
      const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
      await page.addInitScript(watch, { salt, title: !!args.title, quality: args.quality || 'ultra', fade: !!args.fade && visit === 1 });
      if (args.slow) { const c = await ctx.newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate', { rate: Number(args.slow) }); }
      const u = new URL(`http://127.0.0.1:${args.port || 3509}`); u.searchParams.set('graphicsReview', '1'); if (args.flags) u.searchParams.set('flags', args.flags);
      const cdp = (args.profile || args.gpu) && visit === 1 ? await ctx.newCDPSession(page) : null, gpu = cdp && args.gpu ? await graphics(page, cdp) : null;
      // A player's browser is open already and has its graphics process: a new one takes some six seconds to make its first context, and the page waits for that.
      if (args.up) { await page.goto('data:text/html,<canvas id=c></canvas><script>c.getContext("webgl2").clear(16384)</script>'); await page.waitForTimeout(Number(args.up) * 1000); }
      const t0 = Date.now(); await page.goto(u.href, { waitUntil: 'commit', timeout: 120000 });
      const stop = cdp && args.profile ? await sample(page, cdp) : null;
      let pressed = 0;
      if (args.title) { const b = page.getByTestId('title-fly-here'); await b.waitFor({ state: 'visible', timeout: 120000 }); await b.click({ timeout: 120000 }); pressed = Date.now() - t0; }
      await page.waitForFunction(() => window.__flyBoot?.pct === 100 && window.__visit.marks.curtain, undefined, { timeout: 240000, polling: 200 });
      const shot = (name) => (args.shot ? page.screenshot({ path: path.join(out, `visit-${visit}-${name}.png`), timeout: 60000 }).catch(() => {}) : null);
      await page.waitForTimeout(900); await shot('open');
      if (args.fade && visit === 1) { fadeReport(await page.evaluate(filmFade), out); }
      if (!args.brief) { await page.waitForTimeout(3000); await shot('3s'); await page.waitForTimeout(17000); await shot('20s'); await page.waitForTimeout(Math.max(0, Number(args.after || 25) - 21) * 1000); }
      await gpu?.();
      const seen = await stop?.(); if (seen) fs.writeFileSync(path.join(out, 'visit.cpuprofile'), JSON.stringify(seen.profile));
      const v = await page.evaluate(() => { const V = window.__visit, paint = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0; const net = performance.getEntriesByType('resource').filter((e) => e.startTime < V.marks.curtain).map((e) => [new URL(e.name).pathname.split('.').pop().slice(0, 5), e.transferSize, e.decodedBodySize, e.startTime, e.responseEnd]); return { ...V, paint, net, heap: performance.memory.usedJSHeapSize / 1e6 }; });
      if (visit === 1) { const dir = path.join(out, 'visit-shaders'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
        v.programs.forEach((p, i) => fs.writeFileSync(path.join(dir, `${String(i).padStart(3, '0')}-${(p.name || 'program').replace(/\W+/g, '_').slice(0, 40)}.json`), JSON.stringify(p))); }
      for (const p of v.programs) delete p.texts;
      fs.writeFileSync(path.join(out, `visit-${args.title ? 'title-' : ''}${visit}.json`), JSON.stringify(v)); report(v, visit, pressed, errors); if (visit === 1) askers(v, dirOf); if (seen) names(v, seen.profile, seen.from);
      await ctx.close();
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); }
  process.exit(0);
})().catch((e) => { console.error('FAIL', e.stack || e.message); process.exit(1); });

/** The long tasks by name, and the whole visit by file and function. */
function names(v, profile, from) {
  const { A, tell } = named(profile, from, dirOf), C = v.marks.curtain;
  for (const [title, mine] of [['BEFORE THE CURTAIN', ([t, d]) => t < C && d > 150], ['AFTER THE CURTAIN', ([t, d]) => t >= C && d > 50]]) { console.log(`\nLONG TASKS ${title}`); tell(v.tasks.filter(mine), 16); }
  console.log('\nTHE WHOLE VISIT (ms)'); A.print(45);
}

function report(v, visit, pressed, errors) {
  const s = (x) => (x / 1000).toFixed(1), C = v.marks.curtain;
  console.log(`\nVISIT ${visit}: first paint ${s(v.paint)} s, engine ${s(v.marks.engine)}, first frame ${s(v.marks.frame)}, ${pressed ? `button pressed ${s(pressed)}, ` : ''}CURTAIN UP ${s(C)} s (${JSON.stringify(v.arrival)}), errors ${errors.length} ${errors[0] ?? ''}`);
  console.log('waited for:'); v.curtain.filter(([t]) => t <= C + 100).forEach(([t, w], i, a) => { const d = (a[i + 1]?.[0] ?? C) - t; if (d > 250) console.log(`  ${s(t).padStart(6)} s  for ${s(d).padStart(5)} s  ${w}`); });
  console.log('state: ' + (v.states || []).filter((s, i, a) => !i || i === a.length - 1 || JSON.stringify([s.camZ, s.targetZ, s.models, s.live, s.surf]) !== JSON.stringify([a[i - 1].camZ, a[i - 1].targetZ, a[i - 1].models, a[i - 1].live, a[i - 1].surf])).map((s) => `\n  ${(s.t / 1000).toFixed(1)} s frames ${s.frames} ground z${s.camZ}/${s.targetZ}${s.sharp ? ' sharp' : ''} loading ${s.down} models ${s.models ? 1 : 0}${s.live ? 1 : 0} surfaces ${JSON.stringify(s.surf)} buildings ${s.b} linking ${s.prog}`).join(''));
  console.log(`absent when it opened: ${JSON.stringify(v.absent)}`);
  console.log('ground program: ' + (v.ground || []).map(([t, w]) => `${w} ${s(t)}`).join(', '));
  const P = v.programs, before = P.filter((p) => p.from < C), slow = [...P].sort((a, b) => (b.ready || 1e9) - b.from - ((a.ready || 1e9) - a.from));
  console.log(`programs: ${before.length} begun before the curtain, ${P.length} in all, ${P.filter((p) => !p.ready).length} never ready, waited for in a frame: ${P.filter((p) => p.waited > 5).length} (${P.reduce((n, p) => n + p.waited, 0).toFixed(0)} ms), drawn ${P.filter((p) => p.drawn).length}`);
  slow.slice(0, 26).forEach((p) => console.log(`  ${s((p.ready || NaN) - p.from).padStart(6)} s  from ${s(p.from).padStart(5)} drawn ${p.drawn ? s(p.drawn) : '-'}${p.waited > 5 ? ` WAITED ${p.waited.toFixed(0)} ms` : ''}  ${p.kb.toFixed(0)} KB ${p.name}`));
  const T = v.tasks.filter(([t]) => t < C), A = v.tasks.filter(([t]) => t >= C);
  console.log(`main thread: ${s(T.reduce((n, [, d]) => n + d, 0))} s of tasks over 50 ms before the curtain; after it ${A.length} tasks, longest ${A.map(([, d]) => d).sort((a, b) => b - a).slice(0, 8).join(', ')} ms`);
  const k = new Map(); for (const [e, tr, de] of v.net) { const r = k.get(e) ?? k.set(e, [0, 0, 0]).get(e); r[0]++; r[1] += tr; r[2] += de; }
  console.log('over the net before the curtain: ' + [...k].sort((a, b) => b[1][1] - a[1][1]).slice(0, 12).map(([e, [n, tr, de]]) => `${n} ${e} ${(tr / 1e6).toFixed(1)} MB (${(de / 1e6).toFixed(1)} open)`).join(', '));
}
