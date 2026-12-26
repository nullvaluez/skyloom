/**
 * The pictures the title opens on, from photographs of the running game (5120x1440, no words on them):
 *   node scripts/finish/encode-stills.mjs DIR        DIR/<place>-<hour>.png and DIR/meta.json -> public/stills, manifest.json
 * With <place>-<hour>-land.png (the same without the aircraft), -far.bin and -mask.bin beside it the photograph can fly (screens/still-alive.js).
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

/** Land without the aircraft, the aircraft cut out of the picture so that both together are the photograph again, and a small map of distances. */
async function parts(raw, name, { shot, far, native: [mw, mh], aircraft }) {
  const land = `${raw.slice(0, -4)}-land.png`; if (!shot || !fs.existsSync(land)) return null;
  const { width, height } = await sharp(raw).metadata(), rows = fs.readFileSync(`${raw.slice(0, -4)}-mask.bin`), up = Buffer.alloc(mw * mh); for (let y = 0; y < mh; y++) rows.copy(up, (mh - 1 - y) * mw, y * mw, (y + 1) * mw);
  const mask = await sharp(up, { raw: { width: mw, height: mh, channels: 1 } }).resize(width, height).dilate(2).blur(1.1).raw().toBuffer(), m = mask.length / (width * height);
  let x0 = width, x1 = 0, y0 = height, y1 = 0; for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (mask[(y * width + x) * m] > 2) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const out_ = { land: {}, near: far.near, shot, aircraft };
  if (x1 > x0) {
    const w = x1 - x0 + 1, h = y1 - y0 + 1, box = { left: x0, top: y0, width: w, height: h }, [A, B] = await Promise.all([raw, land].map((f) => sharp(f).removeAlpha().extract(box).raw().toBuffer())), craft = Buffer.alloc(w * h * 4);
    for (let i = 0; i < w * h; i++) { const a = mask[((y0 + Math.floor(i / w)) * width + x0 + (i % w)) * m] / 255; craft[i * 4 + 3] = Math.round(a * 255); for (let c = 0; c < 3; c++) craft[i * 4 + c] = a > 0.01 ? Math.max(0, Math.min(255, Math.round((A[i * 3 + c] - (1 - a) * B[i * 3 + c]) / a))) : 0; }
    out_.craft = `/stills/${name}-craft.webp`; out_.cut = [x0 / width, y0 / height, w / width, h / height]; await sharp(craft, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 88, alphaQuality: 95, effort: 5 }).toFile(path.join('public', out_.craft));
  }
  for (const [w, most] of [[1920, 130e3], [3840, 340e3]]) out_.land[w] = await encode(land, `${name}-land`, 'avif', w, most);
  out_.far = `/stills/${name}-far.webp`; await sharp(fs.readFileSync(`${raw.slice(0, -4)}-far.bin`), { raw: { width: far.w, height: far.h, channels: 1 } }).webp({ lossless: true, effort: 6 }).toFile(path.join('public', out_.far));
  return out_;
}
const made = {};
for (const [place, hours] of Object.entries(meta)) {
  if (!Object.keys(hours).length) continue; // refused by the photographer
  for (const [hour, { sunElDeg, climbs, sha, ...taken }] of Object.entries(hours)) {
    const raw = path.join(dir, `${place}-${hour}.png`), name = `${place}-${hour}`, still = { src: {}, avif: {}, credit: CREDIT, sunElDeg, ...(climbs ? { climbs } : {}), buildId: sha };
    for (const [format, width, most] of FILES) still[format === 'avif' ? 'avif' : 'src'][width] = await encode(raw, name, format, width, most);
    const flies = await parts(raw, name, taken); if (flies) still.alive = flies;
    still.src[1920] = still.src[1280]; // only browsers of the past read these
    still.blur = `data:image/webp;base64,${(await sharp(raw).resize(18, 5).blur(1).webp({ quality: 50 }).toBuffer()).toString('base64')}`;
    (made[place] ??= {})[hour] = still;
  }
  const card = path.join(dir, `${place}-${hours.gold ? 'gold' : 'day'}.png`), line = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect y="600" width="1200" height="30" fill="#12181c" fill-opacity=".72"/><text x="16" y="620" font-family="Arial" font-size="12" fill="#e6e9e5">Skyloom · Imagery © Esri, Maxar, Earthstar Geographics · Terrain © Esri · Map © OpenStreetMap contributors</text></svg>`);
  const { width, height } = await sharp(card).metadata(), w = Math.round((height * 1200) / 630); // the aircraft stands right of the middle
  await sharp(card).extract({ left: Math.min(width - w, Math.round((width - w) / 2 + height * 0.3)), top: 0, width: w, height }).resize(1200, 630).composite([{ input: line }]).jpeg({ quality: 86 }).toFile(path.join(out, `${place}-card.jpg`));
  made[place].card = `/stills/${place}-card.jpg`;
}
const all = { ...before, ...made }, keep = new Set(Object.values(all).flatMap((p) => Object.values(p).flatMap((s) => (typeof s === 'string' ? [s] : [...Object.values(s.src), ...Object.values(s.avif ?? {}), ...(s.alive ? [...Object.values(s.alive.land), s.alive.far, s.alive.craft].filter(Boolean) : [])]))).map((u) => path.basename(u)));
for (const f of fs.readdirSync(out)) if (f !== 'manifest.json' && !keep.has(f)) fs.rmSync(path.join(out, f));
fs.writeFileSync(file, `${JSON.stringify(all, null, 2)}\n`);
console.log(Object.keys(made).length, 'places,', Math.round(fs.readdirSync(out).reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0) / 1024), 'KB in', out);
