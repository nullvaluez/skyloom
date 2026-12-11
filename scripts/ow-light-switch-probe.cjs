/** ONE WORLD LIGHT: does leaving Enhanced mid-session give back the previous world? (software WebGL)
 *
 * Boots the game as scripts/ow-light-probe.cjs does (Enhanced satellite, High, the sun pinned two
 * hours after local noon), warps to one pose, then flips the live Visuals profile
 * Enhanced -> Classic -> Enhanced through the store, the way the Settings row does. After each
 * phase it records, for every mesh material in the scene, whether the program it last drew with
 * carries the light core marker, the scene's light census, and a screenshot:
 *   phase-enhanced.png, phase-classic.png, phase-back.png, switch.json
 *
 *   node scripts/ow-light-switch-probe.cjs --url=http://localhost:3101 [--pose=powell]
 *        [--flags=OW_LIGHT] [--out=<dir>] [--settleMs=20000]
 *
 * Exit code 1 when the Classic phase still draws any core program it chose after the switch (a
 * material drawn since its last re-key) or has no three.js light, when an Enhanced phase draws a lit
 * material without the core, or when the page logged an error. Diagnostic only: no frame-rate or motion verdict can come from it.
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const args = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const POSES = {
  'nyc-street': { lat: 40.7311, lon: -73.9892, altM: 543, headingDeg: 6 },
  powell: { lat: 40.1990, lon: -83.0811, altM: 630, headingDeg: 339 },
  yosemite: { lat: 37.72, lon: -119.66, altM: 2850, headingDeg: 76 },
};
const url = args.url || 'http://localhost:3101';
const pose = POSES[args.pose || 'powell'];
const flags = typeof args.flags === 'string' ? args.flags : 'OW_LIGHT';
const settleMs = Number(args.settleMs || 20000);
const out = path.resolve(typeof args.out === 'string' ? args.out : path.join(__dirname, '..', '.graphics-review', 'overhaul', 'switch-light'));
fs.mkdirSync(out, { recursive: true });
const sunUtc = Date.parse('2026-06-21T00:00:00Z') + (12 - pose.lon / 15) * 3600000 + 2 * 3600000;

async function census(p) {
  return p.evaluate(() => {
    const r = window.__fly; let scene = r.engine.object; while (scene.parent) scene = scene.parent;
    const gl = scene.__r3f.root.getState().gl, ctx = gl.getContext();
    const fragOf = new Map();
    const coreProgram = prog => {
      if (!prog) return null;
      if (!fragOf.has(prog)) {
        let src = '';
        try { src = prog.fragmentShader ? ctx.getShaderSource(prog.fragmentShader) : ''; } catch { src = ''; }
        fragOf.set(prog, /ONE WORLD LIGHT CORE/.test(src));
      }
      return fragOf.get(prog);
    };
    let drawnCore = 0, drawnCoreFresh = 0, drawnPlain = 0, litFreshPlain = 0, undrawn = 0, keyCore = 0;
    const coreSamples = [], keySamples = [], plainSamples = [];
    const lit = m => !!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial);
    const where = o => { const n = []; for (let x = o; x && n.length < 5; x = x.parent) n.push(x.name || x.type); return n.reverse().join('/'); };
    const lights = {};
    const seen = new Set();
    scene.traverse(o => {
      if (o.isLight) lights[o.type] = (lights[o.type] || 0) + 1;
      const list = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of list) {
        if (seen.has(m)) continue; seen.add(m);
        let key = '';
        try { key = m.customProgramCacheKey ? String(m.customProgramCacheKey()) : ''; } catch { key = ''; }
        if (/ow-light-core/.test(key)) { keyCore++; if (keySamples.length < 8) keySamples.push(`${m.type} ${m.name || ''} ${where(o)} key=${key.slice(-160)}`); }
        const props = gl.properties.get(m);
        const prog = props?.currentProgram;
        // Fresh: drawn since its last needsUpdate (three's own __version test), so the program
        // it holds is the one the renderer chose for its CURRENT key; stale ones were not drawn since.
        const fresh = props?.__version === m.version;
        const c = coreProgram(prog);
        if (c === null) undrawn++;
        else if (c) { drawnCore++; if (fresh) { drawnCoreFresh++; if (coreSamples.length < 8) coreSamples.push(`${m.type} ${m.name || ''} ${where(o)} visible=${o.visible}`); } }
        else {
          drawnPlain++;
          if (fresh && lit(m) && !o.userData?.owNoCore) { litFreshPlain++; if (plainSamples.length < 8) plainSamples.push(`${m.type} ${m.name || ''} ${where(o)} key=${key.slice(-120)}`); }
        }
      }
    });
    const s = window.__flyStore.getState();
    return { visuals: s.visuals, mapStyle: s.mapStyle, materials: seen.size, drawnCore, drawnCoreFresh, drawnPlain, litFreshPlain, undrawn, keyCore, coreSamples, keySamples, plainSamples, lights, programs: gl.info.programs.length, calls: gl.info.render.calls };
  });
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-dev-shm-usage'] });
  const errors = [];
  const phases = {};
  let failed = false;
  try {
    const p = await browser.newPage({ viewport: { width: 480, height: 270 }, deviceScaleFactor: 1 });
    p.on('pageerror', e => errors.push({ kind: 'pageerror', message: e.message, stack: String(e.stack || '').slice(0, 1500) }));
    p.on('console', m => { const t = m.text(); if (m.type() === 'error' && /shader|WebGL|GLSL|ReferenceError|TypeError/i.test(t)) errors.push({ kind: 'console', message: t.slice(0, 4000) }); });
    // No __flyVisualsOverride pin: the profile must stay live so the store flip below is the
    // player's flip. Enhanced comes from storage, as for a player who picked it.
    await p.addInitScript((sun) => {
      window.__flySunOverride = sun;
      window.__flyGovPin = 'hold'; window.__flyTitleBypass = true; window.__flyBoostInfinite = true;
      window.__flyWeatherOverride = 'baseline'; window.__flyFinalizeBudgetK = 40;
      try {
        localStorage.setItem('fly-map-style-2', 'satellite'); localStorage.setItem('fly-quality-tier', 'high'); localStorage.setItem('fly-controls-seen', '1');
        localStorage.setItem('fly-sound-on', '0'); localStorage.setItem('fly-visuals', 'enhanced');
        localStorage.setItem('fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } }));
      } catch {}
    }, sunUtc);
    await p.route('**/api/aircraft?**', r => r.fulfill({ json: { ac: [], now: Date.now(), total: 0, source: 'probe' } }));
    await p.route('**/api/weather**', r => r.fulfill({ json: { found: false } }));
    const location = new URL(url);
    location.searchParams.set('graphicsReview', '1');
    if (flags) location.searchParams.set('flags', flags);
    await p.goto(location.href, { waitUntil: 'domcontentloaded', timeout: 300000 });
    await p.waitForFunction(() => !!window.__fly?.operations && !!window.__flyStore, undefined, { timeout: 420000, polling: 1000 });
    await p.evaluate(pose => {
      const r = window.__fly, s = window.__flyStore.getState();
      r.operations.phase = 'airborne'; r.operations.profile = null; r.operations.warp(r.flight); s.setHangarOpen(false); s.setPhase('flying');
      r.warpToGeo(pose.lat, pose.lon, { altM: pose.altM, headingRad: pose.headingDeg * Math.PI / 180, name: null });
    }, pose);
    await p.waitForTimeout(5000);
    await p.waitForFunction(() => { const r = window.__fly; return r && !r.worldLoading && r.terraStats?.sharp; }, undefined, { timeout: 150000, polling: 1500 }).catch(() => {});
    await p.waitForFunction(() => !!window.__fly?.engine?.object, undefined, { timeout: 120000, polling: 1000 }).catch(() => errors.push({ kind: 'probe', message: 'engine never came back' }));
    await p.waitForTimeout(settleMs);
    phases.enhanced = await census(p);
    await p.screenshot({ path: path.join(out, 'phase-enhanced.png') }).catch(e => errors.push({ kind: 'screenshot', message: e.message }));

    await p.evaluate(() => window.__flyStore.getState().setVisuals('classic'));
    await p.waitForTimeout(settleMs);
    phases.classic = await census(p);
    await p.screenshot({ path: path.join(out, 'phase-classic.png') }).catch(e => errors.push({ kind: 'screenshot', message: e.message }));

    await p.evaluate(() => window.__flyStore.getState().setVisuals('enhanced'));
    await p.waitForTimeout(settleMs);
    phases.back = await census(p);
    await p.screenshot({ path: path.join(out, 'phase-back.png') }).catch(e => errors.push({ kind: 'screenshot', message: e.message }));

    const c = phases.classic;
    const classicLights = (c.lights.DirectionalLight || 0) + (c.lights.HemisphereLight || 0);
    // keyCore is reported, not failed on: a wrapper that captured the key TEXT after the core (the
    // operator paint, for one) keeps the token while the core is inert. Its program is still the
    // previous one: the scene's light count is part of three's program key, so it cannot share the
    // Enhanced program.
    failed = c.drawnCoreFresh > 0 || classicLights === 0 || phases.enhanced.litFreshPlain > 0 || phases.back.litFreshPlain > 0 || errors.length > 0;
    fs.writeFileSync(path.join(out, 'switch.json'), JSON.stringify({ flags, pose: args.pose || 'powell', phases, errors, failed }, null, 1));
    for (const [k, v] of Object.entries(phases)) console.log(`PHASE ${k} visuals=${v.visuals} materials=${v.materials} drawnCore=${v.drawnCore} (fresh ${v.drawnCoreFresh}) drawnPlain=${v.drawnPlain} (lit fresh ${v.litFreshPlain}) undrawn=${v.undrawn} keyCore=${v.keyCore} lights=${JSON.stringify(v.lights)} calls=${v.calls}`);
    console.log(`${failed ? 'FAILED' : 'DONE'} errors=${errors.length} -> ${out}`);
  } finally {
    await browser.close().catch(() => {});
  }
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
