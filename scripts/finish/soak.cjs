/**
 * FINISH LINE, the last gate: twenty minutes as the owner plays, and a verdict at the end.
 *
 *   node scripts/finish/soak.cjs --url=http://127.0.0.1:3490 [--minutes=20] [--size=wide] [--fresh] [--names=<build folder>] [--out=<dir>]
 *
 * The title, a flight, a jump every three minutes (night over Columbus and Manhattan, mountains, the airport, back again), turns, pulls, the
 * seat, the map, a photo. Real weather, real traffic, the screen's own clock, nothing pinned but the hour at each place.
 * It writes down every picture with its place, and every half minute what the browser's processes hold.
 *
 * PASS when, after the first minute and with no curtain down: no picture takes longer than 25 ms, 95 of 100 come within 17.5 ms, the memory in a
 * place on the last visit is within 10 % of the first, and there was no error. --names (a build with FLY_SOURCE_MAPS=1) says what every long
 * picture was busy with. A verdict on a PC that does other work says little about pictures, but memory and errors count on any.
 * The three seconds in which the map covers the world count as a curtain: the world rests there on purpose. --blobs: at the end, what the browser keeps for the page.
 * --fresh  an empty browser profile; without it the profile of earlier runs, as for somebody who has played before.
 */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { chromium } = require('playwright'), { execFileSync } = require('node:child_process');
const { sunFor, fastCores } = require('./pace-page.cjs'), { sample, named } = require('./pace-watch.cjs');
const a = Object.fromEntries(process.argv.slice(2).map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const url = a.url || 'http://127.0.0.1:3490', out = path.resolve(a.out || '.graphics-review/finish/soak'), MIN = Number(a.minutes || 20), LEG_S = Number(a.leg || 180), maps = typeof a.names === 'string' ? path.join(path.resolve(a.names), 'static', 'chunks') : null;
const [width, height] = String(a.size === 'wide' || !a.size ? '5120x1440' : a.size).split('x').map(Number);
// name: lat, lon, metres above the sea, heading, time of day by the height of the sun
const LEGS = [['columbus', 39.95, -83.01, 520, 10, 'night'], ['newyork', 40.70, -74.02, 420, 30, 'night'], ['smokies', 35.61, -83.48, 1900, 140, 'golden'], ['airport', 39.992, -82.862, 420, 275, 'golden'], ['newyork', 40.70, -74.02, 420, 30, 'golden'], ['yosemite', 37.72, -119.66, 2350, 76, 'forenoon'], ['columbus', 39.95, -83.01, 520, 10, 'night'], ['newyork', 40.70, -74.02, 420, 30, 'night']];
const med = (l, q = 0.5) => { const s = [...l].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) * q)] : NaN; };

