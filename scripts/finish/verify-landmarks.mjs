/** Checks of FINISH_LANDMARKS: the material still fits the city's text, the shipped files hold every site, shapes face outwards. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { inflateRawSync } from 'node:zlib';
globalThis.window = { __flyFinishCityOverride: { enabled: true }, location: { search: '' }, localStorage: { getItem: () => null } };
register('../_node-resolve.mjs', import.meta.url);

const { ShaderLib, UniformsUtils } = await import('three');
const { createLandmarkMaterial, createLandmarkDepth, placeUniforms, SLOTS } = await import('../../lib/fly/finish/landmarks/material.js');
const { PLACES, SITES } = await import('../../lib/fly/finish/landmarks/sites.js');
const { FACADES, PLAIN } = await import('../../lib/fly/finish/landmarks/surfaces.js');
const { dropOutlines, landmarkTakes, replaces } = await import('../../lib/fly/finish/landmarks/outlines.js');
const { empireState } = await import('../../lib/fly/finish/landmarks/night.js');
const { Kit, cross, dot, sub, unit } = await import('../../art/finish/landmarks/kit.mjs');

// 1. Every line of the city's shader that landmarks replace is still there (once() throws otherwise).
const shader = (lib) => ({ uniforms: UniformsUtils.clone(ShaderLib[lib].uniforms), vertexShader: ShaderLib[lib].vertexShader, fragmentShader: ShaderLib[lib].fragmentShader });
const lit = shader('physical'), material = createLandmarkMaterial(placeUniforms(1.3));
material.onBeforeCompile(lit, {});
assert.ok(lit.vertexShader.includes('uLmSite[lmSlot]') && lit.fragmentShader.includes('uPlain['), 'landmark text is in the shader');
createLandmarkDepth(placeUniforms(1.3)).onBeforeCompile(shader('depth'));

// 2. The shipped files hold every site, and its bytes are where the head says.
const root = new URL('../../public/finish/landmarks/', import.meta.url), index = JSON.parse(readFileSync(new URL('places.json', root)));
for (const place of Object.keys(PLACES)) {
  const sites = SITES.filter((s) => s.place === place && s.enabled !== false);
  assert.ok(sites.length * 3 <= SLOTS, `${place}: more landmarks than slots`);
  if (!sites.length) continue; // built, not shown yet
  const file = inflateRawSync(readFileSync(new URL(index[place], root))), n = file.readUInt32LE(4), head = JSON.parse(file.subarray(8, 8 + n));
  assert.equal(file.toString('latin1', 0, 4), 'LMK1');
  for (const s of sites) {
    const mark = head.find((l) => l.id === s.id);
    assert.ok(mark, `${s.id} is not in ${index[place]}`);
    for (const l of mark.levels) assert.ok(l.indices > 0 && 8 + n + mark.base + l.i[0] + l.i[1] <= file.length, `${s.id}: level beyond the file`);
    if (s.foot === 'ground') assert.ok(Number.isFinite(mark.ground), `${s.id}: its file does not know how high it stands`);
    if (s.height) assert.ok(Math.abs(mark.box[4] - s.height) < 3, `${s.id}: ${mark.box[4]} m tall, not ${s.height}`);
    assert.ok(mark.solids.length && mark.solids.every((q) => q.indices > 0), `${s.id}: nothing to hit`);
  }
}
const pack = JSON.parse(readFileSync(new URL('sheets/pack.json', root)));
for (const name of [...FACADES.flatMap((f) => (f.like ? [] : [`${f.name}-shaft`, `${f.name}-trim`])), ...PLAIN.map((p) => p.name)]) assert.ok(pack.names.includes(name), `no picture for ${name}`);
for (const m of Object.values(pack.maps)) for (const f of m.files) assert.ok(existsSync(new URL(`sheets/${f}`, root)));

// 3. Shapes: triangles run the way their normals say, also turned and mirrored.
for (const make of [(k) => k.box(2, 3, 4, [0, 0, 0], { bottom: true }), (k) => k.beam([0, 0, 0], [4, 3, 1], 0.2, 0.3, { ends: true }), (k) => k.lathe([[3, 0], [2, 4], [0, 4]]), (k) => k.plate([[-3, 0], [3, 0], [3, 6], [-3, 6]], [[[-1, 1], [1, 1], [1, 3], [-1, 3]]], 1)]) for (const mirror of [false, true]) {
  const k = new Kit(0); k.use({ sheet: 'plain' }); k.at([3, 1, 2], 40, () => make(k), mirror);
  for (let i = 0; i < k.I.length; i += 3) { const p = [0, 1, 2].map((j) => k.P.slice(k.I[i + j] * 3, k.I[i + j] * 3 + 3)), g = cross(sub(p[1], p[0]), sub(p[2], p[0])); if (Math.hypot(...g) > 1e-9) assert.ok(dot(unit(g), k.N.slice(k.I[i] * 3, k.I[i] * 3 + 3)) > 0, 'a face looks inwards'); }
}

// 4. Mapped outlines: the tower and the bridge piers go, a neighbour stays.
const site = (id) => SITES.find((s) => s.id === id);
assert.ok(replaces(site('empire-state'), -1.5, 1.1) && !replaces(site('empire-state'), -72.7, -23.4));
assert.ok(replaces(site('brooklyn-bridge'), -167.6, -176.3) && !replaces(site('brooklyn-bridge'), 120, -300));
const item = (x, y) => ({ polys: [{ outer: [{ x: x - 1, y }, { x: x + 1, y }] }] }), n = 2 ** 14, s = site('one-wtc'), fx = ((s.lon + 180) / 360) * n, fy = ((1 - Math.asinh(Math.tan(s.lat * Math.PI / 180)) / Math.PI) / 2) * n;
const items = [item((fx % 1) * 4096, (fy % 1) * 4096), item((fx % 1) * 4096 + 400, (fy % 1) * 4096)];
dropOutlines(items, { z: 14, x: Math.floor(fx), y: Math.floor(fy), extent: 4096 });
assert.equal(items.length, 1);
// HOMES reads the map itself: the seats of MetLife Stadium became houses with gables on its field.
const bowl = site('metlife-stadium'), bx = ((bowl.lon + 180) / 360) * n, by = ((1 - Math.asinh(Math.tan(bowl.lat * Math.PI / 180)) / Math.PI) / 2) * n, takes = landmarkTakes(14, Math.floor(bx), Math.floor(by));
assert.ok(takes((bx % 1) * 4096, (by % 1) * 4096) && !takes((bx % 1) * 4096 + 400, (by % 1) * 4096) && landmarkTakes(14, 3000, 8000) === null);

// 5. The Empire State Building: red over green at Christmas, white on an ordinary day.
const [upper, mast] = empireState(12, 24), [plain] = empireState(8, 12);
assert.ok(upper[0] > 4 * upper[1] && mast[1] > 4 * mast[0] && Math.min(...plain) > 0.8);

// 6. A landmark stands at its measured height from the start: a coarse tile does not lift it, a fine one moves it within seconds.
const { settle } = await import('../../lib/fly/finish/landmarks/engine.js'), tower = { site: {}, y: 12 };
for (let i = 0; i < 60; i++) settle(tower, { elev: 312, tileZ: 8 }, 1 / 60);
assert.equal(tower.y, 12);
for (let i = 0; i < 240; i++) settle(tower, i % 60 ? null : { elev: 18, tileZ: 14 }, 1 / 60);
assert.ok(Math.abs(tower.y - 18) < 0.05);

// 7. One flies under every bridge and into none of its openings' walls: the finished shapes, through the game's own contact test.
const { createContacts } = await import('../../lib/fly/finish/landmarks/contact.js'), { buildingHit } = await import('../../lib/fly/building-contact.js'), { bridgeLine } = await import('../../lib/fly/finish/landmarks/bridge-line.js'), { Vector3 } = await import('three');
const CABLES = ['brooklyn-bridge', 'verrazzano', 'manhattan-bridge', 'williamsburg-bridge', 'george-washington-bridge', 'rainbow-bridge', 'bay-west', 'bay-yerba-buena', 'bay-tower']; let hung = 0;
for (const s of SITES.filter((q) => q.line && q.enabled !== false && q.id !== 'bay-approach' && (q.id === 'tower-bridge' || !['columbus', 'paris', 'london'].includes(q.place)))) { // the bridges of the Scioto, the Seine and the Thames hang ten metres over them, the Bay Bridge's western viaduct stands over streets: nobody is sent under those
  const file = inflateRawSync(readFileSync(new URL(index[s.place], root))), n = file.readUInt32LE(4), bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.length), mark = JSON.parse(file.subarray(8, 8 + n)).find((l) => l.id === s.id), b = bridgeLine(s.id);
  const R = 6378137, x = R * s.lon * Math.PI / 180, z = -R * Math.asinh(Math.tan(s.lat * Math.PI / 180)), contacts = createContacts({ file: { bytes, start: 8 + n }, k: b.k, x, z, items: [{ site: s, mark, level: 0, distance: 0, x: 0, y: 0, z: 0 }] });
  const fly = (p, heading, y, y1 = y) => { const h = (heading * Math.PI) / 180, l = 90 * b.k, from = new Vector3(p.x - Math.sin(h) * l, y, p.z + Math.cos(h) * l), to = new Vector3(p.x + Math.sin(h) * l, y1, p.z - Math.cos(h) * l), columns = []; contacts.collect(columns, p.x, p.z, 200 * b.k, -Infinity, true); return Math.min(1, ...columns.map((c) => buildingHit(from, to, c))); };
  if (s.id === 'tower-bridge') { // over its road and under its footways, between the two towers
    const heading = (s.yaw + 540) % 360; assert.deepEqual([27, 42, 10].map((y) => fly({ x, z }, heading, y) === 1), [true, false, false], 'one flies through Tower Bridge'); continue;
  }
  assert.ok(b.openings.length && b.openings[0].width > (s.id === 'bay-skyway' ? 120 : 150), `${s.id}: no way under it`);
  if (CABLES.includes(s.id)) { // a third of the way out from the middle the hangers stand high over the road
    const o = b.openings[0], near = (at) => b.stations.reduce((a, q) => (at(q) < at(a) ? q : a)), mid = near((q) => Math.hypot(q.x - o.x, q.z - o.z)), side = near((q) => Math.abs(q.s - mid.s - (s.id === 'bay-tower' ? -0.33 : 0.33) * o.width)); // with a single tower, towards it
    assert.ok(fly(side, o.heading, side.road + 9) < 1, `${s.id}: one flies through its hangers`); assert.equal(fly(side, o.heading, side.road + 160), 1); hung++;
  }
  for (const o of b.openings) { assert.equal(fly(o, o.heading, o.soffit - 9), 1, `${s.id}: something hangs in its ${o.width} m opening`); const here = b.stations.filter((q) => q.soffit).reduce((a, q) => (Math.hypot(q.x - o.x, q.z - o.z) < Math.hypot(a.x - o.x, a.z - o.z) ? q : a)); assert.ok(s.line.lane || fly(here, o.heading, here.soffit - 40, here.soffit + 43) < 1, `${s.id}: one can climb through its deck`); } // lane: two decks with a real gap between them
}
assert.equal(hung, CABLES.length);

// 8. The hands of a clock stand at the local hour, seen from outside.
{
  const { Place } = await import('../../lib/fly/finish/landmarks/engine.js'), site = { hand: 'minute', yaw: 6.3 }, sent = [], a = ((site.yaw + 90) * Math.PI) / 180, out = [-Math.sin(a), Math.cos(a)];
  const it = { site, hands: [[0, new Float32Array([out[0] * 7, 4, out[1] * 7]), new Int32Array(6)]] };
  Place.prototype.point.call({ buffers: [{ write: (_, p) => sent.push([...p]) }, { write() {} }] }, it, { hour: 9.25, month: 1 });
  const [x, y, z] = sent[0];
  assert.ok(Math.abs(y) < 1e-4 && Math.abs(x * out[1] - z * out[0] - 4) < 1e-3, 'a quarter past points to the right');
}
// 8b. The lamps of a landmark go by the clocks of its town: the tower of Paris sparkles at the stroke of twelve, New York changes its colours then, and the windows of the homes stay lit that night, and only that night, until three.
{
  const { landmarkClock } = await import('../../lib/fly/finish/landmarks/night.js'), { holyNight, yearsNight } = await import('../../lib/fly/finish/homes/nights.js'), was = globalThis.window; globalThis.window = {};
  const at = (lat, lon, utc) => { window.__flySunOverride = Date.parse(utc); return landmarkClock({ geo: { x: lon, y: lat } }); };
  for (const [name, lat, lon, midnight] of [['Paris', 48.858, 2.294, '2026-12-31T23:00:00Z'], ['New York', 40.748, -73.986, '2027-01-01T05:00:00Z'], ['Tokyo', 35.659, 139.745, '2026-12-31T15:00:00Z'], ['Sydney', -33.857, 151.215, '2026-12-31T13:00:00Z']]) {
    const t = Date.parse(midnight), say = (s) => at(lat, lon, new Date(t + s * 1000).toISOString()), before = say(-20), after = say(20);
    assert.ok(before.month === 12 && before.day === 31 && !before.sparkle && before.hour > 23.9, `${name}, twenty seconds before twelve: ${JSON.stringify(before)}`);
    assert.ok(after.month === 1 && after.day === 1 && after.sparkle === 1 && after.hour < 0.1, `${name}, twenty seconds after twelve: ${JSON.stringify(after)}`);
    assert.equal(say(301).sparkle, 0, `${name}: five minutes, not longer`);
  }
  const ohio = (utc) => yearsNight(Date.parse(utc), -5); assert.deepEqual(['2026-12-31T22:59:00Z', '2026-12-31T23:01:00Z', '2027-01-01T07:59:00Z', '2027-01-01T08:01:00Z', '2026-12-31T06:00:00Z'].map(ohio), [false, true, true, false, false]);
  assert.ok(holyNight(Date.parse('2026-12-25T06:00:00Z'), -83) && !holyNight(Date.parse('2027-01-01T06:00:00Z'), -83)); globalThis.window = was;
}
// 9. Nobody draws a place that is gone. Others keep its mesh on lists of their own and ask for its parent: LAND's look down
// on the decks (land/decks.js) went on drawing three cities without their buffers after as many jumps.
{
  const { Place } = await import('../../lib/fly/finish/landmarks/engine.js'), { DeckHeights } = await import('../../lib/fly/finish/land/decks.js'), { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js'), { Group, Scene } = await import('three');
  const freed = new Set(), nothing = () => null; class Card { createBuffer() { return {}; } deleteBuffer(b) { freed.add(b); } }
  for (const k of ['bindBuffer', 'bufferData', 'bufferSubData', 'bindVertexArray', 'createVertexArray', 'deleteVertexArray', 'getParameter', 'getExtension', 'clearBufferfv']) Card.prototype[k] = nothing;
  await MeshoptDecoder.ready;
  const file = inflateRawSync(readFileSync(new URL(index.columbus, root))), n = file.readUInt32LE(4), bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.length), scene = new Scene(), parent = new Group(), card = new Card(); scene.add(parent);
  const place = new Place('columbus', { bytes, start: 8 + n, landmarks: JSON.parse(file.subarray(8, 8 + n)) }, parent, card); place.unpack(Infinity); place.mesh.visible = true;
  const all = [...place.group.children], buffers = (g) => [g.index, ...Object.values(g.attributes)].map((a) => a.buffer ?? a.data?.buffer).filter(Boolean); let drawn = 0, ghosts = 0;
  const renderer = { getContext: () => card, getRenderTarget: nothing, setRenderTarget: nothing, getClearAlpha: () => 0, getClearColor: nothing, setClearColor: nothing, state: { buffers: { color: { setMask: nothing } } }, render: ({ children }) => { for (const { geometry: g } of children) { drawn++; if (buffers(g).some((b) => freed.has(b))) ghosts++; } } };
  const decks = new DeckHeights(), look = (now, x) => decks.update({ renderer, scene, anchor: { x: 0, z: 0 }, eye: { x, y: 300, z: 0 }, k: 1.3, now });
  look(2, 0);
  assert.equal(drawn, 1, 'the decks of a standing place are looked at');
  place.dispose();
  look(4, 9e5);
  assert.ok(freed.size >= 3 && ghosts === 0, 'a place is drawn after its buffers are gone');
  assert.ok(all.length >= 2 && all.every((m) => !m.parent), 'a mesh of a place that is gone still has a parent');
}
console.log('landmarks: ok');
