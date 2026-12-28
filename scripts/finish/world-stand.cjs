/** The light round whoever stands on the ground, without the game (lib/fly/finish/foot/world/near-light.js), beside the flight's own pass, on the street of ground-stand.cjs.
 *
 *   node scripts/finish/world-stand.cjs OUT shots.json [name,name]        on the graphics card: bash F/tools/card.sh node scripts/finish/world-stand.cjs ..., while the owner plays: bash F/tools/soft.sh ...
 *
 * shots.json as for ground-stand.cjs, and near: false | true | { reach, sun, contact, grain, floors, brightest }; a shot without it is taken both ways. Serves the working tree, no build.
 */
const fs = require('node:fs'), path = require('node:path'), { open } = require('./doorstep-stand.cjs');
const [out, list, names] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const all = JSON.parse(fs.readFileSync(list, 'utf8')), base = all._ ?? {}, want = names ? names.split(',') : Object.keys(all).filter((n) => n !== '_'), t0 = Date.now(), stand = await open('FINISH_DOORSTEP,FINISH_FOOT'), said = (n, t) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4), n, t);
  await stand.page.evaluate(() => import('/scripts/finish/_world-stand.mjs')); said('world', 'is there');
  for (const n of want) for (const [tail, near] of all[n].near === undefined ? [['-off', false], ['-on', true]] : [['', all[n].near]]) { const r = await stand.page.evaluate((s) => globalThis.world.take(s), { ...base, ...all[n], near }); for (const [ext, data] of Object.entries(r.files)) fs.writeFileSync(path.join(out, `${n}${tail}.${ext}`), Buffer.from(data, 'base64')); said(n + tail, r.said ?? ''); }
  await stand.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', String(e.message).slice(0, 4000)); process.exit(1); });
