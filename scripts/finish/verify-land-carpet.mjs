/** LAND: the points of a town's lights at night (carpet-build.js), out of a real z12 tile north of Columbus and a made-up harbour. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { gunzipSync } from 'node:zlib';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';

register('../_node-resolve.mjs', import.meta.url);
const { CAP, CAR, FIRST, FLOW, LAST, SEEN, SPAN, buildLights } = await import('../../lib/fly/finish/land/carpet-build.js'), { CARPET_VERTEX, ROWS, SLOTS, TILES, WIDTH } = await import('../../lib/fly/finish/land/carpet-shader.js');

const y = 1548, m = (40075016.7 / 4096 / 4096) * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 4096)))), unit = (4096 * m) / SPAN;
const vt = () => new VectorTile(new PbfReader(gunzipSync(fs.readFileSync(new URL('./fixtures/columbus-12-1102-1548.pbf.gz', import.meta.url)))));
const town = buildLights(vt(), { m, led: false, seed: [1102, y] }), again = buildLights(vt(), { m, led: false, seed: [1102, y] });
const point = (b, i) => ({ x: b.at[i * 4], z: b.at[i * 4 + 1], dx: b.at[i * 4 + 2], dz: b.at[i * 4 + 3], early: b.look[i * 4], light: b.look[i * 4 + 1], what: b.look[i * 4 + 2], dice: b.look[i * 4 + 3] });

// The same tile gives the same lights: a town seen again is the same town.
assert.deepEqual(town, again);
assert.ok(town.count > 8000 && town.count <= CAP && town.lamps < town.count, `${town.count} points, ${town.lamps} of them lamps`);
assert.equal(ROWS * WIDTH, CAP); assert.ok(SLOTS > TILES);
for (let i = 0; i < town.count; i++) { const p = point(town, i); assert.ok(Math.min(p.x, p.z) > -130 && Math.max(p.x, p.z) < SPAN + 130 && p.light > 0, `point ${i} lies in its tile and shines`); assert.equal(!!(p.what & CAR), i >= town.lamps); }

// A row of cars: each place says where the next one is, so that a car that has got there stands where the next one stood.
let rows = 0, cars = 0;
for (let i = town.lamps; i < town.count; i++) {
  const p = point(town, i), far = Math.hypot(p.dx, p.dz) * unit; cars++; if (p.what & FIRST) rows++;
  assert.ok(far > 1 && far < FLOW[p.what & 3][0] * 1.7, `car ${i} drives ${far.toFixed(0)} m to the next place`);
  if (p.what & LAST) continue;
  const q = point(town, i + 1); assert.ok(!(q.what & FIRST) && Math.abs(p.x + p.dx - q.x) < 3 && Math.abs(p.z + p.dz - q.z) < 3, `car ${i} arrives where the next one was`);
}
assert.ok(rows > 20 && cars > rows * 5, `${cars} cars in ${rows} rows`);

// Thinned out for a far view, half of the lamps stay half of the lamps, and those of the big roads are the last to go.
const lamps = Array.from({ length: town.lamps }, (_, i) => point(town, i)), left = (share) => lamps.filter((p) => p.early <= share * 255).length / lamps.length;
assert.ok(left(0.5) > 0.25 && left(0.5) < 0.75 && left(0.1) < 0.35 && left(0.1) > 0.02, `half: ${left(0.5).toFixed(2)}, a tenth: ${left(0.1).toFixed(2)}`);

// A harbour: a yard of a kilometre whose southern half is water, a street that ends on a bridge half a kilometre long.
const ring = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]].map(([x, y]) => ({ x, y }));
const layer = (list) => ({ length: list.length, feature: (i) => ({ type: list[i].type, properties: list[i].props, loadGeometry: () => list[i].rings }) });
const made = (props, m2 = 2) => ({ layers: {
  landuse: layer([{ type: 3, props: { class: 'industrial' }, rings: [ring(1000, 1000, 1600, 1600)] }]), water: layer([{ type: 3, props: {}, rings: [ring(0, 1300, 4096, 4096)] }]),
  transportation: layer([{ type: 2, props: { class: 'primary' }, rings: [[{ x: 500, y: 300 }, { x: 500, y: 1250 }]] }, { type: 2, props: { class: 'primary', brunnel: 'bridge' }, rings: [[{ x: 500, y: 1250 }, { x: 500, y: 1250 + 500 / m2 }]] }, ...props]),
} });
const side = 2, port = buildLights(made([]), { m: side, led: true, seed: [7, 7] }), z = (p) => (p.z / SPAN) * 4096;
const all = Array.from({ length: port.count }, (_, i) => point(port, i));
assert.ok(all.length > 40 && all.every((p) => z(p) < 1312), 'nothing shines on the water, neither from the yard nor from a long bridge');
// A highway alone in a desert and a track off it: no lamp stands there, a house shines only where the satellite saw light, and a car comes now and then. In the suburb they are many.
const lonely = buildLights({ layers: { transportation: layer([{ type: 2, props: { class: 'trunk' }, rings: [[{ x: 10, y: 900 }, { x: 4080, y: 2300 }]] }, { type: 2, props: { class: 'minor' }, rings: [[{ x: 2000, y: 1585 }, { x: 2300, y: 4000 }]] }]) } }, { m: 2.2, led: true, seed: [5, 5] });
const there = Array.from({ length: lonely.count }, (_, i) => point(lonely, i)), often = Array.from({ length: town.count - town.lamps }, (_, i) => point(town, town.lamps + i).early / 255), usual = often.reduce((a, b) => a + b, 0) / often.length;
assert.ok(there.length > 200 && there.every((p) => (p.what & CAR ? p.early <= 4 : p.what & SEEN)) && usual > 0.25 && usual < 0.9, `${there.length} points along a lonely road, ${there.filter((p) => !(p.what & (CAR | SEEN))).length} of them lamps; in town every ${(1 / usual).toFixed(1)}th place of a car is taken`);
const country = buildLights(made([]), { m: 14, led: true, seed: [7, 7], far: true });
const seen = Array.from({ length: country.count }, (_, i) => point(country, i)).filter((p) => p.what & SEEN);
assert.ok(seen.length > 100 && seen.every((p) => z(p) < 1312), `${seen.length} places for a light on the land, none at sea`);
// One light in 256 has the dice 0, and over dark land the satellite saw nothing: such a light is out. It must not become 0 / 0, which the lens spreads over the horizon as black dots.
assert.ok(seen.some((p) => p.dice === 0), 'some places have the dice 0');
const rules = [...CARPET_VERTEX.matchAll(/if \(([^()]*)\) return; own \/= much;/g)];
assert.ok(rules.length === 2 && rules.every(([, rule]) => new Function('own', 'much', `return ${rule}`)(0, 0)), 'a light with the dice 0 where nothing is seen is out');
// Dawn over New York, 26 December, 12:12 UTC, 3,730 m: the near lamps still burn, so the far ones do; the satellite's pattern, which knows neither streets nor water, stays away at every height of the sun.
const { lampsLit, townLights } = await import('../../lib/fly/finish/land/night-palette.js'), { createCinemaEnvironment, evaluateCinemaEnvironment } = await import('../../lib/fly/cinema-environment.js');
for (let el = -14; el <= 1; el += 0.25) {
  const e = evaluateCinemaEnvironment(createCinemaEnvironment(), { sinEl: Math.sin((el * Math.PI) / 180), az: 2 }, {}), low = townLights(e, 3730, true);
  assert.equal(low.own, 1, `the sun at ${el} degrees: the made-up streets give way`);
  if (lampsLit(e) > 0.5) assert.ok(low.night > 0.08, `the sun at ${el} degrees: near lamps burn, far ones too (${low.night.toFixed(2)})`);
}
assert.equal(townLights({ sunDir: [1, 0.1, 0], night: 0 }, 3730, true).night, 0, 'by day nothing burns'); assert.equal(townLights({ sunDir: [0, -1, 0], night: 1 }, 3730, false).own, 0, 'without a map of the ground the satellite has to do'); assert.equal(townLights({ sunDir: [0, -1, 0], night: 1 }, 15000, true).own, 0, 'from 14 km the satellite tells of the country');
// There its lamps must not stand in the sea: the wide map says how much of each cell is land, and the satellite's picture takes it over.
assert.ok(country.land?.length === 128 * 128, 'a wide tile tells its land'); const row = (r) => country.land[r * 128 + 64]; assert.ok(row(20) === 255 && row(60) === 0 && row(127) === 0, 'land in the north, water in the south');
const { NightLightsAtlas } = await import('../../lib/fly/night-lights-atlas.js'), atlas = new NightLightsAtlas({}, { maxZoom: 8, tileSize: 256, background: [0, 0, 0], url: () => '' });
atlas.locate(0, 0); const slot = atlas.slots.findIndex((q) => q.tx === 128 && q.ty === 128), lit = new Uint8Array(256 * 256 * 4).fill(200), alpha = (x, yy) => atlas.texture.image.data[((Math.floor(slot / 4) * 256 + yy) * 1024 + (slot % 4) * 256 + x) * 4 + 3];
atlas.land(9, 257, 256, country.land); atlas._write(slot, lit); atlas.slots[slot].state = 'ready'; // the north-eastern quarter; its light came after it
assert.ok(alpha(128 + 64, 20) === 255 && alpha(128 + 64, 100) === 0 && alpha(64, 100) === 255, 'the lights know the water of the quarter that is known, whichever comes first');
atlas.land(9, 256, 256, country.land); assert.ok(alpha(64, 100) === 0 && alpha(64, 200) === 255, 'and of the next one');
// The carpet tells them for every place, not only for the first one of the session: a slot that gets another tile has to tell it too.
{
  const { Vector3 } = await import('three'), { Carpet } = await import('../../lib/fly/finish/land/carpet.js'), sent = []; globalThis.Worker = class { postMessage(m) { sent.push(m); } };
  const c = new Carpet(), told = [], lights = { land: (z, tx, ty) => told.push(`${tx}/${ty}`) }, E = 40075016.7; c._write = () => {}; c.place([], true);
  const maps = Object.fromEntries(['uWfHeights', 'uWfNowAt', 'uWfWasAt', 'uWfGround', 'uWfReach'].map((q) => [q, { value: null }])), bend = { uBendCenter: { value: new Vector3() }, uBendK: { value: 0 } }; let now = 0;
  for (const [place, lon, lat] of [['New York', -74, 40.7], ['Rio de Janeiro', -43.2, -22.95], ['Hong Kong', 114.2, 22.3], ['New York again', -74, 40.7]]) {
    const x = (lon / 360) * E, z = (-Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * E) / (2 * Math.PI); told.length = 0;
    for (let f = 0; f < 600; f++) { c.update({ renderer: { getContext: () => ({}) }, maps, bend, anchor: { x, z }, eye: new Vector3(0, 900, 0), x, z, look: new Vector3(0, 0, -1), k: 1.3, ground: 0, lat, now: now += 1 / 30, dt: 1 / 30, night: 1, busy: 0.8, held: false, atlas: lights }); for (const m of sent.splice(0)) { c.busy--; c.landed.push({ key: m.key, count: 1, ms: 1, ...(m.zoom === 9 ? { land: new Uint8Array(128 * 128) } : {}) }); } }
    assert.ok(told.length === 9 && new Set(told).size === 9, `${place}: ${told.length} of the 9 wide tiles have told the lights where the water is`);
  }
}
console.log(`PASS  land carpet: ${town.lamps} lamps and ${cars} cars in ${rows} rows of a suburb (${(usual * 100).toFixed(0)} % of them there), none on water, none along a lonely road`);
