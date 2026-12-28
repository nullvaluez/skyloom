/** Packs what stuff.py left in work/stuff for the game: node art/finish/doorstep/pack.mjs -> public/finish/doorstep/stuff (pack.json, one WebP a picture) and heights.json beside it. */
import fs from 'node:fs';
import path from 'node:path';
import { packTextures } from '../../../scripts/finish/pack-textures.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), WORK = path.join(HERE, 'work/stuff'), OUT = 'public/finish/doorstep/stuff', meta = JSON.parse(fs.readFileSync(path.join(WORK, 'stuff.json')));
const names = ['shakes', 'ashlar', 'ledge', 'brick', 'stucco', 'shingle', 'wood', 'concrete', 'leaf', 'twig'].filter((n) => fs.existsSync(path.join(WORK, `${n}-form.png`)) && meta[n]);
await packTextures({ root: path.resolve(HERE, '../../..'), out: OUT, maps: { tone: { kind: 'color', size: 1024, quality: 80, alpha: true, aniso: 16 }, form: { kind: 'normal', size: 1024, quality: 82, aniso: 16 } }, layers: names.map((name) => ({ name, tone: `${name}-tone.png`, form: `${name}-form.png` })) }, WORK);
fs.writeFileSync(path.resolve(HERE, '../../..', OUT, 'heights.json'), JSON.stringify(Object.fromEntries(names.map((n) => [n, { low: meta[n].low, high: meta[n].high }]))));
const files = fs.readdirSync(path.resolve(HERE, '../../..', OUT)); console.log(names.join(' '), files.length, 'files,', Math.round(files.reduce((a, f) => a + fs.statSync(path.resolve(HERE, '../../..', OUT, f)).size, 0) / 1024), 'KB');
