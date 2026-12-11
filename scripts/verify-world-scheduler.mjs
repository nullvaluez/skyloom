/**
 * ONE WORLD: node gate for lib/fly/world/world-scheduler.js (the one worker
 * pool, priority queue and per-frame task budget). Pure: fake workers and a
 * fake clock, no browser.
 *
 *   node scripts/verify-world-scheduler.mjs
 */
import { createWorldScheduler, isDropped } from '../lib/fly/world/world-scheduler.js';

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

/** A fake worker pool: jobs wait until the test answers them. */
function fakePool() {
  const workers = [];
  const posted = [];
  const createWorker = () => {
    const w = {
      onmessage: null, onerror: null, terminated: false,
      postMessage(msg, transfer) {
        posted.push({ w, msg, transfer });
      },
      terminate() {
        w.terminated = true;
      },
    };
    workers.push(w);
    return w;
  };
  const answer = (key, result = key) => {
    const i = posted.findIndex((p) => p.msg.payload?.key === key);
    if (i < 0) throw new Error(`no running job for ${key}`);
    const [p] = posted.splice(i, 1);
    p.w.onmessage({ data: { id: p.msg.id, ok: true, result } });
  };
  const fail = (key, error = 'boom') => {
    const i = posted.findIndex((p) => p.msg.payload?.key === key);
    const [p] = posted.splice(i, 1);
    p.w.onmessage({ data: { id: p.msg.id, ok: false, error } });
  };
  return { createWorker, workers, posted, answer, fail, running: () => posted.map((p) => p.msg.payload.key) };
}

// (1) priority order, pool size, dedupe
{
  const pool = fakePool();
  const s = createWorldScheduler({ createWorker: pool.createWorker, workers: 2, queueCap: 8 });
  const results = [];
  const ask = (key, priority) => s.request(key, 'k', { key }, { priority }).then((r) => results.push(r), (e) => results.push(`!${e.reason ?? e.message}`));
  ask('a', 50); ask('b', 10); ask('c', 5); ask('d', 1); ask('e', 30);
  check('(1a) the pool runs at most `workers` jobs', pool.posted.length === 2 && pool.workers.length === 2, pool.running().join(','));
  check('(1b) the first requests start at once (a, b)', pool.running().join(',') === 'a,b');
  pool.answer('a'); await tick();
  check('(1c) the next job is the lowest priority number (d)', pool.running().includes('d'), pool.running().join(','));
  pool.answer('b'); await tick();
  check('(1d) then c', pool.running().includes('c'), pool.running().join(','));
  const p1 = s.request('e', 'k', { key: 'e' }, { priority: 0 });
  const p2 = s.request('e', 'k', { key: 'e' }, { priority: 99 });
  check('(1e) a second request for a queued key joins it', p1 === p2 && s.stats().joined === 2);
  pool.answer('c'); pool.answer('d'); await tick();
  pool.answer('e'); await tick();
  check('(1f) every job settled once', results.length === 5 && s.ready(), results.join(','));
}

// (2) eviction when the queue is full, cancel, cancelWhere, reprioritize
{
  const pool = fakePool();
  const s = createWorldScheduler({ createWorker: pool.createWorker, workers: 1, queueCap: 3 });
  const out = {};
  const ask = (key, priority) => s.request(key, 'k', { key }, { priority, meta: { far: priority > 100 } }).then((r) => (out[key] = 'ok'), (e) => (out[key] = isDropped(e) ? e.reason : 'error'));
  ask('run', 0); // running
  ask('q1', 10); ask('q2', 20); ask('q3', 300);
  ask('q4', 15); // queue now 4 > cap 3: the worst (q3) is evicted
  await tick();
  check('(2a) a full queue evicts the worst queued job', out.q3 === 'evicted' && s.stats().evicted === 1, JSON.stringify(out));
  ask('q5', 500); await tick();
  check('(2b) a new job that is itself the worst is the one evicted', out.q5 === 'evicted');
  s.cancel('q2'); await tick();
  check('(2c) cancel rejects with reason "cancelled"', out.q2 === 'cancelled');
  s.reprioritize((key) => (key === 'q4' ? 1 : key === 'q1' ? false : null));
  await tick();
  check('(2d) reprioritize can cancel (false) and re-score', out.q1 === 'cancelled');
  s.cancel('run'); await tick();
  check('(2e) a cancelled running job rejects at once and keeps its slot until the worker answers', out.run === 'cancelled' && pool.running().join(',') === 'run');
  pool.answer('run'); await tick();
  check('(2f) the slot frees on the late answer and the next job starts', pool.running().join(',') === 'q4');
  pool.fail('q4'); await tick();
  check('(2g) a worker failure rejects as an error, not a drop', out.q4 === 'error');
  ask('x', 1); ask('y', 2000); ask('z', 3000); await tick();
  const n = s.cancelWhere((key, kind, meta) => meta?.far === true);
  await tick();
  check('(2h) cancelWhere reads meta', n === 2 && out.y === 'cancelled' && out.z === 'cancelled');
}

