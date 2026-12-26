/** HOMES: no block without houses. The simple ones by the map alone are asked for in the picture first, a worker that hangs or a map that fails holds nobody up, and trees stand by them until NATURE's have come. */
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { PerspectiveCamera } from 'three';
register('../_node-resolve.mjs', import.meta.url);
const { FarSupply } = await import('../../lib/fly/finish/homes/far-supply.js'), { FAR, FarHomes } = await import('../../lib/fly/finish/homes/far-homes.js'), { FAR_WORDS, PAGE } = await import('../../lib/fly/finish/homes/far-rows.js');

const S = (2 * Math.PI * 6378137) / 2 ** 14, k = 1.3, hands = [], told = [], left = [];
const far = { setTile: (x, y, made) => told.push([x, y, made.n]), forget: (x, y) => left.push(`${x}/${y}`) };
const supply = new FarSupply(far, null, () => { const w = { jobs: [], postMessage(q) { this.jobs.push(q); }, terminate() { this.gone = true; } }; hands.push(w); return w; });
const x = (4411.5 - 8192) * S, z = (6192.5 - 8192) * S, fly = (now, more = {}) => supply.update({ x, z, heading: 0, k, reach: FAR.gone, now, ...more }), asked = () => hands.flatMap((w) => w.jobs), answer = (say = () => ({ n: 9, rows: new Uint32Array(4) })) => { for (const w of hands) for (const q of w.jobs.splice(0)) if (!w.gone) w.onmessage({ data: { id: q.id, ...say(q) } }); };
fly(0); assert.equal(supply.arrived(), false); assert.ok(asked().length >= 4, 'they are asked for at once'); assert.ok(asked().some((q) => q.id === '4411/6192'), 'the tile below first');
const order = []; for (let t = 1; t < 60 && !supply.arrived(); t++) { order.push(...asked().map((q) => q.y)); answer(); fly(t); }
assert.ok(supply.arrived()); assert.ok(order.length < 45 && Math.max(...order.slice(0, 26)) <= 6193, 'nothing behind the back before the picture stands');
for (let t = 60; t < 120; t++) { answer(); fly(t); }
const reach = (FAR.gone * k) / S, all = told.length; assert.ok(all > Math.PI * reach * reach && all < 1.7 * Math.PI * (reach + 0.7) ** 2, `${all} tiles`); assert.equal(new Set(told.map(([a, b]) => `${a}/${b}`)).size, all, 'each once');
// To the south now: a map that fails is asked for again, and the curtain does not wait for it for ever.
const south = { z: z + 30000 * k }; fly(130, south); answer(() => ({ error: 'http-503' })); for (let t = 131; t < 180 && !supply.arrived(); t++) { fly(t, south); answer(() => ({ error: 'http-503' })); }
assert.ok(supply.arrived(), 'the curtain opens'); const failed = supply.stats.failed; for (let t = 200; t < 400; t += 2) { fly(t, south); answer(); } assert.ok(failed > 5 && [...supply.tiles.values()].every((t) => t.state === 'told'), 'and later all of them are there');
// A worker that hangs is replaced and its tiles go to another.
const east = { ...south, x: x + 30000 * k }; fly(410, east); const n = hands.length; fly(411, east); fly(600, east); assert.ok(hands.length > n && supply.stats.lost >= 1); for (let t = 601; t < 800; t += 2) { fly(t, east); answer(); } assert.ok([...supply.tiles.values()].every((t) => t.state === 'told'));
assert.ok(left.includes('4411/6192'), 'what lies far behind is forgotten'); assert.equal(supply.far, far); supply.dispose(); assert.ok(hands.filter((w) => !w.gone).length === 0);

// Near by the simple ones stand until the true ones do, with a tree or two until NATURE's have grown.
const f = new FarHomes([2150, 2550]), camera = new PerspectiveCamera(60, 3, 1, 1e5), renderer = { properties: { get: () => ({ __webglTexture: 1 }) }, copyTextureToTexture() {} }, rows = new Uint32Array(PAGE * FAR_WORDS); for (let i = 0; i < PAGE; i++) { rows[i * 4] = ((20000 + i * 300) | (30000 << 16)) >>> 0; rows[i * 4 + 1] = 1 << 30; }
f.setTile(4411, 6192, { n: PAGE, rows }); camera.position.set(0, 300, 0.3 * S); camera.updateMatrixWorld();
const look = (near, wood) => { f.update(renderer, camera, { x, z }, k, { dt: 1, curtain: true, near: () => near, wood: () => wood, ground: 0 }); return [f.mesh.geometry.instanceCount, f.crowns.geometry.instanceCount]; };
assert.deepEqual(look(0, 0), [PAGE, PAGE], 'house and tree'); assert.deepEqual(look(0, 1), [PAGE, 0], 'NATURE\'s trees have come'); assert.deepEqual(look(1, 1), [0, 0], 'the true house has come'); assert.deepEqual(look(1, 0.5), [0, PAGE], 'the trees still come');
f.forget(4411, 6192); assert.deepEqual(look(0, 0), [0, 0]); f.dispose();
// The worker itself, with a browser's rule: what it hands over is gone, so no two answers may share it. The sea, the desert, the inner city: most tiles of a flight say that nobody lives there, and with one empty list for all of them every one but the first failed, with its church towers and its ruins.
const words = [], wire = globalThis.fetch; Object.assign(globalThis, { self: globalThis, postMessage: (m, hand) => words.push(structuredClone(m, { transfer: hand })) });
globalThis.fetch = async (url) => (String(url).endsWith('/planet') ? new Response(JSON.stringify({ tiles: ['https://map.test/{z}/{x}/{y}.pbf'] })) : new Response(null, { status: 204 }));
await import('../../lib/fly/finish/homes/far.worker.js'); for (let i = 0; i < 4; i++) await globalThis.onmessage({ data: { id: `n${i}`, x: 100 + i, y: 6000, base: [0, 0] } }); globalThis.fetch = wire;
assert.deepEqual(words.map((w) => w.error ?? w.n), [0, 0, 0, 0], 'nobody lives there: an answer every time');
console.log(`PASS  homes standing: ${all} tiles, the picture after ${order.length}`);
