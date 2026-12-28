/** The plain colour map of a hull with drawn paints for the game: node art/finish/aircraft/pack-plain.mjs <slug> <work dir>
 *
 * plain.png, which the paint script leaves with PLAIN=1 in its environment (painter.py, next-gen/maps.py), becomes public/finish/aircraft/<slug>/plain-4k;
 * hero.js lays the drawn designs of paints.js on it instead of the house paint. One size only: it is fetched when such a paint is worn.
 */
import path from 'node:path';
import sharp from 'sharp';
import { packTextures } from '../../../scripts/finish/pack-textures.mjs';

const [slug, work] = process.argv.slice(2), { width: size } = await sharp(path.join(work, 'plain.png')).metadata();
const { downloadMB } = await packTextures({ root: process.env.SHELF ?? path.resolve(import.meta.dirname, '../../..'), out: `public/finish/aircraft/${slug}/plain-4k`, maps: { col: { kind: 'color', alpha: true, quality: 80, array: false, wrap: 'clamp', aniso: 16, size } }, layers: [{ name: slug, col: 'plain.png' }] }, work);
console.log(`${slug} plain, ${size} wide, ${downloadMB.toFixed(2)} MB`);
