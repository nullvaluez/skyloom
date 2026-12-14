// Deterministic checks for the shipped and experimental Ultra paths. No GPU needed.
import assert from 'node:assert/strict';
import { BoxGeometry, BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Vector3 } from 'three';
import { installUrlFlags } from '../lib/fly/fly-pins.js';
import { buildContactOffsets, CONTACT_REVISION } from '../lib/fly/contact-offsets.js';

const shipped = await import('../lib/fly/ultra-cpu.js?shipped');
assert.equal(shipped.ultraLive, true);
assert.deepEqual(shipped.ultraPaths, { scene: true, city: false, terrain: false, contacts: false, shadows: false, trails: true, mask: true, preflight: true, place: false, glsl: true, raster: true });
globalThis.window = { location: { search: '?flags=-ULTRA_GLSL,-ULTRA_RASTER' } };
installUrlFlags(window);
const previous = await import('../lib/fly/ultra-cpu.js?previous');
assert.deepEqual(previous.ultraPaths, { ...shipped.ultraPaths, glsl: false, raster: false });
globalThis.window = { location: { search: '?flags=-ULTRA_CPU' } };
installUrlFlags(window);
const control = await import('../lib/fly/ultra-cpu.js?control');
assert.equal(control.ultraEnabled, false);
assert.equal(control.setUltraReview(true), false);
globalThis.window = { location: { search: '?flags=ULTRA_CPU,-ULTRA_TERRAIN' } };
installUrlFlags(window);
const isolated = await import('../lib/fly/ultra-cpu.js?isolated');
assert.deepEqual(isolated.ultraPaths, { scene: true, city: true, terrain: false, contacts: true, shadows: true, trails: true, mask: true, preflight: true, place: true, glsl: true, raster: true });
delete window.__flyUltraTerrainOverride;
const { setUltraReview, ultraPaths } = await import('../lib/fly/ultra-cpu.js');
assert.ok(Object.values(ultraPaths).every(Boolean));
const { installUltraSubmission, markRejectedArchitecture, registerTerrainInputs } = await import('../lib/fly/ultra-submission.js');
const { createComposerPreflight, orderedSceneNodes, registerSceneMaterials } = await import('../lib/fly/composer-preflight.js');
const { createContactPreparation, preparedOffsets } = await import('../lib/fly/contact-preparation.js');
const { buildingHit } = await import('../lib/fly/building-contact.js');

const scene = new Scene(), camera = new PerspectiveCamera(), group = new Group(), later = new Group();
const material = new MeshStandardMaterial(), geometry = new BoxGeometry(), mesh = new Mesh(geometry, material);
scene.add(group, later);
group.add(mesh);
const warm = createComposerPreflight({}, scene, camera, {});
function sameOrder() {
  const original = [], selected = [];
  scene.traverse(o => original.push(o));
  assert.deepEqual(orderedSceneNodes(scene), original);
  registerSceneMaterials(scene, o => selected.push(o));
  assert.deepEqual(selected, original.filter(o => o.material));
}
sameOrder();
sameOrder();
assert.equal(warm.state.sceneIndex.rebuilds, 1);
group.visible = false;
mesh.layers.enable(28);
group.material = [material];
sameOrder();
const extra = new Group();
extra.add(new Mesh(geometry, material));
group.add(extra);
sameOrder();
later.add(extra);
sameOrder();
extra.removeFromParent();
sameOrder();
let visitCount = 0;
setUltraReview(false);
registerSceneMaterials(scene, () => visitCount++);
assert.equal(visitCount, 4);
setUltraReview(true);
warm.dispose();
assert.equal(orderedSceneNodes(scene), null);
console.log('PASS  pins, scene order, material replacement, hidden branches, reparenting, removal and teardown');

