/** The parachute without the game: lib/fly/finish/foot/kit/ over a plain country, in the game's own light, in some seconds a picture. While the owner plays, only through the soft browser:
 *
 *   bash F/tools/soft.sh node scripts/finish/kit-stand.cjs OUT shots.json [name,name]      pictures: { "name": { canopy: { film, way, left, right, front, bank, nod }, look: [turn, up], fov, size, sun: { el, az }, paints } }
 *   { ..., "landed": 3, "from": [0, 0.6, 3], "look": [180, -10] }                      so many s after the touch, seen from there (m from where he has landed)
 *   { "play": {}, "until": 2.1 }                      a jump as JUMP flies it, one picture of it, so many s after the throw
 *   ... --page=_exit-stand.mjs                       the ways out of the aircraft (foot/exit/) instead: { "name": { id, open, eye, look, fov, sun } }
 *   ... kit-stand.cjs OUT shots.json name --film=12:30        a jump as a film, 12 s at 30 pictures a second: { "name": { "play": { hands: [[5, 7, { left: 0.6 }]], looks: [[5, 9, 0, 80]] } } }
 *
 * Serves the working tree as it is, no build. What the wing imports from the rest of the game and does not need here is answered with a stub.
 */
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '../..'), { chromium } = require('playwright');
const [out, list, names] = process.argv.slice(2), option = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const STUBS = {
  '/stub/zustand.js': 'export const create = (f) => { if (!f) return create; let s; const set = (p) => { s = { ...s, ...(typeof p === "function" ? p(s) : p) }; }, use = (pick) => (pick ? pick(s) : s); Object.assign(use, { getState: () => s, setState: set, subscribe: () => () => {} }); s = f(set, () => s, use); return use; };',
  '/stub/react.js': 'const no = () => {}; export const useEffect = no, useLayoutEffect = no, useRef = (v) => ({ current: v }), useState = (v) => [v, no], useMemo = (f) => f(), useCallback = (f) => f, useSyncExternalStore = (s, g) => g(), useId = () => "x", createContext = no, useContext = no, memo = (f) => f, forwardRef = (f) => f; export default {};',
  '/lib/fly/finish/cockpit/displays/chart.js': "import { Scene, WebGLRenderTarget } from 'three'; export class Chart { constructor() { this.target = new WebGLRenderTarget(4, 4); this.scene = new Scene(); } update() {} dispose() { this.target.dispose(); } }",
  '/stub/middleware.js': 'export const persist = (f) => f, subscribeWithSelector = (f) => f, createJSONStorage = () => null, devtools = (f) => f;',
  '/lib/fly/finish/screens/player-settings.js': 'export const playerSettings = () => ({ shake: 1 }), onPlayerSettings = () => () => {};',
  '/lib/fly/finish/image/town.js': 'export const massAt = () => 0, wallsAhead = () => 0, townAhead = () => globalThis.__town ?? 0;',
  '/lib/fly/airport-watch-runtime.js': 'export const drawnPoint = () => {};',
  '/lib/fly/toy-world/world-bend.js': 'export const getBend = () => ({ cx: 0, cz: 0, k: 0 });',
  '/lib/fly/finish/flight/surroundings.js': 'export const createSurroundings = () => ({ freeLine: () => 1 });',
  '/lib/fly/cloud-arrival.js': 'export const arrivalDisplay = { veil: 0, earth: true }, arrivalCovered = () => false;',
  '/lib/fly/lounge-fidelity.js': 'export const binocularDisplay = { density: 0 };',
  '/lib/fly/finish/image/api.js': "export { MOVER, allocMover, freeMover, setMover } from './movers.js'; export { picture } from './skylight.js'; export { flyView, jitterMatrix, shake } from './view.js'; export const addStage = (s) => { (globalThis.__stages ??= []).push(s); return () => {}; };",
};
const PAGE = `<!doctype html><meta charset="utf-8"><script>window.process={env:{NODE_ENV:"production"}}</script><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/examples/":"/node_modules/three/examples/","three/src/":"/node_modules/three/src/","react":"/stub/react.js","zustand":"/stub/zustand.js","zustand/middleware":"/stub/middleware.js","postprocessing":"/node_modules/postprocessing/build/index.js","@/":"/"}}</script><script type="module" src="/scripts/finish/${option.page || '_kit-stand.mjs'}"></script>`;
const KIND = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.jsx': 'text/javascript', '.bin': 'application/octet-stream', '.json': 'application/json', '.webp': 'image/webp' };
function serve() {
  const server = http.createServer((q, a) => {
    const name = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (name === '/') { a.setHeader('content-type', 'text/html'); return a.end(PAGE); }
    const file = ['', '.js', '.mjs', '/index.js'].map((e) => name + e).find((n) => STUBS[n] || [ROOT, path.join(ROOT, 'public')].some((r) => fs.statSync(path.join(r, n), { throwIfNoEntry: false })?.isFile()));
    if (!file) { a.statusCode = 404; return a.end(); }
    a.setHeader('content-type', KIND[path.extname(file)] ?? 'application/octet-stream');
    return a.end(STUBS[file] ?? fs.readFileSync([ROOT, path.join(ROOT, 'public')].map((r) => path.join(r, file)).find((f) => fs.existsSync(f))));
  });
  return new Promise((done) => { server.listen(0, '127.0.0.1', () => done(server)); });
}
/** -> { take(state), close() } */
async function open() {
  const server = await serve(), browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }), page = await (await browser.newContext({ viewport: { width: 400, height: 300 } })).newPage();
  page.on('pageerror', (e) => console.log('PAGE', e.message.slice(0, 800))); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('PAGE', m.text().slice(0, 1500)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/`, { timeout: 240000 }); await page.waitForFunction(() => !!globalThis.stand, undefined, { timeout: 300000 });
  await page.evaluate(() => { globalThis.__softSkip = false; });
  return { take: async (s) => Buffer.from(await page.evaluate((x) => globalThis.stand.take(x), s), 'base64'), page, close: async () => { await browser.close(); server.close(); } };
}
module.exports = { open };

if (require.main === module) (async () => {
  fs.mkdirSync(out, { recursive: true });
  const all = JSON.parse(fs.readFileSync(list, 'utf8')), base = all._ ?? {}, want = names && !names.startsWith('--') ? names.split(',') : Object.keys(all).filter((n) => n !== '_'), t0 = Date.now(), stand = await open();
  const say = (x) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4), x);
  for (const n of want) {
    const s = { ...base, ...all[n], canopy: { ...base.canopy, ...all[n].canopy } };
    if (!option.film) { fs.writeFileSync(path.join(out, `${n}.png`), await stand.take(s)); say(n); continue; }
    const [sec, hz] = option.film.split(':').map(Number), dir = path.join(out, n); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    for (let i = 0; i < sec * hz; i++) { fs.writeFileSync(path.join(dir, `p${String(i + 1).padStart(4, '0')}.png`), await stand.take({ ...s, goes: i > 0, settle: 1, clock: 1 / hz, samples: s.samples ?? 4 })); if (i % hz === 0) say(`${n} ${i / hz} s`); }
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(hz), '-i', path.join(dir, 'p%04d.png'), '-c:v', 'libx264', '-threads', '4', '-crf', '17', '-pix_fmt', 'yuv420p', path.join(out, `${n}.mp4`)], { encoding: 'utf8' }); say(r.status === 0 ? `${n}.mp4` : r.stderr);
  }
  await stand.close(); process.exit(0); // soft.sh keeps a helper alive beside us
})().catch((e) => { console.log('FAIL', String(e.message).slice(0, 3000)); process.exit(1); });
