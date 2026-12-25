/** PACE: what a frame costs on the main thread, by arm, by function, by stall and by draw. Always parked and in flight, always in turns in one browser.
 *
 *   node scripts/finish/pace.cjs cost    --port=3509 --arms=now,-FINISH_PACE [--rounds=6] [--pose=nycown] [--size=1600x900|wide]
 *   node scripts/finish/pace.cjs profile --port=3509 [--arms=now] [--secs=10] [--top=60] [--parked]
 *   node scripts/finish/pace.cjs stalls  --port=3509 [--secs=30] [--over=33] [--turn=.4] [--entry]
 *   node scripts/finish/pace.cjs frame   --port=3509 [--arms=now]
 *   node scripts/finish/pace.cjs memory  --port=3509 [--arms=now] [--fly=60]
 *
 *   node scripts/finish/pace.cjs session --port=3509 --toggle=submit       cost, frame, profile and the browser's own trace of one build in one visit
 *
 *   node scripts/finish/pace.cjs read --file=....cpuprofile [--over=33]      the stalls of a profile already taken
 *
 *   node scripts/finish/pace.cjs same --port=3509 --toggle=submit+scene --poses=nyclow,yosemite      the same instant with the parts off and on, bit for bit
 *   node scripts/finish/pace.cjs audit --port=3509 --poses=title,nyclow,midtown,yosemite,nyclow/seat [--secs=10] [--date=2026-12-24]      does it draw what three draws? (pace-audit.cjs)
 *
 *   node scripts/finish/pace.cjs flight --port=3509 --runs=nyclow@golden:.9:.6,powelllow@night [--secs=10] [--size=2560x720] [--shot]      what a flying frame is made of, by area: run = pose@time[:turn[:pitch]]
 *
 * An arm is a flag list joined by '+', with its own port after '@' if it is another build: now@3509,-FINISH_PACE+-FINISH_SKY@3509.
 * cost     CPU ms a frame of the main thread (thread ticks, so other work on this PC does not count), wall ms and the frame interval;
 *          the last lines are the difference to the first arm, round by round, with its standard error: trust those.
 * profile  self time per file and function, inclusive time per frame callback; needs a build with FLY_SOURCE_MAPS=1.
 * stalls   a sampled flight; every frame over --over ms with what the thread was doing in it.
 * frame    one frame's draws, programs, uniform and buffer calls, by pass.
 * memory   what each process of the browser holds, by allocator, what the page keeps in arrays and pictures, and who has asked for what on the graphics card; --fly=S after S s of flight.
 * audit    from the first draw of the page, through the arrival at each pose, to the end of a flight: draws picked at random are set up a second time by three and compared
 *          with everything the card holds, textures included; the objects drawn against three's own walk. After every change to finish/pace.
 * --toggle=submit  (cost, profile, frame) arms within one page instead: window.__flyPace.<part>.on off and on; the first arm is off (profile and frame: off only).
 * --alone  take every GPU slot: for the one final number of a hand-in. Arms of one page feel the same neighbours and need only one.
 * --traffic=live|FILE  the live feed or a recorded list; default none.   --out=dir  raw data.   --cores=0xFFFF  the fast cores.
 */
const fs = require('node:fs'), path = require('node:path');
const { POSES, open, launch, fastCores, metrics, settled, fly, root } = require('./pace-page.cjs');
const { analyse, areasOf } = require('./pace-names.cjs'), { ledger, tellLedger } = require('./pace-ledger.cjs');
const [mode, ...rest] = process.argv.slice(2);
const args = Object.fromEntries(rest.map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const SIZES = { wide: '5120x1440', hd: '1600x900' }, size = String(SIZES[args.size] || args.size || '1600x900').split('x').map(Number);
const poseName = args.pose || 'nycown', pose = POSES[poseName], out = path.resolve(args.out || path.join(root, '../../../.graphics-review/finish/pace/raw'));
const arms = String(args.arms || 'now').split(',').map((a) => { const [flags, port] = a.split('@'); return { name: a, flags: flags === 'now' ? '' : flags.replaceAll('+', ','), port: port || args.port || 3509 }; });
const traffic = args.traffic === 'live' ? 'live' : typeof args.traffic === 'string' ? JSON.parse(fs.readFileSync(args.traffic, 'utf8')).ac : null;
const med = (a, q = 0.5) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) * q)] : NaN; };
const r2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '-');
fs.mkdirSync(out, { recursive: true });

const boot = async (browser, arm, extra = {}) => open(browser, { port: arm.port, flags: arm.flags, pose: poseName, time: args.time, size, traffic, date: args.date, settle: Number(args.settle || 5000), world: Number(args.world || 60000), quality: args.quality, ...extra });
const say = (page, p) => console.log(`  ${page.name.padEnd(28)} settled=${p.ok} in ${(p.bootMs / 1000).toFixed(1)} s errors=${p.errors.length}${p.errors[0] ? ' ' + p.errors[0].slice(0, 160) : ''}`);

