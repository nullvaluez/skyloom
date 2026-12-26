/** Ruins are ruins (lib/fly/finish/homes/ruins, atlas/ruins.js): which outlines are taken out of the map's buildings, and that their stones are sound. No network: a tile made up here, and pieces of five real ones (fixtures/ruins-real.json.gz: the map of OpenStreetMap's contributors). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
const { findRuins, settleRuins } = await import('../../lib/fly/finish/homes/ruins/find.js'), { buildRuins } = await import('../../lib/fly/finish/homes/ruins/build.js'), { RUINS } = await import('../../lib/fly/finish/atlas/ruins.js'), { MANNERS } = await import('../../lib/fly/finish/homes/ruins/forms.js'), { TowerStore } = await import('../../lib/fly/finish/homes/towers/store.js');

const at = (lat, lon) => { const n = 2 ** 14, s = Math.sin((lat * Math.PI) / 180); return [Math.floor(((lon + 180) / 360) * n), Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n)]; };
const box = (x, y, w, d) => [[{ x, y }, { x: x + w, y }, { x: x + w, y: y + d }, { x, y: y + d }, { x, y }]];
const layer = (list) => ({ extent: 4096, length: list.length, feature: (i) => { const [type, properties, rings] = list[i]; return { type, properties, extent: 4096, loadGeometry: () => rings.map((r) => r.map((p) => ({ ...p }))) }; } });
/** A tile with a row of houses at the top and outlines of ruins below, some as large as a palace. */
function tile({ numbers = 0, shops = 0, streets = 0, historic = true, marks = [] } = {}) {
  const houses = Array.from({ length: 30 }, (_, i) => [3, { render_height: 6 }, box(100 + i * 60, 200, 30, 24)]), stones = Array.from({ length: 24 }, (_, i) => [3, { render_height: 5 }, box(600 + (i % 6) * 220, 1500 + Math.floor(i / 6) * 220, 20 + i * 5, 14 + i * 4)]);
  const roads = Array.from({ length: streets }, (_, i) => [2, { class: 'minor' }, [[{ x: 500, y: 1450 + i * 60 }, { x: 2300, y: 1450 + i * 60 }]]]);
  return { layers: {
    building: layer([...houses, ...stones]), park: layer(historic ? [[3, { class: 'historic' }, box(500, 1400, 1800, 1200)]] : []), transportation: layer([[2, { class: 'path', subclass: 'pedestrian' }, [[{ x: 500, y: 2000 }, { x: 2300, y: 2010 }]]], ...roads]),
    housenumber: layer(Array.from({ length: numbers }, (_, i) => [1, {}, [[{ x: 610 + (i % 6) * 220, y: 1505 + Math.floor(i / 6) * 220 }]]])),
    poi: layer([...Array.from({ length: shops }, (_, i) => [1, { class: 'shop', subclass: 'gift' }, [[{ x: 700 + i * 40, y: 1600 + i * 30 }]]]), ...marks.map(([x, y]) => [1, { class: 'castle', subclass: 'ruins', name: 'Temple' }, [[{ x, y }]]])]),
  } };
}
const [mx, my] = at(20.3, -99.9); // the Mexican highland, far from every great field

{ const vt = tile(), found = findRuins(vt, mx, my); assert.equal(found.list.length, 24, 'every outline on quiet historic ground is a ruin'); assert.equal(found.layer.length, 30, 'the houses stay'); assert.equal(found.list[0].facts.manner, 'talud'); }
assert.equal(findRuins(tile({ historic: false }), mx, my), null, 'no field, no mark: not looked at');
{ const f = findRuins(tile({ numbers: 24 }), mx, my); assert.ok(!f || f.list.length === 0, 'where houses have numbers people live'); }
{ const f = findRuins(tile({ shops: 9 }), mx, my); assert.ok(!f || f.list.every((q) => !q.name), 'shops: a living quarter'); }
{ const f = findRuins(tile({ historic: false, marks: [[612, 1508]] }), mx, my); assert.equal(f.list.length, 1); assert.equal(f.list[0].name, 'Temple'); assert.equal(f.layer.length, 53, 'only the marked one is taken'); }
{ const vt = settleRuins(tile(), mx, my); assert.equal(vt.layers.building.length, 30); assert.equal(vt.layers.ruins.length, 25, 'the field and its stones as land'); assert.ok(vt.layers.ruins.feature(1).loadGeometry()[0].length > 3); }

