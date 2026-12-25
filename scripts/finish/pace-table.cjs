/**
 * PACE: the table of the truth. What a frame in flight costs at the owner's size, place by place and area by area.
 *
 *   node scripts/finish/pace-table.cjs --port=3509 [--runs=nyclow@golden,powelllow@night] [--size=wide] [--secs=8] [--calm] [--unlocked] [--fresh] [--out=<dir>]
 *   node scripts/finish/pace-table.cjs --from=<dir>/table.json,<dir>/table-2.json      writes TABLE.md again
 *
 * One visit through the title with real weather, real traffic and the screen's own clock. In each place, once everything has arrived:
 * --secs seconds of turns, climbs and dives as shipped (60 pictures a second), as many at the rate of the screen, and as many again with the
 * sampler on for the areas and the names of the long frames. A time of day stands for the sun's height at that place.
 * The browser keeps its profile between runs, as for somebody who has played before; --fresh takes a new one.
 * --unlocked  no waiting for the screen: how many frames could be made. --calm  baseline weather, no traffic.
 * For a quiet PC: run it once on a busy one first, so that shaders and tiles are in the caches.
 * The build must be one with FLY_SOURCE_MAPS=1 for the areas (tools/build.sh in the PACE folder).
 */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { chromium } = require('playwright'), { execFileSync } = require('node:child_process');
const { POSES, sunFor, fastCores, metrics, fly, root } = require('./pace-page.cjs'), { analyse, areasOf, between, startOf } = require('./pace-names.cjs');
const a = Object.fromEntries(process.argv.slice(2).map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const HOME = path.join(root, '../../../.graphics-review/finish/pace'), out = path.resolve(a.out || path.join(HOME, 'table')), port = a.port || 3509;
const [width, height] = String(a.size === 'wide' || !a.size ? '5120x1440' : a.size).split('x').map(Number), SECS = Number(a.secs || 8), maps = path.join(root, `.next-serve${port}`, 'static', 'chunks');
POSES.kcmh = [39.992, -82.862, 420, 275, 120]; POSES.nycown = [40.7205, -74.0225, 975, 39, 180];
const RUNS = String(a.runs || 'nyclow@golden,nycown@golden,powelllow@night,kcmh@golden,yosemite@forenoon,rio@golden').split(',').map((s) => { const [place, time = 'noon'] = s.split('@'); return { place, time }; });
const med = (l, q = 0.5) => { const s = [...l].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) * q)] : NaN; }, r1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');

// The budget of FLY_FINISH_LINE.md section 6, main thread. An area shares its line with those named in it.
const BUDGET = [['Ground, water, trees, streets, homes, airports', 1.6, ['LAND', 'NATURE', 'HOMES', 'AIRPORTS', 'land (older layers)', 'nature (older layers)', 'airports (older layers)']],
  ['City and landmarks', 1.2, ['CITY', 'LANDMARKS', 'city (older layers)', 'landmarks (older layers)']], ['Sky, clouds, weather', 0.3, ['SKY', 'light and sky (older layers)']], ['Image', 0.4, ['IMAGE']], ['Sun shadows, bounced light', 0.8, ['LIGHT']],
  ['Aircraft, traffic, effects', 0.8, ['AIRCRAFT', 'EFFECTS', 'aircraft (older layers)']], ['Cockpit', 0.4, ['COCKPIT']], ['Flight, camera, sound, activities', 0.7, ['FLIGHT', 'PHYSICS', 'GAME', 'flight (older layers)', 'sound']], ['Screens and flight display', 0.6, ['SCREENS', 'screens (older layers)']],
  ['Renderer and streaming', 3.0, ['PACE', 'FINISH (shared)', 'the ground (tiles)', 'nobody', 'garbage', 'other']]];

