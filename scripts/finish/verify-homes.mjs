/** HOMES: a painted suburb over the streets of a real vector tile goes in, and the homes come out where they were painted. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { gunzipSync } from 'node:zlib';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
register('../_node-resolve.mjs', import.meta.url);
const { SIDE, buildHomes, KEEP, packHomes, pagesNeeded, paintHomes, readSite } = await import('../../lib/fly/finish/homes/build.js');
const { place, hash } = await import('../../lib/fly/finish/land/streets.js');
const { WORDS } = await import('../../lib/fly/finish/homes/row.js');
const { PLOT } = await import('../../lib/fly/finish/homes/plot-kinds.js');

const Y = 6192, m = (40075016.7 / 2 ** 14 / 4096) * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (Y + 0.5)) / 2 ** 14)))), spot = { lat: 40.17, lon: -83.07 };
const open = () => new VectorTile(new PbfReader(gunzipSync(fs.readFileSync(new URL('./fixtures/powell-14-4411-6192.pbf.gz', import.meta.url)))));
const site = readSite(open(), m), { cell, chains } = site, rgba = new Uint8ClampedArray(SIDE * SIDE * 4);
const put = (i, r, g, b) => { const n = (hash(i, 1) - 0.5) * 14; rgba[i * 4] = r + n; rgba[i * 4 + 1] = g + n; rgba[i * 4 + 2] = b + n; rgba[i * 4 + 3] = 255; };
for (let i = 0; i < SIDE * SIDE; i++) if (site.solid[i] === 1) put(i, 150, 146, 140); else put(i, 88, 104, 62);
const fill = (x, y, dx, dy, w, d, rgb) => { for (let v = -d / 2; v < d / 2; v += cell / 2) for (let u = -w / 2; u < w / 2; u += cell / 2) { const i = Math.floor((x + dx * u - dy * v) / cell), j = Math.floor((y + dy * u + dx * v) / cell); if (i >= 0 && j >= 0 && i < SIDE && j < SIDE) put(j * SIDE + i, ...rgb); } };
// One home every 27 m on both sides of the lived-in streets, its drive on the right; every ninth hides under trees.
const truth = [], woods = [];
for (const c of chains) if (c.cls === 'minor' && c.lenM > 90) for (const side of [-1, 1]) for (let s = 30, k = 0; s < c.lenM - 30; s += 27, k++) {
  const [x, y, dx, dy] = place(c, s, side * 19), i = Math.floor(y / cell) * SIDE + Math.floor(x / cell);
  if (site.solid[i] || !(site.reach[i] > 14) || truth.concat(woods).some((t) => Math.hypot(t.x - x, t.y - y) < 24)) continue;
  if (k % 9 === 5) { woods.push({ x, y }); for (let q = 0; q < 900; q++) { const a = hash(q, k) * 6.28, r = Math.sqrt(hash(q, k, 2)) * 13; fill(x + Math.cos(a) * r, y + Math.sin(a) * r, 1, 0, 2, 2, hash(q, 5) < 0.5 ? [34, 40, 26] : [112, 118, 78]); } continue; }
  fill(x, y, dx, dy, 15, 11, hash(k, 3) < 0.5 ? [118, 108, 104] : [96, 98, 106]);
  const right = place(c, s + side * 4.5, side * 11); fill(right[0], right[1], dx, dy, 5, 7, [186, 180, 168]);
  truth.push({ x, y, dx, dy, side });
}
const built = buildHomes(site, rgba, spot), { homes, lamps, yard } = built, near = (t, r) => homes.filter((h) => Math.hypot(h.cx - t.x, h.cy - t.y) < r);
assert.ok(truth.length > 250, `${truth.length} homes painted`);
const found = truth.filter((t) => near(t, 3).length === 1);
assert.ok(found.length > 0.93 * truth.length, `found ${found.length} of ${truth.length}`);
assert.ok(homes.filter((h) => h.found && !truth.some((t) => Math.hypot(h.cx - t.x, h.cy - t.y) < 6)).length < 0.05 * truth.length, 'nothing found where nothing stands');
const same = found.map((t) => near(t, 3)[0]);
// Streets curve, so a front may be a few degrees off the direction at its own place.
assert.ok(same.filter((h, i) => Math.abs(h.fx * found[i].dx + h.fy * found[i].dy) < 0.42).length > 0.94 * same.length, 'fronts look at the street');
assert.ok(same.filter((h) => h.drive && !h.drive.made).length > 0.9 * same.length, 'drives are seen');
assert.ok(woods.filter((t) => near(t, 9).length).length > 0.6 * woods.length, `gaps under trees are filled: ${woods.filter((t) => near(t, 9).length).length} of ${woods.length}`);
// Two homes never share a plot, none stands on a street.
for (const h of homes) { const i = Math.floor(h.cy / cell) * SIDE + Math.floor(h.cx / cell); assert.notEqual(site.solid[i], 1, 'off the street'); }
let close = 0; homes.forEach((a, i) => homes.forEach((b, j) => { if (j > i && Math.hypot(a.cx - b.cx, a.cy - b.cy) < 7) close++; })); assert.ok(close < 3, `${close} homes on one plot`);

// Streets take their width and tone from the picture, lamps stand beside them, never closer than a stone's throw, and lawns keep the picture's own green.
const read = chains.filter((c) => c.street && c.cls === 'minor'); assert.ok(read.length > 30, `${read.length} streets read`);
for (const { street: q } of read) { assert.ok(q.wide > 8 && q.wide < 10.5, `a street ${q.wide} m wide`); assert.ok(Math.abs(q.rgb[0] - 150) < 9 && Math.abs(q.off) < 1.7); }
assert.ok(lamps.length > 150 && lamps.length < 1500, `${lamps.length} lamps`);
let twins = 0; lamps.forEach((a, i) => lamps.forEach((b, j) => { if (j > i && Math.hypot(a.x - b.x, a.y - b.y) < 20) twins++; })); assert.ok(twins < 0.03 * lamps.length, `${twins} lamps side by side`);
assert.ok(Math.abs(yard.mean[1] - 104) < 6 && yard.open.some((v) => v > 250));

// What stands round homes lies in the tile, sorted by cell; garden trees keep off the houses, cars stand on the drives.
{
  const { rows, from, cars } = built.things, { nearAt, stats } = built.trees, cellOf = (i) => Math.floor(rows[i * 4 + 1] * 8) * 8 + Math.floor(rows[i * 4] * 8);
  assert.ok(rows.length / 4 > 2 * homes.length && rows.length / 4 < 9 * homes.length, `${rows.length / 4} things`); assert.equal(from[64], rows.length / 4);
  for (let c = 0; c < 64; c++) for (let i = from[c]; i < from[c + 1]; i++) assert.equal(cellOf(i), c);
  assert.ok(stats.trees > homes.length && stats.trees < 6 * homes.length && nearAt.at(-1) === stats.trees, `${stats.trees} trees`); assert.ok(cars.length / 8 > 0.3 * homes.length);
}

// A mapped house goes to one owner: what HOMES takes, CITY's list loses, and nothing else.
{
  const { nameOf, takenHomes } = await import('../../lib/fly/finish/homes/taken.js'), { dropHomes } = await import('../../lib/fly/finish/homes/halls-taken.js'), vt = open(), mine = takenHomes(vt, 4411, Y), items = [];
  const layer = vt.layers.building; for (let i = 0; i < layer.length; i++) for (const r of layer.feature(i).loadGeometry()) items.push({ polys: [{ outer: r }] });
  const before = items.length, inner = [...mine.keys()].filter((k) => k.split(',').every((v) => v > 0 && v < 4 * 4096)).length; dropHomes(items, { vt, z: 14, y: Y });
  assert.ok(mine.size > 5 && before - items.length >= inner && before - items.length <= mine.size + 2, `${before - items.length} of ${mine.size}`); assert.ok(!items.some((it) => mine.has(nameOf(it.polys[0].outer))));
}

// Halls: the map's other buildings leave CITY's detailed ring and stay among its far boxes; each gets a use, walls and a roof, and what is written fits its arrays.
{
  const { dropHomes, takenHalls } = await import('../../lib/fly/finish/homes/halls-taken.js'), { nameOf, takenHomes } = await import('../../lib/fly/finish/homes/taken.js'), { hallsOf, joinTiles } = await import('../../lib/fly/finish/homes/build.js'), { FIELDS } = await import('../../lib/fly/finish/homes/hall-kit.js');
  const X = 4411, vt = open(), own = takenHomes(vt, 4411, Y), mine = takenHalls(vt, X, Y, own), list = () => { const out = [], l = vt.layers.building; for (let i = 0; i < l.length; i++) for (const r of l.feature(i).loadGeometry()) out.push({ polys: [{ outer: r }] }); return out; }, left = (detail) => { const items = list(); dropHomes(items, { vt, z: 14, x: X, y: Y, detail }); return items.filter((it) => mine.has(nameOf(it.polys[0].outer))).length; };
  assert.ok(mine.size > 15, `${mine.size} halls`); assert.equal(left('sat-buildings'), 0); assert.ok(left('sat-skyline') > 0.8 * mine.size, 'far boxes stay'); assert.equal(takenHalls(vt, 9000, Y, own).size, 0, 'not in the old world');
  const halls = hallsOf(vt, X, Y, own, m), joined = joinTiles([null, null, null, null, vt, null, null, null, null]), wide = readSite(joined, m), out = buildHomes(wide, rgba, { ...spot, x: X, y: Y }, own, halls, null), { mesh, solid } = out.halls;
  assert.ok(halls.every((h) => h.use) && new Set(halls.map((h) => h.use)).size > 3); assert.ok(mesh.n > 40 * halls.length && mesh.n < 700 * halls.length, `${mesh.n} vertices`); assert.ok(Math.max(...mesh.idx) < mesh.n && mesh.idx.length % 3 === 0); for (const [k, [Type, size]] of Object.entries(FIELDS)) assert.ok(mesh[k] instanceof Type && mesh[k].length === mesh.n * size, k); assert.equal(solid.length % 4, 0);
}

// Columbus, 26 December: CITY's detailed ring covered a whole group of far boxes, and every shop and flat in it was gone in one picture, for the ring has none and HOMES' store was full.
{
  const { createStandInPreparation, advanceStandInPreparation, uncoveredDistance } = await import('../../lib/fly/toy-world/sat-stand-in-prep.js'), { groupStandIns } = await import('../../lib/fly/toy-world/worker/stand-in-group.js'), { HALL_COVER } = await import('../../lib/fly/finish/homes/hall-cover.js'), { HALL_BIT } = await import('../../lib/fly/finish/homes/hall-kinds.js');
  const part = (bit) => ({ si: { n: 1, pos: new Float32Array([0, 0]), dim: new Float32Array([90, 20, 12, 0]), col: new Uint8Array(8), gnd: new Uint8Array([bit, 0, 0, 0]), size: new Float32Array([90]) }, dx: 300, dz: 300 }), grid = new Float32Array(4), cover = { uArchitectureNearFade: { value: 1 }, uArchitectureTileCount: { value: 1 }, uArchitectureTileK: { value: [1] }, uArchitectureTiles: { value: [{ x: -2000, y: -2000, z: 2000, w: 2000 }] } };
  const made = (bit) => { const job = createStandInPreparation([part(bit)], grid, 1, 4000, null, -1, 1, true, true); advanceStandInPreparation(job, Infinity); const side = Math.sqrt(job.result.halls.length), far = groupStandIns({ parts: [part(bit)], grid, gridN: 1, gspan: 4000, side, radii: true, halls: true }); assert.deepEqual(far.halls, job.result.halls); return job.result; }, away = ({ occupied, halls }) => uncoveredDistance(occupied, 0, 0, 0, 0, 1, cover, null, halls);
  const { uHallAt, uHallK } = HALL_COVER; uHallAt.value.set(-4000, -4000, 1000, 0); for (const v of uHallK.value) v.set(0, 0, 0, 0);
  assert.equal(away(made(0)), Infinity, 'a house under the ring is hidden'); assert.ok(away(made(HALL_BIT)) < 500, 'a hall nobody else draws is not'); assert.ok(away(made(HALL_BIT | 5)) < 500);
  for (const v of uHallK.value) v.set(1, 1, 1, 1); assert.equal(away(made(HALL_BIT)), Infinity, "HOMES' own hall stands there"); for (const v of uHallK.value) v.set(0.5, 0.5, 0.5, 0.5); assert.ok(away(made(HALL_BIT)) < 500, 'it is still rising'); uHallAt.value.set(0, 0, 0, 0);
}

// A roof stands to its street as it does on the photograph (there the street has 143, here it comes out at 111): paint a third darker made the dark ones black in full sun (n86). Never pink.
{
  const { roofTone, shingles } = await import('../../lib/fly/finish/homes/roof-look.js'), linear = (v) => ((v / 255 + 0.055) / 1.055) ** 2.4;
  for (let m = 60, was = 0; m < 200; m += 2) { const v = roofTone(m); assert.ok(v >= was && v >= 68 && v <= 124, `${m}: ${v}`); was = v; if (m > 86 && m < 160) { const here = (linear(v) * 1.16) / linear(111), there = linear(m) / linear(143); assert.ok(here / there > 0.72 && here / there < 1.5, `a roof of ${m} on the photograph stands to its street as ${here.toFixed(2)}, there as ${there.toFixed(2)}`); } }
  for (const rgb of [[150, 118, 112], [92, 88, 90], [168, 150, 141], [84, 92, 104]]) { const [r, g, b] = shingles(rgb); assert.ok(r <= 1.13 * g && g > 0.94 * Math.min(r, b), `${rgb} becomes ${[r, g, b].map(Math.round)}`); }
}

// Nobody lives inside an airport's fence, nor does it get our lamps: with the west half of the tile an airport, only the east half has homes.
{
  const ring = [[0, 0], [2048, 0], [2048, 4096], [0, 4096], [0, 0]].map(([x, y]) => ({ x, y })), field = { length: 1, feature: () => ({ type: 3, properties: { class: 'aerodrome' }, loadGeometry: () => [ring] }) };
  const half = readSite({ layers: { ...open().layers, aeroway: field } }, m), out = buildHomes(half, rgba, spot), east = homes.filter((h) => h.cx > site.T / 2 + 30).length;
  assert.equal(out.homes.filter((h) => h.cx < site.T / 2 + 6).length, 0, 'homes inside the fence'); assert.equal(out.lamps.filter((q) => q.x < site.T / 2 - 40).length, 0, 'lamps inside the fence');
  assert.ok(out.homes.length > 0.9 * east, `${out.homes.length} of ${east} east of it`);
}

// The worker pulls in neither three nor the stores: both ask for a window as they load, and in the built game the worker then never answers.
{
  const root = new URL('../../lib/fly/finish/homes/', import.meta.url), seen = new Set(), packages = new Set(), walk = (url) => { const u = [url.href, `${url.href}.js`].find((q) => fs.existsSync(new URL(q)) && fs.statSync(new URL(q)).isFile()); if (!u || seen.has(u)) return; seen.add(u); for (const [, p] of fs.readFileSync(new URL(u), 'utf8').matchAll(/(?:from|import)\s*['"]([^'"]+)['"]/g)) if (p.startsWith('.')) walk(new URL(p, u)); else packages.add(p); };
  walk(new URL('homes.worker.js', root)); assert.ok(seen.size > 25); assert.deepEqual([...packages].sort(), ['@mapbox/vector-tile', 'earcut', 'pbf'], 'packages of the worker');
}

// The same tile gives the same street; rows, paint and records have their sizes.
const again = buildHomes(readSite(open(), m), rgba, spot).homes, a = packHomes(homes, site.T), b = packHomes(again, site.T), paint = paintHomes(homes, m, site, built);
assert.deepEqual(a.rows, b.rows);
assert.equal(a.rows.length, a.lines * 256 * WORDS); assert.equal(a.kept.length, homes.length * KEEP);
assert.ok(paint.strips.data.length / 10 > homes.length && paint.walls.data.length && paint.lamps.data.length);
for (let i = 6; i < paint.strips.data.length; i += 10) assert.ok(Object.values(PLOT).includes(paint.strips.data[i]));
assert.ok(pagesNeeded(site).length > 20);
const lit = homes.filter((h) => h.christmas).length / homes.length; assert.ok(lit > 0.3 && lit < 0.55, `Christmas lights on ${lit}`);
assert.equal(buildHomes(site, rgba, { lat: 26, lon: 50 }).homes.filter((h) => h.christmas).length < 0.06 * homes.length, true);
// Without its photograph a tile has homes by rule, December's lawn and not the green that stands for a missing page, and leaves the streets to LAND.
{
  const dark = new Uint8ClampedArray(rgba.length); for (let i = 0; i < dark.length; i += 4) dark.set([80, 100, 60, 0], i); const late = readSite(open(), m), q = buildHomes(late, dark, spot, new Map(), [], null, () => true), [r, g, b] = q.yard.mean;
  assert.ok(q.homes.length > 300 && g - r < 9 && g - b < 30, `${q.homes.length} homes, lawn ${r} ${g} ${b}`); assert.ok(q.yard.tone.every((v, i) => i % 4 !== 1 || v - q.yard.tone[i - 1] < 9)); assert.equal(q.homes.filter((h) => h.lawn).length + late.chains.filter((c) => c.street).length, 0);
  // Nor does it forbid trees anywhere but on roads and houses, and no lawn runs out into the fields.
  const cells = 65536, ban = (o) => o.open.reduce((s, v) => s + (v > 0 ? 1 : 0), 0) / cells, green = (o) => o.yard.open.reduce((s, v) => s + (v > 128 ? 1 : 0), 0) / o.yard.open.length; assert.ok(ban(q) < 0.25 && ban(built) > 0.4, `trees forbidden on ${ban(q)} without and ${ban(built)} with a picture`); assert.ok(green(q) < green(built), `lawn on ${green(q)} and ${green(built)}`);
}
// The engine's lists hold exactly the homes within reach, those that cast a shadow first; what one can hit is found the same way.
{
  globalThis.Worker = class { postMessage() {} terminate() {} }; const { HomesEngine, REACH } = await import('../../lib/fly/finish/homes/homes-engine.js'), e = new HomesEngine(), S = (2 * Math.PI * 6378137) / 2 ** 14, k = 1.3, wx = (4411 - 8192) * S, wz = (Y - 8192) * S, x = wx + 0.4 * S, z = wz + 0.55 * S;
  e.slots[0] = { ...a, tx: 4411, ty: Y, first: 512, ids: Float32Array.from({ length: a.n }, (_, i) => 512 + i), lit: new Float32Array(3), state: 'live' }; e.version++; const level = () => { const l = { ids: new Float32Array(9000), room: () => l.ids, write: (n, shade) => { l.n = n; l.shade = shade; } }; return l; }, L = { near: level(), middle: level(), far: level(), lights: level(), lamps: { write() {} } }; e.lists(x, z, k, L);
  const far = (i) => Math.hypot(wx + a.kept[i * KEEP] * S - x, wz + a.kept[i * KEEP + 1] * S - z) / k, all = Array.from({ length: a.n }, (_, i) => i), sorted = (l, n = l.n) => [...l.ids.slice(0, n)].map((v) => v - 512).sort((p, q) => p - q);
  assert.deepEqual(sorted(L.middle), all.filter((i) => far(i) < REACH.middle + 90)); assert.deepEqual(sorted(L.middle, L.middle.shade), all.filter((i) => far(i) < REACH.cast + 90)); assert.deepEqual(sorted(L.near), all.filter((i) => far(i) < REACH.near + 22)); assert.equal(L.far.n, a.n);
  const hit = []; let asked = 0; const under = () => { asked++; return 0; }; e.collect(hit, x, z, 200, -10, under); assert.equal(hit.length, all.filter((i) => far(i) * k <= 200 + Math.min(a.kept[i * KEEP + 2], a.kept[i * KEEP + 3]) * 1.05).length);
  assert.equal(asked, hit.length); e.now = 1; e.collect([], x, z, 200, -10, under); assert.equal(asked, hit.length, 'a house keeps its ground'); e.now = 4; e.collect([], x, z, 200, -10, under); assert.equal(asked, hit.length + 6, 'and is asked again, a few at a time');
}
// Homes that stand by rule, because the photograph was late, stay until its own are here and neither the player nor the camera looks that way.
{
  let asked = []; globalThis.Worker = class { postMessage(q) { asked.push([this, q]); } terminate() {} }; const { HomesEngine } = await import('../../lib/fly/finish/homes/homes-engine.js'), e = new HomesEngine(), S = (2 * Math.PI * 6378137) / 2 ** 14, k = 1.3, x = (4411.5 - 8192) * S, z = (Y + 0.9 - 8192) * S;
  const props = new Map(), renderer = { properties: { get: (o) => props.get(o) ?? props.set(o, {}).get(o) }, initTexture() {}, copyTextureToTexture() {} }, made = (missing) => structuredClone({ ...packHomes(again, site.T), paint: { ...paint, open: built.yard.open, tone: built.yard.tone }, lawns: built.open, lamps: new Float32Array(8), things: built.things, stats: { asked: 0, pages: 90, missing } });
  const fly = (now, at, look = 0) => { e.update({ x, z: z + at * S, vx: 0, vz: 0, heading: 0, look, k, agl: 60, now, dt: 0.016, photo: 'p' }); e.upload(renderer, true); }, answer = (missing) => { const list = asked; asked = []; for (const [w, q] of list) w.onmessage({ data: q.id === own ? { id: q.id, ...made(missing) } : { id: q.id, none: true, stats: { asked: 0 } } }); return list.map((q) => q[1]); }, own = `4411/${Y}`;
  let ring = []; for (let i = 0; i < 30; i++) { fly(1 + i * 0.01, 0); ring = ring.concat(answer(40)); } const by = e.tiles.get(own); assert.ok(ring[0].first && ring.filter((q) => q.id === own).length === 1 && by.state === 'live' && by.draft, 'homes by rule stand');
  fly(8, 0); assert.equal(asked.length, 0); fly(10, 0); assert.deepEqual(asked.map(([, q]) => [q.id, q.first]), [[own, false]]); answer(0); fly(11, 0); assert.equal(e.tiles.get(own), by, 'nothing changes in view'); fly(12, -2.5, Math.PI); assert.equal(e.tiles.get(own), by, 'nor where the camera looks');
  answer(0); fly(13, -2.5); const now = e.tiles.get(own); assert.ok(now !== by && now.state === 'live' && !now.draft && e.slots.filter(Boolean).length === 1, 'then the photograph\'s own'); answer(0); fly(30, -2.5); assert.ok(!asked.some(([, q]) => q.id === own), 'and once');
  // Behind the curtain the net belongs to the tiles of the first picture until their photograph is here; homes by rule open it, and the true ones take their place at once if they come before it rises.
  // A tile without room stops nobody, one farther away makes way for a nearer one, and a worker that hangs or breaks is replaced and its tile asked for again.
  {
    const q = new HomesEngine(), at = 2 ** 13, tile = (tx, lines) => ({ key: `${tx}/${at}`, tx, ty: at, lines, state: 'here', slot: -1 }), stand = (t) => { q.uploads = q.uploads.filter((u) => u !== t); q.slots[t.slot] = t; Object.assign(t, { state: 'live', rising: false }); };
    Object.assign(q, { x: S / 2, z: S / 2, free: [[0, 10]] });
    const far = tile(at + 3, 8), near = tile(at, 8), wide = tile(at + 1, 9), small = tile(at + 2, 2); for (const t of [far, near, wide, small]) q.tiles.set(t.key, t);
    q.uploads = [far]; assert.equal(q._seat(), far); stand(far);
    q.uploads = [near]; assert.equal(q._seat(), near, 'the far tile makes way'); assert.ok(!q.tiles.has(far.key) && far.slot >= 0 && q.slots[near.slot] !== far); stand(near);
    q.uploads = [wide, small]; assert.equal(q._seat(), small, 'one that finds no room stops nobody'); stand(small); assert.ok(!q._seat() && q.tiles.has(near.key), 'and nothing nearer goes for it');
    const h = new HomesEngine(), fly = (now) => h.update({ x: S / 2, z: S / 2, vx: 0, vz: 0, heading: 0, k: 1.3, agl: 60, now, dt: 0.016, photo: 'p' }); fly(1);
    const before = [...h.workers], jobs = before.map((w) => w.job); assert.ok(jobs.every(Boolean) && h.busy === jobs.length); fly(40); assert.deepEqual(h.workers, before, 'nobody is replaced in good time');
    fly(4000); assert.ok(h.workers.every((w) => !before.includes(w)) && h.stats.lost === before.length && h.busy === h.workers.filter((w) => w.job).length, 'those that hang are replaced');
    fly(4012); assert.ok(jobs.every((j) => h.tiles.has(j) || h.workers.some((w) => w.job === j)) || h.stats.waiting > 0); const [w] = h.workers, busy = h.busy; w.onerror(); assert.ok(!h.workers.includes(w) && h.busy === busy - 1 && h.stats.lost === before.length + 1);
  }
  const c = new HomesEngine(), behind = (now) => { c.update({ x, z, vx: 0, vz: 0, heading: 0, k, agl: 60, now, dt: 0.016, photo: 'p', curtain: true }); c.upload(renderer, true); }, arrived = () => c.arrived(x, z, 0, k); asked = []; behind(1); assert.ok(!arrived()); const ahead = asked.map(([, q]) => q.id); assert.ok(ahead.length && asked.every(([, q]) => q.first), 'only the first picture'); behind(1.05); assert.equal(asked.length, ahead.length);
  for (const [w, q] of asked) w.onmessage({ data: { id: q.id, step: 'photo' } }); behind(1.07); assert.ok(asked.length > ahead.length || ahead.length >= c.workers.length, 'then the ring');
  let first = answer(40); behind(1.1); const rule = c.tiles.get(own); assert.ok(first.some((q) => q.id === own && q.first && !q.patient) && rule.state === 'live' && rule.draft && arrived(), 'the curtain does not wait for the true homes');
  first = asked.map(([, q]) => q); assert.ok(first[0].id === own && first[0].first && first[0].patient, 'which come before the ring'); answer(0); behind(1.2); assert.ok(c.tiles.get(own) !== rule && c.tiles.get(own).state === 'live' && !c.tiles.get(own).draft && c.slots.filter(Boolean).length === 1 && arrived(), 'and take their place at once');
  asked = []; const d = new HomesEngine(); d.update({ x, z, vx: 0, vz: 0, heading: 0, k, agl: 60, now: 1, dt: 0.016, photo: 'p', curtain: true }); assert.ok(!d.arrived(x, z, 0, k)); const ahead1 = d._ahead(x, z, 0, k);
  for (const [w, q] of asked) w.onmessage({ data: { id: q.id, step: 'city' } }); if ((ahead1[2] - ahead1[0] + 1) * (ahead1[3] - ahead1[1] + 1) <= asked.length) assert.ok(d.arrived(x, z, 0, k), 'nobody waits for homes among towers');
}
// A page of the photograph that has not come counts as lawn for the ground, but no roof takes its green.
{
  const { roofLook } = await import('../../lib/fly/finish/homes/roof-look.js'), n = 64, R = { x: 32, y: 32, w: 30, d: 20, turn: 0 }, look = (alpha) => { const rgb = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) rgb.set([80, 100, 60, alpha], i * 4); return roofLook({ n, cell: 1 }, { rgb, stride: 4, luma: new Float32Array(n * n).fill(88), rough: new Float32Array(n * n) }, () => true, null, R); };
  assert.equal(look(0), null); assert.equal(look(255).rgb[1], 100);
}
// A car park the photograph shows is paved in the canvas, straight to its edge, and nothing else is: neither lawns nor the street beside it.
{
  const { paveTile } = await import('../../lib/fly/finish/homes/build.js'), { EDGE_STEPS, PAVE, TAR } = await import('../../lib/fly/finish/homes/paving-kinds.js'), lot = readSite(open(), m), { n, solid, T } = lot, W = 64, D = 44, free = (x, y) => { for (let v = -D / 2 - 14; v <= D / 2 + 14; v += 4) for (let u = -W / 2 - 14; u <= W / 2 + 14; u += 4) { const i = Math.floor((x + u) / cell), j = Math.floor((y + v) / cell); if (i < 0 || j < 0 || i >= n || j >= n || solid[j * n + i]) return false; } return true; };
  let at = null; for (let y = 60; !at && y < T - 60; y += 12) for (let x = 60; !at && x < T - 60; x += 12) if (free(x, y)) at = [x, y]; assert.ok(at, 'a free field for a car park');
  const picture = rgba.slice(); for (let v = -D / 2; v < D / 2; v += cell / 2) for (let u = -W / 2; u < W / 2; u += cell / 2) { const i = (Math.floor((at[1] + v) / cell) * n + Math.floor((at[0] + u) / cell)) * 4, q = (hash(i, 8) - 0.5) * 10; picture.set([118 + q, 118 + q, 117 + q], i); }
  const made = paveTile(lot, open(), buildHomes(lot, picture, spot)); assert.ok(made && made.edge.length === PAVE * PAVE && made.tar.length === TAR * TAR); const inside = (x, y) => (made.edge[Math.floor((y / T) * PAVE) * PAVE + Math.floor((x / T) * PAVE)] - 128) / EDGE_STEPS;
  assert.ok(inside(...at) > 7, `the middle of the lot ${inside(...at)}`); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = at[0] + (dx * W) / 2, y = at[1] + (dy * D) / 2; assert.ok(Math.abs(inside(x, y)) < 2.6, `its edge lies ${inside(x, y)} m off`); assert.ok(inside(x + dx * 8, y + dy * 8) < -4, 'grass beside it'); }
  const tar = made.tar[Math.floor((at[1] / T) * TAR) * TAR + Math.floor((at[0] / T) * TAR)]; assert.ok(Math.abs(tar - 118) < 12, `as light as the picture: ${tar}`);
  const paved_ = made.edge.reduce((q, v) => q + (v > 128 ? 1 : 0), 0) * (T / PAVE) ** 2; assert.ok(paved_ < 2.5 * W * D, `${Math.round(paved_)} m2 paved, ${W * D} painted`);
}

// From two kilometres on: the map alone gives a suburb its houses, beside the streets and never on them, the same each time; those of the photograph are packed where they stand and take their place.
{
  const { FAR_WORDS, PAGE, farTile, packFar } = await import('../../lib/fly/finish/homes/far-rows.js'), { FarHomes, FAR } = await import('../../lib/fly/finish/homes/far-homes.js'), { homedMask, isHomed } = await import('../../lib/fly/horizon-fill/district-mask.js'), { PerspectiveCamera } = await import('three');
  const rule = farTile(open(), 4411, Y), T = 4096 * m, there = (rows) => { const out = []; for (let i = 0; i < rows.length; i += FAR_WORDS) if (rows[i + 1] >>> 30 & 1) out.push([(rows[i] & 65535) / 65536 * T, (rows[i] >>> 16) / 65536 * T]); return out; }, stand = there(rule.rows);
  assert.ok(rule.n > 500 && rule.n < 1.4 * homes.length, `${rule.n} homes by the map alone`); assert.equal(stand.length, rule.n); assert.equal(rule.rows.length % (PAGE * FAR_WORDS), 0); assert.deepEqual(farTile(open(), 4411, Y).rows, rule.rows);
  assert.equal(rule.cells.reduce((a, b) => a + b, 0), rule.n); assert.equal(stand.filter(([x, y]) => site.solid[Math.floor(y / cell) * site.n + Math.floor(x / cell)] === 1).length <= 0.002 * rule.n, true, 'none on a street, but for one the map itself puts there');
  const mask = homedMask(new Uint8Array(256), rule.cells); assert.ok(mask.every((v, i) => (rule.cells[i] > 1) === isHomed(v)));
  const real = packFar(homes, site.T), place_ = there(real.rows); assert.equal(real.n, homes.length); assert.ok(homes.every((h) => place_.some(([x, y]) => Math.hypot(x - h.x, y - h.y) < 0.1)));
  const S = (2 * Math.PI * 6378137) / 2 ** 14, k = S / T, x = (4411.5 - 8192) * S, z = (Y + 0.5 - 8192) * S, far = new FarHomes([2150, 2550]), renderer = { properties: { get: () => ({ __webglTexture: 1 }) }, copyTextureToTexture() {} }, camera = new PerspectiveCamera(60, 3.5, 1, 60000);
  const look = (south, turn, near = () => 0, curtain = true) => { camera.position.set(0, 900, south * k); camera.rotation.set(-0.2, turn, 0, 'YXZ'); camera.updateMatrixWorld(); far.update(renderer, camera, { x, z }, k, { dt: 1, curtain, near, ground: 0 }); return far.stats.pages; };
  far.setTile(4411, Y, rule); const all = rule.rows.length / FAR_WORDS / PAGE; assert.equal(look(5000, 0), all, 'five kilometres off all of it stands'); assert.equal(look(5000, Math.PI), 0, 'nothing behind the eye'); assert.equal(look(FAR.gone + 1000, 0), 0, 'nor beyond its reach');
  assert.equal(look(900, 0, () => 1), 0, 'where HOMES shows its own none of these stand'); assert.ok(look(900, 0) > 0.7 * all, 'until then they do');
  far.setTile(4411, Y, real, true); assert.equal(look(5000, 0, undefined, false), all + real.rows.length / FAR_WORDS / PAGE, 'the true ones come while the others go'); assert.equal(look(5000, 0, undefined, false), real.rows.length / FAR_WORDS / PAGE);
  far.setTile(4411, Y, rule); far.setTile(4411, Y, null); assert.equal(look(5000, 0), real.rows.length / FAR_WORDS / PAGE, 'what the photograph has shown stays'); far.setTile(4411, Y, { n: 0, rows: new Uint32Array(0) }, true); assert.equal(look(5000, 0), 0);
}
console.log(`PASS  homes: ${found.length} of ${truth.length} painted homes found, ${woods.filter((t) => near(t, 9).length).length} of ${woods.length} hidden ones filled in, ${homes.length} in all`);
