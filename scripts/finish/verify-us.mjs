/**
 * FINISH_US: off, the hangar, the towers and the map are what they were before it; on, its paints, towers and landmarks are there; `open`
 * hands out what medals win. A switch is read once a page, so each arm is a process of its own. No GPU.
 *   node verify-us.mjs            node verify-us.mjs --sum [TREE]: the number of the towers in a tree, to freeze it
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { register } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const TOWERS_BEFORE = 'e9ea8bf67a681ebe'; // measured with --sum in the tree before FINISH_US
const [mode, tree] = process.argv.slice(2), root = path.resolve(tree ?? path.resolve(import.meta.dirname, '..', '..'));
const at = (file) => import(pathToFileURL(path.join(root, 'lib/fly', file)).href);
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `: ${detail}`}`); };
/** What the map's towers are made of and how they end, by a number: 400 buildings of each tag and height, every family at 60 seeds. */
async function towersSum() {
  const { characterOf } = await at('finish/city/character.js'), { FAMILIES, FORMS, crownOf } = await at('finish/city/families.js'), sum = createHash('sha256');
  for (const tag of [null, '#5a81a0', '#90b993', '#745e20', '#d9dcdc', '#1b1c1e']) for (const hM of [20, 50, 70, 100, 160, 300]) for (const region of ['manhattan', 'london', 'temperate'])
    for (let i = 0; i < 400; i++) { const c = characterOf({ tag, hM, areaM2: 900 + 7 * i, kind: 2 + (i % 4), wall: [0.4, 0.3, 0.2], region, id: i * 7919 + 3, cell: i >> 2, quarter: i >> 5 }); sum.update(`${c.family} ${c.seed} ${c.rgb.map((v) => v.toFixed(6)).join()};`); }
  for (let family = 0; family < FAMILIES.length; family++) if (FORMS[FAMILIES[family].name]) for (const hM of [30, 60, 90, 160, 300]) for (let seed = 0; seed < 60; seed++) sum.update(JSON.stringify(crownOf(family, seed, hM, 12 + (seed % 5) * 8)));
  return sum.digest('hex').slice(0, 16);
}
const WORDS = { off: { enabled: false }, on: { enabled: true, open: false }, open: { enabled: true, open: true } };

