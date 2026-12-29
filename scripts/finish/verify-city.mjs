/** FINISH LINE, CITY: facade library, character law and the small worker modules agree with each other. */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
globalThis.window = { __flyFinishCityOverride: { enabled: true }, location: { search: '' }, localStorage: { getItem: () => null } }; // a desktop at Ultra
const ROOT = path.resolve(import.meta.dirname, '..', '..');
const { FAMILIES, FAMILY, KIND, ROOFS, familiesIn, familiesOf, heightBand, sheetsOf, crownOf } = await import('../../lib/fly/finish/city/families.js');
const { characterOf } = await import('../../lib/fly/finish/city/character.js');
const { correctMap } = await import('../../lib/fly/finish/city/worker/corrections.js');
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `: ${detail}`}`); };

const dir = path.join(ROOT, 'public/finish/city/facades'), pack = JSON.parse(readFileSync(path.join(dir, 'pack.json'), 'utf8'));
const layers = [...sheetsOf(FAMILIES.map((_, i) => i)), ...ROOFS];
check('every family and roof has its layers in the pack', layers.every((n) => pack.names.includes(n)), layers.filter((n) => !pack.names.includes(n)).join(' '));
check('the pack carries nothing else', pack.names.every((n) => layers.includes(n)), pack.names.filter((n) => !layers.includes(n)).join(' '));
const files = Object.values(pack.maps).flatMap((m) => [...m.files, ...(m.alpha ?? [])]).filter(Boolean);
check('every file of the pack is there', files.every((f) => existsSync(path.join(dir, f))));

const REGIONS = ['manhattan', 'brooklyn', 'paris', 'parisSuburb', 'london', 'europe', 'mediterranean', 'japan', 'hongkong', 'east-asia', 'latam', 'arid', 'tropical', 'africa', 'oceania', 'temperate', 'southwest', 'pacific', 'sanfrancisco'];
check('every region answers with real families for every kind and height', REGIONS.every((r) => [0, 1, 2].every((b) => Array.from({ length: 8 }, (_, k) => familiesOf(r, k, b)).every((l) => l.length && l.every((f) => FAMILIES[f])))));
check('height bands', heightBand(21) === 0 && heightBand(22) === 1 && heightBand(62) === 2);

const wall = [0.4, 0.3, 0.2], ask = (o) => characterOf({ tag: null, hM: 30, areaM2: 900, kind: 2, wall, region: 'manhattan', id: 1, cell: 1, ...o });
const many = (o) => Array.from({ length: 400 }, (_, i) => ask({ id: i * 7919 + 3, cell: i >> 2, ...o }));
const BRICKY = ['ny_masonry', 'tenement', 'house_us', 'rowhouse_ny', 'postwar', 'slab_brick', 'warehouse'].map((n) => FAMILY[n]), GLASS = ['curtain', 'curtain_fin', 'intl_steel', 'ribbon'].map((n) => FAMILY[n]);
check('nothing untagged over 150 m is brick', many({ hM: 260 }).every((c) => !BRICKY.includes(c.family)));
check('mapped glass is a glass front', many({ tag: '#5a81a0', hM: 90 }).every((c) => GLASS.includes(c.family)));
const highGlass = many({ tag: '#5a81a0', hM: 160, towers: true });
check('the same towers keep their glass across builds', JSON.stringify(highGlass) === JSON.stringify(many({ tag: '#5a81a0', hM: 160, towers: true })));
check('towers include warm and cool coatings, steel, fins and ribbon windows',
  new Set(highGlass.map((c) => c.rgb.join())).size >= 15 && GLASS.every((f) => highGlass.some((c) => c.family === f)) &&
  [0, 2].every((i) => highGlass.filter(({ rgb }) => rgb[i] > rgb[2-i]*1.25).length > 40));
check('a green or black tower is glass, a low green shed is not', [{ tag: '#90b993', hM: 80 }, { tag: '#1b1c1e', hM: 80 }].every((q) => many(q).every((c) => GLASS.includes(c.family))) && !GLASS.includes(ask({ tag: '#90b993', hM: 8 }).family));
check('a dark gold tower is glass between bronze, a low one of that colour is not', many({ tag: '#745e20', hM: 423 }).every((c) => GLASS.includes(c.family) && c.rgb[0] < 0.12) && !GLASS.includes(ask({ tag: '#745e20', hM: 40 }).family));
// Who maps a mint-green house writes the web's word for it, and that is a signal colour: two houses beside Red Square stood in poison green.
const shown = (rgb) => rgb.map((v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)), deep = (rgb) => { const s = shown(rgb); return 1 - Math.min(...s) / Math.max(...s); };
const loud = ['#98fb98', '#90ee90', '#00ff7f', '#7fffd4', '#00ff00', '#32cd32', '#3cb371', '#adff2f', '#40e0d0'].filter((tag) => many({ tag, hM: 18 }).some((c) => deep(c.rgb) > 0.27));
check('no wall is poison green, whatever word the map has for it', !loud.length, loud.join(' ')); check('a wall painted mint, sky blue or ochre keeps its colour', deep(ask({ tag: '#a8c9ae', hM: 18 }).rgb) > 0.1 && deep(ask({ tag: '#87ceeb', hM: 18 }).rgb) > 0.22 && deep(ask({ tag: '#e0a458', hM: 18 }).rgb) > 0.4);
const red = many({ tag: '#bd8161' });
check('mapped brick stays red or buff, never grey', red.every((c) => c.rgb[0] > 1.5 * c.rgb[2]));
const all = [...many({}), ...many({ tag: '#dcd1b4' }), ...many({ tag: '#ff0000' }), ...many({ tag: '#000000', hM: 6 }), ...many({ hM: 260 })];
check('every tint is a colour, every seed a byte', all.every((c) => c.rgb.every((v) => v >= 0 && v <= 1) && c.seed >= 0 && c.seed < 256));
check('a block is busy or quiet as one', new Set(many({ cell: 9, quarter: 4 }).map((c) => c.seed % 8)).size === 1 && new Set(Array.from({ length: 90 }, (_, i) => ask({ cell: i * 31, quarter: i * 17 }).seed % 8)).size > 5);
const worn = (region) => new Set(['#5a81a0', '#bd8161', '#b7b1a6', '#d3c2b0', '#1b1c1e', '#90b993', '#dcd1b4', '#c0c4cc', null].flatMap((tag) => [8, 30, 70, 120, 260].flatMap((hM) => [0, 1, 2, 3, 4, 5, 6, 7].flatMap((kind) => many({ tag, hM, kind, region }).slice(0, 40).map((c) => c.family)))));
check('no building wears a sheet that its region does not load', REGIONS.every((r) => { const has = new Set(familiesIn(r)); return [...worn(r)].every((f) => has.has(f)); }));
check('the same building answers the same', JSON.stringify(ask({ id: 77 })) === JSON.stringify(ask({ id: 77 })));

// The material's text: every variant finds its anchors, and geometry may bring its own bays (aCity) in the detailed ring and for landmarks.
const { ShaderLib } = await import('three'), { createCityMaterial } = await import('../../lib/fly/finish/city/material.js');
const text = (o) => { const m = createCityMaterial(o), q = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader, uniforms: {} }; m.onBeforeCompile(q, { capabilities: {} }); return { m, ...q }; };
const [near, far, boxes] = [{}, { distant: true }, { distant: true, instanceCoverage: true }].map(text);
check('near, far and boxes assemble', [near, far, boxes].every((q) => q.fragmentShader.includes('cityRow(') && q.vertexShader.includes('vCityUv')));
check('geometry may bring its own bays and storeys, a box cannot', /attribute vec4 aCity;/.test(near.vertexShader) && !/attribute vec4 aCity/.test(boxes.vertexShader));
check('what a surface is fits one byte, its marks never overlap', KIND.blank + KIND.street + KIND.plain + 7 < 256 && [KIND.blank, KIND.street, KIND.plain].every((b, i, all) => b > 7 && Number.isInteger(Math.log2(b)) && all.indexOf(b) === i) && KIND.parapet < 8);

// The generator on made-up plans, half a metre a tile unit: a long pier shed, and two row houses that share a wall.
const { cityBuilding, createCityTile } = await import('../../lib/fly/finish/city/worker/near.js');
const box = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], m = 0.5;
function build(plans, family, h, part = false) {
  const items = plans.map((outer, i) => ({ polys: [{ outer, holes: [] }], h: h[i], minY: 0, elevated: false, areaM2: 100, id: i })), mesh = { pos: [], col: [], idx: [], anchor: [], uv: [], style: [], city: [], vtx: 0 };
  const tile = createCityTile({ mesh, detail: [], items, extent: 4096, m, toLocal: (x, y) => [x * m, y * m], transportation: null, region: 'brooklyn' });
  items.forEach((item, i) => cityBuilding(tile, item, { style: { cityFamily: FAMILY[family], seed: 3, family: 2 }, tint: [.4, .3, .2], roofCol: [.2, .2, .2], anchorX: i, anchorZ: 0, part }));
  return mesh;
}
const wallsOf = (mesh) => { const out = []; for (let i = 0; i < mesh.idx.length; i += 3) { const v = mesh.idx.slice(i, i + 3); if ((mesh.city[v[0] * 4 + 1] & 7) !== KIND.wall) continue; const [p, q, r] = v.map((k) => mesh.pos.slice(k * 3, k * 3 + 3)); out.push({ owner: mesh.anchor[v[0] * 2], n: [(q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1]), 0, (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])], at: [0, 1, 2].map((k) => (p[k] + q[k] + r[k]) / 3), low: Math.min(p[1], q[1], r[1]), blank: (mesh.city[v[0] * 4 + 1] & KIND.blank) !== 0 }); } return out; };
const pier = build([box(100, 100, 3900, 160)], 'house_us', [9]);
check('a shed 1.9 km long still fits the lattice of a quantized tile', pier.uv.every((v) => Math.abs(v) < 63.9) && Math.max(...pier.city) < 256);
check('its walls look outward', wallsOf(pier).every((w) => w.n[0] * (w.at[0] - 1000) >= 0 && w.n[2] * (w.at[2] - 65) >= 0));
const row = wallsOf(build([box(1000, 1000, 1012, 1030), box(1012, 1000, 1024, 1030)], 'tenement', [12, 20])), shared = row.filter((w) => Math.abs(w.at[0] - 506) < 0.1);
check('the lower house has no wall towards its taller neighbour, the taller one bare brick above the lower roof', shared.length > 0 && shared.every((w) => w.owner === 1 && w.blank && w.low > 7), JSON.stringify(shared.slice(0, 2)));
/** Water poured round the houses at a height: does it get to a place inside one? The walls are cut there and drawn into cells of a quarter metre round (500, 500) m. */
function wetAt(mesh, z, x, y) {
  const N = 480, C = 0.25, wall = new Uint8Array(N * N), at = (v) => Math.round((v - 500) / C + N / 2), stack = [0];
  for (let i = 0; i < mesh.idx.length; i += 3) {
    const v = mesh.idx.slice(i, i + 3).map((k) => mesh.pos.slice(k * 3, k * 3 + 3)), cut = [];
    if (![KIND.wall, KIND.plant].includes(mesh.city[mesh.idx[i] * 4 + 1] & 7)) continue;
    v.forEach((a, e) => { const b = v[(e + 1) % 3]; if ((a[1] <= z) !== (b[1] <= z)) cut.push([0, 2].map((c) => a[c] + ((b[c] - a[c]) * (z - a[1])) / (b[1] - a[1]))); });
    if (cut.length === 2) for (let s = 0; s <= 1; s += 0.001) { const c = at(cut[0][1] + (cut[1][1] - cut[0][1]) * s) * N + at(cut[0][0] + (cut[1][0] - cut[0][0]) * s); wall[c] = wall[c + 1] = wall[c + N] = 1; }
  }
  for (wall[0] = 2; stack.length;) { const c = stack.pop(); for (const d of [1, -1, N, -N]) if (wall[c + d] === 0 && !(Math.abs(d) === 1 && Math.floor((c + d) / N) !== Math.floor(c / N))) { wall[c + d] = 2; stack.push(c + d); } }
  return wall[at(y) * N + at(x)] === 2;
}
const parts = build([box(1000, 1000, 1060, 1040), box(1002.4, 1000, 1060, 1040)], 'deco', [20, 32], true), alley = build([box(1000, 1000, 1040, 1040), box(1043, 1000, 1083, 1040)], 'tenement', [16, 30]), stepped = build([box(1000, 1000, 1060, 1060), box(1060, 1000, 1120, 1060)], 'deco', [46, 90]);
check('every house is closed: a part that stands out by a metre, two houses with an alley between them, a tower over a neighbour that steps back', ![wetAt(parts, 10, 515, 510), wetAt(parts, 26, 515, 510), wetAt(alley, 8, 510, 510), wetAt(alley, 8, 530, 510), wetAt(stepped, 25, 545, 515), wetAt(stepped, 38, 545, 515), wetAt(stepped, 44, 545, 515)].includes(true) && wetAt(alley, 8, 520.7, 510));
// The surveyed horizon, loose: streets turn and bend, a third of the blocks is missing, none stands in a river.
const { generateFillChunk, normaliseFillConfig, PAD, TILE_SPAN } = await import('../../lib/fly/horizon-fill/fill-gen.js'), codes = new Uint8Array(PAD * PAD).fill(16), river = new Uint8Array(256 * 256);
for (let y = 0; y < 256; y++) river.fill(1, y * 256 + 100, y * 256 + 112);
for (const level of [0, 1, 2]) {
  const req = { tx: 603, ty: 769, level, qx: 0, qy: 0 }, was = generateFillChunk(codes, req, normaliseFillConfig({})), now = generateFillChunk(codes, { ...req, wet: river }, normaliseFillConfig({ loose: true }));
  const wet = Array.from({ length: now.n }, (_, o) => ((now.ax[o] + now.span / 2) / TILE_SPAN) * 256).filter((x) => x > 100 && x < 112).length, rows = new Set(Array.from({ length: now.n }, (_, o) => Math.round(now.az[o] / 4)));
  check(`far blocks of level ${level} keep out of the river and stand in no grid`, wet === 0 && now.n > was.n * 0.4 && now.n < was.n * 0.8 && rows.size > (level ? 3 : 1) * 128, `${was.n} ${now.n} ${wet} ${rows.size}`);
}

const stout = build([box(1000, 1000, 1030, 1030), box(1030, 1000, 1060, 1040)], 'tenement', [12, 45]), climb = new Set(stout.idx.filter((v) => stout.style[v * 3] === FAMILY.service));
check('a tall wall over a low neighbour carries a stair or a duct, a low one nothing', climb.size === 4 && [...climb].every((v) => (stout.city[v * 4 + 1] & KIND.blank) === 0) && !build([box(1000, 1000, 1012, 1030), box(1012, 1000, 1024, 1030)], 'tenement', [12, 20]).style.some((f, i) => i % 3 === 0 && f === FAMILY.service), `${climb.size}`);

const n = 2 ** 14, x = 4823, y = 6160, lat = 40.71213, lon = -74.01105, extent = 4096, k = 1 / Math.cos((lat * Math.PI) / 180), tileSpan = 40075016.7 / n;
const px = ((lon + 180) / 360 * n - x) * extent, py = ((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n - y) * extent;
const ring = (dx) => [{ outer: [[-9, -9], [9, -9], [9, 9], [-9, 9]].map(([a, b]) => ({ x: px + dx + a, y: py + b })), holes: [] }];
const items = [{ polys: ring(0), rawH: 374 }, { polys: ring(200), rawH: 300 }];
correctMap(items, { z: 14, x, y, extent, tileSpan, k });
check('2 World Trade Center keeps its podium only, its neighbour its height', items[0].rawH === 20 && items[1].rawH === 300, `${items[0].rawH} ${items[1].rawH}`);
// The skyline seen from Kennedy: a survey with towers in Midtown and next door, a worker with two towers a tile.
const { MeshBasicMaterial } = await import('three'), { Skyline } = await import('../../lib/fly/finish/city/skyline.js'), { S, tileIndex, tileMinX, tileMinZ } = await import('../../lib/fly/horizon-fill/carpet-grid.js');
const R = 6378137, sx = (d) => R * d * Math.PI / 180, sz = (d) => -R * Math.log(Math.tan(Math.PI / 4 + d * Math.PI / 360)), eye = [sx(-73.7781), sz(40.6413)], kk = 1 / Math.cos(40.64 * Math.PI / 180), town = [sx(-73.98), sz(40.755)], near11 = [eye[0], eye[1]];
const high = (tx, ty, [wx, wz]) => tileIndex(wx) === tx && tileIndex(wz) === ty ? Math.floor((wz - tileMinZ(ty)) / (S / 8)) * 8 + Math.floor((wx - tileMinX(tx)) / (S / 8)) : -1, orders = [];
let land = { elev: 400, tileZ: 5 }; // what the terrain answers while its far tiles still load
const runtime = { city: { stats: {} }, engine: { getGroundAt: () => land },
  horizonFill: { material: {}, _fadeU: { value: 1 }, materialFor: () => new MeshBasicMaterial(), api: { peaks: async (tx, ty) => { const o = new Uint8Array(64).fill(30); for (const at of [town, near11]) { const i = high(tx, ty, at); if (i >= 0) o[i] = 90; } return o; } } },
  satSkyline: { _horizonLiveEnd: 17500 * kk, farOptions: { worldPass: { reach: { worker: { minSizeM: 6 } } } }, borrow: async (z, tx, ty, o) => { orders.push([z, tx, ty, o.worldPass.reach.worker.minSizeM]); return { satStandIns: { n: 2, pos: new Float32Array([100, 50, -300, 200]), dim: new Float32Array([20, 20, 300, 0, 15, 15, 90, 1]), col: new Uint8Array(16), gnd: new Uint8Array(8), size: new Float32Array([300, 90]) } }; } } };
const towers = new Skyline(runtime); let before = null, floating = false;
const fly = async (from, to) => { for (let i = from; i < to; i++) { towers.update(i / 20, ...eye, kk); if (i === 0) before = towers.ready({ x: eye[0], z: eye[1], heading: -1 }); await new Promise((r) => setImmediate(r)); } };
await fly(0, 100); floating = towers.main.visible || towers.wave.visible;
land = { elev: 11, tileZ: 9 }; await fly(100, 400);
const drawn = towers.main?.geometry, tile14 = [orders[0]?.[1], orders[0]?.[2]].map((v) => (v + 0.5) * S / 8 + tileMinX(0));
check('the skyline asks for the tiles with towers and for no other, none that the far ring has', orders.length === 1 && orders[0][0] === 14 && orders[0][3] === 60 && Math.abs(tile14[0] - town[0]) < S / 16 && Math.abs(tile14[1] - town[1]) < S / 16, JSON.stringify(orders));
check('no tower is shown before the land under it knows its height', !floating);
check('its towers stand where they are, on the ground', drawn?.instanceCount === 2 && Math.abs(drawn.attributes.aBendAnchor.array[0] + towers.main.position.x - tile14[0] - 100) < 0.1 && drawn.attributes.aStandInBase.array[0] === 11 && towers.main.visible && !towers.wave.visible);
check('the curtain waits for it and no longer', before === false && towers.ready({ x: eye[0], z: eye[1], heading: -1 }) === true);
land = { elev: 40, tileZ: 11 }; await fly(400, 401); const jump = drawn.attributes.aStandInBase.array[0]; await fly(401, 1400);
check('when the land gets finer they go with it, in small steps', jump < 25 && Math.abs(drawn.attributes.aStandInBase.array[0] - 40) < 0.6, `${jump} ${drawn.attributes.aStandInBase.array[0]}`);

// Rio, 25 December: a plate of houses in the sky, born on a terrain tile of level 3 and its 850 m. The mapped far ring waits for land that knows its height.
const { SatSkylineEngine } = await import('../../lib/fly/toy-world/sat-skyline-engine.js'), span4 = 4 * S / 8, group = { group: { z: 14, gx: 1206, gy: 1539 }, wpT0: 0 };
let under = { elev: 850, tileZ: 3 }, asked = 0;
const farRing = { visuals: true, _reach: true, _horizon: { groupN: 4 }, _now: 0, _skylineDemZ: 8, pendingFinalize: [group], _lastRefreshPos: { x: tileMinX(0) + 1206.5 * span4, z: tileMinZ(0) + 1539.5 * span4 + 15000 * kk }, groundAt: () => { asked++; return under; } };
const drape = (from, to) => { for (farRing._now = from; farRing._now < to; farRing._now += 1 / 30) SatSkylineEngine.prototype._drapePending.call(farRing, 0); };
drape(0, 6); const waits = group.gi === 0 && asked < 40;
under = { elev: 12, tileZ: 9 }; drape(6, 8);
check('the far ring waits for its own ground too, and asks one question at a time meanwhile', waits && group.gi === group.grid.length && group.grid.every((y) => y === 12), `${asked} questions`);
// At sea there are no towers and the survey has no tile: the curtain need not wait.
const sea = new Skyline({ ...runtime, city: { stats: {} }, horizonFill: { ...runtime.horizonFill, api: { peaks: async () => null } }, satSkyline: null }), out = [-40, 30].map((v, i) => (i ? sz(v) : sx(v))); let answers = 0;
for (let i = 0; i < 900; i++) { sea.update(i / 20, ...out, 1.15); await new Promise((r) => setImmediate(r)); if (i > 300 && sea.ready({ x: out[0], z: out[1], heading: 1 }) && sea.ready(null)) answers++; }
check('at sea it answers, and without a view too', answers === 599, `${answers} of 599`);
// After a jump nothing of the place before is drawn.
towers.update(100, eye[0] + 6e6, eye[1], kk);
check('after a jump the towers of the last place are gone', !towers.main.visible && !towers.wave.visible && towers.tiles.size === 0);

// Roof pieces: a tank close by is itself, one far off a box; the close one's box only casts, into LIGHT's third map.
const { createCityKit } = await import('../../lib/fly/finish/city/kit-layer.js'), { KIT_BYTES, KIT_CELLS, PIECE, PIECES } = await import('../../lib/fly/finish/city/kit.js');
const cells = KIT_CELLS ** 2, first = PIECE.tank * cells + (KIT_CELLS / 2) * (KIT_CELLS + 1), start = new Uint32Array(PIECES.length * cells + 1).fill(1, first + 1), piece = new Uint8Array(KIT_BYTES), draws = {};
piece.set([PIECE.tank, 0, 100, 7], 8);
const roof = (cx) => ({ cx, cz: 0, state: 'ready', kit: { data: piece, n: 1, start, span: 2000 }, drapeRuns: [{ ground: 5, ax: 0, az: 0 }], mesh: { visible: true, userData: {}, geometry: { attributes: { position: { version: 1 } } } } });
const kit = createCityKit({ add: (o) => { draws[o.name] = o; }, remove() {} }, { city: { stats: {} } }), roofs = new Map([['a', roof(0)], ['b', roof(1500)]]);
for (let i = 0; i < 200; i++) kit.update({ chunks: roofs }, 0, 0, 1);
const { 'city-kit-tank': tank, 'city-kit-tank-far': far2 } = draws, cast = (o) => { o.onBeforeShadow(); const n = o.geometry.instanceCount; o.onAfterShadow(); return n; };
check('a water tank is drawn once, near as itself and far as a box, and throws a shadow either way', tank.geometry.instanceCount === 1 && far2.geometry.instanceCount === 2 && [3, 7].map((i) => far2.geometry.attributes.iTint.array[i]).join() === '255,0' && cast(tank) === 1 && cast(far2) === 1 && tank.userData.flySunLimit < far2.userData.flySunFrom && far2.geometry.attributes.position.count < tank.geometry.attributes.position.count / 3);

// The far ring's boxes: an L is two of them, a slab one, a tower steps back, a wall against a neighbour is known.
const { boxesOf, farBuilding, partyWalls } = await import('../../lib/fly/finish/city/worker/boxes.js'), { orientedBox } = await import('../../lib/fly/toy-world/worker/sat-skyline-stand-ins.js');
const plan = (...p) => ({ outer: p.map(([x, y]) => ({ x, y })), holes: [] }), frame = (q) => orientedBox(q.outer, Infinity), size = (l) => l.reduce((s, b) => s + 4 * b.hu * b.hv, 0);
const ell = plan([0, 0], [60, 0], [60, 20], [20, 20], [20, 60], [0, 60]), slab = plan([0, 0], [70, 0], [70, 14], [0, 14]), wings = boxesOf(ell, frame(ell), 1);
check('an L-shaped plan is two boxes of its own size, a slab is one', wings.length === 2 && Math.abs(size(wings) - 2000) < 120 && boxesOf(slab, frame(slab), 1).length === 1 && Math.abs(size(boxesOf(slab, frame(slab), 1)) - 980) < 1);
const square = plan([0, 0], [40, 0], [40, 40], [0, 40]), tower = farBuilding(square, frame(square), 1, 120, { style: { cityFamily: FAMILY.deco, seed: 3, family: 3 }, region: 'manhattan', part: false }).boxes;
check('a far tower steps back inside its height', tower.length > 1 && tower[0].top < 120 && Math.max(...tower.map((b) => b.top)) === 120 && tower.every((b, i) => !i || b.hu < tower[0].hu));
const caps = highGlass.map(({ family, seed }) => {
  const steps = crownOf(family, seed, 160, 40, true);
  const boxes = farBuilding(square, frame(square), 1, 160, { style: { cityFamily: family, seed, family: 4, towers: true }, region: 'manhattan', part: false }).boxes;
  return { steps, boxes };
});
check('glass crowns vary within one top tier and keep the surveyed height and the same setback near and far',
  new Set(caps.map(({ steps }) => steps[0]?.inset)).size >= 6 && caps.every(({ steps, boxes }) =>
    steps.length <= 1 && boxes.length === steps.length + 1 && boxes.at(-1).top === 160 &&
    (!steps.length || (steps[0].from >= 134 && boxes[0].top === steps[0].from && Math.abs(boxes[1].hu - (20 - steps[0].inset)) < .01))));
const rowhouses = [plan([0, 0], [6, 0], [6, 14], [0, 14]), plan([6, 0], [12, 0], [12, 14], [6, 14])], bits = partyWalls(rowhouses.map((q) => ({ polys: [q], h: 9 })), 200, 1), left = { ...frame(rowhouses[0]), top: 9 };
check('a row house knows the side its neighbour stands on, a curtain wall has none', [1, 2, 4, 8].includes(bits(left, 0, FAMILY.tenement)) && bits(left, 0, FAMILY.curtain) === 0);

// An airport's own hall takes the place of the city's.
const { createAirfieldGaps } = await import('../../lib/fly/finish/city/airfield-gaps.js'), { BufferAttribute } = await import('three');
const pos = new BufferAttribute(new Int16Array(8 * 4).map((_, i) => i), 4), tile = { cx: 1000, cz: 1000, mesh: { geometry: { attributes: { position: pos } } }, drapeRuns: [{ ax: 10, az: 0, start: 0, end: 4, column: 0 }, { ax: 300, az: 0, start: 4, end: 8, column: 1 }], columns: { data: new Float32Array([0, 0, 30, 5, 0, 0, 30, 5]) }, kit: { baked: { at: 9 } } };
const room = createAirfieldGaps({ airfields: { fields: new Map([['KXXX', { state: 'ready', data: { x0: 900, z0: 900, k: 1, built: { taken: [[112, 101, 40]] } } }]]) }, satBuildings: { chunks: new Map([['a', tile]]) } });
room(1);
check('a hall the airport builds itself is gone from the city, its neighbour stays', tile.drapeRuns[0].gone && !tile.drapeRuns[1].gone && [4, 8, 12].every((i) => pos.array[i] === 0 && pos.array[i + 1] === 1) && pos.array[20] === 20 && tile.columns.data[2] < -1e5 && tile.columns.data[6] === 30 && tile.kit.baked.at === 0);

// The feeder: three meets every buffer full, the index as an index, and no frame has sent more than its slice.
const { feederOf } = await import('../../lib/fly/finish/city/feeder.js'), { WebGLAttributes } = await import('three/src/renderers/webgl/WebGLAttributes.js');
const made = [], bind = {}, VAO = 'the vertex array of the moment'; let vao = VAO, sent = 0, torn = null;
const gl = { ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, COPY_WRITE_BUFFER: 3, VERTEX_ARRAY_BINDING: 4, STATIC_DRAW: 5, FLOAT: 6, UNSIGNED_SHORT: 7, SHORT: 8, UNSIGNED_INT: 9, INT: 10, BYTE: 11, UNSIGNED_BYTE: 12,
  createBuffer() { const b = {}; made.push(b); return b; }, getParameter: () => vao, bindVertexArray(v) { vao = v; },
  bindBuffer(t, b) { if (t === 2 && vao === VAO && !bind.index) torn = 'an index bound into a vertex array of another'; if ((b.type ??= t) !== t && (t === 2 || (b.type === 2 && t !== 3))) torn = `buffer of kind ${b.type} bound as ${t}`; bind[t] = b; },
  bufferData(t, d) { const b = bind[t]; b.bytes = typeof d === 'number' ? new Uint8Array(d) : new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)); if (typeof d !== 'number') sent += d.byteLength; },
  bufferSubData(t, at, d, from, n) { const part = new Uint8Array(d.buffer, d.byteOffset + from * d.BYTES_PER_ELEMENT, n * d.BYTES_PER_ELEMENT); bind[t].bytes.set(part, at); sent += part.length; }, deleteBuffer(b) { b.gone = true; } };
const big = (A, n, size) => new BufferAttribute(A.from({ length: n * size }, (_, i) => i * 7919), size), dense = { index: big(Uint32Array, 500000, 1), attributes: { position: big(Int16Array, 150000, 4), color: big(Uint8Array, 150001, 3), uv: big(Int16Array, 150000, 2) } };
const feeder = feederOf({ getContext: () => gl }), slices = [];
for (let ok = false; !ok && slices.length < 20;) { sent = 0; feeder.begin(1); ok = feeder.send(dense); slices.push(sent); }
const bytes = [dense.index, ...Object.values(dense.attributes)].reduce((s, a) => s + a.array.byteLength, 0);
check('a tile goes to the card in slices of a megabyte', slices.length === Math.ceil(bytes / 2 ** 20) && Math.max(...slices) <= 2 ** 20 && vao === VAO && !torn, `${slices} ${torn}`);
const three = WebGLAttributes(gl); sent = 0; bind.index = true; dense.attributes.uv.needsUpdate = true;
for (const a of Object.values(dense.attributes)) three.update(a, 1);
three.update(dense.index, 2);
check('three finds it there: nothing is sent twice but what has changed since, and every byte is right', sent === dense.attributes.uv.array.byteLength && !torn && dense.index.usage === 35044 &&
  [dense.index, ...Object.values(dense.attributes)].every((a) => Buffer.compare(Buffer.from(three.get(a).buffer.bytes), Buffer.from(a.array.buffer)) === 0), `${sent} ${torn}`);
const plainOne = big(Float32Array, 10, 3); three.update(plainOne, 1);
check('and every other buffer goes the way it always went', three.get(plainOne).buffer.bytes.length === 120 && made.filter((b) => b.gone).length === 1);
// New Year's Eve over Times Square: the ball burns from the 26th, comes down in the last minute, stands below at midnight, and goes back up.
const { DROP_M, newYear, zoneOf } = await import('../../lib/fly/finish/city/new-year.js'), eve = (iso, zone = -5) => newYear(Date.parse(iso), zone), ny = zoneOf(-73.98);
check('the ball burns from 26 December', ny === -5 && eve('2026-12-25T23:59:00-05:00').light < 0.2 && eve('2026-12-26T00:01:00-05:00').light === 1 && eve('2026-12-26T00:01:00-05:00').down === 0 && eve('2027-07-04T12:00:00-05:00').light < 0.2);
const half = eve('2026-12-31T23:59:30-05:00'), after = eve('2027-01-01T00:10:00-05:00');
check('it comes down in the last minute of the year, by the clock of the place', half.to === 30 && half.year === 2027 && half.down === DROP_M / 2 && after.down === DROP_M && after.year === 2027 && eve('2027-01-01T02:00:00-05:00').down === 0 && eve('2027-01-01T00:00:10+09:00', zoneOf(139.7)).to === -10);

// From high up one sees roofs: the box of a small house knows that it is one, whatever its walls wear.
const vertexOf = (await import('../../lib/fly/finish/city/material.js')).createCityMaterial({ distant: true, instanceCoverage: true });
{ const { ShaderLib } = await import('three'), t = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader, uniforms: {} }; vertexOf.onBeforeCompile(t, {});
  const stands = readFileSync(path.join(ROOT, 'lib/fly/toy-world/worker/sat-skyline-stand-ins.js'), 'utf8');
  check('a far small house has the roof of its country, not the colour of its walls', t.vertexShader.includes('vCityTint = cityShingle(') && t.vertexShader.includes('cityRoof(cOf,') && stands.includes('gnd[m*4+1] = style.family')); }

console.log(bad ? `${bad} FAILED` : 'city: all checks pass');
process.exit(bad ? 1 : 0);
