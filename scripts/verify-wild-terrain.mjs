// WILD EARTH A (TERRAIN), node gate. No network, no GPU.
//   node scripts/verify-wild-terrain.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

register('./_node-resolve.mjs', import.meta.url);
register('./_alias-loader.mjs', import.meta.url);
let passed = 0;
const pass = (name) => { passed++; console.log('PASS ' + name); };

// 1. The "Map data not yet available" picture is an absence, not imagery.
{
  const gapBytes = readFileSync(new URL('./fixtures/esri-no-imagery.jpg', import.meta.url));
  const store = new Map(), asked = [], draws = [];
  const key = (u) => String(u?.url ?? u);
  const cache = {
    match: async (u) => store.get(key(u))?.clone(),
    put: async (u, r) => { store.set(key(u), r); },
    delete: async (u) => store.delete(key(u)),
    keys: async () => [...store.keys()],
  };
  globalThis.window = { location: { search: '', href: 'http://localhost/' }, addEventListener() {} };
  globalThis.caches = { open: async () => cache };
  globalThis.ImageBitmap = class ImageBitmap {};
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return { drawImage: (...a) => draws.push(a) }; } };
  globalThis.createImageBitmap = async (blob) => ({ width: 256, height: 256, from: await blob.text(), close() {} });
  const real = 17; // imagery exists down to z17
  globalThis.fetch = async (url) => {
    asked.push(url);
    const z = +/tile\/(\d+)/.exec(url)[1];
    return new Response(z > real ? gapBytes : 'z' + z, { status: 200 });
  };
  const { registerRasterCacheLoaders, rasterStats, CACHED_IMAGE_TYPE } = await import('../lib/fly/raster-cache.js');
  const { LoaderFactory } = await import('../lib/fly/vendor/three-tile/index.js');
  const { ArcGisSource } = await import('../lib/fly/vendor/three-tile/plugin.js');
  assert.ok(registerRasterCacheLoaders());
  const loader = LoaderFactory.getMaterialLoader({ dataType: CACHED_IMAGE_TYPE });
  const src = new ArcGisSource({ style: 'World_Imagery', maxLevel: 20 });
  const load = (x, y, z) => loader.doLoad(src.getUrl(x, y, z), { clipBounds: [0, 0, 1, 1] });

  // A player's cache already holds the picture for one of four siblings.
  store.set(src.getUrl(137334, 112098, 18), new Response(gapBytes));
  const four = [[137334, 112098], [137335, 112098], [137334, 112099], [137335, 112099]];
  await Promise.all(four.map(([x, y]) => load(x, y, 18)));
  await new Promise((r) => setTimeout(r, 5));
  const parent = src.getUrl(68667, 56049, 17);
  assert.equal(asked.filter((u) => u === parent).length, 1, 'siblings share one parent request');
  assert.equal(asked.length, 4, 'three uncached siblings and one parent');
  assert.deepEqual([...store.keys()], [parent], 'only the real tile is stored, the stale picture is gone');
  assert.deepEqual([rasterStats.gaps, rasterStats.gapFills], [4, 4]);
  assert.ok(draws.every((d) => d[0].from === 'z17'), 'no pixel comes from the picture');
  // North-west child: the crop plus two texels, laid out past the canvas edge.
  assert.deepEqual(draws[0].slice(1), [0, 0, 130, 130, 0, 0, 260, 260]);
  assert.deepEqual(draws[3].slice(1), [126, 126, 130, 130, -4, -4, 260, 260]);
  pass('missing imagery: drawn from the nearest real tile, never stored, stale copies removed');

  for (let i = 0; i < 5; i++) await Promise.all(four.map(([x, y]) => load(x, y, 18)));
  assert.equal(asked.length, 4, 'coming back asks nothing');
  await load(549336, 448392, 20);
  assert.equal(asked.length, 5, 'one question for z20, none for the z18 already known');
  assert.deepEqual(draws.at(-1).slice(1, 5), [0, 0, 34, 34], 'three levels up is an eighth of the tile');
  pass('missing imagery: repeated descents stay off the network');

  store.clear();
  globalThis.fetch = async () => new Response(new Uint8Array(2521), { status: 200 });
  await load(5, 5, 9);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(store.size, 1, 'an ordinary tile that happens to be the same length is imagery');
  pass('missing imagery: recognised by content, not by length');
  delete globalThis.window;
}

console.log(`verify-wild-terrain: ${passed} PASS`);
