/** WILD_COVER node gate: node scripts/verify-wild-cover.mjs (a few seconds, no network). */
import { register } from 'node:module';
import fs from 'node:fs';
import { deflateSync } from 'node:zlib';
register('./_node-resolve.mjs', import.meta.url);
const L = '../lib/fly/';
// The page's half reads its flag once, so it is turned on before anything loads.
globalThis.window = { __flyWildCoverOverride: { enabled: true }, location: { search: '' } };
const T = await import(L + 'land-cover-tiles.js'), S = await import(L + 'land-cover-source.mjs');
const { providerGuard } = await import('../app/api/provider-guard.mjs');
let fail = 0; const ok = (name, pass, note = '') => { console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${note ? '  ' + note : ''}`); if (!pass) fail++; };
const src = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const PX = T.LAND_COVER_PX, WORLD = 2 * Math.PI * 6378137;

// 1. The route takes one exact form of the question and nothing else.
ok('a canonical query is read back', JSON.stringify(T.parseLandCoverQuery(T.landCoverURL(14, 1102, 1547).slice('/api/land-cover'.length))) === '{"z":14,"bx":1102,"by":1547}');
const bad = ['', '?', '?v=2&z=14&x=1&y=1', '?v=1&z=14&x=1&y=1&a=1', '?z=14&v=1&x=1&y=1', '?v=1&z=10&x=1&y=1', '?v=1&z=15&x=1&y=1', '?v=1&z=14&x=4096&y=1', '?v=1&z=12&x=1&y=1024', '?v=1&z=14&x=01&y=1', '?v=1&z=14&x=-1&y=1', '?v=1&z=14&x=1.0&y=1', '?v=1&z=14&x=1&y=https://a', '?v=1&z=14&x=1%20&y=1', '?v=1&z=14&x=1&y=1#', '?v=1&z=14&x=1&y=1\n'];
ok('everything else is refused', bad.every((q) => T.parseLandCoverQuery(q) === null), `${bad.length} forms`);
const wrap = T.landCoverBlock(14, -1, 8000); ok('tiles wrap at the antimeridian', wrap.bx === 4095 && wrap.i === 3 && T.landCoverBlock(14, 0, -1) === null && T.landCoverBlock(14, 0, 2 ** 14) === null);

// 2. The overview each zoom is drawn from: read off the ESA map service on 76 real tiles (scripts/wild/cover-agreement.mjs).
const levels = (z) => [-60, -51, -48, 0, 33, 45, 48, 51, 60].map((lat) => S.landCoverLevel(z, lat)).join('');
ok('overviews match the map service', levels(14) === '000000000' && levels(12) === '112222111' && levels(11) === '223333222', [14, 12, 11].map(levels).join(' '));
ok('files: land has one, open ocean and the poles do not', S.landCoverFile(33, -84) === 'ESA_WorldCover_10m_2021_v200_N33W084_Map.tif' && S.landCoverFile(-3, -63)?.includes('S03W063') && S.landCoverFile(9, -150) === null && S.landCoverFile(84, 0) === null && S.landCoverFile(-63, 0) === null);

// 3. Resampling: files whose every pixel says where it is, read back and compared with the plain definition of nearest.
const mark = (lat, lon, level, px, py) => 1 + (Math.imul(px * 31 + py * 17 + lat * 7 + lon * 3 + level * 101, 2654435761) >>> 25);
const fake = async (_, lat, lon) => ({ getImage: async (level) => { const size = Math.floor(36000 / 2 ** level); return { getWidth: () => size, getHeight: () => size, readRasters: async ({ window: [x0, y0, x1, y1] }) => { const out = new Uint8Array((x1 - x0) * (y1 - y0)); for (let y = y0, i = 0; y < y1; y++) for (let x = x0; x < x1; x++) out[i++] = mark(lat, lon, level, x, y); return out; } }; } });
const nearest = (z, bx, by, i, j) => {
  const n = 2 ** z, lon = (bx * 4 + (i + .5) / 256) / n * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (by * 4 + (j + .5) / 256) / n))) * 180 / Math.PI, la = Math.floor(lat / 3) * 3, lo = Math.floor(lon / 3) * 3;
  if (!S.landCoverFile(la, lo)) return 0; const level = S.landCoverLevel(z, la), size = Math.floor(36000 / 2 ** level); return mark(la, lo, level, Math.floor((lon - lo) / 3 * size), Math.floor((la + 3 - lat) / 3 * size));
};
const blockOf = (z, lat, lon) => [z, Math.floor((lon + 180) / 360 * 2 ** z / 4), Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z / 4)];
let wrong = 0, seen = 0, zeros = 0;
for (const at of [[14, 40.2, -83.08], [12, 45.0, 9.0], [12, 48.0, 8.3], [11, -47.9, -72.5], [14, 36.0, -84.0], [12, 10.0, -150.0]]) {
  const [z, bx, by] = blockOf(...at), got = await S.readLandCover(z, bx, by, fake);
  for (let q = 0; q < 6000; q++) { const i = Math.imul(q, 40503) >>> 7 & 1023, j = Math.imul(q, 30011) >>> 5 & 1023, want = nearest(z, bx, by, i, j); seen++; if (!want) zeros++; if (got[j * PX + i] !== want) wrong++; }
}
ok('every pixel is the nearest one, across file seams, both hemispheres and a missing file', wrong === 0 && zeros === 6000, `${wrong} wrong of ${seen}, ${zeros} over open ocean`);

// 4. The service: a year for an answer, nothing for a failure, and a limit on both sides.
let reads = 0, down = false; const load = S.createLandCoverService({ read: async () => { reads++; await wait(5); if (down) throw Error('s3'); return new Uint8Array(PX * PX).fill(10); } });
const good = await load({ z: 14, bx: 1, by: 2 }), body = new Uint8Array(await good.arrayBuffer()); await load({ z: 14, bx: 1, by: 2 });
ok('an answer is cacheable for good and small', good.status === 200 && good.headers.get('cache-control').includes('immutable') && T.isLandCoverBody(body, { z: 14, bx: 1, by: 2 }) && !T.isLandCoverBody(body, { z: 14, bx: 2, by: 2 }) && body.length < 4000, `${body.length} bytes`);
ok('and is not made twice', reads === 1);
down = true; const lost = await load({ z: 14, bx: 9, by: 9 }); ok('a failure is never cached', lost.status === 503 && lost.headers.get('cache-control') === 'no-store'); down = false;
const flood = await Promise.all(Array.from({ length: 40 }, (_, i) => load({ z: 14, bx: 100 + i, by: 3 }))); ok('a flood is turned away, not queued', flood.filter((r) => r.status === 429).length === 16 && flood.every((r) => r.status === 200 || r.headers.get('cache-control') === 'no-store'));
const guard = providerGuard(3), asks = await Promise.all([1, 2, 3, 4].map(() => guard({ headers: new Headers() }, 'k', () => load({ z: 14, bx: 1, by: 2 })))); ok('one client is limited', asks.map((r) => r.status).join() === '200,200,200,429');
const rule = (await import('../next.config.mjs')).default; const sources = (await rule.headers()).filter((h) => h.headers.some((x) => x.key === 'Cache-Control' && x.value.includes('s-maxage=3'))).map((h) => new RegExp('^' + h.source.replace(/:path(\(.*\))?\*?/, (_, g) => g ?? '.*') + '$'));
ok('no site-wide header overrides that year', sources.length === 1 && !sources[0].test('/api/land-cover') && !sources[0].test('/api/city-height') && sources[0].test('/api/weather'));

// 5. The client. A fake route, a fake map service (all grass) and a fake store.
const saved = { fetch: globalThis.fetch, caches: globalThis.caches, OffscreenCanvas: globalThis.OffscreenCanvas, createImageBitmap: globalThis.createImageBitmap };
globalThis.OffscreenCanvas = class { getContext() { const data = new Uint8ClampedArray(65536 * 4); for (let i = 0; i < data.length; i += 4) { data[i] = data[i + 1] = 255; data[i + 2] = 76; data[i + 3] = 255; } return { drawImage() {}, getImageData: () => ({ data }) }; } };
globalThis.createImageBitmap = async () => ({ width: 256, height: 256, close() {} });
const store = new Map(), cachesFor = { open: async () => ({ match: async (u) => store.get(u)?.clone(), put: async (u, r) => { store.delete(u); store.set(u, r); }, delete: async (u) => store.delete(u), keys: async () => [...store.keys()] }) };
const asked = { route: [], wmts: 0 }; let route = 'ok', wmts = true;
const blockBody = (url) => { const { z, bx, by } = T.parseLandCoverQuery(url.slice('/api/land-cover'.length)), px = new Uint8Array(PX * PX); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) for (let r = 0; r < 256; r++) px.fill(10 + j * 4 + i, ((j * 256 + r) * 4 + i) * 256, ((j * 256 + r) * 4 + i + 1) * 256); return Buffer.concat([T.landCoverHead(z, bx, by), deflateSync(px)]); };
const hang = (signal) => new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason), { once: true }));
globalThis.fetch = async (url, { signal } = {}) => {
  if (!String(url).startsWith('/api/land-cover')) { asked.wmts++; await wait(5); if (!wmts) throw Error('down'); return new Response('png', { headers: { 'content-type': 'image/png' } }); }
  asked.route.push(url);
  if (route === 'hang') return hang(signal);
  if (route === 'late') { await wait(120); return new Response(blockBody(url)); }
  if (route === 'limited') return new Response(null, { status: 429 });
  if (route === 'html') return new Response('<!doctype html><title>Sign in</title>'.repeat(99));
  if (route === 'cut') return new Response(blockBody(url).subarray(0, 60));
  if (route === 'other') return new Response(blockBody(T.landCoverURL(14, 7, 7)));
  return new Response(blockBody(url));
};
let made = 0; const worker = async () => { const m = await import(`${L}world-cover.js?w=${made++}`); Object.assign(m.LAND_COVER_ROUTE, { slowMs: 60, timeoutMs: 400 }); asked.route.length = asked.wmts = 0; return m; };
globalThis.caches = cachesFor;
let w = await worker(); await w.loadWorldCover(14, 4400, 6200); ok('without the word from the page the route is never asked', asked.route.length === 0 && asked.wmts === 1);
w = await worker(); const sixteen = await Promise.all(Array.from({ length: 16 }, (_, i) => w.loadWorldCover(14, 4400 + i % 4, 6200 + (i >> 2), { route: true })));
ok('sixteen tiles are one request, and each gets its own ground', asked.route.length === 1 && asked.wmts === 0 && sixteen.every((c, i) => c.length === 65536 && c[0] === 10 + i && c[65535] === 10 + i));
await wait(20); w = await worker(); await w.loadWorldCover(14, 4401, 6201, { route: true }); ok('the next visit reads the store', asked.route.length === 0 && asked.wmts === 0);
for (const kind of ['limited', 'html', 'cut', 'other']) { route = kind; w = await worker(); const t0 = performance.now(), c = await w.loadWorldCover(14, 5000, 6200, { route: true }), ms = performance.now() - t0; await w.loadWorldCover(14, 5100, 6200, { route: true }); ok(`a route that answers "${kind}" costs no wait and is left alone for a while`, c?.[0] === 30 && ms < 55 && asked.route.length === 1, `${ms.toFixed(0)} ms`); }
route = 'hang'; w = await worker(); let t0 = performance.now(), c = await w.loadWorldCover(14, 6000, 6200, { route: true }); const first = performance.now() - t0; t0 = performance.now(); await w.loadWorldCover(14, 6100, 6200, { route: true }); const second = performance.now() - t0;
ok('a route that hangs is overtaken by the map service', c?.[0] === 30 && first > 55 && first < 200, `${first.toFixed(0)} ms, then ${second.toFixed(0)}`);
route = 'late'; wmts = false; w = await worker(); c = await w.loadWorldCover(14, 6200, 6200, { route: true }); ok('with the map service down a late route still delivers', c?.[0] === 10);
route = 'limited'; w = await worker(); c = await w.loadWorldCover(14, 6300, 6200, { route: true }); ok('with both down there is no cover, as before', c === null); wmts = true; route = 'ok';
store.clear(); w = await worker(); w.LAND_COVER_ROUTE.cacheBlocks = 3; for (const x of [0, 4, 8]) { await w.loadWorldCover(14, x, 6200, { route: true }); await wait(5); }
w = await worker(); w.LAND_COVER_ROUTE.cacheBlocks = 3; await w.loadWorldCover(14, 0, 6200, { route: true }); await wait(5); await w.loadWorldCover(14, 12, 6200, { route: true }); await wait(5);
ok('the store forgets the place visited longest ago', [...store.keys()].join() === [2, 0, 3].map((b) => T.landCoverURL(14, b, 1550)).join(), [...store.keys()].map((u) => u.match(/x=(\d+)/)[1]).join());

// 6. The page: off says nothing, on warms what the rings will read, before they read it.
ok('off, a worker request carries no word of it', src('lib/fly/wild/cover.js').includes('(WILD_COVER_ON ? { landCover: true } : null)'));
const added = []; globalThis.caches = { open: async () => ({ match: async () => undefined, add: async (r) => { added.push(r.url); await wait(1); } }) };
const RealRequest = globalThis.Request; globalThis.Request = class { constructor(url) { this.url = url; } };
const C = await import(L + 'wild/cover.js'), { WILD_COVER_ON } = await import(L + 'wild-earth.js');
const { WILD_FOREST } = await import(L + 'fly-constants.js'), { STYLIZED_EARTH } = await import(L + 'stylized-earth.js');
const place = [40.199, -83.0811], k = 1 / Math.cos(place[0] * Math.PI / 180), X = 6378137 * place[1] * Math.PI / 180, Z = -6378137 * Math.asinh(Math.tan(place[0] * Math.PI / 180));
const need = (x, z) => { const urls = new Set(); const ring = (zoom, r) => { const span = WORLD / 2 ** zoom; for (let ty = Math.floor((z - r + WORLD / 2) / span); ty <= Math.floor((z + r + WORLD / 2) / span); ty++) for (let tx = Math.floor((x - r + WORLD / 2) / span); tx <= Math.floor((x + r + WORLD / 2) / span); tx++) urls.add(T.landCoverBlock(zoom, tx, ty).url); }; ring(14, WILD_FOREST.ultra.nearR * k); ring(12, WILD_FOREST.ultra.farR * k); return urls; };
const plan = new Set(C.coverBlocks(X, Z, k)); ok('a warmed place holds every block the forest will read there', [...need(X, Z)].every((u) => plan.has(u)), `${plan.size} blocks`);
ok('and every zoom the ground classes read', STYLIZED_EARTH.bands.every((b) => [...plan].some((u) => u.includes(`z=${b.z}&`))));
ok('on, it does', WILD_COVER_ON && C.coverRequest()?.landCover === true);
{
  C.warmAhead({ x: X, z: Z }, k, 0); await wait(60); const here = added.length; ok('a jump warms the place at once', here === plan.size);
  let late = 0, now = 0, x = X; for (; now < 60; now += .25) { x += 250 * k * .25; for (const u of need(x + 250 * k * 1.5, Z)) if (!added.includes(u)) late++; C.warmAhead({ x, z: Z }, k, now + .25); await wait(2); }
  ok('at 250 m/s nothing is asked for that is not already on its way', late === 0, `${added.length - here} more blocks in 15 km`); ok('no block is asked for twice', new Set(added).size === added.length);
}
globalThis.Request = RealRequest; Object.assign(globalThis, saved);
ok('the workers read no flag', !/WILD_COVER_ON|wild-earth|wild\/cover'/.test(src('lib/fly/world-cover.js') + src('lib/fly/toy-world/worker/wild-forest.js') + src('lib/fly/land-cover-tiles.js')));
console.log(fail ? `WILD COVER: ${fail} FAILED` : 'WILD COVER: all passed'); process.exit(fail ? 1 : 0);
