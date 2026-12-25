/** Packs the drawn sheets: node art/finish/landmarks/pack.mjs [png folder] [another folder to write to]. CITY's own sheets come from its png folder. */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { FACADES, PLAIN } from '../../../lib/fly/finish/landmarks/surfaces.js';
import { packTextures } from '../../../scripts/finish/pack-textures.mjs';

const review = path.resolve(import.meta.dirname, '../../../../../../.graphics-review/finish');
const mine = process.argv[2] ?? path.join(review, 'landmarks/png'), city = path.join(review, 'city/png');
const at = (name, map) => [mine, city].map((dir) => path.join(dir, `${name}-${map}.png`)).find((f) => existsSync(f)) ?? (() => { throw new Error(`no picture for ${name}`); })();
const names = [...FACADES.flatMap((f) => (f.like ? [] : [`${f.name}-shaft`, `${f.name}-trim`])), ...PLAIN.map((p) => p.name)];
await packTextures({
  out: process.argv[3] ?? 'public/finish/landmarks/sheets',
  maps: { A: { kind: 'color', size: 512, quality: 84, alpha: true, aniso: 16 }, D: { kind: 'data', size: 512, quality: 'lossless', aniso: 16 } },
  layers: names.map((name) => ({ name, A: at(name, 'A'), D: at(name, 'D') })),
});
