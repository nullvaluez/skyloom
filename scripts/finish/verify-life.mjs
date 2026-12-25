/** LIFE: every kind has its model and its place, nothing lives where or when it does not belong, a year long. Node only. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
globalThis.window = { __flyVisualsOverride: 'enhanced' };
register('../_node-resolve.mjs', pathToFileURL(import.meta.filename));
const { KINDS, belongs, belongsNow } = await import('../../lib/fly/finish/life/kinds.js'), { LIFE } = await import('../../lib/fly/finish/atlas/life.js'), { factsOf, placeOf } = await import('../../lib/fly/finish/atlas/index.js');
const { BALLOONS, balloonsAt } = await import('../../lib/fly/finish/life/sites.js'), { Director } = await import('../../lib/fly/finish/life/director.js'), { MODE } = await import('../../lib/fly/finish/life/modes.js'), { ROOM } = await import('../../lib/fly/finish/life/stands.js'), { PUFFS } = await import('../../lib/fly/finish/life/model.js'), { GROUPS, LINES, ACROSS, WORDS } = await import('../../lib/fly/finish/life/table.js'), { computeSun } = await import('../../lib/fly/sun-model.js');

// Every name in the atlas is a kind, every kind has a model whose film holds its clips.
const head = (name) => { const b = readFileSync(`public/finish/life/${name}.bin`), n = b.readUInt32LE(0); return JSON.parse(b.subarray(4, 4 + n)); };
for (const [place, facts] of Object.entries(LIFE)) for (const [column, names] of Object.entries(facts)) for (const name of names) assert.ok(KINDS[name], `${place}.${column}: ${name} is no kind`);
for (const [name, k] of Object.entries(KINDS)) { if (PUFFS.has(k.model)) continue; /* squares, no model */ assert.ok(existsSync(`public/finish/life/${k.model}.bin`), `${name}: no model`); const h = head(k.model); for (const clip of [k.clips[0], k.clips[2]]) assert.ok(h.clips[clip], `${name}: no clip ${clip}`); assert.ok(h.verts < 65536 && h.levels.length >= 3, name); }
const files = readdirSync('public/finish/life').filter((f) => f.endsWith('.bin')), bytes = files.reduce((n, f) => n + statSync(`public/finish/life/${f}`).size, 0);
assert.ok(files.length >= 24, `${files.length} models`); assert.ok(bytes < 6e6, `${bytes} bytes`);

// Who lives where.
const who = (lat, lon, month) => new Set(Object.values(factsOf(LIFE, placeOf(lat, lon))).flat().filter((n) => belongs(KINDS[n], { lat, lon, month })));
const has = (lat, lon, month, yes, no) => { const w = who(lat, lon, month); for (const n of yes) assert.ok(w.has(n), `${n} is missing at ${lat} ${lon} in month ${month}: ${[...w]}`); for (const n of no) assert.ok(!w.has(n), `${n} at ${lat} ${lon} in month ${month}`); };
for (let m = 1; m <= 12; m++) {
  has(-2.4, 34.9, m, ['elephant', 'giraffe', 'zebra', 'wildebeest'], ['kangaroo', 'bison', 'camel', 'reindeer', 'goose']); has(40.1, -83.1, m, ['hawk', 'gull', 'lightplane'], ['elephant', 'camel', 'kangaroo', 'reindeer', 'sheep']);
  has(52.5, -1.5, m, ['sheep', 'narrowboat'], ['camel', 'kangaroo', 'longtail', 'felucca']); has(25.7, 32.6, m, ['camel', 'felucca'], ['dhow', 'sheep', 'kangaroo', 'goose']); has(-25, 133, m, ['kangaroo'], ['camel', 'elephant', 'bison']); has(69, 25, m, ['reindeer'], ['camel', 'buffalo']); has(30.5, 90, m, ['yak'], ['camel', 'kangaroo']); has(20.8, -156.6, m, ['outrigger'], ['longtail', 'goose']);
}
has(20.8, -156.6, 1, ['whale'], []); has(20.8, -156.6, 8, [], ['whale']); has(40.1, -83.1, 12, ['goose'], []); has(40.1, -83.1, 7, [], ['goose']);
const calm = { sun: 30, wind: 3, temp: 10, wet: false }; assert.ok(belongsNow(KINDS.hawk, calm)); assert.ok(!belongsNow(KINDS.hawk, { ...calm, sun: -5 })); assert.ok(!belongsNow(KINDS.hawk, { ...calm, wet: true })); assert.ok(!belongsNow(KINDS.lightplane, { ...calm, wind: 18 })); assert.ok(belongsNow(KINDS.groomer, { ...calm, sun: -20 }) && !belongsNow(KINDS.groomer, calm));

