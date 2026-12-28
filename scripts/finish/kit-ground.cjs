/** One's own boots on the ground at one's feet, without the game: the street of ground-stand.cjs under the game's light, sun maps, occlusion and last pass, and somebody who walks over it or comes down on it, seen with his own eyes.
 *
 *   bash F/tools/soft.sh node scripts/finish/kit-ground.cjs OUT shots.json [name,name] [--film=12:30]
 *
 * shots.json as for ground-stand.cjs, and walk: { from: [x, z], heading, sec, hands: [[from s, to s, { ahead, side, fast }]], looks: [[from s, to s, aside, up]], air: { agl } } (_kit-ground.mjs). Serves the working tree, no build.
 */
const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process'), { open } = require('./doorstep-stand.cjs');
/** What the kit asks of the rest of the game and does not need here, as in kit-stand.cjs. */
const STUBS = {
  'lib/fly/airport-watch-runtime.js': 'export const drawnPoint = () => {};', 'lib/fly/toy-world/world-bend.js': 'export const getBend = () => ({ cx: 0, cz: 0, k: 0 });', 'lib/fly/finish/flight/surroundings.js': 'export const createSurroundings = () => ({ freeLine: () => 1 });',
  'lib/fly/finish/image/api.js': "export { MOVER, allocMover, freeMover, setMover } from './movers.js'; export { picture } from './skylight.js'; export { flyView, jitterMatrix, shake } from './view.js'; export const addStage = (s) => { (globalThis.__stages ??= []).push(s); return () => {}; };",
};
const [out, list, names] = process.argv.slice(2).filter((a) => !a.startsWith('--')), film = process.argv.find((a) => a.startsWith('--film='))?.slice(7).split(':').map(Number);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const all = JSON.parse(fs.readFileSync(list, 'utf8')), base = all._ ?? {}, want = names ? names.split(',') : Object.keys(all).filter((n) => n !== '_'), t0 = Date.now(), stand = await open(), said = (n, t) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4), n, t);
  await stand.page.evaluate(() => import('/scripts/finish/_ground-stand.mjs')); for (const [name, body] of Object.entries(STUBS)) await stand.page.route(`**/${name}`, (r) => r.fulfill({ contentType: 'text/javascript', body })); await stand.page.evaluate(() => import('/scripts/finish/_kit-ground.mjs')); said('he', 'is there');
  const take = async (s, to) => { const r = await stand.page.evaluate((x) => globalThis.kitground.take(x), s); for (const [ext, data] of Object.entries(r.files)) fs.writeFileSync(`${to}.${ext}`, Buffer.from(data, 'base64')); return r.said ?? ''; };
  for (const n of want) {
    const s = { ...base, ...all[n], walk: { ...base.walk, ...all[n].walk } }; if (!film) { said(n, await take(s, path.join(out, n))); continue; }
    const [sec, hz] = film, dir = path.join(out, n); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); let last = '';
    for (let i = 0; i < sec * hz; i++) last = await take({ ...s, goes: i ? 1 / hz : 0, jpg: true }, path.join(dir, `p${String(i + 1).padStart(4, '0')}`));
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(hz), '-i', path.join(dir, 'p%04d.jpg'), '-c:v', 'libx264', '-threads', '4', '-crf', '17', '-pix_fmt', 'yuv420p', path.join(out, `${n}.mp4`)], { encoding: 'utf8' }); said(n, `${last} ${r.stderr}`);
  }
  await stand.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', String(e.message).slice(0, 4000)); process.exit(1); });
