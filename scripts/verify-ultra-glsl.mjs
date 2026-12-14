// Exercise the real terrain material and the CSM wrapper, not a text fixture.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { MeshStandardMaterial, PerspectiveCamera, Scene, ShaderChunk, ShaderLib } from 'three';
import { installUrlFlags } from '../lib/fly/fly-pins.js';

register('./_node-resolve.mjs', import.meta.url);
globalThis.window = { location: { search: '?flags=-ULTRA_CPU,ULTRA_GLSL' }, matchMedia: () => ({ matches: false }),
  __flyLightDeviceClass: 'dgpu', __flyWorldPassTierOverride: { preset: 'ultra', mobile: false } };
installUrlFlags();
const { setUltraReview, ultraPaths } = await import('../lib/fly/ultra-cpu.js');
assert.deepEqual(Object.keys(ultraPaths).filter(k => ultraPaths[k]), ['glsl']);
const { useFlyStore } = await import('../stores/fly-store.js');
useFlyStore.setState({ mapStyle: 'satellite', visuals: 'enhanced', qualityTier: 'high', qualityPreset: 'ultra' });
const { applyEarthSurface } = await import('../lib/fly/earth-surface-material.js');
const { CinemaShadows } = await import('../lib/fly/cinema-shadows.js');
const { sourceCounts, expandSurface, expandCascade } = await import('../lib/fly/ultra-shader-source.js');
const rig = new CinemaShadows(new PerspectiveCamera(60, 1, .2, 12000), new Scene(),
  { name: 'high', cascades: 3, shadowRangeM: 5000, shadowSize: 2048 });
const renderer = { properties: { get: () => null } };
let calls = 0;
function compile(on, tile, regional, ground, edit = '') {
  setUltraReview(on);
  const m = new MeshStandardMaterial();
  const value = { value: tile };
  m.userData.__r25Ground = { earthGroundOn: () => ground, uR25GroundValue: value };
  m.onBeforeCompile = s => {
    calls++;
    s.uniforms.uTile = value;
    if (regional) s.fragmentShader += '\nuniform sampler2D uR25Ref;';
    s.vertexShader += edit;
  };
  applyEarthSurface(m);
  rig.setupMaterial(m);
  const { vertexShader, fragmentShader } = ShaderLib.standard;
  const shader = { vertexShader, fragmentShader, uniforms: {} };
  m.onBeforeCompile(shader, renderer);
  assert.equal(shader.uniforms.uTile, value);
  assert.equal(shader.uniforms.uR25GroundValue, ground ? value : undefined);
  const key = m.customProgramCacheKey();
  m.dispose();
  return { ...shader, key };
}
let checked = 0;
for (const regional of [false, true]) for (const ground of [false, true]) for (const edit of ['', '\n// changed input']) {
  const reference = compile(false, -1, regional, ground, edit);
  const before = sourceCounts.surfaceHits;
  for (let tile = 0; tile < 3; tile++) {
    const test = compile(true, tile, regional, ground, edit);
    assert.equal(test.vertexShader, reference.vertexShader);
    assert.equal(test.fragmentShader, reference.fragmentShader);
    assert.equal(test.key, reference.key);
    assert.deepEqual(Object.keys(test.uniforms), Object.keys(reference.uniforms));
    for (const [k, v] of Object.entries(test.uniforms)) {
      if (!['uTile', 'uR25GroundValue', 'CSM_cascades', 'cameraNear', 'shadowFar', 'uPhotoShadowScale'].includes(k))
        assert.equal(v, reference.uniforms[k], k+' must remain a live shared cell');
    }
    assert.notEqual(test.uniforms.CSM_cascades, reference.uniforms.CSM_cascades);
    checked++;
  }
  assert.equal(sourceCounts.surfaceHits - before, 2);
}
assert.equal(calls, 32);
assert.ok(sourceCounts.includeHits >= 32);
rig.dispose();

// A failed expansion cannot publish a partial result. A new DFG source,
// mode, hook output or replacement must be seen even with unchanged keys.
let count = 0;
const expand = (variant, fail = false) => {
  const shader = { vertexShader: 'v', fragmentShader: 'f', uniforms: {} };
  expandSurface(shader, s => {
    count++;
    s.fragmentShader += variant;
    if (fail) throw Error('invalid anchor');
  }, variant, '', '', false, true);
  return shader.fragmentShader;
};
assert.throws(() => expand('a', true), /invalid anchor/);
assert.equal(expand('a'), 'fa');
assert.equal(expand('a'), 'fa');
assert.equal(expand('b'), 'fb');
const saved = ShaderChunk.lights_physical_pars_fragment;
try {
  ShaderChunk.lights_physical_pars_fragment += '\n';
  expand('b');
} finally { ShaderChunk.lights_physical_pars_fragment = saved; }
assert.equal(count, 4);
for (const chunk of ['x', 'x', 'y']) assert.equal(expandCascade('A!', '!', chunk), 'A'+chunk);
console.log('PASS', checked, 'exact terrain/cascade sources, keys and live cells; hook changes and invalidation', sourceCounts);
