/** WORLD OVERHAUL container capture: fixed poses x sun elevations on the shipped Enhanced path,
 * rendered by the cloud container's SOFTWARE WebGL (SwiftShader) against the LIVE tile hosts.
 *
 * This is the look-pass-capture.cjs protocol (same poses, same hold, same sun solve) with the
 * hardware-renderer refusal removed, so a still can be produced where there is no GPU.
 * It is APPEARANCE evidence only. It says nothing about frame rate, and nothing about motion:
 * shimmer, pop-in and pacing belong to the owner's RTX 5080.
 *
 *   node scripts/overhaul-capture.cjs --label=baseline --url=http://localhost:3100
 *   Options: --poses=nyc-street,yosemite  --times=noon,golden,dusk,night
 *            --shots=nyc-street__noon,powell__golden   exact pose__time pairs
 *            --flags=-NAME,OTHER  --quality=high|ultra|medium  --settle=1500
 *            --width=1280 --height=720  --out=<absolute dir>  --worldTimeout=300000  --list
 *            --budgetK=40   streaming allowance multiplier for software rendering (harness-budget.js)
 *            --view=world|chase|cockpit   world (default) = outside camera with the player aircraft hidden,
 *                                         so the world is the subject; chase = the default player framing
 *            --posefile=<json>  extra poses merged over the fixed set
 *            --nolock   do not wait for another capture on this machine to finish (default: one at a time)
 *            --streamScale=0.2  the world streams at this fraction of the viewport (software frames are
 *                               fill-rate bound, and streaming is paced per frame), then the page returns to
 *                               the full viewport and --finalFrames=8 full-size frames are rendered before the
 *                               screenshot. 1 = stream at full size.
 *
 * Output: <out or .graphics-review/overhaul/<label>>/<pose>__<time>.png + manifest.json
 * (render calls, triangles, programs, textures, per-engine stats, image metrics per shot).
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { pathToFileURL } = require('node:url');
const { register } = require('node:module');

const args = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));

const POSES = {
  'nyc-street': { lat: 40.7311, lon: -73.9892, altM: 543, headingDeg: 6, note: 'facades, street canyons, mid skyline' },
  'nyc-harbor': { lat: 40.6890, lon: -74.0280, altM: 420, headingDeg: 30, note: 'water, skyline layering' },
  'nyc-cruise': { lat: 40.62, lon: -74.08, altM: 7000, headingDeg: 30, note: 'horizon haze, altitude atmosphere' },
  'powell': { lat: 40.1990, lon: -83.0811, altM: 630, headingDeg: 339, note: 'suburb, vegetation, flat light' },
  'yosemite': { lat: 37.72, lon: -119.66, altM: 2850, headingDeg: 76, note: 'terrain relief, valley haze' },
  'alps': { lat: 46.5935, lon: 7.9091, altM: 3150, headingDeg: 185, note: 'snow, ridgeline layering' },
  'rio': { lat: -22.94, lon: -43.14, altM: 1100, headingDeg: 260, note: 'coast, hills, city depth' },
  // Low over open country: the ground itself is the subject (texture, fields, tree line).
  'ohio-low': { lat: 40.2550, lon: -83.3200, altM: 420, headingDeg: 45, note: 'farmland at low altitude, ground texture, tree lines' },
  // Low over a forested valley floor: trees as a mass, river, rock.
  'yosemite-low': { lat: 37.7300, lon: -119.6200, altM: 1500, headingDeg: 80, note: 'valley floor forest at low altitude' },
  'nyc-skyline-sun': { lat: 40.7080, lon: -73.9650, altM: 420, headingDeg: 268, note: 'Manhattan skyline against the low sun, river in front' },
  'powell-sun': { lat: 40.1990, lon: -83.0811, altM: 630, headingDeg: 268, note: 'flat suburb into the low sun' },
  'yosemite-sun': { lat: 37.72, lon: -119.66, altM: 2850, headingDeg: 268, note: 'granite valley into the low sun' },
  'nyc-cruise-sun': { lat: 40.62, lon: -74.08, altM: 7000, headingDeg: 268, note: 'cruise altitude into the low sun' },
};
const TIMES = { noon: null, golden: 7, dusk: -3, night: -20 };
if (typeof args.posefile === 'string') Object.assign(POSES, JSON.parse(fs.readFileSync(path.resolve(args.posefile), 'utf8')));
if (args.list) { console.log(JSON.stringify({ poses: POSES, times: TIMES }, null, 1)); process.exit(0); }

const label = String(args.label || 'wip');
const url = args.url || process.env.FLY_URL || 'http://localhost:3100';
const flags = typeof args.flags === 'string' ? args.flags : '';
const quality = args.quality || 'high';
const date = args.date || '2026-09-22';
const shotPairs = typeof args.shots === 'string' ? args.shots.split(',').map(s => s.trim().split('__')).filter(([p, t]) => POSES[p] && t in TIMES) : null;
const poseNames = shotPairs ? [...new Set(shotPairs.map(([p]) => p))] : (typeof args.poses === 'string' ? args.poses.split(',') : ['nyc-street', 'powell', 'yosemite']).filter(n => POSES[n]);
const allTimes = (typeof args.times === 'string' ? args.times.split(',') : ['noon']).filter(n => n in TIMES);
const timesFor = pose => shotPairs ? shotPairs.filter(([p]) => p === pose).map(([, t]) => t) : allTimes;
const viewport = { width: Number(args.width || 1280), height: Number(args.height || 720) };
const view = ['world', 'chase', 'cockpit'].includes(args.view) ? args.view : 'world';
const streamScale = Math.min(1, Math.max(0.05, Number(args.streamScale || 0.2)));
const streamViewport = { width: Math.max(160, Math.round(viewport.width * streamScale / 2) * 2), height: Math.max(90, Math.round(viewport.height * streamScale / 2) * 2) };
const finalFrames = Math.max(1, Number(args.finalFrames || 8));
const out = path.resolve(typeof args.out === 'string' ? args.out : path.join(__dirname, '..', '.graphics-review', 'overhaul', label));
fs.mkdirSync(out, { recursive: true });

const report = { label, url, flags, quality, date, viewport, streamViewport: streamScale < 1 ? streamViewport : null, finalFrames, view, venue: 'Cloud container / bundled Chromium / SOFTWARE WebGL (SwiftShader) / live tile hosts. Stills only: no frame-rate or motion verdict.', captures: [], errors: [], warnings: [] };
try { report.captures = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8')).captures || []; } catch {}
const save = () => fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(report, null, 2));

async function imageMetrics(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const band = (y0, y1) => {
    const top = Math.round(y0 * info.height), bottom = Math.round(y1 * info.height);
    let n = 0, sumL = 0, sumL2 = 0, sumS = 0; const rgb = [0, 0, 0], hist = new Uint32Array(256);
    for (let y = top; y < bottom; y += 2) for (let x = 0; x < info.width; x += 2) {
      const i = (y * info.width + x) * 3, r = data[i], g = data[i + 1], b = data[i + 2];
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      n++; sumL += l; sumL2 += l * l; sumS += mx ? (mx - mn) / mx : 0; rgb[0] += r; rgb[1] += g; rgb[2] += b; hist[Math.round(l)]++;
    }
    const pct = q => { let acc = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= q * n) return v; } return 255; };
    const mean = sumL / n, round = v => Math.round(v * 100) / 100;
    return { meanLuma: round(mean), lumaStd: round(Math.sqrt(Math.max(0, sumL2 / n - mean * mean))), p05: pct(0.05), p50: pct(0.5), p95: pct(0.95), meanSat: round(sumS / n), meanRGB: rgb.map(v => round(v / n)) };
  };
  return { space: 'display sRGB bytes', frame: band(0, 1), upper: band(0, 0.33), middle: band(0.33, 0.66), lower: band(0.66, 1) };
}

const HIDE = 'body *{visibility:hidden!important}canvas[data-look-canvas]{visibility:visible!important}';

async function waitWorld(page, timeout) {
  const t0 = Date.now();
  const settled = await page.waitForFunction(() => {
    const r = window.__fly; if (!r || r.worldLoading || !r.terraStats?.sharp) return false;
    for (const k of ['satBuildings', 'satSkyline', 'satRoads', 'satVeg']) { const s = r[k]?.stats; if (s && ['queued', 'building', 'sampling', 'draping', 'births', 'dying'].some(f => Number(s[f] || 0) !== 0)) return false; }
    return true;
  }, undefined, { timeout, polling: 1500 }).then(() => true, () => false);
  return { settled, ms: Date.now() - t0 };
}

// The renderer is cached at boot (window.__overhaulGl): a warp can drop window.__fly.engine for a moment.
const frameNow = page => page.evaluate(() => window.__overhaulGl.info.render.frame);
async function waitFrames(page, n, timeout = 240000) {
  const from = await frameNow(page);
  await page.waitForFunction(({ from, n }) => window.__overhaulGl.info.render.frame >= from + n, { from, n }, { timeout, polling: 500 }).catch(() => {});
  return (await frameNow(page)) - from;
}
const pending = page => page.evaluate(() => {
  const r = window.__fly, o = { worldLoading: !!r.worldLoading, terra: r.terraStats ? `${r.terraStats.camTileZ}/${r.terraStats.targetZ} sharp=${r.terraStats.sharp} dl=${r.terraStats.downloading} ${r.terraStats.sharpReason || ''}` : null };
  for (const k of ['satBuildings', 'satSkyline', 'satRoads', 'satVeg']) { const s = r[k]?.stats; if (s) o[k] = ['queued', 'building', 'sampling', 'draping', 'births', 'dying'].map(f => Number(s[f] || 0)).join('/'); }
  return o;
});

// One capture at a time on this machine. Software rendering takes every core, so two
// captures at once both run at half speed and neither world settles. The lock is a
// directory (mkdir is atomic) holding its owner's pid; a dead owner, or one older than
// 45 minutes, is taken over. --nolock opts out; OVERHAUL_CAPTURE_LOCK moves the lock.
const LOCK = args.nolock ? null : (process.env.OVERHAUL_CAPTURE_LOCK || path.join(require('node:os').tmpdir(), 'skyloom-overhaul-capture.lock'));
async function acquireLock() {
  if (!LOCK) return;
  const t0 = Date.now(), ownerFile = path.join(LOCK, 'owner');
  let told = false;
  for (;;) {
    try { fs.mkdirSync(LOCK); fs.writeFileSync(ownerFile, JSON.stringify({ pid: process.pid, label, t: Date.now() })); break; } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let owner = null, age = 0, alive = false;
      try { owner = JSON.parse(fs.readFileSync(ownerFile, 'utf8')); } catch {}
      try { age = Date.now() - fs.statSync(LOCK).mtimeMs; } catch { continue; }
      if (owner?.pid) { try { process.kill(owner.pid, 0); alive = true; } catch (err) { alive = err.code === 'EPERM'; } }
      const stale = owner ? (!alive || Date.now() - owner.t > 45 * 60000) : age > 10000;
      if (stale) { console.log(`LOCK ${label} taking over a stale capture lock (pid ${owner?.pid ?? '?'}, ${owner?.label ?? '?'})`); try { fs.rmSync(LOCK, { recursive: true, force: true }); } catch {} continue; }
      if (!told) { console.log(`WAIT ${label} another capture is running (pid ${owner?.pid ?? '?'}, ${owner?.label ?? '?'}); waiting for it to finish`); told = true; }
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  const release = () => { try { if (JSON.parse(fs.readFileSync(ownerFile, 'utf8')).pid === process.pid) fs.rmSync(LOCK, { recursive: true, force: true }); } catch {} };
  process.on('exit', release);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { release(); process.exit(130); });
  if (told) console.log(`LOCK ${label} acquired after ${Math.round((Date.now() - t0) / 1000)} s`);
}

(async () => {
  await acquireLock();
  register('./_node-resolve.mjs', pathToFileURL(__filename));
  const { computeSun } = await import('../lib/fly/sun-model.js');
  const day = Date.parse(date + 'T00:00:00Z');
  const elevationAt = (pose, utc) => Math.asin(computeSun(pose.lon, pose.lat, utc).sinEl) * 180 / Math.PI;
  const solve = (pose, time) => {
    const noon = day + (12 - pose.lon / 15) * 3600000;
    if (TIMES[time] == null) return noon + 2 * 3600000;
    let lo = noon, hi = noon + 12 * 3600000;
    for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (elevationAt(pose, mid) > TIMES[time]) lo = mid; else hi = mid; }
    return Math.round((lo + hi) / 2);
  };
  const shots = poseNames.flatMap(p => timesFor(p).map(t => ({ pose: p, time: t, key: `${p}__${t}` })));
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const launch = async () => {
    const b = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-dev-shm-usage'] });
    b.on('disconnected', () => console.log(`BROWSER ${label} disconnected during ${current}`));
    return b;
  };
  let browser = await launch();
  let page = null, current = 'boot';

  async function boot(first) {
    const p = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    p.on('pageerror', e => { report.errors.push({ scene: current, kind: 'pageerror', message: e.message }); save(); });
    p.on('console', m => { const t = m.text(); if (m.type() === 'error' && /shader|WebGL|GLSL|ReferenceError|TypeError/i.test(t)) { report.errors.push({ scene: current, kind: 'console', message: t.slice(0, 2500) }); save(); } });
    await p.addInitScript(({ quality, sun, budgetK }) => {
      window.__flyGovPin = 'hold'; window.__flyVisualsOverride = 'enhanced'; window.__flyTitleBypass = true; window.__flyBoostInfinite = true;
      window.__flySunOverride = sun; window.__flyWeatherOverride = 'baseline'; window.__flyWorldPassCounters = true;
      // Sanctioned harness seam (lib/fly/harness-budget.js): at 1 to 3 software frames a second the per-frame
      // streaming allowances would never finish. This changes pacing only, never what the settled world contains.
      window.__flyFinalizeBudgetK = budgetK;
      try {
        localStorage.setItem('fly-map-style-2', 'satellite'); localStorage.setItem('fly-quality-tier', quality); localStorage.setItem('fly-controls-seen', '1');
        localStorage.setItem('fly-sound-on', '0'); localStorage.setItem('fly-visuals', 'enhanced');
        localStorage.setItem('fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } }));
      } catch {}
    }, { quality, sun: solve(POSES[first.pose], first.time), budgetK: Number(args.budgetK || 40) });
    await p.route('**/api/aircraft?**', r => r.fulfill({ json: { ac: [], now: Date.now(), total: 0, source: 'overhaul capture' } }));
    await p.route('**/api/weather**', r => r.fulfill({ json: { found: false } }));
    const location = new URL(url);
    location.searchParams.set('graphicsReview', '1');
    if (flags) location.searchParams.set('flags', flags);
    await p.goto(location.href, { waitUntil: 'domcontentloaded', timeout: 300000 });
    await p.waitForFunction(() => !!window.__fly?.operations && !!window.__flyStore, undefined, { timeout: 420000, polling: 1000 });
    report.gpu = await p.evaluate(() => { let scene = window.__fly.engine.object; while (scene.parent) scene = scene.parent; const g = scene.__r3f.root.getState().gl.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : null; });
    console.log(`BOOT ${label} ${report.gpu}`);
    await p.evaluate(() => {
      const r = window.__fly, s = window.__flyStore.getState();
      r.operations.phase = 'airborne'; r.operations.profile = null; r.operations.warp(r.flight); s.setHangarOpen(false); s.setPhase('flying');
      const f = r.flight, step = f.step.bind(f);
      f.step = (dt, c) => {
        const h = window.__lookHold;
        step(dt, { ...c, turn: 0, pitch: 0, boost: false });
        if (h) { f.pos.x = h.x; f.pos.y = h.y; f.pos.z = h.z; f.heading = h.heading; f.bank = 0; f.pitch = 0.02; f.agl = f.pos.y - f.groundElev; }
      };
      let scene = r.engine.object; while (scene.parent) scene = scene.parent;
      window.__overhaulGl = scene.__r3f.root.getState().gl;
      window.__overhaulGl.domElement.setAttribute('data-look-canvas', '');
      Object.defineProperty(r.camera, 'fov', { configurable: true, get: () => 60, set: () => {} }); r.camera.updateProjectionMatrix();
    });
    await p.evaluate(view => {
      const s = window.__flyStore.getState();
      if (view !== 'cockpit') s.selectF35View?.(false);
      if (view === 'cockpit') s.selectF35View?.(true);
      if (view === 'world') {
        // The owner of the player rig may rewrite visibility, so re-assert it every frame.
        const hide = () => { const rig = window.__flyPlayer; if (rig && rig.visible) rig.visible = false; window.__overhaulHide = requestAnimationFrame(hide); };
        hide();
      }
    }, view);
    return p;
  }

  async function warp(p, shot) {
    const pose = POSES[shot.pose];
    await p.evaluate(({ p, sun }) => {
      const r = window.__fly; window.__lookHold = null; window.__flySunOverride = sun;
      if (!r.warpToGeo(p.lat, p.lon, { altM: p.altM, headingRad: p.headingDeg * Math.PI / 180, name: null })) throw Error('The flight refused the requested warp');
      r.autopilot?.disengage?.();
      const f = r.flight; window.__lookHold = { x: f.pos.x, y: f.pos.y, z: f.pos.z, heading: p.headingDeg * Math.PI / 180 }; r.chaseCam?.snap?.();
    }, { p: pose, sun: solve(pose, shot.time) });
    if (streamScale < 1) await p.setViewportSize(streamViewport);
    await p.waitForTimeout(5000);
    const f0 = await frameNow(p);
    const world = await waitWorld(p, Number(args.worldTimeout || 300000));
    world.streamFrames = (await frameNow(p)) - f0;
    world.pending = world.settled ? null : await pending(p);
    if (streamScale < 1) { await p.setViewportSize(viewport); await waitFrames(p, 3); }
    console.log(`POSE ${label} ${shot.pose} settled=${world.settled} ${world.ms}ms frames=${world.streamFrames}${world.pending ? ' pending=' + JSON.stringify(world.pending) : ''}`);
    return world;
  }

  async function shoot(p, shot, world) {
    const pose = POSES[shot.pose], file = `${shot.key}.png`;
    const utc = solve(pose, shot.time), want = elevationAt(pose, utc);
    await p.evaluate(v => { window.__flySunOverride = v; }, utc);
    await p.waitForFunction(el => Math.abs(Math.asin(window.__fly.sun.sinEl) * 180 / Math.PI - el) < 0.05, want, { timeout: 30000, polling: 500 }).catch(() => report.warnings.push({ scene: current, message: 'sun did not converge' }));
    await p.waitForTimeout(Number(args.settle || 1500));
    await waitFrames(p, finalFrames);
    const png = await p.screenshot({ timeout: 120000, style: HIDE });
    const metrics = await imageMetrics(png);
    fs.writeFileSync(path.join(out, file), png);
    const telemetry = await p.evaluate(() => {
      const r = window.__fly, s = window.__flyStore.getState();
      const gl = window.__overhaulGl;
      return { sunElevation: Math.asin(r.sun?.sinEl) * 180 / Math.PI, quality: s.qualityTier, preset: s.qualityPreset, visuals: s.visuals, aglM: r.flight.pos.y - r.flight.groundElev,
        terra: r.terraStats ? { camTileZ: r.terraStats.camTileZ, targetZ: r.terraStats.targetZ, sharp: r.terraStats.sharp, sharpReason: r.terraStats.sharpReason, downloading: r.terraStats.downloading } : null, worldLoading: r.worldLoading, frames: r.framesRendered ?? null,
        render: gl ? { calls: gl.info.render.calls, triangles: gl.info.render.triangles, programs: gl.info.programs.length, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries } : null,
        world: Object.fromEntries(['satBuildings', 'satSkyline', 'satRoads', 'satVeg', 'satClutter', 'parcelHomes'].map(k => [k, r[k]?.stats ? Object.fromEntries(Object.entries(r[k].stats).filter(([, v]) => typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean')) : null])),
        urlFlags: window.__flyUrlFlags ?? null,
        // light stream: the ONE WORLD light law's counters (absent with OW_LIGHT off).
        owLight: window.__flyStats?.owLight ? { ...window.__flyStats.owLight } : null,
        // ground stream: the ONE WORLD ground's counters (absent with OW_GROUND off), and
        // the legacy showcase elevation loader's (replaced / fallbacks / error) for the
        // Yosemite comparison.
        ground: (() => { try { const g = window.__flyStats?.ground; return g ? JSON.parse(JSON.stringify(g)) : null; } catch { return null; } })(),
        showcaseElevation: (() => { try { const e = r.earthSurface?.showcase?.elevation; return e ? JSON.parse(JSON.stringify(e)) : null; } catch { return null; } })(),
        // ground stream: the terrain tiles drawn this frame by zoom (count, triangles in
        // their index ranges), on either path, so a grid or LOD change is costed in counts.
        clutter: (() => { try { const c = window.__flyStats?.satClutter; if (!c) return null; const st = c.stream || {}; return { parked: c.parked, movers: c.movers, poles: c.poles, anchors: c.anchors, ready: st.ready, chunks: st.chunks, empty: st.empty, queued: st.queued, sampling: st.sampling, emptyByReason: st.emptyByReason, parkPts: st.parkPts, paths: st.paths }; } catch (e) { return String(e?.message ?? e); } })(),
        livingGround: (() => { try { const st = window.__flyLivingGround?.stats?.(); if (!st) return null; const f = st.field; return { profile: st.profile, field: f ? { samples: f.samples, misses: f.misses, cellM: f.cellM, live: !!f.live, base: f.live?.base ?? null, top: f.top ?? null, fade: f.fade } : null, mist: st.groundMist ? { strength: st.groundMist.strength, params: st.groundMist.params } : null }; } catch (e) { return String(e?.message ?? e); } })(),
        terrainTiles: (() => { try { const byZ = {}; let n = 0, tris = 0; r.engine.object.traverse(o => { if (!o.isTile || !o._model || !o._model.visible || !o._inFrustum) return; const g = o._model.geometry; if (!g?.index) return; const t = Math.round(Math.min(g.index.count, g.drawRange?.count ?? Infinity) / 3); const c = (byZ[o.z] ??= { n: 0, tris: 0 }); c.n++; c.tris += t; n++; tris += t; }); return { n, tris, byZ }; } catch (e) { return String(e?.message ?? e); } })() };
    });
    // ONE WORLD LIGHT A/B: the same frame with one light term off (dev pins
    // read by components/fly/light/OwLight.jsx, lib/fly/light/cloud-pass.js
    // and lib/fly/light/taa.js): owShadow = the atlas's shadows, owCloud = the
    // cloud layer's shadow map, owTaa = the TAA history. The diff says where
    // that term darkens (or, for TAA, changes) the picture.
    let ab = null;
    const AB_PINS = { owShadow: ['noShadow', 'noshadow'], owCloud: ['noCloud', 'nocloud'], owTaa: ['noTaa', 'notaa'] };
    if (AB_PINS[args.ab] && telemetry.owLight) {
      const [pin, suffix] = AB_PINS[args.ab];
      await p.evaluate((k) => { window.__owLightPin = { [k]: true }; }, pin);
      await waitFrames(p, finalFrames);
      const png2 = await p.screenshot({ timeout: 120000, style: HIDE });
      await p.evaluate(() => { window.__owLightPin = null; });
      fs.writeFileSync(path.join(out, `${shot.key}--${suffix}.png`), png2);
      const a = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const b = await sharp(png2).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      let n = 0, darker = 0, sum = 0;
      const mask = Buffer.alloc(a.info.width * a.info.height);
      for (let i = 0, j = 0; i < a.data.length; i += 3, j++) {
        const la = 0.2126 * a.data[i] + 0.7152 * a.data[i + 1] + 0.0722 * a.data[i + 2];
        const lb = 0.2126 * b.data[i] + 0.7152 * b.data[i + 1] + 0.0722 * b.data[i + 2];
        n++; const d = lb - la; if (d > 6) { darker++; sum += d; mask[j] = Math.min(255, d * 4); }
      }
      await sharp(mask, { raw: { width: a.info.width, height: a.info.height, channels: 1 } }).png().toFile(path.join(out, `${shot.key}--${suffix}-mask.png`));
      ab = { kind: args.ab, shadowedShare: Math.round((darker / n) * 10000) / 10000, meanDarkening: darker ? Math.round((sum / darker) * 10) / 10 : 0 };
      console.log(`AB ${label} ${shot.key} shadowed=${(100 * ab.shadowedShare).toFixed(2)}% meanDarkening=${ab.meanDarkening}`);
    }
    report.captures = report.captures.filter(c => c.file !== file);
    report.captures.push({ pose: shot.pose, time: shot.time, file, utc, iso: new Date(utc).toISOString(), worldSettled: world.settled, streamFrames: world.streamFrames ?? null, pending: world.pending ?? null, telemetry, metrics, ab, blank: metrics.frame.lumaStd < 2.5 });
    save();
    console.log(`CAPTURE ${label} ${file} el=${telemetry.sunElevation.toFixed(2)} calls=${telemetry.render?.calls} tris=${telemetry.render?.triangles} terraZ=${telemetry.terra?.camTileZ}/${telemetry.terra?.targetZ} sharp=${telemetry.terra?.sharp} settled=${world.settled} lumaStd=${metrics.frame.lumaStd}`);
  }

  try {
    let lastPose = null, world = null;
    const queue = shots.map(s => ({ ...s, tries: 0 }));
    while (queue.length) {
      const shot = queue.shift(); shot.tries++;
      try {
        if (!page) { current = 'boot'; page = await boot(shot); lastPose = null; }
        if (lastPose !== shot.pose) { current = shot.pose; world = await warp(page, shot); lastPose = shot.pose; }
        current = shot.key;
        await shoot(page, shot, world);
      } catch (e) {
        report.errors.push({ scene: current, kind: 'capture', message: String(e.message).slice(0, 1500) }); save();
        console.log(`FAILED ${label} ${shot.key} (try ${shot.tries}): ${String(e.message).split('\n')[0]}`);
        if (shot.tries < 2) queue.push(shot);
        try { await page?.close(); } catch {}
        page = null; lastPose = null; await sleep(1500);
        if (!browser.isConnected()) { try { await browser.close(); } catch {} browser = await launch(); console.log(`RELAUNCH ${label}`); }
      }
    }
  } finally {
    save();
    await browser.close().catch(() => {});
  }
  console.log(`DONE ${label} ${report.captures.length} captures, ${report.errors.length} errors -> ${out}`);
})().catch(e => { console.error(e); process.exit(1); });
