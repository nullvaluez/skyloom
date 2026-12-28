import { frameRoom } from '../../harness-budget.js';

/**
 * What does not belong to this picture is done after it.
 *
 * A picture has 16.7 ms, and one that needs 17 comes a whole refresh later. Most of them need 13, a few 18: those in which a tile lands, forty
 * houses settle on finer ground and a page of a street is painted, all before anything is drawn. None of that is seen in the picture it holds up.
 * So the layers that bring land have their turn as soon as the picture has gone to the card, one after the other, each in a task of its own, and what
 * finds no time any more before the next picture is due comes first after that one. The work stays the same; the time that light pictures leave over
 * is lent to the heavy ones.
 *
 * In its old place, before the picture, everything is done behind the curtain, in the picture in which the floating origin moves (what a layer has
 * told its shaders must agree with it), and whoever has waited for three pictures: never more than a quarter of the layers in one picture, each with
 * the allowance of the pictures it missed. Where every picture is late the time until the next refresh counts, not the one that was wished for.
 */
const MARGIN_MS = 1.5, MOST = 3, GAP_MS = 50;

export class After {
  /** post: how a task is asked for that runs when the picture is done. */
  constructor(post) {
    this.on = true; this.list = []; this.next = 0; this.inside = true; this.until = Infinity; this.posted = false; this.origin = null; this.ax = this.az = this.at = NaN; this.gap = this.forced = 0; this.first = null; this.last = null;
    this.stats = { after: 0, before: 0, left: 0, worstMs: 0 };
    const run = () => this.run();
    if (post) this.post = () => post(run); else if (typeof MessageChannel !== 'undefined') { const line = new MessageChannel(); line.port1.onmessage = run; this.post = () => line.port2.postMessage(0); } else this.on = false;
  }

  /** A layer that will be asked in every picture. */
  entry(name) { const e = { name, run: null, state: null, dt: 0, due: false, waits: 0 }; this.list.push(e); return e; }
  drop(e) { const i = this.list.indexOf(e); if (i >= 0) this.list.splice(i, 1); this.next = 0; }

  /** Before anything of a picture. at: when it began, on the clock of performance.now(); ms: the time wished for one; origin: the floating origin, which may move in this very picture; settled: that time is the one it has (beat.js). */
  begin(at, ms, covered, origin, settled = false) {
    const gap = at - this.at; this.at = at; this.forced = 0;
    if (gap > 0) this.gap += (Math.min(gap, GAP_MS) - this.gap) * 0.2;
    this.until = at + (settled ? ms : Math.max(ms, this.gap)) - MARGIN_MS; this.origin = origin; this.inside = covered || !this.on;
  }

  /** The turn of a layer in a picture: now, or after it. */
  turn(e, run, state, dt) {
    e.dt += dt;
    const { origin } = this, moved = origin !== null && origin !== undefined && (origin.x !== this.ax || origin.z !== this.az);
    const forced = !this.inside && !moved && e.waits >= MOST && this.forced < Math.ceil(this.list.length / (MOST + 1));
    if (this.inside || moved || forced) {
      const all = e.dt, turns = forced ? e.waits + 1 : 1; e.dt = 0; e.due = false; e.waits = 0; this.stats.before++;
      if (forced) this.forced++;
      frameRoom.turns = turns; try { run(state, all); } finally { frameRoom.turns = 1; }
      return;
    }
    e.run = run; e.state = state; e.due = true; e.waits++;
  }

  /** After the last of a picture. */
  end() {
    if (this.origin) { this.ax = this.origin.x; this.az = this.origin.z; }
    if (!this.posted && !this.inside && (this.first || this.last || this.list.some((e) => e.due))) { this.posted = true; this.step = this.first ? -1 : 0; this.post(); }
  }

  /** One task: `first`, then the layers in turns, then `last`; the next one waits until the browser has looked whether a picture is due. */
  run() {
    this.posted = false;
    const t0 = performance.now(), n = this.list.length;
    if (this.step === -1) { this.step = 0; this.first(); this.again(); return; }
    let i = 0; while (i < n && !this.list[(this.next + i) % n].due) i++;
    if (i === n) { if (this.step === 0) { this.step = 1; this.last?.(); } return; }
    if (t0 >= this.until) { this.stats.left++; return; } // whoever is left is the first after the next picture
    const e = this.list[(this.next + i) % n], all = e.dt, turns = Math.max(1, e.waits); this.next = (this.next + i + 1) % n; e.dt = 0; e.due = false; e.waits = 0;
    Object.assign(frameRoom, { until: this.until, asked: 0, short: false, turns });
    try { e.run(e.state, all); } finally { frameRoom.until = Infinity; frameRoom.turns = 1; this.stats.after++; this.stats.worstMs = Math.max(this.stats.worstMs, performance.now() - t0); this.again(); }
  }
  again() { if (!this.posted) { this.posted = true; this.post(); } }
}