if (mode === '--sum' || WORDS[mode]) {
  register('../_node-resolve.mjs', import.meta.url);
  const kept = new Map(), on = WORDS[mode]?.enabled === true;
  globalThis.window = { __flyFinishUsOverride: WORDS[mode] ?? {}, location: { search: '' }, localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) } };
  if (mode === '--sum') { console.log(await towersSum()); process.exit(0); }
  const { PRESET_LIVERIES, presetLivery, validLiveryChoice } = await at('aircraft-liveries.mjs'), { US_PAINTS } = await at('finish/aircraft/us-paints.js'), { PAINTS, patternsOf, wearsPlain } = await at('finish/aircraft/paints.js');
  const { emptyProgress, validateProgress } = await at('adventure-controller.mjs'), { LIVERIES } = await at('adventures.mjs'), { paintLeft } = await at('finish/game/rewards.js'), { cityRequest } = await at('finish/city/request.js');
  const { REPLACED, REPLACED_US, landmarkTakes, withUS } = await at('finish/landmarks/outlines.js');
  const hulls = Object.keys(PRESET_LIVERIES), rows = hulls.flatMap((id) => (US_PAINTS[id] ?? []).map((r) => [id, r])), won = Object.entries(PAINTS).flatMap(([id, list]) => list.map((r) => [id, r]));
  check(`${rows.length} paints of ${hulls.length} aircraft ${on ? 'hang' : 'do not hang'} in the hangar`, rows.length > 60 && rows.every(([id, r]) => !!presetLivery(id, r.id) === on && PRESET_LIVERIES[id].includes(r) === on), rows.filter(([id, r]) => !!presetLivery(id, r.id) !== on).map(([id, r]) => `${id}/${r.id}`).join());
  const saved = validateProgress({ ...emptyProgress(), liveries: Object.fromEntries(rows.map(([id, r]) => [id, r.id])) }).liveries;
  check('a saved one is kept, whichever way the switch stands', rows.every(([id, r]) => validLiveryChoice(id, r.id)) && Object.keys(saved).length === hulls.length, JSON.stringify(saved));
  check('a paint nobody has painted is not', !('f35' in validateProgress({ ...emptyProgress(), liveries: { f35: 'nonsense' } }).liveries));
  const first = won.filter(([, r]) => paintLeft(r).left === 0).length;
  check(mode === 'open' ? 'all that medals win is open' : 'what medals win is won by medals', first === (mode === 'open' ? won.length : 0), `${first} of ${won.length}`);
  const kept_ = (id, choice) => validateProgress({ ...emptyProgress(), liveries: { [id]: choice } }).liveries[id] === choice, routes = hulls.filter((id) => LIVERIES[id]);
  check(`the paint of a route (${routes.length} aircraft) ${mode === 'open' ? 'stays on after a reload' : 'is not worn by a word in the save'}, nobody else has one`, routes.length > 5 && hulls.every((id) => kept_(id, 'earned') === (mode === 'open' && !!LIVERIES[id])), hulls.filter((id) => kept_(id, 'earned')).join());
  check('a paint won by medals stays on after a reload', won.every(([id, r]) => kept_(id, r.id)));
  const words = (id, r) => Object.keys(patternsOf(id, r)), extra = rows.filter(([id, r]) => words(id).some((w) => w === 'DRAWN_US') || (r.style > 3 && !words(id, r).includes(`DRAWN_${r.style}`)));
  check('the lines of a paint are in the program of whoever wears it and of nobody else', !extra.length, extra.map(([id, r]) => `${id}/${r.id}`).join());
  check('a drawn paint lies on the plain hull, a plain one does not ask for it', rows.every(([, r]) => !r.fit || !(r.style > 3) || wearsPlain(r)) && !wearsPlain(null) && !wearsPlain(undefined));
  const ask = cityRequest() ?? {};
  check(`the workers are ${on ? '' : 'not '}told of towers and landmarks`, (ask.towers === true) === on && (ask.us === true) === on, JSON.stringify(ask));
  const n = 2 ** 14, x = ((-96.808947 + 180) / 360) * n, y = ((1 - Math.asinh(Math.tan((32.775358 * Math.PI) / 180)) / Math.PI) / 2) * n, taken = () => !!landmarkTakes(14, Math.floor(x), Math.floor(y))?.((x % 1) * 4096, (y % 1) * 4096);
  check('without a word of it the map keeps its own Reunion Tower', !taken());
  if (ask.us) withUS();
  check(on ? 'told of it, it does not' : 'and so it stays', taken() === on);
  check('the names of the eight are counted apart', REPLACED_US.has('Griffith Observatory') && !REPLACED.has('Griffith Observatory'));
  // The map's lighthouse is a slender house of 64 metres with nothing beside it: of such a one the towers' builder makes a water tower, which then stood inside ours.
  const { takenTowers } = await at('finish/homes/towers/which.js'), lx = ((-75.528814 + 180) / 360) * n, ly = ((1 - Math.asinh(Math.tan((35.250534 * Math.PI) / 180)) / Math.PI) / 2) * n, px = Math.round((lx % 1) * 4096), py = Math.round((ly % 1) * 4096), ring = [[-9, -9], [9, -9], [9, 9], [-9, 9], [-9, -9]].map(([a, b]) => ({ x: px + a, y: py + b }));
  const house = { type: 3, properties: { render_height: 64 }, loadGeometry: () => [ring] }, made = takenTowers({ layers: { building: { length: 1, extent: 4096, feature: () => house } } }, Math.floor(lx), Math.floor(ly));
  check(`${on ? 'no' : 'a'} tower of the map's own inside the lighthouse, and nobody else builds on its plan`, made.list.length === (on ? 0 : 1) && made.names.size === 1, JSON.stringify(made.list));
  const { searchDestinations } = await at('flight-plan.js'), found = ['Reunion Tower', 'Sunsphere', 'Cape Hatteras', 'Griffith', 'Los Angeles City Hall', 'Tower of the Americas', 'Union Terminal', 'Nebraska State Capitol'].map((q) => searchDestinations(q)[0]).filter((d) => d?.region && d.kind === 'landmark');
  check(`the search ${on ? 'finds all eight and comes to them from their best side' : 'knows none of them'}`, on ? found.length === 8 && found.every((d) => Math.hypot(d.lat - d.centerLat, d.lon - d.centerLon) * 111320 < 2600) : !found.length, found.map((d) => d.name).join());
  if (!on) { const is = await towersSum(); check('no tower has another colour or another top than before', is === TOWERS_BEFORE, is); }
  process.exit(bad ? 1 : 0);
}
for (const arm of Object.keys(WORDS)) {
  const run = spawnSync(process.execPath, ['--no-warnings', import.meta.filename, arm], { encoding: 'utf8' });
  console.log(`--- ${arm}\n${run.stdout}${run.status > 1 || !run.stdout ? run.stderr : ''}`.trimEnd()); bad += run.status !== 0;
}
console.log(bad ? `${bad} of 3 arms FAILED` : 'us: all checks pass');
process.exit(bad ? 1 : 0);
