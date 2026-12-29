/**
 * What the game's own map says about a place, in true metres from a point: x east, z south.
 *
 *   node art/finish/landmarks/measure.mjs buildings 40.71297 -74.01317 90 [minHeight]
 *   node art/finish/landmarks/measure.mjs bridges 40.7061 -73.9969 1200
 *   node art/finish/landmarks/measure.mjs ground 40.705684 -73.996348 -900:900:50 136.4     (heights along a bearing)
 *
 * Tiles are cached in .graphics-review/finish/landmarks/tiles.
 */
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
// Share the same offline sheets and tiles in the main checkout and linked worktrees.
const gitDir = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim();
export const review = path.resolve(gitDir, '../.graphics-review/finish');
const CACHE = path.join(review, 'landmarks/tiles');
const Z = 14, N = 2 ** Z, R = 6378137, RAD = Math.PI / 180;
export const merc = (lat, lon) => [R * lon * RAD, -R * Math.asinh(Math.tan(lat * RAD))];
let template;

export async function tile(x, y) {
  const file = path.join(CACHE, `${Z}-${x}-${y}.pbf`);
  if (!existsSync(file)) {
    mkdirSync(CACHE, { recursive: true });
    template ??= (await (await fetch('https://tiles.openfreemap.org/planet')).json()).tiles[0];
    const res = await fetch(template.replace('{z}', Z).replace('{x}', x).replace('{y}', y));
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  const bytes = readFileSync(file);
  return new VectorTile(new PbfReader(bytes));
}

/** Features of a layer within `reach` metres of a point; coordinates in true metres from it. */
export async function features(layer, lat, lon, reach) {
  const [ox, oz] = merc(lat, lon), k = 1 / Math.cos(lat * RAD), size = (2 * Math.PI * R) / N, out = [];
  const tx = (v) => Math.floor((v + Math.PI * R) / size);
  for (let x = tx(ox - reach * k); x <= tx(ox + reach * k); x++) for (let y = tx(oz - reach * k); y <= tx(oz + reach * k); y++) {
    const l = (await tile(x, y)).layers[layer];
    for (let i = 0; i < (l?.length ?? 0); i++) {
      const f = l.feature(i);
      const rings = f.loadGeometry().map((ring) => ring.map((p) => [
        (x * size - Math.PI * R + (p.x / l.extent) * size - ox) / k, (y * size - Math.PI * R + (p.y / l.extent) * size - oz) / k,
      ]));
      out.push({ props: f.properties, type: f.type, rings });
    }
  }
  return out;
}
const heights = new Map();
/** Ground height in metres from Esri's Terrain3D at z15, the elevation the game draws. */
export async function groundAt(lat, lon) {
  const z = 15, n = 2 ** z, fx = ((lon + 180) / 360) * n, fy = ((1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2) * n, x = Math.floor(fx), y = Math.floor(fy), key = `${x}-${y}`;
  if (!heights.has(key)) {
    const file = path.join(CACHE, `e${z}-${key}.lerc`), Lerc = (await import('lerc')).default;
    if (!existsSync(file)) { mkdirSync(CACHE, { recursive: true }); writeFileSync(file, Buffer.from(await (await fetch(`https://services.arcgisonline.com/arcgis/rest/services/WorldElevation3D/Terrain3D/ImageServer/tile/${z}/${y}/${x}`)).arrayBuffer())); }
    const b = readFileSync(file); heights.set(key, Lerc.decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
  }
  const { width: w, pixels: [d] } = heights.get(key), px = Math.min((fx - x) * (w - 1), w - 1.001), py = Math.min((fy - y) * (w - 1), w - 1.001), i = Math.floor(px), j = Math.floor(py), u = px - i, v = py - j, at = (a, c) => d[c * w + a];
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}
/** The point `east`, `south` metres away. */
export const away = (lat, lon, east, south) => [lat - south / 111195, lon + east / (111195 * Math.cos(lat * RAD))];

export const centre = (ring) => ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
export const area = (ring) => Math.abs(ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

/** The smallest box round a ring: [length, width, bearing of its long side in degrees, centre x, z]. */
export function box(ring) {
  let best = null;
  for (let i = 0; i + 1 < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[i + 1], l = Math.hypot(bx - ax, bz - az);
    if (l < 1) continue;
    const u = [(bx - ax) / l, (bz - az) / l], s = ring.map((p) => p[0] * u[0] + p[1] * u[1]), t = ring.map((p) => -p[0] * u[1] + p[1] * u[0]);
    const s0 = Math.min(...s), s1 = Math.max(...s), t0 = Math.min(...t), t1 = Math.max(...t), a = (s1 - s0) * (t1 - t0);
    if (!best || a < best.a) best = { a, u, s0, s1, t0, t1 };
  }
  const { u, s0, s1, t0, t1 } = best, cs = (s0 + s1) / 2, ct = (t0 + t1) / 2, long = s1 - s0 >= t1 - t0;
  const d = long ? u : [-u[1], u[0]], bearing = ((Math.atan2(d[0], -d[1]) / RAD) + 180) % 180;
  return [Math.max(s1 - s0, t1 - t0), Math.min(s1 - s0, t1 - t0), bearing, cs * u[0] - ct * u[1], cs * u[1] + ct * u[0]];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [what, la, lo, reach = '100', min = '0'] = process.argv.slice(2), f1 = (v) => v.toFixed(1);
  if (what === 'buildings') {
    const all = (await features('building', +la, +lo, +reach)).flatMap((f) => f.rings.filter((r) => area(r) > 20).map((ring) => ({ p: f.props, ring })))
      .filter(({ ring, p }) => Math.hypot(...centre(ring)) < +reach && (p.render_height ?? 0) >= +min).sort((a, b) => (b.p.render_height ?? 0) - (a.p.render_height ?? 0));
    for (const { p, ring } of all.slice(0, +(process.env.ROWS ?? 60))) console.log(`${p.render_min_height ?? 0}-${p.render_height ?? '?'} m ${p.colour ?? ''} n=${ring.length - 1} area=${area(ring).toFixed(0)} box=${box(ring).map(f1).join(' ')}${process.argv.includes('--ring') ? ' ' + ring.map((q) => q.map(f1).join(',')).join(' ') : ''}`);
  } else if (what === 'ground') {
    const [a, b, step] = reach.split(':').map(Number), h = +min * RAD, out = [];
    for (let s = a; s <= b; s += step) out.push(`${s}:${(await groundAt(...away(+la, +lo, Math.sin(h) * s, -Math.cos(h) * s))).toFixed(1)}`);
    console.log(out.join(' '));
  } else {
    for (const f of await features('transportation', +la, +lo, +reach)) if (f.props.brunnel === 'bridge') for (const r of f.rings) if (r.some((q) => Math.hypot(...q) < +reach)) console.log(f.props.class, f.props.subclass ?? '', f.props.layer ?? '', r.map((q) => q.map((v) => v.toFixed(0)).join(',')).join(' '));
  }
}