{
  const { PCFShadowMap, VSMShadowMap } = await import('three');
  const { registerRangeHooks } = await import('../lib/fly/ultra-shadow-list.js');
  const { selectUltraReview } = await import('../lib/fly/ultra-cpu.js');
  const lights = Array.from({length:3},()=>({isDirectionalLight:true}));
  const root = new Scene(), branch = new Group(), dormant = new Group();
  const a = new Mesh(geometry,material), b = new Mesh(geometry,material), c = new Mesh(geometry,material);
  root.add(branch,dormant); branch.add(a); a.add(b); dormant.add(c);
  a.castShadow = b.castShadow = c.castShadow = true;
  dormant.visible = false;
  let restore, throwOnce = false;
  const manager = () => ({ type: PCFShadowMap, enabled:true, autoUpdate:true, render(_lights, view) {
    const all = [], actual = [];
    view.traverse(o=>all.push(o));
    assert.equal(all.length,6); // invalidation sees even the dormant materials
    if (throwOnce) { throwOnce = false; throw Error('interrupt'); }
    function visit(o) {
      if (!o.visible) return;
      if (o.castShadow && o.layers.test(camera.layers)) actual.push(o);
      for (const child of o.children) visit(child);
    }
    visit(view);
    return actual;
  } });
  const renderer = {shadowMap:manager(),domElement:{addEventListener(k,fn){restore=fn}}};
  const { stats } = installUltraSubmission(renderer);
  const capture = () => renderer.shadowMap.render(lights,root,camera);
  assert.deepEqual(capture(),[a,b]);
  assert.equal(stats.roots,1);
  a.layers.disableAll(); dormant.visible=true;
  assert.deepEqual(capture(),[b,c]);
  a.castShadow=false; branch.visible=false;
  assert.deepEqual(capture(),[c]);
  branch.visible=true; branch.add(c); root.position.x=20000; root.updateMatrixWorld();
  assert.deepEqual(capture(),[b,c]);
  assert.equal(c.parent,branch);
  b.onBeforeShadow=()=>{};
  assert.deepEqual(capture(),[b,c]);
  assert.equal(stats.fallback,1);
  registerRangeHooks(b);
  assert.deepEqual(capture(),[b,c]);
  b.onAfterShadow=()=>{};
  capture(); assert.equal(stats.fallback,2);
  registerRangeHooks(b);
  throwOnce=true;assert.throws(capture,/interrupt/);assert.deepEqual(capture(),[b,c]);
  const before=stats.shadowLists;
  renderer.shadowMap.type=VSMShadowMap;
  capture(); assert.equal(stats.shadowLists,before);
  renderer.shadowMap=manager(); restore();
  selectUltraReview('terrain'); capture(); assert.equal(stats.shadowLists,before);
  assert.throws(()=>selectUltraReview('typo'));
  setUltraReview(true); capture(); assert.equal(stats.shadowLists,before+1);
  console.log('PASS  complete caster subtrees, layers, rebase, hook replacement, type change, teardown and restore');
}

let calls = 0, action = null;
const props = { __version: material.version, currentProgram: {} };
const gl = { properties: { get: () => props }, renderBufferDirect() { calls++; action?.(); } };
const { stats } = installUltraSubmission(gl);
assert.equal(installUltraSubmission(gl).stats, stats);
const draw = (group = null, obj = mesh) => gl.renderBufferDirect(camera, scene, geometry, material, obj, group);
geometry.setDrawRange(0, 0);
draw();
markRejectedArchitecture(mesh, geometry);
draw();
assert.equal(calls, 1);
draw({});
draw(null, new Mesh(geometry, material));
setUltraReview(false);
draw();
setUltraReview(true);
geometry.setDrawRange(0, 3);
draw();
markRejectedArchitecture(mesh, null);
assert.equal(calls, 5);
assert.equal(stats.empty, 1);
console.log('PASS  rejected city ranges only, grouped draws, other objects and control unchanged');

