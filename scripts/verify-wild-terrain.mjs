// WILD EARTH A (TERRAIN), node gate. No network, no GPU.
//   node scripts/verify-wild-terrain.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';

register('./_node-resolve.mjs', import.meta.url);
register('./_alias-loader.mjs', import.meta.url);

// Child mode: the live terrain chain's text, key and mesh error table for one
// arm. The flag is fixed when the modules load, so each arm is its own process.
if (process.argv[2] === '--arm') {
  globalThis.window = { location: { search: '', href: 'http://localhost/' }, addEventListener() {} };
  window.__flyWildTerrainOverride = { enabled: process.argv[3] === 'on' };
  window.__flyWildCityOverride = { enabled: false }; // its own lines in the ground program: verify-wild-city.mjs
  window.__flyFinishNatureOverride = { enabled: false }; // the finish line's relief takes this ground's scans out: scripts/finish/verify-nature.mjs
  const { ShaderLib, UniformsUtils } = await import('three');
  const { useFlyStore } = await import('../stores/fly-store.js');
  useFlyStore.setState({ mapStyle: 'satellite', visuals: 'enhanced', qualityTier: 'high', qualityPreset: 'high' });
  const { buildR25TerrainTwin } = await import('../lib/fly/r25-ground.js');
  const material = buildR25TerrainTwin();
  const shader = { ...ShaderLib.standard, uniforms: UniformsUtils.clone(ShaderLib.standard.uniforms), defines: {} };
  material.onBeforeCompile(shader, { capabilities: { isWebGL2: true } });
  const { TerrainEngine } = await import('../lib/fly/terrain-engine.js');
  const { flyGetPatch } = await import('../lib/fly/vendor/three-tile/index.js');
  const table = (wild) => { TerrainEngine.prototype._armPatches.call({ _r25Mesh: true, _wildMesh: wild }); return { ...flyGetPatch().demErrorTable }; };
  console.log('@@' + JSON.stringify({ fs: shader.fragmentShader, key: material.customProgramCacheKey(), uniforms: Object.keys(shader.uniforms), far: table(true), near: table(false) }));
  process.exit(0);
}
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

// 2. The ground shader and the mesh error table, flag off and on.
{
  const arm = (name) => {
    const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--arm', name], { encoding: 'utf8', maxBuffer: 1 << 26 });
    const line = run.stdout.split('\n').find((l) => l.startsWith('@@'));
    assert.ok(line, `arm ${name}: ${run.stderr.slice(-800)}`);
    return JSON.parse(line.slice(2));
  };
  const off = arm('off'), on = arm('on');
  assert.doesNotMatch(off.fs, /\bwt[A-Z]|uWild/);
  assert.doesNotMatch(off.key, /wild/);
  assert.ok(!off.uniforms.some((u) => /Wild/.test(u)));
  assert.deepEqual(Object.values(off.near), [15, 6, 5, 2], 'flag off: the shipped error table');
  pass('flag off: no wild text, key token, uniform or mesh change');

  const samplers = (t) => [...t.matchAll(/^\s*uniform (?:highp )?(sampler\w+) (\w+)/gm)].map((m) => m[2]).sort();
  // FINISH LINE: the ground canvas has the unit that the night light map (uNGMap) left (finish/land/tile-hook.js).
  // LAND's sea and SKY's table took the units of the old coast reflection and of the old scans (NATURE's relief array).
  const swapped = new Set(['uLandCanvas', 'uSeaField', 'uSkyTable', 'uCoastReflection']), own = (t) => samplers(t).filter((u) => !swapped.has(u));
  assert.deepEqual(own(on.fs), own(off.fs), 'no new sampler: the Ultra program already binds 16');
  assert.notEqual(on.key, off.key);
  assert.equal(on.fs.split('/*wt:land*/').length, 2);
  assert.equal(on.fs.split('/*wt:normal*/').length, 2);
  assert.doesNotMatch(on.fs, /WT_[A-Z]+/, 'every placeholder is filled');
  assert.match(on.fs, /const float uCinema = 1\.;/);
  assert.doesNotMatch(on.fs, /uniform float uCinema;/);
  pass('flag on: same samplers, new key, both chunks present once');

  // Only loops bounded by a uniform, or the compiler unrolls them into seconds.
  const land = on.fs.slice(on.fs.indexOf('/*wt:decl*/'), on.fs.indexOf('/*wt:end*/', on.fs.indexOf('/*wt:land*/')));
  for (const [loop] of on.fs.slice(on.fs.indexOf('/*wt:land*/'), on.fs.indexOf('/*wt:end*/', on.fs.indexOf('/*wt:land*/'))).matchAll(/for \([^)]*\)[^)]*\)/g)) assert.match(loop, /uWildTerrain|uEarthOn/);
  // Every horizontal cell size closes over the 4096 m phase period.
  for (const [, per] of land.matchAll(/4096\. \/ (\d+)\./g)) assert.equal(4096 % Number(per), 0);
  pass('pattern loops stay loops and every cell divides the phase period');

  const e = Object.entries(on.far).map(([z, m]) => [Number(z), m]);
  for (let i = 1; i < e.length; i++) assert.ok(e[i][1] < e[i - 1][1], 'finer levels hold a tighter error');
  // A level is first drawn at 1.05 of its tile diagonal; 0.0011 rad is a pixel at 900 px.
  for (const [z, m] of e.filter(([z]) => z <= 12)) {
    const nearest = 1.05 * Math.SQRT2 * 40075016.7 / 2 ** z * Math.cos(45 * Math.PI / 180);
    assert.ok(m / nearest / 0.0011 < 2.2, `z${z} ridge error under about two pixels`);
  }
  pass('far relief: ridge error bounded in pixels at every level');
}

console.log(`verify-wild-terrain: ${passed} PASS`);
