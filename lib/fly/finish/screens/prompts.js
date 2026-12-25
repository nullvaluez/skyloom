import { inputDevice } from './focus-stack.js';

/**
 * runtime.prompts: the only way to put a sentence on the flight view. One at a time, the highest priority
 * first; push again under the same id to change it.
 */
export function createPrompts() {
  const list = new Map();
  let shown = null;
  let alpha = 0;
  return {
    /** key and pad: what to press on the keyboard and on a gamepad; the one last touched is shown. lead: what stands before the key. */
    push({ id, key = '', pad = key, text, lead = '', priority = 0, ttlMs = 6000 }) {
      list.set(id, { id, get key() { return inputDevice() === 'pad' ? pad : key; }, text, lead, priority, until: performance.now() + ttlMs });
    },
    drop(id) { list.delete(id); },
    /** Advance and return { prompt, alpha } or null. A new sentence waits until the old one has faded; those below `least` wait too, and all while `hold` (something else stands there): then alpha is 0. */
    step(now, dt, least = 0, hold = false) {
      let best = null;
      for (const p of list.values()) {
        if (p.until < now) list.delete(p.id);
        else if (p.priority >= least && (!best || p.priority > best.priority)) best = p;
      }
      const same = best && shown && best.id === shown.id;
      if (same) shown = best;
      alpha = Math.min(1, Math.max(0, alpha + (same && !hold ? dt : -dt) / 0.18));
      if (alpha === 0) shown = best;
      return shown ? { prompt: shown, alpha } : null;
    },
  };
}
