import assert from 'node:assert/strict';
import { BoxGeometry, Color, InstancedMesh, Line, LineBasicMaterial, Mesh, MeshDepthMaterial,
  MeshStandardMaterial, Points, PointsMaterial, Scene, SkinnedMesh, Sprite, Texture } from 'three';
import { WebGLPrograms } from 'three/src/renderers/webgl/WebGLPrograms.js';
import { installUrlFlags } from '../lib/fly/fly-pins.js';

globalThis.window = { location: { search: '?flags=-ULTRA_CPU,ULTRA_PREFLIGHT' } };
installUrlFlags(window);
const { compileView } = await import('../lib/fly/composer-preflight.js');
const { setUltraReview, ultraPaths } = await import('../lib/fly/ultra-cpu.js');
assert.deepEqual(Object.keys(ultraPaths).filter(k => ultraPaths[k]), ['preflight']);
const geometry = new BoxGeometry();
const surface = new MeshStandardMaterial(), depth = new MeshDepthMaterial();
const scene = new Scene(), instances = new InstancedMesh(geometry, surface, 3);
const batch = new Mesh(geometry, surface);
batch.isBatchedMesh = true;
batch._colorsTexture = null;
const sources = [new Mesh(geometry, surface), instances, batch, new SkinnedMesh(geometry, surface),
  new Line(geometry, new LineBasicMaterial()), new Points(geometry, new PointsMaterial()), new Sprite()];
scene.add(...sources);
const renderer = { state: { buffers: { depth: { getReversed: () => true } } },
  outputColorSpace: 'srgb', shadowMap: { enabled: true, type: 1 }, getRenderTarget: () => null };
const programs = WebGLPrograms(renderer, { get: () => null }, { has: () => true },
  { precision: 'highp' }, {}, { numPlanes: 0, numIntersection: 0 });
const lights = { directional: [{}, {}, {}], point: [], spot: [], spotLightMap: [], rectArea: [], hemi: [],
  directionalShadowMap: [{}, {}, {}], pointShadowMap: [], spotShadowMap: [], numSpotLightShadowsWithMaps: 0, numLightProbes: 0 };
const parameters = o => programs.getParameters(o.material, lights, lights.directionalShadowMap, scene, o, []);
let checked = 0;
for (const source of sources) {
  for (const material of [source.material, depth]) {
    setUltraReview(false);
    const prior = compileView(source, material);
    assert.equal(Object.getPrototypeOf(prior), source);
    setUltraReview(true);
    const next = compileView(source, material);
    assert.notEqual(Object.getPrototypeOf(next), source);
    const compare = () => {
      assert.ok(next.isMesh || next.isSprite || next.isLine || next.isPoints);
      assert.equal(next.material, material);
      assert.equal(next.geometry, source.geometry);
      assert.equal(source.parent, scene);
      assert.deepEqual(next.children, []);
      const before = parameters(prior), after = parameters(next);
      assert.deepEqual(after, before);
      assert.equal(programs.getProgramCacheKey(after), programs.getProgramCacheKey(before));
      checked++;
    };
    compare();
    const original = source.geometry;
    source.geometry = geometry.clone();
    source.geometry.morphAttributes.position = [source.geometry.attributes.position];
    if (source === instances) { source.setColorAt(0, new Color()); source.morphTexture = new Texture(); }
    if (source === batch) batch._colorsTexture = new Texture();
    compare();
    source.geometry.dispose();
    source.geometry = original;
  }
}
const multi = [surface, depth];
assert.equal(compileView(sources[0], multi).material, multi);
assert.equal(Object.getPrototypeOf(compileView(sources[0], [surface, { isNodeMaterial: true }])), sources[0]);
console.log('PASS r185 live color and depth parameters and program keys', checked);
// Repeat the complete readiness suite with the opt-in path active in
// this process. The session runner also tests the original default.
setUltraReview(true);
await import('./verify-composer-preflight.mjs');

if (process.argv.includes('--bench')) {
  function make(on) {
    setUltraReview(on);
    const root = new Scene();
    for (let i = 0; i < 480; i++) {
      const object = new Mesh(geometry, surface);
      object.castShadow = i % 4 === 2;
      root.add(object);
      compileView(object);
      if (object.castShadow) compileView(object, depth);
    }
    return root;
  }
  const trees = [make(false), make(true)];
  function scan(root) {
    let n = 0;
    root.updateMatrixWorld();
    root.traverse(o => { if (o.visible && o.isMesh && o.material.visible && o.geometry.attributes.position && o.layers.test(root.layers)) n++; });
    for (let i = 0; i < 3; i++) root.traverse(o => { if (o.visible && o.castShadow && o.isMesh && o.layers.test(root.layers)) n++; });
    return n;
  }
  const samples = [[], []];
  for (let j = 0; j < 12; j++) for (const arm of j % 2 ? [0, 1] : [1, 0]) {
    const tree = trees[arm], start = performance.now();
    let visits = 0;
    for (let i = 0; i < 60; i++) visits += scan(tree);
    if (j >= 2) samples[arm].push((performance.now() - start) / 60);
    assert.equal(visits, 60 * 840);
  }
  console.log('480 meshes, matrix update and four walks, ms per iteration', samples.map(s => s.sort((a,b) => a-b)));
}
