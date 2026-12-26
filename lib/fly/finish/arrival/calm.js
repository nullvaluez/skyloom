/** Has the game settled? So many pictures in a row without a hang, none of them longer than twice the middle one of those before it. */
export class Calm {
  constructor(row = 3) { this.row = row; this.gaps = []; this.last = null; this.good = 0; }
  /** Another picture stands, at so many milliseconds. True from the one on after which nothing more is to be waited for. */
  picture(ms) {
    if (this.last === null) { this.last = ms; return false; }
    const gap = ms - this.last, middle = [...this.gaps].sort((a, b) => a - b)[this.gaps.length >> 1] ?? 34; this.last = ms;
    this.good = gap <= Math.max(2 * middle, 34) ? this.good + 1 : 0; this.gaps.push(gap); if (this.gaps.length > 24) this.gaps.shift();
    return this.good >= this.row && this.gaps.length > this.row;
  }
}
