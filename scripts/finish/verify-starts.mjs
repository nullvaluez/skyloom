/** Whoever gets the new game gets the ground it stands on. On 29 December a computer with nothing saved, whose start had been measured Medium, had the new game without its forest layer:
 *  no height maps, so no house, no hall, no far town, and the old cut-out trees. One page load a case, through the game's own code: what is saved, the card's name, the start's speed test, touch.
 *    node scripts/finish/verify-starts.mjs */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';

const CARDS = { rtx: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 5080 Direct3D11 vs_5_0 ps_5_0, D3D11)', iris: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', entry: 'ANGLE (NVIDIA, NVIDIA GeForce GT 1030 Direct3D11 vs_5_0 ps_5_0, D3D11)', none: '', software: 'Google SwiftShader' };

if (process.argv[2] === '--page') { // one page load
  const { saved = null, card = 'rtx', grade = null, touch = false, flags = '', pick = [] } = JSON.parse(process.argv[3]), store = new Map(saved ? [['fly-quality-tier', saved]] : []);
  globalThis.window = { location: { search: flags ? `?flags=${flags}` : '', hash: '' }, matchMedia: () => ({ matches: touch }), screen: { width: 1920, height: 1080 }, innerWidth: 1920, innerHeight: 1080, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }, ...(touch && { ontouchstart: null }) };
  register('../_node-resolve.mjs', import.meta.url);
  const device = await import('../../lib/fly/device-class.js'), bench = await import('../../lib/fly/gpu-benchmark.js'), settings = await import('../../lib/fly/fly-settings.js'), { useFlyStore } = await import('../../stores/fly-store.js');
  device.primeGpuInfo({ vendor: 'test', renderer: CARDS[card] }); bench.resetBenchmark(grade && { v: 1, grade, fillMpixPerMs: 1, cloudMs: 1 });
  settings.resolveInitialSettings();
  const line = await import('../../lib/fly/finish-line.js'), world = await import('../../lib/fly/world-pass.js'), { wildForestActive } = await import('../../lib/fly/wild/forest-config.js'), { horizonFillOn } = await import('../../lib/fly/horizon-fill.js'), { qualityPreset: preset } = useFlyStore.getState();
  const out = { preset, homes: line.FINISH_HOMES_ON, nature: line.FINISH_NATURE_ON, city: line.FINISH_CITY_ON, world: world.worldPassTierAllowed(), forest: wildForestActive(), fill: horizonFillOn(), key: world.worldPassKey(), note: world.worldPassPresetNeedsReload(preset), notes: {} };
  for (const p of pick) { useFlyStore.getState().setQualityPreset(p); settings.saveQualityTier(p); out.notes[p] = world.worldPassPresetNeedsReload(p); }
  console.log(JSON.stringify(out)); process.exit(0);
}

const page = (c) => new Promise((done, fail) => execFile(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url), '--page', JSON.stringify(c)], (e, out, err) => (e ? fail(new Error(`${JSON.stringify(c)}: ${err || e.message}`)) : done({ ...c, ...JSON.parse(out.trim().split('\n').at(-1)) }))));
const all = async (cases) => { const out = [], left = cases.map((c, i) => [c, i]); await Promise.all(Array.from({ length: 6 }, async () => { while (left.length) { const [c, i] = left.shift(); out[i] = await page(c); } })); return out; };
let bad = 0; const check = (name, test) => { try { test(); console.log(`PASS  ${name}`); } catch (e) { bad++; console.log(`FAIL  ${name}: ${e.message.split('\n')[0]}`); } };
const say = (r) => `${r.saved ?? 'nothing saved'}, ${r.card ?? 'rtx'}, measured ${r.grade ?? 'nothing'}, starts at ${r.preset}`, whole = (r) => r.homes && r.nature && r.city && r.world && r.forest && r.fill, grades = [null, 'low', 'medium', 'high'];

const fresh = await all(Object.keys(CARDS).flatMap((card) => grades.map((grade) => ({ card, grade }))));
check('the starts of the table reach from Low to Ultra', () => assert.deepEqual([...new Set(fresh.map((r) => r.preset))].sort(), ['high', 'low', 'medium', 'ultra']));
check('a desktop with nothing saved has the new game and the ground it stands on, whatever its start is measured at', () => { const lost = fresh.filter((r) => !whole(r)); assert.equal(lost.length, 0, `${lost.length} of ${fresh.length} without it, as ${lost.length ? say(lost[0]) : ''}`); });
check('nobody reads about a next load who has picked nothing', () => { const told = fresh.filter((r) => r.note); assert.equal(told.length, 0, told.length ? say(told[0]) : ''); });

const saved = await all(['low', 'medium', 'high', 'ultra'].map((s) => ({ saved: s, card: 'iris', grade: 'medium' }))), touch = await all(grades.map((grade) => ({ card: 'none', grade, touch: true })));
check('saved High and Ultra have all of it', () => assert.ok(saved.slice(2).every(whole)));
for (const [name, rows] of [['saved Low and Medium', saved.slice(0, 2)], ['touch devices', touch]]) check(`${name} play the game before it, whole as well`, () => { for (const r of rows) assert.deepEqual([r.homes, r.nature, r.city, r.world, r.forest, r.fill, r.key], [false, false, false, false, false, false, 'wp1-0'], say(r)); });

const AREAS = '-FINISH_HOMES,-FINISH_NATURE,-FINISH_CITY,-FINISH_LAND', [off, offUltra, onUltra, before, picks] = await all([{ card: 'iris', grade: 'medium', flags: '-FINISH_WHOLE' }, { grade: 'high', flags: '-FINISH_WHOLE' }, { grade: 'high' }, { card: 'iris', grade: 'medium', flags: AREAS }, { card: 'iris', grade: 'medium', pick: ['high', 'ultra', 'low', 'medium'] }]);
check('without FINISH_WHOLE it is the game before the cure', () => assert.deepEqual([off.preset, off.homes, off.world, off.forest, off.key], ['medium', true, false, false, 'wp1-0']));
check('at Ultra the cure changes nothing', () => assert.deepEqual([onUltra.preset, onUltra.key], ['ultra', offUltra.key]));
check('without the areas that need it a Medium start has the older world', () => assert.deepEqual([before.preset, before.world, before.key], ['medium', false, 'wp1-0']));
check('from a Medium start: picking High keeps this world, Ultra reaches farther, Low and Medium are the game before it', () => assert.deepEqual(picks.notes, { high: false, ultra: true, low: true, medium: true }));
process.exitCode = bad ? 1 : 0;
