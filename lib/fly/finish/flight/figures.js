import { MPS_TO_KT, M_TO_FT } from '../../coords.js';

const thousands = (n) => Math.round(n).toLocaleString('en-US');
const WHEELS = [25, 20]; // s before a touchdown and after a lift-off in which being low is no feat

/**
 * What a pilot tells of a flight afterwards: at most three figures, the best one last.
 * sights: the flight in steps of `step` s (reel.js), marks: what happened in it (recording.js).
 * Returns [{ id, before, value, after, label }]: a word, a number and a word on one line, and what they are under it.
 */
export function figuresOf(sights, marks, step) {
  const down = marks.findLast((e) => e.type === 'touchdown');
  const run = marks.findLast((e) => e.type === 'run-finish' && e.medal);
  const wire = marks.findLast((e) => e.type === 'trap');
  const byWheels = (t) => marks.some((e) => (['touchdown', 'trap'].includes(e.type) && t > e.t - WHEELS[0] && t < e.t + 8) || (['liftoff', 'shot'].includes(e.type) && t > e.t - 3 && t < e.t + WHEELS[1]));
  const flown = sights.filter((a) => !a.ground);
  const found = [];
  const say = (worth, id, value, label, { before = '', after = '' } = {}) => found.push({ worth, id, before, value, after, label });
  if (!flown.length) return found;

  if (wire?.wire) say(11, 'wire', String(wire.wire), 'of four, on a moving deck', { before: 'Wire' });
  else if (down?.sink != null) say(10, 'touchdown', thousands(5 * Math.round((down.sink * 60 * M_TO_FT) / 5)), 'at touchdown', { after: 'ft a minute' });
  if (run?.time) say(9, 'run', run.time, `${run.name}, ${run.medal}`);

  const least = (list, of) => list.reduce((a, b) => (of(b) < of(a) ? b : a));
  const fast = flown.filter((a) => a.tas > 40 && !byWheels(a.t));
  if (fast.length) {
    const low = least(fast, (a) => a.agl);
    if (low.agl < 120) say(low.agl < 15 ? 8 : low.agl < 40 ? 7 : 4, 'low', thousands(Math.max(1, low.agl * M_TO_FT)), low.water ? 'above the water' : 'above the ground', { after: 'ft' });
    const near = least(fast, (a) => a.near);
    if (near.near < 45 && near.near < 0.7 * near.agl) say(near.near < 18 ? 8.5 : 5, 'near', thousands(Math.max(1, near.near * M_TO_FT)), 'from the wall', { after: 'ft' });
  }

  // A pull counts from the second it is held.
  const second = Math.max(1, Math.round(1 / step));
  let pull = { n: 0, i: 0 };
  sights.forEach((_, i) => {
    if (i + second > sights.length) return;
    const n = sights.slice(i, i + second).reduce((sum, a) => sum + (a.ground ? 0 : a.n), 0) / second;
    if (n > pull.n) pull = { n, i };
  });
  if (pull.n >= 4) {
    let from = pull.i;
    let to = pull.i + second;
    while (from > 0 && sights[from - 1].n > 0.8 * pull.n) from--;
    while (to < sights.length && sights[to].n > 0.8 * pull.n) to++;
    const sec = Math.round((to - from) * step);
    say(pull.n >= 7.5 ? 7.5 : pull.n >= 5 ? 6 : 3, 'pull', pull.n.toFixed(1), sec > 1 ? `held for ${sec} seconds` : 'at the hardest', { after: 'g' });
  }

  const quick = least(flown, (a) => -a.tas);
  if (quick.mach >= 1) say(6.5, 'speed', quick.mach.toFixed(2), 'at the fastest', { before: 'Mach' });
  else say(4.5, 'speed', thousands(quick.tas * MPS_TO_KT), 'at the fastest', { after: 'knots' });
  const top = least(flown, (a) => -a.y);
  say(top.y >= 9000 ? 5 : 1, 'high', thousands(100 * Math.round((top.y * M_TO_FT) / 100)), 'at the highest', { after: 'ft' });
  return found.sort((a, b) => b.worth - a.worth).slice(0, 3).reverse().map(({ worth, ...rest }) => rest);
}
