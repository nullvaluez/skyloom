/** WILD_COVER: what a first visit waits for, on a production build.
 *
 *   node scripts/wild/cold-start.cjs --url=http://127.0.0.1:3451 --out=<dir> [--runs=2] [--flags=...] [--quality=ultra] [--init=file.js] [--dumps=<dir>]
 *        [--returns=1] (how many times it comes back) [--nosalt] [--src] (keep the text of the slowest programs)
 *
 * Each run opens a new browser profile (cold), presses Fly here as soon as the title allows, waits for a settled world,
 * then does the same again in the same profile (warm). The graphics driver keeps compiled shaders of its own outside the
 * profile, so every run also adds one unreachable `discard` with a number of its own to each fragment shader: nothing
 * can have been compiled before. The picture is the same. --nosalt leaves the shaders alone.
 * Programs are timed from linkProgram to KHR_parallel_shader_compile's completion flag, which includes waiting in line.
 */
const { chromium } = require('playwright');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const args = Object.fromEntries(process.argv.slice(2).map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const out = path.resolve(args.out || '.graphics-review/cover/cold'); fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const lockRoot = path.resolve(require('node:child_process').execSync('git rev-parse --path-format=absolute --git-common-dir', { encoding: 'utf8', cwd: __dirname }).trim(), '..', '.graphics-review', 'wild-locks');
const slots = [];
async function lock(n) { fs.mkdirSync(lockRoot, { recursive: true }); while (slots.length < n) { for (const i of [0, 1]) { const p = path.join(lockRoot, 'slot-' + i); if (slots.length < n && !slots.includes(p)) try { fs.mkdirSync(p); slots.push(p); } catch { try { if (Date.now() - fs.statSync(p).mtimeMs > 10 * 60000) fs.rmdirSync(p); } catch { /* held */ } } } if (slots.length < n) await wait(1500); } }
const unlock = () => { for (const p of slots.splice(0)) try { fs.rmdirSync(p); } catch { /* gone */ } };
process.on('exit', unlock); process.on('SIGINT', () => process.exit(130));

const init = ({ salt, quality }) => {
  if (window.top !== window) return;
  Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false });
  try { for (const [k, v] of Object.entries({ 'fly-map-style-2': 'satellite', 'fly-visuals': 'enhanced', 'fly-quality-tier': quality, 'fly-sound-on': '0', 'fly-controls-seen': '1', 'fly-explorer-preferences-v1': JSON.stringify({ version: 1, settings: { tutorial: 'done' } }) })) localStorage.setItem(k, v); } catch { /* no storage */ }
  const G = WebGL2RenderingContext.prototype, progs = window.__progs = [], kind = new WeakMap(), text = new WeakMap(), parts = new WeakMap(), rec = new WeakMap(), long = window.__long = [];
  new PerformanceObserver((l) => { for (const e of l.getEntries()) long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true });
  const wrap = (name, fn) => { const f = G[name]; G[name] = function (...a) { return fn.call(this, f, a); }; };
  wrap('createShader', function (f, a) { const s = f.apply(this, a); if (s) kind.set(s, a[0]); return s; });
  wrap('shaderSource', function (f, [s, t]) { if (salt && kind.get(s) === 0x8B30) t = t.replace(/void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/, (m) => `${m}if(gl_FragCoord.x<-${salt}.)discard;`); text.set(s, t); return f.call(this, s, t); });
  wrap('attachShader', function (f, a) { (parts.get(a[0]) ?? parts.set(a[0], []).get(a[0])).push(a[1]); return f.apply(this, a); });
  wrap('linkProgram', function (f, a) {
    const T = (parts.get(a[0]) ?? []).map((s) => text.get(s) ?? ''), all = T.join('\n'), named = /#define SHADER_NAME (\S+)/.exec(all)?.[1] ?? '', name = named || [/uEarthOn/.test(all) && 'terrain', /photoMoment|livKeyDepth/.test(all) && (/void mainImage/.test(all) ? 'clouds-composite' : 'clouds-march'), /cinemaSky/.test(all) && 'sky', /#define SHADER_TYPE (\S+)/.exec(all)?.[1]].filter(Boolean).join('+') || '?';
    const r = { name, src: T, stack: all.length > 100000 ? ((Error.stackTraceLimit = 40), Error().stack).split('\n').slice(3, 34).map((l) => l.trim()) : undefined, dirs: /NUM_DIR_LIGHT_SHADOWS (\d+)|uCsm\w*\[(\d+)\]/.exec(all)?.[0], chars: all.length, at: performance.now(), done: null, block: 0 }; rec.set(a[0], r); progs.push(r); f.apply(this, a); r.sync = performance.now() - r.at;
    const ext = this.getExtension('KHR_parallel_shader_compile'), ask = G.getProgramParameter.raw ?? G.getProgramParameter, poll = () => { if (ask.call(this, a[0], ext.COMPLETION_STATUS_KHR) || this.isContextLost()) r.done = performance.now(); else if (performance.now() - r.at > 20000 && !this.isProgram(a[0])) { r.done = performance.now(); r.deleted = true; } else setTimeout(poll, 15); }; if (ext) setTimeout(poll, 0);
  });
  const raw = G.getProgramParameter;
  for (const name of ['getProgramParameter', 'getProgramInfoLog', 'getActiveUniform', 'getUniformLocation', 'useProgram', 'getAttribLocation']) wrap(name, function (f, a) { const t = performance.now(), v = f.apply(this, a), ms = performance.now() - t, r = a[0] && rec.get(a[0]); if (r) r.block += ms; return v; });
  G.getProgramParameter.raw = raw;
  let bound = null; const bind = G.useProgram; G.useProgram = function (p) { bound = p; return bind.call(this, p); };
  const drew = () => { const r = bound && rec.get(bound); if (r && !r.drawn) r.drawn = Math.round(performance.now()); };
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) wrap(name, function (f, a) { drew(); return f.apply(this, a); });
  const ext = G.getExtension; G.getExtension = function (n) { const e = ext.call(this, n); if (n === 'WEBGL_multi_draw' && e && !e.__seen) { e.__seen = true; for (const k of ['multiDrawArraysWEBGL', 'multiDrawElementsWEBGL', 'multiDrawArraysInstancedWEBGL', 'multiDrawElementsInstancedWEBGL']) { const f = e[k]; e[k] = function (...a) { drew(); return f.apply(this, a); }; } } return e; };
  const at = window.__marks = {}, mark = (k) => { at[k] ??= Math.round(performance.now()); };
  const tick = () => {
    const r = window.__fly, s = window.__flyStore?.getState(), b = document.querySelector('[data-testid="title-fly-here"]');
    if (b && !b.disabled) mark('title');
    if (r) mark('engine');
    if (window.__flyBoot?.phase !== window.__lastPhase) { window.__lastPhase = window.__flyBoot?.phase; (at.phases ??= []).push([Math.round(performance.now()), window.__lastPhase]); }
    const need = (r?.worldReadiness?.blocking ?? []).join('+') + '|' + (window.__flyBoot?.phase ?? ''); if (need !== window.__lastNeed && !at.world) { window.__lastNeed = need; (at.need ??= []).push([Math.round(performance.now()), need]); }
    if (window.__flyBoot?.pct === 100) mark('world');
    if (s?.screen === 'flight') mark('flightScreen');
    if (s?.screen === 'flight' && window.__flyBoot?.pct === 100 && !r.worldLoading) mark('flying');
    const q = r?.operations && at.flying && !r.worldLoading && r.terraStats?.sharp, e = window.__wildForest?.engine, g = e?.progress();
    if (at.flying && g?.far[1] && g.far[0] === g.far[1] && g.near[0] === g.near[1] && !e.uploads.length) mark('forest');
    if (q && !['satBuildings', 'satSkyline', 'satRoads', 'satVeg'].some((k) => ['queued', 'building', 'sampling', 'draping', 'births', 'dying'].some((f) => Number(r[k]?.stats?.[f] || 0) !== 0))) mark('streamed');
    if (at.forest && at.streamed) mark('settled');
    if (at.settled && progs.every((p) => p.done)) mark('programs');
  };
  setInterval(tick, 50);
};

