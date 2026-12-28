/** PACE: work asked for inside a picture and done after it (lib/fly/finish/pace/later.js). */
import assert from 'node:assert/strict'; import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url); const { After } = await import('../../lib/fly/finish/pace/after.js'), { later, laterBy } = await import('../../lib/fly/finish/pace/later.js'), { steady } = await import('../../lib/fly/finish/pace/steady.js');
let passed = 0; const ok = (s) => { passed++; console.log(`PASS  ${s}`); }, tasks = [], after = new After((run) => tasks.push(run)), origin = { x: 0, z: 0 }, log = []; let inside = true; laterBy(after);
const picture = (room = 100, covered = false) => { after.begin(performance.now(), room, covered, origin); later('pages', (dt) => log.push(['pages', +dt.toFixed(3), inside]), 0.016); inside = false; after.end(); }, pump = () => { let n = 0; while (tasks.length && n++ < 40) tasks.shift()(); }, go = (...a) => { inside = true; picture(...a); pump(); };
steady.later = false; go(100, true); go(); assert.deepEqual(log.map((x) => x[2]), [true, true]); assert.equal(after.list.length, 0); ok('turned off it is done at once, and nobody stands in the list');
steady.later = true; log.length = 0; go(100, true); assert.deepEqual(log[0], ['pages', 0.016, true]); log.length = 0; go(); assert.deepEqual(log[0], ['pages', 0.016, false]); ok('behind the curtain at once, else when the picture has gone to the card');
log.length = 0; for (let i = 0; i < 3; i++) go(-20); assert.equal(log.length, 0); go(-20); assert.deepEqual(log, [['pages', 0.064, true]]); ok('without time it waits three pictures, then it is done inside one, with the time of all four');
log.length = 0; origin.x = 9000; go(); assert.deepEqual(log.map((x) => x[2]), [true]); ok('and in the picture in which the origin moves');
{ const told = []; inside = true; after.begin(performance.now(), 100, false, origin); later('grid', () => told.push(1)); later('grid', () => told.push(2)); after.end(); pump(); assert.deepEqual(told, [2]); ok('asked for twice, the newest is done'); }
console.log(`${passed} passed`); process.exit(0);
