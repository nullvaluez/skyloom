/** WILD EARTH, second round: WILD_MOOD (the hour's air) and WILD_MIST (mist where mist lies).
 * Off = the previous text and uniforms. On = every hour joins the next, and mist finds
 * valleys and water and nothing else. Run: node scripts/verify-wild-mood.mjs */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const arm = process.argv[2], self = fileURLToPath(import.meta.url);
if (!arm) {
  let bad = 0; const out = {};
  for (const a of ['off', 'on', 'touch', 'plain']) {
    const r = spawnSync(process.execPath, [self, a], { encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, NODE_NO_WARNINGS: '1' } });
    const [text, json] = r.stdout.split('@@');
    process.stdout.write(text); if (r.status) { bad++; process.stdout.write(r.stderr.slice(0, 1500)); }
    out[a] = json ? JSON.parse(json) : null;
  }
  const same = !!out.touch && JSON.stringify(out.touch) === JSON.stringify(out.off);
  if (!same) bad++; console.log(`${same ? 'PASS' : 'FAIL'}  [touch] with both flags asked for, a touch device gets the text and uniforms of flags off`);
  process.exit(bad ? 1 : 0);
}
globalThis.window = globalThis; globalThis.__flyFinishSkyOverride = { enabled: false }; // the sky before the finish line; the new one is held by finish/verify-sky.mjs
 globalThis.self = globalThis; globalThis.location = { search: '', href: 'http://localhost/' };
