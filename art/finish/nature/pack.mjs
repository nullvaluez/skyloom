/** The built trees and leaves for the game: node art/finish/nature/pack.mjs <work dir>
 *
 * <work>/out/trees.{bin,json} -> public/finish/nature/trees/, lib/fly/finish/nature/tree-forms.js (the measures the worker plants by)
 * <work>/leaves.json          -> public/finish/nature/leaves/ (scripts/finish/pack-textures.mjs)
 * <work>/ground/              -> public/finish/nature/ground/, lib/fly/finish/nature/ground-layers.js (ground.py)
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { packTextures } from '../../../scripts/finish/pack-textures.mjs';

const work = path.resolve(process.argv[2]), root = path.resolve(import.meta.dirname, '../../..'), out = path.join(root, 'public/finish/nature/trees');
mkdirSync(out, { recursive: true });
const { forms } = JSON.parse(readFileSync(path.join(work, 'out/trees.json'), 'utf8'));
copyFileSync(path.join(work, 'out/trees.bin'), path.join(out, 'trees.bin'));
writeFileSync(path.join(out, 'trees.json'), JSON.stringify({ v: 1, forms }));
const rows = Object.entries(forms).map(([name, f]) => `  { name: '${name}', r: ${f.r}, h: ${f.h}, low: ${f.low} },`).join('\n');
writeFileSync(path.join(root, 'lib/fly/finish/nature/tree-forms.js'), `// Written by art/finish/nature/pack.mjs: crown radius and height in metres, share of the height below the crown.\nexport const TREES = [\n${rows}\n];\n`);
console.log(`${Object.keys(forms).length} forms`, await packTextures(JSON.parse(readFileSync(path.join(work, 'leaves.json'), 'utf8')), work));

const ground = JSON.parse(readFileSync(path.join(work, 'ground/ground.json'), 'utf8')), names = Object.keys(ground);
writeFileSync(path.join(root, 'lib/fly/finish/nature/ground-layers.js'), `// Written by art/finish/nature/pack.mjs: metres across, height range in metres, slope at full scale.\nexport const GROUND_LAYERS = {\n${names.map((n) => `  ${n}: [${ground[n].m}, ${ground[n].range}, ${ground[n].reach}],`).join('\n')}\n};\n`);
const packed = await packTextures({ root, out: 'public/finish/nature/ground', maps: { relief: { kind: 'data', size: 512, quality: 78, raw: true, aniso: 8 } }, layers: names.map((name) => ({ name, relief: `${name}.png` })) }, path.join(work, 'ground'));
console.log('ground', packed);
