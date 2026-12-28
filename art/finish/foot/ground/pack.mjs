/** Packs what stuff.py left in work/ for the game: node art/finish/foot/ground/pack.mjs -> public/finish/foot/ground (pack.json, one WebP a picture, heights.json). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packTextures } from '../../../../scripts/finish/pack-textures.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../../../..'), WORK = path.join(HERE, 'work'), OUT = 'public/finish/foot/ground', meta = JSON.parse(fs.readFileSync(path.join(WORK, 'stuff.json')));
const names = ['asphalt', 'concrete', 'turf']; // the order of STUFF in lib/fly/finish/foot/ground/sheet-shader.js
await packTextures({ root: ROOT, out: OUT, maps: { tone: { kind: 'color', size: 1024, quality: 84, alpha: true, aniso: 16 }, form: { kind: 'normal', size: 1024, quality: 84, aniso: 16 } }, layers: names.map((name) => ({ name, tone: `${name}-tone.png`, form: `${name}-form.png` })) }, WORK);
fs.writeFileSync(path.join(ROOT, OUT, 'heights.json'), JSON.stringify(Object.fromEntries(names.map((n) => [n, { low: meta[n].low, high: meta[n].high }]))));
const files = fs.readdirSync(path.join(ROOT, OUT)); console.log(names.join(' '), files.length, 'files,', Math.round(files.reduce((a, f) => a + fs.statSync(path.join(ROOT, OUT, f)).size, 0) / 1024), 'KB');