if (arm === 'touch') Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'iPhone', maxTouchPoints: 5, platform: 'iPhone' } });
globalThis.matchMedia = () => ({ matches: arm === 'touch', addEventListener() {}, removeEventListener() {} });
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
if (arm === 'off') { globalThis.__flyWildMoodOverride = { enabled: false }; globalThis.__flyWildMistOverride = { enabled: false }; }
if (arm === 'plain') globalThis.__flyLookAtmosOverride = { enabled: false };
if (arm !== 'off') { globalThis.__flyWildMoodOverride = { enabled: true }; globalThis.__flyWildMistOverride = { enabled: true }; }
globalThis.__flyWildAirOverride = { enabled: true };
register('./_node-resolve.mjs', pathToFileURL(self));
let fail = 0;
const check = (name, ok, detail = '') => { if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  [${arm}] ${name}${detail ? '  ' + detail : ''}`); };
const flags = await import('../lib/fly/wild-earth.js');
const sky = await import('../lib/fly/cinema-sky.js'), air = await import('../lib/fly/wild/air.js'), field = await import('../lib/fly/ground-mist.js');
if (arm === 'plain') {
  check('with LOOK_ATMOS rolled back the mist reads nothing that is not declared', flags.WILD_MIST_ON && !/uGMLook/.test(field.GROUND_MIST_GLSL));
  process.exit(fail ? 1 : 0);
}
if (arm !== 'on') {
  check('neither flag resolves', !flags.WILD_MOOD_ON && !flags.WILD_MIST_ON);
  check('no trace of either in the text', !/uMood|uWM/.test(sky.CINEMA_GLSL + field.GROUND_FIELD_GLSL + field.GROUND_MIST_GLSL));
  console.log('@@' + JSON.stringify([sky.CINEMA_GLSL, field.GROUND_FIELD_GLSL, field.GROUND_MIST_GLSL, Object.keys(field.GROUND_MIST_UNIFORMS).sort(), Object.keys(air.WILD_AIR_UNIFORMS).sort()]));
  process.exit(fail ? 1 : 0);
}
check('both flags resolve', flags.WILD_MOOD_ON && flags.WILD_MIST_ON);
const mood = await import('../lib/fly/wild/mood.js'), mist = await import('../lib/fly/wild/mist.js');
const flat = (r) => Object.values(r).flat(), far = (a, b) => Math.max(...flat(a).map((v, i) => Math.abs(v - flat(b)[i]) / Math.max(1, Math.abs(v))));
let jump = 0;
for (const pm of [0, 1]) for (let el = -30; el < 80; el += 0.05) { const a = mood.moodAt(el, pm), b = mood.moodAt(el + 0.05, pm); a.el = b.el = 0; a.clear = b.clear = 0; jump = Math.max(jump, far(a, b)); }
check('the hours run into each other: no step in any term over 0.05 degrees of sun', jump < 0.03, `worst ${jump.toFixed(4)}`);
// A whole day a minute at a time, at a winter noon (4 and 26 degrees) as well as a high one.
let turn = 0;
for (const top of [4, 26, 60]) for (let m = -720; m < 720; m++) {
  const at = (min) => { const h = min / 720 * Math.PI, sun = { hourAngle: h > Math.PI ? h - 2 * Math.PI : h }, el = top - 40 * (1 - Math.cos(h)) / 2, pm = mood.eveningShare(sun), r = mood.moodAt(el, pm); r.el = 0; return { ...r, ...mist.wildMistLevels(el, pm, { windX: 1, windZ: 0, airC: 6 }) }; };
  turn = Math.max(turn, far(at(m), at(m + 1)));
}
check('nothing jumps at noon or at midnight, where morning becomes evening', turn < 0.05, `worst in one minute ${turn.toFixed(4)}`);
const l = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
check('a hue never changes how bright the air is', [-10, -3, 2, 7, 20, 60].every((el) => ['air', 'sun', 'away', 'base', 'top'].every((h) => Math.abs(l(mood.moodAt(el, 0.4)[h]) - 1) < 1e-6)));
// Medium and Low take the lean haze, which must thin at night or a lit city 10 km off drowns in it.
const lean = (el) => { const A = { x: 0 }, s = Math.sin(el * Math.PI / 180); mood.updateWildMood({ sunDir: [0, s, 0] }, { hourAngle: 1 }, 600, 'medium', 0); mood.applyMoodAir(A, { set() {} }, 1, 0, { betaKm: 0.11, clearM: 1200 }); return A.x * 1000; };
check('the thick haze of Medium thins at night', Math.abs(lean(30) - 0.11) < 1e-6 && Math.abs(lean(-20) - 0.0385) < 1e-6);
const haze = mood.MOOD_AIR_GLSL.slice(mood.MOOD_AIR_GLSL.indexOf('vec3 wildAir('));
check('haze takes no view angle: no line can follow the horizon', !/dir\.y|asin|acos/.test(haze));
check('every shader that shows the sky has the band', sky.CINEMA_GLSL.split('vec3 cinemaSky(vec3 ray){').length === 2 && sky.CINEMA_GLSL.includes('cinemaSkyPlain'));

const calm = { windX: 1, windZ: 0, humidT: 0.6, wetT: 0, airC: 8 }, L = (el, am, wx = calm) => mist.wildMistLevels(el, am ? 0 : 1, wx);
check('valleys: a sea at dawn, wisps at midday, more in the evening', L(4, true).valley > 0.9 && L(50, true).valley < 0.45 && L(50, true).valley > 0.12 && L(2, false).valley > L(45, false).valley);
check('midday mist is torn, dawn mist is a sheet', L(45, true).torn > 0.8 && L(3, true).torn < 0.05);
check('wind clears it', L(4, true, { ...calm, windX: 14 }).valley < 0.12);
check('water: wisps on cool mornings only', L(4, true).water > 0.2 && L(4, true).water < 0.5 && L(45, true).water === 0 && L(4, false).water < 0.1 && L(4, true, { ...calm, airC: 22 }).water === 0);
check('fog in a report feeds valley mist, and in still air only', L(20, true, { ...calm, fogReportT: 1 }).valley > L(20, true).valley && L(20, true, { ...calm, fogReportT: 1, windX: 14 }).valley < 0.3);
{ // The banks as the shader cuts them from the real noise, read as a 128 m step reads it, over 200 valleys of 900 m by 4 km.
  const raw = fs.readFileSync(new URL('../public/materials/cinema-v1/cloud-density.rg', import.meta.url)), mips = [Float32Array.from({ length: 64 ** 3 }, (_, i) => raw[i * 2] / 255)];
  for (let n = 32; n >= 4; n /= 2) { const w = 2 * n, m = new Float32Array(n ** 3); mips.at(-1).forEach((v, i) => { m[(i % w >> 1) + n * ((Math.floor(i / w) % w >> 1) + n * (Math.floor(i / w / w) >> 1))] += v / 8; }); mips.push(m); }
  const tap = (l, ...at) => { const n = 64 >> l, q = at.map((v) => (v - Math.floor(v)) * n - 0.5), i = q.map(Math.floor); let v = 0; for (let k = 0; k < 8; k++) { const c = [k & 1, k >> 1 & 1, k >> 2]; v += mips[l][c.reduceRight((a, o, j) => a * n + (i[j] + o + n) % n, 0)] * c.reduce((a, o, j) => a * (o ? q[j] - i[j] : 1 - q[j] + i[j]), 1); } return v; };
  const cut = /smoothstep\(mix\(([\d.]+),([\d.]+),torn\),mix\(([\d.]+),([\d.]+),torn\),n\)\*mix\(([\d.]+),([\d.]+),torn\)/.exec(mist.WILD_MIST_GLSL).slice(1).map(Number), at = (i, t) => cut[i] + (cut[i + 1] - cut[i]) * t;
  const share = (torn) => { let bare = 0, thick = 0; for (let k = 0; k < 200; k++) for (let i = 0; i < 6; i++) for (let j = 0; j < 22; j++) {
    const x = k * 1265.7 + i * 150, z = k * 3141.6 + j * 180, turn = k * 0.381966, n = tap(2, x / 2048, z / 2048, 950 / 900 + turn) * 0.7 + tap(4, z / 512, x / 512, 950 / 300 - turn * 3) * 0.3;
    const t = Math.min(1, Math.max(0, (n - at(0, torn)) / (at(2, torn) - at(0, torn)))), v = t * t * (3 - 2 * t) * at(4, torn); if (v < 0.08) bare++; if (v > 0.9) thick++; } return [bare, thick].map((v) => v / 26400); };
  const [bare, thick] = share(L(45, true).torn), dawn = share(L(4, true).torn);
  check('midday mist lies in wisps with bare floor between, dawn mist covers it', bare > 0.2 && thick > 0.1 && thick < 0.4 && dawn[0] < 0.01 && dawn[1] > 0.95, `midday ${bare.toFixed(2)} bare, ${thick.toFixed(2)} thick; dawn ${dawn[0].toFixed(2)}, ${dawn[1].toFixed(2)}`);
}
check('forest scraps go by the height of the pixel, so ridges stay clear', /float wood=[^;]*smoothstep\([\d.]+,[\d.]+,trueY-f\.x\)/.test(mist.WILD_MIST_GLSL));
check('forest: after rain only', L(20, true).wood === 0 && L(20, true, { ...calm, wetT: 1 }).wood > 0.5);

// Every use of the noise carries the origin's phase at its own scale, so a floating-origin rebase moves nothing.
const uses = [...mist.WILD_MIST_GLSL.matchAll(/wmNoise\((?!vec2 q)([^,]+),/g)].map((m) => m[1]);
const phase = (k, x, a) => (((x + ((a % 16384) + 16384) % 16384) * k / 2048) % 1 + 1) % 1, drift = Math.max(...[704, 9856, -30272].map((d) => Math.abs(phase(1, 1234 - d, 50000 + d) - phase(1, 1234, 50000))));
check('a rebase moves no mist', uses.join('|') === 'xz+uGMDrift.xy|world.xz+uGMDrift.xy' && drift < 1e-9, uses.join(' | '));
{
  let now = 1000, tries = 0; const real = globalThis.performance, turnOf = mist.WILD_MIST_UNIFORMS.uWMTurn.value, lv = L(4, true), rest = async () => { for (let i = 0; i < 20; i++) await 0; await new Promise((go) => setImmediate(go)); };
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => now } });
  globalThis.fetch = async () => { if (++tries === 1) throw Error('offline'); return { ok: true, arrayBuffer: async () => new ArrayBuffer(64 ** 3 * 2) }; };
  mist.mistNoise(); await rest(); mist.mistNoise(); await rest(); const early = tries; now += 21000; mist.mistNoise(); await rest();
  const first = [mist.updateMist(lv, 1 / 60, 14), turnOf.y]; for (let i = 0; i < 120; i++) mist.updateMist(lv, 1 / 60, 14);
  check('the mist asks again for noise that failed, and fades in when it lands', early === 1 && tries === 2 && first[0] === 14 && first[1] < 0.02 && turnOf.y === 1, `${tries} tries, first frame ${first[1].toFixed(3)}`);
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: real }); mist.disposeMistNoise();
}

// The grid on made-up land. 512 m cells; a river falls 5 % between 700 m walls, a canyon cuts a plateau, a coast has one wall, a plain has none.
const mid = 24.25 * 1024;
const block = { map: { cells: 96, aglK: 14, minKm: 36, maxKm: 120, budgetMs: 50, maxAgeSec: 30, blendSec: 5 }, floorM: 1400, reliefK: 0.32, depthM: [55, 380] };
const grid = (height, water = () => false, town = () => false, unknown = () => 0, cities = []) => {
  const f = new field.GroundField(block), w = { x0: 0, z0: 0, size: 96 * 512, cell: 512, cellM: 512 }, R = 6378137;
  const engine = { getGroundAt: (lon, lat) => ({ elev: height(lon * Math.PI / 180 * R, -Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * R), tileZ: 14 }) };
  const land = { at: (x, z) => unknown(x, z) || (water(x, z) ? 8 : town(x, z) ? 7 : 2), x: mid, z: mid, commits: 3, cities: () => cities };
  let n = 0; while (!f.step(engine, w, 0, 100, 50, land) && n++ < 400);
  const half = (v) => { const s = v >> 15 ? -1 : 1, e = v >> 10 & 31, m = v & 1023; return e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -14 * m / 1024; };
  return (x, z) => { const i = Math.floor(z / 512) * 96 + Math.floor(x / 512), o = i * 4, p = o + 96 * 96 * 4; return { live: f.live, floor: half(f.data[o]), depth: half(f.data[o + 2]), water: half(f.data[p]), wood: half(f.data[p + 1]), level: half(f.data[p + 2]), valley: half(f.data[p + 3]) }; };
};
const bed = (z) => 2600 - 0.05 * z;
const river = grid((x, z) => bed(z) + Math.min(700, Math.max(0, Math.abs(x - mid) - 500) * 0.5));
const at = [10, 24, 38].map((k) => k * 1024), off = Math.max(...at.map((z) => Math.abs(river(mid, z).floor - bed(z))));
check('a falling river is its own floor', off < 60 && river(mid, at[1]).valley > 0.8, `floor within ${off.toFixed(0)} m of the bed`);
const canyon = grid((x) => (Math.abs(x - mid) < 700 ? 800 : 1700));
check('a canyon fills from its floor, not from its rim', canyon(mid, mid).floor < 820 && canyon(mid, mid).valley > 0.8 && canyon(mid + 6000, mid).valley < 0.05);
const coast = grid((x) => (x < mid ? 0 : Math.min(900, (x - mid) * 0.8)), (x) => x < mid);
check('a coast is no valley, and its water is known', coast(mid - 1500, mid).valley < 0.05 && coast(mid - 3000, mid).water === 1 && coast(mid + 4000, mid).water === 0 && Math.abs(coast(mid - 3000, mid).level) < 1);
check('nor is a plain or a ridge', grid(() => 300)(mid, mid).valley === 0 && grid((x) => Math.max(0, 900 - Math.abs(x - mid) * 0.4))(mid, mid).valley < 0.05);
// A river 1.3 km wide between two walls, with a city on it in the north and a village 1.4 km across in the south.
const urban = grid((x) => Math.min(400, Math.max(0, Math.abs(x - mid) - 700) * 0.4), (x) => Math.abs(x - mid) < 650, (x, z) => (z < 14 * 1024 && Math.abs(x - mid) < 5000) || Math.hypot(x - mid - 1400, z - 38 * 1024) < 700);
const town = urban(mid, 8 * 1024), village = urban(mid, 38 * 1024);
check('no mist in or beside a city, on water or in a valley; a village keeps it', town.water === 0 && town.valley === 0 && village.water > 0.9 && village.valley > 0.5, `city ${town.water} ${town.valley}, village ${village.water.toFixed(2)} ${village.valley.toFixed(2)}`);
{ // The same valley before its map has loaded: clear near and far, as it may be a city, and marked to be built again. Then with the map in place but for the north, which it does not reach: only the list of cities speaks for that.
  const walls = (x) => Math.min(400, Math.max(0, Math.abs(x - mid) - 700) * 0.4);
  const early = grid(walls, undefined, undefined, () => -1), L = early(mid, mid).live, north = (x, z) => (z < 22 * 1024 ? -2 : 0), edge = grid(walls, undefined, undefined, north), city = grid(walls, undefined, undefined, north, [[mid, 0]]);
  check('no mist anywhere until the map there has loaded', early(mid, mid).valley === 0 && early(mid, mid + 10240).valley === 0 && early(mid, 2048).valley === 0 && L.waits > 0 && L.commits === 3 && urban(mid, mid).live.waits === 0);
  check('beyond the map a wild valley has its mist and a listed city none', edge(mid, 4 * 1024).valley > 0.5 && city(mid, 1024).valley === 0 && city(mid, 12 * 1024).valley === 0 && city(mid, 18 * 1024).valley > 0.5 && city(mid, 38 * 1024).valley > 0.5, `${edge(mid, 4 * 1024).valley.toFixed(2)}, city ${city(mid, 1024).valley}, 18 km from it ${city(mid, 18 * 1024).valley.toFixed(2)}`);
  check('that is no reason to build again, a tile on its way is', edge(mid, mid).live.waits === 0 && edge(mid, mid).live.far === 0 && L.far > 0);
  // Two bands of one class a tile. The fine row: a building on land with no class, a forest road, a tile on its way.
  const { mappedGround } = await import('../lib/fly/earth-surface-engine.js'), W = 40075016.68557849;
  const tile = (state, cls = 0, exclusion = 0) => ({ state, mask: state === 'ready' ? { classes: [cls], exclusion: [exclusion] } : null });
  const band = (z, slots) => ({ span: W / 2 ** z, size: 1, minX: 2 ** z / 2 - 1, minY: 2 ** z / 2 - 1, slots: Array.from({ length: 16 }, (_, i) => slots[i] ?? tile('loading')) });
  const coarse = band(12, [tile('ready', 8), tile('no-data')]), fine = band(14, [tile('ready', 0, 255), tile('ready', 2, 255), tile('loading'), tile('loading')]);
  const under = (x) => mappedGround([coarse, fine], x, 1), F = fine.span;
  const seen = [under(F * 0.5), under(F * 1.5), under(F * 2.5), under(-F * 0.5), under(F * 6), under(F * 60), mappedGround([{ ...coarse, minX: Infinity }], 1, 1)];
  check('a roof or a street is town, a forest road is forest, a coarser tile answers for one on its way, and beyond the map nothing is known', seen.join() === '7,2,8,-1,0,-2,-1', seen.join());
  // One tile: a seasonal lake in the west, a lasting one in the north-east, a road across both and dry land.
  const { buildEarthSurfaceMask } = await import('../lib/fly/earth-surface-mask.js'), box = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d], [a, b]].map(([x, y]) => ({ x, y }));
  const layer = (...rows) => ({ length: rows.length, extent: 4096, feature: (i) => ({ type: rows[i][0], properties: rows[i][1], loadGeometry: () => [rows[i][2]] }) });
  const mask = buildEarthSurfaceMask({ layers: { water: layer([3, { class: 'lake', intermittent: 1 }, box(0, 0, 2048, 4096)], [3, { class: 'lake' }, box(2048, 0, 4096, 2048)]), transportation: layer([2, { class: 'primary' }, [{ x: 0, y: 1024 }, { x: 4096, y: 1024 }]]) } }, 128);
  const lakes = { ...band(14, Array.from({ length: 16 }, () => ({ state: 'ready', mask }))), size: 128 }, spots = [[0.25, 0.6], [0.25, 0.25], [0.75, 0.1], [0.75, 0.75]].map(([u, v]) => mappedGround([lakes], u * F, v * F));
  check('a seasonal lake is no town, a road across it is', spots.join() === '0,7,8,0' && mask.exclusion[80 * 128 + 32] === 254, spots.join());
  // The built-up share round real places, from their own map tiles (.graphics-review/town-survey.mjs, December 22, 2026).
  const [c0, c1] = mist.WILD_MIST.city, left = (share) => { const t = Math.min(1, Math.max(0, (share - c0) / (c1 - c0))); return 1 - t * t * (3 - 2 * t); };
  const cities = { Bolzano: 0.133, Bergen: 0.170, Innsbruck: 0.196, HongKong: 0.270, Rio: 0.294, Zurich: 0.419, Pittsburgh: 0.546, Manhattan: 0.683 }, towns = { Zermatt: 0.011, Banff: 0.042, Chamonix: 0.046, Interlaken: 0.056, Jackson: 0.061 };
  check('the cut lies between real cities and real mountain towns', Object.values(cities).every((s) => left(s) === 0) && Object.values(towns).every((s) => left(s) > 0.85));
}
{ // The running game, on a clock of our own: a first grid from before the map, then the one that replaces it. Behind the curtain it is there at once; the title's shade may be up by then, so there it fades in.
  const LG = await import('../lib/fly/living-ground.js'), { useFlyStore } = await import('../stores/fly-store.js'), real = globalThis.performance; let now = 5e6;
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => now } });
  useFlyStore.setState({ mapStyle: 'satellite', visuals: 'enhanced', qualityTier: 'high', qualityPreset: 'high', phase: 'flying' });
  const landed = async (screen, nearIn = false) => {
    useFlyStore.setState({ screen }); let known = -1;
    const rt = { flight: { pos: { x: 0, y: 1500, z: 0 }, latDeg: 0, groundElev: 0, agl: 1500 }, origin: { anchor: { x: 0, z: 0 } }, sun: { sinEl: 0.09, hourAngle: -1.3, az: -1.3, frac: 1 }, weather: { wx: { ...calm } }, worldLoading: true,
      engine: { getGroundAt: (lon) => ({ elev: 400 * (1 - Math.cos(lon * 90)), tileZ: 14 }) }, landAt: (x, z) => (nearIn && Math.hypot(x, z) < 14000 ? 2 : known), earthSurface: { commits: 0, pending: 9 } };
    const detach = LG.attachLivingGround(rt), until = async (n) => { for (let i = 0; i < 200 && (LG.livingGroundStats().field?.builds ?? 0) < n; i++) { now += 100; LG.updateLivingGround({ camZ: [0, 0, 1], tanHalfFov: 0.5 }, 900); await new Promise((go) => setImmediate(go)); } };
    await until(1); known = 2; rt.earthSurface.commits = 9; if (nearIn) { const count = () => LG.livingGroundStats().field.builds, t0 = now; await until(2); const early = count(), waited = now - t0; rt.earthSurface.pending = 0; await until(2); const got = { early, waited, then: count(), after: now - t0 - waited }; detach(); return got; }
    await until(2);
    const got = { builds: LG.livingGroundStats().field?.builds, blend: field.GROUND_FIELD_UNIFORMS.uGFBlend.value }; detach(); return got;
  };
  const flight = await landed('flight'), title = await landed('title');
  check('a grid that lands behind the curtain is there at once, on the title it fades in', flight.builds === 2 && flight.blend === 1 && title.builds === 2 && title.blend < 0.1, `${flight.blend}, title ${title.blend?.toFixed(2)}`);
  const far = await landed('flight', true);
  check('far ground is looked at again when the whole map is in, not at each tile', far.early === 1 && far.waited > 15000 && far.then === 2 && far.after < 1000, `${far.early} grid in ${far.waited / 1000} s with tiles on their way, the next ${far.after / 1000} s after the last`);
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: real });
}
const { computeTargets, createWeatherState, stepWeather } = await import('../lib/fly/weather-model.js'), { WEATHER } = await import('../lib/fly/fly-constants.js'), { wildWeather } = await import('../lib/fly/wild-earth.js');
const seen = (cfg) => computeTargets({ found: true, cloudCoverPct: 40, visM: 600 }, cfg, {});
check('reported fog never fogs the air, and the report is still there to ask for', seen(WEATHER).fogT === 1 && seen(wildWeather(WEATHER)).fogT === 0 && seen(wildWeather(WEATHER)).fogMul === 1 && seen(wildWeather(WEATHER)).fogReportT === 1);
const wx = createWeatherState(WEATHER), wet = computeTargets({ found: true, cloudCoverPct: 50, humidityPct: 98, wetMm: 9, tempC: 2 }, WEATHER, {}), was = { ...wx };
stepWeather(wx, wet, 1 / 60);
check('a new weather cell eases in', Math.abs(wx.humidT - was.humidT) < 0.01 && wx.wetT < 0.01 && Math.abs(wx.airC - was.airC) < 0.05 && wet.wetT === 1);
process.exit(fail ? 1 : 0);
