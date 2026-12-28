import { beat } from './beat.js';

/**
 * Time as the screen counts it.
 *
 * Pictures come out evenly, one a refresh or one every second refresh. three's
 * clock reads the time when a frame's first callback runs, and that is once a
 * tenth of a millisecond after the refresh and once four, whatever ran before
 * it. The world then moves too far in one picture and not far enough in the
 * next, which the eye sees as a tremble in every turn. So a frame takes the
 * time from refresh to refresh, or up to the refresh in which it will be shown,
 * where that is settled beforehand (beat.js).
 */
export function installFrameClock(clock, refresh = () => beat.time() ?? globalThis.document?.timeline?.currentTime) {
  const own = clock.getDelta;
  let last = null;
  clock.getDelta = function () {
    const before = this.elapsedTime, real = own.call(this), at = refresh() ?? null, span = last === null || at === null ? NaN : (at - last) / 1000;
    last = at;
    // Two frames in one refresh, a page that comes back from the background: the clock itself knows better.
    if (!(span > 0.002) || Math.abs(span - real) > 0.05) return real;
    this.elapsedTime = before + span;
    return span;
  };
}
