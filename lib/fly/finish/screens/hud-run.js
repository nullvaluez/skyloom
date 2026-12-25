import { AMBER, CONCRETE } from './hud-batch.js';

const SPLIT_SEC = 1.5;
const MEDAL = { ace: 'Ace', gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
/** 83420 -> 1:23.4; with `exact` 1:23.42. Minus and hours never happen. */
export function runClock(ms, exact = false) {
  const unit = exact ? 10 : 100;
  const n = Math.max(0, Math.floor(ms / unit));
  const per = 1000 / unit;
  const min = Math.floor(n / per / 60);
  const sec = Math.floor(n / per) % 60;
  return `${min}:${String(sec).padStart(2, '0')}.${String(n % per).padStart(exact ? 2 : 1, '0')}`;
}
/** The difference to a best: minus is faster. */
export const splitWords = (ms) => `${ms <= 0 ? '−' : '+'}${(Math.abs(ms) / 1000).toFixed(2)}`;
const fade = (age, long) => Math.min(1, age / 0.06, (long - age) / 0.3);

/**
 * A run on the flight view: the clock under the heading, one tick a ring below it, the split where the eye already is,
 * and an amber arrow toward the next ring while the picture does not hold it. `project(p)` gives { x, y, behind } or null.
 */
export function drawRun(h, v, run, now, project, scale = 1, seated = false) { // seated: beside the cabin's own head-up display, never on it
  if (run.state !== 'running' && run.state !== 'armed') return;
  const s = v.u * scale;
  const cx = v.cx + (seated ? 620 * s : 0);
  const n = run.ringCount;
  const half = Math.min(250, n * 9) * s;
  // One ink for all of it: clock, ticks and medal turn together or not at all.
  h.group('run', cx - Math.max(half, 130 * s), 92 * s, cx + Math.max(half, 130 * s), 200 * s);
  // Each figure keeps its place: the clock must not shiver.
  // The first minute and a landing know no clock: timeMs is null.
  const text = run.kind === 'low' && run.score != null ? String(Math.round(run.score)) : run.timeMs == null ? '' : runClock(run.timeMs);
  const wide = h.width(text.replace(/\d/g, '0'), 74 * s, 'run');
  if (text) h.text(text, cx - wide / 2, 154 * s, 74 * s, { font: 'run', edge: 2.4 });
  if (run.pace && run.state === 'running') h.text(MEDAL[run.pace], cx + wide / 2 + 20 * s, 153 * s, 32 * s);
  if (n) {
    const gap = (2 * half) / n;
    for (let i = 0; i < n; i++) {
      const flown = i < run.ringIndex;
      const mark = run.marks?.[i] ?? (flown ? 1 : 0); // 1 through it, 2 through the middle, 3 missed
      const next = i === run.ringIndex;
      const tall = next || mark === 2 ? 17 : mark === 1 ? 12 : 4;
      const x = cx - half + gap * (i + 0.5);
      h.line(x, 188 * s, x, (188 - tall) * s, 3.4 * s, { color: next ? AMBER : mark === 3 ? CONCRETE : undefined, alpha: mark === 3 ? 0.35 : flown || next ? 1 : 0.6, edge: 1.2 });
    }
    h.phrase(`${Math.min(run.ringIndex, n)} of ${n}`, cx + half + 14 * s, 188 * s, 26 * s, { edge: 1.8 });
  }
  // What to beat, while there is still time to read it.
  if (run.state === 'armed' && run.goal?.ms) h.phrase(`${run.goal.medal ? MEDAL[run.goal.medal] : 'Your best'} ${runClock(run.goal.ms)}`, cx, 226 * s, 30 * s, { align: 0 });
  const age = run.split ? (now - run.split.at) / 1000 : Infinity;
  const missed = run.missAt ? (now - run.missAt) / 1000 : Infinity;
  const y = seated ? 300 * s : v.cy - 205 * s;
  const down = run.touch ? (now - run.touch.at) / 1000 : Infinity; // what the wheels said (GAME, a landing)
  if (down < 2.6) {
    h.group('split', cx - 130 * s, y - 54 * s, cx + 130 * s, y + 40 * s);
    h.text(run.touch.value, cx, y, 66 * s, { font: 'run', align: 0, edge: 2.4, alpha: fade(down, 2.6) });
    h.phrase(run.touch.unit, cx, y + 34 * s, 26 * s, { align: 0, edge: 1.8, alpha: fade(down, 2.6) });
  } else if (missed < SPLIT_SEC && missed < age) {
    h.group('split', cx - 60 * s, y - 40 * s, cx + 60 * s, y + 8 * s);
    h.text('+2.0', cx, y, 48 * s, { font: 'run', align: 0, edge: 2.4, alpha: fade(missed, SPLIT_SEC) });
  } else if (age < SPLIT_SEC) {
    h.group('split', cx - 90 * s, y - 50 * s, cx + 90 * s, y + 8 * s);
    h.text(splitWords(run.split.ms), cx, y, 66 * s, { font: 'run', align: 0, edge: 2.4, alpha: fade(age, SPLIT_SEC), color: run.split.ms > 0 ? CONCRETE : undefined });
  }
  if (!run.next) return;
  const p = project(run.next);
  if (!p) return;
  // Outside the 16:9 middle a ring is no longer seen by an eye that looks ahead.
  const hx = Math.min(v.w / 2, (v.h * 8) / 9) * 0.86, hy = v.h * 0.4;
  let dx = p.x - v.cx, dy = p.y - v.cy;
  if (p.behind) { dx = -dx; dy = Math.abs(dy) + v.h; }
  if (!p.behind && Math.abs(dx) < v.w / 2 && Math.abs(dy) < v.h / 2) return;
  const t = Math.min(hx / Math.max(1, Math.abs(dx)), hy / Math.max(1, Math.abs(dy)));
  const x = v.cx + dx * t, yy = v.cy + dy * t;
  h.group('next', x - 26 * s, yy - 26 * s, x + 26 * s, yy + 26 * s, true);
  h.tri(x, yy, 26 * s, 26 * s, 0, Math.atan2(dy, dx), { color: AMBER, edge: 1.8 });
}
