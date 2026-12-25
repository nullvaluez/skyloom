/** FINISH LINE, IMAGE: the same flight, frame by frame, in two builds or two settings.
 *
 *   node scripts/finish/image-motion.cjs --port=3501 --out=<dir> --tag=new --pose=nycown --time=golden --v=250 [--turn=30] [--orbit=60]
 *        [--flags=-FINISH_IMAGE] [--init=file.js] [--warm=120] [--frames=24] [--truth=64] [--crops=2100:620:900:500,...]
 *        [--count]  instead of the picture, how many frames each pixel of the first crop remembers
 *        [--variants="a:uSharp=.2;uKeep=24,12|b:scale=.77"]  the path once for each set of the rebuild's numbers, on one page (truth=48 works here too)
 *
 * After the world has settled the page gets a clock of its own: every step is 1/60 s, however long it takes to draw, so two
 * runs show the same instants. Each captured frame is stored at one to one, per crop. --truth=N stores instead the average
 * of N samples of the same instant: what the frame should look like (needs FINISH_IMAGE on).
 */
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const { pathToFileURL } = require('node:url');
const { register } = require('node:module');
const a = Object.fromEntries(process.argv.slice(2).map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const source = fs.readFileSync(path.join(__dirname, 'shoot.cjs'), 'utf8');
const POSES = new Function(`return ${source.match(/const POSES = (\{[\s\S]*?\n\});/)[1]}`)();
const TIMES = { noon: null, forenoon: -30, golden: 7, winter: 25, dusk: -3, night: -20 }; // degrees of sun, negative first value = morning
const [W, H] = ({ wide: '5120x1440', hd: '1600x900' }[a.size] || a.size || '5120x1440').split('x').map(Number);
const out = path.resolve(a.out || '.graphics-review/finish/image/motion'), tag = a.tag || 'run', pose = POSES[a.pose || 'nycown'];
const crops = String(a.crops || `${W / 2 - 480}:${H / 2 - 100}:960:540`).split(',').map((c) => c.split(':').map(Number));
fs.mkdirSync(out, { recursive: true });

const CLOCK = `(() => {
  const raf = window.requestAnimationFrame.bind(window), now = performance.now.bind(performance), q = new Map();
  let on = false, v = 0, id = 1;
  window.requestAnimationFrame = (cb) => { const k = id++; q.set(k, cb); if (!on) raf((t) => { if (!on && q.delete(k)) cb(t); }); return k; };
  window.cancelAnimationFrame = (k) => q.delete(k);
  performance.now = () => (on ? v : now());
  window.__clock = { hold(t) { on = true; v = t; }, step(ms) { v += ms; const list = [...q.values()]; q.clear(); for (const cb of list) cb(v); } };
})();`;

(async () => {
  register('../_node-resolve.mjs', pathToFileURL(__filename));
  const { computeSun } = await import('../../lib/fly/sun-model.js');
  const want = TIMES[a.time || 'golden'], noon = Date.parse('2026-09-22T00:00:00Z') + (12 - pose[1] / 15) * 3600000;
  let sun = noon + 2 * 3600000;
  if (want != null) { const am = a.time === 'forenoon' ? -1 : 1, el = Math.abs(want) === want || am < 0 ? Math.abs(want) : want; let lo = 0, hi = 12 * 3600000; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (Math.asin(computeSun(pose[1], pose[0], noon + am * m).sinEl) * 180 / Math.PI > el) lo = m; else hi = m; } sun = Math.round(noon + am * lo); }
  await require('./slot.cjs').take('gpu');
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: a.lively ? 'no-preference' : 'reduce' });
  page.on('pageerror', (e) => console.log('PAGE', e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && /shader|WebGL|GLSL/i.test(m.text())) console.log('GL', m.text().slice(0, 1200)); });
  await page.addInitScript({ content: CLOCK });
  await page.addInitScript(({ sun, aircraft }) => {
    Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false });
    Object.assign(window, { __flyGovPin: 'hold', __flyVisualsOverride: 'enhanced', __flyTitleBypass: true, __flyBoostInfinite: true, __flySunOverride: sun, __flyWeatherOverride: 'baseline' });
    for (const [k, v] of [['fly-map-style-2', 'satellite'], ['fly-quality-tier', 'ultra'], ['fly-aircraft', aircraft], ['fly-controls-seen', '1'], ['fly-sound-on', '0'], ['fly-visuals', 'enhanced'], ['fly-f35-view', 'outside'], ['fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } })]]) localStorage.setItem(k, v);
  }, { sun, aircraft: a.aircraft || 'fighter' });
  if (typeof a.init === 'string') await page.addInitScript({ content: fs.readFileSync(a.init, 'utf8') });
  await page.route('**/api/aircraft?**', (r) => r.fulfill({ json: { ac: [], now: Date.now(), total: 0, source: 'review' } }));
  await page.route('**/api/weather**', (r) => r.fulfill({ json: { found: false } }));
  await page.goto(`http://127.0.0.1:${a.port || 3501}/?graphicsReview=1${a.flags ? `&flags=${a.flags}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => !!window.__fly?.operations && !!window.__flyStore && !!window.__fly.engine?.object, undefined, { timeout: 240000 });
  await page.evaluate(({ p, speed }) => {
    const r = window.__fly, s = window.__flyStore.getState(); r.operations.phase = 'airborne'; r.operations.profile = null; r.operations.warp(r.flight); s.setHangarOpen(false); s.setPhase('flying'); s.setCameraMode('chase');
    const f = r.flight, step = f.step.bind(f);
    f.step = (dt, c) => { const h = window.__hold; step(dt, { ...c, turn: 0, pitch: 0, boost: false }); if (!h) return;
      h.heading += h.turn * dt; const k = h.v * dt / Math.max(0.05, Math.cos(f.latDeg * Math.PI / 180)); h.x += Math.sin(h.heading) * k; h.z -= Math.cos(h.heading) * k; f.speed = h.speed;
      f.pos.set(h.x, h.y, h.z); f.heading = h.heading; f.bank = h.bank; f.pitch = 0; f.agl = f.pos.y - f.groundElev; if (f.view?.pos) f.view.pos.copy(f.pos); f.dynamics?.reset?.(); };
    r.warpToGeo(p[0], p[1], { altM: p[2], headingRad: p[3] * Math.PI / 180, name: null }); r.autopilot?.disengage?.();
    window.__hold = { x: f.pos.x, y: p[2], z: f.pos.z, heading: p[3] * Math.PI / 180, v: 0, turn: 0, bank: 0, speed }; r.chaseCam?.snap?.();
  }, { p: pose, speed: Number(a.v) || 180 });
  await page.waitForTimeout(3000);
  const settled = await page.waitForFunction(() => { const r = window.__fly; if (!r || r.worldLoading || !r.terraStats?.sharp) return false; for (const k of ['satBuildings', 'satSkyline', 'satRoads', 'satVeg']) { const q = r[k]?.stats; if (q && ['queued', 'building', 'sampling', 'draping', 'births', 'dying'].some((f) => Number(q[f]) > 0)) return false; } return true; }, undefined, { timeout: 90000 }).then(() => true, () => false);
  await page.waitForTimeout(Number(a.settle || 4000));
  const info = await page.evaluate(({ v, turn, orbit }) => {
    const r = window.__fly; let scene = r.engine.object; while (scene.parent) scene = scene.parent; const root = scene.__r3f.root.getState();
    window.__gl = root.gl; window.__canvas = root.gl.domElement; window.__clock.hold(1e6); root.clock.oldTime = 1e6; root.clock.elapsedTime = 1000;
    const clouds = window.__flyComposer?.passes.find((p) => 'driftX' in p); if (clouds) clouds.driftX = clouds.driftZ = clouds.elapsed = 0;
    Object.assign(window.__hold, { v, turn: turn * Math.PI / 180, bank: turn * Math.PI / 180 * 1.6 });
    if (orbit) window.__orbit = { az: 0, rate: orbit };
    window.__tick = () => { if (window.__orbit) { window.__orbit.az += window.__orbit.rate / 60; window.__reviewCamera = { az: window.__orbit.az, el: 12, dist: 40, fov: 42 }; } window.__clock.step(1000 / 60); };
    return { canvas: [root.gl.domElement.width, root.gl.domElement.height], render: window.__flyImage ? [window.__flyImage.view.renderW, window.__flyImage.view.renderH] : null };
  }, { v: Number(a.v || 0), turn: Number(a.turn || 0), orbit: Number(a.orbit || 0) });
  console.log(`${tag} settled=${settled} ${JSON.stringify(info)}`);
  const scale = info.canvas[0] / W, runs = a.variants ? a.variants.split('|') : [tag];
  for (const run of runs) {
  const [name, list] = run.split(':'), set = (list || '').split(';').filter((kv) => kv && !kv.startsWith('truth='));
  const truth = Number(list?.match(/truth=(\d+)/)?.[1] ?? a.truth ?? 0);
  await page.evaluate(({ set, start }) => {
    const h = window.__hold; window.__start ??= { ...h }; Object.assign(h, window.__start, { v: 0, turn: 0, bank: 0 }); window.__fly.chaseCam?.snap?.(); if (window.__orbit) window.__orbit.az = 0;
    const clouds = window.__flyComposer?.passes.find((p) => 'driftX' in p); if (clouds) clouds.driftX = clouds.driftZ = clouds.elapsed = 0;
    for (const kv of set) { const [k, v] = kv.split('='), n = v.split(',').map(Number), t = window.__flyImage; if (k === 'scale') t.fixed(n[0]); else if (k === 'bias') t.tune.sampling.bias = n[0]; else if (n.length > 1) t.tune[k].value.set(...n); else t.tune[k].value = n[0]; }
  }, { set });
  // The chase camera remembers: let it come to rest before every run, so that all runs see the same instants.
  for (let i = 0; i < 240; i++) { await page.evaluate(() => window.__tick()); if (i % 8 === 0) await page.waitForTimeout(8); }
  await page.evaluate(() => Object.assign(window.__hold, window.__start));
  for (let i = 0; i < Number(a.warm || 120); i++) { await page.evaluate(() => window.__tick()); await page.waitForTimeout(8); }
  for (let i = 0; i < Number(a.frames || 24); i++) {
    const shots = await page.evaluate(({ crops, truth, scale, count }) => {
      window.__tick(); if (truth) window.__flyImage.truth(truth);
      if (count) { // how much each pixel remembers, 0 to 32 frames as grey
        const past = window.__flyImage.newest(), [x, y, w, h] = crops[0], px = new Uint16Array(w * h * 4), R = window.__gl; R.readRenderTargetPixels(past, x, past.height - y - h, w, h, px);
        const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h);
        const half = (v) => { const e = (v >> 10) & 31, m = v & 1023; return e ? 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24; };
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = ((h - 1 - j) * w + i) * 4, o = (j * w + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = Math.min(255, half(px[k + 3]) * 255); im.data[o + 3] = 255; }
        g.putImageData(im, 0, 0); return [c.toDataURL('image/png')];
      }
      return crops.map(([x, y, w, h]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(window.__canvas, x * scale, y * scale, w * scale, h * scale, 0, 0, w, h); return c.toDataURL('image/png'); });
    }, { crops, truth, scale, count: !!a.count });
    shots.forEach((d, k) => fs.writeFileSync(path.join(out, `${name}_c${k}_f${String(i).padStart(2, '0')}.png`), Buffer.from(d.split(',')[1], 'base64')));
  }
  }
  const cam = await page.evaluate(() => { const r = window.__fly, s = window.__flyImage; return { pos: r.flight.pos.toArray().map((x) => +x.toFixed(2)), cut: s?.lastCut(), programs: window.__flyStats?.composerWarm?.status }; });
  console.log(`${tag} done ${JSON.stringify(cam)}`);
  await browser.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
