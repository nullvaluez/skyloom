/** LAND: the cars of real tiles as they are played back: Lower Manhattan, and Interstate 71 north of Columbus. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { gunzipSync } from 'node:zlib';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { buildKit, shareGrid } from '../../lib/fly/finish/land/kit-build.js';
import { UNIT } from '../../lib/fly/finish/land/kit-format.js';
import { regionAt } from '../../lib/fly/finish/land/region.js';
import { BACK, CYCLE, ENDS, FRAMES, KIND_OF, LAMP, ROW, SIGNAL, STRIDE, TRACK } from '../../lib/fly/finish/land/traffic-lanes.js';
import { VEHICLES, vehicleTexture } from '../../lib/fly/finish/land/vehicle-models.js';

register('../_node-resolve.mjs', import.meta.url);
const SHADERS = await import('../../lib/fly/finish/land/traffic-shaders.js');

const metres = (y) => (40075016.7 / 2 ** 14 / 4096) * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** 14))));
function drive(name, lat, lon, more = {}) {
  const m = metres(Number(name.split('-')[3])), vt = () => new VectorTile(new PbfReader(gunzipSync(fs.readFileSync(new URL(`./fixtures/${name}.pbf.gz`, import.meta.url))))), g = shareGrid(vt(), m);
  const t = buildKit(vt(), { m, full: true, region: { ...regionAt(lat, lon), ...more }, grids: Array(9).fill(g), tile: name.split('-').slice(2).map(Number) }).traffic();
  const cars = Array.from({ length: t.rows.length / ROW }, (_, i) => {
    const [first, n, step, side, dice, kind, lag, flags] = t.rows.subarray(i * ROW, (i + 1) * ROW), film = t.track.subarray(i * STRIDE, (i + 1) * STRIDE);
    return { first, n, step, whole: n * step, side, dice, kind, lag, flags, at: (f) => (film[f + 1] ? film[f + 1] / TRACK.scale - TRACK.before : NaN) };
  });
  return { ...t, cars, still: Array.from({ length: t.still.length / ROW }, (_, i) => t.still.subarray(i * ROW, (i + 1) * ROW)), u: UNIT / m };
}
const city = drive('battery-14-4823-6160', 40.7, -74), road = drive('i71-14-4415-6194', 40.14, -82.97);

for (const [name, t] of [['city', city], ['road', road]]) {
  const next = new Map(t.cars.map((c) => [`${c.first}/${c.side}/${c.flags & BACK}/${c.dice}/${c.kind}/${c.lag}`, c]));
  for (const c of t.cars) {
    for (let f = 0; f < FRAMES; f++) { const d = c.at(f + 1) - c.at(f); if (Number.isFinite(d)) assert.ok(d > -0.7 && d < 36 * (CYCLE / FRAMES), `${name}: a car moves ${d.toFixed(1)} m in one frame`); }
    // The picture of the last moment is the first of the next cycle.
    const after = next.get(`${c.first}/${c.side}/${c.flags & BACK}/${c.dice}/${c.kind}/${c.lag + 1}`);
    if (after && Number.isFinite(c.at(FRAMES)) && Number.isFinite(after.at(0)) && !(c.flags & 16)) assert.ok(Math.abs(c.at(FRAMES) - after.at(0)) < 0.2, `${name}: a car jumps ${(c.at(FRAMES) - after.at(0)).toFixed(1)} m at the turn of the cycle`);
  }
  // Nobody drives through the car ahead.
  let pairs = 0, touch = 0;
  for (const f of [3, 17, 31, 44, 58]) {
    const lanes = new Map();
    for (const c of t.cars) if (Number.isFinite(c.at(f)) && c.kind !== KIND_OF.trailer && c.kind !== KIND_OF.tractor) { const key = `${c.first}/${c.flags & BACK}/${Math.round(c.side / 1.6)}`; (lanes.get(key) ?? lanes.set(key, []).get(key)).push(c); }
    for (const lane of lanes.values()) { lane.sort((a, b) => b.at(f) - a.at(f)); for (let i = 1; i < lane.length; i++) if (Math.abs(lane[i].side - lane[i - 1].side) < 1.2) { pairs++; if (lane[i - 1].at(f) - lane[i].at(f) < (VEHICLES[lane[i].kind].long + VEHICLES[lane[i - 1].kind].long) / 2 - 0.4) touch++; } }
  }
  assert.ok(pairs > 300 && touch / pairs < 0.01, `${name}: ${touch} of ${pairs} pairs touch`);
}

// In a city many wait at the lights, on the interstate nobody does; heavy lorries drive there, buses in the city.
const share = (t, test) => { const here = t.cars.filter((c) => c.at(20) >= 0 && c.at(20) <= c.whole); return here.filter(test).length / here.length; }, stands = (c) => Math.abs(c.at(21) - c.at(20)) < 0.4;
assert.ok(share(city, stands) > 0.12 && share(city, stands) < 0.55, `standing in the city: ${share(city, stands).toFixed(2)}`);
assert.ok(share(road, stands) < 0.12, `standing on the road: ${share(road, stands).toFixed(2)}`);
assert.ok(road.cars.some((c) => c.kind === KIND_OF.trailer) && city.cars.some((c) => c.kind === KIND_OF.bus));
// The interstate carries far more than the streets beside it, and runs over its bridges.
const lanes = new Map(); for (const c of road.cars) lanes.set(c.first, (lanes.get(c.first) ?? 0) + 1);
assert.ok(Math.max(...lanes.values()) > 60, 'a dense motorway');
assert.ok(road.points.some((v, i) => i % 3 === 2 && v > 300), 'its bridges are known');

// A motorway goes on beyond the tile: what leaves one comes in the next at the same moment, at the same place.
const north = drive('i71-14-4415-6193', 40.15, -82.97), passes = (t, end) => t.cars.filter((c) => c.whole > 900 && c.kind !== KIND_OF.trailer && lanes.size).flatMap((c) => {
  const s = end ? c.whole : 0, i = (c.first + (end !== !!(c.flags & BACK) ? c.n : 0)) * 3, y = t.points[i + 1];
  for (let f = 0; f < FRAMES; f++) if (c.at(f) < s && c.at(f + 1) >= s) return [{ x: t.points[i], y, side: c.side, t: ((f + (s - c.at(f)) / (c.at(f + 1) - c.at(f))) * CYCLE) / FRAMES }];
  return [];
});
const leave = passes(north, true).filter((c) => c.y > 28600), come = passes(road, false).filter((c) => c.y < 60), gaps = leave.flatMap((a) => { const l = come.filter((b) => Math.abs(b.x - a.x) < 60 && Math.abs(b.side - a.side) < 0.7).map((b) => Math.abs(((b.t - a.t + CYCLE * 1.5) % CYCLE) - CYCLE / 2)); return l.length > 20 ? [Math.min(...l)] : []; }).sort((a, b) => a - b);
assert.ok(gaps.length > 60 && gaps[Math.floor(gaps.length * 0.8)] < 0.35, `cars at the edge: ${gaps.length}, ${gaps[Math.floor(gaps.length * 0.8)]?.toFixed(2)} s apart`);

// The right side of the road: cars that drive along their way keep right of its middle, in Britain left.
const keeps = (t) => { const two = t.cars.filter((c) => t.cars.some((o) => o.first === c.first && (o.flags & BACK) !== (c.flags & BACK))); return two.filter((c) => (c.flags & BACK ? -c.side : c.side) > 0).length / two.length; };
assert.ok(keeps(city) > 0.99, `right: ${keeps(city)}`); assert.ok(keeps(drive('battery-14-4823-6160', 40.7, -74, { left: true })) < 0.01, 'left');

// Two streets never have green at once: signals of one junction that look across each other.
const signals = city.still.filter((r) => Math.floor(r[4]) === SIGNAL); let checked = 0, both = 0;
assert.ok(signals.length > 60 && city.still.some((r) => Math.floor(r[4]) === LAMP), 'signals and lamps');
for (const a of signals) for (const b of signals) if (a !== b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 24 * city.u && Math.abs(a[2] * b[2] + a[3] * b[3]) < 0.35) {
  checked++; const go = (r, t) => (((t - r[5]) % CYCLE) + CYCLE) % CYCLE < r[7]; let s = 0; for (let t = 0; t < CYCLE; t++) if (go(a, t) && go(b, t)) s++; if (s > 2) both++;
}
assert.ok(checked > 40 && both / checked < 0.12, `${both} of ${checked} crossing pairs are green together`);

// Models: every kind at every level, facing out, inside its measures.
for (const level of [0, 1, 2]) {
  const { texture: { image }, count, triangles } = vehicleTexture(level); assert.equal(triangles.length, VEHICLES.length);
  VEHICLES.forEach((v, k) => { let far = 0; for (let i = 0; i < triangles[k] * 3; i++) { const o = (k * count + i) * 4; far = Math.max(far, Math.abs(image.data[o]) - v.wide / 2 - 0.2, Math.abs(image.data[o + 2]) - v.long / 2 - 0.1, image.data[o + 1] - (v.mast ?? v.high) - 0.35); } assert.ok(far <= 0, `${v.name} level ${level} sticks out ${far.toFixed(2)} m`); });
}
// Numbers written into the shaders are numbers.
for (const text of [SHADERS.STATE, SHADERS.COUNT, SHADERS.GATHER.vertexShader, SHADERS.CAR_GLSL, SHADERS.LAMP_GLSL]) assert.ok(!/\d\.\d*\.|NaN|undefined/.test(text));
assert.equal(ENDS, 2);
console.log(`PASS  land traffic: ${city.cars.length} films in Lower Manhattan (${(share(city, stands) * 100).toFixed(0)} % waiting, ${Math.round(city.ms)} ms), ${road.cars.length} round Interstate 71, ${signals.length} signals`);
