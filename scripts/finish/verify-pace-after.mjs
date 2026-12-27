/** PACE: layers that bring land have their turn after the picture (lib/fly/finish/pace/after.js). Everybody gets his turn, nobody loses time, and nothing runs late where the picture must agree with it. */
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
const { After } = await import('../../lib/fly/finish/pace/after.js'), { frameRoom } = await import('../../lib/fly/harness-budget.js');
let n = 0; const ok = (name) => { n++; console.log(`PASS  ${name}`); };
function bench(names = ['a', 'b', 'c']) {
  const tasks = [], after = new After((run) => tasks.push(run)), log = [], entries = names.map((x) => after.entry(x)), origin = { x: 0, z: 0 };
  const turns = []; const picture = (due, { covered = false, dt = 0.016 } = {}) => { after.begin(performance.now(), due, covered, origin); for (const e of entries) after.turn(e, (state, d) => { log.push([e.name, +d.toFixed(3), inPicture]); turns.push(frameRoom.turns); }, {}, dt); };
  let inPicture = true; const frame = (due, o) => { inPicture = true; picture(due, o); after.end(); inPicture = false; }, pump = (most = 50) => { let k = 0; while (tasks.length && k++ < most) tasks.shift()(); return k; };
  return { after, tasks, log, turns, entries, origin, frame, pump };
}
{ const b = bench(); b.frame(100, { covered: true }); assert.deepEqual(b.log.map((x) => x[2]), [true, true, true]); assert.equal(b.tasks.length, 0); ok('behind the curtain everything is done in its old place'); }
{ const b = bench(); b.frame(100, { covered: true }); b.log.length = 0; b.frame(100); assert.equal(b.log.length, 0); b.tasks.shift()(); assert.equal(b.log.length, 1, 'one layer a task'); assert.equal(b.tasks.length, 1); b.pump(); assert.deepEqual(b.log, [['a', 0.016, false], ['b', 0.016, false], ['c', 0.016, false]]); assert.equal(frameRoom.until, Infinity); ok('in flight each has its turn after the picture, in order, in a task of its own, with the time that has passed'); }
{ const b = bench(); b.frame(100, { covered: true }); b.log.length = 0; for (let i = 0; i < 3; i++) { b.frame(-5); b.pump(); } assert.equal(b.log.length, 0, 'no time was left'); for (let i = 0; i < 3; i++) b.frame(-5); assert.deepEqual(b.log, [['a', 0.064, true], ['b', 0.08, true], ['c', 0.096, true]]); assert.deepEqual(b.turns.slice(-3), [4, 5, 6]); assert.equal(frameRoom.turns, 1); ok('whoever has waited for three pictures is done in the next ones, a quarter of the layers in each, with the time and the allowances since'); }
{ const b = bench(); b.frame(100, { covered: true }); b.log.length = 0; b.frame(100); b.tasks.shift()(); b.after.until = 0; b.pump(); assert.deepEqual(b.log.map((x) => x[0]), ['a']); b.frame(100); b.pump(); assert.deepEqual(b.log.map((x) => x[0]), ['a', 'b', 'c', 'a']); assert.equal(b.log[1][1], 0.032); ok('whoever was left over is the first after the next picture'); }
{ const b = bench(); b.frame(100, { covered: true }); b.log.length = 0; b.origin.x = 5000; b.frame(100); assert.deepEqual(b.log.map((x) => x[2]), [true, true, true]); b.log.length = 0; b.frame(100); assert.equal(b.log.length, 0); b.pump(); assert.equal(b.log.length, 3); ok('in the picture in which the origin moves they keep their old place, and only in that one'); }
{ const b = bench(); let seen = ''; b.after.first = () => { seen += 'f'; }; b.after.last = () => { seen += 'l'; }; b.frame(100, { covered: true }); b.log.length = 0; b.frame(100); b.pump(); assert.equal(seen, 'fl'); assert.equal(b.log.length, 3); b.after.drop(b.entries[1]); b.log.length = 0; b.after.turn(b.entries[0], () => b.log.push('x'), {}, 0.016); b.after.end(); b.pump(); assert.deepEqual(b.log, ['x']); ok('first and last stand round the layers; one that has gone is not asked again'); }
// Eight layers of .8 ms each on a clock of our own: what does a layer get in a second, in pictures' worth of allowance, and how many are ever done in one picture?
{ const was = performance.now; let T = 0; performance.now = () => T;
  const ride = (script, hz) => { const V = 1000 / hz, tasks = [], a = new After((run) => tasks.push(run)), at0 = { x: 0, z: 0 }, es = [...'abcdefgh'].map((x) => a.entry(x)); let worth = 0, most = 0, pictures = 0, begin = T = 0;
    a.begin(0, V, true, at0); for (const e of es) a.turn(e, () => {}, {}, 0); a.end(); begin = V;
    while (begin < 10000) { T = Math.max(T, begin) + 0.3; a.begin(begin, V, false, at0); let here = 0; const work = () => { T += 0.8; worth += frameRoom.turns; here++; }; for (const e of es) a.turn(e, work, {}, 0.016); most = Math.max(most, here); T += script; a.end(); pictures++; const next = Math.ceil(T / V) * V; while (tasks.length && T < next) tasks.shift()(); begin = next; }
    return { worth: worth / 80 / (pictures / 10), most }; };
  const [light, late, tight] = [ride(9, 60), ride(18, 60), ride(15.5, 60)]; performance.now = was;
  assert.ok(light.worth > 0.98 && light.most === 0, 'time is left: all after the picture'); assert.ok(late.worth > 0.98 && late.most <= 2, `every picture late: ${JSON.stringify(late)}`); assert.ok(tight.worth > 0.98 && tight.most <= 2, `no time left at all: ${JSON.stringify(tight)}`);
  ok('a picture that is always late takes nothing from the layers: each has the allowance of every picture, and never more than two are done inside one'); }
console.log(`${n} passed`);
