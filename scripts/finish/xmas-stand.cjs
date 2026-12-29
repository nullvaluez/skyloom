/** A suburb by night from the air without the game, in some seconds a picture (homes/yule.js): nine tiles with the streets of Powell, their homes, strings of light, wound trees and street lamps.
 *
 *   node scripts/finish/xmas-stand.cjs OUT shots.json [name,name]        while somebody plays only by the processor: bash F/tools/soft.sh node scripts/finish/xmas-stand.cjs ...
 *
 * shots.json: { "_": { what all share }, "name": { eye: [x, y, z], at: [x, y, z], fov, size, sun: { el, side }, dusk, late, night, seconds, hide, off: true: the lights of before } }, metres from the middle tile's middle, north is -z. Serves the working tree, no build.
 */
const fs = require('node:fs'), path = require('node:path'), { register } = require('node:module'), { pathToFileURL } = require('node:url'), { open } = require('./doorstep-stand.cjs');
const [out, list, names] = process.argv.slice(2), b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
(async () => {
  register('../_node-resolve.mjs', pathToFileURL(__filename)); const { T, X, Y, town } = await import('./_xmas-town.mjs'), { packLamps } = await import('../../lib/fly/finish/homes/lamps.js'); fs.mkdirSync(out, { recursive: true });
  const all = JSON.parse(fs.readFileSync(list, 'utf8')), base = all._ ?? {}, want = names ? names.split(',') : Object.keys(all).filter((n) => n !== '_'), t0 = Date.now(), said = (n, t) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4), n, t);
  for (const off of [true, false]) {
    const mine = want.filter((n) => !!({ ...base, ...all[n] }).off === off); if (!mine.length) continue; let ground = null;
    const tiles = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const t = town({ x: X + dx, y: Y + dy, ...(!off && { xmas: true }) }); tiles.push({ dx, dy, n: t.pack.n, rows: b64(t.pack.rows), kept: b64(t.pack.kept), wraps: b64(t.built.wraps), lamps: b64(packLamps(t.built.lamps, 0, T)), far: b64(t.far.rows) }); ground ??= { side: t.site.n, data: b64(t.site.solid) }; } said('homes', `${tiles.reduce((s, t) => s + t.n, 0)}`);
    const stand = await open(off ? 'FINISH_DOORSTEP,-FINISH_XMAS' : 'FINISH_DOORSTEP,FINISH_XMAS'); await stand.page.evaluate(() => import('/scripts/finish/_xmas-stand.mjs')); said('suburb', JSON.stringify(await stand.page.evaluate((k) => globalThis.suburb.open(k), { T, tiles, ground })));
    for (const n of mine) { const r = await stand.page.evaluate((s) => globalThis.suburb.take(s), { ...base, ...all[n] }); for (const [ext, data] of Object.entries(r.files)) fs.writeFileSync(path.join(out, `${n}.${ext}`), Buffer.from(data, 'base64')); said(n, r.said ?? ''); }
    await stand.close();
  }
  process.exit(0);
})().catch((e) => { console.log('FAIL', String(e.stack ?? e.message).slice(0, 4000)); process.exit(1); });
