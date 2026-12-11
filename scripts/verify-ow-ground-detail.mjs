/**
 * ONE WORLD GROUND: node gate for the detail pack and the detail tiling frame.
 *
 *   node scripts/verify-ow-ground-detail.mjs
 *
 *   1. the pack manifest lists 11 layers (0..10), each with both files on disk,
 *      a CC0 licence and a Poly Haven source page and file URLs
 *   2. each layer's ratio, decoded and divided by the manifest mean the shader
 *      uses, has mean 1.00 +- 0.02 per channel (the photo mean survives)
 *   3. every layer size divides the 64 m hex anchor (one lattice across tiles)
 *   4. tile-edge continuity: at points on the shared edge of two neighbouring
 *      tiles (east and south neighbours, several zooms and latitudes), both
 *      tiles' frames give the same three physical hex vertex ids for every layer
 *   5. the class table names only layers the pack has
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { groundTileFrame, hexVerticesAt } from '../lib/fly/ground/frame.js';
import { CLASS_LAYERS, DETAIL_LAYERS } from '../lib/fly/ground/material-glsl.js';
import { GROUND } from '../lib/fly/ground/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'public', GROUND.detail.base);
let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

const man = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
const layers = [...man.layers].sort((a, b) => a.layer - b.layer);
check('11 layers numbered 0..10', layers.length === DETAIL_LAYERS && layers.every((l, i) => l.layer === i), layers.map((l) => l.layer).join(','));
for (const l of layers) {
  const files = [l.files.albedoRatio, l.files.normalHeight];
  const onDisk = files.every((f) => fs.existsSync(path.join(DIR, f)));
  const lic = /CC0/.test(l.licence || man.licence || '') && /^https:\/\/polyhaven\.com\/a\//.test(l.source?.page || '') && Object.values(l.source?.files || {}).every((u) => /^https:\/\//.test(u));
  check(`layer ${l.layer} ${l.id}: files on disk, CC0, source URLs`, onDisk && lic);
  const { data, info } = await sharp(path.join(DIR, l.files.albedoRatio)).raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height, c = info.channels;
  const mean = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mean[k] += data[i * c + k];
  const ratio = mean.map((m, k) => m / n / 255 / l.ratioMean[k]);
  check(`layer ${l.layer} ${l.id}: decoded ratio mean / manifest mean = 1 +- 0.02`, ratio.every((r) => Math.abs(r - 1) <= 0.02), ratio.map((r) => r.toFixed(4)).join(' '));
  check(`layer ${l.layer} ${l.id}: size ${l.sizeM} m divides the ${GROUND.detail.anchorM} m anchor`, Number.isInteger(GROUND.detail.anchorM / l.sizeM));
}

// Tile-edge continuity of the hex lattice.
let edges = 0, mism = 0;
const cases = [
  [16, 11299, 25343], // Yosemite-ish
  [15, 9647, 12320], // New York harbour
  [17, 34000, 52000],
  [14, 6000, 9300], // southern hemisphere
];
for (const [z, x, y] of cases) {
  const a = groundTileFrame(z, x, y);
  const east = groundTileFrame(z, x + 1, y);
  const south = groundTileFrame(z, x, y + 1);
  for (const l of layers) {
    for (let t = 0.03; t < 1; t += 0.1) {
      if (a.tile[1] === east.tile[1]) {
        edges++;
        if (hexVerticesAt(a, 1, t, l.sizeM).join(' ') !== hexVerticesAt(east, 0, t, l.sizeM).join(' ')) mism++;
      }
      if (a.tile[1] === south.tile[1]) {
        edges++;
        if (hexVerticesAt(a, t, 0, l.sizeM).join(' ') !== hexVerticesAt(south, t, 1, l.sizeM).join(' ')) mism++;
      }
    }
  }
}
check('hex vertex ids agree across east and south tile edges', edges > 200 && mism === 0, `${mism} of ${edges} edge points differ`);
const used = [...CLASS_LAYERS.near, ...CLASS_LAYERS.mid].filter((v) => v >= 0);
check('class table names only layers the pack has', used.every((v) => v < DETAIL_LAYERS));

console.log(`\n${failed ? 'FAILED' : 'OK'}`);
process.exit(failed ? 1 : 0);
