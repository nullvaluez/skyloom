import { transfer } from 'comlink';
import { CONTACT_REVISION } from './contact-offsets.js';
import { ultraLive } from './ultra-cpu.js';

const LIMIT = 8 * 1024 * 1024;
const entries = new WeakMap();
function current(entry, chunk) {
  const index = chunk.mesh?.geometry?.index;
  return !!index && entry.runs === chunk.drapeRuns && entry.geometry === chunk.mesh.geometry &&
    index === entry.index && entry.array === index.array && entry.version === index.version && entry.count === index.count;
}

// No deferred ray tests. Missing, stale or incomplete data means an exact
// scan on this same simulation tick. Positions are always read live.
export function preparedOffsets(chunk, run) {
  const e = entries.get(chunk);
  const id = run.column;
  if (!ultraLive || !e?.starts || !current(e, chunk) || e.runs[id] !== run ||
      run.start !== e.ranges[id * 2] || run.end !== e.ranges[id * 2 + 1]) return null;
  e.stats.hits++;
  return e.offsets.subarray(e.starts[id], e.starts[id + 1]);
}

// One optional request per engine, issued only on demand, during idle time
// and on an idle building worker. Give first-use streaming absolute priority.
export function createContactPreparation(engine) {
  let busy = null, job = 0;
  const stats = { requests: 0, queued: 0, deferred: 0, started: 0, built: 0, hits: 0, stale: 0, failures: 0,
    bytes: 0, peakBytes: 0, copied: 0, idleMs: 0, workerMs: 0, roundTripMs: 0 };
  const release = chunk => {
    const entry = entries.get(chunk);
    if (entry) {
      stats.bytes -= entry.bytes || 0;
      entries.delete(chunk);
    }
  };
  async function prepare(chunk, entry) {
    try {
      stats.idleMs += performance.now() - entry.queuedAt;
      if (!ultraLive || engine._disposed || entries.get(chunk) !== entry || !current(entry, chunk)) {
        if (entries.get(chunk) === entry) release(chunk);
        return;
      }
      const slot = engine._pool?.find(s => !s.n && !s.checking);
      if (!slot || engine.queue.length || engine.building || typeof slot.api.contactOffsets !== 'function') {
        stats.deferred++;
        release(chunk);
        return;
      }
      const t = performance.now(), ranges = new Uint32Array(entry.runs.length * 2);
      for (let i = 0; i < entry.runs.length; i++) {
        const run = entry.runs[i];
        ranges[2 * i] = run.start;
        ranges[2 * i + 1] = run.end;
      }
      // Keep a small range snapshot to detect in-place run edits. Transfer
      // only a private copy of the index. Never detach the renderer's array.
      const index = entry.array.slice(0, entry.count);
      stats.copied += index.byteLength + ranges.byteLength;
      const request = { revision: CONTACT_REVISION, job: ++job, index, ranges };
      stats.started++;
      // Worker replacement can strand a pending Comlink promise. Release
      // the job and its geometry even if the old endpoint never replies.
      let timer, reply;
      try {
        reply = await Promise.race([
          slot.api.contactOffsets(transfer(request, [index.buffer])),
          new Promise(resolve => { timer = setTimeout(() => resolve(null), 3000); }),
        ]);
      } finally {
        clearTimeout(timer);
      }
      stats.roundTripMs += performance.now() - t;
      if (engine._disposed || entries.get(chunk) !== entry || !current(entry, chunk)) { stats.stale++; return; }
      if (reply?.job !== request.job || reply.revision !== CONTACT_REVISION ||
          !(reply.starts instanceof Uint32Array) || !(reply.offsets instanceof Uint32Array) ||
          reply.starts.length !== entry.runs.length + 1 || reply.starts[0] !== 0 ||
          reply.starts[entry.runs.length] !== reply.offsets.length || reply.offsets.length > entry.count / 3) {
        stats.failures++;
        return;
      }
      entry.bytes = ranges.byteLength + reply.starts.byteLength + reply.offsets.byteLength;
      stats.bytes += entry.bytes;
      stats.peakBytes = Math.max(stats.peakBytes, stats.bytes);
      stats.workerMs += reply.workerMs || 0;
      stats.built++;
      Object.assign(entry, { ranges, starts: reply.starts, offsets: reply.offsets });
    } catch {
      // Older workers can lack this optional method. Leave this entry
      // unprepared until eviction rather than retrying it on every query.
      stats.failures++;
    } finally {
      if (busy === entry) busy = null;
    }
  }
  function request(chunk) {
    if (!ultraLive || engine._disposed) return;
    stats.requests++;
    if (busy) return;
    const prior = entries.get(chunk);
    if (prior && current(prior, chunk)) return;
    if (prior) release(chunk);
    const geometry = chunk.mesh?.geometry, index = geometry?.index, runs = chunk.drapeRuns;
    if (!index || !runs?.length || index.count < 12288 || index.count > 3000000 || runs.length > 65536 ||
        stats.bytes + 4 * (index.count / 3 + 3 * runs.length + 1) > LIMIT) return;
    stats.queued++;
    const entry = { geometry, index, version: index.version, array: index.array, count: index.count, runs, stats, queuedAt: performance.now() };
    busy = entry;
    entries.set(chunk, entry);
    const launch = () => prepare(chunk, entry);
    if (globalThis.requestIdleCallback) globalThis.requestIdleCallback(launch, { timeout: 750 });
    else setTimeout(launch, 0);
  }
  return { request, release, stats };
}
