/**
 * The hand's side of the workshop (workshop.js): serve({ name: job }) in a worker of the browser, and with a port of its own in a thread or a process
 * beside the page (desktop/hand.mjs). A job is a function of plain values and of what it is handed:
 *
 *   async (input, { fetch, store, say }) => result            store: { match(url), put(url, answer) } as the Cache API has them; say(part): on the way
 *   ... => given(result, [buffers])                           these are handed over, not copied, where the port can
 *
 * What comes in: { id, job, input }. What goes out: { id, done, ms, heap } or { id, fault, ms, heap }, and { id, part } before that.
 */
const HAND = Symbol('hand');
export const given = (result, buffers) => ({ [HAND]: buffers, result });

/** Answers by address, for a place without the Cache API: the newest `most` of them. */
export function shelf(most = 200) { const kept = new Map(); return { async match(url) { return kept.get(String(url))?.clone(); }, async put(url, answer) { kept.delete(String(url)); kept.set(String(url), answer); if (kept.size > most) kept.delete(kept.keys().next().value); } }; }
const cache = (name) => { let open = null; const at = () => (open ??= caches.open(name)); return { match: async (url) => (await at()).match(url), put: async (url, answer) => (await at()).put(url, answer) }; };
const browser = () => ({ send: (m, hand) => globalThis.postMessage(m, hand), hear: (f) => { globalThis.onmessage = ({ data }) => f(data); } });
const heapNow = () => globalThis.process?.memoryUsage?.().heapUsed ?? globalThis.performance?.memory?.usedJSHeapSize;

export function serve(jobs, { port = browser(), fetch = (...a) => globalThis.fetch(...a), store = typeof caches === 'undefined' ? shelf() : cache('skyloom-workshop-v1') } = {}) {
  port.hear(async ({ id, job, input }) => {
    const from = performance.now(), end = (m, hand) => port.send({ id, ms: performance.now() - from, heap: heapNow(), ...m }, hand);
    try {
      if (!Object.hasOwn(jobs, job)) throw new Error(`nobody here knows ${job}`);
      const out = await jobs[job](input, { fetch, store, say: (part) => port.send({ id, part }) }); if (out?.[HAND]) end({ done: out.result }, out[HAND]); else end({ done: out });
    } catch (error) { end({ fault: String(error?.message ?? error) }); }
  });
}
