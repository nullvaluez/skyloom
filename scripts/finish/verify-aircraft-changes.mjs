/** FINISH_AIRCRAFT: who walks through the hangar leaves nothing behind. Ten changes there and back, fast and slow, end with the same number of textures, geometries and programs. No GPU: a counting stand-in for it. */
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);

globalThis.window = globalThis;
globalThis.location = { href: 'http://here/' };
globalThis.requestAnimationFrame = (f) => setTimeout(f, 1); globalThis.cancelAnimationFrame = clearTimeout; globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};
globalThis.fetch = async (url) => { const file = readFileSync(new URL(`../../public${new URL(url, 'http://here/').pathname}`, import.meta.url)); return { ok: true, status: 200, arrayBuffer: async () => file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), json: async () => JSON.parse(file) }; };
let decodeMs = 5;
const { unpack } = await import('../../lib/fly/finish/aircraft/unpack.js');
globalThis.Worker = class { postMessage({ id, kind, url }) { if (url) { unpack(kind, url).then((out) => this.onmessage?.({ data: { id, out } })); return; } setTimeout(() => this.onmessage?.({ data: { id, levels: [{ w: 4, h: 4, data: new Uint8Array(64) }] } }), decodeMs); } terminate() {} };
const live = new Set();
const gl = new Proxy({}, { get: (_, k) => (k === 'createTexture' ? () => { const t = {}; live.add(t); return t; } : k === 'deleteTexture' ? (t) => live.delete(t) : k === 'getExtension' ? () => null : /^[A-Z]/.test(String(k)) ? 1 : () => 1) });
const renderer = { getContext: () => gl, capabilities: { getMaxAnisotropy: () => 16 }, state: { bindTexture() {}, unbindTexture() {}, pixelStorei() {} } };

