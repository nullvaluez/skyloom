/**
 * ONE WORLD (FLY_ONE_WORLD.md, "Pipeline"): the one scheduler for world work.
 *
 * Before ONE WORLD every streaming engine owned a worker, a queue and its own
 * per-frame millisecond allowance (about twelve workers and ten pacing layers
 * on the default path). The ONE WORLD streams (ground, city, forest) share
 * this instead:
 *
 *   - ONE worker pool with ONE bounded priority queue. A request for a key that
 *     is already queued or running joins it and can only raise its priority.
 *     When the queue is full the worst queued job is evicted. Out-of-range work
 *     is cancelled by the engine that asked for it (cancelWhere).
 *   - ONE main-thread task list with ONE millisecond allowance and ONE byte
 *     allowance per frame (pump). A task is a finalize, an upload or a slice
 *     of one. Tasks run in priority order; the first task of a frame always
 *     runs (a frame with any allowance never starves), later tasks only while
 *     the allowance lasts.
 *   - ONE readiness question (ready): is anything matching still queued,
 *     running or waiting to finalize?
 *
 * Priority: a number, LOWER is sooner. By convention it is the distance in
 * metres from the camera to the nearest point of the work, minus a bonus when
 * the work is in view. Engines re-score with reprioritize() when the camera
 * moves.
 *
 * This module is pure: no DOM, no three, no flags, no clock but the injected
 * one. It is node-testable (scripts/verify-world-scheduler.mjs). The pacing
 * LAW (how many milliseconds a frame may spend) is not here: the caller passes
 * the allowance to pump(). lib/fly/world/world-pump.js holds the shipped law.
 *
 * Worker protocol (one message each way per job):
 *   main -> worker   { id, kind, payload }                (transfer list optional)
 *   worker -> main   { id, ok: true, result } | { id, ok: false, error }
 * A worker must answer every message exactly once. It may answer a job it
 * does not know with ok:false.
 */

/** Why a job promise rejected without an error in the work itself. */
export class WorldJobDropped extends Error {
  constructor(key, reason) {
    super(`world job "${key}" ${reason}`);
    this.name = 'WorldJobDropped';
    this.key = key;
    /** 'cancelled' | 'evicted' | 'disposed' */
    this.reason = reason;
  }
}

/** True for the rejection of a cancelled, evicted or disposed job (not a failure). */
export function isDropped(err) {
  return err instanceof WorldJobDropped;
}

const defaultNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * @param {object} o
 * @param {() => { postMessage: Function, terminate?: Function, onmessage: any, onerror: any }} o.createWorker
 * @param {number} [o.workers=2]     pool size (workers are created on first use)
 * @param {number} [o.queueCap=64]   queued (not running) jobs kept
 * @param {() => number} [o.now]     millisecond clock
 */
