/** What the WILD_COVER harnesses share: the places, the GPU lock, a server of their own and a page parked in the sky. */
const { spawn } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../..');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const PLACES = { smokies: [35.61, -83.48, 1900, 140], zion: [37.23, -112.96, 1900, 10], alps: [46.5935, 7.9091, 2700, 185], blackforest: [48.05, 8.05, 1000, 160], powell: [40.199, -83.0811, 520, 339] };

let server = null;
async function restart(port, dist) {
  if (server) { server.kill(); await new Promise((r) => server.once('exit', r)); }
  server = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(port)], { cwd: root, stdio: 'ignore', env: { ...process.env, ...(dist ? { FLY_BUILD_DIR: dist } : {}) } });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/robots.txt`)).status) return; } catch { await wait(250); } }
  throw Error('server did not start');
}
process.on('exit', () => server?.kill());

const lockRoot = path.resolve(require('node:child_process').execSync('git rev-parse --path-format=absolute --git-common-dir', { encoding: 'utf8', cwd: root }).trim(), '..', '.graphics-review', 'wild-locks');
let slot = null;
async function lock() {
  fs.mkdirSync(lockRoot, { recursive: true });
  for (;;) { for (const i of [0, 1]) { const p = path.join(lockRoot, 'slot-' + i); try { fs.mkdirSync(p); slot = p; return; } catch { try { if (Date.now() - fs.statSync(p).mtimeMs > 10 * 60000) fs.rmdirSync(p); } catch { /* held */ } } } await wait(1500); }
}
const touch = () => { if (slot) fs.utimesSync(slot, new Date(), new Date()); };
const unlock = () => { if (slot) try { fs.rmdirSync(slot); } catch { /* gone */ } slot = null; };
process.on('exit', unlock); process.on('SIGINT', () => process.exit(130));

const init = () => {
  Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false });
  Object.assign(window, { __flyGovPin: 'hold', __flyVisualsOverride: 'enhanced', __flyTitleBypass: true, __flyBoostInfinite: true, __flyWeatherOverride: 'baseline' });
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* no storage */ } };
  for (const [k, v] of Object.entries({ 'fly-map-style-2': 'satellite', 'fly-quality-tier': 'ultra', 'fly-controls-seen': '1', 'fly-sound-on': '0', 'fly-visuals': 'enhanced', 'fly-f35-view': 'outside' })) put(k, v);
  put('fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } }));
};
const enter = () => {
  const r = window.__fly, s = window.__flyStore.getState();
  r.operations.phase = 'airborne'; r.operations.profile = null; r.operations.warp(r.flight); s.setHangarOpen(false); s.setPhase('flying');
  const f = r.flight, step = f.step.bind(f);
  f.step = (dt, c) => { const h = window.__hold; step(dt, { ...c, turn: 0, pitch: 0, boost: false }); if (h) { if (h.v) { const k = h.v * dt / Math.max(.05, Math.cos(f.latDeg * Math.PI / 180)); h.x += Math.sin(h.heading) * k; h.z -= Math.cos(h.heading) * k; h.y = Math.max(h.y, (f.groundElev || 0) + 250); } f.pos.set(h.x, h.y, h.z); f.heading = h.heading; f.bank = f.pitch = 0; f.agl = f.pos.y - f.groundElev; f.view?.pos?.copy(f.pos); f.dynamics?.reset?.(); } };
};
/** Warp, then watch the engine until the forest is full. Worker calls are timed on the way through. */
const visit = async ({ p, limit }) => {
  const r = window.__fly, forest = window.__wildForest, e = forest.engine, calls = window.__calls = [];
  if (!e.__timed) {
    e.__timed = true;
    const timed = (w) => new Proxy(w, { get: (t, k) => (k === 'buildTile' || k === 'forestPhoto' ? async (...a) => {
      const c = { k, ring: k === 'buildTile' ? a[3 + 1].wildForest.ring : null, sketch: !!a[4]?.wildForest?.noCover, t0: performance.now() }; window.__calls.push(c);
      try { const q = await t[k](...a); c.worker = q?.wildForest?.stats?.ms ?? q?.ms ?? 0; c.reason = q?.reason; return q; } finally { c.t1 = performance.now(); }
    } : t[k]) });
    e.setWorkers(timed(e.worker.near), timed(e.worker.far));
  }
  window.__hold = null; const t0 = performance.now(), at = {}; const mark = (k) => { at[k] ??= Math.round(performance.now() - t0); };
  r.warpToGeo(p[0], p[1], { altM: p[2], headingRad: p[3] * Math.PI / 180, name: null }); r.autopilot?.disengage?.();
  const f = r.flight; window.__hold = { x: f.pos.x, y: p[2], z: f.pos.z, heading: p[3] * Math.PI / 180 }; r.chaseCam?.snap?.();
  const before = e.stats(); let still = 0;
  while (performance.now() - t0 < limit) {
    await new Promise((go) => setTimeout(go, 50));
    const g = e.progress(), tiles = [...e.tiles.values()].filter((t) => t.dying === null);
    if (forest.ground.ready) mark('ground');
    if (tiles.some((t) => t.askedAt !== undefined)) mark('asked');
    if (tiles.some((t) => t.state === 'live')) mark('first');
    if (g.far[1] && g.far[0] === g.far[1]) mark('far');
    if (g.near[1] && g.near[0] === g.near[1]) mark('near');
    if (e.stood() > .85) mark('stands');
    if (!r.worldLoading) mark('revealed');
    const full = g.far[1] && g.near[1] && g.far[0] === g.far[1] && g.near[0] === g.near[1] && !e.uploads.length && tiles.every((t) => t.state !== 'live' || t.birth >= 1) && !tiles.some((t) => t.sketch && t.state !== 'empty');
    if (!full) still = 0; else { still ||= performance.now(); if (performance.now() - still > 1500) { at.full = Math.round(still - t0); break; } }
  }
  const s = e.stats(), sum = (list, k) => { const v = list.map(k).filter(Number.isFinite).sort((a, b) => a - b); return v.length ? { n: v.length, med: Math.round(v[v.length >> 1]), max: Math.round(v.at(-1)) } : null; };
  const done = window.__calls.filter((c) => c.t1), build = done.filter((c) => c.k === 'buildTile');
  return { at, near: s.near, far: s.far, trees: s.trees, misses: s.coverMisses - before.coverMisses, sketches: s.sketches - before.sketches, errors: s.errors - before.errors,
    build: sum(build, (c) => c.t1 - c.t0), worker: sum(build, (c) => c.worker), photo: sum(done.filter((c) => c.k === 'forestPhoto'), (c) => c.t1 - c.t0), retried: build.filter((c) => c.reason === 'cover').length };
};


module.exports = { PLACES, root, wait, restart, running: () => !!server, lock, touch, unlock, init, enter, visit };
