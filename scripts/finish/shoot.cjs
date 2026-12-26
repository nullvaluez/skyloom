/** FINISH LINE capture tool: stills, film strips and frame times of a running build (dev or production) on the real GPU.
 *
 *   node scripts/finish/shoot.cjs --port=3501 --out=<dir> --shots="nyclow@golden,nyc@night/cockpit,rio@golden/orbit:35:8:42/f35"
 *
 * A shot is pose@time[/view][/aircraft].
 *   view      chase (default) | cockpit | orbit:AZ:EL:DIST[:FOV] degrees and metres round the aircraft (AZ 0 = behind, 90 = its right side, 180 = head on)
 *   aircraft  a hangar id: fighter military warbird-jet warbird-prop prop glider bizjet airliner cargo flying-wing f35 c17 concorde
 * --size=2560x1440 | wide (5120x1440, the owner's monitor) | hd (1600x900)     --quality=ultra
 * --strip=pose:SEC:SPEED[:TURN[:PITCH]]  after that pose's still, fly it and save 8 frames, frame times and the pop meter (stick -1..1)
 * --flags=NAME,-NAME   --query="key=value&..."   --wx='{"found":true,"cloudCoverPct":60,...}' the /api/weather answer (default: baseline weather)
 * --hud  keep the interface in the picture      --settle=3500      --init=file.js  script run in the page before the game
 * --eval=file.js  run after each pose settles, may return JSON for the report      --perf  vsync off, takes every GPU slot (frame cost only)
 * GPU lock: at most 3 captures at once over all worktrees (.graphics-review/finish-locks); --perf waits for all three.
 */
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const { pathToFileURL } = require('node:url');
const { register } = require('node:module');
const args = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const POSES = {
  // lat, lon, altitude MSL (m), heading (deg)
  nycown: [40.7205, -74.0225, 975, 39], nyclow: [40.698, -74.020, 305, 32], nyc: [40.7311, -73.9892, 543, 6], midtown: [40.7441, -73.9866, 230, 26], street: [40.7536, -73.9840, 95, 29], centralpark: [40.760, -73.985, 420, 30],
  harlem: [40.83, -73.945, 305, 200], brooklyn: [40.690, -73.985, 330, 340], hudsonlow: [40.742, -74.018, 60, 20], jfk: [40.625, -73.80, 420, 45], paris: [48.853, 2.286, 420, 57], parislow: [48.8675, 2.3072, 190, 68], tokyo: [35.67, 139.73, 650, 20],
  dubai: [25.180, 55.262, 420, 35], rio: [-22.94, -43.14, 700, 260], riolow: [-22.968, -43.178, 180, 320], chicago: [41.868, -87.612, 420, 330], london: [51.500, -0.135, 420, 80], sf: [37.785, -122.43, 480, 60], hongkong: [22.285, 114.165, 420, 150],
  suburb: [40.0119, -82.8946, 420, 68], powell: [40.199, -83.0811, 520, 339], powelllow: [40.165, -83.08, 340, 20], farm: [41.95, -93.6, 560, 45],
  yosemite: [37.72, -119.66, 2350, 76], elcap: [37.715, -119.675, 1950, 85], canyon: [36.098, -112.101, 2050, 300], napali: [22.175, -159.665, 700, 60], napalilow: [22.183, -159.650, 90, 70], alps: [46.5935, 7.9091, 2700, 185], alpsforest: [46.62, 7.90, 2350, 150],
  fjord: [62.08, 7.03, 900, 100], geiranger: [62.115, 7.10, 1100, 135], rainier: [46.80, -121.90, 2300, 80], smokies: [35.61, -83.48, 1900, 140], patagonia: [-50.95, -73.10, 1500, 320], bigsur: [36.24, -121.82, 450, 330],
  sahara: [25.2, 8.6, 1500, 80], amazon: [-3.3, -60.55, 420, 60], ocean: [38.0, -124.5, 120, 80], cruise: [46.3, 8.4, 9500, 10], cruiseocean: [38.0, -124.5, 9500, 80], incloud: [40.7205, -74.0225, 1750, 39], abovecloud: [40.7205, -74.0225, 3300, 39],
};
if (typeof args.posefile === 'string') Object.assign(POSES, JSON.parse(fs.readFileSync(args.posefile, 'utf8')));
// Degrees of sun elevation on 22 September. The first list is the falling sun of the afternoon, the second the rising one.
const TIMES = { noon: null, winter: 25, morning: 25, golden: 7, sunset: 1, dusk: -3, night: -20, predawn: -5, dawn: 2, sunrise: 6, early: 14, forenoon: 30, small: -62 }; // small: the small hours, about two at night
const AM = new Set(['predawn', 'dawn', 'sunrise', 'early', 'forenoon', 'small']);
const SIZES = { wide: '5120x1440', hd: '1600x900' };
const url = args.url || `http://127.0.0.1:${args.port || 3500}`, out = path.resolve(args.out || '.graphics-review/finish/shots');
fs.mkdirSync(out, { recursive: true });
const [width, height] = String(SIZES[args.size] || args.size || '2560x1440').split('x').map(Number);
const parse = s => { const [head, ...rest] = s.trim().split('/'), [name, time = 'noon'] = head.split('@'); const o = { name, time, view: 'chase', aircraft: 'fighter' };
  for (const r of rest) { if (r === 'chase' || r === 'cockpit') o.view = r; else if (r.startsWith('orbit')) { const [, az = 35, el = 8, dist = 40, fov = 42] = r.split(':').map((x, i) => i ? +x : x); o.view = 'orbit'; o.orbit = { az, el, dist, fov }; } else o.aircraft = r; }
  if (!POSES[name]) throw Error('unknown pose ' + name + '. Known: ' + Object.keys(POSES).join(' ')); if (!(time in TIMES)) throw Error('unknown time ' + time + '. Known: ' + Object.keys(TIMES).join(' ')); return o; };
