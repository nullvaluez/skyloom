/** A house one stands before, without the game: lib/fly/finish/doorstep/ on a plain lawn, in the game's own light, sun maps, occlusion and last pass, in some seconds a picture.
 *
 *   node scripts/finish/doorstep-stand.cjs OUT shots.json [name,name]        while the owner plays only through the soft browser: bash F/tools/soft.sh node scripts/finish/doorstep-stand.cjs ...
 *
 * number: a text to write on it as the game does (doorstep/number.js). seen: how much of it is there while it takes the place of its plain twin (0..1).
 * shots.json: { "_": { what all share }, "name": { house, today, eye: [x, y, z], at: [x, y, z], fov, size: [w, h], sun: { el, side }, overcast, samples } }. Places are the house's own: x right as one sees
 * it from the street, y up, z towards the street, metres. house: a module that exports the sheet of a house, or path#name (path from the repository's root, or absolute). today: a row's numbers, for today's home at that place.
 * through: a picture of another renderer (raw floats, linear light, bottom row first), shown by the game's last pass. dump: writes the sky (equirect, floats) and the light's numbers for such a renderer.
 * Serves the working tree as it is, no build. What the light imports from the rest of the game and does not need here is answered with a stub.
 */
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '../..'), { chromium } = require('playwright');
const [out, list, names] = process.argv.slice(2);
const STUBS = {
  '/lib/fly/finish/image/town.js': 'export const massAt = () => 0, wallsAhead = () => 0, townAhead = () => globalThis.__town ?? 0;',
  '/lib/fly/cloud-arrival.js': 'export const arrivalDisplay = { veil: 0, earth: true }, arrivalCovered = () => false;',
  '/lib/fly/lounge-fidelity.js': 'export const binocularDisplay = { density: 0 };',
  '/lib/fly/airport-watch-runtime.js': 'export const drawnPoint = () => null;',
  '/stub.js': `const store=(init)=>{let s;const set=(p)=>{s={...s,...(typeof p==='function'?p(s):p)};},get=()=>s,api={getState:get,setState:set,subscribe:()=>()=>{}};s=init(set,get,api)??{};return Object.assign((f)=>f?f(s):s,api);};
export const create=(init)=>init?store(init):store,persist=(f)=>f,createJSONStorage=()=>null,subscribeWithSelector=(f)=>f,devtools=(f)=>f,wrap=(x)=>x,proxy=(x)=>x,expose=()=>{},releaseProxy=0,useFrame=()=>{},useThree=()=>{},useEffect=()=>{},useMemo=(f)=>f(),useRef=(v)=>({current:v}),useState=(v)=>[v,()=>{}];export class VectorTile{};export class PbfReader{};export default {};`,
};
const BARE = ['zustand', 'zustand/middleware', 'react', '@mapbox/vector-tile', 'pbf', 'earcut', 'comlink', '@react-three/fiber'];
const PAGE = `<!doctype html><meta charset="utf-8"><script>window.process={env:{NODE_ENV:"production"}}</script><script type="importmap">${JSON.stringify({ imports: { three: '/node_modules/three/build/three.module.js', 'three/': '/node_modules/three/', postprocessing: '/node_modules/postprocessing/build/index.js', '@/': '/', ...Object.fromEntries(BARE.map((k) => [k, '/stub.js'])) } })}</script><script type="module" src="/scripts/finish/_doorstep-stand.mjs"></script>`;
const KIND = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.jsx': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };

function serve() {
  const server = http.createServer((q, a) => {
    const name = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (name === '/') { a.setHeader('content-type', 'text/html'); return a.end(PAGE); }
    const roots = name.startsWith('/abs/') ? [''] : [ROOT, path.join(ROOT, 'public')], bare = name.startsWith('/abs/') ? name.slice(5) : name; // /abs/C:/...: a sheet that stays out of the repository
    const file = ['', '.js', '.mjs', '/index.js'].map((e) => bare + e).find((n) => STUBS[n] || roots.some((r) => fs.statSync(path.join(r, n), { throwIfNoEntry: false })?.isFile()));
    if (!file) { console.log('404', name); a.statusCode = 404; return a.end(); }
    a.setHeader('content-type', KIND[path.extname(file)] ?? 'application/octet-stream');
    return a.end(STUBS[file] ?? fs.readFileSync(roots.map((r) => path.join(r, file)).find((f) => fs.existsSync(f))));
  });
  return new Promise((done) => { server.listen(0, '127.0.0.1', () => done(server)); });
}

/** -> { take(state) -> png, page, close() } */
async function open(flags = 'FINISH_DOORSTEP') {
  const server = await serve(), browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }), page = await (await browser.newContext({ viewport: { width: 400, height: 300 } })).newPage();
  page.setDefaultTimeout(0);
  page.on('pageerror', (e) => console.log('PAGE', e.message.slice(0, 1200))); page.on('console', (m) => { const t = m.text(); if (!/GPU stall|deprecated|THREE.WebGLShadowMap/.test(t)) console.log('PAGE', t.slice(0, 2500)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/?flags=${flags}`); await page.waitForFunction(() => !!globalThis.stand, undefined, { timeout: 300000 });
  await page.evaluate(() => { globalThis.__softSkip = false; }); // softgl.cjs spares pictures of the game's own window; here every draw counts
  return { take: (s) => page.evaluate((x) => globalThis.stand.take(x), s), page, close: async () => { await browser.close(); server.close(); } };
}
module.exports = { open };

if (require.main === module) (async () => {
  fs.mkdirSync(out, { recursive: true });
  const all = JSON.parse(fs.readFileSync(list, 'utf8')), base = all._ ?? {}, here = path.dirname(path.resolve(list)), want = names ? names.split(',') : Object.keys(all).filter((n) => n !== '_'), t0 = Date.now(), stand = await open();
  for (const n of want) {
    const s = { ...base, ...all[n] };
    if (s.through) s.through = fs.readFileSync(path.resolve(here, s.through)).toString('base64');
    const r = await stand.take(s);
    for (const [ext, data] of Object.entries(r.files)) fs.writeFileSync(path.join(out, `${n}.${ext}`), Buffer.from(data, 'base64'));
    console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4), n, r.said ?? '');
  }
  await stand.close(); process.exit(0); // soft.sh keeps a helper alive beside us
})().catch((e) => { console.log('FAIL', String(e.message).slice(0, 3000)); process.exit(1); });
