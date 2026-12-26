/** PACE: the far city behind a curtain. Who is asked for (finish/pace/far-ring.js), a group put together by a worker (toy-world/worker/stand-in-group.js), the store of built tiles (bundle-cache.js) and the height survey (city-height-source.mjs). */
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
register('../_node-resolve.mjs', import.meta.url);
globalThis.window ??= Object.assign(globalThis, { location: { search: '' }, matchMedia: () => ({ matches: false, addEventListener() {} }) });

const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
const same = (a, b, name = '') => {
  if (ArrayBuffer.isView(b)) { assert.equal(a.constructor, b.constructor, name); assert.ok(bytes(a).equals(bytes(b)), `${name}: other bytes`); } else if (b instanceof Map) assert.deepEqual([...a], [...b], name);
  else if (b && typeof b === 'object') { assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), name); for (const k of Object.keys(b)) same(a[k], b[k], `${name}.${k}`); } else assert.equal(a, b, name);
};
// A group: what the page made in slices, the worker makes in one go, to the last byte: equal sizes, parts of buildings, floating parts, tiles without any.
{
  const { createStandInPreparation, advanceStandInPreparation } = await import('../../lib/fly/toy-world/sat-stand-in-prep.js'), { NEIGHBORHOODS_ON } = await import('../../lib/fly/scenic-flags.js'), { buffersOf, groupStandIns } = await import('../../lib/fly/toy-world/worker/stand-in-group.js');
  const tile = (n, p) => {
    const si = { n, pos: new Float32Array(n * 2), dim: new Float32Array(n * 4), col: new Uint8Array(n * 8), size: new Float32Array(n) };
    if (p % 2) si.gnd = new Uint8Array(n * 4); if (p % 3 === 0) si.bottom = new Uint16Array(n); if (p % 4 === 1) si.parentOffsets = {};
    for (let i = 0; i < n; i++) { si.size[i] = 500 - Math.floor(i / 3) * 0.25; si.pos.set([Math.sin(i * 3 + p) * 1400, Math.cos(i * 7 - p) * 1400], i * 2); si.dim.set([i % 1001 + 0.001, (i * 3) % 1200 + 0.0003, (i * 17 + p) % 1500, i * 0.17 - 90], i * 4); for (let c = 0; c < 8; c++) si.col[i * 8 + c] = (i * 71 + p * 33 + c * 17) % 256; if (si.gnd) for (let c = 0; c < 4; c++) si.gnd[i * 4 + c] = (i * 91 + p * 3 + c * 27) % 256; if (si.bottom) si.bottom[i] = i % 7 ? 0 : i; if (si.parentOffsets && i % 3) si.parentOffsets[i] = i % 3; }
    return si;
  };
  const gridN = 24, gspan = 9783.9, grid = Float32Array.from({ length: (gridN + 1) ** 2 }, (_, i) => Math.sin(i / 7) * 200 - 20);
  for (const counts of [[], [0, 0], [40], Array.from({ length: 16 }, (_, p) => (p % 5 ? 133 + p : 0)), [700, 3, 900]]) for (const bounds of [true, false]) {
    const parts = counts.map((n, p) => ({ si: tile(n, p), dx: (p % 4 - 1.5) * 2445.9, dz: (Math.floor(p / 4) - 1.5) * 2445.9 })), job = createStandInPreparation(parts, grid, gridN, gspan, null, -1, 1, bounds); advanceStandInPreparation(job, Infinity);
    const group = groupStandIns({ parts, grid, gridN, gspan, side: bounds ? (NEIGHBORHOODS_ON ? 8 : 4) : 0, radii: NEIGHBORHOODS_ON }); same(group, job.result, `${counts.length} tiles`);
    const list = buffersOf(group); assert.equal(new Set(list).size, list.length, 'every buffer changes hands once'); assert.ok(list.includes(group.m.ax.buffer) && list.includes(group.anchor.buffer));
  }
}
// Hands by the threads of the processor: a small one has as many as ever, a large one enough to keep up with a jet over Tokyo; and never so many tiles on their way that they grow old in the queue.
{
  const { handsFor, nearHands, farHands, onTheWay } = await import('../../lib/fly/finish/city/hands.js'), count = (threads) => [handsFor(threads, 6, [2, 5]), handsFor(threads, 6, [3, 5])];
  assert.deepEqual([4, 8, 12, 16, 32, 64].map(count), [[2, 3], [2, 3], [2, 3], [3, 3], [5, 5], [5, 5]]); assert.deepEqual([onTheWay(2, 6), onTheWay(5, 6), onTheWay(3, 8)], [6, 8, 8]);
  assert.deepEqual([nearHands(2), farHands(3)], [2, 3], 'off: as many as ever, until the memory of one is known');
}
// The ring: behind a curtain what one looks at, the nearest first, by more hands; in flight as ever.
{
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { hardwareConcurrency: 24 } }); // a machine with four threads hires nobody
  const { FarRing, WAIT } = await import('../../lib/fly/finish/pace/far-ring.js'), span = (40075016.68557849 / 2 ** 14) * 4, half = 40075016.68557849 / 2, at = (gx, gy) => ({ x: (gx + 0.5) * span - half, z: (gy + 0.5) * span - half });
  let ended = 0; const engine = { _horizon: { groupN: 4 }, _pool: [{ n: 0, api: {} }], queue: [], pendingFinalize: [] }, far = new FarRing(engine), here = at(1205, 1540), all = []; for (let gy = -3; gy <= 3; gy++) for (let gx = -3; gx <= 3; gx++) all.push({ z: 14, gx: 1205 + gx, gy: 1540 + gy });
  far.hire = () => ({ api: {}, end: () => { ended++; } }); engine.queue = [...all];
  far.frame(true, here, { x: 0, z: -1 }, 0.9); assert.equal(engine._pool.length, 6, 'more hands'); assert.equal(far.cap(8), 24);
  const first = far.next(engine.queue); assert.ok(first.length > 15 && first.length < 32, `${first.length} of 49 groups are in the picture`); assert.ok(first.every((e) => e.gy <= 1541), 'nothing behind one\'s back'); assert.ok(all.filter((e) => e.gx === 1205 && e.gy < 1540).every((e) => first.includes(e)), 'all of what lies ahead');
  assert.deepEqual([first[0].gx, first[0].gy], [1205, 1540]); const d = first.map((e) => Math.max(Math.abs(e.gx - 1205), Math.abs(e.gy - 1540))); assert.ok(d.every((v, i) => !i || v >= d[i - 1] - 1), 'the nearest first'); assert.equal(engine.queue.length, 49, 'the others wait'); assert.deepEqual(engine.queue.slice(0, first.length), first);
  // The curtain waits for those alone, and only once they have been chosen for this place.
  const keep = new Set(all.map((e) => `14/${e.gx}/${e.gy}`)), chunks = new Map(first.map((e) => [`14/${e.gx}/${e.gy}`, { state: 'ready' }]));
  assert.equal(far.stands({ keep, at: here, chunks }), true); assert.equal(far.stands({ keep, at: { x: here.x + 9000, z: here.z }, chunks }), false, 'another place'); assert.equal(far.stands({ keep: null, at: here, chunks }), false);
  chunks.set('14/1205/1538', { state: 'draping' }); assert.equal(far.stands({ keep, at: here, chunks }), false); chunks.set('14/1205/1538', { state: 'empty' }); assert.equal(far.stands({ keep, at: here, chunks }), true, 'the sea is an answer');
  far.frame(true, here, { x: 0.01, z: 0.02 }, 0.9); assert.equal(far.next([...all]).length, 49, 'straight down: all round');
  // Who still has something in hand finishes it.
  const hand = engine._pool[3]; hand.n = 1; far.frame(false, here, { x: 0, z: -1 }, 0.9); assert.equal(engine._pool.length, 1); assert.equal(ended, 0); assert.equal(far.cap(8), 8); assert.deepEqual(far.next(engine.queue), engine.queue); far.frame(true, here, { x: 0, z: -1 }, 0.9); assert.equal(engine._pool.length, 6, 'the next curtain finds them again'); far.frame(false, here, { x: 0, z: -1 }, 0.9); hand.n = 0; far.frame(false, here, { x: 0, z: -1 }, 0.9); assert.equal(ended, 5);
  // A group in a worker's hands; a worker that cannot is asked once.
  const calls = [], w = engine._pool[0], pending = () => { const p = { parts: [{ si: { n: 1, pos: new Float32Array(2), dim: new Float32Array(4), col: new Uint8Array(8), size: new Float32Array(1), cells: new Uint8Array(256) }, dx: 1, dz: 2 }], grid: new Float32Array(4) }; engine.pendingFinalize.push(p); return p; };
  assert.equal(far.group(pending(), { gridN: 1, gspan: 1, side: 0 }), null, 'without such a worker the page does it'); w.api.groupStandIns = (job) => new Promise((ok, no) => { calls.push({ job, ok, no }); });
  const p = pending(); p.standInPrep = far.group(p, { gridN: 1, gspan: 1, side: 4, radii: true }); assert.ok(p.standInPrep.away && !p.standInPrep.done && w.n === 1); assert.equal(calls[0].job.parts[0].si.cells, undefined, 'the map of the houses stays here'); calls[0].ok('group'); await new Promise((r) => setTimeout(r)); assert.ok(p.standInPrep.done && p.standInPrep.result === 'group' && w.n === 0);
  for (let i = 0; i < 6; i++) { const q = pending(); q.standInPrep = far.group(q, { gridN: 1, gspan: 1, side: 0 }); } assert.equal(far.group(pending(), { gridN: 1, gspan: 1, side: 0 }), WAIT, 'six at a time');
  calls[1].no(Error('gone')); await new Promise((r) => setTimeout(r)); assert.ok(engine.pendingFinalize.some((q) => q.standInPrep?.failed)); assert.equal(far.group(pending(), { gridN: 1, gspan: 1, side: 0 }), null);
}
// The store: a miss asks nothing of it, a hit opens one entry, and what another worker has put is known.
{
  const { createBundleCache } = await import('../../lib/fly/toy-world/worker/bundle-cache.js'), entries = new Map(), asked = [], cache = { match: async (url, o) => { asked.push(['match', url, o]); return entries.get(url)?.clone(); }, keys: async (url) => { asked.push(['keys', url]); return [...entries.keys()].map((u) => ({ url: u })); }, put: async (url, r) => { entries.set(url, r); }, delete: async (url) => entries.delete(url) }, storage = { open: async () => cache };
  const make = () => createBundleCache({ name: 'far-check', caches: storage }), [a, b] = [make(), make()], result = { reason: 'zero', satStandIns: { n: 1, size: new Float32Array([4]) } };
  assert.equal(await a.get('one'), null); assert.equal(await b.get('one'), null); asked.length = 0; for (let i = 0; i < 50; i++) await a.get(`no ${i}`); assert.deepEqual(asked, [], 'fifty misses for nothing');
  await a.put('one', result); await new Promise((r) => setTimeout(r, 30)); asked.length = 0; assert.deepEqual((await b.get('one')).result, result, 'the other worker knows'); assert.ok(asked.length === 1 && asked[0][0] === 'match' && !asked[0][2], 'and opens this one entry'); assert.deepEqual((await make().get('one')).result, result, 'and so does the next visit');
  entries.clear(); assert.equal(await b.get('one'), null, 'what the browser has thrown away is a miss');
}
// The survey and the land cover: made once, kept on the server's disk, and half a file is no file.
{
  const { keptOnDisk } = await import('../../lib/fly/server-disk.mjs'), dir = mkdtempSync(path.join(tmpdir(), 'disk-check-')); let made = 0; const make = async () => { made++; return new Uint8Array(100).fill(7); }, keep = keptOnDisk('check', { dir, most: 2, whole: (b) => b.length === 100 }), there = async (name) => { for (let i = 0; i < 100 && !readdirSync(dir).includes(name); i++) await new Promise((r) => setTimeout(r, 10)); };
  assert.equal((await keep('a', make))[5], 7); await there('a'); assert.deepEqual(readdirSync(dir), ['a']); assert.equal((await keep('a', make))[99], 7); assert.equal(made, 1); writeFileSync(path.join(dir, 'a'), 'half'); await keep('a', make); assert.equal(made, 2, 'half a file is made again');
  await keep('b', make); await new Promise((r) => setTimeout(r, 60)); assert.ok(!readdirSync(dir).includes('b'), 'and one server fills the disk only so far'); assert.equal((await keptOnDisk('x', { dir: path.join(dir, 'a', 'no such place') })('c', make)).length, 100, 'without a disk it is made again'); rmSync(dir, { recursive: true, force: true });
}
console.log('PASS  the far city: what one looks at first, by more hands, put together by workers; a store that is not searched; a survey that is read once');
process.exit(0);
