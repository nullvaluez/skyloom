/**
 * Step 1 of a street pack: what the open map knows of one square. Buildings and addresses from Overture Maps, streets from the same release.
 *   node street-map.mjs <lat> <lon> <half side in m> <out.json> [release]
 * Everything is written in metres of the street: x east, y north of the middle; true metres, not web-mercator ones.
 */
import { writeFileSync } from 'node:fs';
import { FetchSource, PMTiles } from 'pmtiles';
import { PbfReader } from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';

const [lat, lon, half] = process.argv.slice(2, 5).map(Number), out = process.argv[5], release = process.argv[6] ?? '2026-12-16.0';
const BASE = `https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/${release}/`, WORLD = 2 * Math.PI * 6378137, Z = 14, N = 2 ** Z, SIDE = WORLD / N;
const k = 1 / Math.cos((lat * Math.PI) / 180), X0 = (lon * WORLD) / 360, Y0 = Math.asinh(Math.tan((lat * Math.PI) / 180)) * 6378137;
const from = (v) => Math.floor((v + WORLD / 2) / SIDE), tiles = [];
for (let y = from(-(Y0 + half * k)); y <= from(-(Y0 - half * k)); y++) for (let x = from(X0 - half * k); x <= from(X0 + half * k); x++) tiles.push([x, y]);
const read = async (name, layer) => {
  const archive = new PMTiles(new FetchSource(`${BASE}${name}.pmtiles`)), list = new Map(); let bytes = 0;
  for (const [x, y] of tiles) {
    const got = await archive.getZxy(Z, x, y); if (!got) continue; bytes += got.data.byteLength;
    const l = new VectorTile(new PbfReader(new Uint8Array(got.data))).layers[layer];
    for (let i = 0; i < (l?.length ?? 0); i++) {
      const f = l.feature(i), p = f.properties, rings = f.loadGeometry().map((r) => r.map((q) => [((x + q.x / l.extent) * SIDE - WORLD / 2 - X0) / k, (WORLD / 2 - (y + q.y / l.extent) * SIDE - Y0) / k]));
      const flat = rings.flat(); if (!flat.some(([a, b]) => Math.abs(a) < half && Math.abs(b) < half)) continue;
      const near = Math.min(...flat.map(([a, b]) => Math.hypot(a, b))), old = list.get(p.id); if (!old || old.flat < flat.length) list.set(p.id, { p, rings, near, flat: flat.length }); // a house on the edge of two tiles is cut in each of them: the larger part stays
    }
  }
  return { bytes, list: [...list.values()] };
};
const round = (r) => r.map(([a, b]) => [+a.toFixed(2), +b.toFixed(2)]), json = (v) => { try { return JSON.parse(v); } catch { return v; } };
const from1 = (p) => { const s = json(p.sources)?.[0]; return s ? { from: s.dataset, licence: s.license ?? null } : {}; };
const t0 = performance.now(), [b, a, r] = await Promise.all([read('buildings', 'building'), read('addresses', 'address'), read('transportation', 'segment')]);
const pack = {
  made: { release, lat, lon, half, metresPerTileUnit: +(SIDE / 4096 / k).toFixed(3) },
  buildings: b.list.map(({ p, rings }) => ({ id: p.id, ring: round(rings[0]), holes: rings.slice(1).map(round), height: p.height ?? null, heightFrom: p['@height_source'] ?? null, floors: p.num_floors ?? null, kind: p.class ?? p.subtype ?? null, ...from1(p) })),
  addresses: a.list.map(({ p, rings }) => ({ at: round(rings[0])[0], number: p.number ?? null, street: p.street ?? null, unit: p.unit ?? null, postcode: p.postcode ?? null, ...from1(p) })),
  roads: r.list.filter(({ p }) => p.subtype === 'road').map(({ p, rings }) => ({ line: round(rings[0]), name: p['@name'] ?? null, kind: p.class, sub: p.subclass ?? null, surface: json(p.road_surface)?.[0]?.value ?? null })),
};
writeFileSync(out, JSON.stringify(pack));
const count = (l, f) => l.reduce((m, q) => { const v = f(q); m[v] = (m[v] ?? 0) + 1; return m; }, {});
console.log(JSON.stringify({ seconds: +((performance.now() - t0) / 1000).toFixed(1), megabytes: +((b.bytes + a.bytes + r.bytes) / 1e6).toFixed(2), tiles: tiles.length, buildings: pack.buildings.length, withHeight: pack.buildings.filter((q) => q.height).length, addresses: pack.addresses.length, streets: [...new Set(pack.addresses.map((q) => q.street))].length, roads: pack.roads.length, licences: { buildings: count(pack.buildings, (q) => `${q.from}: ${q.licence}`), addresses: count(pack.addresses, (q) => `${q.from}: ${q.licence}`) } }, null, 1));