/** One turn: ms of wall time with the gate open; v is the speed of the straight line. */
async function turn(P, v, ms, free = null) {
  await P.resume();
  await P.page.evaluate(({ v, free }) => { const h = window.__hold; h.v = v; if (free) Object.assign(h, { free: true, ...free }); }, { v, free });
  await P.page.waitForTimeout(300);
  await P.page.evaluate(() => { const m = window.__m; m.js = []; m.at = []; m.on = true; window.__g0 = window.__gl.info.render.frame; });
  const a = await metrics(P.cdp);
  await P.page.waitForTimeout(ms);
  const b = await metrics(P.cdp), m = await P.page.evaluate(() => { const m = window.__m; m.on = false; window.__hold.v = 0; window.__hold.free = false; const f = window.__fly.flight, h = window.__hold; h.x = f.pos.x; h.y = f.pos.y; h.z = f.pos.z; h.heading = f.heading; return { js: m.js, at: m.at, heap: performance.memory.usedJSHeapSize / 1e6 }; });
  await P.pause();
  const n = Math.max(1, m.js.length), iv = m.at.slice(1).map((t, i) => t - m.at[i]);
  return { cpu: (b.ThreadTime - a.ThreadTime) * 1000 / n, script: (b.ScriptDuration - a.ScriptDuration) * 1000 / n, js: m.js, iv, n, heap: m.heap };
}

/** The arms of a run: one page each, or with --toggle one page whose parts go off and on. */
async function lineUp(browser) {
  const P = [];
  if (!args.toggle) { for (const arm of arms) { const p = await boot(browser, arm); p.name = arm.name; say(p, p); await p.pause(); P.push(p); } return P; }
  const p = await boot(browser, arms[0]), parts = String(args.toggle).split('+'); say(Object.assign(p, { name: arms[0].name }), p);
  for (const on of [false, true]) P.push({ ...p, name: `${args.toggle} ${on ? 'on' : 'off'}`, resume: async () => { await p.page.evaluate(({ parts, on }) => { for (const k of parts) window.__flyPace[k].on = on; }, { parts, on }); await p.resume(); } });
  await p.pause();
  return P;
}
async function cost(browser) {
  const P = await lineUp(browser);
  const rounds = Number(args.rounds || 6), result = {};
  for (const [what, v] of [['parked', 0], ['flight', pose[4]]].filter(([w]) => !args.only || args.only === w)) {
    const acc = P.map(() => []);
    for (let r = 0; r < rounds; r++) for (let j = 0; j < P.length; j++) { const i = r % 2 ? P.length - 1 - j : j; acc[i].push(await turn(P[i], v, Number(args.ms || 1800))); }
    console.log(what);
    acc.forEach((a, i) => console.log(`  ${P[i].name.padEnd(28)} cpu ${r2(med(a.map((x) => x.cpu)))}  js ${r2(med(a.flatMap((x) => x.js)))} (p95 ${r2(med(a.flatMap((x) => x.js), 0.95))})  frame ${r2(med(a.flatMap((x) => x.iv)))} p95 ${r2(med(a.flatMap((x) => x.iv), 0.95))} max ${r2(Math.max(...a.flatMap((x) => x.iv)))} over50 ${a.flatMap((x) => x.iv).filter((x) => x > 50).length}  heap ${r2(a.at(-1).heap)} MB  n ${a.reduce((s, x) => s + x.n, 0)}`));
    acc.slice(1).forEach((a, i) => { for (const [k, f] of [['cpu', (x) => x.cpu], ['js', (x) => med(x.js)], ['frame', (x) => med(x.iv)]]) { const d = a.map((x, j) => f(x) - f(acc[0][j])), m = d.reduce((s, x) => s + x, 0) / d.length, e = Math.sqrt(d.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, d.length - 1) / d.length); console.log(`  ${P[i + 1].name} against ${P[0].name}: ${k.padEnd(5)} ${m >= 0 ? '+' : ''}${m.toFixed(2)} ms, give or take ${e.toFixed(2)}`); } });
    result[what] = acc.map((a, i) => ({ arm: P[i].name, rounds: a.map((x) => ({ cpu: x.cpu, script: x.script, js: med(x.js), frame: med(x.iv), n: x.n, heap: x.heap })) }));
  }
  fs.appendFileSync(path.join(out, 'cost.jsonl'), JSON.stringify({ at: new Date().toISOString(), args, result }) + '\n');
  return P;
}

/* ---- profiles ---------------------------------------------------------- */
const mapDir = () => (typeof args.maps === 'string' ? args.maps : path.join(root, `.next-serve${arms[0].port}`, 'static', 'chunks'));

const setParts = (P, on) => P.page.evaluate(({ parts, on }) => { for (const k of parts) window.__flyPace[k].on = on; }, { parts: String(args.toggle).split('+'), on });
async function profileOf(P, dir) {
  await P.cdp.send('Profiler.enable'); await P.cdp.send('Profiler.setSamplingInterval', { interval: Number(args.interval || 200) });
  await P.page.evaluate((v) => { window.__hold.v = v; const m = window.__m; m.js = []; m.at = []; m.on = true; }, args.parked ? 0 : pose[4]);
  const a = await metrics(P.cdp); await P.cdp.send('Profiler.start'); await P.page.waitForTimeout(Number(args.secs || 10) * 1000);
  const { profile: prof } = await P.cdp.send('Profiler.stop'), b = await metrics(P.cdp), m = await P.page.evaluate(() => { window.__m.on = false; window.__hold.v = 0; return { js: window.__m.js, at: window.__m.at }; });
  const n = m.js.length, iv = m.at.slice(1).map((t, i) => t - m.at[i]), A = analyse(prof, n, dir);
  fs.writeFileSync(path.join(out, `profile-${P.name.replace(/\W+/g, '_')}-${poseName}.cpuprofile`), JSON.stringify(prof));
  fs.writeFileSync(path.join(out, `profile-${P.name.replace(/\W+/g, '_')}-${poseName}.frames.json`), JSON.stringify(m));
  console.log(`${P.name} ${poseName} ${size.join('x')}: ${n} frames, sampled busy ${r2(A.busy)} ms a frame, cpu ${r2((b.ThreadTime - a.ThreadTime) * 1000 / n)}, js median ${r2(med(m.js))}, interval ${r2(med(iv))} p95 ${r2(med(iv, 0.95))} max ${r2(Math.max(...iv))}`);
  A.print(Number(args.top || 60));
}
async function profile(browser) {
  for (const arm of arms) {
    const P = await boot(browser, arm); P.name = arm.name; say(P, P);
    if (args.toggle) await setParts(P, false);
    await profileOf(P, mapDir()); await P.page.close();
  }
}

