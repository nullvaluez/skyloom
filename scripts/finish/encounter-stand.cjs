/** What one meets on the way (lib/fly/finish/encounters/) without the game, in some seconds a picture: over dark water, in the light and the last pass of the game.
 *
 *   node scripts/finish/encounter-stand.cjs OUT shots.json [name,name]        while somebody plays only by the processor: bash F/tools/soft.sh node scripts/finish/encounter-stand.cjs ...
 *
 * shots.json: { "_": { what all share }, "name": { t: second of the show, own: an aircraft of the hangar at its end, paint: its three colours, guest: { at, way } of whoever flies through, or boat: { kind: 'salute' | 'parade', heading, wind: [x, z] } instead, eye: [x, y, z], at: [x, y, z], fov, size, sun: { el, side }, wide: metres of water from bank to bank } }, metres from the middle, north is -z. Serves the working tree, no build.
 */
const fs = require('node:fs'), path = require('node:path'), { open } = require('./doorstep-stand.cjs');
const [out, list, names] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true }); const all = JSON.parse(fs.readFileSync(list, 'utf8')), base = all._ ?? {}, want = names ? names.split(',') : Object.keys(all).filter((n) => n !== '_'), t0 = Date.now(), said = (n, t) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4), n, t);
  const stand = await open('FINISH_DOORSTEP,FINISH_ENCOUNTERS'); await stand.page.evaluate(() => import('/scripts/finish/_encounter-stand.mjs')); said('stand', 'open');
  for (const n of want) { const r = await stand.page.evaluate((s) => globalThis.encounter.take(s), { ...base, ...all[n] }); for (const [ext, data] of Object.entries(r.files)) fs.writeFileSync(path.join(out, `${n}.${ext}`), Buffer.from(data, 'base64')); said(n, r.said ?? ''); }
  await stand.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', String(e.stack ?? e.message).slice(0, 4000)); process.exit(1); });
