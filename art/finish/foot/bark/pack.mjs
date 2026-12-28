/** Packs what bark.py left in work/ for the game: node art/finish/foot/bark/pack.mjs -> public/finish/foot/bark (pack.json, one WebP a picture). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packTextures } from '../../../../scripts/finish/pack-textures.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../../../..'), WORK = path.join(HERE, 'work'), OUT = 'public/finish/foot/bark';
const names = ['furrowed', 'birch', 'pine', 'smooth']; // the order of BARK in art/finish/nature/trees.py: oak, birch, pine, smooth
await packTextures({ root: ROOT, out: OUT, maps: { tone: { kind: 'color', size: 1024, quality: 80, alpha: true, aniso: 8 }, form: { kind: 'normal', size: 1024, quality: 80, aniso: 8 } }, layers: names.map((name) => ({ name, tone: `${name}-tone.png`, form: `${name}-form.png` })) }, WORK);
const files = fs.readdirSync(path.join(ROOT, OUT)); console.log(names.join(' '), files.length, 'files,', Math.round(files.reduce((a, f) => a + fs.statSync(path.join(ROOT, OUT, f)).size, 0) / 1024), 'KB');