(async () => {
  fastCores(a.cores || '0xFFFF'); await require('./slot.cjs').take('gpu'); fs.mkdirSync(out, { recursive: true });
  const dir = a.fresh ? fs.mkdtempSync(path.join(os.tmpdir(), 'soak-')) : path.join(out, 'profile');
  const ctx = await chromium.launchPersistentContext(dir, { channel: 'chrome', headless: !a.headed, viewport: { width, height }, deviceScaleFactor: 1, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-precise-memory-info'] });
  const page = await ctx.newPage(), errors = [], cdp = maps && await ctx.newCDPSession(page); let place = 'boot';
  const fault = (kind, text) => { const t = `${place}: ${kind} ${text.slice(0, 400)}`; if (!errors.includes(t)) { errors.push(t); console.log(`  ${t.slice(0, 240)}`); } };
  page.on('pageerror', (e) => fault('page error', e.stack || e.message)); page.on('console', (m) => { if (m.type() === 'error') fault('console', m.text()); }); page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(url)) fault(`answer ${r.status()}`, r.url()); });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false }); window.__flyNoInventory = true;
    try { for (const [k, v] of [['fly-quality-tier', 'ultra'], ['fly-sound-on', '0'], ['fly-frame-rate-v1', '60'], ['fly-controls-seen', '1'], ['fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } })]]) localStorage.setItem(k, v); } catch { /* first paint */ }
    // One line a drawn picture: when, how long after the last one, where, and whether a curtain was down.
    const S = window.__soak = { place: 'boot', rows: [] }; let last = 0, seen = -1;
    const tick = (t) => { const r = window.__fly, n = window.__gl?.__flyMainDraw?.frames ?? r?.framesRendered ?? -1; if (n !== seen) { if (last) S.rows.push([Math.round(t), +(t - last).toFixed(1), S.place, S.rest || r?.worldLoading || window.__flyBoot?.pct < 100 ? 1 : 0]); last = t; seen = n; } requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  });
  const T0 = Date.now(), min = () => (Date.now() - T0) / 60000, wait = (s) => page.waitForTimeout(s * 1000), key = async (k, s = 0.05) => { await page.keyboard.down(k); await wait(s); await page.keyboard.up(k); };
  const at = (name) => { place = name; return page.evaluate((n) => { window.__soak.place = n; let o = window.__fly?.engine?.object; while (o?.parent) o = o.parent; window.__gl = o?.__r3f?.root.getState().gl ?? window.__gl; }, name); };
  const flying = (s = 90) => page.waitForFunction(() => { const s = window.__flyStore?.getState(), r = window.__fly; return s?.phase === 'flying' && s.screen !== 'title' && r && !r.worldLoading; }, undefined, { timeout: s * 1000 });
  const rows = [], long = [], memory = [], KEPT = ['graphics', 'page', 'browser'];
  const weigh = async (where) => {
    const own = await page.evaluate(() => ({ heap: Math.round(performance.memory.usedJSHeapSize / 1048576), ...window.__gl?.info.memory, programs: window.__gl?.info.programs?.length })), m = { graphics: 0, page: 0, browser: 0, services: 0 };
    try { for (const l of execFileSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${dir}*' } | ForEach-Object { $t = if ($_.CommandLine -match '--type=([a-z-]+)') { $Matches[1] } else { 'browser' }; "$t $([int]($_.PrivatePageCount/1MB))" }`], { encoding: 'utf8' }).trim().split(/\r?\n/)) { const [t, v] = l.split(' '), k = t === 'gpu-process' ? 'graphics' : t === 'renderer' ? 'page' : 'browser'; m[k] += Number(v); if (t === 'utility') m.services += Number(v); } } catch { /* another system */ }
    const row = { min: +min().toFixed(1), place: where, ...m, ...own }; memory.push(row);
    console.log(`${row.min.toFixed(1).padStart(5)} min ${where.padEnd(9)} graphics ${m.graphics} MB, page ${m.page} (JavaScript ${own.heap}), browser ${m.browser} (its services ${m.services}); ${own.geometries} geometries, ${own.textures} textures, ${own.programs} programs`);
  };
  /** What the browser itself keeps for the page: every blob that is alive, by kind and size (chrome://blob-internals). */
  const blobs = async () => {
    const tab = await ctx.newPage(); await tab.goto('chrome://blob-internals/').catch((e) => console.log(`no list of blobs: ${e.message.split('\n')[0]}`)); await tab.waitForTimeout(1500);
    const text = await tab.evaluate(() => document.body.innerText); fs.writeFileSync(path.join(out, 'blobs.txt'), text); await tab.close();
    const sizes = [...text.matchAll(/Length:?\s*([\d,]+)/gi)].map((m) => Number(m[1].replaceAll(',', ''))); console.log(`blobs alive: ${sizes.length}, ${Math.round(sizes.reduce((x, y) => x + y, 0) / 1048576)} MB; blobs.txt has them all`);
  };
  /** Collects the pictures since the last call and names the long ones. */
  const gather = async (stop) => {
    const s = stop ? await stop() : null, got = await page.evaluate(() => window.__soak.rows.splice(0)); rows.push(...got);
    const slow = got.filter(([, d, , down]) => d > 26 && !down).sort((x, y) => y[1] - x[1]); if (!slow.length) return;
    long.push(...slow.map(([t, d, p]) => ({ min: +(t / 60000).toFixed(2), ms: Math.round(d), place: p })));
    if (s) { console.log(`  ${slow.length} long pictures in ${slow[0][2]}, the longest ${Math.round(slow[0][1])} ms`); named(s.profile, s.from, maps).tell(slow.slice(0, 4).map(([t, d]) => [t - d, d]), 4); }
  };
  const piece = async (seconds, act) => { const stop = maps ? await sample(page, cdp) : null, end = Date.now() + seconds * 1000; await act(end); const left = (end - Date.now()) / 1000; if (left > 0) await wait(left); await gather(stop); };

  await page.goto(`${url}/?graphicsReview=1`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => document.querySelector('[data-testid="title-screen"]')?.dataset.ready === 'true', undefined, { timeout: 240000 }); await at('title'); console.log(`title after ${(min() * 60).toFixed(0)} s`);
  await piece(12, async () => {}); await page.getByTestId('title-fly-here').click({ timeout: 60000 }); await flying(); await at('first'); const minuteZero = await page.evaluate(() => performance.now()); console.log(`in the air after ${(min() * 60).toFixed(0)} s`);
  await piece(30, async () => { await wait(8); await key('d', 2); await key('a', 2); await key('ArrowDown', 1.5); });
  for (let i = 0; min() < MIN; i++) {
    const [name, lat, lon, altM, deg, time] = LEGS[i % LEGS.length], sun = await sunFor([lat, lon], time, a.date), end = Date.now() + LEG_S * 1000;
    await at(name); await page.evaluate(([la, lo, al, h, s]) => { window.__flySunOverride = s; window.__fly.warpToGeo(la, lo, { altM: al, headingRad: (h * Math.PI) / 180 }); }, [lat, lon, altM, deg, sun]); await wait(1.5);
    await flying().catch(() => fault('curtain', 'still down after 90 s'));
    for (let n = 0; Date.now() < end && min() < MIN; n++) {
      await piece(20, async (until) => {
        if (n === 1) { await key('4'); await wait(4); await key('a', 1.5); await key('4'); } if (n === 3 && i % 3 === 0) { await page.evaluate(() => { window.__soak.rest = true; }); await key('m'); await wait(3); await key('Escape'); await wait(1); await page.evaluate(() => { window.__soak.rest = false; }); } if (n === 4 && i % 3 === 1) { await key('p'); await wait(3); await key('Escape'); }
        for (let k = n % 2 ? 'a' : 'd'; Date.now() < until - 6000; k = k === 'd' ? 'a' : 'd') { await key(k, 2.2); await wait(1); if (await page.evaluate(() => window.__fly.flight.agl < 220)) await key('ArrowDown', 1.6); await wait(1.4); }
      });
      if (n % 2 === 1) await weigh(name);
    }
    fs.writeFileSync(path.join(out, 'soak.json'), JSON.stringify({ at: new Date(T0).toISOString(), url, size: `${width}x${height}`, memory, long, errors }, null, 1));
  }
  if (a.blobs) await blobs();
  await weigh(place); await page.screenshot({ path: path.join(out, 'end.jpg'), type: 'jpeg', quality: 85, timeout: 60000 }).catch(() => {});

  // The verdict
  const played = rows.filter(([t, , , down]) => t > minuteZero + 60000 && !down).map(([, d]) => d), over = played.filter((d) => d > 26), p95 = med(played, 0.95), lines = [], say = (ok, text) => lines.push(`${ok ? 'PASS' : 'FAIL'}  ${text}`);
  say(over.length === 0, `${over.length} of ${played.length} pictures took longer than 25 ms after the first minute${over.length ? `, the longest ${Math.round(Math.max(...over))} ms` : ''}`);
  say(p95 <= 17.5, `95 of 100 pictures came within ${p95.toFixed(1)} ms (17.5 allowed), the middle one after ${med(played).toFixed(1)}`);
  for (const k of KEPT) { const by = new Map(); for (const m of memory) (by.get(m.place) ?? by.set(m.place, []).get(m.place)).push(m[k]); const grown = [...by].filter(([, l]) => l.length > 3).map(([p, l]) => [p, l[1], l.at(-1)]).filter(([, x, y]) => y > x * 1.1 + 60); say(grown.length === 0, `memory of the ${k}: at most ${Math.max(...memory.map((m) => m[k]))} MB${grown.map(([p, x, y]) => `; ${p} grew from ${x} to ${y}`).join('')}`); }
  say(errors.length === 0, `${errors.length} errors`);
  const verdict = lines.every((l) => l.startsWith('PASS')) ? 'READY' : 'NOT READY', text = `${verdict}: ${min().toFixed(0)} minutes at ${width}x${height}, ${url}, ${new Date(T0).toISOString()}\n${lines.join('\n')}\n`;
  fs.writeFileSync(path.join(out, 'soak.json'), JSON.stringify({ at: new Date(T0).toISOString(), url, size: `${width}x${height}`, verdict, lines, memory, long, errors, rows }, null, 1)); fs.writeFileSync(path.join(out, 'VERDICT.txt'), text); console.log(`\n${text}`);
  await ctx.close(); if (a.fresh) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  process.exit(verdict === 'READY' ? 0 : 1);
})().catch((e) => { console.error('FAIL', e.stack || e.message); process.exit(1); });
