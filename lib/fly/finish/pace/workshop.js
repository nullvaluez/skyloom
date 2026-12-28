/**
 * One door for whoever works beside the page.
 *
 * Forty places start workers, each with a life of its own and its own way to fail. Here a kind of work says once how a hand is opened, and asks:
 *
 *   workshop.kind('cloud map', { open: () => new Worker(new URL('./cloud-map.worker.js', import.meta.url), { type: 'module' }) });
 *   const map = await workshop.ask('cloud map', 'pack');
 *
 * There are never more than `most` hands of a kind; what waits is ordered by rank, the smallest first; a hand that has rested goes home and gives its
 * memory back, one of a kind with `once` after its first piece. A hand that dies, or says nothing for `patienceMs`, is replaced and its work given to
 * another, once; then the asker hears of it. A job that fails by itself is told at once and not tried again. `stats` counts them all in one place.
 * open() may return a worker of the browser, a thread or a process beside the page (desktop/ports.mjs): the jobs and this file stay the same.
 */
export class Workshop {
  constructor({ now = () => performance.now() } = {}) { this.now = now; this.kinds = new Map(); this.next = 1; this.stats = { hands: 0, opened: 0, asked: 0, done: 0, faults: 0, deaths: [], heap: 0 }; }

  kind(name, { open, most = 1, once = false, restMs = 20000, patienceMs = 60000 }) { if (!this.kinds.has(name)) this.kinds.set(name, { name, open, most, once, restMs, patienceMs, hands: new Set(), waiting: [] }); return this; }

  /** hand: buffers given away with the input; rank: the smaller the sooner; said(part): what the job tells on its way; signal: an AbortSignal, for whoever no longer wants it. */
  ask(name, job, input, { hand = [], rank = 0, said = null, signal = null } = {}) {
    const k = this.kinds.get(name); if (!k) return Promise.reject(new Error(`workshop: no ${name}`)); this.stats.asked++;
    return new Promise((resolve, reject) => { const t = { id: this.next++, job, input, hand, rank, said, resolve, reject, tries: 0 }; signal?.addEventListener('abort', () => { const i = k.waiting.indexOf(t); if (i >= 0) k.waiting.splice(i, 1); else t.dropped = true; reject(signal.reason ?? new Error('no longer wanted')); }, { once: true }); this._wait(k, t); this._go(k); });
  }
  _wait(k, t) { let i = k.waiting.length; while (i > 0 && k.waiting[i - 1].rank > t.rank) i--; k.waiting.splice(i, 0, t); }

  _go(k) {
    while (k.waiting.length) {
      let h = [...k.hands].find((q) => !q.task); if (!h) { if (k.hands.size >= k.most) return; h = this._open(k); if (!h) return; }
      const t = (h.task = k.waiting.shift()); clearTimeout(h.timer); h.timer = setTimeout(() => this._dead(k, h, `said nothing for ${Math.round(k.patienceMs / 1000)} s`), k.patienceMs);
      try { h.port.postMessage({ id: t.id, job: t.job, input: t.input }, t.tries ? [] : t.hand); } catch (error) { h.task = null; this._rest(k, h); this.stats.faults++; t.reject(error); } // it cannot be sent
    }
  }
  _open(k) {
    let port; try { port = k.open(); } catch (error) { for (const t of k.waiting.splice(0)) t.reject(error); return null; }
    const h = { port, task: null, timer: 0, heap: 0 }; k.hands.add(h); this.stats.hands++; this.stats.opened++;
    port.onmessage = ({ data }) => this._heard(k, h, data); port.onerror = (e) => { e?.preventDefault?.(); this._dead(k, h, e?.message || 'died'); }; port.onmessageerror = () => this._dead(k, h, 'an answer that cannot be read'); return h;
  }
  _heard(k, h, { id, part, done, fault, heap }) {
    const t = h.task; if (!t || t.id !== id) return; if (part !== undefined) { t.said?.(part); return; }
    clearTimeout(h.timer); h.task = null; this.stats.heap += (heap ?? h.heap) - h.heap; h.heap = heap ?? h.heap;
    if (fault !== undefined) { this.stats.faults++; if (!t.dropped) t.reject(new Error(fault)); } else { this.stats.done++; if (!t.dropped) t.resolve(done); }
    if (k.once) this._home(k, h); else this._rest(k, h); this._go(k);
  }
  _rest(k, h) { clearTimeout(h.timer); h.timer = setTimeout(() => { if (!h.task) this._home(k, h); }, k.restMs); }
  _home(k, h) { if (!k.hands.delete(h)) return; clearTimeout(h.timer); this.stats.hands--; this.stats.heap -= h.heap; h.port.onmessage = h.port.onerror = null; h.port.terminate(); }
  _dead(k, h, why) {
    if (!k.hands.has(h)) return; const t = h.task; h.task = null; this._home(k, h); this.stats.deaths.push({ kind: k.name, job: t?.job, why, at: this.now() }); if (this.stats.deaths.length > 50) this.stats.deaths.shift();
    if (t) { if (t.dropped) { /* nobody waits */ } else if (++t.tries > 1 || t.hand.length) t.reject(new Error(`${k.name}: ${why}`)); else { t.rank = -Infinity; this._wait(k, t); } } this._go(k); // what was given away cannot be given again
  }
  /** Everybody goes home; what waits is told. */
  close() { for (const k of this.kinds.values()) { for (const t of k.waiting.splice(0)) t.reject(new Error('the workshop is closed')); for (const h of [...k.hands]) { const t = h.task; this._home(k, h); t?.reject(new Error('the workshop is closed')); } } }
}
export const workshop = new Workshop();
