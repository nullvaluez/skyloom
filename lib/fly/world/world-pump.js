/**
 * ONE WORLD (FLY_ONE_WORLD.md, "Pipeline"): the app's one world scheduler and
 * its per-frame pump.
 *
 * worldScheduler() is the page's singleton (lib/fly/world/world-scheduler.js
 * over lib/fly/world/world.worker.js). pumpWorld() runs once per frame from
 * components/fly/world/WorldPump.jsx and is the ONLY caller of pump().
 *
 * The allowance law. Milliseconds and upload bytes per frame come from the
 * preset row (lib/fly/world/preset.js) and are scaled by budgetK()
 * (lib/fly/harness-budget.js): the shipped stream pace (lower while frames run
 * late, higher under the loading curtain) times the harness allowance. Under
 * the loading curtain the larger curtain allowance applies. No other pacing
 * layer may sit between a ONE WORLD stream and the frame.
 */
import { createWorldScheduler } from './world-scheduler.js';
import { worldPreset } from './preset.js';
import { budgetK } from '../harness-budget.js';

let _scheduler = null;

function poolSize(max) {
  const cores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
  return Math.max(2, Math.min(max, cores - 2));
}

/** The page's world scheduler, created on first use. Null where ONE WORLD does not run or there is no Worker. */
export function worldScheduler() {
  if (_scheduler) return _scheduler;
  const preset = worldPreset();
  if (!preset || typeof Worker === 'undefined') return null;
  _scheduler = createWorldScheduler({
    createWorker: () => new Worker(new URL('./world.worker.js', import.meta.url), { type: 'module' }),
    workers: poolSize(preset.pipeline.workersMax),
    queueCap: preset.pipeline.queueCap,
  });
  if (typeof window !== 'undefined') {
    try {
      Object.defineProperty((window.__flyStats ??= {}), 'world', { configurable: true, enumerable: true, get: () => _scheduler?.stats() ?? null });
    } catch {
      /* diagnostics only */
    }
  }
  return _scheduler;
}

/**
 * One frame of main-thread world work. `curtain` is true while the loading
 * curtain covers the frame (boot and warp holds).
 */
export function pumpWorld({ curtain = false } = {}) {
  const s = _scheduler;
  if (!s) return null;
  const preset = worldPreset();
  if (!preset) return null;
  const k = budgetK();
  const ms = (curtain ? preset.pipeline.curtainPumpMs : preset.pipeline.pumpMs) * k;
  return s.pump({ ms, bytes: preset.pipeline.uploadBytes * k });
}

/** Is nothing matching still queued, running or waiting? True when there is no scheduler. */
export function worldReady(pred) {
  return _scheduler ? _scheduler.ready(pred) : true;
}

/** Tear the pool down (page teardown, hot reload). */
export function disposeWorldScheduler() {
  _scheduler?.dispose();
  _scheduler = null;
}
