/** ONE WORLD LIGHT: a program and material census of the live Enhanced scene (software WebGL).
 *
 * Boots the game exactly as scripts/overhaul-capture.cjs does, warps to one pose, waits for the
 * world (bounded), and writes to <out>/:
 *   materials.json   every mesh material in the scene: type, cache key, owner path, whether the
 *                    light core is installed (userData.lightCore), counts per (type, key)
 *   programs.json    every live program: cache key head, name, and whether its fragment text
 *                    carries the light core marker
 *   frag-<n>.glsl    the resolved fragment text of the programs whose key matches --grep
 *
 *   node scripts/ow-light-probe.cjs --url=http://localhost:3101 --pose=powell --flags=OW_LIGHT
 *        [--grep=world-bend-fade] [--out=<dir>] [--worldTimeout=120000] [--hours=2]
 *   --hours: the sun pin, in hours after the pose's mean solar noon on 2026-06-21 (default 2);
 *   writes shot.png (the canvas after the census) as well.
 *
 * Diagnostic only: no frame-rate or motion verdict can come from a software renderer.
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
const flags = typeof args.flags === 'string' ? args.flags : '';
const out = path.resolve(typeof args.out === 'string' ? args.out : path.join(__dirname, '..', '.graphics-review', 'overhaul', 'probe-' + (args.label || 'light')));
const grep = typeof args.grep === 'string' ? new RegExp(args.grep) : null;
fs.mkdirSync(out, { recursive: true });
const hours = Number.isFinite(Number(args.hours)) ? Number(args.hours) : 2;
const sunUtc = Date.parse('2026-06-21T00:00:00Z') + (12 - pose.lon / 15) * 3600000 + hours * 3600000;

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-dev-shm-usage'] });
  const errors = [];
  try {
    const p = await browser.newPage({ viewport: { width: 480, height: 270 }, deviceScaleFactor: 1 });
    p.on('pageerror', e => errors.push({ kind: 'pageerror', message: e.message, stack: String(e.stack || '').slice(0, 1500) }));
    p.on('console', m => { const t = m.text(); if (m.type() === 'error' && /shader|WebGL|GLSL|ReferenceError|TypeError/i.test(t)) errors.push({ kind: 'console', message: t.slice(0, 4000) }); });
    await p.addInitScript((sun) => {
      window.__flySunOverride = sun;
      window.__flyGovPin = 'hold'; window.__flyVisualsOverride = 'enhanced'; window.__flyTitleBypass = true; window.__flyBoostInfinite = true;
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
    await p.waitForFunction(() => { const r = window.__fly; return r && !r.worldLoading && r.terraStats?.sharp; }, undefined, { timeout: Number(args.worldTimeout || 120000), polling: 1500 }).catch(() => {});
    await p.waitForFunction(() => !!window.__fly?.engine?.object, undefined, { timeout: 120000, polling: 1000 }).catch(() => errors.push({ kind: 'probe', message: 'engine never came back' }));
    const census = await p.evaluate(grepSrc => {
      const r = window.__fly; let scene = r.engine.object; while (scene.parent) scene = scene.parent;
      const gl = scene.__r3f.root.getState().gl, ctx = gl.getContext();
      const mats = new Map();
      const pathOf = o => { const n = []; for (let x = o; x && n.length < 6; x = x.parent) n.push(x.name || x.type); return n.reverse().join('/'); };
      scene.traverse(o => {
        const list = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of list) {
          let key = '';
          try { key = m.customProgramCacheKey ? String(m.customProgramCacheKey()) : ''; } catch (e) { key = 'ERR ' + e.message; }
          const id = m.type + ' | ' + key.slice(0, 160);
          const e = mats.get(id) ?? { type: m.type, key: key.slice(0, 400), count: 0, visible: 0, lightCore: m.userData?.lightCore ?? null, sample: pathOf(o), envMapIntensity: m.envMapIntensity, side: m.side, transparent: m.transparent };
          e.count++; if (o.visible) e.visible++;
          mats.set(id, e);
        }
      });
      const re = grepSrc ? new RegExp(grepSrc) : null;
      const programs = gl.info.programs.map((pr, i) => {
        const fs = pr.fragmentShader ? ctx.getShaderSource(pr.fragmentShader) : '';
        return { i, name: pr.name, key: String(pr.cacheKey).slice(0, 300), core: /ONE WORLD LIGHT CORE/.test(fs), frag: re && re.test(pr.cacheKey) ? fs : undefined };
      });
      return { materials: [...mats.values()].sort((a, b) => b.count - a.count), programs, oneWorld: window.__flyStats?.oneWorld ?? null, light: window.__flyStats?.owLight ?? null };
    }, grep ? grep.source : null);
    let n = 0;
    for (const pr of census.programs) if (pr.frag) { fs.writeFileSync(path.join(out, `frag-${n++}.glsl`), `// ${pr.key}\n` + pr.frag); delete pr.frag; }
    fs.writeFileSync(path.join(out, 'materials.json'), JSON.stringify(census.materials, null, 1));
    fs.writeFileSync(path.join(out, 'programs.json'), JSON.stringify({ oneWorld: census.oneWorld, light: census.light, programs: census.programs, errors }, null, 1));
    await p.waitForTimeout(4000);
    await p.screenshot({ path: path.join(out, 'shot.png') }).catch(e => errors.push({ kind: 'screenshot', message: e.message }));
    console.log(`PROBE materials=${census.materials.length} programs=${census.programs.length} core=${census.programs.filter(p => p.core).length} dumped=${n} errors=${errors.length} -> ${out}`);
  } finally {
    await browser.close().catch(() => {});
  }
})().catch(e => { console.error(e); process.exit(1); });
