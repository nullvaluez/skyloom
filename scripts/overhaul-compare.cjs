/** WORLD OVERHAUL before/after sheets from two overhaul-capture.cjs labels.
 *
 *   node scripts/overhaul-compare.cjs --a=baseline --b=wave-a
 *   Options: --root=<dir holding the label folders>  (default .graphics-review/overhaul)
 *            --out=<dir>                              (default <root>/compare-<a>-vs-<b>)
 *            --shots=powell__noon,yosemite__noon      (default: every shot both labels have)
 *            --width=1280                             width of ONE panel in the output
 *
 * Output: <out>/<shot>.png (A on the left, B on the right, captioned with draw calls and triangles)
 *         <out>/sheet.png  (every pair stacked, half size)  and  <out>/summary.json
 * Appearance evidence only: both sides are software-rendered stills from the cloud container.
 */
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const args = Object.fromEntries(process.argv.slice(2).map(s => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const root = path.resolve(typeof args.root === 'string' ? args.root : path.join(__dirname, '..', '.graphics-review', 'overhaul'));
const a = String(args.a || 'baseline'), b = String(args.b || 'wip');
const dirA = path.isAbsolute(a) ? a : path.join(root, a), dirB = path.isAbsolute(b) ? b : path.join(root, b);
const nameA = path.basename(dirA), nameB = path.basename(dirB);
const out = path.resolve(typeof args.out === 'string' ? args.out : path.join(root, `compare-${nameA}-vs-${nameB}`));
const W = Number(args.width || 1280);
fs.mkdirSync(out, { recursive: true });

const manifest = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')); } catch { return { captures: [] }; } };
const mA = manifest(dirA), mB = manifest(dirB);
const entry = (m, shot) => m.captures.find(c => c.file === `${shot}.png`);
const has = (dir, shot) => fs.existsSync(path.join(dir, `${shot}.png`));
const all = fs.readdirSync(dirA).filter(f => f.endsWith('.png')).map(f => f.slice(0, -4));
const shots = (typeof args.shots === 'string' ? args.shots.split(',') : all).filter(s => has(dirA, s) && has(dirB, s));
if (!shots.length) { console.error(`No shot exists in both ${dirA} and ${dirB}`); process.exit(2); }

const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const caption = (name, e) => {
  const r = e?.telemetry?.render, t = e?.telemetry?.terra;
  const bits = [name];
  if (r) bits.push(`${r.calls} draws`, `${(r.triangles / 1e6).toFixed(2)}M tris`, `${r.programs} programs`);
  if (t) bits.push(`terrain z${t.camTileZ}/${t.targetZ}${t.sharp ? '' : ' (not sharp)'}`);
  if (e && e.worldSettled === false) bits.push('world not settled');
  return bits.join('  ·  ');
};
const bar = (text, width, height) => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#0f131a"/>` +
  `<text x="14" y="${Math.round(height * 0.68)}" font-family="DejaVu Sans, Arial, sans-serif" font-size="${Math.round(height * 0.5)}" fill="#e8ecf2">${esc(text)}</text></svg>`);

(async () => {
  const BAR = 34, GAP = 6, summary = [];
  const pairs = [];
  for (const shot of shots) {
    const metaA = await sharp(path.join(dirA, `${shot}.png`)).metadata();
    const H = Math.round(W * metaA.height / metaA.width);
    const left = await sharp(path.join(dirA, `${shot}.png`)).resize(W, H).png().toBuffer();
    const right = await sharp(path.join(dirB, `${shot}.png`)).resize(W, H).png().toBuffer();
    const eA = entry(mA, shot), eB = entry(mB, shot);
    const full = await sharp({ create: { width: W * 2 + GAP, height: H + BAR * 2, channels: 3, background: '#080b10' } })
      .composite([
        { input: bar(shot.replace('__', '  ·  '), W * 2 + GAP, BAR), left: 0, top: 0 },
        { input: bar(caption(nameA, eA), W, BAR), left: 0, top: BAR },
        { input: bar(caption(nameB, eB), W, BAR), left: W + GAP, top: BAR },
        { input: left, left: 0, top: BAR * 2 },
        { input: right, left: W + GAP, top: BAR * 2 },
      ]).png().toBuffer();
    fs.writeFileSync(path.join(out, `${shot}.png`), full);
    pairs.push(full);
    summary.push({ shot, a: { render: eA?.telemetry?.render ?? null, frame: eA?.metrics?.frame ?? null, settled: eA?.worldSettled ?? null }, b: { render: eB?.telemetry?.render ?? null, frame: eB?.metrics?.frame ?? null, settled: eB?.worldSettled ?? null } });
    console.log(`PAIR ${shot}`);
  }
  // Half-size sheet of every pair.
  const halves = [];
  for (const p of pairs) { const m = await sharp(p).metadata(); halves.push({ buf: await sharp(p).resize(Math.round(m.width / 2)).png().toBuffer(), w: Math.round(m.width / 2), h: Math.round(m.height / 2) }); }
  const sheetW = Math.max(...halves.map(h => h.w)), sheetH = halves.reduce((s, h) => s + h.h + GAP, 0);
  let y = 0; const layers = halves.map(h => { const l = { input: h.buf, left: 0, top: y }; y += h.h + GAP; return l; });
  await sharp({ create: { width: sheetW, height: sheetH, channels: 3, background: '#080b10' } }).composite(layers).png().toFile(path.join(out, 'sheet.png'));
  fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify({ a: nameA, b: nameB, shots: summary }, null, 2));
  console.log(`DONE ${shots.length} pairs -> ${out}`);
})().catch(e => { console.error(e); process.exit(1); });