// The stones of every manner: finite, wound, within a man's reach of their outline, and not too many.
for (const manner of Object.keys(MANNERS)) {
  const vt = tile({ marks: [[612, 1508]] }); vt.ruins = findRuins(vt, mx, my); for (const q of vt.ruins.list) q.facts = { ...q.facts, manner };
  const made = buildRuins(vt, mx, my, [0, 0], () => [150, 130, 100]); assert.ok(made?.n > 200, `${manner}: nothing built`); assert.ok(!made.failed, `${manner}: ${made.failed?.[0]}`);
  const F = new Float32Array(made.bytes.buffer), S = new Int16Array(made.bytes.buffer); let high = 0; for (let i = 0; i < made.n; i++) { for (let k = 0; k < 4; k++) assert.ok(Number.isFinite(F[i * 12 + k]), `${manner}: a number is missing`); high = Math.max(high, Math.abs(S[i * 24 + 9])); }
  assert.ok(high < 32767, `${manner}: taller than its numbers`); assert.ok(made.n < 60000, `${manner}: ${made.n} corners`); for (const i of [...made.mass, ...made.fine]) assert.ok(i < made.n);
}
for (const facts of Object.values(RUINS)) if (facts.manner) assert.ok(MANNERS[facts.manner], `no such manner: ${facts.manner}`);