const values = { time: { value: 15 }, sun: { value: new Vector3(1,2,3) }, tex: { value: {} }, born: { value: new Float32Array(4) } };
registerTerrainInputs(values);
values.tile = { value: 1 };
const full = [
  { id:'time', type:5126, cache:[15] }, { id:'sun', type:35665, cache:[1,2,3] },
  { id:'tex', type:35678, cache:[] }, { id:'born', type:5126, size:4, cache:[] },
  { id:'tile', type:5126, cache:[1] },
];
props.uniforms = values;
props.uniformsList = full;
material.userData.earthSurface = true;
action = () => assert.deepEqual(props.uniformsList, full.slice(2));
draw();
assert.equal(props.uniformsList, full);
assert.equal(stats.uniforms, 2);
values.sun.value.z++;
action = () => assert.equal(props.uniformsList, full);
draw();
values.sun.value.z--;
values.time.value = 0;
draw();
values.time.value = 15;
material.needsUpdate = true;
draw();
props.__version = material.version;
action = () => { throw Error('interrupted'); };
assert.throws(() => draw(), /interrupted/);
assert.equal(props.uniformsList, full);
action = () => { props.uniformsList = null; };
draw();
assert.equal(props.uniformsList, null);
console.log('PASS  tile inputs, samplers and arrays retained, in-place mutation, exceptions, material and program invalidation');

const revision = CONTACT_REVISION;
const runs = new Uint32Array([0,4, 5,8, 8,16]);
for (const Index of [Uint16Array, Uint32Array]) {
  const index = Index.from({ length: 3 * 70001 }, (_, i) => (137 * i + 11) % 17);
  const { starts, offsets } = buildContactOffsets({ revision, job:1, index, ranges:runs });
  for (let i = 0; i < runs.length / 2; i++) {
    const ref = [];
    for (let p=0; p<index.length; p+=3) if (index[p] >= runs[i*2] && index[p] < runs[i*2+1]) ref.push(p);
    assert.deepEqual([...offsets.subarray(starts[i],starts[i+1])], ref);
  }
}
const request = { revision, index:new Uint16Array([0,1,2]), ranges:new Uint32Array([0,2,1,3]) };
assert.equal(buildContactOffsets(request), null);
assert.equal(buildContactOffsets({ ...request, revision:0, ranges:runs }), null);
console.log('PASS  exact 16/32-bit triangle order, gaps, malformed ranges and stale revisions');

let delayed, refuse = false;
const api = { contactOffsets(req) {
  if (refuse) throw Error('worker unavailable');
  return new Promise(resolve => { delayed = () => resolve(buildContactOffsets(req)); });
} };
const engine = { _pool:[{n:0,api}], building:0, queue:[] };
const prep = createContactPreparation(engine);
const makeChunk = () => {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1,0,-1,1,0,-1,0,0,1]), 3));
  g.setIndex(new BufferAttribute(Uint16Array.from({length:12288}, (_, i) => i%3), 1));
  return { mesh: new Mesh(g,material), cx:0, cz:0, drapeRuns:[{ start:0, end:3, column:0 }] };
};
let launch;
globalThis.requestIdleCallback = fn => { launch = fn; };
const chunk = makeChunk(), run = chunk.drapeRuns[0];
const hit = () => buildingHit(new Vector3(0,2,0), new Vector3(0,-2,0),
  { x:0,z:0,r:1,topY:1,bottomY:-1,chunk,run });
prep.request(chunk);
const pending = launch();
assert.equal(hit(), .5);
assert.equal(preparedOffsets(chunk,run), null);
delayed();
await pending;
assert.equal(hit(), .5);
assert.equal(prep.stats.hits, 1);
assert.ok(prep.stats.bytes > 0);
for (let v=0; v<3; v++) chunk.mesh.geometry.attributes.position.setY(v, .5);
assert.equal(hit(), .375);
chunk.mesh.geometry.index.needsUpdate = true;
assert.equal(preparedOffsets(chunk,run), null);
prep.release(chunk);
assert.equal(prep.stats.bytes, 0);
prep.request(chunk);
const evicted = launch();
prep.release(chunk);
delayed();
await evicted;
assert.equal(prep.stats.stale, 1);
assert.equal(preparedOffsets(chunk,run), null);
refuse = true;
prep.request(chunk);
await launch();
assert.equal(prep.stats.failures, 1);
assert.equal(hit(), .375);
chunk.mesh.geometry.index.array.fill(0);
chunk.mesh.geometry.index.needsUpdate = true;
assert.equal(hit(), Infinity);
console.log('PASS  same-tick fallback, live heights, late results, eviction and failure recovery');
