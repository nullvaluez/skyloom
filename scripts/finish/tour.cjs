/** FINISH LINE walk through the whole game, as a player goes: title, first minute, hangar, map, runway, lounge and back.
 *
 *   node scripts/finish/tour.cjs --url=http://127.0.0.1:3490 --out=<dir> [--size=2560x720] [--steps=title,fly,...] [--fresh] [--calm] [--cold] [--names=<build folder>]
 *
 * Everything runs as shipped: real weather, real traffic, the real hour, no pins (--calm: baseline weather, no traffic). --fresh is
 * somebody who has never played. Each step leaves a picture and lines with the times between drawn pictures, apart for the time behind a
 * curtain, the ten seconds after it and all later ones, with memory and errors. A step that cannot be done is a FAIL and the walk goes on. report.json holds it all, with every long frame and its step.
 *
 * --names=.next: what the page did in every task over 100 ms, by function, and the programs a frame waited for. The build must be
 * one with FLY_SOURCE_MAPS=1; the folder is the one its server serves. --over=50 lowers the bar.
 * --why: what every curtain waited for, second by second, and what came over the net meanwhile.
 * --stay=20: seconds in each place after its picture, turning one way and the other. --gpu: the shaders that were compiled twice and held everything up, with the reason. --hold: the ground keeps its light program
 * until the step "ground", which films the change to the full one.
 * --card: after each place, what lies on the graphics card and who asked for it (with --names).
 * --cold: an empty browser profile and a graphics driver that has never seen one of our programs, as on a player's first visit.
 * --at=2026-12-25T09:30-05:00: the page's clock starts there instead of now (the weather and the traffic stay today's).
 */
