/** LAND: the street kit out of two real vector tiles, Lower Manhattan and a suburb of Columbus. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { buildKit, shareGrid } from '../../lib/fly/finish/land/kit-build.js';
import { KitGeometry } from '../../lib/fly/finish/land/canvas.js';
import { CELLS, KIND, STRIP, TILE_UNITS, UNIT, WALL } from '../../lib/fly/finish/land/kit-format.js';
import { regionAt } from '../../lib/fly/finish/land/region.js';
import { Underfoot } from '../../lib/fly/finish/land/underfoot.js';

const metres = (y) => (40075016.7 / 2 ** 14 / 4096) * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** 14))));
const open = (name) => { const y = Number(name.split('-')[3]); return { m: metres(y), vt: () => new VectorTile(new PbfReader(gunzipSync(fs.readFileSync(new URL(`./fixtures/${name}.pbf.gz`, import.meta.url))))) }; };
const build = (t, full, lat, lon) => { const g = shareGrid(t.vt(), t.m); return buildKit(t.vt(), { m: t.m, full, region: regionAt(lat, lon), grids: Array(9).fill(g) }); };
const rows = (p, size) => Array.from({ length: p.data.length / size }, (_, i) => p.data.subarray(i * size, (i + 1) * size));

const city = open('battery-14-4823-6160'), full = build(city, true, 40.7, -74.0), lite = build(city, false, 40.7, -74.0);
const strips = rows(full.strips, STRIP), u = UNIT / city.m;

// Layout: one range a z16 cell, painter's order inside it, every strip near its cell.
assert.equal(full.strips.at.length, CELLS * CELLS + 1);
assert.equal(lite.strips.at.length, 2);
for (let c = 0; c < CELLS * CELLS; c++) {
  const part = strips.slice(full.strips.at[c], full.strips.at[c + 1]), step = TILE_UNITS / CELLS, x = (c % CELLS) * step, y = Math.floor(c / CELLS) * step;
  assert.ok(part.every((r, i) => !i || r[6] >= part[i - 1][6]), `cell ${c} is in painter's order`);
  const pad = (r) => (r[4] / 200 + 2) * u;
  assert.ok(part.every((r) => Math.max(r[0], r[2]) + pad(r) >= x && Math.min(r[0], r[2]) - pad(r) <= x + step && Math.max(r[1], r[3]) + pad(r) >= y && Math.min(r[1], r[3]) - pad(r) <= y + step), `cell ${c} holds its own strips`);
}

// A street near a point: its width in metres and its lanes.
const lat = (d) => ((1 - Math.log(Math.tan((d * Math.PI) / 180) + 1 / Math.cos((d * Math.PI) / 180)) / Math.PI) / 2) * 2 ** 14 - 6160, lon = (d) => ((d + 180) / 360) * 2 ** 14 - 4823;
const roadAt = (la, lo) => {
  const p = [lon(lo) * TILE_UNITS, lat(la) * TILE_UNITS]; let best = null;
  for (const r of strips) if (r[6] === KIND.road) {
    const ex = r[2] - r[0], ey = r[3] - r[1], t = Math.min(1, Math.max(0, ((p[0] - r[0]) * ex + (p[1] - r[1]) * ey) / (ex * ex + ey * ey || 1))), d = Math.hypot(r[0] + ex * t - p[0], r[1] + ey * t - p[1]) / u;
    if (!best || d < best.d) best = { d, widthM: r[4] / 100, lanes: r[8] & 15 };
  }
  return best;
};
// Kerb to kerb, from the space between the walls: [place, latitude, longitude, least, most].
for (const [name, la, lo, least, most] of [
  ['Broadway at Trinity Church', 40.7081, -74.0113, 12, 20], ['Water Street', 40.7044, -74.0087, 11, 21],
  ['Church Street', 40.7115, -74.0104, 9, 19], ['Nassau Street', 40.7085, -74.0098, 4.5, 11], ['South End Avenue', 40.7105, -74.0163, 8, 15],
]) {
  const r = roadAt(la, lo);
  assert.ok(r.d < 25 && r.widthM >= least && r.widthM <= most, `${name}: ${r.widthM} m wide, ${r.d.toFixed(0)} m off`);
}

// What wheels find there, looked up as they come by: the answer does not hang on where the last question was asked.
{
  const world = 2 * Math.PI * 6378137, kits = { best: (x, y) => (x === 4823 && y === 6160 ? kit : undefined) }, kit = new KitGeometry(full, 4823, 6160, city.m), way = new Underfoot({}, kits);
  const on = (la, lo) => [((lo + 180) / 360 - 0.5) * world, ((lat(la) + 6160) / 2 ** 14 - 0.5) * world];
  for (const [la, lo, what] of [[40.7032, -74.0168, 'grass'], [40.7060, -74.0215, 'water'], [40.7000, -74.0140, 'water']]) assert.equal(way.at(...on(la, lo)), what, `${la}, ${lo}`);
  const found = {}; let ms = 0;
  for (let i = 0; i < 1500; i++) { // up Broadway and across, a metre and a half a step
    const p = on(40.7045 + i * 1.2e-5, -74.0138 + i * 6e-6), t0 = performance.now(), kind = way.at(...p); ms += performance.now() - t0; found[kind] = (found[kind] ?? 0) + 1;
    if (i % 10 === 0) assert.equal(kind, new Underfoot({}, kits).at(...p), `step ${i}`);
  }
  assert.ok(found.asphalt > 200 && found.concrete > 150, JSON.stringify(found)); assert.ok(ms / 1500 < 0.2, `${(ms / 1500).toFixed(3)} ms a question`);
  for (const r of strips.filter((r, i) => r[6] === KIND.road && i % 7 === 0)) { const x = (4823 + (r[0] + r[2]) / 2 / TILE_UNITS) / 2 ** 14, z = (6160 + (r[1] + r[3]) / 2 / TILE_UNITS) / 2 ** 14; if (Math.floor(x * 2 ** 14) === 4823 && Math.floor(z * 2 ** 14) === 6160) assert.equal(way.at((x - 0.5) * world, (z - 0.5) * world), 'asphalt'); }
}

// Lower Manhattan has crossings, lane lines, parked cars, lamps, piers and shop fronts.
const count = (k) => strips.filter((r) => r[6] === k).length;
assert.ok(count(KIND.zebra) > 150 && count(KIND.dash) > 300 && count(KIND.double) > 40 && count(KIND.car) > 800, 'markings and cars');
assert.ok(full.stats.lamps > 1200 && full.polys.piers > full.polys.ground && full.polys.end > full.polys.piers);
assert.ok(rows(full.walls, WALL).filter((r) => r[4] > 0).length > 150, 'shop fronts');
assert.ok(full.share.some((v, i) => i % 4 === 0 && v > 120) && full.share.some((v, i) => i % 4 === 2 && v > 90), 'built ground');
assert.equal(lite.stats.lamps + lite.stats.walls + lite.stats.cars, 0);
assert.ok(lite.glow.data.length > 0, 'far streets glow');

// The same tile gives the same bytes: a page painted again is identical.
assert.deepEqual(build(city, true, 40.7, -74.0).strips.data, full.strips.data);

// Streets of houses, class by class as the photograph shows them: 6 to 9 m of asphalt, a thin path, gardens left alone. (service, minor, tertiary, secondary: 0 to 3)
for (const [name, la, lo] of [['powell-14-4411-6192', 40.17, -83.05], ['sydney-14-15073-9830', -33.835, 151.2]]) {
  const kit = build(open(name), true, la, lo), all = rows(kit.strips, STRIP), wide = (kind, rank) => { const l = all.filter((r) => r[6] === kind && (rank === undefined || r[8] >> 7 === rank)).map((r) => r[4] / 100).sort((a, b) => a - b); return [l[l.length >> 1], l.length]; };
  assert.ok(wide(KIND.road)[1] > 100, name);
  assert.ok(wide(KIND.road, 1)[0] >= 6 && wide(KIND.road, 1)[0] <= 8.6, `${name}: a residential street is ${wide(KIND.road, 1)[0]} m`);
  assert.ok(wide(KIND.service)[0] < 5.6, `${name}: service`);
  if (wide(KIND.road, 2)[1] > 20) assert.ok(wide(KIND.road, 2)[0] <= 9.2, `${name}: tertiary ${wide(KIND.road, 2)[0]} m`);
}
const suburb = build(open('powell-14-4411-6192'), true, 40.17, -83.05);
assert.ok(rows(suburb.strips, STRIP).every((r) => r[6] !== KIND.walk || r[4] <= 280), 'no wide pavement in Powell');
assert.ok(Math.max(...suburb.share.filter((_, i) => i % 4 === 0)) < 0.2 * 255);
assert.ok(Math.max(...suburb.share.filter((_, i) => i % 4 === 2)) < 0.12 * 255, 'no paved yards in Powell');

assert.equal(regionAt(40.7, -74).yellow, true);
assert.equal(regionAt(51.5, -0.1).left, true);
assert.equal(regionAt(48.85, 2.3).yellow, false);
console.log(`PASS  land kit: ${strips.length} strips, ${full.stats.lamps} lamps, ${full.stats.cars} parked cars in Lower Manhattan; suburb and regions`);
