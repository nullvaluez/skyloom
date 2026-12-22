/** WILD_COVER changes when the forest comes, not what it is: the same places with the flag off, on and on again.
 *
 *   node scripts/wild/cover-identity.cjs [--port=3452] [--dist=.next] [--places=smokies,powell] [--out=<dir>]
 *
 * The map service is played from the same AWS files (cover-agreement.mjs shows they agree pixel for pixel), so its limits
 * cannot make the arms differ. Every settled tile is compared by what the worker made of it, and the picture by pixel.
 * on / on2 is the noise: streaming order alone moves a few tiles' heights, and with them a few trees.
 */
const { chromium } = require('playwright');
const sharp = require('sharp');
const fs = require('node:fs'), path = require('node:path');
const { pathToFileURL } = require('node:url');
const { PLACES, root, wait, restart, lock, touch, unlock, init, enter, visit } = require('./cover-page.cjs');
const args = Object.fromEntries(process.argv.slice(2).map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const port = Number(args.port || 3452), out = path.resolve(args.out || '.graphics-review/cover/identity'), names = String(args.places || 'smokies,powell,alps').split(',');
fs.mkdirSync(out, { recursive: true });
const COLOURS = [[10, 0x006400], [20, 0xffbb22], [30, 0xffff4c], [40, 0xf096ff], [50, 0xfa0000], [60, 0xb4b4b4], [70, 0xf0f0f0], [80, 0x0064c8], [90, 0x0096a0], [95, 0x00cf75], [100, 0xfae6a0]];

(async () => {
  require('node:module').register(pathToFileURL(path.join(root, 'scripts/_node-resolve.mjs')).href);
  const T = await import(pathToFileURL(path.join(root, 'lib/fly/land-cover-tiles.js')).href), palette = new Map(COLOURS), blocks = new Map();
  const png = async (z, x, y) => {
    const b = T.landCoverBlock(z, x, y);
    if (!blocks.has(b.url)) blocks.set(b.url, fetch(`http://127.0.0.1:${port}${b.url}`).then(async (r) => new Uint8Array(require('node:zlib').inflateSync(Buffer.from(await r.arrayBuffer()).subarray(T.LAND_COVER_HEAD)))));
    const c = T.landCoverTile(await blocks.get(b.url), b.i, b.j), px = Buffer.alloc(c.length * 4); for (let i = 0; i < c.length; i++) { const v = palette.get(c[i]); if (v !== undefined) { px[i * 4] = v >> 16; px[i * 4 + 1] = v >> 8 & 255; px[i * 4 + 2] = v & 255; px[i * 4 + 3] = 255; } }
    return sharp(px, { raw: { width: 256, height: 256, channels: 4 } }).png().toBuffer();
  };
  await restart(port, args.dist); const got = {};
  for (const arm of ['off', 'on', 'on2']) {
    await lock();
    const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] }), page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
    await page.addInitScript(init); await page.addInitScript(() => { window.__flySunOverride = Date.UTC(2026, 8, 22, 19); window.__flyCloudFreeze = true; });
    await page.route('**/api/aircraft?**', (r) => r.fulfill({ json: { ac: [], now: Date.now(), total: 0, source: 'review' } })); await page.route('**/api/weather**', (r) => r.fulfill({ json: { found: false } }));
    await page.route('**wmts.terrascope.be/**', async (r) => { const q = new URL(r.request().url()).searchParams; await r.fulfill({ contentType: 'image/png', body: await png(+q.get('TILEMATRIX'), +q.get('TILECOL'), +q.get('TILEROW')), headers: { 'access-control-allow-origin': '*' } }); });
    await page.goto(`http://127.0.0.1:${port}/?graphicsReview=1&flags=${arm === 'off' ? '-' : ''}WILD_COVER`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => !!window.__fly?.operations && !!window.__flyStore && !!window.__wildForest?.engine.worker.near, undefined, { timeout: 180000 });
    await page.evaluate(enter); await page.waitForFunction(() => !window.__fly.worldLoading && window.__wildForest.bake?.done, undefined, { timeout: 120000 }).catch(() => {});
    for (const name of names) {
      touch(); const v = await page.evaluate(visit, { p: PLACES[name], limit: 90000 });
      await page.waitForFunction(() => { const r = window.__fly; return !r.worldLoading && r.terraStats?.sharp && !['satBuildings', 'satSkyline', 'satRoads', 'satVeg'].some((k) => ['queued', 'building', 'sampling', 'draping', 'births', 'dying'].some((f) => Number(r[k]?.stats?.[f] || 0) !== 0)); }, undefined, { timeout: 60000, polling: 500 }).catch(() => {});
      await wait(12000);
      const tiles = await page.evaluate(() => { if (window.__flyPlayer) window.__flyPlayer.visible = false; const o = {}; for (const t of window.__wildForest.engine.tiles.values()) if (t.dying === null && !t.sketch) o[`${t.ring}/${t.x}/${t.y}`] = t.state === 'live' ? { trees: t.count, blocks: Array.from(t.blocks).join(), cover: Array.from(t.cover).join(), forms: t.stats.forms.join() } : { state: t.state }; return o; });
      await wait(500); const file = path.join(out, `${name}-${arm}.png`);
      await page.evaluate(() => document.querySelector('canvas').setAttribute('data-look-canvas', '')); await page.screenshot({ path: file, style: 'body *{visibility:hidden!important}canvas{visibility:visible!important}', timeout: 60000 });
      (got[name] ??= {})[arm] = { tiles, file, full: v.at.full };
    }
    await browser.close(); unlock();
  }
  const diff = async (a, b) => { const [p, q] = await Promise.all([a, b].map((f) => sharp(f).removeAlpha().raw().toBuffer())); let sum = 0, over = 0; for (let i = 0; i < p.length; i += 3) { const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])); sum += d; if (d > 12) over++; } return `mean ${(sum / (p.length / 3)).toFixed(2)} levels, ${(over / (p.length / 3) * 100).toFixed(2)} % of pixels past 12`; };
  for (const name of names) for (const [a, b] of [['off', 'on'], ['on', 'on2']]) {
    const A = got[name][a].tiles, B = got[name][b].tiles, keys = new Set([...Object.keys(A), ...Object.keys(B)]), same = (k) => [...keys].filter((q) => A[q]?.[k] === B[q]?.[k] && A[q]?.state === B[q]?.state).length;
    console.log(`${name} ${a}/${b}: ${keys.size} tiles, same cover ${same('cover')}, same trees in every block ${same('blocks')}, same species ${same('forms')}; picture ${await diff(got[name][a].file, got[name][b].file)}`);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
