/** Writes scripts/finish/fixtures/waters.json, by which verify-encounters-sites.mjs knows where there is water under the shows: a mask of 1,600 m round every place of lib/fly/finish/encounters/sites.js. And says on which heading a boat has the most room there.
 *      node scripts/finish/waters-mask.mjs FOLDER            FOLDER/<id>/14-<x>-<y>.pbf: the tiles of OpenFreeMap round each place, zoom 14, those of 800 m to every side at least */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { gunzipSync } from 'node:zlib';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
register('../_node-resolve.mjs', import.meta.url);
const { SITES } = await import('../../lib/fly/finish/encounters/sites.js'), { features, fillRings } = await import('../../lib/fly/finish/land/streets.js');
const CELL = 10, SIDE = 160, FINE = 2, N = (SIDE * CELL) / FINE, HALF = (SIDE * CELL) / 2, Z = 2 ** 14, RAD = Math.PI / 180, LONG = 585 + 160, folder = process.argv[2];
if (!folder) throw new Error('node scripts/finish/waters-mask.mjs FOLDER');

/** What lies round a place, in squares of 2 m, north up. wet: water with nothing over it; over: a bridge or a pier. */
function round({ id, at: [lat, lon] }) {
  const span = ((2 * Math.PI * 6378137) / Z) * Math.cos(lat * RAD), left = ((lon + 180) / 360) * Z * span - HALF, top = ((1 - Math.log(Math.tan(lat * RAD) + 1 / Math.cos(lat * RAD)) / Math.PI) / 2) * Z * span - HALF, [known, wet, over] = [0, 0, 0].map(() => new Uint8Array(N * N));
  const tiles = fs.readdirSync(path.join(folder, id)).filter((f) => /^14-\d+-\d+\.pbf$/.test(f)).map((f) => { const [x, y] = f.slice(3, -4).split('-').map(Number), b = fs.readFileSync(path.join(folder, id, f)); return { x: x * span - left, y: y * span - top, vt: new VectorTile(new PbfReader(new Uint8Array(b[0] === 31 && b[1] === 139 ? gunzipSync(b) : b))) }; });
  const each = (layer, take) => { for (const { x, y, vt } of tiles) for (const f of features(vt, layer, span / 4096)) take(f, f.rings.map((r) => r.map(([a, b]) => [a + x, b + y]))); }, fill = (mask, rings) => fillRings(mask, N, FINE, rings, 1);
  for (const { x, y } of tiles) fill(known, [[[x, y], [x + span, y], [x + span, y + span], [x, y + span], [x, y]]]);
  if (known.includes(0)) throw new Error(`${id}: a tile is missing`);
  each('water', (f, rings) => { if (f.type === 3 && f.props.class !== 'swimming_pool') fill(wet, rings); });
  each('transportation', (f, rings) => {
    const pier = f.props.class === 'pier'; if (f.type === 3) { if (pier) fill(over, rings); return; } if (!pier && f.props.brunnel !== 'bridge') return;
    const wide = pier ? 2 : 8; for (const r of rings) for (let i = 1; i < r.length; i++) { const [a, b] = [r[i - 1], r[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [((b[0] - a[0]) / l) * wide, ((b[1] - a[1]) / l) * wide]; fill(over, [[[a[0] - u[0] - u[1], a[1] - u[1] + u[0]], [b[0] + u[0] - u[1], b[1] + u[1] + u[0]], [b[0] + u[0] + u[1], b[1] + u[1] - u[0]], [a[0] - u[0] + u[1], a[1] - u[1] - u[0]], [a[0] - u[0] - u[1], a[1] - u[1] + u[0]]]]); }
  });
  for (let i = 0; i < wet.length; i++) { over[i] &= wet[i]; if (over[i]) wet[i] = 0; } return { wet, over };
}
/** One bit a cell, row by row, the first one highest: all of it is water. */
function packed(wet) { const out = Buffer.alloc((SIDE * SIDE) / 8), n = CELL / FINE; for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) { let all = true; for (let j = 0; j < n && all; j++) for (let i = 0; i < n; i++) if (!wet[(y * n + j) * N + x * n + i]) { all = false; break; } if (all) out[(y * SIDE + x) >> 3] |= 128 >> ((y * SIDE + x) & 7); } return out; }
/** Metres from the middle, or from a track through it (as long as the check asks, LONG to both sides), to the nearest square that `hits`. */
const nearest = (hits, far) => { let d = Infinity; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (hits[y * N + x]) d = Math.min(d, far((x + 0.5) * FINE - HALF, (y + 0.5) * FINE - HALF)); return d; };
const beside = (heading) => { const s = Math.sin(heading * RAD), c = Math.cos(heading * RAD); return (e, z) => Math.hypot(Math.max(0, Math.abs(e * s - z * c) - LONG), e * c + z * s); };

const places = {};
for (const site of SITES) {
  const { wet, over } = round(site), dry = wet.map((v) => 1 - v), bridges = nearest(over, Math.hypot), ways = []; places[site.id] = { at: site.at, bridges: Number.isFinite(bridges) ? Math.round(bridges) : null, mask: packed(wet).toString('base64') };
  for (let h = 0; h < 180; h += 5) { const room = nearest(dry, beside(h)), bridge = nearest(over, beside(h)); if (room >= 60 && bridge >= 120) ways.push([h, Math.floor(room)]); } ways.sort((a, b) => b[1] - a[1]);
  console.log(`${site.id.padEnd(13)} next bridge or pier ${places[site.id].bridges ?? 'over 800'} m; a boat: ${ways.length ? `${ways[0][0]} degrees, ${ways[0][1]} m to each side${ways.length > 1 ? `; also ${ways.slice(1, 6).map((w) => w.join('/')).join(' ')}` : ''}` : 'no heading'}`);
}
const text = `${JSON.stringify({ made: '2026-12-29 from OpenFreeMap tiles z14 by scripts/finish/waters-mask.mjs: 1 is water without a pier or a bridge over it, rows from north to south, one bit a cell', cell: CELL, side: SIDE, places }, null, 1)}\n`; fs.writeFileSync(new URL('./fixtures/waters.json', import.meta.url), text); console.log(`waters.json ${text.length} bytes`);