(async () => {
  const runs = [];
  for (let i = 0; i < Number(args.runs || 2); i++) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skyloom-cold-')), salt = args.nosalt ? 0 : 1000 + Math.floor(Math.random() * 1e6);
    for (const visit of ['cold', ...Array(Number(args.returns ?? 1)).fill('warm')]) {
      await lock(args.exclusive ? 2 : 1);
      const context = await chromium.launchPersistentContext(dir, { channel: 'chrome', headless: !args.headed, viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, ...(args.dumps ? { ignoreDefaultArgs: ['--disable-breakpad'] } : {}), args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', ...(args.dumps ? ['--enable-crash-reporter', '--crash-dumps-dir=' + path.resolve(args.dumps)] : [])] });
      const page = context.pages()[0] ?? await context.newPage(), errors = [];
      page.on('pageerror', (e) => errors.push(e.message.slice(0, 300))); page.on('crash', () => errors.push('page crashed'));
      page.on('console', (m) => { if (m.type() === 'error' && /shader|WebGL|GLSL/i.test(m.text())) errors.push(m.text().slice(0, 1000)); });
      await page.addInitScript(init, { salt, quality: args.quality || 'ultra' });
      if (typeof args.init === 'string') await page.addInitScript({ content: fs.readFileSync(args.init, 'utf8') });
      await page.route('**/api/aircraft?**', (r) => r.fulfill({ json: { ac: [], now: Date.now(), total: 0, source: 'review' } }));
      await page.route('**/api/weather**', (r) => r.fulfill({ json: { found: false } }));
      // A player's browser is already running, so its GPU process is awake. Starting that takes seconds and is not ours.
      await page.goto(new URL('/robots.txt', args.url || 'http://127.0.0.1:3451').href); await page.evaluate(async () => { const gl = document.createElement('canvas').getContext('webgl2'); for (let i = 0; i < 90; i++) { gl.clear(gl.COLOR_BUFFER_BIT); await new Promise((r) => requestAnimationFrame(r)); } gl.getExtension('WEBGL_lose_context')?.loseContext(); }); await wait(1000);
      const u = new URL(args.url || 'http://127.0.0.1:3451'); u.searchParams.set('graphicsReview', '1'); if (args.flags) u.searchParams.set('flags', args.flags);
      await page.goto(u.href, { waitUntil: 'commit', timeout: 60000 });
      await page.waitForFunction(() => window.__marks?.title, undefined, { timeout: 60000, polling: 50 }).catch(() => {});
      await page.evaluate(() => { document.querySelector('[data-testid="title-fly-here"]')?.click(); window.__marks.pressed = Math.round(performance.now()); });
      await page.waitForFunction(() => window.__marks.programs, undefined, { timeout: Number(args.limit || 150) * 1000, polling: 200 }).catch(() => errors.push('not settled in time'));
      // A player pauses, or looks at another tab, at some point: shader-keeper.js saves its programs only then.
      await page.evaluate(() => window.__flyStore?.getState().setPhase('paused')).catch(() => {});
      await page.waitForFunction(() => { const k = window.__flyStats?.shaderKeeper; return !k || k.kept + k.failed >= k.sent; }, undefined, { timeout: 90000, polling: 500 }).catch(() => errors.push('keeper not finished'));
      const r = await page.evaluate(() => ({ marks: window.__marks, long: window.__long, progs: window.__progs.map((p) => ({ ...p, src: undefined, at: Math.round(p.at), done: p.done && Math.round(p.done), block: Math.round(p.block), sync: Math.round(p.sync) })),
        fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? -1), arrival: window.__fly?.arrivalStats && { holdMs: window.__fly.arrivalStats.holdMs, reason: window.__fly.arrivalStats.reason }, reveal: window.__flyStats?.oneReveal?.holds ?? window.__flyStats?.oneReveal ?? null, cloud: window.__fly?.cloudWarm, terrain: window.__fly?.terrainPrewarm?.state && { ms: window.__fly.terrainPrewarm.state.ms, status: window.__fly.terrainPrewarm.state.status }, keeper: window.__flyStats?.shaderKeeper, tier: window.__flyStore?.getState().qualityTier })).catch((e) => ({ error: e.message }));
      if (args.init) fs.writeFileSync(path.join(out, 'probe' + i + '-' + visit + '.json'), JSON.stringify(await page.evaluate(() => window.__fp ?? null).catch(() => null)));
      if (args.src) { const big = await page.evaluate(() => window.__progs.map((p, i) => ({ i, ms: (p.done ?? 0) - p.at, src: p.src, name: p.name })).sort((a, b) => b.ms - a.ms).slice(0, 14)).catch(() => []); const to = path.join(out, `src${i}-${visit}`); fs.mkdirSync(to, { recursive: true }); big.forEach((p, n) => p.src.forEach((t, k) => fs.writeFileSync(path.join(to, `${n}-${p.name.replace(/\W+/g, '_')}-${p.i}.${k ? 'frag' : 'vert'}`), t))); }
      if (args.shot) await page.screenshot({ path: path.join(out, `run${i}-${visit}.png`) }).catch(() => {});
      await context.close().catch(() => {}); unlock();
      runs.push({ run: i, visit, salt, errors, ...r }); fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(runs, null, 1));
      const m = r.marks ?? {}, top = (r.progs ?? []).filter((p) => !p.deleted).map((p) => ({ ...p, ms: (p.done ?? 0) - p.at })).sort((a, b) => b.ms - a.ms);
      console.log(`${visit} #${i} fcp ${r.fcp} title ${m.title} engine ${m.engine} world ${m.world} flying ${m.flying} forest ${m.forest} settled ${m.settled} programs ${r.progs?.length} long ${r.long?.length} (${r.long?.reduce((n, l) => n + l[1], 0)} ms, worst ${Math.max(0, ...(r.long ?? []).map((l) => l[1]))}) ${errors.join(' | ')}`);
      const slow = (r.progs ?? []).filter((p) => !p.deleted && p.done - p.at > 700); console.log(`   slow links ${slow.length}: drawn ${slow.filter((p) => p.drawn).length}, never drawn ${slow.filter((p) => !p.drawn).length} (${Math.round(slow.filter((p) => !p.drawn).reduce((n, p) => n + p.done - p.at, 0) / 1000)} s of linking)`);
      console.log('   waits', (m.need ?? []).map((n) => `${(n[0] / 1000).toFixed(1)} ${n[1]}`).join('  ')); console.log('   hold', JSON.stringify(r.arrival), 'cloud', JSON.stringify(r.cloud), 'terrain', JSON.stringify(r.terrain), 'keeper', JSON.stringify(r.keeper ?? null));
      for (const p of top.slice(0, Number(args.top || 12))) console.log(`   ${String(p.ms).padStart(6)} ms  ${p.name.padEnd(34)} at ${p.at} blocked ${p.block} ${p.drawn ? 'drawn ' + p.drawn : 'NEVER DRAWN'} chars ${p.chars}`);
    }
    if (args.keep) console.log('profile', dir); else fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