const { chromium } = require('playwright');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { watch, sample, named, graphics, askers, blind, filmFade, fadeReport } = require('./pace-watch.cjs'), { ledger, tellLedger } = require('./pace-ledger.cjs');
const a = Object.fromEntries(process.argv.slice(2).map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const url = a.url || 'http://127.0.0.1:3490', out = path.resolve(a.out || '.graphics-review/finish/tour');
const [width, height] = String(a.size === 'wide' ? '5120x1440' : a.size || '2560x720').split('x').map(Number);
const report = { url, size: `${width}x${height}`, fresh: !!a.fresh, steps: [], errors: [] };
fs.mkdirSync(out, { recursive: true });

const PLACES = { newyork: [40.70, -74.02, 420, 30], carrier: [40.468, -73.728, 260, 137], smokies: [35.61, -83.48, 1900, 140], columbus: [39.95, -83.01, 520, 10], yosemite: [37.72, -119.66, 2350, 76], tokyo: [35.67, 139.73, 650, 20], alps: [46.5935, 7.9091, 2700, 185], ocean: [21.6, -160.2, 300, 60], sahara: [25.2, 8.6, 1500, 80], paris: [48.853, 2.286, 420, 57], rio: [-22.94, -43.14, 700, 260], sydney: [-33.86, 151.24, 420, 270], powell: [40.165, -83.08, 340, 20], airport: [39.992, -82.862, 420, 275], midtown: [40.7441, -73.9866, 230, 26], hongkong: [22.284, 114.172, 480, 250], dubai: [25.18, 55.285, 480, 215], london: [51.503, -0.112, 420, 280] };

(async () => {
  await require('./slot.cjs').take('gpu');
  const launch = { channel: 'chrome', headless: !a.headed, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-gpu-benchmarking', '--enable-precise-memory-info'] }, view = { viewport: { width, height }, deviceScaleFactor: 1 };
  const home = a.cold ? fs.mkdtempSync(path.join(os.tmpdir(), 'tour-')) : null, browser = home ? await chromium.launchPersistentContext(home, { ...launch, ...view }) : await chromium.launch(launch);
  const page = await browser.newPage(home ? undefined : view), maps = typeof a.names === 'string' ? path.join(path.resolve(a.names), 'static', 'chunks') : null, cdp = maps && await page.context().newCDPSession(page);
  if (maps || a.cold || a.gpu || a.hold) await page.addInitScript(watch, { salt: a.cold ? Math.floor(Math.random() * 1e6) + 1 : 0, title: true, quality: 'ultra', live: true, fade: !!a.hold });
  if (a.card) await page.addInitScript(ledger);
  const gpu = a.gpu ? await graphics(page, cdp ?? await page.context().newCDPSession(page)) : null;
  let step = 'boot';
  const fault = (kind, text) => { const e = { step, kind, text: text.slice(0, 700) }; if (!report.errors.some((x) => x.text === e.text)) { report.errors.push(e); console.log(`  ${kind} in ${step}: ${e.text.slice(0, 220)}`); } };
  page.on('pageerror', (e) => fault('page error', e.stack || e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /program not valid|Shader Error|INVALID_(OPERATION|VALUE|ENUM)/.test(m.text())) fault('console', m.text()); }); // a program that does not link is only a warning to Chrome, and the thing it draws is missing
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(url)) fault(`answer ${r.status()}`, r.url()); });
  if (a.at) await page.addInitScript((shift) => { const D = Date; window.Date = class extends D { constructor(...x) { if (x.length) super(...x); else super(D.now() + shift); } static now() { return D.now() + shift; } }; }, Date.parse(a.at) - Date.now());
  await page.addInitScript(({ fresh, calm }) => {
    Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false });
    window.__flyNoInventory = true; // the review's list of the whole scene, every two seconds, that no player has
    if (calm) window.__flyWeatherOverride = 'baseline';
    try {
      localStorage.setItem('fly-quality-tier', 'ultra');
      localStorage.setItem('fly-sound-on', '0');
      if (!fresh) { localStorage.setItem('fly-controls-seen', '1'); localStorage.setItem('fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } })); }
    } catch { /* first paint of an empty document */ }
    // part 0: behind a curtain, 1: the ten seconds after it, 2: later. Where the world is not drawn (hangar) every frame of the page counts.
    const rec = window.__tour = { step: 'boot', frames: [], long: [], opened: [] };
    let last = 0, drawn = 0, seen = -1, opened = 0, down = true, gl = null;
    const tick = (t) => {
      const r = window.__fly, covered = !r || r.worldLoading === true || (window.__flyBoot?.pct ?? 0) < 100;
      if (!gl && r?.engine?.object) { let o = r.engine.object; while (o.parent) o = o.parent; gl = o.__r3f?.root.getState().gl ?? null; }
      if (down && !covered) { opened = t; rec.opened.push([rec.step, Math.round(t)]); } down = covered;
      const n = gl?.__flyMainDraw?.frames ?? -1, world = n !== seen; if (world || t - drawn > 1500) {
        const dt = t - (world && drawn && t - drawn < 8000 ? drawn : last); if (last) { const part = covered ? 0 : t - opened < 10000 ? 1 : 2; rec.frames.push([dt, part]); if (dt > 100) rec.long.push([rec.step, Math.round(t), Math.round(dt), part]); } if (world) drawn = t; seen = n; }
      last = t; requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, { fresh: !!a.fresh, calm: !!a.calm });
  // --why: during every curtain, twice a second, who is still missing and how much each engine has in hand; and what came over the net.
  if (a.why) await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(20000); const W = window.__why = { rows: [], from: 0 }, n = (o, k) => Number(o?.stats?.[k] || 0);
    setInterval(() => { const r = window.__fly; if (!r) return; const down = r.worldLoading === true; if (down && !W.down) { W.rows = []; W.from = performance.now(); } W.down = down; if (!down) return; const e = r.engine;
      W.rows.push([Math.round(performance.now() - W.from), (r.worldReadiness?.blocking ?? []).join('+') || (window.__flyStats?.oneReveal?.missing ?? []).join('+') || '-', `z${r.terraStats?.camTileZ ?? 0}/${r.terraStats?.targetZ ?? 0} ${e?.downloading ?? 0} down`, `city ${n(r.satBuildings, 'queued')}/${n(r.satBuildings, 'building')}/${n(r.satBuildings, 'ready')}`, `far ${n(r.satSkyline, 'queued')}/${n(r.satSkyline, 'building')}/${n(r.satSkyline, 'ready')}`, `roads ${n(r.satRoads, 'queued')}/${n(r.satRoads, 'building')}`]); }, 500);
  });
  if (a.calm) await page.route('**/api/aircraft?**', (r) => r.fulfill({ json: { ac: [], now: Date.now(), total: 0, source: 'review' } }));

  const wait = (sec) => page.waitForTimeout(sec * 1000);
  const until = (fn, sec, arg) => page.waitForFunction(fn, arg, { timeout: sec * 1000 });
  const key = async (k, sec = 0.05) => { await page.keyboard.down(k); await wait(sec); await page.keyboard.up(k); };
  const click = (id) => page.evaluate((t) => { const e = document.querySelector(`[data-testid="${t}"]`); if (!e) throw Error(`no ${t}`); e.focus(); e.click(); }, id);
  const flying = (sec = 60) => until(() => { const s = window.__flyStore?.getState(), r = window.__fly; return s && s.phase === 'flying' && !s.hangarOpen && s.screen !== 'title' && r && !r.worldLoading; }, sec);
  const why = async () => {
    const w = await page.evaluate(() => { const W = window.__why, end = W.from + (W.rows.at(-1)?.[0] ?? 0), by = new Map(), mid = (l) => l.sort((x, y) => x - y)[l.length >> 1]; for (const e of performance.getEntriesByType('resource')) { if (e.startTime < W.from || e.startTime > end) continue; const u = new URL(e.name), k = `${u.host.replace('127.0.0.1', 'us')}${u.host.startsWith('127') ? u.pathname.split('/').slice(0, 4).join('/') : ''}`, g = by.get(k) ?? by.set(k, { n: 0, bytes: 0, held: [], took: [], first: 1e9, last: 0 }).get(k); g.n++; g.bytes += e.transferSize || e.encodedBodySize; g.held.push((e.requestStart || e.startTime) - e.startTime); g.took.push(e.responseEnd - (e.requestStart || e.startTime)); g.first = Math.min(g.first, e.startTime - W.from); g.last = Math.max(g.last, e.responseEnd - W.from); } return { rows: W.rows, net: [...by].map(([k, g]) => [k, g.n, +(g.bytes / 1e6).toFixed(1), Math.round(mid(g.held)), Math.round(mid(g.took)), Math.round(g.first), Math.round(g.last)]).sort((x, y) => y[1] - x[1]).slice(0, 14) }; });
    w.rows.filter((r, i, l) => i === 0 || i === l.length - 1 || r[0] - l[i - 1][0] > 0 && i % 3 === 0).forEach(([t, ...x]) => console.log(`       ${(t / 1000).toFixed(1).padStart(5)} s  ${x.slice(1).join('  ')}  waits for ${x[0]}`));
    for (const [k, count, mb, held, took, first, last] of w.net) console.log(`       net ${String(count).padStart(4)} x ${k.padEnd(44)} ${mb} MB, each waited ${held} ms and took ${took}, from ${(first / 1000).toFixed(1)} to ${(last / 1000).toFixed(1)} s`);
  };
  const warp = async (name) => { const [lat, lon, altM, deg] = PLACES[name]; await page.evaluate(([la, lo, al, h]) => window.__fly.warpToGeo(la, lo, { altM: al, headingRad: h * Math.PI / 180 }), [lat, lon, altM, deg]); await wait(1.5); await flying(90); if (a.why) await why(); };
  let n = 0;
  const shot = async (name) => { const f = `${String(n++).padStart(2, '0')}-${name}.jpg`; await page.screenshot({ path: path.join(out, f), type: 'jpeg', quality: 88, timeout: 90000 }); return f; };

  const STEPS = {
    async title() { await until(() => document.querySelector('[data-testid="title-screen"]')?.dataset.ready === 'true', 180); await wait(6); await shot('title'); },
    async next() { await click('title-tour-next'); await until(() => document.querySelector('[data-testid="title-screen"]')?.dataset.shade === 'up', 90).catch(() => {}); await wait(4); await shot('title-next'); },
    async fly() { await click('title-fly-here'); await wait(1); await shot('takeover'); await flying(); await wait(5); await shot('first-seconds'); await wait(9); await shot('first-minute'); },
    async ground() { await warp('newyork'); await wait(4); await shot('ground-light'); fadeReport(await page.evaluate(filmFade), out); await shot('ground-full'); await wait(3); },
    async turn() { await key('d', 2.2); await shot('turn-right'); await key('a', 2.2); await key('ArrowDown', 1.6); await shot('pull'); await wait(2); },
    async seat() { await key('4'); await wait(3.5); await shot('seat'); await key('a', 1.2); await shot('seat-turn'); await key('4'); await wait(2); },
    async replay() { await key('r'); await wait(5); await shot('replay'); await wait(5); await shot('replay-later'); await key('Escape'); await wait(2); },
    async photo() { await key('p'); await wait(3); await shot('photo'); await key('Escape'); await wait(1.5); },
    async map() { await key('m'); await wait(4); await shot('map'); await key('Escape'); await wait(1.5); },
    async mapfly() { await key('m'); await wait(3); await page.keyboard.type('Sydney', { delay: 90 }); await wait(1.2); await shot('map-typed'); await key('Enter'); await wait(2.5); await shot('map-chosen'); await key('Enter'); await wait(3); await shot('map-way'); await flying(90); await wait(4); await shot('map-there'); },
    async journal() { await key('l'); await wait(2.5); await shot('journal'); await key('Escape'); await wait(1.5); },
    async pause() { await key('Escape'); await wait(2.5); await shot('pause'); await key('Escape'); await wait(1.5); },
    async runway() { if (!await page.evaluate(() => window.__fly.beginDeparture('airliner', 'KCMH', 'runway'))) throw Error('no departure'); await flying(90); await wait(4); await shot('runway'); await key('3'); await wait(28); await shot('take-off'); await wait(14); await shot('climb'); },
    async approach() { if (!await page.evaluate(() => window.__fly.beginDeparture('fighter', 'KCMH', 'approach'))) throw Error('no approach'); await flying(90); await wait(2); await shot('approach'); await key('1'); await wait(40); await shot('short-final'); await wait(25); await shot('after-landing'); },
    async lounge() { await page.evaluate(() => window.__fly.airportWatch.enter('KCMH')); await wait(2); await shot('lounge-way'); await until(() => window.__fly.worldLoading !== true, 90); await wait(5); await shot('lounge'); await page.mouse.move(width / 2, height / 2); await page.mouse.down(); await page.mouse.move(width / 2 - 500, height / 2, { steps: 12 }); await page.mouse.up(); await wait(2); await shot('lounge-look'); await page.evaluate(() => window.__fly.airportWatch.exit?.() ?? window.__fly.airportWatch.leave()); await wait(4); await shot('lounge-left'); },
    async leave() { if (await page.evaluate(() => window.__flyStore.getState().screen) !== 'title') { await key('Escape'); await wait(1.5); await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((e) => /title|leave/i.test(e.textContent)); if (!b) throw Error('no way back to the title'); b.click(); }); } await wait(6); await shot('title-again'); },
    async hangar() { await page.evaluate(() => { const b = document.querySelector('[data-testid="title-change-aircraft"]') || [...document.querySelectorAll('button')].find((e) => /hangar/i.test(e.textContent)); if (!b) throw Error('no hangar on the title'); b.click(); }); await wait(9); await shot('hangar'); await key('ArrowRight'); await wait(5); await shot('hangar-next'); },
    async launch() { const t = Date.now(); await until(() => document.querySelector('[data-testid="hangar-fly"]')?.disabled === false, 90); console.log(`       the aircraft stood in the hall ${((Date.now() - t) / 1000).toFixed(1)} s after the last picture`); await shot('hangar-whole'); await click('hangar-fly'); await wait(1.6); await shot('launch-1'); await wait(1.6); await shot('launch-2'); await wait(1.8); await shot('launch-3'); await flying(60); await wait(5); await shot('launch-flight'); },
    ...Object.fromEntries(Object.keys(PLACES).map((name) => [name, async () => { await warp(name); await wait(8); await shot(name); for (let t = Number(a.stay || 4), k = 'd'; t > 0; t -= 5, k = k === 'd' ? 'a' : 'd') { await key(k, Math.min(3, t)); await wait(Math.min(2, Math.max(0, t - 3))); } }])),
    async chase() { // to a live aircraft and beside it: the sentences, the bracket, the camera for two
      const who = await page.evaluate(() => { const r = window.__fly, p = r.flight.pos, near = [...r.traffic.tracks.values()].filter((t) => t.hex !== 'santa' && !t.stale && t.fix1 && Math.hypot(t.fix1.vE, t.fix1.vN) > 90 && t.distM > 1500).sort((x, y) => x.distM - y.distM)[0]; if (!near) throw Error('nobody to fly to'); if (!r.interceptHex(near.hex)) throw Error('no chase'); return `${near.meta?.flight ?? near.hex} ${near.meta?.t ?? ''} at ${(near.distM / 1852).toFixed(1)} nm`; });
      console.log(`       flying to ${who}`); await wait(2.5); await shot('chase-begins'); await wait(12); await shot('chase-way');
      await until(() => window.__flyStore.getState().lockState === 'formation', 240); await wait(3); await shot('chase-beside'); await key('c'); await wait(4); await shot('chase-film'); await key('c'); await key('f'); await wait(2); await shot('chase-let-go');
    },
    async carrier() { await warp('carrier'); await page.evaluate(() => { const r = window.__fly, to = r.ship?.view(2600); if (!to) throw Error('no ship at sea'); r.warpToGeo(...to); }); await wait(1.5); await flying(90); await wait(6); await shot('carrier'); await wait(Number(a.stay || 4)); },
  };
  const ORDER = String(a.steps || 'title,next,fly,turn,seat,replay,photo,map,journal,pause,yosemite,tokyo,alps,ocean,columbus,runway,approach,lounge,leave,hangar,launch').split(',');

  await page.goto(`${url}/?graphicsReview=1${a.q ? `&${a.q}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  for (step of ORDER) {
    const t0 = Date.now(); let failed = null; const stop = cdp ? await sample(page, cdp) : null;
    await page.evaluate((s) => { window.__tour.step = s; window.__tour.frames = []; }, step).catch(() => {});
    try { await STEPS[step](); } catch (e) { failed = e.message.split('\n')[0].slice(0, 200); await shot(`${step}-FAIL`).catch(() => {}); console.log(`       the hall: ${await page.evaluate(() => { const r = window.__fly, h = r.titleCam?.hall, g = r.staging, l = h?.launching, d = r.stage; return JSON.stringify({ mode: d?.mode, ready: !!h?.ready, shut: h?.shut, there: h?.there, rear: d?.doorRear, front: d?.doorFront, launch: l && { phase: l.phase, t: l.t, skip: l.skip }, shot: h?.t, staging: g && { key: g.key, ready: g.ready, warped: g.warped, launched: g.launched, age: performance.now() - g.since, missing: g.missing }, world: r.worldLoading }); }).catch((e) => e.message)}`); }
    const row = await page.evaluate(() => {
      const sum = (l) => { const f = l.map((x) => x[0]).sort((x, y) => x - y), at = (q) => +(f[Math.min(f.length - 1, Math.floor(f.length * q))] ?? 0).toFixed(1); return { n: f.length, med: at(0.5), p95: at(0.95), worst: at(1), over25: f.filter((v) => v > 26).length, over50: f.filter((v) => v > 50).length, over100: f.filter((v) => v > 100).length }; };
      const all = window.__tour.frames, parts = [0, 1, 2].map((p) => sum(all.filter((x) => x[1] === p)));
      const s = window.__flyStore?.getState(), info = window.__fly?.engine?.object && (() => { let o = window.__fly.engine.object; while (o.parent) o = o.parent; return o.__r3f?.root.getState().gl.info; })();
      const hold = window.__flyStats?.oneReveal?.hold, fresh = hold && hold !== window.__tour.hold ? { kind: hold.kind, ms: hold.holdMs, why: hold.released, held: Object.entries(hold.heldMs ?? {}).sort((x, y) => y[1] - x[1]).filter(([, v]) => v > 200) } : null; window.__tour.hold = hold;
      return { ...sum(all), parts, hold: fresh, heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576), geometries: info?.memory.geometries, textures: info?.memory.textures, programs: info?.programs?.length, screen: s?.screen, phase: s?.phase, aircraft: s?.aircraftId };
    }).catch((e) => ({ lost: e.message.slice(0, 120) }));
    report.steps.push({ step, sec: +((Date.now() - t0) / 1000).toFixed(1), failed, ...row });
    console.log(`${failed ? 'FAIL' : 'ok  '} ${step.padEnd(9)} ${String(((Date.now() - t0) / 1000).toFixed(0)).padStart(3)} s  med ${row.med} p95 ${row.p95} worst ${row.worst}  >50 ${row.over50} >100 ${row.over100}  heap ${row.heapMB} MB  geo ${row.geometries} tex ${row.textures} prog ${row.programs}  ${row.screen}/${row.phase}/${row.aircraft}${failed ? `  ${failed}` : ''}`);
    if (row.hold) console.log(`       the curtain was down for ${(row.hold.ms / 1000).toFixed(1)} s (${row.hold.why}) and waited for ${row.hold.held.slice(0, 9).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(', ')}`);
    row.parts?.forEach((p, i) => { if (p.n) console.log(`       ${['behind the curtain', 'its first 10 s    ', 'later             '][i]} ${String(p.n).padStart(5)} pictures  every ${p.med} ms, p95 ${p.p95}, worst ${p.worst}, over 25 ms ${p.over25}, over 50 ${p.over50}, over 100 ${p.over100}`); });
    report.long = await page.evaluate(() => window.__tour.long).catch(() => []);
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
    if (stop) {
      const s = await stop(), v = await page.evaluate(() => { const V = window.__visit, [from, at] = V.told ?? [0, 0]; V.told = [V.tasks.length, V.programs.length]; const o = window.__tour.opened.map((x) => x[1]), part = (t) => { const a = o.filter((x) => x <= t).at(-1); return a === undefined ? 'curtain' : t - a < 10000 ? `${((t - a) / 1000).toFixed(1)} s after the curtain` : 'later'; }; return { tasks: V.tasks.slice(from).map(([t, d]) => [t, d, part(t)]), waits: V.programs.slice(at).filter((p) => p.waited > 20).map((p) => `${p.name} ${Math.round(p.waited)}`), linked: V.programs.length - at }; });
      const long = v.tasks.filter(([, d]) => d > Number(a.over || 100)); console.log(`  ${v.linked} programs linked, frames waited for: ${v.waits.join(', ') || 'none'} (ms); ${long.length} tasks over ${a.over || 100} ms`);
      if (long.length) named(s.profile, s.from, maps).tell(long, Number(a.most || 12));
      blind(await page.evaluate(() => window.__visit.blind.splice(0)), maps);
      if (step === 'fly') askers(await page.evaluate(() => { const V = window.__visit; return { marks: V.marks, programs: V.programs.map(({ name, from, ready, drawn, stack }) => ({ name, from, ready, drawn, stack })) }; }), maps);
    }
  }
  await gpu?.();
  if (a.card) { await page.evaluate(() => { let o = window.__fly?.engine?.object; while (o?.parent) o = o.parent; window.__gl = o?.__r3f?.root.getState().gl; }); await tellLedger(page, maps ?? '.'); }
  console.log(`DONE ${report.steps.filter((s) => s.failed).length} steps failed, ${report.errors.length} errors -> ${out}`);
  await browser.close(); if (home) fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  process.exit(report.steps.some((s) => s.failed) || report.errors.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