// Real tiles, one for each mistake that was made on them.
const real = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/ruins-real.json.gz', import.meta.url)))), open = ({ x, y, layers }) => ({ x, y, vt: { layers: Object.fromEntries(Object.entries(layers).map(([name, { extent, rows }]) => [name, { ...layer(rows.map(([type, p, g]) => [type, p, g.map((r) => { let X = 0, Y = 0; const out = []; for (let i = 0; i < r.length; i += 2) out.push({ x: (X += r[i]), y: (Y += r[i + 1]) }); return out; })])), extent }])) } });
const size = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j].x * r[i].y - r[i].x * r[j].y; return Math.abs(a) / 2; }, metre = (y) => (40075016.7 / 2 ** 14 / 4096) * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** 14))));
{ // Of the Forum Romanum 1,380 outlines lie in one tile: none is left out, and the horizon builds no houses among them.
  const { x, y, vt } = open(real.rome); settleRuins(vt, x, y); const made = buildRuins(vt, x, y, [0, 0]); assert.ok(vt.ruins.list.length > 1300, `${vt.ruins.list.length} ruins`); assert.equal(made.left, 0, 'some were left out'); assert.ok(made.n < 170000);
  const { standInCells } = await import('../../lib/fly/toy-world/worker/sat-skyline-stand-ins.js'), cells = standInCells({ vt }); for (const q of vt.ruins.list) if (q.x >= 0 && q.y >= 0 && q.x < 4096 && q.y < 4096) assert.equal(cells[Math.floor(q.y / 256) * 16 + Math.floor(q.x / 256)], 255, 'a house of the horizon among the ruins');
}
{ // The outer gallery of Angkor Wat: thin walls round a court of twenty thousand square metres are no hill, and one can fly over the court.
  const { x, y, vt } = open(real.angkor); settleRuins(vt, x, y); const m = metre(y), gallery = vt.ruins.list.filter((q) => q.rings.length > 1 && size(q.rings[0]) * m * m > 8000); assert.ok(gallery.length, 'no gallery on the map');
  const made = buildRuins(vt, x, y, [0, 0]); assert.ok(made.list.some((q) => q.hollow && q.r > 60), 'the gallery is missing'); const store = new TowerStore(), base = store.at(0, 0).join(); store.setTile(x, y, made, base, 'ruins'); assert.ok([...store.tiles.values()][0].list.every((q) => !q.hollow), 'solid air in its court');
}
{ // Angkor Wat: its libraries and shrines are Khmer stone and carry no tower of another land; the gallery round its court is eight metres high on every side, whatever hill the heights make of the temple in its middle.
  const { x, y, vt } = open(real.angkor); settleRuins(vt, x, y); const { takenTowers } = await import('../../lib/fly/finish/homes/towers/which.js'); assert.ok(takenTowers(vt, x, y).list.every((t) => t.form === 'wat'), 'a temple of India stands in Cambodia');
  const m = metre(y), only = vt.ruins.list.filter((q) => q.rings.length > 1 && size(q.rings[0]) * m * m > 8000); vt.ruins.list = only; const made = buildRuins(vt, x, y, [0, 0]), F = new Float32Array(made.bytes.buffer), S = new Int16Array(made.bytes.buffer); for (let i = 0; i < made.n; i++) { assert.ok(F[i * 12 + 3] < 0, 'a corner of the gallery does not follow the land'); assert.ok(S[i * 24 + 9] / 50 < 9.5, `${S[i * 24 + 9] / 50} m high`); }
}
{ // The Forum and the Palatine: a small field drawn tightly round one ruin makes no town of it (the Basilica of Maxentius stood there as flats), and what is used today and has no height on the map is low.
  const { x, y, vt } = open(real.rome); settleRuins(vt, x, y); const { amongRuins } = await import('../../lib/fly/finish/homes/ruins/find.js'), m = metre(y), left = vt.layers.building; assert.ok(vt.ruins.list.some((q) => q.area > 2000 && q.area < 2300), 'the basilica is no ruin');
  const { takenTowers } = await import('../../lib/fly/finish/homes/towers/which.js'), churches = takenTowers(vt, x, y).list; for (let i = 0; i < left.length; i++) { const f = left.feature(i), p = f.properties; if (p.render_height !== 5 || p.height != null || p.hide_3d) continue; for (const r of f.loadGeometry()) { const cx = r.reduce((s, q) => s + q.x, 0) / r.length, cy = r.reduce((s, q) => s + q.y, 0) / r.length; if (size(r) * m * m > 200 && vt.ruins.fields.some((q) => q.n > 40) && amongRuins(vt, cx, cy)) assert.ok(churches.some((t) => Math.hypot(t.x - cx, t.y - cy) * m < 30), `flats of an unknown height among the ruins at ${Math.round(cx)}, ${Math.round(cy)}`); } }
}
{ // No old quarter grows where ruins lie: between the trails of Giza's plateau stood a village.
  const { findQuarter, packQuarter } = await import('../../lib/fly/finish/homes/quarter/pack.js'), lanes = Array.from({ length: 24 }, (_, i) => [2, { class: 'path', subclass: 'footway' }, [[{ x: 1000, y: 1000 + i * 40 }, { x: 2000, y: 1000 + i * 40 }]]]), of = (ruins) => { const vt = { layers: { transportation: layer(lanes), ...(ruins ? { ruins: layer([[3, { class: 'field' }, box(900, 900, 1300, 1300)]]) } : {}) } }, m = 0.5, side = 2048, q = findQuarter(vt, m, side, 100); return q ? packQuarter({ vt, m, side, lanes: q.lanes, zone: q.zone }).length : 0; }; assert.ok(of(false) > 20, `${of(false)} lots without ruins`); assert.equal(of(true), 0, 'houses among ruins');
}
{ // The Roman temple in the cellar of a bank in London: its point makes no ruin of the bank.
  const { x, y, vt } = open(real.london), found = findRuins(vt, x, y), m = metre(y); assert.ok(!found || found.list.every((q) => q.high <= 25 && q.area < 5000), 'an office of 35 m became a ruin'); const stay = found ? found.layer : vt.layers.building; let most = 0; for (let i = 0; i < stay.length; i++) most = Math.max(most, size(stay.feature(i).loadGeometry()[0]) * m * m); assert.ok(most > 7000, 'the office is gone');
}
{ // Minarets and great domes that the map draws from the ground up (Lahore, Isfahan) are no tombs of eleven metres.
  const { mosquesOf, tomb } = await import('../../lib/fly/finish/city/blocks/tomb.js'), none = { put: () => 0, body() {}, deck() {} }; let asked = 0;
  for (const name of ['lahore', 'isfahan']) { const { y, vt } = open(real[name]), m = metre(y), mosques = mosquesOf(vt.layers.poi); assert.ok(mosques.length, name); for (let i = 0; i < vt.layers.building.length; i++) { const f = vt.layers.building.feature(i), H = f.properties.render_height ?? 0; for (const r of f.loadGeometry()) if (H > 14 && r.length > 6) { asked++; assert.equal(tomb({ mosques, m, mesh: { idx: [] } }, { rings: [r.slice(0, -1)], axis: 0, H, area: size(r) * m * m, tint: [0.5, 0.5, 0.5], base: 0, kind: 0, raised: false }, none), false, `${name}: ${H} m cut down`); } } }
  assert.ok(asked > 3, `${asked} towers asked`); const ring = Array.from({ length: 12 }, (_, i) => ({ x: 100 + 5 * Math.cos(i * 0.5236), y: 100 + 5 * Math.sin(i * 0.5236) })); assert.equal(tomb({ mosques: [{ x: 110, y: 100 }], m: 1, mesh: { idx: [] } }, { rings: [ring], axis: 0, H: 9, area: 75, tint: [0.5, 0.5, 0.5], base: 0, kind: 0, raised: false }, none), true, 'a small round house beside a mosque is one');
}
{ // A ruin across the edge of a tile: each tile builds its piece.
  const over = (x) => { const vt = { layers: { building: layer([[3, { render_height: 5 }, box(x, 1500, 90, 60)]]), park: layer([[3, { class: 'historic' }, box(x - 60, 1400, 260, 300)]]) } }; settleRuins(vt, mx, my); return buildRuins(vt, mx, my, [0, 0]); }; assert.ok(over(4050)?.n > 0, 'its west side'); assert.ok(over(4050 - 4096)?.n > 0, 'its east side');
}

// Stones and towers of a tile stand side by side in the store, and go together.
{ const store = new TowerStore(), base = store.at(0, 0).join(), made = { n: 4, list: [{ x: 0, z: 0, h: 12, r: 3 }, { x: 5, z: 0, h: 2, r: 3 }], mass: new Uint32Array(6), fine: new Uint32Array(0), bytes: new Uint8Array(4 * 48) }; store.setTile(1, 2, made, base); store.setTile(1, 2, made, base, 'ruins'); assert.equal(store.tiles.size, 2); assert.equal(store.tiles.get('1/2/ruins').list.length, 1, 'nobody runs into a wall of two metres'); store.setTile(1, 2, null, base); assert.equal(store.tiles.size, 1); store.forget(1, 2); assert.equal(store.tiles.size, 0); }
console.log(`PASS  ruins: taken off quiet ground only; ${Object.keys(MANNERS).length} manners laid in sound stones`);
