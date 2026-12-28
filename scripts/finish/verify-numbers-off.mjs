/**
 * FINISH_NUMBERS off is the game before it: the homes of three real tiles, their streets painted with roofs as verify-homes.mjs does it, come out byte for byte as
 * the code of commit b76bce9f made them. Whoever changes today's homes on purpose freezes anew, with the reason beside the numbers:  node verify-numbers-off.mjs --freeze
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { register } from 'node:module';
import { gunzipSync } from 'node:zlib';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
register('../_node-resolve.mjs', import.meta.url);
const { SIDE, buildHomes, hallsOf, joinTiles, packHomes, readSite } = await import('../../lib/fly/finish/homes/build.js'), { takenHomes } = await import('../../lib/fly/finish/homes/taken.js'), { hash, place } = await import('../../lib/fly/finish/land/streets.js');

const FROZEN = {
  'powell 4411/6192': '7052828e4241aca1d26e0d0d',
  'i71 4415/6193': 'a4c95caae1591f95414688e9',
  'i71 4415/6194': 'c397c87c38dfb3b319857c92',
};
const digest = (...arrays) => { const h = createHash('sha256'); for (const a of arrays) h.update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); return h.digest('hex').slice(0, 24); };
let bad = 0;
for (const [name, was] of Object.entries(FROZEN)) {
  const [file, tile] = name.split(' '), [x, y] = tile.split('/').map(Number), lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** 14))), m = (40075016.7 / 2 ** 14 / 4096) * Math.cos(lat);
  const vt = new VectorTile(new PbfReader(gunzipSync(fs.readFileSync(new URL(`./fixtures/${file}-14-${x}-${y}.pbf.gz`, import.meta.url))))), joined = joinTiles([null, null, null, null, vt, null, null, null, null]), site = readSite(joined, m), { cell, chains, solid, reach } = site, rgba = new Uint8ClampedArray(SIDE * SIDE * 4);
  const ink = (i, r, g, b) => { const n = Math.floor(hash(i, 1) * 15) - 7; rgba.set([r + n, g + n, b + n, 255], i * 4); }, fill = (px, py, dx, dy, w, d, rgb) => { for (let v = -d / 2; v < d / 2; v += cell / 2) for (let u = -w / 2; u < w / 2; u += cell / 2) { const i = Math.floor((px + dx * u - dy * v) / cell), j = Math.floor((py + dy * u + dx * v) / cell); if (i >= 0 && j >= 0 && i < SIDE && j < SIDE) ink(j * SIDE + i, ...rgb); } };
  for (let i = 0; i < SIDE * SIDE; i++) if (solid[i] === 1) ink(i, 150, 146, 140); else ink(i, 88, 104, 62);
  for (const c of chains) if (c.cls === 'minor' && c.lenM > 90) for (const side of [-1, 1]) for (let s = 30, k = 0; s < c.lenM - 30; s += 27, k++) { const [px, py, dx, dy] = place(c, s, side * 19), i = Math.floor(py / cell) * SIDE + Math.floor(px / cell); if (!solid[i] && reach[i] > 14) { fill(px, py, dx, dy, 15, 11, k % 2 ? [118, 108, 104] : [96, 98, 106]); const [qx, qy] = place(c, s + side * 4.5, side * 11); fill(qx, qy, dx, dy, 5, 7, [186, 180, 168]); } }
  const known = takenHomes(vt, x, y), built = buildHomes(site, rgba, { lat: (lat * 180) / Math.PI, lon: ((x + 0.5) / 2 ** 14) * 360 - 180, x, y }, known, hallsOf(vt, x, y, known, m), joined), out = packHomes(built.homes, 4096 * m), is = digest(out.rows, out.kept, out.cells, built.things.rows, built.open), ok = is === was;
  if (process.argv.includes('--freeze')) { console.log(`  '${name}': '${is}',`); continue; }
  if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${out.n} homes ${ok ? 'to the byte' : `other than in b76bce9f (${is})`}`);
}
process.exitCode = bad ? 1 : 0;
