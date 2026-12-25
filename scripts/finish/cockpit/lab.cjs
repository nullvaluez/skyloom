/** The cabin alone, in seconds: the game's own interior code over a plain sky, without the game. For building interiors.
 *   node scripts/finish/cockpit/lab.cjs --out=<dir> [--id=vector] [--views=golden,noon,night] [--size=5120x1440] [--cpu]
 * A view is light[/yaw:pitch[:fov[:sunAzimuth:sunElevation]]] in degrees; right and up are positive. --set=js runs before each view (it = interior, sky, run = runtime).
 * --peek takes what peek.sh built, --baked what `bake.sh <id> 48 hold` left, where there is one. --world=frame.png puts a frame of the game behind the cabin.
 * --bench=240 adds what every call costs the main thread in a turn, milliseconds; --cost=120 what it costs the graphics card at the owner's size.
 * --cpu draws without the graphics card and needs no slot. */
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const { take } = require('../slot.cjs');
const args = Object.fromEntries(process.argv.slice(2).map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const root = path.resolve(__dirname, '../../..'), out = path.resolve(args.out || '.'), [w, h] = String(args.size || '5120x1440').split('x').map(Number);
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.html': 'text/html' };
// Of IMAGE's frame the lab has the display stage and the exposure; its jitter is played by lab.html.
const PICTURE = "export { picture } from './skylight.js'; export const MOVER = { COCKPIT: 0 }; export const setMover = () => {}; export const addStage = () => () => {}; export const jitterMatrix = (m) => window.labJitter?.(m) ?? m;";
// The moving map's ground: a coast with a river, woods and a town of square blocks, in the shape of the game's surface bands.
const GROUND = `import { DataTexture, RedFormat, Vector2, Vector4 } from 'three'; export const EARTH_CLASS_LAYOUT = { width: 1024, height: 1536, bands: [[0, 0, 512], [512, 0, 512], [0, 512, 1024]] };
const data = new Uint8Array(1024 * 1536), SPAN = [19568, 9784, 2446], N = [128, 128, 256], n = (x, y) => Math.sin(x * 1.7 + Math.sin(y * 1.3) * 1.4) + Math.sin(y * 2.1 + Math.sin(x * .9) * 1.7) + .5 * Math.sin(x * 5.3 + y * 3.1);
for (let b = 0; b < 3; b++) for (let j = 0; j < 4 * N[b]; j++) for (let i = 0; i < 4 * N[b]; i++) { const m = SPAN[b] / N[b], x = (i - 2 * N[b]) * m / 5200, y = (j - 2 * N[b]) * m / 5200, r = Math.abs(x + .35 * Math.sin(y * .8) + .25); data[(EARTH_CLASS_LAYOUT.bands[b][1] + j) * 1024 + EARTH_CLASS_LAYOUT.bands[b][0] + i] = r < .13 || y - .3 * Math.sin(x) > 1.6 ? 8 : n(x, y) > 1.1 ? 2 : n(y + 4, x) > .9 ? 3 : n(x + 9, y) > .2 ? 7 : 1; }
const t = new DataTexture(data, 1024, 1536, RedFormat); t.needsUpdate = true; export const EARTH_UNIFORMS = { uEarthClasses: { value: t } }; for (let b = 0; b < 3; b++) { EARTH_UNIFORMS['uEarthBounds' + b] = { value: new Vector4(-2 * SPAN[b], -2 * SPAN[b], SPAN[b], N[b]) }; EARTH_UNIFORMS['uEarthSlots' + b] = { value: new Vector2() }; }`;
const CANVAS = "import { Vector3, Vector4 } from 'three'; export const LEVELS = 5, WINDOW = 8; const v = (n) => ({ value: Array.from({ length: n }, () => new Vector4()) }); export const LAND_UNIFORMS = { uLandCanvas: { value: null }, uLandWin: v(5), uLandRect: v(5), uLandPage: v(80), uLandMix: { value: new Vector4() }, uLandLamp: { value: new Vector3() } };";
(async () => {
  fs.mkdirSync(out, { recursive: true });
  if (!args.cpu && w * h > 1280 * 720) await take('gpu'); // a small page is no burden to the others
  const browser = await chromium.launch({ channel: 'chrome', args: args.cpu ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 1500)));
  page.on('console', (m) => { if (m.type() !== 'debug') console.log(m.type(), m.text().slice(0, 1800)); });
  await page.route('http://localhost:9/**', (r) => {
    let p = decodeURIComponent(new URL(r.request().url()).pathname);
    if (p === '/lib/fly/finish/image/api.js') return r.fulfill({ contentType: 'text/javascript', body: PICTURE });
    if (p === '/lib/fly/earth-surface-material.js') return r.fulfill({ contentType: 'text/javascript', body: GROUND });
    if (p === '/lib/fly/finish/land/canvas.js') return r.fulfill({ contentType: 'text/javascript', body: CANVAS });
    if (p === '/world.png') return r.fulfill({ contentType: 'image/png', body: fs.readFileSync(args.world) });
    if (p === '/') return r.fulfill({ contentType: 'text/html', body: fs.readFileSync(path.join(__dirname, 'lab.html')) });
    const peek = path.join(root, 'art/finish/cockpit/work', args.baked ? 'baked' : 'peek', p.replace('/finish/cockpit/', ''));
    p = (args.peek || args.baked) && p.startsWith('/finish/cockpit/') && fs.existsSync(peek) ? peek : p.startsWith('/finish/') ? path.join(root, 'public', p) : path.join(root, p);
    if (!path.extname(p)) p += '.js';
    if (!fs.existsSync(p)) console.log('missing', p);
    if (!fs.existsSync(p)) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: TYPES[path.extname(p)] ?? 'application/octet-stream', body: fs.readFileSync(p) });
  });
  await page.goto('http://localhost:9/');
  await page.waitForFunction(() => window.lab, undefined, { timeout: 240000 });
  await page.evaluate((id) => window.lab.load(id), args.id || 'vector');
  if (args.world) await page.evaluate(() => window.lab.world('/world.png'));
  for (const view of String(args.views || 'golden,noon,night').split(',')) {
    const t0 = Date.now();
    await page.evaluate(([v, set]) => window.lab.show(v, set), [view, typeof args.set === 'string' ? args.set : '']);
    const file = path.join(out, view.replace(/[/:]/g, '_') + '.png');
    await page.screenshot({ path: file });
    console.log(`LAB ${file} ${Date.now() - t0} ms`);
  }
  if (args.cost) console.log('COST', args.id || 'vector', JSON.stringify(await page.evaluate((n) => window.lab.cost(n), Number(args.cost) || 120)), 'ms on the card, median (least)');
  if (args.run) console.log('RUN', JSON.stringify(await page.evaluate(args.run))); // any question to the page: it = the interior
  if (args.bench) console.log('BENCH', args.id || 'vector', JSON.stringify(await page.evaluate((n) => window.lab.bench(n), Number(args.bench) || 240)), 'ms a frame');
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
