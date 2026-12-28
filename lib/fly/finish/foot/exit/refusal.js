import { ASPHALT, PAINT, RESCUE } from '../../screens/hud-batch.js';
import { inputDevice } from '../../screens/focus-stack.js';
import { clamp } from '../calc.js';

/**
 * J, and it does not go: answered at once and where one looks, over the aircraft and not in the small print below it. A red lamp as at the door of a transport, why, and larger what to do now; the
 * whole of it rattles once like a locked handle, a line shows for how long J is meant, two tones warn, and the picture jerks as at a hard gust (flight/camera/shake.js). foot.refuses: the door
 * (door.js) says with it what it knows itself, the way out (exit.js) what its rules say.
 */
const AT = 0.28, ROWS = { why: 42, cure: 66, down: 86 }; // of the picture's height; size of the letters and from row to row, of 1080 lines
const RATTLES = { far: 20, hz: 11, dies: 8.5 };
const CAP = [...PAINT]; // the letter on its dark key does not follow the light behind it

/** Two tones, high and lower, over two dull blows of a lock that holds: made on the spot, for whoever presses J before there is any file. */
const TONES = [[0, 150, 0.55, 0.10, 'sine', 0.45], [0.12, 128, 0.40, 0.10, 'sine', 0.45], [0.02, 1175, 0.085, 0.13, 'triangle', 1], [0.19, 880, 0.085, 0.17, 'triangle', 1]]; // s, Hz, loud, s it lasts, how, what it falls to
function warns({ audio }) {
  const { ctx } = audio ?? {}, out = audio?.effects ?? audio?.outside ?? ctx?.destination; if (ctx?.state !== 'running' || !out) return;
  for (const [at, hz, loud, sec, type, falls] of TONES) { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.type = type; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(hz * falls, t + sec); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.006); g.gain.setValueAtTime(loud, t + (falls < 1 ? 0.006 : 0.7 * sec)); g.gain.exponentialRampToValueAtTime(1e-3, t + sec); o.connect(g); g.connect(out); o.onended = () => g.disconnect(); o.start(t); o.stop(t + sec + 0.01); }
}

export function createRefusal(runtime) {
  const R = { told: null, since: 0, sec: 0, times: 0, tell, drop, draw };
  /** why, cure: two short lines (rules.js); key: what to press for it, '' where nothing helps but to wait; sec: how long that is meant. */
  function tell({ why, cure, key = 'J' }, sec) { R.told = { why, cure, key }; R.since = 0; R.sec = sec; R.times++; runtime.finishFlight?.event?.({ type: 'bump', force: 1.7, up: -1 }); try { warns(runtime); } catch { /* without a sound it is still seen */ } }
  /** He has pressed it again, or it has become possible. */
  function drop() { if (R.told) R.sec = Math.min(R.sec, R.since); }
  /** Once a picture, with the pen of the readings (screens/hud-batch.js). */
  function draw(h, v, { scale = 1, dt }) {
    if (!R.told) return; R.since += dt; const { why, cure, key: press } = R.told, left = R.sec - R.since, alpha = clamp(R.since / 0.05, 0, 1) * clamp(1 + left / 0.25, 0, 1); if (left < -0.25) { R.told = null; return; }
    const s = v.u * scale, x = v.cx + RATTLES.far * s * Math.exp(-RATTLES.dies * R.since) * Math.sin(2 * Math.PI * RATTLES.hz * R.since), y = v.h * AT, low = y + ROWS.down * s, key = press === 'J' && inputDevice() === 'pad' ? 'B' : press;
    const lamp = 66 * s, wide = lamp + h.width(why, ROWS.why * s), cap = key ? Math.max(80 * s, h.width(key, 50 * s) + 42 * s) : 0, gap = key ? 26 * s : 0, all = cap + gap + h.width(cure, ROWS.cure * s), half = Math.max(wide, all) / 2; let at = x - wide / 2;
    h.alpha = alpha; h.group('refusal', v.cx - half - 24 * s, y - 58 * s, v.cx + half + 24 * s, low + 52 * s);
    const glows = 0.85 + 0.15 * Math.cos(9 * R.since); h.ring(at + 22 * s, y - 15 * s, 20 * s, 26 * s, { color: RESCUE, alpha: 0.28 * glows, edge: 0 }); h.ring(at + 22 * s, y - 15 * s, 20 * s, 5 * s, { color: ASPHALT, edge: 1 }); h.ring(at + 22 * s, y - 15 * s, 8.5 * s, 17 * s, { color: RESCUE, alpha: glows, edge: 1 }); at += lamp;
    h.phrase(why, at, y, ROWS.why * s); at = x - all / 2;
    if (key) { h.box(at + cap / 2, low - 22 * s, cap / 2, 40 * s, 10 * s, { color: ASPHALT, edge: 1 }); h.text(key, at + cap / 2, low - 4 * s, 50 * s, { align: 0, edge: 0, color: CAP }); } h.text(cure, at + cap + gap, low, ROWS.cure * s);
    const runs = clamp(left / R.sec, 0, 1) * all / 2; if (runs > s) h.line(x - runs, low + 40 * s, x + runs, low + 40 * s, 5 * s, { color: RESCUE });
    h.alpha = 1;
  }
  return R;
}