// Balloons: over a year of quarter hours they rise at every place in the two hours after sunrise and at no other time but some evenings; never in wind or rain.
for (const [name, [lat, lon, , , , months, evening]] of Object.entries(BALLOONS)) {
  let up = 0; for (let d = 3; d < 365; d += 15) for (let q = 0; q < 96; q++) {
    const at = Date.UTC(2026, 0, d) + q * 900000, sun = (Math.asin(computeSun(lon, lat, at).sinEl) * 180) / Math.PI, when = new Date(at), month = when.getUTCMonth() + 1, solar = (when.getUTCHours() + when.getUTCMinutes() / 60 + lon / 15 + 24) % 24, c = { sun, rises: solar < 12, month, day: when.getUTCDate(), wind: 2, wet: false }, n = balloonsAt(name, c);
    if (n) { up++; assert.ok(sun > -2 && sun < 21 && (solar < 12 || evening) && (!months || months.includes(month)), `${name} at ${when.toISOString()}`); } assert.equal(balloonsAt(name, { ...c, wind: 9 }) + balloonsAt(name, { ...c, wet: true }), 0);
  }
  assert.ok(up > 0, `${name} never rises`);
}
assert.equal(balloonsAt('albuquerque', { sun: 5, rises: true, month: 10, day: 4, wind: 2, wet: false }), 400);

// The director flown over grass and over water: groups stand on the right ground, seats never overlap, what is left behind frees them.
const fly = (lat, lon, land, elev, month, run = 900) => {
  const table = { seats: { image: { data: new Float32Array(ACROSS * LINES * 4).fill(-1) } }, groups: { image: { data: new Float32Array(GROUPS * WORDS * 4) } }, ways: { image: { data: new Float32Array(32768) } } }, d = new Director(table), k = 1 / Math.cos((lat * Math.PI) / 180), kinds = {}, R = 6378137; let most = 0, spent = 0, worst = 0; const x0 = (lon * Math.PI * R) / 180, z0 = -Math.asinh(Math.tan((lat * Math.PI) / 180)) * R;
  for (let i = 0; i < run; i++) {
    const t = i / 15, t0 = performance.now(); d.update({ x: x0 + t * 190 * k, z: z0, y: 500, k, t, lat, lon, month, day: 5, rises: true, high: 100, vis: 20000, windYaw: 1, now: { sun: 20, wind: 3, temp: 15, wet: false }, landAt: () => land, groundAt: () => elev, curtain: i < 5 }); if (i % 8 === 0) d.retry(); const ms = performance.now() - t0; spent += ms; if (i > 60) worst = Math.max(worst, ms);
    let seats = 0; const taken = new Set(); for (const g of d.groups) if (g) { kinds[g.row.kind] = (kinds[g.row.kind] ?? 0) + 1; seats += g.n; for (let q = 0; q < g.n; q++) { assert.ok(!taken.has(g.first + q)); taken.add(g.first + q); } } most = Math.max(most, seats);
  }
  return { kinds, most, ms: spent / run, worst };
};
const ohio = fly(40.1, -83.1, 1, 280, 12), sea = fly(20.8, -156.6, 8, 0, 1), mara = fly(-2.4, 34.9, 1, 1500, 7);
assert.ok(ohio.kinds.hawk && ohio.kinds.goose && !ohio.kinds.gull && !ohio.kinds.sheep, JSON.stringify(ohio.kinds)); assert.ok(sea.kinds.whale && sea.kinds.outrigger && sea.kinds.gull && !sea.kinds.horse, JSON.stringify(sea.kinds)); assert.ok(mara.kinds.zebra && mara.kinds.wildebeest, JSON.stringify(mara.kinds));
assert.ok(ohio.ms < 0.12, `${ohio.ms} ms a frame`);
assert.equal(new Set(Object.values(MODE)).size, Object.keys(MODE).length);
// The rocks of a list: every model is there, and all of them find room in the table of ways.
for (const f of readdirSync('public/finish/life').filter((n) => n.startsWith('stands-'))) { const { models, items } = JSON.parse(readFileSync(`public/finish/life/${f}`, 'utf8')); assert.ok(items.length % 8 === 0 && items.length / 4 <= ROOM, `${f}: ${items.length / 8} stand`); for (const m of models) assert.ok(existsSync(`public/finish/life/${m}.bin`) && KINDS[m], `${f}: ${m}`); }
console.log(`life: ${files.length} models, ${(bytes / 1e6).toFixed(1)} MB, ${Object.keys(KINDS).length} kinds hold; Ohio ${ohio.ms.toFixed(3)} ms a frame, Maui ${sea.ms.toFixed(3)}, Serengeti ${mara.ms.toFixed(3)} (${mara.most} animals)`);