// (3) worker error replaces the worker
{
  const pool = fakePool();
  const s = createWorldScheduler({ createWorker: pool.createWorker, workers: 1 });
  let err = null;
  s.request('a', 'k', { key: 'a' }).catch((e) => (err = e));
  const second = s.request('b', 'k', { key: 'b' });
  pool.workers[0].onerror({ message: 'script died' });
  await tick();
  check('(3a) an uncaught worker error fails the running job', err && !isDropped(err));
  check('(3b) the worker is terminated and a new one takes the queue', pool.workers[0].terminated && pool.workers.length === 2 && pool.posted.some((p) => p.msg.payload.key === 'b'));
  pool.answer('b');
  check('(3c) the queued job completes on the new worker', (await second) === 'b');
}

// (4) pump: priority order, first task always runs, budget respected, sliced tasks, bytes
{
  let t = 0;
  const now = () => t;
  const pool = fakePool();
  const s = createWorldScheduler({ createWorker: pool.createWorker, now });
  const ran = [];
  const task = (key, priority, cost, estMs = cost, bytes = 0) => s.post(key, { priority, estMs, bytes, run: (b) => { ran.push(key); t += cost; b.spend(bytes); } });
  task('far', 900, 1); task('near', 10, 1); task('mid', 200, 1); task('big', 50, 6, 6);
  let r = s.pump({ ms: 2.5 });
  check('(4a) tasks run lowest priority number first and stop when the next estimate does not fit', ran.join(',') === 'near' && r.ran === 1 && r.waiting === 3, ran.join(','));
  ran.length = 0;
  r = s.pump({ ms: 2.5 });
  check('(4b) the first task of a frame always runs, even over the allowance', ran.join(',') === 'big' && r.ms === 6 && s.stats().overBudgetPumps === 1);
  ran.length = 0;
  r = s.pump({ ms: 2.5 });
  check('(4c) the rest drain in order', ran.join(',') === 'mid,far' && r.waiting === 0 && s.ready());
  check('(4d) pump with no allowance runs nothing', (task('z', 1, 1), s.pump({ ms: 0 }).ran === 0) && s.pump({ ms: 1 }).ran === 1);

  // sliced task: returns false until done
  let slices = 0;
  s.post('sliced', { priority: 1, estMs: 1, run: () => { t += 1; return ++slices >= 3 ? true : false; } });
  s.pump({ ms: 1.5 }); s.pump({ ms: 1.5 });
  check('(4e) a task that returns false stays for the next pump', slices === 2 && !s.ready((k) => k === 'sliced'));
  s.pump({ ms: 1.5 });
  check('(4f) and leaves when it returns done', slices === 3 && s.ready());

  // byte allowance: a task whose bytes do not fit is skipped, a smaller one behind it runs
  ran.length = 0;
  task('u1', 1, 0.1, 0.1, 3_000_000); task('u2', 2, 0.1, 0.1, 3_000_000); task('u3', 3, 0.1, 0.1, 500_000);
  r = s.pump({ ms: 5, bytes: 4_000_000 });
  check('(4g) the byte allowance skips an upload that does not fit and takes a smaller one', ran.join(',') === 'u1,u3' && r.bytes === 3_500_000, `${ran.join(',')} ${r.bytes}`);
  s.pump({ ms: 5, bytes: 4_000_000 });
  check('(4h) the skipped upload runs next frame', ran.join(',') === 'u1,u3,u2' && s.ready());

  // a throwing task is removed and does not stop the pump
  ran.length = 0;
  const err = console.error; console.error = () => {};
  s.post('bad', { priority: 1, estMs: 0.1, run: () => { throw new Error('x'); } });
  task('good', 2, 0.1);
  s.pump({ ms: 5 });
  console.error = err;
  check('(4i) a throwing task is dropped and the pump continues', ran.join(',') === 'good' && s.ready());
}

// (5) ready(pred), dispose
{
  const pool = fakePool();
  const s = createWorldScheduler({ createWorker: pool.createWorker, workers: 1 });
  const p = s.request('city/1', 'city-tile', { key: 'city/1' }, { meta: { stream: 'city' } });
  s.post('forest/1/upload', { kind: 'forest-upload', meta: { stream: 'forest' }, run: () => {} });
  check('(5a) ready(pred) sees jobs and tasks separately', !s.ready() && !s.ready((k, kind, m) => m.stream === 'city') && !s.ready((k, kind, m) => m.stream === 'forest') && s.ready((k, kind, m) => m.stream === 'ground'));
  let reason = null;
  p.catch((e) => (reason = e.reason));
  s.dispose(); await tick();
  check('(5b) dispose drops everything and terminates the workers', reason === 'disposed' && pool.workers.every((w) => w.terminated) && s.ready());
  let late = null;
  await s.request('x', 'k', {}).catch((e) => (late = e.reason));
  check('(5c) a request after dispose is dropped', late === 'disposed');
}

// (6) a payload function is called at dispatch, not at request
{
  const pool = fakePool();
  const s = createWorldScheduler({ createWorker: pool.createWorker, workers: 1 });
  let built = 0;
  s.request('a', 'k', { key: 'a' });
  s.request('b', 'k', () => { built++; return { key: 'b' }; }).catch(() => {});
  check('(6a) a queued job has not built its payload', built === 0);
  pool.answer('a'); await tick();
  check('(6b) the payload is built when the job is dispatched', built === 1 && pool.running().join(',') === 'b');
}

console.log(failed ? `\n${failed} FAILED` : '\nverify-world-scheduler: all checks passed');
process.exit(failed ? 1 : 0);
