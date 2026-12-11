/**
 * ONE WORLD (FLY_ONE_WORLD.md, "Pipeline"): the one world worker.
 *
 * Every worker of the world pool (lib/fly/world/world-scheduler.js) runs this
 * file. A job is `{ id, kind, payload }`; the handler for `kind` returns either
 * a plain result or `{ result, transfer }`. Each stream registers its handlers
 * in its OWN file under ./handlers/ and edits no other file here:
 *
 *   handlers/ground.js   'ground-*' kinds   (lib/fly/ground/)
 *   handlers/city.js     'city-*' kinds     (lib/fly/city/)
 *   handlers/forest.js   'forest-*' kinds   (lib/fly/forest/)
 *
 * A worker has no pins and reads no flag block: what is on travels in the
 * payload as `oneWorld: oneWorldRequest()` (lib/fly/one-world.js).
 */
import { handlers as ground } from './handlers/ground.js';
import { handlers as city } from './handlers/city.js';
import { handlers as forest } from './handlers/forest.js';

const HANDLERS = { ping: (payload) => ({ pong: payload ?? null }), ...ground, ...city, ...forest };

self.onmessage = async (ev) => {
  const { id, kind, payload } = ev.data ?? {};
  try {
    const handler = HANDLERS[kind];
    if (!handler) throw new Error(`world worker: unknown kind "${kind}"`);
    const out = await handler(payload);
    if (out && typeof out === 'object' && 'result' in out && Array.isArray(out.transfer)) {
      self.postMessage({ id, ok: true, result: out.result }, out.transfer);
    } else {
      self.postMessage({ id, ok: true, result: out });
    }
  } catch (e) {
    self.postMessage({ id, ok: false, error: String(e?.message ?? e) });
  }
};