const shots = String(args.shots || 'nycown@golden').split(',').map(parse);
const strips = Object.fromEntries(String(args.strip === true ? '' : args.strip || '').split(',').filter(Boolean).map(s => { const [p, sec, v, turn, pitch] = s.split(':'); return [p, { sec: +sec || 10, v: +v || 220, turn: +turn || 0, pitch: +pitch || 0 }]; }));
const { take } = require('./slot.cjs');
const HIDE = 'body *{visibility:hidden!important}canvas[data-look-canvas]{visibility:visible!important}';
const report = { url, flags: args.flags || '', size: `${width}x${height}`, shots: [], strips: [], errors: [] };
const save = () => fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));

(async () => {
  register('../_node-resolve.mjs', pathToFileURL(__filename));
  const { computeSun } = await import('../../lib/fly/sun-model.js');
  const day = Date.parse((args.date || '2026-09-22') + 'T00:00:00Z');
  const utcFor = ([lat, lon], t) => { const noon = day + (12 - lon / 15) * 3600000; if (TIMES[t] == null) return noon + 2 * 3600000; const side = AM.has(t) ? -1 : 1; let lo = 0, hi = 12 * 3600000;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (Math.asin(computeSun(lon, lat, noon + side * m).sinEl) * 180 / Math.PI > TIMES[t]) lo = m; else hi = m; } return Math.round(noon + side * lo); };
  await take('gpu', !!args.perf);
  const browser = await chromium.launch({ channel: 'chrome', headless: !args.headed, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-gpu-benchmarking', ...(args.perf ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []), ...(args.sound ? ['--autoplay-policy=no-user-gesture-required'] : [])] });
  // One page per aircraft: the choice is made before the game mounts.
  const groups = []; for (const s of shots) { const g = groups.find(x => x.aircraft === s.aircraft); if (g) g.shots.push(s); else groups.push({ aircraft: s.aircraft, shots: [s] }); }
  for (const g of groups) {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: Number(args.dpr || 1) }), page = await ctx.newPage();
    page.on('pageerror', e => { report.errors.push('pageerror ' + e.message.slice(0, 600)); save(); });
    page.on('console', m => { const t = m.text(); if (m.type() === 'error' && /shader|WebGL|GLSL|ReferenceError|TypeError|Error:/i.test(t)) { report.errors.push(t.slice(0, 3000)); save(); } });
    const first = g.shots[0];
    await page.addInitScript(({ quality, sun, aircraft, live, hud }) => {
      window.__reviewNoHud = !hud; // the HUD is in the canvas, a style cannot hide it
      Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false });
      window.__flyGovPin = 'hold'; window.__flyVisualsOverride = 'enhanced'; window.__flyTitleBypass = true; window.__flyBoostInfinite = true; window.__flySunOverride = sun; if (!live) window.__flyWeatherOverride = 'baseline';
      try { for (const [k, v] of [['fly-map-style-2', 'satellite'], ['fly-quality-tier', quality], ['fly-aircraft', aircraft], ['fly-controls-seen', '1'], ['fly-sound-on', '0'], ['fly-visuals', 'enhanced'], ['fly-f35-view', 'outside'], ['fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } })]]) localStorage.setItem(k, v); } catch {}
    }, { quality: args.quality || 'ultra', sun: utcFor(POSES[first.name], first.time), aircraft: g.aircraft, live: typeof args.wx === 'string', hud: !!args.hud });
    if (typeof args.init === 'string') await page.addInitScript({ content: fs.readFileSync(args.init, 'utf8') });
    if (!args.traffic) await page.route('**/api/aircraft?**', r => r.fulfill({ json: { ac: [], now: Date.now(), total: 0, source: 'review' } }));
    await page.route('**/api/weather**', r => { // the place that was asked for stands in the answer, or the game waits for its sky until the time is up
      const q = new URL(r.request().url()).searchParams; return r.fulfill({ json: { ...(typeof args.wx === 'string' ? JSON.parse(args.wx) : { found: false }), retrievedAt: Date.now(), cell: { lat: Number(q.get('lat')), lon: Number(q.get('lon')) } } }); });
    const u = new URL(url); u.searchParams.set('graphicsReview', '1'); if (args.flags) u.searchParams.set('flags', args.flags); if (typeof args.query === 'string') for (const [k, v] of new URLSearchParams(args.query)) u.searchParams.set(k, v);
    await page.goto(u.href, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => !!window.__fly?.operations && !!window.__flyStore && !!window.__fly.engine?.object, undefined, { timeout: 240000 });
    await page.evaluate(() => {
      const r = window.__fly, s = window.__flyStore.getState(); r.operations.phase = 'airborne'; r.operations.profile = null; r.operations.warp(r.flight); s.setHangarOpen(false); s.setPhase('flying');
      const f = r.flight, step = f.step.bind(f);
      f.step = (dt, c, floor) => { const h = window.__hold; if (!h) return step(dt, { ...c, turn: 0, pitch: 0, boost: false }, floor); if (h.free) return step(dt, { ...c, turn: h.turn || 0, pitch: h.pitch || 0, boost: !!h.boost }, floor);
        step(dt, { ...c, turn: 0, pitch: 0, boost: false }); if (h.v) { const k = h.v * dt / Math.max(.05, Math.cos(f.latDeg * Math.PI / 180)); h.x += Math.sin(h.heading) * k; h.z -= Math.cos(h.heading) * k; h.y = Math.max(h.y, (f.groundElev || 0) + 60); }
        f.pos.set(h.x, h.y, h.z); f.heading = h.heading; f.bank = h.bank || 0; f.pitch = 0; f.agl = f.pos.y - f.groundElev; if (f.view?.pos) f.view.pos.copy(f.pos); f.dynamics?.reset?.(); };
      let scene = r.engine.object; while (scene.parent) scene = scene.parent; window.__scene = scene; window.__gl = scene.__r3f.root.getState().gl; window.__gl.domElement.setAttribute('data-look-canvas', '');
    });
    let last = null;
    for (const s of g.shots) {
      const p = POSES[s.name], sun = utcFor(p, s.time), tag = `${s.name}__${s.time}${s.view === 'chase' ? '' : '__' + (s.orbit ? `orbit${s.orbit.az}_${s.orbit.el}_${s.orbit.dist}` : s.view)}${s.aircraft === 'fighter' ? '' : '__' + s.aircraft}`; let settled = true;
      if (last !== s.name) { const t0 = Date.now();
        await page.evaluate(({ p, sun }) => { const r = window.__fly; window.__flyStore.getState().setCameraMode('chase'); window.__reviewCamera = null; window.__hold = null; window.__flySunOverride = sun; r.warpToGeo(p[0], p[1], { altM: p[2], headingRad: p[3] * Math.PI / 180, name: null }); r.autopilot?.disengage?.();
          const f = r.flight; window.__hold = { x: f.pos.x, y: p[2], z: f.pos.z, heading: p[3] * Math.PI / 180, v: 0 }; r.chaseCam?.snap?.(); }, { p, sun });
        await page.waitForTimeout(2500);
        settled = await page.waitForFunction(() => { const r = window.__fly; if (!r || r.worldLoading || !r.terraStats?.sharp || r.landmarks?.ready === false) return false; if (r.arrivals?.missing(null).some((n) => n !== 'programs' && n !== 'shadows' && !(n === 'weather' && window.__weatherPinned))) return false; for (const k of ['satBuildings', 'satSkyline', 'satRoads', 'satVeg']) { const q = r[k]?.stats; if (q && ['queued', 'building', 'sampling', 'draping', 'births', 'dying'].some(f => Number(q[f] || 0) !== 0)) return false; } return true; }, undefined, { timeout: Number(args.world || 150000), polling: 500 }).then(() => true, () => false);
        console.log(`POSE ${s.name} settled=${settled} ${Date.now() - t0} ms${settled ? '' : ' still missing: ' + await page.evaluate(() => window.__fly.arrivals?.missing(null).join(' ')).catch(() => '?')}`); last = s.name;
      } else await page.evaluate(v => { window.__flySunOverride = v; }, sun);
      await page.evaluate(({ view, orbit }) => { const st = window.__flyStore.getState(), r = window.__fly; st.selectF35View?.(view === 'cockpit'); window.__reviewCamera = orbit ? { ...orbit } : null;
        // Builds without the review camera hook: hold the photo rig instead (the simulation pauses).
        if (orbit && !window.__reviewCameraHook) { st.setCameraMode('photo'); const q = r.photoRig; if (q) { q._look.yaw = orbit.az * Math.PI / 180; q._look.pitch = orbit.el * Math.PI / 180; q._dist = q._distTarget = orbit.dist; q._initialized = false; } } else if (st.cameraMode === 'photo') st.setCameraMode('chase'); }, s);
      await page.waitForTimeout(Number(args.settle || 3500));
      const ask = async () => (typeof args.eval === 'string' ? page.evaluate(fs.readFileSync(args.eval, 'utf8')).catch(e => 'eval failed: ' + e.message) : undefined), extra = await ask();
      await page.screenshot({ path: path.join(out, tag + '.png'), ...(args.hud ? {} : { style: HIDE }), timeout: 60000 });
      const stat = await page.evaluate(async () => { const gl = window.__gl, r = window.__fly, t = []; let l = performance.now(); await new Promise(res => { let n = 0; const f = now => { t.push(now - l); l = now; if (++n < 90) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); }); t.shift(); t.sort((a, b) => a - b);
        return { calls: gl.info.render.calls, tris: gl.info.render.triangles, programs: gl.info.programs.length, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries, buffer: [gl.domElement.width, gl.domElement.height], medMs: +t[t.length >> 1].toFixed(2), p95Ms: +t[Math.floor(t.length * .95)].toFixed(2), agl: Math.round(r.flight.pos.y - r.flight.groundElev), heapMB: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6) }; });
      report.shots.push({ file: tag + '.png', ...s, settled, ...stat, ...(extra === undefined ? {} : { extra }) }); save();
      console.log(`SHOT ${tag}.png draws=${stat.calls} tris=${(stat.tris / 1e6).toFixed(2)}M programs=${stat.programs} buffer=${stat.buffer.join('x')} frame=${stat.medMs}/${stat.p95Ms} ms agl=${stat.agl}`);
      const st = strips[s.name]; if (!st || report.strips.some(x => x.tag === tag)) continue;
      const res = await page.evaluate(async ({ sec, v, turn, pitch }) => {
        const gl = window.__gl, src = gl.domElement, W = 192, H = 108, BX = 16, BY = 9, c = document.createElement('canvas'); c.width = W; c.height = H; const g2 = c.getContext('2d', { willReadFrequently: true }), prev = new Float32Array(BX * BY), cur = new Float32Array(BX * BY), aspect = src.width / src.height, fw = Math.round(720 * aspect);
        const mk = () => { const x = document.createElement('canvas'); x.width = fw; x.height = 720; return x; }; let A = mk(), B = mk(), have = false, l = performance.now(); const t0 = l, times = [], pops = [], film = []; let next = 0; const h = window.__hold;
        if (turn || pitch) { h.free = true; h.turn = turn; h.pitch = pitch; } else h.v = v;
        await new Promise(done => { const raf = now => { times.push(now - l); l = now; const el = (now - t0) / 1000; [A, B] = [B, A]; B.getContext('2d').drawImage(src, 0, 0, fw, 720); g2.drawImage(src, 0, 0, W, H); const d = g2.getImageData(0, 0, W, H).data; cur.fill(0);
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; cur[Math.floor(y / 12) * BX + Math.floor(x / 12)] += (.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]) / 144; }
          if (have) { const diff = Array.from(cur, (q, i) => q - prev[i]), med = diff.slice().sort((a, b) => a - b)[diff.length >> 1], hits = []; diff.forEach((q, i) => { const by = Math.floor(i / BX), bx = i % BX; if (Math.abs(q - med) > 9 && !(bx >= 6 && bx <= 9 && by >= 4 && by <= 7)) hits.push([bx, by, +(q - med).toFixed(1)]); });
            if (hits.length) { const e = { t: +el.toFixed(2), dt: +times.at(-1).toFixed(1), blocks: hits.length, max: hits.reduce((m, q) => Math.max(m, Math.abs(q[2])), 0) }; if (pops.filter(q => q.a).length < 6) { e.a = A.toDataURL('image/jpeg', .85); e.b = B.toDataURL('image/jpeg', .85); } pops.push(e); } }
          prev.set(cur); have = true; if (el >= next) { film.push(B.toDataURL('image/jpeg', .9)); next += Math.max(.2, sec / 8); } if (el < sec) requestAnimationFrame(raf); else done(); }; requestAnimationFrame(raf); });
        h.v = 0; h.free = false; const f = window.__fly.flight; h.x = f.pos.x; h.y = f.pos.y; h.z = f.pos.z; h.heading = f.heading; const q = times.slice(2).sort((a, b) => a - b);
        return { frames: q.length, medMs: +q[q.length >> 1].toFixed(2), p95Ms: +q[Math.floor(q.length * .95)].toFixed(2), maxMs: +q.at(-1).toFixed(1), over50: q.filter(x => x > 50).length, pops, film };
      }, st);
      res.film.forEach((d, i) => fs.writeFileSync(path.join(out, `${tag}__film${i}.jpg`), Buffer.from(d.split(',')[1], 'base64'))); let n = 0; for (const q of res.pops) if (q.a) { for (const k of ['a', 'b']) { fs.writeFileSync(path.join(out, `${tag}__pop${n}${k}.jpg`), Buffer.from(q[k].split(',')[1], 'base64')); delete q[k]; } q.file = n++; } delete res.film;
      report.strips.push({ tag, ...st, ...res, extra: await ask() }); save(); last = null;
      console.log(`STRIP ${tag} ${st.sec}s med=${res.medMs} p95=${res.p95Ms} max=${res.maxMs} >50ms=${res.over50} popFrames=${res.pops.length} worst=${Math.max(0, ...res.pops.map(q => q.max)).toFixed(1)}`);
    }
    await ctx.close();
  }
  save(); await browser.close(); console.log(`DONE errors=${report.errors.length} -> ${out}`); for (const e of [...new Set(report.errors)].slice(0, 5)) console.log('  ', e.slice(0, 400)); process.exit(0);
})().catch(e => { report.errors.push('fatal ' + e.message); save(); console.error(e); process.exit(1); });