/* ---- in the page --------------------------------------------------------- */
function before({ sun, calm }) {
  Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false });
  Object.assign(window, { __flySunOverride: sun, __flyNoInventory: true, __flyBoostInfinite: true }); if (calm) window.__flyWeatherOverride = 'baseline';
  try { for (const [k, v] of [['fly-quality-tier', 'ultra'], ['fly-sound-on', '0'], ['fly-frame-rate-v1', '60'], ['fly-controls-seen', '1'], ['fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } })]]) localStorage.setItem(k, v); localStorage.removeItem('fly-image-scale'); } catch { /* first paint */ }
  // The game times the graphics card itself (image/scale.js); every answer is kept here.
  const T = window.__truth = { on: false, at: [], gpu: [], long: [] }, P = WebGL2RenderingContext.prototype, ask = P.getQueryParameter;
  P.getQueryParameter = function (q, what) { const v = ask.call(this, q, what); if (what === 0x8866 && T.on) T.gpu.push(v / 1e6); return v; };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) T.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch { /* not here */ }
  let last = -1; const tick = (t) => { const n = window.__gl?.__flyMainDraw?.frames ?? window.__fly?.framesRendered; if (n !== last && T.on) T.at.push(t); last = n; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
}
/** Turns both ways, a pull and a dive, the same in every place; never into the ground. */
function pilot(secs) {
  const f = window.__fly.flight, t0 = performance.now(), h = window.__hold; h.free = true;
  window.__steer = () => { const t = ((performance.now() - t0) / 1000 / secs) * 10; const [turn, pitch] = t < 2.5 ? [.8, .1] : t < 5 ? [-.8, .15] : t < 7 ? [0, .55] : [.9, -.25]; h.turn = turn; h.pitch = f.agl < 130 ? .6 : pitch; if (h.free) requestAnimationFrame(window.__steer); }; window.__steer();
}
const missing = () => {
  const r = window.__fly, l = r.worldLoading ? ['curtain'] : [];
  if (!r.terraStats?.sharp) l.push('sharp ground');
  for (const k of ['satBuildings', 'satSkyline', 'satRoads', 'satVeg']) if (['queued', 'building', 'births', 'dying'].some((f) => Number(r[k]?.stats?.[f] || 0) !== 0)) l.push(k);
  if (window.__gl.__flyMainDraw?.preflight?.heldObjects) l.push('programs'); return [...l, ...(r.arrivals?.missing(null) ?? [])];
};

/* ---- the run ------------------------------------------------------------- */
async function measure() {
  fastCores(a.cores || '0xFFFF'); await require('./slot.cjs').take('gpu'); fs.mkdirSync(out, { recursive: true });
  const dir = a.fresh ? fs.mkdtempSync(path.join(os.tmpdir(), 'pace-table-')) : path.join(HOME, 'profile-warm'), T0 = Date.now(), sec = () => ((Date.now() - T0) / 1000).toFixed(0).padStart(3);
  const ctx = await chromium.launchPersistentContext(dir, { channel: 'chrome', headless: true, viewport: { width, height }, deviceScaleFactor: 1, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-precise-memory-info', ...(a.unlocked ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });
  const page = await ctx.newPage(), errors = [], result = { at: new Date().toISOString(), size: `${width}x${height}`, unlocked: !!a.unlocked, calm: !!a.calm, secs: SECS, runs: [], errors };
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  if (a.pace) await page.addInitScript((o) => { window.__flyFinishPaceOverride = o; }, JSON.parse(a.pace)); // --pace='{"dive":true}': PACE's own switches, for a pair on one build
  await page.addInitScript(before, { sun: await sunFor(POSES[RUNS[0].place], RUNS[0].time, a.date), calm: !!a.calm });
  if (a.calm) await page.route('**/api/aircraft?**', (r) => r.fulfill({ json: { ac: [], now: Date.now(), total: 0, source: 'review' } }));
  await page.goto(`http://127.0.0.1:${port}/?graphicsReview=1${a.flags ? `&flags=${a.flags}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => document.querySelector('[data-testid="title-screen"]')?.dataset.ready === 'true', undefined, { timeout: 180000 }); console.log(`${sec()} s  title`);
  await page.getByTestId('title-fly-here').click({ timeout: 60000 }); await page.waitForFunction(() => { const s = window.__flyStore?.getState(), r = window.__fly; return s?.phase === 'flying' && s.screen !== 'title' && r && !r.worldLoading; }, undefined, { timeout: 120000 }); console.log(`${sec()} s  in the air`);
  const cdp = await ctx.newCDPSession(page); await cdp.send('Performance.enable', { timeDomain: 'threadTicks' }); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 });

  const pass = async (native, sampled) => {
    await page.evaluate((free) => { const F = window.__flyFrame; if (free) F.cadenceState().displayHz = 60; else F.cadenceState().displayHz = 120; F.setFrameCadence(free ? '30' : 'display'); F.setFrameCadence(free ? 'display' : '60'); }, native);
    await page.evaluate(pilot, SECS + 0.6); await page.waitForTimeout(600); // the first turn stands before the clock starts
    const g0 = native ? NaN : graphicsMs(dir), w0 = Date.now();
    if (sampled) await cdp.send('Profiler.start');
    await page.evaluate(() => { const T = window.__truth; T.at = []; T.gpu = []; T.on = true; }); const m0 = await metrics(cdp); await page.waitForTimeout(SECS * 1000); const m1 = await metrics(cdp);
    const t = await page.evaluate(function paceMark() { const T = window.__truth, s = window.__flyStats?.image, t = performance.now(); T.on = false; window.__hold.free = false; while (performance.now() - t < 8); return { at: T.at, gpu: T.gpu, scale: s?.scale, image: s && { scale: s.scale, render: s.render, gpuMs: s.gpuMs, targetMs: s.targetMs, changes: s.changes, effects: s.effects }, mark: t }; }), prof = sampled ? (await cdp.send('Profiler.stop')).profile : null;
    const n = Math.max(1, t.at.length), iv = t.at.slice(1).map((x, i) => x - t.at[i]), per = (k) => ((m1[k] - m0[k]) * 1000) / n;
    const row = { frames: n, fps: n / SECS, med: med(iv), p95: med(iv, 0.95), worst: Math.max(...iv), over25: iv.filter((x) => x > 26).length, over50: iv.filter((x) => x > 51).length, main: per('ThreadTime'), script: per('ScriptDuration'), page: per('LayoutDuration') + per('RecalcStyleDuration'), gpu: med(t.gpu), gpu95: med(t.gpu, 0.95), scale: t.scale, image: t.image };
    if (!native) { const g1 = graphicsMs(dir); row.graphicsBusy = (g1 - g0) / (Date.now() - w0); } // share of one core
    if (!prof) return row;
    const A = analyse(prof, n, maps), from = startOf(prof, 'paceMark', t.mark); row.areas = Object.fromEntries([...areasOf(A, prof, n)].filter(([k]) => k !== 'idle').map(([k, e]) => [k, { ms: +e.ms.toFixed(3), by: [...e.by].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([l, v]) => [+v.toFixed(3), l.replace(/\s+/g, ' ').slice(0, 90)]) }]));
    row.slow = iv.map((d, i) => [d, i]).filter(([d]) => d > 26).sort((x, y) => y[0] - x[0]).slice(0, 5).map(([d, i]) => ({ ms: Math.round(d), did: between(A, prof, from, t.at[i], t.at[i + 1], 0.1, 30) }));
    return row;
  };
  for (const r of RUNS) {
    await page.evaluate((s) => { window.__flySunOverride = s; }, await sunFor(POSES[r.place], r.time, a.date)); await page.evaluate(fly, POSES[r.place]); await page.waitForTimeout(700);
    const t0 = Date.now(); let last = [], late = []; for (;;) { late = await page.evaluate(missing); if (late.length === 0 || Date.now() - t0 > Number(a.world || 40000)) break; last = late; await page.waitForTimeout(250); }
    const run = { ...r, there: (Date.now() - t0) / 1000, last, late }; await page.waitForTimeout(1500);
    for (const [name, native, sampled] of [['shipped', false, false], ['native', true, false], ['sampled', true, true]]) if (!a.only || String(a.only).includes(name)) { if (name !== 'shipped') { await page.evaluate(fly, POSES[r.place]); await page.waitForTimeout(1800); await page.waitForFunction(() => !window.__fly.worldLoading, undefined, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(700); } run[name] = await pass(native, sampled); }
    // A pass ends with the aircraft put back to its start in one frame, which no player can do: the ground needs a moment to notice.
    if (a.shot) await page.waitForTimeout(3000);
    if (a.shot) await page.screenshot({ path: path.join(out, `${r.place}-${r.time}.jpg`), type: 'jpeg', quality: 86, timeout: 60000 }).catch(() => {});
    result.runs.push(run); fs.writeFileSync(path.join(out, 'table.json'), JSON.stringify(result, null, 1)); tell(run, sec());
  }
  result.long = await page.evaluate(() => window.__truth.long.filter(([, d]) => d > 100)); result.heap = await page.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1048576));
  result.memory = memoryOf(dir); fs.writeFileSync(path.join(out, 'table.json'), JSON.stringify(result, null, 1)); console.log(`${sec()} s  done, ${errors.length} errors ${errors[0] ?? ''}`, JSON.stringify(result.memory));
  await ctx.close(); if (a.fresh) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  return result;
}
/** Processor time this browser's graphics process has used so far, ms: it carries out what the page hands over, on one thread. */
function graphicsMs(dir) {
  try { return Number(execFileSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${path.basename(dir)}*' -and $_.CommandLine -like '*--type=gpu-process*' } | ForEach-Object { ($_.KernelModeTime + $_.UserModeTime) / 10000 }`], { encoding: 'utf8' }).trim().split(/\r?\n/)[0]); } catch { return NaN; }
}
/** What the processes of this browser hold, MB of their own. */
function memoryOf(dir) {
  try { const s = execFileSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${path.basename(dir)}*' } | ForEach-Object { $t = if ($_.CommandLine -match '--type=([a-z-]+)') { $Matches[1] } else { 'browser' }; "$t $([int]($_.PrivatePageCount/1MB))" }`], { encoding: 'utf8' }); const m = {}; for (const l of s.trim().split(/\r?\n/)) { const [k, v] = l.split(' '); if (k !== 'crashpad-handler') m[k] = (m[k] || 0) + Number(v); } return m; } catch { return {}; }
}
function tell(r, at) {
  const line = (n, x) => x && console.log(`      ${n.padEnd(8)} ${r1(x.fps)} pictures a second, every ${r1(x.med)} ms, p95 ${r1(x.p95)}, worst ${r1(x.worst)}, over 25 ms ${x.over25}; main thread ${r1(x.main)} ms (page ${r1(x.page)}), graphics ${r1(x.gpu)} (p95 ${r1(x.gpu95)}) at scale ${x.scale}${x.graphicsBusy ? `; graphics process ${(x.graphicsBusy * 100).toFixed(0)} % of a core` : ''}`);
  console.log(`${at} s  ${r.place} ${r.time}: there after ${r1(r.there)} s, last ${r.last.join('+') || '-'}${r.late.length ? `, NEVER ${r.late.join('+')}` : ''}`); line('shipped', r.shipped); line('native', r.native); line('sampled', r.sampled);
  if (r.sampled) { console.log(`      ${Object.entries(r.sampled.areas).sort((x, y) => y[1].ms - x[1].ms).slice(0, 16).map(([k, e]) => `${k} ${e.ms.toFixed(2)}`).join(', ')}`); for (const s of r.sampled.slow) console.log(`      ${s.ms} ms: ${s.did.map(([ms, k]) => `${ms} ${k.replace(/\s+/g, ' ').slice(0, 70)}`).slice(1, 7).join(' > ')}`); }
}

/* ---- the table ----------------------------------------------------------- */
function write(results) {
  const runs = results.flatMap((x) => x.runs), head = (l) => `| ${l.join(' | ')} |`, rows = [], b = (v, max, s = r1(v)) => (v > max ? `**${s}**` : s), x0 = results[0];
  rows.push(`# What a frame costs, ${x0.at.slice(0, 16).replace('T', ' ')} UTC, ${x0.size}`, '', 'Bold is over the budget. Eight seconds of turns, a climb and a dive in every place; real weather and traffic.', '', head(['', 'budget', ...runs.map((r) => `${r.place} ${r.time}`)]), head(['---', '---', ...runs.map(() => '---')]));
  const line = (name, budget, f) => rows.push(head([name, budget, ...runs.map(f)]));
  line('as shipped: every, ms', '16.7', (r) => b(r.shipped?.med, 17.5)); line('as shipped: worst', '25', (r) => b(r.shipped?.worst, 26)); line('as shipped: pictures over 25 ms', '0', (r) => b(r.shipped?.over25, 0, String(r.shipped?.over25)));
  line('screen\'s rate: pictures a second', '120', (r) => (r.native?.fps < 114 ? `**${Math.round(r.native.fps)}**` : String(Math.round(r.native?.fps)))); line('screen\'s rate: p95', '8.3', (r) => b(r.native?.p95, 9)); line('screen\'s rate: worst', '25', (r) => b(r.native?.worst, 26));
  line('graphics card, ms (p95)', '8', (r) => `${b(r.native?.gpu, 8)} (${r1(r.native?.gpu95)}) x${r.native?.scale}`); line('main thread, ms', '8', (r) => b(r.native?.main, 8));
  const of = (r, names) => names.reduce((n, k) => n + (k === 'other' ? Object.entries(r.sampled?.areas ?? {}).filter(([x]) => x.startsWith('other:')).reduce((m, [, e]) => m + e.ms, 0) : r.sampled?.areas?.[k]?.ms ?? 0), 0);
  for (const [name, ms, names] of BUDGET) line(name, ms.toFixed(1), (r) => b(of(r, names), ms, of(r, names).toFixed(2)));
  line('the browser itself (page, commit)', '-', (r) => of(r, ['the browser itself']).toFixed(2)); line('standing after a jump, s', '8', (r) => b(r.there, 8));
  rows.push('', '## The areas one by one', '', head(['', ...runs.map((r) => `${r.place} ${r.time}`)]), head(['---', ...runs.map(() => '---')]));
  const all = new Map(); for (const r of runs) for (const [k, e] of Object.entries(r.sampled?.areas ?? {})) all.set(k, Math.max(all.get(k) ?? 0, e.ms));
  for (const [k, top] of [...all].sort((x, y) => y[1] - x[1])) if (top > 0.05) rows.push(head([k, ...runs.map((r) => (r.sampled?.areas?.[k]?.ms ?? 0).toFixed(2))]));
  rows.push('', '## What costs most in each', ''); for (const [k, top] of [...all].sort((x, y) => y[1] - x[1])) if (top > 0.25) { const r = runs.reduce((x, y) => ((y.sampled?.areas?.[k]?.ms ?? 0) > (x.sampled?.areas?.[k]?.ms ?? 0) ? y : x)); rows.push(`- ${k} (${r.place}): ${r.sampled.areas[k].by.slice(0, 4).map(([ms, l]) => `${ms.toFixed(2)} ${l}`).join('; ')}`); }
  rows.push('', '## Pictures that took over 25 ms, sampled', ''); for (const r of runs) for (const s of r.sampled?.slow ?? []) rows.push(`- ${r.place}, ${s.ms} ms: ${s.did.slice(1, 6).map(([ms, l]) => `${ms} ${l.replace(/\s+/g, ' ')}`).join(' > ')}`);
  rows.push('', `Memory at the end, MB: ${results.map((x) => JSON.stringify(x.memory)).join(' ')}. Errors: ${results.reduce((n, x) => n + x.errors.length, 0)}.`);
  fs.writeFileSync(path.join(HOME, 'TABLE.md'), rows.join('\n') + '\n'); console.log(`-> ${path.join(HOME, 'TABLE.md')}`);
}

(async () => { write(a.from ? String(a.from).split(',').map((f) => JSON.parse(fs.readFileSync(f, 'utf8'))) : [await measure()]); process.exit(0); })().catch((e) => { console.error('FAIL', e.stack || e.message); process.exit(1); });