async function stalls(browser) {
  for (const arm of arms) {
    // --entry: from the first frame of the page on, loading included.
    const P = await boot(browser, arm, args.entry ? { settle: 0, world: 1 } : {}); P.name = arm.name; say(P, P);
    await P.cdp.send('Profiler.enable'); await P.cdp.send('Profiler.setSamplingInterval', { interval: Number(args.interval || 400) });
    if (args.entry) await P.page.evaluate(fly, pose);
    await P.page.evaluate(({ v, turn }) => { const h = window.__hold; h.v = v; if (turn) Object.assign(h, { free: true, turn }); const m = window.__m; m.js = []; m.at = []; m.on = true; }, { v: pose[4], turn: Number(args.turn || 0) });
    await P.cdp.send('Profiler.start'); await P.page.waitForTimeout(Number(args.secs || 30) * 1000);
    const { profile: prof } = await P.cdp.send('Profiler.stop'), { NavigationStart } = await metrics(P.cdp);
    // The page's clock starts at navigation; the profile's is the same clock in microseconds.
    const m = await P.page.evaluate(() => { window.__m.on = false; return { js: window.__m.js, at: window.__m.at, origin: performance.timeOrigin }; });
    void NavigationStart;
    fs.writeFileSync(path.join(out, `stalls-${arm.name.replace(/\W+/g, '_')}-${poseName}.json`), JSON.stringify({ prof, m }));
    report(prof, m, arm.name); await P.page.close();
  }
}
/** Names the work inside every long frame. The two clocks are aligned on the game loop's own callback, found by its idle gaps. */
function report(prof, m, name) {
  const A = analyse(prof, m.js.length, mapDir()), { label, parent, byId } = A, over = Number(args.over || 33);
  const t = new Float64Array(prof.samples.length); let at = prof.startTime; prof.timeDeltas.forEach((d, i) => { at += d; t[i] = at / 1000; });
  // offset: the one that puts the fewest idle samples inside callbacks
  const idle = prof.samples.map((id) => byId.get(id).callFrame.functionName === '(idle)');
  const score = (off) => { let bad = 0, i = 0; for (let k = 0; k < m.at.length; k++) { const a = m.at[k] + off, b = a + m.js[k]; while (i < t.length && t[i] < a) i++; for (let j = i; j < t.length && t[j] < b; j++) if (idle[j]) bad++; } return bad; };
  let best = 0, bs = Infinity; const guess = t[0] - m.at[0];
  for (let d = -400; d <= 400; d += 1) { const s = score(guess + d); if (s < bs) { bs = s; best = guess + d; } }
  for (let d = -1; d <= 1; d += 0.1) { const s = score(best + d); if (s < bs) { bs = s; best += d; } }
  const iv = m.at.slice(1).map((x, i) => x - m.at[i]);
  console.log(`${name}: ${iv.length} frames, median ${r2(med(iv))} p95 ${r2(med(iv, 0.95))} p99 ${r2(med(iv, 0.99))} max ${r2(Math.max(...iv))}, over ${over} ms: ${iv.filter((x) => x > over).length}, over 50: ${iv.filter((x) => x > 50).length}`);
  const worst = iv.map((d, i) => [d, i]).filter(([d]) => d > over).sort((a, b) => b[0] - a[0]).slice(0, Number(args.worst || 25)), sum = new Map();
  for (const [d, i] of worst) {
    const a = m.at[i] + best, b = m.at[i + 1] + best, incl = new Map(); let inFrame = 0;
    for (let j = 0; j < t.length; j++) { if (t[j] < a || t[j] >= b) continue; const dt = (prof.timeDeltas[j] || 0) / 1000; inFrame += dt; const seen = new Set(); for (let q = prof.samples[j]; q; q = parent.get(q)) { const l = label.get(q); if (seen.has(l)) continue; seen.add(l); incl.set(l, (incl.get(l) || 0) + dt); } }
    const top = [...incl].filter(([k]) => !/^\(root\)/.test(k)).sort((x, y) => y[1] - x[1]);
    // From the outside in: the chain of names that hold at least a third of the frame.
    console.log(`\n#${i} at ${((m.at[i] - m.at[0]) / 1000).toFixed(1)} s: ${d.toFixed(0)} ms (callback ${m.js[i].toFixed(0)})`);
    top.filter(([, v]) => v > Math.max(4, d * 0.18)).slice(0, 14).forEach(([k, v]) => console.log(`   ${v.toFixed(0).padStart(4)}  ${k}`));
    for (const [k, v] of top) sum.set(k, (sum.get(k) || 0) + v);
  }
  console.log('\nIN ALL LONG FRAMES'); [...sum].sort((a, b) => b[1] - a[1]).slice(0, 60).forEach(([k, v]) => console.log(`${v.toFixed(0).padStart(6)}  ${k}`));
}

