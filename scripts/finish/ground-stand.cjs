/** The ground at one's feet without the game: a street with kerbs, walks, drives and lawns, painted by the game's own painters, under the light, the sun maps, the occlusion and the last pass of doorstep-stand.cjs.
 *
 *   node scripts/finish/ground-stand.cjs OUT shots.json [name,name]        on the graphics card: bash F/tools/card.sh node scripts/finish/ground-stand.cjs ...
 *
 * shots.json as for doorstep-stand.cjs (house: scripts/finish/fixtures/doorstep-houses.mjs#gabled stands well with its drive), and street: { rgb, drive, lawn: sRGB of the photograph, wide: m }. Serves the working tree, no build.
 */
const fs = require('node:fs'), path = require('node:path'), { open } = require('./doorstep-stand.cjs');
const [out, list, names] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const all = JSON.parse(fs.readFileSync(list, 'utf8')), base = all._ ?? {}, want = names ? names.split(',') : Object.keys(all).filter((n) => n !== '_'), t0 = Date.now(), stand = await open(), said = (n, t) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4), n, t);
  await stand.page.evaluate(() => import('/scripts/finish/_ground-stand.mjs')); said('ground', 'is there');
  for (const n of want) { const r = await stand.page.evaluate((s) => globalThis.ground.take(s), { ...base, ...all[n] }); for (const [ext, data] of Object.entries(r.files)) fs.writeFileSync(path.join(out, `${n}.${ext}`), Buffer.from(data, 'base64')); said(n, r.said ?? ''); }
  await stand.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', String(e.message).slice(0, 4000)); process.exit(1); });
