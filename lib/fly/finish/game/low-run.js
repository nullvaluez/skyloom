import { placeAt } from '../screens/place.js';
import { bestLow, keepLow } from './saves.js';

/**
 * A low run counts by itself. Whoever stays under 200 feet above the land or the water, faster than 250 knots, reads
 * quietly how far that is by now and how low he was; once he has climbed out, one sentence says what it came to and
 * what his best here is. No points and no clock. Nothing is said to somebody who lands or takes off, nor of a run that
 * ended in the ground.
 */
export const LOW = Object.freeze({
  ft: 200, kt: 250,
  hopFt: 320, hopSec: 3, // over a bridge or a ridge it may go so high for so long, or slower
  clearFt: 300, // so high one has to have been since the wheels left the ground
  shownM: 700, // from here on the line stands
  toldM: 1852, // less is not worth a sentence
});

const feet = (ft) => Math.max(5, Math.round(ft / 5) * 5);

export function createLowRun() {
  let clear = false; // off the runway and up and away since
  let run = null; // { m, ft, kt, lat, lon, out, on }: metres flown low, lowest, fastest, where it was lowest, s since it was low
  const line = { words: '', alpha: 0 }; // for the flight view, beside the height, and how much of it shows
  return {
    line,
    /**
     * One frame. h: { ft, kt, lat, lon }, height above the ground as the flight view tells it; free: it is his own flight,
     * wheels in, no line and no autopilot. Returns the run that has just ended, or null.
     */
    step(dt, h, free, wheels) {
      if (wheels) clear = false;
      else if (h.ft > LOW.clearFt) clear = true;
      const low = free && clear && h.ft < LOW.ft && h.kt > LOW.kt;
      if (low && !run) run = { m: 0, ft: Infinity, kt: 0, lat: h.lat, lon: h.lon, out: 0, hop: 0 };
      let done = null;
      if (run && !free) run = null;
      else if (run) {
        const m = (h.kt / 1.943844) * dt;
        if (low) {
          run.m += run.hop + m; // what one hops over is flown too, once one is down again
          run.hop = run.out = 0;
          run.kt = Math.max(run.kt, h.kt);
          if (h.ft < run.ft) Object.assign(run, { ft: h.ft, lat: h.lat, lon: h.lon });
        } else {
          run.hop += m;
          run.out += dt;
          if (h.ft > LOW.hopFt || run.out > LOW.hopSec) {
            if (run.m >= LOW.toldM) done = run;
            run = null;
          }
        }
      }
      if (run) line.words = `${(run.m / 1852).toFixed(1)} nm low, lowest ${feet(run.ft)}`;
      line.alpha = Math.min(1, Math.max(0, line.alpha + (run && run.m > LOW.shownM ? dt : -dt) / 0.4));
      return done;
    },
    /** It ended in the ground, or somewhere else altogether. */
    forget() { run = null; },
  };
}

/** What it came to, for the sentence and the journal. */
export const lowWords = ({ m, ft }) => `${(m / 1852).toFixed(1)} nm below ${LOW.ft} feet, lowest ${feet(ft)}`;
/** Keeps a run where it is the longest of its place, and says what it came to. */
export function tellLow(run, aircraft, at) {
  const { key, name } = placeAt(run.lat, run.lon);
  const before = bestLow(key);
  const best = keepLow(key, { place: name, lat: run.lat, lon: run.lon, m: run.m, ft: run.ft, kt: run.kt, aircraft, at });
  return `${lowWords(run)}. ${best ? (before ? `Your best here, by ${((run.m - before.m) / 1852).toFixed(1)}` : 'It stands in your journal') : `Your best here is ${(before.m / 1852).toFixed(1)}`}`;
}