/* ---- one frame, draw by draw ------------------------------------------- */
function census(frames) {
  const R = window.__gl, gl = R.getContext(), counts = {}, draws = new Map(), info = R.info.programs, bySource = new Map(info.map((p) => [p.program, p])), orig = {};
  let program = null, target = 'canvas', sub = '', left = frames, bytes = {};
  const names = Object.getOwnPropertyNames(WebGL2RenderingContext.prototype).filter((k) => { try { return typeof gl[k] === 'function'; } catch { return false; } });
  const label = () => { const t = R.getRenderTarget(); return t ? `${t.texture?.name || t.textures?.[0]?.name || t.depthTexture?.name || 'target'} ${t.width}x${t.height}` : 'canvas'; };
  const direct = R.renderBufferDirect; let object = null, material = null;
  R.renderBufferDirect = function (c, s, g, m, o, gr) { object = o; material = m; const { triangles: tris, calls } = R.info.render, t = performance.now(); direct.call(this, c, s, g, m, o, gr); const d = performance.now() - t, k = [label(), m.name || m.type, m.userData?.earthSurface ? 'terrain' : o.name || o.parent?.name || o.parent?.parent?.name || o.type].join(' | '), e = draws.get(k) ?? draws.set(k, { n: 0, ms: 0, tris: 0, calls: 0 }).get(k); e.n++; e.ms += d; e.tris += R.info.render.triangles - tris; e.calls += R.info.render.calls - calls; object = material = null; };
  for (const k of names) { orig[k] = gl[k]; const f = gl[k]; gl[k] = function (...a) { counts[k] = (counts[k] || 0) + 1; if (k === 'bufferSubData' || k === 'bufferData') { const d = a[k === 'bufferData' ? 1 : 2], b = k === 'bufferSubData' && a[4] ? a[4] * d.BYTES_PER_ELEMENT : d?.byteLength || 0, who = k + ' ' + (d?.byteLength ?? 0); bytes[who] = (bytes[who] || 0) + b; } return f.apply(gl, a); }; }
  void program; void target; void sub; void bySource; void object; void material; void orig;
  return new Promise((res) => { const f0 = R.info.render.frame; const loop = () => { if (--left > 0) return requestAnimationFrame(loop); R.renderBufferDirect = direct; for (const k of names) delete gl[k]; const per = (x) => +(x / frames).toFixed(2);
    res({ renders: per(R.info.render.frame - f0), counts: Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, per(v)]).sort((a, b) => b[1] - a[1])), bytes: Object.entries(bytes).sort((x, y) => y[1] - x[1]).slice(0, 14).map(([n, v]) => `${n}: ${(v / frames / 1024).toFixed(1)} KB`), draws: [...draws].map(([k, e]) => [k, per(e.n), per(e.ms), Math.round(e.tris / frames), per(e.calls)]).sort((a, b) => b[1] - a[1]), programs: info.length, geometries: R.info.memory.geometries, textures: R.info.memory.textures }); }; requestAnimationFrame(loop); });
}
async function frameOf(P) {
  await P.page.evaluate((v) => { window.__hold.v = v; }, args.parked ? 0 : pose[4]);
  const c = await P.page.evaluate(census, 60);
  await P.page.evaluate(() => { window.__hold.v = 0; });
  fs.writeFileSync(path.join(out, `frame-${P.name.replace(/\W+/g, '_')}-${poseName}.json`), JSON.stringify(c, null, 1));
  const total = c.draws.reduce((a, d) => a + d[1], 0), ms = c.draws.reduce((a, d) => a + d[2], 0), calls = Object.values(c.counts).reduce((a, b) => a + b, 0);
  console.log(`${P.name}: ${total.toFixed(0)} submissions (${ms.toFixed(2)} ms with timers), ${calls.toFixed(0)} GL calls, ${c.programs} programs, ${c.geometries} geometries, ${c.textures} textures, ${c.renders} renders a frame, buffer uploads by array size: ${c.bytes.join(', ')}`);
  console.log(Object.entries(c.counts).slice(0, 40).map(([k, v]) => `${k} ${v}`).join(', ')); c.draws.slice(0, Number(args.top || 70)).forEach((d) => console.log(`${String(d[1]).padStart(8)} ${String(d[2]).padStart(6)} ms  ${d[0]}`));
}
/** The final text of the longest programs, for the compile lab (pace-compile.cjs). */
async function shadersOf(P) {
  const list = await P.page.evaluate(() => { const gl = window.__gl.getContext(), seen = new Map(); for (const p of window.__gl.info.programs) { const [v, f] = gl.getAttachedShaders(p.program) ?? []; if (v && f) seen.set(p.cacheKey, { name: p.name, used: p.usedTimes, texts: [v, f].map((s) => [gl.getShaderParameter(s, gl.SHADER_TYPE) === gl.VERTEX_SHADER ? 'vertex' : 'fragment', gl.getShaderSource(s)]) }); } return [...seen.values()]; });
  const dir = path.join(out, 'shaders'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  list.map((p) => ({ ...p, size: p.texts.reduce((a, t) => a + t[1].length, 0) })).sort((a, b) => b.size - a.size).forEach((p, i) => fs.writeFileSync(path.join(dir, `${String(i).padStart(3, '0')}-${(p.name || 'program').replace(/\W+/g, '_')}.json`), JSON.stringify(p)));
  console.log(`${list.length} programs written, ${(list.reduce((a, p) => a + p.texts.reduce((x, t) => x + t[1].length, 0), 0) / 1e6).toFixed(1)} MB of text`);
}
async function frame(browser) {
  for (const arm of arms) {
    const P = await boot(browser, arm); P.name = arm.name; say(P, P);
    if (args.toggle) await setParts(P, false);
    await frameOf(P); await P.page.close();
  }
}
/** Everything about one build in one visit to the queue: cost with the parts off and on, then a frame and a profile with them on. */
async function session(browser) {
  const P = await cost(browser), on = P.at(-1);
  await on.resume(); on.name = `${arms[0].name} on`;
  await frameOf(on); await shadersOf(on);
  console.log('lane: ' + JSON.stringify(await on.page.evaluate(() => window.__flyPace?.submit && { ...window.__flyPace.submit.stats, faults: window.__flyPace.submit.faults })));
  await profileOf(on, mapDir());
  await traceOf(browser, on);
}

/* ---- the browser's own work --------------------------------------------- */
/** Chrome's trace of a few seconds of flight: self time by event name, for the page's main thread and the GPU process, ms a frame. */
async function traceOf(browser, P) {
  const cdp = await browser.newBrowserCDPSession(), done = new Promise((res) => cdp.once('Tracing.tracingComplete', res));
  await P.page.evaluate((v) => { window.__hold.v = v; const m = window.__m; m.js = []; m.at = []; m.on = true; }, args.parked ? 0 : pose[4]);
  await cdp.send('Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { recordMode: 'recordContinuously', includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'toplevel', 'blink', 'cc', 'gpu', 'gpu.angle', 'viz', 'v8'], excludedCategories: ['*'] } });
  await P.page.waitForTimeout(Number(args.trace || 4) * 1000);
  await cdp.send('Tracing.end'); const { stream } = await done; const n = await P.page.evaluate(() => { window.__m.on = false; window.__hold.v = 0; return window.__m.js.length; });
  let s = ''; for (;;) { const c = await cdp.send('IO.read', { handle: stream }); s += c.data; if (c.eof) break; } await cdp.detach();
  const ev = JSON.parse(s).traceEvents, threads = new Map(), by = new Map();
  for (const e of ev) if (e.name === 'thread_name') threads.set(e.pid + '/' + e.tid, e.args.name);
  for (const e of ev) if (e.ph === 'X' && e.dur) { const k = e.pid + '/' + e.tid; (by.get(k) ?? by.set(k, []).get(k)).push(e); }
  for (const [k, list] of by) {
    const name = threads.get(k) || ''; if (!/CrRendererMain|CrGpuMain|VizCompositor|Compositor$/.test(name)) continue;
    list.sort((a, b) => a.ts - b.ts || b.dur - a.dur); const stack = [], self = new Map(); let top = 0, cpu = 0; // cpu: the thread's own processor time, which other work on this PC does not lengthen
    const add = (m, d, t) => { const s = self.get(m) ?? self.set(m, [0, 0]).get(m); s[0] += d; s[1] += t; };
    for (const e of list) { while (stack.length && stack.at(-1).ts + stack.at(-1).dur <= e.ts) stack.pop(); const up = stack.at(-1), t = e.tdur ?? 0; if (up) add(up.name, -e.dur, -t); else { top += e.dur; cpu += t; } add(e.name, e.dur, t); stack.push(e); }
    if (top / 1000 / n < 0.4) continue;
    console.log(`\n${name} ${k}: busy ${r2(top / 1000 / n)} ms a frame, ${r2(cpu / 1000 / n)} of processor time, ${n} frames`); [...self].sort((a, b) => b[1][0] - a[1][0]).slice(0, 18).forEach(([m, [d, t]]) => console.log(`${r2(d / 1000 / n).padStart(7)} ${r2(t / 1000 / n).padStart(7)}  ${m}`));
  }
}

/* ---- memory ------------------------------------------------------------ */
/** Chrome's own memory report (memory-infra), all processes, in MB. */
async function dump(browser) {
  const cdp = await browser.newBrowserCDPSession(), done = new Promise((res) => cdp.once('Tracing.tracingComplete', res));
  await cdp.send('Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { recordMode: 'recordContinuously', includedCategories: ['disabled-by-default-memory-infra'], excludedCategories: ['*'], memoryDumpConfig: { triggers: [] } } });
  await cdp.send('Tracing.requestMemoryDump', { levelOfDetail: 'detailed' });
  await cdp.send('Tracing.end');
  const { stream } = await done; let s = '';
  for (;;) { const c = await cdp.send('IO.read', { handle: stream }); s += c.data; if (c.eof) break; }
  await cdp.send('IO.close', { handle: stream }); await cdp.detach();
  const ev = JSON.parse(s).traceEvents, names = {}, P = {};
  for (const e of ev) if (e.name === 'process_name') names[e.pid] = e.args.name;
  for (const e of ev) if (e.ph === 'v') {
    const q = (P[e.pid] ??= { name: names[e.pid], alloc: {}, totals: {} }), d = e.args.dumps;
    for (const [k, v] of Object.entries(d.process_totals || {})) q.totals[k] = parseInt(v, 16) / 1048576;
    for (const [k, v] of Object.entries(d.allocators || {})) { const a = v.attrs || {}, x = a.size || a.effective_size; if (x && x.units === 'bytes') q.alloc[k] = parseInt(x.value, 16) / 1048576; }
  }
  return P;
}
/** What the scene keeps on the page's side: attribute arrays, pictures, texture data. */
function kept() {
  const g = new Map(), t = new Map(), seen = new Set(), MB = 1048576, add = (m, k, v) => { const e = m.get(k) ?? m.set(k, [0, 0]).get(k); e[0]++; e[1] += v / MB; };
  const tex = (x, where) => { if (!x?.isTexture || seen.has(x)) return; seen.add(x); const im = x.image, one = (i) => i?.data?.byteLength ?? (i?.width && !i.isRenderTargetTexture ? i.width * i.height * 4 : 0); let b = Array.isArray(im) ? im.reduce((a, i) => a + one(i), 0) : one(im); if (!x.isRenderTargetTexture) for (const m of x.mipmaps ?? []) if (m !== im) b += m?.data?.byteLength ?? 0; add(t, `${x.isRenderTargetTexture ? 'target' : im?.constructor?.name ?? 'none'} | ${x.name || where}`, b); };
  window.__scene.traverse((o) => {
    let top = o; while (top.parent && top.parent !== window.__scene && top.parent.name !== 'fly-world') top = top.parent;
    if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); let b = 0; const all = [...Object.values(o.geometry.attributes), o.geometry.index]; for (const a of all) { const arr = a?.data?.array ?? a?.array; if (arr && !seen.has(arr)) { seen.add(arr); b += arr.byteLength; } } add(g, o.userData?.__layer || o.material?.name || o.name || top.name || o.type, b); }
    if (o.instanceMatrix?.array && !seen.has(o.instanceMatrix.array)) { seen.add(o.instanceMatrix.array); add(g, 'instances ' + (o.name || top.name), o.instanceMatrix.array.byteLength); }
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (!m || seen.has(m)) continue; seen.add(m); for (const [k, v] of Object.entries(m)) tex(v, k); const u = window.__gl.properties.get(m)?.uniforms ?? m.uniforms; for (const [k, v] of Object.entries(u ?? {})) if (Array.isArray(v?.value)) v.value.forEach((x) => tex(x, k)); else tex(v?.value, k); }
  });
  const list = (m) => [...m].map(([k, [n, mb]]) => [k, n, +mb.toFixed(1)]).sort((a, b) => b[2] - a[2]);
  return { geometry: list(g), textures: list(t), heap: performance.memory.usedJSHeapSize / MB, info: { ...window.__gl.info.memory } };
}
async function memory(browser) {
  for (const arm of arms) {
    const P = await boot(browser, arm, { init: `(${ledger})()` }); P.name = arm.name; say(P, P);
    if (args.fly) { await P.page.evaluate((v) => { window.__hold.v = v; }, pose[4]); await P.page.waitForTimeout(Number(args.fly) * 1000); await P.page.evaluate(() => { window.__hold.v = 0; }); await P.page.waitForTimeout(3000); }
    await P.page.evaluate(() => window.gc?.()); await P.page.waitForTimeout(1500);
    const d = await dump(browser), k = await P.page.evaluate(kept);
    fs.writeFileSync(path.join(out, `memory-${arm.name.replace(/\W+/g, '_')}-${poseName}.json`), JSON.stringify({ d, k }, null, 1));
    for (const [pid, q] of Object.entries(d).sort((a, b) => (b[1].totals.private_footprint_bytes || 0) - (a[1].totals.private_footprint_bytes || 0))) {
      console.log(`\n${q.name} ${pid}: ${Object.entries(q.totals).map(([n, v]) => `${n} ${v.toFixed(0)}`).join(', ')}`);
      const rows = Object.entries(q.alloc), depth = (n) => n.split('/').length;
      for (const [n, v] of rows.filter(([n, v]) => v > 8 && depth(n) <= 3).sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(`${v.toFixed(0).padStart(7)} MB  ${n}`);
    }
    console.log(`\nkept by the scene: JS heap ${k.heap.toFixed(0)} MB, ${JSON.stringify(k.info)}`);
    for (const w of ['geometry', 'textures']) { console.log(`${w}: ${k[w].reduce((a, x) => a + x[2], 0).toFixed(0)} MB`); k[w].slice(0, 28).forEach((x) => console.log(`${String(x[2]).padStart(8)} MB  ${String(x[1]).padStart(4)} x ${x[0]}`)); }
    await tellLedger(P.page, mapDir());
    await P.page.close();
  }
}

/** Does it draw what three draws? The audit runs while a place arrives, because what is painted once (LAND's canvas) can only be wrong then. */
async function audit(browser) {
  const init = require('./pace-audit.cjs').fromTheStart, poses = String(args.poses || 'title,nyclow,midtown,yosemite,nyclow/seat').split(',');
  let bad = 0, P = null;
  const result = async (name) => {
    const r = await P.page.evaluate(() => { if (window.__hold) window.__hold.v = 0; const one = (a) => { const o = { ...a.stats, list: [...a.faults] }; for (const k of Object.keys(a.stats)) if (k !== 'programs') a.stats[k] = 0; a.faults.clear(); return o; }; return { draws: one(window.__gl.__paceAudit), scene: one(window.__gl.__paceSceneAudit), lane: { ...window.__flyPace.submit.stats } }; });
    bad += r.draws.faults + r.scene.faults;
    console.log(`${name}: ${r.draws.compared} draws set up twice, ${r.draws.leftOut} left out checked, ${r.draws.programs} programs, ${r.draws.faults} faults; ${r.scene.renders} renders walked, ${r.scene.objects} objects, ${r.scene.matrices} matrices, ${r.scene.faults} faults; so far ${r.lane.short} short, ${r.lane.long} by three, ${r.lane.empty} empty`);
    r.draws.list.slice(0, 30).forEach(([k, v]) => console.log(`   ${String(v.n).padStart(5)} x ${k}   lane: ${v.lane}   three: ${v.three}`)); r.scene.list.slice(0, 30).forEach(([k, n]) => console.log(`   ${String(n).padStart(5)} x ${k}`));
  };
  if (poses[0] === 'title') { // the title over the live world, then its first button
    P = await boot(browser, arms[0], { title: true, init }); say(Object.assign(P, { name: 'title' }), P); await P.page.waitForTimeout(8000); await result('title');
    await P.page.getByTestId('title-fly-here').click({ timeout: 60000 }); await P.page.waitForTimeout(25000); await result('flight from the title'); bad += P.errors.length; await P.page.context().close(); poses.shift();
  }
  P = await boot(browser, arms[0], { settle: 1000, init }); say(Object.assign(P, { name: arms[0].name }), P); await result('the first arrival');
  for (const name of poses) {
    const [place, view] = name.split('/');
    await P.page.evaluate((seat) => window.__flyStore.getState().selectF35View?.(seat), view === 'seat');
    await P.page.evaluate(fly, POSES[place]); await P.page.waitForTimeout(3000); await P.page.waitForFunction(settled, undefined, { timeout: 60000, polling: 400 }).catch(() => {});
    await P.page.evaluate((v) => { window.__hold.v = v; }, POSES[place][4]); await P.page.waitForTimeout(Number(args.secs || 10) * 1000);
    await result(name);
  }
  console.log(bad ? `AUDIT FAILED: ${bad} faults` : 'AUDIT CLEAN', 'page errors', P.errors.length, P.errors[0] ?? '');
}
/** The same instant drawn with the parts off, on and off again, sixteen samples each, compared value by value in half floats. What was painted earlier is not drawn again: that is for audit. */
async function same(browser) {
  const P = await boot(browser, arms[0]); P.name = arms[0].name; say(P, P);
  for (const name of String(args.poses || poseName).split(',')) {
    await P.page.evaluate(fly, POSES[name]); await P.page.waitForTimeout(3000); await P.page.waitForFunction(settled, undefined, { timeout: 60000, polling: 400 }).catch(() => {}); await P.page.waitForTimeout(3000);
    const r = await P.page.evaluate(({ parts }) => {
      const I = window.__flyImage, R = window.__gl, set = (on) => { for (const k of parts) window.__flyPace[k].on = on; };
      const shot = (on) => { set(on); I.truth(16); const t = I.newest(), a = new Uint16Array(t.width * t.height * 4); R.readRenderTargetPixels(t, 0, 0, t.width, t.height, a); return a; };
      const half = (h) => { const e = (h >> 10) & 31, f = h & 1023, s = h & 32768 ? -1 : 1; return e === 0 ? s * f * 2 ** -24 : s * (1 + f / 1024) * 2 ** (e - 15); };
      const diff = (a, b) => { let n = 0, m = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { n++; m = Math.max(m, Math.abs(half(a[i]) - half(b[i]))); } return `${n} of ${a.length} values differ, by ${m.toExponential(1)} at most`; };
      const a = shot(false), b = shot(true), c = shot(false); set(true); let light = 0; for (let i = 0; i < a.length; i += 401) light += half(a[i]);
      return { 'off against off': diff(a, c), 'off against on': diff(a, b), light: light.toFixed(1) };
    }, { parts: String(args.toggle).split('+') });
    console.log(name, JSON.stringify(r), 'errors', P.errors.length);
  }
}
/* ---- a flying frame, by area ------------------------------------------- */
function tellAreas(A, prof, frames) {
  for (const [a, e] of [...areasOf(A, prof, frames)].sort((x, y) => y[1].ms - x[1].ms).filter(([a, e]) => a !== 'idle' && e.ms > 0.04)) console.log(`${e.ms.toFixed(2).padStart(7)} ms  ${a.padEnd(26)} ${[...e.by].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([l, v]) => `${v.toFixed(2)} ${l.replace(/\s+/g, ' ').slice(0, 95)}`).join(' | ')}`);
}
/** After a jump: who was not there yet, and until when. */
async function arrive(P, most = 60000) {
  const t0 = Date.now(), until = new Map();
  for (let done = false; !done && Date.now() - t0 < most;) {
    const missing = await P.page.evaluate(() => {
      const r = window.__fly, out = r.worldLoading ? ['curtain', ...(r.worldReadiness?.blocking ?? [])] : [];
      if (!r.terraStats?.sharp) out.push(`sharp ground (z${r.terraStats?.camTileZ}/${r.terraStats?.targetZ}, ${r.engine?.downloading ?? 0} loading)`);
      for (const k of ['satBuildings', 'satSkyline', 'satRoads', 'satVeg']) { const s = r[k]?.stats; for (const f of ['queued', 'building', 'births', 'dying']) if (Number(s?.[f] || 0) !== 0) out.push(`${k} ${f}`); }
      const held = window.__gl.__flyMainDraw?.preflight; if (held?.heldObjects) out.push('programs'); return [...out, ...(r.arrivals?.missing(null) ?? []).map((n) => `${n} (asked)`)];
    });
    done = missing.length === 0; for (const m of missing) until.set(m.replace(/ \(z.*/, ''), [Date.now() - t0, m]);
    if (!done) await P.page.waitForTimeout(300);
  }
  console.log(`  there after ${((Date.now() - t0) / 1000).toFixed(1)} s; last to come: ${[...until.values()].sort((a, b) => b[0] - a[0]).slice(0, 12).map(([t, m]) => `${m} ${(t / 1000).toFixed(1)}`).join(', ')}`);
}
async function flight(browser) {
  const { sunFor } = require('./pace-page.cjs'), runs = String(args.runs || 'nyclow@golden:.9:.6,powelllow@night').split(',').map((s) => { const [head, turn = 0, pitch = 0] = s.split(':'), [place, time = 'noon'] = head.split('@'); return { place, time, turn: +turn, pitch: +pitch }; });
  const P = await boot(browser, arms[0], { time: runs[0].time, settle: 1000 }); P.name = arms[0].name; say(P, P);
  const go = async (r, moving) => { const p = POSES[r.place]; await P.page.evaluate((s) => { window.__flySunOverride = s; }, await sunFor(p, r.time, args.date)); await P.page.evaluate(fly, p); await P.page.waitForTimeout(700); await arrive(P); await P.page.waitForTimeout(moving ? 1500 : 3000); await P.page.evaluate(({ r, v }) => { const h = window.__hold; if (r.turn || r.pitch) Object.assign(h, { free: true, turn: r.turn, pitch: r.pitch }); else h.v = v; const m = window.__m; m.js = []; m.at = []; m.on = true; }, { r, v: p[4] }); };
  const stop = () => P.page.evaluate(() => { const m = window.__m, h = window.__hold; m.on = false; h.v = 0; h.free = false; return { js: m.js, at: m.at }; });
  for (const r of runs) {
    console.log(`\n######## ${r.place} at ${r.time}${r.turn ? `, turning ${r.turn}, pulling ${r.pitch}` : ', straight on'} ${size.join('x')}`);
    await go(r); await P.cdp.send('Profiler.enable'); await P.cdp.send('Profiler.setSamplingInterval', { interval: Number(args.interval || 250) });
    const a = await metrics(P.cdp); await P.cdp.send('Profiler.start'); await P.page.waitForTimeout(Number(args.secs || 10) * 1000); const { profile: prof } = await P.cdp.send('Profiler.stop'), b = await metrics(P.cdp), m = await stop();
    const n = m.js.length, iv = m.at.slice(1).map((t, i) => t - m.at[i]), A = analyse(prof, n, mapDir()); fs.writeFileSync(path.join(out, `flight-${r.place}-${r.time}.json`), JSON.stringify({ prof, m }));
    console.log(`${n} frames: every ${r2(med(iv))} ms, p95 ${r2(med(iv, 0.95))}, worst ${r2(Math.max(...iv))}; JavaScript ${r2(med(m.js))} p95 ${r2(med(m.js, 0.95))}; the thread's own processor time ${r2((b.ThreadTime - a.ThreadTime) * 1000 / n)} ms a frame; busy when sampled ${r2(A.busy)}\nBY AREA, ms a frame`);
    tellAreas(A, prof, n); report(prof, m, `${r.place} ${r.time}`);
    if (args.shot) await P.page.screenshot({ path: path.join(out, `flight-${r.place}-${r.time}.jpg`), type: 'jpeg', quality: 90, timeout: 60000 }).catch((e) => console.log('  no picture:', e.message.slice(0, 80)));
    console.log('questions about programs: ' + JSON.stringify(await P.page.evaluate(() => window.__flyPace?.links?.stats ?? null)));
    await go(r, true); const c = await P.page.evaluate(census, 40); await stop();
    const sum = (i) => c.draws.reduce((x, d) => x + d[i], 0);
    console.log(`\nDRAWS a frame: ${sum(1).toFixed(0)} submissions, ${sum(4).toFixed(0)} calls, ${(sum(3) / 1e6).toFixed(2)} million triangles, ${c.renders} renders, uploads ${c.bytes.slice(0, 6).join(', ')}`);
    [...c.draws].sort((x, y) => y[3] - x[3]).slice(0, 46).forEach((d) => console.log(`${(d[3] / 1000).toFixed(0).padStart(8)}k tris ${String(d[4]).padStart(7)} calls ${String(d[2]).padStart(6)} ms  ${d[0]}`)); console.log('most calls:'); [...c.draws].sort((x, y) => y[1] - x[1]).slice(0, 24).forEach((d) => console.log(`${String(d[1]).padStart(8)} x ${String(d[2]).padStart(6)} ms ${(d[3] / 1000).toFixed(0).padStart(7)}k  ${d[0]}`));
    if (args.trace !== '0') await traceOf(browser, P);
  }
  console.log('errors', P.errors.length, P.errors[0] ?? '');
}

/** Name the stalls of a profile that session or profile has written: read --file=raw/profile-....cpuprofile; or the areas and stalls of a flight: read --file=raw/flight-....json */
const read = () => { if (/flight-.*json$/.test(args.file)) { const { prof, m } = JSON.parse(fs.readFileSync(args.file, 'utf8')); tellAreas(analyse(prof, m.js.length, mapDir()), prof, m.js.length); report(prof, m, path.basename(args.file)); } else report(JSON.parse(fs.readFileSync(args.file, 'utf8')), JSON.parse(fs.readFileSync(String(args.file).replace('.cpuprofile', '.frames.json'), 'utf8')), path.basename(args.file)); };
const MODES = { cost, profile, stalls, frame, memory, session, read, same, audit, flight };
if (!MODES[mode]) { console.error('usage: pace.cjs cost|profile|flight|stalls|frame|memory|session|same|audit --port=... (see the head of this file)'); process.exit(2); }
(async () => {
  if (mode === 'read') { read(); return; }
  fastCores(args.cores || '0xFFFF');
  await require('./slot.cjs').take('gpu', !!args.alone);
  const browser = await launch();
  try { await MODES[mode](browser); } finally { await browser.close(); }
  process.exit(0);
})().catch((e) => { console.error('FAIL', e.stack || e.message); process.exit(1); });
