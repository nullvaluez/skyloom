/**
 * The pictures the title opens on, from photographs of the running game (5120x1440, no words on them):
 *   node scripts/finish/encode-stills.mjs DIR        DIR/<place>-<hour>.png and DIR/meta.json -> public/stills, manifest.json
 * One wide picture serves every screen: the title's lens is set by the height, so a narrower screen shows its middle.
 * Each place also gets a card for links, with the credit of the maps in it, since a card leaves the page.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const dir = path.resolve(process.argv[2]), out = 'public/stills', meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
const file = path.join(out, 'manifest.json'), before = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const CREDIT = 'Imagery © Esri, Maxar, Earthstar Geographics, NASA · © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium · Terrain © Esri · Map © OpenStreetMap contributors';
const FILES = [['avif', 640, 24e3], ['avif', 1280, 70e3], ['avif', 1920, 140e3], ['avif', 3840, 380e3], ['webp', 640, 34e3], ['webp', 1280, 110e3]];

async function encode(raw, name, format, width, most) {
  for (let quality = format === 'avif' ? 60 : 82; ; quality -= 6) {
    const data = await sharp(raw).resize(width)[format]({ quality, effort: 4 }).toBuffer();
    if (data.length > most && quality > 26) continue;
    fs.writeFileSync(path.join(out, `${name}-${width}.${format}`), data);
    return `/stills/${name}-${width}.${format}`;
  }
}

const made = {};
for (const [place, hours] of Object.entries(meta)) {
  for (const [hour, { sunElDeg, sha }] of Object.entries(hours)) {
    const raw = path.join(dir, `${place}-${hour}.png`), name = `${place}-${hour}`, still = { src: {}, avif: {}, credit: CREDIT, sunElDeg, buildId: sha };
    for (const [format, width, most] of FILES) still[format === 'avif' ? 'avif' : 'src'][width] = await encode(raw, name, format, width, most);
    still.src[1920] = still.src[1280]; // only browsers of the past read these
    still.blur = `data:image/webp;base64,${(await sharp(raw).resize(18, 5).blur(1).webp({ quality: 50 }).toBuffer()).toString('base64')}`;
    (made[place] ??= {})[hour] = still;
  }
  const card = path.join(dir, `${place}-gold.png`), line = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect y="600" width="1200" height="30" fill="#12181c" fill-opacity=".72"/><text x="16" y="620" font-family="Arial" font-size="12" fill="#e6e9e5">Skyloom · Imagery © Esri, Maxar, Earthstar Geographics · Terrain © Esri · Map © OpenStreetMap contributors</text></svg>`);
  const { width, height } = await sharp(card).metadata(), w = Math.round((height * 1200) / 630); // the aircraft stands right of the middle
  await sharp(card).extract({ left: Math.min(width - w, Math.round((width - w) / 2 + height * 0.3)), top: 0, width: w, height }).resize(1200, 630).composite([{ input: line }]).jpeg({ quality: 86 }).toFile(path.join(out, `${place}-card.jpg`));
  made[place].card = `/stills/${place}-card.jpg`;
}
const all = { ...before, ...made }, keep = new Set(Object.values(all).flatMap((p) => Object.values(p).flatMap((s) => (typeof s === 'string' ? [s] : [...Object.values(s.src), ...Object.values(s.avif ?? {})]))).map((u) => path.basename(u)));
for (const f of fs.readdirSync(out)) if (f !== 'manifest.json' && !keep.has(f)) fs.rmSync(path.join(out, f));
fs.writeFileSync(file, `${JSON.stringify(all, null, 2)}\n`);
console.log(Object.keys(made).length, 'places,', Math.round(fs.readdirSync(out).reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0) / 1024), 'KB in', out);
