/** Does our resampling of the AWS files give the tile the ESA map service gives? Real tiles, pixel by pixel.
 *
 *   node scripts/wild/cover-agreement.mjs [--dir=.graphics-review/cover/wmts] [--fetch]
 *
 * --fetch first asks the map service for the tiles in PLACES the directory lacks, one at a time: it limits, and
 * a full set takes several minutes.
 */
import { register } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
register('../_node-resolve.mjs', import.meta.url);
const { decodeWorldCover, worldCoverURL } = await import('../../lib/fly/world-cover.js');
const { landCoverBlock, landCoverTile } = await import('../../lib/fly/land-cover-tiles.js');
const { readLandCover } = await import('../../lib/fly/land-cover-source.mjs');
const args = Object.fromEntries(process.argv.slice(2).map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const dir = path.resolve(args.dir || '.graphics-review/cover/wmts'); fs.mkdirSync(dir, { recursive: true });
const PLACES = {
  smokies: [35.61, -83.48], zion: [37.23, -112.96], alps: [46.5935, 7.9091], blackforest: [48.05, 8.05], powell: [40.199, -83.0811], manhattan: [40.7205, -74.0225], tokyo: [35.67, 139.73], // forest edge and city
  napali: [22.175, -159.665], bigsur: [36.24, -121.82], reykjavik: [64.1, -21.9], tierra: [-55.9, -67.4], kiribati: [1.87, -157.4], // coast
  equator: [.001, 32.001], amazon: [-3.3, -60.55], sahara: [25.2, 8.6], patagonia: [-50.95, -73.1], fjord: [62.08, 7.03],
  corner: [45, 9], north48: [48.02, 8.3], south48: [-48, -72.5], meridian: [40.2, -84], fijieast: [-16.8, 179.99], fijiwest: [-16.8, -179.99], // file seams and the antimeridian
  svalbard: [78.22, 15.6], greenland: [82.5, -40], limit83: [82.99, -40], limit60: [-59.99, -27], openocean: [38, -124.5], midpacific: [10, -150], // limits and missing files
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
if (args.fetch) for (const [name, [lat, lon]] of Object.entries(PLACES)) for (const z of [14, 12, 11]) {
  const n = 2 ** z, x = Math.floor((lon + 180) / 360 * n), y = Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n), file = path.join(dir, `${name}_${z}_${x}_${y}.png`), url = worldCoverURL(z, x, y);
  for (let tries = 0; url && !fs.existsSync(file) && tries < 8; tries++) {
    const r = await fetch(url, { signal: AbortSignal.timeout(60000) }).catch(() => null);
    if (r?.ok && r.headers.get('content-type')?.startsWith('image/png')) fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); else { console.log(`${name} z${z}: ${r?.status ?? 'no answer'}`); await wait(15000); }
  }
}
let tiles = 0, identical = 0, same = 0, small = 0; const blocks = new Map();
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.png'))) {
  const [name, z, x, y] = file.slice(0, -4).split('_'), block = landCoverBlock(+z, +x, +y); if (!block) continue;
  const { data, info } = await sharp(path.join(dir, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== 256) { small++; continue; } // the service's one-pixel answer where it has no file at all
  if (!blocks.has(block.url)) blocks.set(block.url, await readLandCover(block.z, block.bx, block.by));
  const theirs = decodeWorldCover(data), ours = landCoverTile(blocks.get(block.url), block.i, block.j); let n = 0; for (let i = 0; i < 65536; i++) n += theirs[i] === ours[i];
  tiles++; same += n; if (n === 65536) identical++; else console.log(`${name} z${z} ${x}/${y}: ${(n / 655.36).toFixed(3)} %`);
}
console.log(`${identical} of ${tiles} tiles identical, ${(same / tiles / 655.36).toFixed(5)} % of pixels${small ? `; ${small} one-pixel answers skipped (no map there)` : ''}`);
