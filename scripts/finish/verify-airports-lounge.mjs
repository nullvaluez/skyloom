/**
 * AIRPORTS: the lounge's room comes from a worker, is kept for the session and asks for few programs once.
 *   node --no-warnings scripts/finish/verify-airports-lounge.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
const store = new Map([['fly-map-style-2', 'satellite'], ['fly-quality-tier', 'ultra'], ['fly-visuals', 'enhanced']]);
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem() {}, removeItem() {} };
globalThis.window = Object.assign(globalThis, { location: { search: '', href: 'http://x/', origin: 'http://x' }, innerWidth: 1600, innerHeight: 900, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }), addEventListener() {}, removeEventListener() {} });
globalThis.fetch = async (url) => new Response(fs.readFileSync(new URL(`../../public${url}`, import.meta.url)));
let n = 0; const ok = (name) => console.log(`ok ${++n} ${name}`);

// The worker on this side of the wall: its answer goes through the same copy a browser makes.
let asked = 0;
globalThis.Worker = class { constructor() { asked++; } terminate() {} async postMessage(data) { globalThis.self = { postMessage: (m, transfer) => setTimeout(() => this.onmessage({ data: structuredClone(m, { transfer }) })) }; await import('../../lib/fly/lounge/room.worker.js'); await globalThis.self.onmessage({ data }); } };
const { roomPlan } = await import('../../lib/fly/lounge/room-store.js'), { buildLoungeRoom, roomBlockers, roomDressing, roomWalk } = await import('../../lib/fly/lounge/room-build.js'), { buildWalkSpace } = await import('../../lib/fly/lounge/room-walk.mjs'), { applyVertexAO, loadBake } = await import('../../lib/fly/lounge/room-ao.js');
const { room, bake } = await roomPlan('pier'); await roomPlan('pier');
assert.equal(asked, 1); assert.equal(roomBlockers('pier'), room.blockers); assert.ok(roomDressing('pier').length > 0);
const own = buildLoungeRoom({ variant: 'pier' }); assert.ok(bake && applyVertexAO(own.buckets, await loadBake('pier')));
for (const [name, g] of Object.entries(own.buckets)) { for (const [k, a] of Object.entries(g.attributes)) assert.deepEqual(room.buckets[name].attributes[k].array, a.array, `${name}.${k}`); assert.deepEqual(room.buckets[name].index.array, g.index.array); assert.ok(Math.abs(room.buckets[name].boundingSphere.radius - g.boundingSphere.radius) < 1e-6); }
assert.deepEqual(room.steamSources, own.steamSources); assert.equal(room.practicals.length, own.practicals.length);
ok('the room of the worker is the room, its baked shade in it, asked for once');
const walk = roomWalk('pier'), want = buildWalkSpace(room.blockers, { variant: 'pier' }); assert.deepEqual(walk.cells, want.cells); assert.deepEqual(walk.layers.upper.cells, want.layers.upper.cells);
assert.ok(walk.blockers.every((b) => b.kind === 'stair-plinth' || room.blockers.includes(b)), 'the walk knows the same chairs');
ok('where one can walk comes with it');

const T = await import('three'), { recordingCanvas } = await import('./fixtures/recording-gl.mjs'), { createAirportLounge } = await import('../../lib/fly/airport-lounge.js');
const gl = recordingCanvas(1600, 900).getContext('webgl2'), links = []; const link = gl.linkProgram; gl.linkProgram = (p) => { links.push(p); link(p); };
const renderer = new T.WebGLRenderer({ canvas: { getContext: () => gl, addEventListener() {}, removeEventListener() {}, width: 1600, height: 900, style: {} }, context: gl }), scene = new T.Scene(), env = new T.WebGLRenderTarget(768, 1024, { type: T.HalfFloatType, depthBuffer: false });
env.texture.mapping = T.CubeUVReflectionMapping; scene.environment = env.texture; scene.add(new T.DirectionalLight(), new T.HemisphereLight());
const lounge = createAirportLounge({ variant: 'pier', room, document: null }); assert.equal(lounge.attachAO(bake, true), true);
const target = new T.WebGLRenderTarget(1, 1), compile = () => { renderer.setRenderTarget(target); renderer.compile(lounge.group, new T.PerspectiveCamera(), scene); return links.length; };
const first = compile(); assert.ok(first <= 7, `${first} programs for the room, its light sources, boards, glass and steam`);
lounge.attachMaps(Object.fromEntries(['stone', 'wood', 'leather', 'fabric', 'plaster', 'foliage', 'charts'].map((k) => [k, Object.assign(new T.Texture(), { colorSpace: T.SRGBColorSpace })])));
assert.equal(compile(), first, 'the maps ask for no program of their own');
ok(`${first} programs, all before the maps are drawn`);
lounge.dispose();
const { beyondTheFence, worldReadiness } = await import('../../lib/fly/world-readiness.js'), { Arrivals } = await import('../../lib/fly/finish/pace/arrivals.js'), arrivals = new Arrivals(() => ({}));
for (const name of ['trees', 'homes', 'airports', 'lounge']) arrivals.expect(name, () => false);
const holds = (watch, ms, airfields = {}) => worldReadiness({ arrivals, airfields, airportWatch: { active: watch }, flight: { pos: { x: 0, y: 30, z: 0 }, latDeg: 40, heading: 0 } }, ms).blocking;
assert.ok(holds(true, 3000).includes('trees'), 'at first everything is waited for'); assert.ok(!holds(true, 6000).some((k) => k === 'trees' || k === 'homes'), 'then not for what lies beyond the fence');
for (const part of ['airports', 'lounge', 'surfaces', 'materials', 'shaders']) assert.ok(holds(true, 6000).includes(part), `the lounge does not open without ${part}`);
assert.ok(holds(false, 6000).includes('trees') && holds(true, 6000, null).includes('trees'), 'in flight and in the old game as before');
const { GATE_TERMS } = await import('../../lib/fly/one-reveal-gate.js'), waits = (active, ms) => GATE_TERMS.filter((k) => !beyondTheFence({ airfields: {}, airportWatch: { active } }, k, ms));
assert.deepEqual(waits(true, 6000), ['terrain', 'colorRef'], 'nor for the colours of the far city'); assert.deepEqual([waits(true, 3000), waits(false, 6000)], [[...GATE_TERMS], [...GATE_TERMS]]);
assert.match(fs.readFileSync(new URL('../../components/fly/hud/WarpFlash.jsx', import.meta.url), 'utf8'), /missingTerms\(terms\)\.filter\(k=>!beyondTheFence\(rt,k,now-t0\)\)/, 'the curtain asks');
ok('the lounge opens on its field, not on the woods beyond the fence');
console.log(`airports lounge: ${n} checks passed`); process.exit(0);
