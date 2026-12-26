/** WILD EARTH B (FOREST) node gate: node scripts/verify-wild-forest.mjs (a second or two, no network). */
import { register } from 'node:module';
import fs from 'node:fs';
register('./_node-resolve.mjs', import.meta.url);
const C = await import('../lib/fly/fly-constants.js');
const { buildWildForest } = await import('../lib/fly/toy-world/worker/wild-forest.js');
const { createTileCtx } = await import('../lib/fly/toy-world/worker/tile-ctx.js');
const { FORMS, TREE_FORMS, formWeights, SPRUCE, FIR, PINE, GUM, RAIN, SHRUB, SCRUB } = await import('../lib/fly/wild/forest-species.js');
const { buildTreeModel, MODEL_REACH } = await import('../lib/fly/wild/forest-models.js');
const { LAYERS, FRAMES, viewDirection } = await import('../lib/fly/wild/forest-bake.js');
const { LinePool, ROW_W, MAX_TILES, PHOTO_COLS, PHOTO_ROWS } = await import('../lib/fly/wild/forest-engine.js');
const { WILD_FOREST_ON, WILD_UNIFORMS } = await import('../lib/fly/wild-earth.js');
let fail = 0; const ok = (name, pass, note = '') => { console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${note ? '  ' + note : ''}`); if (!pass) fail++; };

// 1. Off is off.
ok('it ships on, and nothing runs without a window', C.WILD_FOREST.enabled === true && WILD_FOREST_ON === false);
ok('with no forest the seam asks for canopy relief everywhere', WILD_UNIFORMS.uWildCanopy.value.toArray().join() === '0,1,0,0');
const src = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
ok('the old placer still mounts with the flag off', /wildForestActive\(\) \? <WildForestLayer[^:]*: <WpCanopyLayer/.test(src('components/fly/SatVegLayer.jsx')));
ok('a sat-veg request says ownForest only while the forest is active', src('lib/fly/toy-world/sat-veg-engine.js').includes('...(wildForestActive() ? { ownForest: true } : {})'));
ok('the worker reads no flag', !/WILD_FOREST|wild-earth|forest-config/.test(src('lib/fly/toy-world/worker/wild-forest.js') + src('lib/fly/wild/forest-species.js') + src('lib/fly/wild/forest-photo.js')));

// 2. A synthetic z14 tile: forest everywhere, a road, a lake and a building through it.
const extent = 4096, pt = (x, y) => ({ x, y }), layer = (fs2) => ({ length: fs2.length, extent, feature: (i) => ({ type: fs2[i][0], properties: fs2[i][1], loadGeometry: () => fs2[i][2] }) });
const box = (a, b, c, d) => [[pt(a, b), pt(c, b), pt(c, d), pt(a, d), pt(a, b)]];
const vt = { layers: { transportation: layer([[2, { class: 'primary' }, [[pt(0, 2048), pt(4096, 2048)]]]]), water: layer([[3, {}, box(3000, 200, 3800, 1200)]]), building: layer([[3, {}, box(600, 3000, 900, 3300)]]) } };
const z = 14, x = 4392, y = 6455, W = 2 * Math.PI * 6378137, span = W / 2 ** z, mx = -W / 2 + x * span, my = W / 2 - y * span, cz = -(my - span / 2), k = Math.cosh(cz / 6378137);
const build = (ring, cover = new Uint8Array(65536).fill(10), over = {}) => buildWildForest(createTileCtx(vt, { tileSpan: span, mercX0: mx, mercYTop: my, cx: mx + span / 2, cz, k, z, x, y, t0: 0, worldCover: cover }, { z, x, y, detail: 'wild-forest', v: 0, options: { wildForest: { ...C.WILD_FOREST.worker, ...C.WILD_FOREST.worker[ring], ring, elev: new Array(25).fill(1300), ...over } } })).wildForest;
const a = build('near'), b = build('near'), n = a.stats.trees;
ok('the same tile grows the same trees', Buffer.compare(Buffer.from(a.rows.buffer), Buffer.from(b.rows.buffer)) === 0);
ok('closed woodland is closed', n / a.stats.lattice > .8, `${n} trees, one per ${((span / k) ** 2 / n).toFixed(0)} m2`);
ok('rows fill whole texture lines', a.rows.length % (ROW_W * 4) === 0);
let bad = 0, order = true, start = 0; const at = (i) => [(a.rows[i * 4] & 65535) / 16, (a.rows[i * 4] >>> 16) / 16], m = (v) => v / 4096 * span / k;
for (let i = 0; i < n; i++) { const [px, py] = at(i); if (Math.abs(m(py - 2048)) < 7 || px > 3000 && px < 3800 && py > 200 && py < 1200 || px > 600 && px < 900 && py > 3000 && py < 3300) bad++; }
ok('no trunk on the road, in the lake or under the roof', bad === 0, `${bad} of ${n}`);
for (let c = 0; c < a.blocks.length / 2; c++) { if (a.blocks[c * 2] !== start) order = false; let last = -1; for (let i = start; i < start + a.blocks[c * 2 + 1]; i++) { const r = a.rows[i * 4 + 2] & 65535; if (r < last) order = false; last = r; } start += a.blocks[c * 2 + 1]; }
ok('blocks are contiguous and ranked', order && start === n);
// A prefix is an even thinning: the first quarter of a block covers its quadrants alike.
let worst = 0; for (let c = 0; c < a.blocks.length / 2; c++) { const s = a.blocks[c * 2], q = Math.floor(a.blocks[c * 2 + 1] / 4); if (q < 80) continue; const all = [0, 0, 0, 0], part = [0, 0, 0, 0], bi = c % 8, bj = c >> 3; for (let i = 0; i < a.blocks[c * 2 + 1]; i++) { const [px, py] = at(s + i), h = (px / 512 - bi > .5) + 2 * (py / 512 - bj > .5); all[h]++; if (i < q) part[h]++; } for (let h = 0; h < 4; h++) worst = Math.max(worst, Math.abs(part[h] / q - all[h] / a.blocks[c * 2 + 1])); }
ok('drawing a quarter of a block thins it evenly', worst < .07, `worst quadrant share off by ${(worst * 100).toFixed(1)} %`);
let listed = 0, wrong = 0; for (let c = 0; c < 256; c++) for (let f = 0; f < TREE_FORMS; f++) for (let i = a.nearAt[c * 16 + f]; i < a.nearAt[c * 16 + f + 1]; i++) { const r = a.nearIds[i] * 4; listed++; if ((a.rows[r + 1] >>> 16 & 255) !== f || (a.rows[r + 3] & 255) !== c) wrong++; }
ok('every tree is in the near list of its cell and form', listed === n && !wrong);
const far = build('far', undefined, { spacingM: 25 }); ok('the far ring grows stands', far.stats.forms.slice(0, TREE_FORMS).every((c) => !c) && far.stats.trees > 1000);
ok('bare rock grows nothing', !build('near', new Uint8Array(65536).fill(60)));
const none = buildWildForest(createTileCtx(vt, { tileSpan: span, mercX0: mx, mercYTop: my, cx: mx + span / 2, cz, k, z, x, y, t0: 0, worldCover: null }, { z, x, y, detail: 'wild-forest', v: 0, options: { wildForest: { ...C.WILD_FOREST.worker, ...C.WILD_FOREST.worker.near, ring: 'near', elev: null } } }));
ok('a missing cover map is a retry, not an empty forest', none.empty && none.reason === 'cover');

// 3. What grows where.
const share = (la, lo, alt, forms, site = 0) => { const w = formWeights(la, lo, alt, site, false, new Float32Array(TREE_FORMS)), t = w.reduce((p, q) => p + q, 0); return forms.reduce((p, f) => p + w[f], 0) / t; }, con = [SPRUCE, FIR, PINE];
ok('Rainier is conifer, the Smokies are broadleaf', share(46.8, -121.9, 1500, con) > .85 && share(35.6, -83.5, 1300, con) < .25);
ok('the Amazon is rain forest, Australia is gum, the Sonoran desert is brush', share(-3.3, -60.5, 40, [RAIN]) > .5 && share(-35, 149, 600, [GUM]) > .6 && share(32.25, -111.2, 900, [SHRUB, SCRUB]) > share(47, -121, 900, [SHRUB, SCRUB]) + .2);

// 4. Models, impostors, pools.
const big = []; for (let f = 0; f < TREE_FORMS; f++) for (const lod of [0, 1]) { const g = buildTreeModel(f, lod), p = g.attributes.position.array; let top = 0, reach = 0, nan = false; for (let i = 0; i < p.length; i += 3) { top = Math.max(top, p[i + 1]); reach = Math.max(reach, Math.hypot(p[i], p[i + 2])); nan ||= !Number.isFinite(p[i] + p[i + 1] + p[i + 2]); } if (nan || Math.abs(top - 1) > 1e-3 || reach > MODEL_REACH + 1e-3 || g.index.count / 3 > (lod ? 220 : 760)) big.push(`${FORMS[f].name}/${lod}:${g.index.count / 3}`); }
ok('every model fits its unit frame and triangle budget', !big.length, big.join(' '));
ok('the impostor atlas fits a texture array and covers the upper hemisphere', LAYERS <= 2048 && [...Array(FRAMES * FRAMES).keys()].every((i) => viewDirection(i % FRAMES, Math.floor(i / FRAMES)).y >= -1e-9));
const pool = new LinePool(100), p1 = pool.take(40), p2 = pool.take(40); pool.give(p1, 40); const p3 = pool.take(30); pool.give(p2, 40); pool.give(p3, 30);
ok('the row pool reuses and merges its lines', pool.free.length === 1 && pool.free[0][1] === 100 && pool.used === 0);
ok('tile slots fit the photo atlas and the rings', PHOTO_COLS * PHOTO_ROWS >= MAX_TILES && [C.WILD_FOREST.ultra, C.WILD_FOREST.high].every((t) => t.nearTiles + t.farTiles <= MAX_TILES && t.lines <= 2048 && t.hand[1] < t.nearR && t.edge[1] < t.farR));

// 5. The streamer, flown headless with a stub worker, terrain and renderer.
const { ForestEngine } = await import('../lib/fly/wild/forest-engine.js');
const fly = async ({ tier, lat = 0, speed = 0, seconds, step = .05, ground, lines, each }) => {
  const asked = [], reply = (z, x, y, kind, { wildForest: w }) => { asked.push({ key: `${z}/${x}/${y}`, elev: w.elev, at: now }); const n = lines[w.ring], B = 8; return Promise.resolve({ wildForest: { rows: { length: n * ROW_W * 4, subarray: () => null }, blocks: new Uint32Array(B * B * 2), nearIds: null, nearAt: null, cover: null, stats: { trees: 1, forms: [], ms: 1 } } }); };
  const worker = { buildTile: reply, forestPhoto: async () => ({ data: null, judged: true, leaf: 1, green: 1 }) };
  let now = 0; const e = new ForestEngine({ cfg: C.WILD_FOREST, tier, lines: tier.lines, ground, photoSource: () => ({ getUrl: () => 'x' }), reference: null });
  e._copy = () => {}; e.setWorkers(worker, worker);
  const k = 1 / Math.cos(lat * Math.PI / 180), z0 = -6378137 * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); let x = 2.2e6;
  for (; now < seconds; now += step) { x += speed * k * step; e.update(now, x, z0, speed * k, 0, k); for (let i = 0; i < step * 60; i++) e.upload(null); each?.(e, now); await null; await null; await new Promise(setImmediate); }
  return { e, asked };
};
const flat = { range: () => ({ lo: 0, hi: 10 }), height: () => 0 };
{ // The first terrain over a new place is a tile that spans a continent.
  let fine = false, bare = 0; const seen = new Set(), ground = { range: () => ({ lo: 0, hi: 10 }), height: (x, z, widest = Infinity) => (fine ? 1800 : widest < Infinity ? NaN : 0) };
  const tier = { ...C.WILD_FOREST.high, nearTiles: 4, farTiles: 4 };
  const { e, asked } = await fly({ tier, seconds: 16, ground, lines: { near: 10, far: 10 }, each: (q, t) => { fine = t > 8; for (const o of q.tiles.values()) if (o.state === 'live' && o.birth > .5) seen.add(o.key.replace('~', '')); for (const key of seen) if (![...q.tiles.values()].some((o) => o.key.replace('~', '') === key && o.state === 'live')) bare++; } });
  ok('a tile waits for terrain that knows its height', asked[0].at >= 4, `first request at ${asked[0].at.toFixed(1)} s`);
  ok('one built on a coarse guess is asked again, once, when the real height arrives', asked.length === 16 && asked.slice(8).every((a) => a.at > 8 && a.elev.every((h) => h === 1800)), `${asked.length} requests`);
  ok('its old trees stand until the right ones have grown', bare === 0 && [...e.tiles.values()].every((t) => !t.sketch && !t.rough));
  ok('the painted canopy gives way by how far the trees have grown', e.stood() === 1);
}
for (const name of ['high', 'ultra']) { // Full tropical tiles, the largest there are.
  const tier = C.WILD_FOREST[name], since = new Map(); let worst = 0;
  for (const speed of [150, 250]) await fly({ tier, lat: -3, speed, seconds: 150, step: .1, ground: flat, lines: { near: 49, far: 110 }, each: (q, t) => { if (t > 15) for (const o of q.uploads) if (o.slot < 0) { const key = `${speed}${o.key}`; if (!since.has(key)) since.set(key, t); worst = Math.max(worst, t - since.get(key)); } } });
  ok(`the ${name} tree texture has room for full tropical forest in flight`, worst < 3, `longest wait ${worst.toFixed(1)} s`);
}
{ // A jump while the place one left is still being asked for, and its answers never come: the new place does not stand in line behind them.
  const asked = [], rows = { length: 10 * ROW_W * 4, subarray: () => null }, tier = C.WILD_FOREST.high, worker = { forestAhead: async () => {}, forestPhoto: async () => ({ data: null, judged: true, leaf: 1, green: 1 }), buildTile: () => { asked.push(now); return now < 4 ? new Promise(() => {}) : Promise.resolve({ wildForest: { rows, blocks: new Uint32Array(128), nearIds: null, nearAt: null, cover: null, stats: { trees: 1, forms: [], ms: 1 } } }); } };
  let now = 0; const e = new ForestEngine({ cfg: C.WILD_FOREST, tier, lines: tier.lines, ground: flat, photoSource: () => ({ getUrl: () => 'x' }), reference: null }); e._copy = () => {}; e.setWorkers(worker, worker);
  for (; now < 14; now += .05) { e.update(now, now < 4 ? 2.2e6 : 5.2e6, 0, 0, 0, 1); for (let i = 0; i < 3; i++) e.upload(null); await null; await null; await new Promise(setImmediate); }
  const first = asked.find((t) => t >= 4) - 4, live = [...e.tiles.values()].filter((t) => t.state === 'live').length;
  ok('after a jump the new place is asked for at once, whatever became of the old one', first < 2 && live === e.tiles.size && live > 10, `first after ${first.toFixed(1)} s, ${live} of ${e.tiles.size} tiles stand`);
}
console.log(fail ? `${fail} FAILED` : 'ALL PASS'); process.exit(fail ? 1 : 0);
