/** PACE: tiles of the ground are not asked in every picture whether they have moved (lib/fly/finish/pace/scene.js, STILL). They stand right all the same: when they come, when the floating origin moves under them, when a parent does, when they go elsewhere. */
import assert from 'node:assert/strict'; import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
const { BoxGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, Object3D, Scene } = await import('three'), { SceneIndex } = await import('../../lib/fly/finish/pace/scene.js'), { steady } = await import('../../lib/fly/finish/pace/steady.js');
let seed = 3, passed = 0; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), ok = (s) => { passed++; console.log(`PASS  ${s}`); };
const box = new BoxGeometry(), plain = new MeshBasicMaterial();
function tile(deep) { const t = new Object3D(); t.isTile = true; t.position.set(rnd() * 100, rnd() * 9, rnd() * 100); t.scale.setScalar(0.5 + rnd()); const m = new Mesh(box, plain); m.position.y = rnd(); t.add(m); if (rnd() < 0.5) m.add(new Mesh(box, plain)); if (deep) for (let i = 0; i < 4; i++) t.add(tile(deep - 1)); return t; }
const world = () => { const scene = new Scene(), root = new Group(), map = new Group(), jets = Array.from({ length: 20 }, () => new Mesh(box, plain)); map.rotation.x = -Math.PI / 2; map.add(tile(3)); root.add(map, ...jets); scene.add(root); return { scene, root, map, jets, index: new SceneIndex(scene) }; };
/** How many matrices are not what their own numbers and their parents' make of them. */
const wrong = (scene) => { let n = 0; const m = new Matrix4(), want = new Map(); scene.traverse((o) => { m.compose(o.position, o.quaternion, o.scale); const w = o.parent ? new Matrix4().multiplyMatrices(want.get(o.parent), m) : m.clone(); want.set(o, w); if (w.elements.some((v, i) => Math.abs(v - o.matrixWorld.elements[i]) > 1e-9)) n++; }); return n; };
const tiles = (scene) => { const l = []; scene.traverse((o) => { if (o.isTile) l.push(o); }); return l; };
/** Pictures in which everything happens that happens to the ground. */
function flight(w, pictures = 300) {
  let bad = 0; for (let i = 0; i < pictures; i++) {
    for (const j of w.jets) j.position.x += rnd(); if (i % 40 === 39) w.root.position.set(-rnd() * 1e4, 0, -rnd() * 1e4);
    if (i % 7 === 6) { const l = tiles(w.scene), t = l[1 + Math.floor(rnd() * (l.length - 1))]; if (i % 2) t.removeFromParent(); else t.add(tile(1)); } if (i % 31 === 30) { const l = tiles(w.scene), t = l[l.length - 1]; l[0].add(t); }
    if (i % 53 === 52) { const l = tiles(w.scene); l[2].updateWorldMatrix(true, true); } w.index.updateMatrices(); if (i % 4 === 0) bad += wrong(w.scene);
  } return bad; }
steady.still = true; assert.equal(flight(world()), 0); ok('tiles that come, go, change their parent and lie on a moving origin stand where they belong in every picture');
{ const w = world(); let asked = 0; for (let i = 0; i < 20; i++) w.index.updateMatrices(); const all = w.index.nodes.length, spy = w.index.nodes.map((o) => { const p = o.position; Object.defineProperty(o, 'position', { configurable: true, get() { asked++; return p; } }); return o; }); void spy; for (let i = 0; i < 16; i++) w.index.updateMatrices(); const still = asked / 16; asked = 0; steady.still = false; for (let i = 0; i < 16; i++) w.index.updateMatrices(); steady.still = true; assert.ok(still < 0.25 * (asked / 16), `${still} against ${asked / 16}`); ok(`of ${all} things ${still.toFixed(0)} are asked in a picture instead of ${(asked / 16).toFixed(0)}`); }
{ const w = world(), t = tiles(w.scene)[5]; for (let i = 0; i < 20; i++) w.index.updateMatrices(); t.position.x += 7; let n = 0; do { w.index.updateMatrices(); n++; } while (wrong(w.scene) && n < 40); assert.ok(n <= 16); ok(`and should somebody move a tile after all, it is found out after ${n} pictures`); }
{ const w = world(); for (let i = 0; i < 20; i++) w.index.updateMatrices(); w.index.asks.fill(0); const was = w.index.rebuild; w.index.rebuild = function () { was.call(this); this.asks.fill(0); }; assert.ok(flight(w, 120) > 0); ok('without being asked when they come they would stand wrong: this check can be red'); }
console.log(`${passed} passed`);
