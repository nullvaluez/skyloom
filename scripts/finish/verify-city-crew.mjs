/** FINISH_CITY.crew: near and far city share their workers, and no tile is given up while its worker is still at it. Both arms run, each in a process of its own: the old one must show the fault. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';

const arm = process.argv[2];
if (!arm) {
  const run = (name) => JSON.parse(execFileSync(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url), name], { encoding: 'utf8' }).trim().split('\n').at(-1));
  const [off, on, medium] = [run('off'), run('on'), run('medium')];
  assert.ok(off.given > 0 && off.replaced > 0, 'without the crew the third tile in line is given up and its worker replaced: the fault this cures');
  assert.deepEqual([on.given, on.replaced, on.built], [0, 0, 3], 'with it each has the time its worker needs');
  assert.ok(on.hung.given === 1 && on.hung.replaced === 1 && on.hung.patience > on.hung.before, 'a worker that hangs is still found, and the next tile gets more time');
  assert.deepEqual([medium.errors, medium.asked > 20], [0, true], 'where the arrival is off (Medium, Low, touch) the ring goes on being planned in flight');
  console.log('PASS  city crew: the first free hand, what stands below first, idle hands go to the other city, a time that runs from the turn');
  process.exit(0);
}

register('../_node-resolve.mjs', import.meta.url);
globalThis.window = { location: { search: '' }, localStorage: { getItem: () => null }, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, __flyFinishCityOverride: { crew: arm === 'on' }, ...(arm === 'medium' && { __flyWorldPassTierOverride: { preset: 'medium', mobile: false } }) };
const crew = await import('../../lib/fly/finish/city/crew.js'), { SatBuildingEngine } = await import('../../lib/fly/toy-world/sat-building-engine.js'), P = SatBuildingEngine.prototype;
assert.equal(crew.CREW_ON, arm === 'on');
if (arm === 'medium') { // a minute at 150 m/s
  const e = new SatBuildingEngine({ groundAt: () => ({ tileZ: 14, elev: 10 }) }), asked = new Set(), span = (2 * Math.PI * 6378137) / 16384; let errors = 0;
  e.setWorker({ buildTile: (...tile) => { asked.add(tile.slice(0, 3).join()); return Promise.resolve(null); }, setDiag: async () => {} }, null);
  for (let i = 1; i < 1800; i++) { try { e.update(i / 30, span * 0.45 + 5 * i, span * 0.55, 450); } catch { errors++; } if (i % 15 === 0) await new Promise((go) => { setTimeout(go, 1); }); }
  console.log(JSON.stringify({ errors, asked: asked.size })); process.exit(0);
}
const wait = (ms) => new Promise((go) => { setTimeout(go, ms); });

if (arm === 'on') {
  const { dueNext, handBelow, handAfar, farAtOnce, joinCrew, leaveCrew, Pace } = crew, hands = (...n) => n.map((q) => ({ n: q, below: 0 })), take = (hand) => { hand.n++; hand.below++; };
  const near = { _pool: hands(0, 0), queue: [1] }, far = { _pool: hands(0, 0, 0) };
  joinCrew('near', near); joinCrew('far', far);
  const five = []; for (let hand; five.length < 20 && (hand = handBelow(near._pool)); five.push(hand)) take(hand);
  assert.equal(new Set(five.slice(0, 5)).size, 5, 'the first five tiles below go to five hands'); assert.ok(near._pool.includes(five[0]) && near._pool.includes(five[1]), 'its own first');
  assert.equal(five.length, 10, 'one in work and one on the way for each, no more');
  far._pool = [{ n: 0, end() {} }]; near._pool = hands(2, 2); assert.equal(handBelow(near._pool), near._pool[0], 'who is hired behind a curtain is not borrowed');
  far._pool = hands(3, 4, 4); near._pool = hands(1, 1); near._pool.forEach((q) => { q.below = 1; });
  assert.equal(handBelow(near._pool), near._pool[0], 'three far tiles weigh as much as a near one'); far._pool[0].n = 2; assert.equal(handBelow(near._pool), far._pool[0]);
  assert.deepEqual([farAtOnce(8, 3), handAfar(far._pool)], [3, far._pool[0]], 'the far city asks for less while something below waits, and stays with its own');
  near._pace = { mean: 6, work: 6 }; far._pool = hands(3, 4, 4); assert.deepEqual([handBelow(near._pool), farAtOnce(8, 3)], [null, 1], 'where a tile is long in work nothing waits in a hand, and the far city stands back');
  near._pace = { mean: 6, work: 1.5 }; assert.deepEqual([handBelow(near._pool), farAtOnce(8, 3)], [near._pool[0], 3], 'a slow line is no slow PC'); near._pace = null;
  near._pool[0].checking = true; assert.equal(handBelow(near._pool), near._pool[1], 'who is asked whether he lives comes after all others'); near._pool[0].checking = false;
  near.queue = []; near._pool = hands(0, 1); far._pool = hands(1, 1, 1); assert.deepEqual([farAtOnce(8, 3), handAfar(far._pool)], [8, near._pool[0]], 'an idle hand of the near city goes to the far one');
  leaveCrew('near', far); assert.equal(handAfar(far._pool), near._pool[0], 'only the one who joined can leave'); leaveCrew('near', near); assert.equal(handAfar(far._pool), far._pool[0]); leaveCrew('far', far);
  assert.deepEqual([1, 2.4, undefined].map((_beat) => P._share.call({ pendingFinalize: [1], _beat })), [1, 0.5 * 2.4, 1], 'a finished tile is laid down by the clock, however few pictures there are');
  // Eastward at 400 m/s, tiles of 2 km: which one next?
  const next = (sec, tiles, vx = 400) => tiles[dueNext(tiles, { x: 0, z: 0, vx, vz: 0, sec, half: 1000, at: (e) => e })];
  assert.deepEqual(next(2, [[-2000, 0], [0, 2000], [2000, 0], [0, 0]]), [0, 0], 'soon done: what is below'); assert.deepEqual(next(8, [[0, 0], [2000, 0], [4000, 2000], [4000, 0], [6000, 0]]), [4000, 0], 'long in work: what will be below by then');
  assert.deepEqual(next(8, [[0, 0], [8000, 4000]]), [8000, 4000], 'what is passed by then comes last'); assert.deepEqual(next(8, [[9000, 0], [0, 0]], 10), [9000, 0], 'who hardly moves keeps the order of the ring');
  assert.deepEqual(new Pace(1).lead(6, 0.8), [6, 0.8]); const late = new Pace(20000); late.took(6000); assert.deepEqual(late.lead(6, 0.8).map((v) => +v.toFixed(3)), [13, 1.115]);
  const pace = new Pace(20000); pace.took(9000, 2000); assert.deepEqual([pace.patience, pace.mean, pace.work], [36000, 9, 2]); pace.late(); pace.late(); assert.equal(pace.patience, 80000); assert.ok(pace.ping(5000) >= 18000);
  for (let i = 0; i < 6; i++) pace.late(); assert.equal(pace.patience, 160000, 'nobody waits longer'); for (let i = 0; i < 160; i++) pace.took(1500, 1500); assert.equal(pace.patience, 20000, 'after a busy spell the first patience comes back'); pace.took(6e5); assert.ok(pace.patience <= 80000, 'nor does one sleep of the PC make it endless');
}

// Three tiles in line before one worker, each .12 s of work, with .2 s of patience: the third is done after .36 s.
const guard = () => {
  const e = { _arr: { cfg: { buildTimeoutSec: 0.2, pingTimeoutSec: 0.05 } }, _stat: { buildTimeouts: 0, workerChecks: 0, workersReplaced: 0 }, _guardBuild: P._guardBuild, _checkWorker: P._checkWorker, _replaceWorker: P._replaceWorker, _spawn: () => ({ api: worker(0.12), dispose() {} }) };
  return e;
};
const worker = (sec) => { let last = Promise.resolve(); const turn = (ms) => (last = last.then(() => wait(ms))); return { build: () => turn(sec * 1000), setDiag: () => turn(0) }; };
const e = guard(), slot = { api: worker(0.12), n: 0 };
const said = await Promise.allSettled([1, 2, 3].map((i) => e._guardBuild(slot.api.build(), slot, `14/0/${i}`)));
await wait(400);
const out = { given: said.filter((q) => q.status === 'rejected').length, built: said.filter((q) => q.status === 'fulfilled').length, replaced: e._stat.workersReplaced };
if (arm === 'on') {
  const h = guard(), dead = { api: { setDiag: () => new Promise(() => {}) }, n: 0 }, before = 200;
  const [lost] = await Promise.allSettled([h._guardBuild(new Promise(() => {}), dead, '14/0/9')]); await wait(700);
  out.hung = { given: +(lost.status === 'rejected'), replaced: h._stat.workersReplaced, before, patience: h._pace.patience };
  // A far tile and a near one in a worker that dies: both come back, and the far one says nothing about the near ones' time.
  crew.joinCrew('near', Object.assign(h, { _arr: { ...h._arr, on: true }, queue: [] })); const two = { api: { setDiag: () => new Promise(() => {}) }, n: 0 }, mean = h._pace.mean, held = [crew.inHand(two, new Promise(() => {}), '14/0/7'), h._guardBuild(new Promise(() => {}), two, '14/0/8')].map((q) => q.catch((err) => err));
  h._replaceWorker(two); assert.ok((await Promise.all(held)).every((err) => err.gone), 'nobody is lost with a worker that is replaced'); await crew.inHand(two, wait(30), '14/0/6'); assert.equal(h._pace.mean, mean); assert.equal(two.line.length, 0);
  const own = Promise.resolve(3); assert.equal(crew.inHand(null, own, ''), own, 'without a pool a call stays as it is'); crew.leaveCrew('near', h);
}
console.log(JSON.stringify(out));
process.exit(0);
