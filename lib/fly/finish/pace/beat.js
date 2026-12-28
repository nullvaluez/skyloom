import { steady } from './steady.js';

/**
 * Pictures on a beat.
 *
 * A picture used to go to the screen when its script happened to end. The world in it, though, had moved by the time from one refresh to the next. On a
 * screen of 240 refreshes a second a script of 12 ms and one of 17 stand five milliseconds apart in that beat, though both were "on time": every second
 * picture stood one refresh too early or too late against the world it showed, however short the scripts were (traces of the owner's card, 14 December:
 * the way to the screen gets longer with the script, correlation 0.84 to 0.93). That is a tremble in every turn.
 *
 * Here it is settled beforehand how many refreshes a picture may take, from how long the last ones took. The world is moved by exactly that much, the
 * picture is made in a task of its own, all but what is drawn on the canvas itself, and that comes at the start of the refresh that was settled. Where
 * the work does not fit into four refreshes it is five for a while, evenly, and not four and six by turns. A picture that is late all the same is late
 * once: the beat goes on from there, and nothing hurries after it.
 *
 * The price: two to four pictures a second fewer. Where pictures take longer than six refreshes for a second there is nothing to win, and the pump goes
 * on as before (FlyCanvas.jsx), until they are short again. So it does on screens whose refresh is no small step: there the refresh is the beat.
 */
const FAST_MS = 7.5, MOST_MS = 34; // the longest refresh this is meant for; no picture is given more time than this
const RATE = 0.15, OUTLIER_MS = 9, SPARE_MS = 0.7, CALM = 8; // how fast the usual time of a picture is learnt; a long one counts as so much longer at most; time before the refresh in which nothing may go wrong; so many pictures with room to spare before a picture gets a refresh less
const LONG_MS = 25, SHORT_MS = 21, TIRED = 40; // pictures usually longer than this, so many in a row: no beat; shorter than that, so many in a row: again
const SEEN = 3, SLOWER = 20; // a shorter step of the screen is believed when it has been seen so often; a longer one when so many finished pictures had to wait for it

export class Beat {
  /** post: asks for a task of its own, now: the clock of the refreshes. */
  constructor({ post, now = () => performance.now() } = {}) {
    this.now = now; this.make = null; this.wish = 1000 / 60; this.seen = -Infinity; this.step = Infinity; this.maybe = this.times = this.slow = this.done = this.turns = 0; this.tired = false;
    /** From the start of the refresh in which a picture was begun to its end, usually, ms. */
    this.usual = 12; this.n = 0; this.calm = 0; this.state = 'idle'; this.from = this.due = this.world = 0; this.last = [];
    /** True while a picture is made that goes to the canvas later. */
    this.holds = false;
    this.stats = { pictures: 0, late: 0, refreshes: 0, step: 0, usual: 0, n: 0 };
    const run = () => this._make(); let line = null; this.post = () => { if (post) { post(run); return; } if (!line) { line = new MessageChannel(); line.port1.onmessage = run; } line.port2.postMessage(0); };
  }

  /** Can it work here at all? */
  get able() { return steady.beat === true && this.step <= FAST_MS && !this.tired; }
  /** The time the picture that is being made is given, ms. */
  get ms() { return this.due - this.from; }

  /** A refresh, at its own time. free: nobody sees the pictures, so nothing waits. True: the beat has seen to it; false: the pump goes on as before. */
  tick(at, make, { wish = 1000 / 60, free = false } = {}) {
    this._screen(at - this.seen); this.seen = at;
    if (!this.able) { if (this.state === 'made') { this._show(); this.state = 'idle'; return true; } if (this.state !== 'asked') { this.state = 'idle'; return false; } return true; }
    this.make = make; this.wish = wish;
    if (this.state === 'asked') return true;
    if (this.state === 'made') { if (at + this.step * 0.4 < this.due) return true; if (at > this.due + this.step * 0.6) this.stats.late++; if (at > this.due + this.step * 1.4 && this.done < this.due - this.step * 0.3) { if (++this.slow > SLOWER) { this.step = Infinity; this.slow = 0; } } else this.slow = 0; this._show(); if (!this.able) { this.state = 'idle'; return false; } }
    if (this.state === 'idle') { this.world = at; this.n = 0; }
    this.n = free ? 1 : this._plan(); this.from = at; this.due = at + this.n * this.step; this.world += this.n * this.step; this.state = 'asked'; Object.assign(this.stats, { step: this.step, usual: this.usual, n: this.n }); this.stats.refreshes += this.n; this.post(); return true;
  }

  /** The screen's own step, from the refreshes themselves: the page sees two in a row only while it has nothing to do. */
  _screen(gap) {
    if (!(gap > 1.5)) return; if (gap > this.step * 0.9) { if (gap < this.step * 1.1) this.step += (gap - this.step) * 0.05; return; }
    if (Math.abs(gap - this.maybe) > 0.4) { this.maybe = gap; this.times = 0; } if (++this.times >= SEEN) { this.step = gap; this.times = 0; }
  }

  /** How long one took. */
  _took(ms) {
    if (ms > 500) return; this.usual += (Math.min(ms, this.usual + OUTLIER_MS) - this.usual) * RATE;
    if (this.tired ? this.usual < SHORT_MS : this.usual > LONG_MS) { if (++this.turns > TIRED) { this.tired = !this.tired; this.turns = 0; } } else this.turns = 0;
  }
  /** A picture of the pump, without a beat: only looked at. */
  plain(at, make) { const t = this.now(); make(at); this._took(this.now() - t); }

  /** How many refreshes the next picture gets. */
  _plan() {
    const least = Math.max(1, Math.round(this.wish / this.step)), most = Math.max(least, Math.floor(MOST_MS / this.step)), need = Math.min(most, Math.max(least, Math.ceil((this.usual + SPARE_MS) / this.step)));
    if (need > this.n || !this.n) { this.calm = 0; return need; } if (need === this.n) { this.calm = 0; return need; }
    if (++this.calm <= CALM) return this.n; this.calm = 0; return this.n - 1;
  }

  _make() {
    if (this.state !== 'asked') return;
    this.holds = this.able; try { this.make(this.from); } finally { this.holds = false; this.state = 'made'; this.done = this.now(); this._took(this.done - this.from); this.stats.pictures++; }
  }
  _show() { const all = this.last.splice(0); for (const draw of all) draw(); }

  /** What draws on the canvas itself, or reads it, has its turn when the picture is shown, in the order in which it asked. */
  canvas(draw) { if (this.holds) this.last.push(draw); else draw(); }
  /** For the clock of the frames: the time up to which the world is moved, or undefined. */
  time() { return this.holds ? this.world : undefined; }
  /** The page has been away, or the pump stops: a finished picture is shown, the next one starts anew. */
  stop() { if (this.state === 'made') this._show(); if (this.state !== 'asked') this.state = 'idle'; this.n = 0; }
}

export const beat = new Beat();
