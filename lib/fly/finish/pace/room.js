import { frameRoom } from '../../harness-budget.js';

/**
 * Room for what can wait.
 *
 * Houses that settle on finer ground, chunks that are put together, pictures on their way to the card: each has an allowance
 * of its own in a picture, and where four of them had something to do at once it came late, over and over again. So all of them
 * also look at the clock of the picture itself: what is known to follow (the drawing, above all) is taken off its time, and
 * once that point is passed everybody gets on with a quarter of his allowance. Nothing stands still, and a light picture
 * takes as much as ever.
 */
const SHARE = 0.8; // of the time of a picture its script may take; the rest is for what runs between two of them
const TIGHT = 0.25;

export class Room {
  constructor() { this.on = true; this.after = 9; this.stats = { after: 9, tight: 0, pictures: 0 }; }

  /** Before anything of a picture. ms: its time; free: nobody sees a long one. */
  begin(ms, free) {
    const now = performance.now();
    Object.assign(frameRoom, { until: this.on && !free ? now + SHARE * ms - this.after : Infinity, tight: TIGHT, asked: 0, short: false });
  }

  /** After the last of it: how long did it go on after the last question? Up at once, down slowly. */
  end() {
    if (!frameRoom.asked) return;
    const ms = performance.now() - frameRoom.asked;
    this.after += (ms - this.after) * (ms > this.after ? 0.2 : 0.04);
    this.stats.after = this.after; this.stats.pictures++; if (frameRoom.short) this.stats.tight++;
    frameRoom.until = Infinity;
  }
}