export function createWorldScheduler({ createWorker, workers = 2, queueCap = 64, now = defaultNow } = {}) {
  if (typeof createWorker !== 'function') throw new Error('world-scheduler: createWorker is required');
  const poolSize = Math.max(1, workers | 0);
  const cap = Math.max(1, queueCap | 0);

  /** key -> job. A job is queued or running; it leaves the map when it settles. */
  const jobs = new Map();
  /** Worker slots: { worker, job|null }. */
  const pool = [];
  /** key -> task (main-thread work waiting for pump). */
  const tasks = new Map();
  let nextId = 1;
  let seq = 0;
  let disposed = false;

  const stats = {
    requested: 0, joined: 0, started: 0, done: 0, failed: 0, cancelled: 0, evicted: 0,
    tasksPosted: 0, tasksRun: 0, taskSlices: 0, pumps: 0,
    lastPumpMs: 0, maxPumpMs: 0, lastPumpBytes: 0, maxTaskMs: 0, overBudgetPumps: 0,
    workerErrors: 0,
  };

  function settle(job, ok, value) {
    if (jobs.get(job.key) === job) jobs.delete(job.key);
    job.state = 'settled';
    if (ok) job.resolve(value);
    else job.reject(value);
  }

  function queued() {
    const out = [];
    for (const j of jobs.values()) if (j.state === 'queued') out.push(j);
    return out;
  }

  /** Lowest priority number first; ties in request order. */
  function pickNext() {
    let best = null;
    for (const j of jobs.values()) {
      if (j.state !== 'queued') continue;
      if (!best || j.priority < best.priority || (j.priority === best.priority && j.seq < best.seq)) best = j;
    }
    return best;
  }

  function slotFor() {
    for (const s of pool) if (!s.job) return s;
    if (pool.length >= poolSize) return null;
    const slot = { worker: null, job: null };
    const w = createWorker();
    slot.worker = w;
    w.onmessage = (ev) => onMessage(slot, ev?.data ?? ev);
    w.onerror = (ev) => onWorkerError(slot, ev);
    pool.push(slot);
    return slot;
  }

  function onMessage(slot, msg) {
    const job = slot.job;
    if (!job || !msg || msg.id !== job.id) return; // a late answer for a job this slot no longer runs
    slot.job = null;
    if (job.dropped) {
      // Cancelled while running: the worker finished anyway. Its promise has already rejected.
    } else if (msg.ok) {
      stats.done++;
      settle(job, true, msg.result);
    } else {
      stats.failed++;
      settle(job, false, new Error(typeof msg.error === 'string' ? msg.error : `world job "${job.key}" failed`));
    }
    drain();
  }

  function onWorkerError(slot, ev) {
    stats.workerErrors++;
    const job = slot.job;
    slot.job = null;
    if (job && !job.dropped) {
      stats.failed++;
      settle(job, false, new Error(`world worker error: ${ev?.message ?? 'unknown'}`));
    }
    // Replace the worker: its state is unknown after an uncaught error.
    try {
      slot.worker.terminate?.();
    } catch {
      /* already gone */
    }
    const i = pool.indexOf(slot);
    if (i >= 0) pool.splice(i, 1);
    drain();
  }

  function drain() {
    if (disposed) return;
    for (;;) {
      const job = pickNext();
      if (!job) return;
      const slot = slotFor();
      if (!slot) return;
      job.state = 'running';
      slot.job = job;
      stats.started++;
      const payload = typeof job.payload === 'function' ? job.payload() : job.payload;
      const transfer = typeof job.transfer === 'function' ? job.transfer(payload) : job.transfer;
      try {
        if (transfer && transfer.length) slot.worker.postMessage({ id: job.id, kind: job.kind, payload }, transfer);
        else slot.worker.postMessage({ id: job.id, kind: job.kind, payload });
      } catch (e) {
        slot.job = null;
        stats.failed++;
        settle(job, false, e instanceof Error ? e : new Error(String(e)));
      }
    }
  }

  function evictWorst() {
    let worst = null;
    for (const j of jobs.values()) {
      if (j.state !== 'queued') continue;
      if (!worst || j.priority > worst.priority || (j.priority === worst.priority && j.seq > worst.seq)) worst = j;
    }
    return worst;
  }

  /**
   * Ask the pool for work. Returns a promise of the worker's result.
   *
   * @param {string} key      identity of the work ('city/14/4823/6160'). A key already
   *                          queued or running is joined: same promise, priority = min.
   * @param {string} kind     the worker's job kind
   * @param {any|(() => any)} payload   posted to the worker; a function is called at dispatch,
   *                          so a queued job does not hold its buffers
   * @param {object} [opts]
   * @param {number} [opts.priority=0]   lower is sooner
   * @param {Transferable[]|((payload:any)=>Transferable[])} [opts.transfer]
   * @param {any} [opts.meta]   anything cancelWhere / reprioritize / ready predicates want to read
   */
  function request(key, kind, payload, opts = {}) {
    if (disposed) return Promise.reject(new WorldJobDropped(key, 'disposed'));
    const priority = Number.isFinite(opts.priority) ? opts.priority : 0;
    const existing = jobs.get(key);
    if (existing) {
      stats.joined++;
      if (priority < existing.priority) existing.priority = priority;
      return existing.promise;
    }
    stats.requested++;
    const job = { key, kind, payload, transfer: opts.transfer, meta: opts.meta, priority, id: nextId++, seq: seq++, state: 'queued', dropped: false };
    job.promise = new Promise((resolve, reject) => {
      job.resolve = resolve;
      job.reject = reject;
    });
    jobs.set(key, job);
    if (queued().length > cap) {
      const worst = evictWorst();
      if (worst) {
        stats.evicted++;
        worst.dropped = true;
        settle(worst, false, new WorldJobDropped(worst.key, 'evicted'));
      }
    }
    drain();
    return job.promise;
  }

  function drop(job, reason) {
    if (job.state === 'settled') return;
    job.dropped = true;
    stats.cancelled++;
    // A running job keeps its worker slot until the worker answers; the answer is discarded.
    settle(job, false, new WorldJobDropped(job.key, reason));
  }

  /** Cancel one job (queued or running). True when a job was cancelled. */
  function cancel(key) {
    const job = jobs.get(key);
    if (!job) return false;
    drop(job, 'cancelled');
    return true;
  }

  /** Cancel every job for which pred(key, kind, meta) is true. Returns the count. */
  function cancelWhere(pred) {
    let n = 0;
    for (const job of [...jobs.values()]) {
      if (pred(job.key, job.kind, job.meta)) {
        drop(job, 'cancelled');
        n++;
      }
    }
    if (n) drain();
    return n;
  }

  /**
   * Re-score queued jobs and waiting tasks. score(key, kind, meta) returns the
   * new priority, or null / undefined to leave it, or false to cancel a job
   * (tasks are never cancelled here: their owner removes them).
   */
  function reprioritize(score) {
    for (const job of [...jobs.values()]) {
      if (job.state !== 'queued') continue;
      const p = score(job.key, job.kind, job.meta);
      if (p === false) drop(job, 'cancelled');
      else if (Number.isFinite(p)) job.priority = p;
    }
    for (const t of tasks.values()) {
      const p = score(t.key, t.kind, t.meta);
      if (Number.isFinite(p)) t.priority = p;
    }
    drain();
  }

  /**
   * Queue main-thread work for pump().
   *
   * @param {string} key   identity; posting an existing key replaces the waiting task
   * @param {object} t
   * @param {(budget: { msLeft: () => number, bytesLeft: () => number, spend: (bytes: number) => void }) => boolean|void} t.run
   *        Do work. Return false to be called again on a later pump (a sliced
   *        task); anything else means done. Report GPU upload bytes with
   *        budget.spend(n). A task should stop when msLeft() <= 0.
   * @param {number} [t.priority=0]  lower is sooner
   * @param {number} [t.estMs=0.5]   expected cost of one run() call
   * @param {number} [t.bytes=0]     expected upload bytes of one run() call
   * @param {string} [t.kind]
   * @param {any} [t.meta]
   */
  function post(key, t) {
    if (disposed) return;
    if (typeof t?.run !== 'function') throw new Error('world-scheduler: a task needs run()');
    stats.tasksPosted++;
    tasks.set(key, {
      key, run: t.run, kind: t.kind ?? 'task', meta: t.meta,
      priority: Number.isFinite(t.priority) ? t.priority : 0,
      estMs: Number.isFinite(t.estMs) ? Math.max(0, t.estMs) : 0.5,
      bytes: Number.isFinite(t.bytes) ? Math.max(0, t.bytes) : 0,
      seq: seq++,
    });
  }

  /** Remove a waiting task. True when one was removed. */
  function unpost(key) {
    return tasks.delete(key);
  }

  /** Remove every waiting task for which pred(key, kind, meta) is true. */
  function unpostWhere(pred) {
    let n = 0;
    for (const t of [...tasks.values()]) {
      if (pred(t.key, t.kind, t.meta)) {
        tasks.delete(t.key);
        n++;
      }
    }
    return n;
  }

  /**
   * Run main-thread tasks for one frame.
   *
   * @param {object} allowance
   * @param {number} allowance.ms      milliseconds this frame may spend (<= 0 runs nothing)
   * @param {number} [allowance.bytes=Infinity]  GPU upload bytes this frame may spend
   * @returns {{ ran: number, ms: number, bytes: number, waiting: number }}
   *
   * Law: tasks run lowest priority number first. The FIRST task always runs.
   * A later task runs only if its estMs fits the milliseconds left and its
   * bytes fit the bytes left. So a frame overruns by at most one task.
   */
  function pump({ ms = 0, bytes = Infinity } = {}) {
    stats.pumps++;
    const out = { ran: 0, ms: 0, bytes: 0, waiting: tasks.size };
    if (disposed || !(ms > 0) || tasks.size === 0) {
      stats.lastPumpMs = 0;
      stats.lastPumpBytes = 0;
      return out;
    }
    const t0 = now();
    let usedBytes = 0;
    const budget = {
      msLeft: () => ms - (now() - t0),
      bytesLeft: () => bytes - usedBytes,
      spend: (n) => {
        if (Number.isFinite(n) && n > 0) usedBytes += n;
      },
    };
    const order = [...tasks.values()].sort((a, b) => a.priority - b.priority || a.seq - b.seq);
    for (const t of order) {
      if (tasks.get(t.key) !== t) continue; // replaced or removed by an earlier task this pump
      if (out.ran > 0) {
        if (budget.msLeft() < t.estMs) break;
        if (budget.bytesLeft() < t.bytes) continue; // a smaller upload further down may still fit
      }
      const a = now();
      let again = false;
      try {
        again = t.run(budget) === false;
      } catch (e) {
        again = false;
        stats.failed++;
        if (typeof console !== 'undefined') console.error(`[world-scheduler] task "${t.key}" threw`, e);
      }
      const dt = now() - a;
      if (dt > stats.maxTaskMs) stats.maxTaskMs = dt;
      stats.taskSlices++;
      out.ran++;
      if (!again && tasks.get(t.key) === t) {
        tasks.delete(t.key);
        stats.tasksRun++;
      }
    }
    out.ms = now() - t0;
    out.bytes = usedBytes;
    out.waiting = tasks.size;
    stats.lastPumpMs = out.ms;
    stats.lastPumpBytes = usedBytes;
    if (out.ms > stats.maxPumpMs) stats.maxPumpMs = out.ms;
    if (out.ms > ms) stats.overBudgetPumps++;
    return out;
  }

  /**
   * Is nothing matching still queued, running or waiting to finalize?
   * pred(key, kind, meta) selects the work in question (default: all of it).
   */
  function ready(pred) {
    for (const j of jobs.values()) if (!pred || pred(j.key, j.kind, j.meta)) return false;
    for (const t of tasks.values()) if (!pred || pred(t.key, t.kind, t.meta)) return false;
    return true;
  }

  function counts() {
    let q = 0;
    let r = 0;
    for (const j of jobs.values()) {
      if (j.state === 'queued') q++;
      else if (j.state === 'running') r++;
    }
    return { queued: q, running: r, tasks: tasks.size, workers: pool.length };
  }

  function dispose() {
    if (disposed) return;
    for (const job of [...jobs.values()]) {
      job.dropped = true;
      settle(job, false, new WorldJobDropped(job.key, 'disposed'));
    }
    tasks.clear();
    for (const s of pool) {
      try {
        s.worker.terminate?.();
      } catch {
        /* already gone */
      }
    }
    pool.length = 0;
    disposed = true;
  }

  return {
    request, cancel, cancelWhere, reprioritize,
    post, unpost, unpostWhere, pump, ready,
    counts,
    stats: () => ({ ...stats, ...counts() }),
    has: (key) => jobs.has(key) || tasks.has(key),
    dispose,
  };
}
