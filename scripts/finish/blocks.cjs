/** FINISH LINE: is there a block without houses or trees? Not by eye: every z14 map tile in view, five times a second, against what the map itself says about it.
 *
 *   node scripts/finish/blocks.cjs --port=3501 --out=<dir> [--jumps] [--fly=900] [--only=bexley,powell] [--stay=20] [--size=2560x720] [--net=slow] [--flags=...]
 *
 * --jumps       from place to place (JUMPS), the way a player does it; after each the first `stay` seconds are watched
 * --fly=SEC     then across Columbus at 300 m and 160 m/s, turning at the edge
 * --net=slow    every answer of a map or photo host comes 2.5 s late and the land cover not at all
 * --still=0,3,8  pictures so many seconds after the curtain
 * A tile is empty when the map knows of 15 homes or more in it and nothing stands for them, near (HOMES, CITY) or far; bare when homes stand and no tree
 * is drawn there: neither one of NATURE's, whose programs, pictures and season must be ready too, nor the simple ones of HOMES (far-homes.js).
 * The truth is farTile() of lib/fly/finish/homes/far-rows.js, computed here in Node from the same tile.
 */
const { chromium } = require('playwright'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url'), { register } = require('node:module');
const a = Object.fromEntries(process.argv.slice(2).map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const JUMPS = { goreme: [38.6505, 34.8325, 1360, 200], bexley: [39.955, -82.985, 560, 75], powell: [40.165, -83.08, 620, 20], decatur: [33.77, -84.31, 620, 60], germering: [48.13, 11.36, 840, 90], setagaya: [35.64, 139.62, 420, 300], melton: [-37.69, 144.62, 420, 45], stafford: [52.41, -1.84, 520, 120], kochi: [9.99, 76.32, 380, 70], naperville: [41.75, -88.15, 560, 200], nairobi: [-1.24, 36.88, 2050, 80], curitiba: [-25.46, -49.25, 1300, 30], dublin: [40.10, -83.13, 620, 150] };
const out = path.resolve(a.out || '.graphics-review/finish/landmarks/blocks/run'); fs.mkdirSync(out, { recursive: true });
const [W, H] = String(a.size || '2560x720').split('x').map(Number), N = 2 ** 14, WORLD = 2 * Math.PI * 6378137, stay = Number(a.stay || 20);
const url = a.url || `http://127.0.0.1:${a.port || 3500}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** In the page: what stands for every tile in view within eight kilometres. */
const LOOK = () => {
  const r = window.__fly, f = r?.flight, far = r?.homes?.far ?? r?.satSkyline?.homes, homes = r?.homes, wood = window.__wildForest, anchor = r?.origin?.anchor; if (!f || !far || !homes || !anchor) return { wait: true, curtain: true };
  const N = 16384, WORLD = 2 * Math.PI * 6378137, SPAN = WORLD / N, k = Math.cosh(f.pos.z / 6378137), px = f.pos.x, pz = f.pos.z, fx = Math.sin(f.heading), fz = -Math.cos(f.heading), tiles = [];
  const city = new Map(); r.satBuildings?.forEachArchitectureCoverage(({ x, y }, _, birth) => { const key = `${x}/${y}`; city.set(key, Math.max(city.get(key) ?? 0, birth)); });
  const trees = new Map(); // z14 tile: trees that stand in it, by any ring of the forest
  for (const t of wood?.engine.tiles.values() ?? []) if (t.state === 'live' && t.birth > 0.3 && t.count) { const up = t.z - 14, one = up >= 0; if (one) { const key = `${t.x >> up}/${t.y >> up}`; trees.set(key, (trees.get(key) ?? 0) + t.count); } else { const n = 2 ** -up, B = Math.sqrt(t.blocks.length / 2), per = B / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let c = 0; for (let v = Math.floor(j * per); v < Math.max(Math.floor(j * per) + 1, (j + 1) * per); v++) for (let u = Math.floor(i * per); u < Math.max(Math.floor(i * per) + 1, (i + 1) * per); u++) c += t.blocks[(v * B + u) * 2 + 1] / (per < 1 ? 1 / (per * per) : 1); const key = `${t.x * n + i}/${t.y * n + j}`; trees.set(key, (trees.get(key) ?? 0) + c); } } }
  const R = 8000 * k, x0 = Math.floor((px - R) / SPAN + N / 2), x1 = Math.floor((px + R) / SPAN + N / 2), y0 = Math.floor((pz - R) / SPAN + N / 2), y1 = Math.floor((pz + R) / SPAN + N / 2);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const cx = (x - N / 2 + 0.5) * SPAN - px, cz = (y - N / 2 + 0.5) * SPAN - pz, d = Math.hypot(cx, cz); if (d > R || d > SPAN && cx * fx + cz * fz < 0.62 * d) continue; // the picture is some 100 degrees wide
    const key = `${x}/${y}`, own = homes.tiles.get(key), q = far.tiles.get(key), up = q && q.set.line >= 0 ? q.set.come : 0;
    tiles.push([key, Math.round(d / k), own ? `${own.state}${own.birth > 0.5 ? '+' : ''}` : '-', q ? Math.round(q.set.n * up) + Math.round((q.was?.n ?? 0) * (1 - up)) : -1, +(city.get(key) ?? 0).toFixed(2), Math.round(trees.get(key) ?? 0)]);
  }
  // What is asked for and not linked yet is kept out of the picture: trees by the thousand in the lists prove nothing.
  const main = window.__gl?.__flyMainDraw, held = (o) => !o || !!main?.holds(o), draw = wood?.draw, bareNow = (r.season?.leaf ?? 1) < 0.5, wild = !!draw && wood.weight > 0.3 && !held(draw.far) && (!bareNow || (draw.bare.visible && !held(draw.bare)));
  const farUp = far.mesh.visible && !held(far.mesh); // far homes in the lists of a program that is not linked are not in the picture
  for (const t of tiles) { if (!farUp) t[3] = Math.min(t[3], 0); const q = far.tiles.get(t[0]), simple = q && far.crowns.visible && !held(far.crowns) ? 1 - (q.wood ?? 1) : 0; t[5] = wild ? t[5] : 0; t.push(+simple.toFixed(2)); }
  return { curtain: !!r.worldLoading, wild, weight: +(wood?.weight ?? 0).toFixed(2), held: [draw && held(draw.far) && 'trees', draw && bareNow && held(draw.bare) && 'bare trees', held(far.crowns) && 'crowns', held(far.mesh) && 'far homes', r.homes.towers?.mesh && held(r.homes.towers.mesh) && 'towers'].filter(Boolean), crowns: far.stats.crowns, ground: !!r.groundMaps?.ready, drawn: far.mesh.visible, art: !!wood?.trees, warm: !!wood?.warm, tiles, pos: [Math.round(px), Math.round(pz)], agl: Math.round(f.pos.y - (f.groundElev ?? 0)) };
};

(async () => {
  register('../_node-resolve.mjs', pathToFileURL(__filename));
  const { farTile } = await import('../../lib/fly/finish/homes/far-rows.js'), { VectorTile } = await import('@mapbox/vector-tile'), { PbfReader } = await import('pbf'), { gunzipSync } = require('node:zlib');
  const store = path.resolve(__dirname, '../../../../../.graphics-review/finish/homes/tiles'), truth = new Map(); let base = null;
  const known = async (key) => {
    if (truth.has(key)) return truth.get(key); const [x, y] = key.split('/').map(Number), file = path.join(store, `14-${x}-${y}.pbf`); let b = fs.existsSync(file) ? fs.readFileSync(file) : null;
    if (!b) { base ??= (await (await fetch('https://tiles.openfreemap.org/planet')).json()).tiles[0]; const res = await fetch(base.replace('{z}', 14).replace('{x}', x).replace('{y}', y)); if (!res.ok) { truth.set(key, 0); return 0; } b = Buffer.from(await res.arrayBuffer()); if (b[0] === 0x1f && b[1] === 0x8b) b = gunzipSync(b); if (fs.existsSync(store)) fs.writeFileSync(file, b); }
    const n = b.length ? farTile(new VectorTile(new PbfReader(new Uint8Array(b))), x, y)?.n ?? 0 : 0; truth.set(key, n); return n;
  };
  await require('./slot.cjs').take('gpu');
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-gpu-benchmarking'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }); page.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 200))); page.on('console', (m) => { if (/arrivals|homes/i.test(m.text())) console.log('PAGE', m.text().slice(0, 200)); });
  await page.addInitScript(({ sun }) => { Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => false }); window.__flyGovPin = 'hold'; window.__flyVisualsOverride = 'enhanced'; window.__flyTitleBypass = true; window.__flyWeatherOverride = 'baseline'; window.__flySunOverride = sun; localStorage.setItem('fly-settings-v1', JSON.stringify({ quality: 'ultra' })); }, { sun: Date.parse('2026-12-25T19:05:00Z') });
  await page.route('**/api/aircraft?**', (r) => r.fulfill({ json: { ac: [], now: Date.now(), total: 0, source: 'review' } }));
  if (a.net === 'slow') { await page.route(/arcgis|openfreemap/, async (r) => { await sleep(2500); r.continue().catch(() => {}); }); await page.route('**/api/land-cover**', async (r) => { await sleep(20000); r.abort().catch(() => {}); }); }
  await page.goto(`${url}/?graphicsReview=1${a.flags ? '&flags=' + a.flags : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => !!window.__fly?.operations && !!window.__flyStore && !!window.__fly.engine?.object, undefined, { timeout: 240000 });
  await page.evaluate(() => { let o = window.__fly.engine.object; while (o.parent) o = o.parent; window.__gl = o.__r3f?.root.getState().gl; const r = window.__fly, s = window.__flyStore.getState(); r.operations.phase = 'airborne'; r.operations.profile = null; r.operations.warp(r.flight); s.setHangarOpen(false); s.setPhase('flying'); s.setQualityPreset?.('ultra');
    const f = r.flight, step = f.step.bind(f); f.step = (dt, c) => { const h = window.__hold; step(dt, { ...c, turn: 0, pitch: 0, boost: false }); if (!h) return; if (h.v) { h.x += Math.sin(h.heading) * h.v * dt * Math.cosh(h.z / 6378137); h.z -= Math.cos(h.heading) * h.v * dt * Math.cosh(h.z / 6378137); } f.pos.set(h.x, h.y, h.z); f.heading = h.heading; f.bank = 0; f.pitch = 0; f.agl = f.pos.y - f.groundElev; if (f.view?.pos) f.view.pos.copy(f.pos); f.dynamics?.reset?.(); }; });
  const jump = (p, v = 0) => page.evaluate(([p, v]) => { const r = window.__fly, f = r.flight; r.warpToGeo(p[0], p[1], { altM: p[2], headingRad: p[3] * Math.PI / 180, name: null }); r.autopilot?.disengage?.(); window.__hold = { x: f.pos.x, y: p[2], z: f.pos.z, heading: p[3] * Math.PI / 180, v }; r.chaseCam?.snap?.(); }, [p, v]);
  const seen = [];
  const watch = async (name, seconds, each) => {
    const t0 = Date.now(), stills = String(a.still ?? (a.shots ? '0' : '')).split(',').filter(Boolean).map(Number); let open = null, said = '';
    while (Date.now() - t0 < (open === null ? 60 : seconds + (open - t0) / 1000) * 1000) {
      const q = await page.evaluate(LOOK).catch((e) => ({ wait: true, page: e.message.slice(0, 80) })), t = Date.now(); if (q.wait) { await sleep(200); continue; }
      if (open === null && !q.curtain && t - t0 > 400) { open = t; console.log(`${name}: curtain open after ${((t - t0) / 1000).toFixed(1)} s, ground ${q.ground} art ${q.art} warm ${q.warm}`); }
      if (open !== null && stills.length && t - open >= stills[0] * 1000) await page.screenshot({ path: `${out}/${name}-${stills.shift()}.png` });
      const say = `${q.held.join(' ') || 'nothing'} held, trees ${q.weight}, simple crowns ${q.crowns}`; if (say !== said) console.log(`  ${name} ${((t - t0) / 1000).toFixed(1)} s: ${(said = say)}`);
      const bad = [], bare = [];
      for (const [key, d, own, there, city, trees, simple] of q.tiles) { const n = await known(key); if (n < 15) continue; if (!(own.endsWith('+') || there > n * 0.3 || city > 0.5)) bad.push(`${key}@${d}${own}`); else if (trees < 10 && simple < 0.5) bare.push(`${key}@${d}`); }
      seen.push({ name, t: +((t - t0) / 1000).toFixed(1), open: open !== null, tiles: q.tiles.length, lived: q.tiles.filter(([key]) => truth.get(key) >= 15).length, empty: bad, bare, pos: q.pos, agl: q.agl });
      each?.(q); await sleep(200);
    }
    if (a.shots) await page.screenshot({ path: `${out}/${name}-end.png` });
    const after = seen.filter((s) => s.name === name && s.open), last = after.filter((s) => s.empty.length).at(-1), lastBare = after.filter((s) => s.bare.length).at(-1), from = open === null ? Infinity : (open - t0) / 1000, most = Math.max(0, ...after.map((s) => s.empty.length)), mostBare = Math.max(0, ...after.map((s) => s.bare.length));
    console.log(`${name}: ${after[0]?.lived ?? '?'} of ${after[0]?.tiles ?? '?'} tiles in view are lived in; empty blocks: at most ${most}, the last ${last ? (last.t - from).toFixed(1) + ' s after the curtain' : 'never'}${most ? ' ' + after.find((s) => s.empty.length === most).empty.slice(0, 5).join(' ') : ''}; without a tree: at most ${mostBare}, the last ${lastBare ? (lastBare.t - from).toFixed(1) + ' s' : 'never'}`);
    fs.writeFileSync(`${out}/seen.json`, JSON.stringify(seen)); return { name, open: from, most, mostBare, last: last ? last.t - from : 0, lastBare: lastBare ? lastBare.t - from : 0 };
  };
  const sums = [];
  if (a.jumps || !a.fly) for (const [name, p] of Object.entries(JUMPS)) { if (a.only && !String(a.only).split(',').includes(name)) continue; await jump(p); sums.push(await watch(name, stay)); }
  if (a.fly) { // back and forth across the city, a lane of two kilometres farther south each time
    await jump([40.13, -83.16, 560, 100], 160); let lane = 0;
    sums.push(await watch('flight', Number(a.fly), () => page.evaluate(([west, east]) => { const h = window.__hold, lon = (h.x / 6378137) * 180 / Math.PI; if (!h.turn && (Math.sin(h.heading) > 0 ? lon > east : lon < west)) h.turn = { to: h.heading + (Math.sin(h.heading) > 0 ? Math.PI : -Math.PI), way: Math.sin(h.heading) > 0 ? 1 : -1 }; if (h.turn) { h.heading += h.turn.way * 0.05; if ((h.turn.to - h.heading) * h.turn.way < 0) { h.heading = h.turn.to; h.turn = null; } } }, [-83.2, -82.78]))); void lane;
  }
  fs.writeFileSync(`${out}/sum.json`, JSON.stringify(sums, null, 1));
  const bad = sums.filter((s) => s.most || !Number.isFinite(s.open)); console.log(bad.length ? `EMPTY BLOCKS in ${bad.map((s) => s.name).join(', ')}` : 'NO EMPTY BLOCK'); await browser.close(); process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.stack?.slice(0, 600)); process.exit(1); });
