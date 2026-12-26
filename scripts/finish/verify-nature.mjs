/** NATURE: the calendar, the photo pages' colour, the tree file and where trees may stand. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { gunzipSync } from 'node:zlib';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { Vector3 } from 'three';

register('../_node-resolve.mjs', import.meta.url);
const { leafyShare, seasonOf, seasonAt } = await import('../../lib/fly/finish/nature/season.js');
// Far woods stand as bare as the trees round here: a number whatever lies among the tiles, for one that is none paints them black (n52).
{ const tile = (trees, deciduous, state = 'live') => ({ state, stats: { trees, deciduous } });
  assert.equal(leafyShare([tile(3000, 0.9), tile(1000, 0.1), { state: 'live', stats: { trees: 40 } }, { state: 'live' }, tile(9000, 0, 'loading')]), 0.7); assert.equal(leafyShare([tile(100, 1)]), null); assert.equal(leafyShare([]), null); }
const { PX, balance, encode, wear } = await import('../../lib/fly/finish/nature/photo-balance.js');
const S = await import('../../lib/fly/finish/nature/species.js');

// ---- the season: [place, lat, lon, height, month, day, leaf on, snow, grass green], null = either
const on = (lat, lon, alt, m, d) => seasonAt(seasonOf(lat, lon, Date.UTC(2026, m - 1, d, 12)), alt);
for (const [name, lat, lon, alt, m, d, leaf, snow, green] of [
  ['New York', 40.7, -74, 10, 12, 24, 0, 0, null], ['New York', 40.7, -74, 10, 7, 1, 1, 0, 1], ['New York', 40.7, -74, 10, 9, 22, 1, 0, 1],
  ['Yosemite valley', 37.7, -119.6, 1220, 12, 24, 0, 0, null], ['Yosemite rim', 37.7, -119.6, 2500, 12, 24, 0, 1, 0], ['Alps', 46.6, 7.9, 1800, 12, 24, 0, 1, 0], ['Alps', 46.6, 7.9, 1500, 8, 1, 1, 0, 1],
  ['Rio', -22.9, -43.2, 100, 12, 24, 1, 0, 1], ['Rio', -22.9, -43.2, 100, 7, 1, 1, 0, 1], ['Miami', 25.8, -80.2, 2, 1, 15, 1, 0, 1], ['Moscow', 55.7, 37.6, 150, 1, 15, 0, 1, 0],
  ['London', 51.5, -0.1, 20, 1, 15, 0, 0, null], ['Patagonia', -51, -73, 300, 12, 24, 1, 0, 1], ['Patagonia', -51, -73, 300, 7, 1, 0, null, null],
]) {
  const a = on(lat, lon, alt, m, d), near = (v, want, what) => want === null || assert.ok(Math.abs(v - want) < 0.35, `${name} ${m}/${d}: ${what} ${v.toFixed(2)}, expected about ${want}`);
  near(a.leaf, leaf, 'leaf'); near(a.snow, snow, 'snow'); near(a.green, green, 'green');
}
assert.ok(on(35.6, -83.5, 1600, 10, 15).autumn > 0.6 && on(35.6, -83.5, 500, 10, 15).autumn < 0.3, 'autumn comes down the Smokies from the top');

// ---- photo pages
const picture = (f) => { const p = new Uint8Array(PX * PX * 4); for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) p.set([...f(x, y), 255], (y * PX + x) * 4); return p; };
const field = (x, y) => [90 + 40 * Math.sin(x / 21) + 8 * Math.sin(x), 110 + 30 * Math.cos(y / 33) + 8 * Math.cos(y * 2), 60 + 20 * Math.sin((x + y) / 40)];
const base = balance(picture((x, y) => field(x * 2, y * 2)), null), fine = picture(field), same = encode(wear(fine, base, { ox: 0, oy: 0, size: 128 })), plain = encode(balance(fine, null));
let worst = 0, mean = 0; for (let i = 0; i < same.length; i++) if (i % 4 < 3) { const d = Math.abs(same[i] - plain[i]); worst = Math.max(worst, d); mean += d / (same.length * 0.75); }
assert.ok(worst <= 8 && mean < 1.2, `a page that shows what its base shows passes unchanged (worst ${worst}, mean ${mean.toFixed(2)})`);
const cast = encode(wear(picture((x, y) => field(x, y).map((v, k) => v * [1.12, 0.94, 0.8][k])), base, { ox: 0, oy: 0, size: 128 })), avg = (p, k) => { let s = 0; for (let i = k; i < p.length; i += 4) s += p[i]; return s / (p.length / 4); };
for (const k of [0, 1, 2]) assert.ok(Math.abs(avg(cast, k) - avg(plain, k)) < 2.5, 'another capture\'s colour cast is gone');

// ---- the trees
const { forms } = JSON.parse(fs.readFileSync(new URL('../../public/finish/nature/trees/trees.json', import.meta.url))), bin = fs.readFileSync(new URL('../../public/finish/nature/trees/trees.bin', import.meta.url));
assert.deepEqual(Object.keys(forms), S.FORMS.slice(0, S.TREE_FORMS).filter((f) => !f.model).map((f) => f.name), 'the file and the table name the same trees');
for (const [name, f] of Object.entries(forms)) f.levels.forEach(([n, m, , , , , idx], level) => {
  const index = new Uint16Array(bin.buffer, bin.byteOffset + idx, m);
  assert.ok(index.every((i) => i < n), `${name} ${level}: indices`);
  assert.ok(m / 3 <= [4600, 1320, /bare/.test(name) ? 440 : 270][level], `${name} level ${level}: ${m / 3} triangles`);
});
const W = new Float32Array(S.TREE_FORMS);
for (let lat = -55; lat <= 70; lat += 5) for (let lon = -170; lon < 180; lon += 17) for (const alt of [0, 900, 2200]) for (const site of [0, 1, 2]) assert.ok(S.formWeights(lat, lon, alt, site, false, W).reduce((a, b) => a + b, 0) > 0 && W.every((w) => w >= 0), `something grows at ${lat},${lon}`);
S.formWeights(40.2, -83.1, 290, 1, false, W);
assert.ok(W[S.CYPRESS] === 0 && W[S.PALM] === 0 && W[S.PLANE] > 0.2, 'no cypress in a yard in Ohio');

// ---- planting on two real tiles, under a made-up cover map that says "trees" everywhere
const { plantForest } = await import('../../lib/fly/finish/nature/plant.js'), { FOREST_CFG } = await import('../../lib/fly/finish/nature/forest-config.js'), { RASTER, fillPolygonFast } = await import('../../lib/fly/toy-world/worker/ground-canopy.js');
const EARTH = 2 * Math.PI * 6378137;
for (const [name, x, y] of [['battery-14-4823-6160', 4823, 6160], ['powell-14-4411-6192', 4411, 6192]]) {
  const vt = new VectorTile(new PbfReader(gunzipSync(fs.readFileSync(new URL(`./fixtures/${name}.pbf.gz`, import.meta.url))))), tileSpan = EARTH / 2 ** 14, cx = -EARTH / 2 + (x + 0.5) * tileSpan, cz = -EARTH / 2 + (y + 0.5) * tileSpan, k = Math.cosh(cz / 6378137);
  const { near, far, ...rest } = FOREST_CFG.worker, options = { wildForest: { ...rest, ...near, ring: 'near', elev: new Array(25).fill(50) } }; void far;
  const out = plantForest({ vt, tileSpan, k, z: 14, x, y, cx, cz, mercX0: cx - tileSpan / 2, mercYTop: -(cz - tileSpan / 2), worldCover: new Uint8Array(65536).fill(10), options, t0: 0 }), f = (out.value ?? out).wildForest ?? out.wildForest;
  const mask = (layer, pick) => { const m = new Uint8Array(RASTER * RASTER), L = vt.layers[layer]; for (let i = 0; i < L.length; i++) { const q = L.feature(i); if (q.type === 3 && pick(q.properties)) fillPolygonFast(m, RASTER, q.loadGeometry(), L.extent, 1); } return m; };
  const on = (m) => { let n = 0; for (let i = 0; i < f.stats.trees; i++) { const a = f.rows[i * 4], u = (a & 65535) / 65536, v = (a >>> 16) / 65536; n += m[Math.floor(v * RASTER) * RASTER + Math.floor(u * RASTER)]; } return n; };
  const roofs = on(mask('building', () => true)), water = on(mask('water', () => true)), grass = mask('landcover', (p) => p.subclass === 'grass'), share = grass.reduce((a, b) => a + b, 0) / grass.length;
  assert.equal(roofs, 0, `${name}: trees on roofs`); assert.equal(water, 0, `${name}: trees in the water`);
  assert.ok(on(grass) < share * f.stats.lattice * 0.45 + 80, `${name}: ${on(grass)} trees on mapped grass`);
  const r = []; for (let i = 0; i < f.stats.trees; i++) r.push((f.rows[i * 4 + 1] & 255) * 0.12);
  const m = r.reduce((a, b) => a + b, 0) / r.length, dev = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / r.length) / m;
  assert.ok(dev > 0.2, `${name}: crowns differ in size (${dev.toFixed(2)})`);
  console.log(`${name}: ${f.stats.trees} trees, ${f.stats.streets ?? 0} along streets, ${f.stats.ms} ms, crown radius ${m.toFixed(1)} m +-${(dev * 100).toFixed(0)} %`);
}

// ---- trees of others
const { FORM, encodeTrees } = await import('../../lib/fly/finish/nature/guests.js');
const mine = encodeTrees(new Float32Array([0.1, 0.2, FORM.maple, 3, 9, 0.25, 0.9, 0.95, FORM.hedge, 1.1, 1.4, 0.5, 0.11, 0.21, FORM.maple, 4, 11, 0]), 8);
assert.equal(mine.rows.length, 2048 * 4); assert.equal(mine.blocks.reduce((s, v, i) => s + (i % 2 ? v : 0), 0), 3);
for (let f = 0; f < S.TREE_FORMS; f++) for (let c = 0; c < 256; c++) for (let i = mine.nearAt[c * S.TREE_FORMS + f]; i < mine.nearAt[c * S.TREE_FORMS + f + 1]; i++) { const at = mine.nearIds[i] * 4; assert.equal(mine.rows[at + 1] >>> 16 & 255, f); assert.equal(mine.rows[at + 3] & 255, c); const w = mine.nearSpot[i]; assert.ok(Math.abs((w >>> 20) / 4096 - (mine.rows[at] & 65535) / 65536) < 3e-4 && Math.abs((w >>> 8 & 4095) / 4096 - (mine.rows[at] >>> 16) / 65536) < 3e-4 && (w & 255) === mine.rows[at + 1] >>> 24); }

// ---- the draw lists: a tree near the eye goes to the level it shows and to no other, whatever block it stands in
{
  globalThis.window ??= { location: { search: '' } };
  const { PerspectiveCamera } = await import('three'), { TreeDraw } = await import('../../lib/fly/finish/nature/tree-draw.js'), { Trees, LEVELS } = await import('../../lib/fly/finish/nature/trees.js'), { createForestUniforms } = await import('../../lib/fly/finish/nature/tree-material.js'), { forestTier } = await import('../../lib/fly/finish/nature/forest-config.js');
  const tier = forestTier('ultra'), far = tier.lod[LEVELS - 1][1], draw = new TreeDraw(createForestUniforms(), true, new Trees({ forms }, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length))); draw.warmed = 9;
  const span = 2048, list = []; for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) list.push((i + 0.5) / 128, (j + 0.5) / 128, FORM.maple, 4, 14, 0); // one every 16 m, on a slope of 1 in 4
  const { rows, ...made } = encodeTrees(new Float32Array(list), 8), height = (x) => 500 + x / 4, tile = { ...made, ring: 'near', slot: 0, birth: 1, B: 8, span, cx: 0, cz: 0, start: 0, shapedAt: 1, formsIn: [FORM.maple], shape: Float64Array.from({ length: 256 }, (_, i) => [((i >> 2) % 8 - 3.5) * 256, height(((i >> 2) % 8 - 3.5) * 256), ((i >> 5) - 3.5) * 256, 64][i & 3]) };
  const camera = new PerspectiveCamera(62, 1.78, 1, 1e4); camera.position.set(30, height(30) + 60, 30); camera.lookAt(130, height(30) + 50, -70); camera.updateMatrixWorld();
  draw.update({ tiles: new Map([['a', tile]]) }, { camera, ax: 0, az: 0, eye: camera.position, k: 1, bend: { cx: 0, cz: 0, k: 0 }, tier, weight: 1, now: 1, covered: () => false, nearCell: (t) => t.nearIds, height, season: 1, bare: () => 0 });
  const sent = [0, 1, 2].map((l) => { const m = draw.model(FORM.maple, l); return new Set(m.geometry.attributes.aTree.array.subarray(0, m.count)); }), right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion), ahead = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion), up = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion), tan = Math.tan(31 * Math.PI / 180); let shown = 0, extra = 0;
  for (let i = 0; i < list.length / 6; i++) {
    const x = ((rows[i * 4] & 65535) / 65536 - 0.5) * span, z = ((rows[i * 4] >>> 16) / 65536 - 0.5) * span, d = new Vector3(x, height(x) + 7, z).sub(camera.position), dist = d.length(), band = dist * (0.91 + (rows[i * 4 + 1] >>> 24) / 255 * 0.18), deep = d.dot(ahead);
    const visible = deep > 0 && Math.abs(d.dot(right)) < deep * tan * 1.78 && Math.abs(d.dot(up)) < deep * tan && band < far;
    tier.lod.forEach(([, out], l) => { const shows = visible && band < out && (l === 0 || band > tier.lod[l - 1][0]); if (shows) { shown++; assert.ok(sent[l].has(i), `tree ${i}, ${band.toFixed(0)} m: missing from level ${l}`); } else if (sent[l].has(i)) extra++; });
  }
  assert.ok(shown > 60 && extra < shown, `models submitted: ${shown} shown, ${extra} for nothing`);
  assert.ok(draw.models.get(FORM.maple * 4 + 3).count > 20, 'trees around the eye throw shadows');
}

// ---- winter: bare crowns are laid over what is behind them, the farthest first; leafy ones stay out of that list
{
  const { PerspectiveCamera } = await import('three'), { TreeDraw } = await import('../../lib/fly/finish/nature/tree-draw.js'), { Trees } = await import('../../lib/fly/finish/nature/trees.js'), { createForestUniforms } = await import('../../lib/fly/finish/nature/tree-material.js'), { forestTier } = await import('../../lib/fly/finish/nature/forest-config.js'), { BARE_BOOK, BOOK } = await import('../../lib/fly/finish/nature/tree-bake.js');
  for (const b of [BOOK, BARE_BOOK]) assert.ok(b.frames ** 2 * b.forms.length <= 2048, 'an array texture holds 2048 pictures');
  const tier = forestTier('ultra'), draw = new TreeDraw(createForestUniforms(), true, new Trees({ forms }, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length))); draw.warmed = 9;
  const span = 2048, list = []; for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) list.push((i + 0.5) / 128, (j + 0.5) / 128, FORM.maple, 4, 14, 0);
  const { rows: _rows, ...made } = encodeTrees(new Float32Array(list), 8), tile = () => ({ ...made, ring: 'near', slot: 0, birth: 1, B: 8, span, cx: 0, cz: 0, start: 0, shapedAt: 1, formsIn: [FORM.maple], shape: Float64Array.from({ length: 256 }, (_, i) => [((i >> 2) % 8 - 3.5) * 256, 100, ((i >> 5) - 3.5) * 256, 4][i & 3]) });
  const camera = new PerspectiveCamera(62, 1.78, 1, 1e4); camera.position.set(-900, 400, 0); camera.lookAt(300, 100, 0); camera.updateMatrixWorld();
  const see = (bare) => draw.update({ tiles: new Map([['a', tile()]]) }, { camera, ax: 0, az: 0, eye: camera.position, k: 1, bend: { cx: 0, cz: 0, k: 0 }, tier, weight: 1, now: 1, covered: () => false, nearCell: (t) => t.nearIds, height: () => 100, season: bare, bare: () => bare });
  see(1); const far = draw.far, wood = draw.bare, blocks = new Map(made.blocks.reduce((m, v, i, B) => (i % 2 ? m : [...m, [v * 6, i / 2]]), [])), away = (start) => { const b = blocks.get(start), x = (b % 8 - 3.5) * 256, z = (Math.floor(b / 8) - 3.5) * 256; return Math.max(0, Math.hypot(x + 900, z) - 181); };
  assert.ok(wood._multiDrawCount > 20 && wood._multiDrawCount === far._multiDrawCount, 'a bare wood is drawn as see-through pictures');
  for (let i = 1; i < wood._multiDrawCount; i++) assert.ok(away(wood._multiDrawStarts[i]) <= away(wood._multiDrawStarts[i - 1]) + 2, 'far crowns before near ones');
  assert.ok(draw.bareDepth._multiDrawCount <= wood._multiDrawCount && draw.bareDepth.visible, 'and their depth follows for the near ones');
  see(0); assert.equal(wood._multiDrawCount, 0, 'a wood in leaf has none'); assert.ok(!wood.visible && far._multiDrawCount > 20);
}

// ---- far off a wood is groves of nine, and between houses every tree stands alone, the more and the larger the more trees the land cover sees there
{
  const { STAND } = await import('../../lib/fly/finish/nature/species.js'), WORLD = 2 * Math.PI * 6378137, tileSpan = WORLD / 4096, [x, y] = [1103, 1547], cx = -WORLD / 2 + (x + 0.5) * tileSpan, cz = -WORLD / 2 + (y + 0.5) * tileSpan, k = Math.cosh(cz / 6378137), W = FOREST_CFG.worker;
  // Left a wood, in the middle houses under many trees, on the right a new estate: of ten squares none, five or half a one with a tree in it.
  const cover = Uint8Array.from({ length: 65536 }, (_, i) => { const c = i % 256, q = (Math.imul(i, 2654435761) >>> 0) / 4294967296; return c < 80 ? 10 : q < (c < 170 ? 0.5 : 0.05) ? 10 : 50; });
  const { rows } = plantForest({ vt: { layers: {} }, tileSpan, k, z: 12, x, y, cx, cz, worldCover: cover, options: { wildForest: { ...W, near: undefined, far: undefined, ...W.far, ring: 'far' } } }).wildForest, count = (from, to) => { let groves = 0, alone = 0, area = 0; for (let i = 0; i < rows.length; i += 4) { const u = (rows[i] & 65535) / 256, r = (rows[i + 1] & 255) * 0.12; if (!(rows[i + 1] >>> 8 & 255) || u < from || u >= to) continue; if ((rows[i + 1] >>> 16 & 63) >= STAND) groves++; else { alone++; area += Math.PI * r * r; } } return { groves, alone, share: area / ((to - from) / 256 * (tileSpan / k) ** 2) }; };
  const wood = count(0, 72), old = count(90, 160), young = count(180, 256);
  assert.ok(wood.groves > 5000 && wood.alone < 0.02 * wood.groves, `a wood: ${JSON.stringify(wood)}`); assert.ok(!old.groves && !young.groves, 'no grove buries a street');
  assert.ok(old.share > 0.14 && old.share < 0.4 && young.share > 0.02 && young.share < 0.4 * old.share, `crowns over ${old.share.toFixed(2)} of an old quarter, ${young.share.toFixed(2)} of a new one`);
}

// ---- the year of the land: new green, straw, rice, leaves and snow belong to the ground they lie on. Nobody who flies over a border of the atlas,
// over the equator, over a ridge or into the next day sees all land change in one picture
{
  const { readYear, writeYear, yearAt } = await import('../../lib/fly/finish/nature/year.js'), { rainsAt } = await import('../../lib/fly/finish/nature/season.js'), { EARTH } = await import('../../lib/fly/finish/atlas/earth.js'), { factsOf, placeOf } = await import('../../lib/fly/finish/atlas/index.js');
  const RAD = Math.PI / 180, M = 111200, FAST = 340, HIGH = [0, 900, 2200, 3600, 4600], ms = Date.UTC(2026, 11, 27, 18); let steepest = 0, borders = 0;
  for (const [name, la0, lo0, la1, lo1] of [['Los Angeles, San Bernardino, the desert', 34.05, -118.3, 34.2, -115.8], ['the Rhone at Montelimar', 43.6, 4.7, 45.6, 4.9], ['Florence, Bologna, the plain', 43.5, 11.2, 45.4, 11.1], ['the Serengeti and west', -2.3, 34.8, -2.3, 30.5], ['Kenya to the Nile', -1, 36.5, 5, 33], ['San Francisco and north', 37.7, -122.2, 42.5, -122.8], ['Rome and north', 42, 12.5, 45.3, 11], ['Barcelona to Saragossa', 41.4, 2.1, 41.6, -1.2], ['the Kalahari and south', -24, 24, -28.5, 25.8], ['Quito over the equator', -1.2, -78.4, 1.2, -78], ['Bangkok to Laos', 13.7, 100.5, 18.5, 102.6], ['Hanoi and north', 20.6, 105.8, 23.4, 106.2]]) {
    const wide = Math.cos(la0 * RAD), way = Math.hypot(la1 - la0, (lo1 - lo0) * wide) * M, steps = Math.floor(way / FAST), east = ((lo1 - lo0) * wide * M) / steps, south = (-(la1 - la0) * M) / steps; let was = null, old = null;
    for (let s = 0; s <= steps; s++) {
      const lat = la0 + ((la1 - la0) * s) / steps, lon = lo0 + ((lo1 - lo0) * s) / steps, u = Array(20).fill(0); writeYear(u, lat, lon, ms);
      const { rains, grass } = factsOf(EARTH, placeOf(lat, lon)), raw = rainsAt(rains, ms) + grass; if (s && Math.abs(raw - old) > 0.05) borders++; old = raw;
      const season = HIGH.map((h) => seasonAt(seasonOf(lat, lon, ms), h));
      if (was) {
        for (const x of [-30000, -9000, 0, 9000, 30000]) for (const y of [-30000, 0, 30000]) readYear(u, x - east, y - south).forEach((v, n) => { const d = Math.abs(v - readYear(was.u, x, y)[n]); steepest = Math.max(steepest, d); assert.ok(d < 0.012, `${name}: ${['new green', 'straw', 'rice'][n]} changes by ${d.toFixed(3)} in one second at ${lat.toFixed(2)} ${lon.toFixed(2)}`); });
        season.forEach((now, i) => { for (const k of ['leaf', 'autumn', 'green', 'snow']) assert.ok(Math.abs(now[k] - was.season[i][k]) < 0.012, `${name}: ${k} at ${HIGH[i]} m changes by ${Math.abs(now[k] - was.season[i][k]).toFixed(3)} in one second at ${lat.toFixed(2)}`); });
      }
      was = { u, season };
    }
  }
  assert.ok(borders >= 8, `the flights cross ${borders} borders of the atlas`);
  // From one day to the next, the whole year, at eleven places.
  for (const [lat, lon] of [[40.11, -83.07], [34.05, -118.3], [29.76, -95.4], [46.6, 8.2], [-0.68, -78.44], [-3.07, 37.35], [51.5, -0.1], [21, 105.8], [-33.9, 18.6], [64.1, -21.9], [35.7, 139.7]]) for (let d = 1; d <= 366; d++) {
    const at = [d - 1, d].map((n) => { const t = Date.UTC(2026, 0, 1 + n); return { of: HIGH.map((h) => seasonAt(seasonOf(lat, lon, t), h)), year: yearAt(lat, lon, t) }; });
    at[1].of.forEach((now, i) => { for (const k of ['leaf', 'autumn', 'green', 'snow']) assert.ok(Math.abs(now[k] - at[0].of[i][k]) < 0.12, `${lat} ${lon}: ${k} at ${HIGH[i]} m changes by ${Math.abs(now[k] - at[0].of[i][k]).toFixed(2)} on day ${d}`); });
    at[1].year.forEach((v, n) => assert.ok(Math.abs(v - at[0].year[n]) < 0.03, `${lat} ${lon}: ${v - at[0].year[n]} on day ${d}`));
  }
  // Nothing the ground reads for the whole view is taken from the height under the aircraft: over every ridge the valley beside it went tan.
  const rig = fs.readFileSync(new URL('../../components/fly/finish/nature/SeasonRig.jsx', import.meta.url), 'utf8'); assert.ok(!/\bu\[\d+\] = [^;]*\b(here|ground)\b/.test(rig) && /writeYear\(u, lat, lon, ms\)/.test(rig), 'what the ground reads hangs on the height under the aircraft');
  // The rains of the wet tropics have come in September, and in December they are over.
  for (const [name, lat, lon] of [['Thailand', 15.6, 101], ['Cambodia', 12.6, 104.4], ['Burma', 20, 95.6]]) { const [wet, , rice] = yearAt(lat, lon, Date.UTC(2026, 8, 15)), [dry] = yearAt(lat, lon, Date.UTC(2026, 1, 15)); assert.ok(wet > 0.6 && dry < 0.3 && rice > 0.3, `${name}: new green ${wet.toFixed(2)} in September, ${dry.toFixed(2)} in February, rice ${rice.toFixed(2)}`); }
  // Rice by the month goes over from day to day: round Hanoi the fields stood three times as wide under water from one second of New Year's Eve to the next.
  const eve = (h) => yearAt(20.9, 105.9, Date.UTC(2026, 11, 31, 12 + h))[2]; assert.ok(Math.abs(eve(24) - eve(0)) < 0.03 && eve(0) > 0.2, `rice round Hanoi at New Year: ${eve(0)} to ${eve(24)}`);
  // California is an emerald in winter, down in the valley as on the hills, and the desert behind the mountains is not.
  assert.ok(yearAt(34.05, -118.3, ms)[0] > 0.6 && yearAt(34.5, -115.5, ms)[0] < 0.02 && yearAt(40.11, -83.07, ms).every((v) => v === 0), 'green where it is green');
  console.log(`  the year of the land: at most ${steepest.toFixed(4)} a second over ${borders} borders`);
}

// ---- hoarfrost: a cold clear night leaves it, noon, a warm place, cloud and wind have none
{
  const { frostAt, seasonAt, seasonOf } = await import('../../lib/fly/finish/nature/season.js'), at = (lat, lon, day) => seasonAt(seasonOf(lat, lon, Date.parse(day)), 270).tempC;
  const ohio = at(40.16, -83.08, '2026-12-25T13:00Z');
  assert.ok(frostAt(ohio, 7.4) > 0.8 && frostAt(ohio, 2) > 0.6, 'Powell is white at a Christmas sunrise'); assert.ok(frostAt(ohio, 12) === 0 && frostAt(ohio, 17) === 0, 'and brown at noon and in the evening');
  assert.ok(frostAt(ohio, 7.4, { overcast: 1 }) < 0.25 && frostAt(ohio, 7.4, { windMps: 12 }) === 0 && frostAt(ohio, 7.4, { wet: 1 }) === 0); assert.equal(frostAt(at(-22.9, -43.2, '2026-07-01T10:00Z'), 6.5), 0, 'never in Rio');
}

// ---- the ground's relief finds its place in the terrain program, and the old scans leave it
globalThis.window ??= { location: { search: '' } };
const { natureRelief, natureScans, natureLight } = await import('../../lib/fly/finish/nature/ground-materials.js'), { wildSurfaceLand } = await import('../../lib/fly/wild/terrain-surface.js'), { CINEMATIC_MATERIAL_GLSL } = await import('../../lib/fly/cinematic-materials.js');
const land = natureRelief(wildSurfaceLand(true, true, true));
assert.ok(land.includes('natFlat(') && !natureScans(CINEMATIC_MATERIAL_GLSL + land).includes('uCinematicColor'), 'the relief replaces the scans');
assert.match(natureLight('a #include <lights_fragment_begin> b'), /natDim\(l\)[^]*#include <lights_fragment_begin> b/, 'the lights chunk stays for the cascades of the sun');

// ---- leaves and blades: what the maps of LIGHT and AIRPORTS must be asked
{
  const M = await import('../../lib/fly/finish/nature/tree-material.js'), { Turf } = await import('../../lib/fly/finish/nature/turf.js'), { DataTexture, Vector4, Vector3: V3, PerspectiveCamera } = await import('three');
  const text = (m) => { const s = { uniforms: {}, vertexShader: '#include <common>\n#include <batching_pars_vertex>\n#include <uv_vertex>', fragmentShader: '#include <common>\n#include <lights_physical_pars_fragment>\n#include <map_fragment>\n#include <lights_fragment_end>\n#include <opaque_fragment>' }; m.onBeforeCompile(s); return s; };
  const u = M.createForestUniforms(), leaf = text(M.createImpostorMaterials(u).color);
  assert.ok(leaf.fragmentShader.includes('#define FLY_SUN_THROUGH'), 'what turns its back to the sun is lit through: without it a wood against the sun is black');
  const turf = new Turf(u), blade = text(turf.mesh.material).vertexShader;
  assert.ok(blade.indexOf('uFieldEdge, uv') > 0 && blade.indexOf('uFieldEdge, uv') < blade.indexOf('// x blades, y their height'), 'a blade asks how far the paving is before it grows');
  const camera = new PerspectiveCamera(), at = { camera, eye: new V3(10, 3, -20), agl: 3, ax: 1000, az: 2000, k: 1.3, dt: 1, lines: 900, wind: [3, 0], landAt: () => 1 }, v = (...a) => ({ value: new Vector4(...a) });
  const field = (x0) => ({ data: { x0, z0: 2000, k: 1.3 }, uniforms: { uEdge: { value: new DataTexture() }, uGround: { value: null }, uTone: { value: null }, uBox: v(-500, -500, 1e-3, 1e-3), uBox2: v(1, 1, 1, 1), uField: v(1, 3, 1, 8), uFlood: { value: new V3(1, 1, 1) }, uWeather: v(0, 0, 0.8, 0.2) } });
  const { LAND_UNIFORMS } = await import('../../lib/fly/finish/land/canvas.js'), mix = LAND_UNIFORMS.uLandMix.value.x; LAND_UNIFORMS.uLandMix.value.x = 1;
  turf.update({ ...at, fields: new Map([['FAR', field(90000)], ['HERE', field(1100)]]) }); assert.deepEqual(turf.u.uFieldAt.value.toArray().map((q) => +q.toFixed(4)), [100, 0, 0.7692, 1], 'the airfield round the eye is the one that is asked');
  turf.update({ ...at, fields: new Map([['FAR', field(90000)]]) }); assert.equal(turf.u.uFieldAt.value.w, 0, 'and none where there is none');
  LAND_UNIFORMS.uLandMix.value.x = mix;
}

// ---- two tiles that simplify flat land each for itself meet on one ground (vendor/three-tile VENDOR.md, FL-1)
{
  const { DEM_RIM_RE, exactRim } = await import('../../lib/fly/vendor/three-tile/index.js'), line = fs.readFileSync(new URL('../../lib/fly/vendor/three-tile/index.js', import.meta.url), 'utf8').split('\n').find((l) => l.startsWith(`const fe = '`)), src = Function(`return ${line.slice(line.indexOf(`'`), line.indexOf(`', ee =`) + 1)}`)();
  assert.equal(src.match(new RegExp(DEM_RIM_RE, 'g'))?.length, 1, "the mesher's error has one place in the worker");
  const mesher = (text) => { const name = /function (\w+)\((\w+),\w+(?:,\w+)?\)\{return new \w+\(\2\.width\)/.exec(text)[1], self = {}; Function('self', text.replace('self.onmessage=', `self.mesh=${name};self.onmessage=`))(self); return self.mesh; };
  const N = 257, height = (x, z) => 280 + 1.6 * Math.sin(z * 23) + 1.2 * Math.sin(z * 71 + x * 9) + 2.6 * Math.exp(-((x * 9) ** 2 + ((z - 0.4) * 14) ** 2)), grid = (x0) => ({ width: N, height: N, dem: Float32Array.from({ length: N * N }, (_, i) => height(x0 + (i % N) / (N - 1), Math.floor(i / N) / (N - 1))) });
  const rim = (g, side) => { const p = g.attributes.position.value, at = []; for (let i = 0; i < p.length; i += 3) if (p[i] === side) at.push([0.5 - p[i + 1], p[i + 2]]); at.sort((a, b) => a[0] - b[0]); return (z) => { let i = 0; while (i < at.length - 2 && at[i + 1][0] < z) i++; const [a, b] = [at[i], at[i + 1]]; return a[1] + (b[1] - a[1]) * (z - a[0]) / (b[0] - a[0]); }; };
  const step = (mesh) => { const west = mesh(grid(-1), 15, { 15: 4 }), east = mesh(grid(0), 16, { 16: 2 }), w = rim(west, 0.5), e = rim(east, -0.5); let most = 0; for (let i = 0; i <= 400; i++) most = Math.max(most, Math.abs(w(i / 400) - e(i / 400))); return [most, (west.indices.length + east.indices.length) / 3]; };
  const [before] = step(mesher(src)), [after, triangles] = step(mesher(exactRim(src, 8)));
  assert.ok(before > 1.5 && after < 0.8 && triangles < 4000, `a step of ${before.toFixed(2)} m between two tiles, now ${after.toFixed(2)} m, with ${triangles} triangles`);
}

// ---- the falls: lip above foot, a run of a few hundred metres
const { FALLS } = await import('../../lib/fly/finish/nature/falls-table.js'), { buildFalls, placeFall } = await import('../../lib/fly/finish/nature/falls.js');
for (const row of FALLS) { const f = placeFall(row), run = Math.hypot(f.fx - f.x, f.fz - f.z) / f.k; assert.ok(run > 15 && run < 700, `${f.name}: ${run.toFixed(0)} m from lip to foot`); }
const one = placeFall(FALLS[0]), g = buildFalls([{ f: one, ground: Float32Array.from({ length: 48 }, (_, i) => 2000 - 446 * Math.min(1, Math.max(0, (i - 4) / 36))) }], one.x, one.z), pos = g.attributes.position.array;
assert.ok(pos.every(Number.isFinite)); let top = -Infinity, low = Infinity; for (let i = 1; i < 41 * 5 * 3; i += 3) { top = Math.max(top, pos[i]); low = Math.min(low, pos[i]); }
assert.ok(top - low > 420 && top - low < 460, `the ribbon is as high as the rock (${(top - low).toFixed(0)} m)`);
console.log('nature: season, the year of the land, photo pages, trees, planting, bare woods, frost, relief and falls hold');
