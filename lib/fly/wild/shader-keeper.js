import { isMobileGraphicsClass } from '../device-class.js';
import { WILD_COVER_ON } from '../wild-earth.js';

/**
 * WILD_COVER: the slow programs, kept for the next visit.
 *
 * Chrome stores a linked program on disk when the link is resolved inside an
 * ordinary GL command. A program watched through KHR_parallel_shader_compile
 * is usually resolved outside one, and then only the memory of this visit has
 * it (gpu/ipc/service/command_buffer_stub.cc: the queries run in MakeCurrent,
 * before the disk scope opens). The ground program takes 20 seconds, so a
 * returning player waited 20 seconds again.
 *
 * So a program that is still linking after a few seconds is linked a second
 * time by a worker that does not use the extension. Both run on the driver's
 * own threads. Long after the page's copy has finished, the worker asks for
 * its result, which is ready, and Chrome writes it down. A program that comes
 * from the disk is ready at once and never gets here.
 *
 * Writing one down holds up the whole GPU process for about 0.3 s, however long
 * one waits first. So it is only done unseen: with the tab hidden, behind the
 * pause menu, or behind the curtain of a jump, the slowest program first.
 */
export const KEEPER = { slowMs: 2500, most: 10, lookMs: 250, cores: 6, wait: 2.2, settleMs: 6000, gapMs: 2500, perCurtain: 2 };
export const shaderKeeper = { sent: 0, kept: 0, failed: 0, worstMs: 0, names: [] };

/** `unseen()` answers 'hidden', 'paused', 'curtain', or null while the player is looking at the world. */
export function startShaderKeeper(gl, unseen) {
  const context = gl.getContext();
  if (!WILD_COVER_ON || isMobileGraphicsClass() || !navigator.userAgentData || typeof OffscreenCanvas === 'undefined' ||
      !((navigator.hardwareConcurrency ?? 0) >= KEEPER.cores) || !gl.extensions.has('KHR_parallel_shader_compile')) return () => {};
  if (globalThis.window) (window.__flyStats ??= {}).shaderKeeper = shaderKeeper;
  // The names three has enabled so far: they can change how a shader is read, so the worker enables the same.
  const extensions = context.getSupportedExtensions().filter((name) => name !== 'KHR_parallel_shader_compile' && gl.extensions.has(name));
  const seen = new WeakMap(), waiting = []; let worker = null, next = 0, asking = false, timer = 0, where = null, asked = 0, last = 0;

  const send = (program, since) => {
    const vertex = context.getShaderSource(program.vertexShader), fragment = context.getShaderSource(program.fragmentShader);
    if (!vertex || !fragment) return null;
    if (!worker) {
      worker = new Worker(new URL('./shader-keeper.worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => { asking = false; shaderKeeper[data.ok ? 'kept' : 'failed']++; shaderKeeper.worstMs = Math.max(shaderKeeper.worstMs, Math.round(data.ms)); };
    }
    const job = { id: next++, program, since, sent: performance.now(), ready: 0 };
    worker.postMessage({ id: job.id, vertex, fragment, extensions });
    shaderKeeper.sent++; shaderKeeper.names.push(program.name || program.type);
    return job;
  };

  const look = () => {
    const now = performance.now(); let busy = false;
    if (!context.isContextLost()) for (const program of gl.info.programs) {
      let r = seen.get(program); if (!r) seen.set(program, r = { since: now, ready: false, job: null });
      if (r.ready) continue;
      if (program.isReady()) { r.ready = true; if (r.job) r.job.ready = now; continue; }
      busy = true;
      if (!r.job && now - r.since > KEEPER.slowMs && shaderKeeper.sent < KEEPER.most) { r.job = send(program, r.since); if (r.job) waiting.push(r.job); }
    }
    // A program three gave up (a lost context, a disposed material) never gets ready, and its job would hold the worker open.
    for (let i = waiting.length - 1; i >= 0; i--) if (!waiting[i].ready && !gl.info.programs.includes(waiting[i].program)) waiting.splice(i, 1);
    const place = unseen(); if (place !== where) { where = place; asked = 0; last = now; }
    const free = where === 'hidden' || (where === 'paused' && now - last > KEEPER.gapMs) || (where === 'curtain' && asked < KEEPER.perCurtain);
    // Asked for one at a time, once nothing else is linking and the worker has had twice as long as the page needed:
    // asking early would hold it all up until the link is done.
    const took = (j) => j.ready - j.since;
    const job = busy || asking || !free ? null
      : waiting.filter((j) => j.ready && now > j.sent + KEEPER.wait * took(j) + KEEPER.settleMs).sort((a, b) => took(b) - took(a))[0];
    if (job) { asking = true; asked++; last = now; waiting.splice(waiting.indexOf(job), 1); worker.postMessage({ collect: job.id }); }
    else if (worker && !busy && !asking && !waiting.length) { worker.terminate(); worker = null; }
  };
  timer = setInterval(look, KEEPER.lookMs);
  return () => { clearInterval(timer); worker?.terminate(); };
}