const { BufferGeometry, CubeUVReflectionMapping, DirectionalLight, Group, PerspectiveCamera, RED_GREEN_RGTC2_Format, Scene, WebGLRenderer, WebGLRenderTarget } = await import('three');
const { Hero, flying, heroPrograms, loadHero } = await import('../../lib/fly/finish/aircraft/hero.js');
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `: ${detail}`}`); };
const drawn = new Map(); // geometry -> disposed?
const programs = new Set();
let shown = null;
async function show(slug, stayMs) {
  const hero = new Hero(await loadHero(slug, renderer));
  shown?.dispose();
  shown = hero;
  for (const m of Object.values(hero.asset.meshes)) if (!drawn.has(m.geometry)) { drawn.set(m.geometry, false); m.geometry.addEventListener('dispose', () => drawn.set(m.geometry, true)); }
  for (const m of hero.materials) programs.add(`${m.customProgramCacheKey()} ${JSON.stringify(m.defines ?? {})}`);
  await new Promise((r) => setTimeout(r, stayMs));
}
const kept = () => ({ textures: live.size, geometries: [...drawn.values()].filter((d) => !d).length });
const settle = () => new Promise((r) => setTimeout(r, 2600));
check('BufferGeometry tells when it goes', typeof new BufferGeometry().dispose === 'function');

await show('vector', 0); await show('f35', 0); await settle();
const before = kept();
const tour = ['talon', 'dart', 'mustang', 'skylark', 'whisper', 'meridian', 'umbra', 'concorde', 'bane', 'shrike', 'talon', 'vector', 'f35'];
for (const slug of tour) await show(slug, 20); // faster than the large pictures are asked for
await settle();
check('quick changes: as many textures and geometries as before', JSON.stringify(kept()) === JSON.stringify(before), `${JSON.stringify(before)} -> ${JSON.stringify(kept())}`);
decodeMs = 700; // the large set is asked for and arrives after the aircraft has gone
for (const slug of ['talon', 'dart', 'mustang', 'vector', 'f35']) await show(slug, 1500);
decodeMs = 5; await settle(); await settle();
check('changes while the large pictures are on their way: the same', JSON.stringify(kept()) === JSON.stringify(before), `${JSON.stringify(before)} -> ${JSON.stringify(kept())}`);
check('two aircraft are kept, six textures and six geometries', before.textures === 6 && before.geometries === 6, JSON.stringify(before));
check('all of them share four programs', programs.size === 4, [...programs].join(' | '));

// Who flew the Vector, looked at five others in the hangar and flew the Stratoliner finds the Vector as it was.
await show('vector', 0); flying('vector'); const vector = shown.asset;
for (const slug of ['talon', 'dart', 'mustang', 'skylark', 'f35']) await show(slug, 20);
await show('stratoliner', 0); flying('stratoliner'); await settle();
const t0 = performance.now(), again = await loadHero('vector', renderer);
check('the aircraft flown before is still there', again === vector && performance.now() - t0 < 50 && kept().geometries === 9, JSON.stringify(kept()));
flying('dart'); flying('f35'); await show('talon', 20); await show('f35', 20); await settle();
check('and goes when two others have been flown since', (await loadHero('vector', renderer)) !== vector);

// Whoever runs along the row of airliners has none of their painted skins on the card afterwards but the last (107 MB each).
{
  const { dropSpare } = await import('../../lib/fly/finish/aircraft/hero.js'), made = new Map(), before_ = live.size, texels = 4096 * 2048;
  const card = { ...renderer, properties: { get: (t) => made.get(t) ?? made.set(t, {}).get(t) }, initTexture(t) { const it = {}; live.add(it); made.set(t, { __webglTexture: it }); t.addEventListener('dispose', () => live.delete(it)); }, copyTextureToTexture() {} };
  const painter = async () => ({ col: new Uint8Array(texels * 4), orm: new Uint8Array(texels * 4), nrm: new Uint8Array(texels * 2) });
  for (const id of ['crj', 'ejet', 'a220', 'b737', 'a320']) { await loadHero(id, card, painter); dropSpare?.(); }
  await new Promise((r) => setTimeout(r, 50));
  check('airliners one ran past leave one skin at most', live.size <= before_ + 3, `${before_} -> ${live.size} textures`);
}

// The programs are there before any hull and stay between two of them.
{
  const { recordingCanvas } = await import('./fixtures/recording-gl.mjs'), canvas = recordingCanvas(64, 64);
  const three = new WebGLRenderer({ canvas, context: canvas.getContext('webgl2'), reversedDepthBuffer: true }), scene = new Scene(), camera = new PerspectiveCamera();
  const sky = new WebGLRenderTarget(768, 1024).texture; sky.mapping = CubeUVReflectionMapping; scene.environment = sky;
  const held = heroPrograms(); held.glass.material.envMap = sky; // mounts.jsx does so every frame, for the hull's canopy too
  scene.add(new DirectionalLight(), held.group); three.compile(scene, camera);
  const names = () => three.info.programs.map((p) => p.name).sort().join(), before_ = names();
  shown.mesh.glass.material.envMap = sky;
  scene.add(shown.object); three.compile(scene, camera);
  check('a hull brings no program of its own', names() === before_ && before_ === 'hero-glass,hero-hard,hero-skin', `${before_} -> ${names()}`);
  shown.asset.skin.nrm[0].format = RED_GREEN_RGTC2_Format; shown.setSkin(); shown.mesh.skin.material.needsUpdate = true; three.compile(scene, camera);
  check('nor does its large set of pictures, packed as it is', names() === before_, names());
  shown.object.removeFromParent();
}

// A paint put on in flight: the hull keeps its program until the longer one has linked (composer-preflight.js hides what has none).
const { paintById } = await import('../../lib/fly/finish/aircraft/paints.js');
const { skin } = shown.mesh, house = skin.material, wipe = shown.u.uPaintStyle.value;
shown.wear(null); skin.onBeforeRender(); shown.pose({}, 0.1);
shown.wear(paintById('f35', 'razzle')); shown.pose({}, 0.1); shown.pose({}, 0.1);
const twin = shown.twin;
check('a won paint waits for its program and the hull stays as it was', !house.defines.DRAWN_PAINT && wipe.x === 0 && wipe.z > 1e5 && shown.object.children.includes(twin));
check('its program holds the patterns of this type only', twin.material.defines.DRAWN_5 && twin.material.defines.DRAWN_22 && !twin.material.defines.DRAWN_7);
twin.onBeforeRender(); shown.pose({}, 0.1);
check('linked, it waits for the driver', !house.defines.DRAWN_PAINT);
await new Promise((r) => setTimeout(r, 1250)); shown.pose({}, 0.1);
check('then the hull takes the same program, by the same key', skin.material === house && house.defines === twin.material.defines && house.customProgramCacheKey() === twin.material.customProgramCacheKey() && wipe.x === 0 && shown.twin === twin);
skin.onBeforeRender(); shown.pose({}, 0.1);
check('and the paint runs over it from the nose', !shown.twin && !shown.object.children.includes(twin) && wipe.x === 5 && wipe.y === 0 && wipe.z < 0, JSON.stringify(wipe));
for (let i = 0; i < 16; i++) shown.pose({}, 0.1);
check('to the tail', wipe.z > 1e5);
shown.wear(null); shown.pose({}, 0.1);
check('the way back needs no other program', !shown.twin && wipe.x === 0 && wipe.y === 5 && wipe.z < 0, JSON.stringify(wipe));

// The same with the game's own gate before the picture (composer-preflight.js) and programs that need 40 frames to link:
// one aircraft goes, the next comes, its large pictures arrive while a won paint is asked for, and in no frame is the hull missing.
{
  const { recordingCanvas } = await import('./fixtures/recording-gl.mjs'), { createComposerPreflight } = await import('../../lib/fly/composer-preflight.js');
  const { MOVER, tagMover } = await import('../../lib/fly/finish/image/movers.js');
  const canvas = Object.assign(new EventTarget(), recordingCanvas(64, 64)), gl2 = canvas.getContext('webgl2');
  let frame = 0, links = 0;
  const link = gl2.linkProgram, ask = gl2.getProgramParameter;
  gl2.linkProgram = (p) => { p.at = frame; links++; link(p); };
  gl2.getProgramParameter = (p, what) => (what === 0x91b1 ? frame - p.at >= 40 : ask(p, what));
  const three = new WebGLRenderer({ canvas, context: gl2, reversedDepthBuffer: true }), scene = new Scene(), camera = new PerspectiveCamera(), rig = new Group();
  camera.position.set(0, 0, 40); camera.updateMatrixWorld();
  const direct = three.renderBufferDirect, drawn = new Set();
  three.renderBufferDirect = (cam, from, geometry, material, object, group) => { if (geometry.drawRange.count > 0) drawn.add(object.name); direct.call(three, cam, from, geometry, material, object, group); };
  scene.add(new DirectionalLight(), rig, heroPrograms().group);
  tagMover(scene, MOVER.PLAYER);
  const gate = createComposerPreflight(three, scene, camera, { inputBuffer: new WebGLRenderTarget(4, 4), passes: [] });
  let hero = null;
  const missing = [];
  const turn = (n, note) => { for (let i = 0; i < n; i++) { frame++; drawn.clear(); hero?.pose({}, 1 / 60); tagMover(rig, MOVER.PLAYER); if (gate.prepare()) { gate.beforeRender(); three.render(scene, camera); gate.afterRender(); gate.didRender?.(); } if (hero && !(drawn.has('hero-skin') && drawn.has('hero-hard'))) missing.push(`${note} ${i}`); } };
  const change = async (slug) => { const next = new Hero(await loadHero(slug, renderer)); hero?.dispose(); hero = next; rig.add(hero.object); hero.wear(null); };
  turn(60, 'before the first'); // the programs are asked for before there is an aircraft
  await change('vector'); turn(5, 'the first'); const first = links;
  await change('stratoliner'); turn(5, 'after a change');
  check('an aircraft is in the picture in its first frame, without a new program', missing.length === 0 && links === first, `missing in ${missing.slice(0, 5)}, ${links - first} programs`);
  hero.wear(paintById('airliner', 'koi')); turn(10, 'paint asked for');
  hero.asset.skin = { ...hero.asset.skin, nrm: [Object.assign(hero.asset.skin.nrm[0].clone(), { format: RED_GREEN_RGTC2_Format, sourceTexture: {} })] }; // the large set has come
  turn(60, 'large pictures there'); await new Promise((r) => setTimeout(r, 1300)); turn(150, 'paint put on');
  check('and in every frame until it wears its new paint', missing.length === 0, `missing in ${missing.length}: ${missing.slice(0, 4)}`);
  check('which it does', hero.u.uPaintStyle.value.x === 10 && hero.u.uPaintStyle.value.z > 1e5 && !hero.twin, JSON.stringify(hero.u.uPaintStyle.value));
  hero.dispose();
}
console.log(bad ? `${bad} FAILED` : 'changing the aircraft: all checks pass');
process.exit(bad ? 1 : 0);
