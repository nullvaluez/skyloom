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
const country = buildLights(made([]), { m: 14, led: true, seed: [7, 7], far: true });
const seen = Array.from({ length: country.count }, (_, i) => point(country, i)).filter((p) => p.what & SEEN);
assert.ok(seen.length > 100 && seen.every((p) => z(p) < 1312), `${seen.length} places for a light on the land, none at sea`);
// One light in 256 has the dice 0, and over dark land the satellite saw nothing: such a light is out. It must not become 0 / 0, which the lens spreads over the horizon as black dots.
assert.ok(seen.some((p) => p.dice === 0), 'some places have the dice 0');
const rules = [...CARPET_VERTEX.matchAll(/if \(([^()]*)\) return; own \/= much;/g)];
assert.ok(rules.length === 2 && rules.every(([, rule]) => new Function('own', 'much', `return ${rule}`)(0, 0)), 'a light with the dice 0 where nothing is seen is out');
console.log(`PASS  land carpet: ${town.lamps} lamps and ${cars} cars in ${rows} rows of a suburb, none on water`);
