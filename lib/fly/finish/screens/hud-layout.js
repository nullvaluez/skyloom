import { Spring } from '../flight/camera/spring.js';
import { AMBER, CONCRETE, PAINT, RESCUE, ASPHALT } from './hud-batch.js';

/**
 * Where the flight's numbers stand. Plain functions of the state: `h` is the batch, `v` the frame
 * ({ w, h, u, cx, cy, half }: half = half the width text may use), lengths in CSS pixels.
 */
const RAD = 180 / Math.PI;
const GREEN = [0.36, 0.93, 0.47]; // the lamps of the undercarriage, nothing else
const ON_CAP = [...PAINT]; // a key's letter stands on its dark cap: it does not follow the light behind the sentence, as PAINT itself does
export const LOW_FT = 2500; // under this the height above ground stands beside the height
const three = (deg) => String(Math.round(((deg % 360) + 360) % 360) % 360).padStart(3, '0');
export const thousands = (n) => { const r = Math.round(n); const s = String(Math.abs(r)); return (r < 0 ? '−' : '') + (s.length > 3 ? `${s.slice(0, -3)},${s.slice(-3)}` : s); };
const POINTS = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };

/** Half the width of the zone text may use. */
export function textHalf(w, rows, mode) {
  const box = mode === 'full' ? w : Math.min(w, rows * (mode === '21:9' ? 21 / 9 : 16 / 9));
  return box / 2;
}

/**
 * Distance of speed and height from the centre: beside the aircraft in level flight. Follows a changed size once, then
 * stands still. A hard turn brings a wing or a tail to the height of the readings; `sides` then steps the one it meets
 * aside for as long as the turn lasts.
 */
export class Radius {
  constructor() { this.goal = 0; this.value = 0; this.steps = [new Spring(0), new Spring(0)]; }
  step(box, rows, u, half, dt, snap = false) {
    const want = Math.min(half - 210 * u, Math.max(300 * u, (Math.abs(box.restX ?? box.x) + (box.restHalfW ?? box.halfW)) * rows / 2 + 96 * u));
    if (!this.goal || snap || Math.abs(want - this.goal) > 0.07 * this.goal) this.goal = want;
    this.value = !this.value || snap ? this.goal : this.value + (this.goal - this.value) * (1 - Math.exp(-dt / 0.35));
    return this.value;
  }
  /** Speed on the left and height on the right, as long as `w` leaves room for their words. */
  sides(box, rows, u, w, dt, snap = false) {
    return this.steps.map((step, i) => {
      const out = Math.max(0, Math.min(w / 2 - 240 * u, ((box.aside?.[i] ?? 0) * rows) / 2 + 30 * u) - this.value);
      if (snap) Object.assign(step, { x: out, v: 0 });
      return this.value + step.step(out, dt, out > step.x ? 9 : 3.5);
    });
  }
}

/** Speed on the left, height on the right, each with what belongs to it, `sides` (or R) from the middle. `words` and `low` 0..1 fade the units and the height above ground; under that line the units stand as well. */
export function drawNumbers(h, v, m, { R, sides = [R, R], scale = 1, words: units = 1, low = m.aglFt < LOW_FT ? 1 : 0, thrustSeen = 0, ttg = Infinity, blink = 1, speed = true, own = null, run = null }) { // own: a landing (../landing/words.js) draws the speed (big) and the lamps itself, and the rest stands back by `fade`; run: GAME's low run, { words, alpha }
  const s = v.u * scale;
  const words = Math.max(units, low);
  const y = v.cy - 34 * s;
  const kt = speed ? String(Math.round(m.kt)) : '';
  const xl = v.cx - sides[0];
  const wl = Math.max(h.width(kt, 68 * s, 'run'), 86 * s);
  if (speed) h.group('speed', xl - wl - 6 * s, y - 52 * s, xl + 4 * s, y + 34 * s);
  if (!own?.big) h.text(kt, xl, y, 68 * s, { font: 'run', align: 1, edge: 2 });
  if (own) h.alpha = own.fade;
  if (words > 0 && speed) {
    h.text('knots', xl, y + 31 * s, 24 * s, { align: 1, alpha: words });
  }
  if (thrustSeen > 0 && speed) {
    const bar = 120 * s;
    const on = Math.min(1, m.throttle);
    h.line(xl - bar, y + 47 * s, xl, y + 47 * s, 2 * s, { color: CONCRETE, alpha: 0.7 * thrustSeen });
    h.line(xl - bar * Math.max(0.01, on), y + 47 * s, xl, y + 47 * s, 5 * s, { color: m.burner > 0.05 ? AMBER : PAINT, alpha: thrustSeen });
  }
  // PHYSICS: three lamps for the wheels, one for the hook: amber on their way, green when they hold.
  let row = y + 74 * s;
  for (const [word, lamps, k] of [['gear', 3, m.gear], ['hook', 1, m.hook]]) {
    if (!(k > 0.01) || !speed || (own?.lamps && word === 'gear')) continue;
    h.group(word, xl - 100 * s, row - 22 * s, xl + 4 * s, row + 8 * s, true);
    const w = h.text(word, xl, row, 24 * s, { align: 1 });
    for (let i = 0; i < lamps; i++) h.ring(xl - w - (15 + 16 * i) * s, row - 7 * s, 2.7 * s, 5.4 * s, k > 0.98 ? { color: GREEN, edge: 1.6 } : { color: AMBER, alpha: 0.3 + 0.7 * blink, edge: 1.6 });
    row += 30 * s;
  }
  const ft = thousands(Math.round(m.ft / 10) * 10);
  const xr = v.cx + sides[1];
  const wr = h.width(ft, 68 * s, 'run');
  const more = (m.climb != null) + (low > 0) + (run?.alpha > 0) + (m.g > 3);
  h.group('height', xr - 4 * s, y - 52 * s, xr + Math.max(wr, (more ? 215 : 120) * s), y + (34 + 32 * more) * s); // one instrument, one ink
  h.text(ft, xr, y, 68 * s, { font: 'run', edge: 2 });
  if (words > 0) {
    h.text('feet', xr, y + 31 * s, 24 * s, { alpha: words });
  }
  const pull = ttg < 6;
  let line = y + (low > 0 || m.g > 3 || m.climb != null ? 62 : 0) * s;
  if (m.climb != null) { // PHYSICS: rising or sinking air, as a bar beside the height and in words
    const rises = m.climb > 0;
    const look = rises ? { color: AMBER } : {};
    const bar = Math.max(-1, Math.min(1, m.climb / 1000)) * 78 * s;
    h.line(xr - 16 * s, y - 24 * s, xr - 16 * s, y - 24 * s - bar, 5 * s, look);
    const w = h.text(thousands(Math.round(Math.abs(m.climb) / 10) * 10), xr, line, 26 * s, { font: 'num', ...look });
    h.text(rises ? 'feet a minute up' : 'feet a minute down', xr + w + 7 * s, line, 24 * s, look);
    line += 32 * s;
  }
  if (low > 0) {
    const n = thousands(Math.round(m.aglFt / 10) * 10);
    const look = pull ? { color: RESCUE, alpha: blink } : { alpha: low };
    const w = h.text(n, xr, line, 26 * s, { font: 'num', ...look });
    h.text('above ground', xr + w + 7 * s, line, 24 * s, look);
    line += 32 * s;
  }
  if (run?.alpha > 0) {
    h.phrase(run.words, xr, line, 24 * s, { alpha: run.alpha });
    line += 32 * s;
  }
  if (m.g > 3) {
    const w = h.text(m.g.toFixed(1), xr, line, 26 * s, { font: 'num' });
    h.text('g', xr + w + 6 * s, line, 24 * s);
  }
  h.alpha = 1;
  if (pull) {
    h.group('pull', v.cx - 90 * s, v.cy + 60 * s, v.cx + 90 * s, v.cy + 110 * s);
    h.text('Pull up', v.cx, v.cy + 100 * s, 48 * s, { align: 0, color: RESCUE, alpha: blink, edge: 2.5 });
  }
}

/** Heading: 64 degrees of scale, 500 units wide, the exact number under its mark. One ink for all of it: labels that change colour one by one flicker in a turn. */
export function drawHeading(h, v, m, scale = 1, exact = true) { // exact: with the number under its mark
  const s = v.u * scale;
  const y = 74 * s;
  const px = (250 * s) / 32;
  h.group('heading', v.cx - 250 * s, y - 34 * s, v.cx + 250 * s, y + 50 * s);
  for (let d = Math.ceil((m.hdgDeg - 32) / 5) * 5; d <= m.hdgDeg + 32; d += 5) {
    const off = d - m.hdgDeg;
    const a = Math.min(1, (32 - Math.abs(off)) / 7);
    const x = v.cx + off * px;
    const ten = d % 10 === 0;
    h.line(x, y, x, y - (ten ? 10 : 6) * s, 2 * s, { alpha: a * (ten ? 1 : 0.75) });
    if (ten && Math.abs(off) > 3.2) h.text(POINTS[((d % 360) + 360) % 360] ?? three(d), x, y - 17 * s, 21 * s, { font: 'num', align: 0, edge: 1.8, alpha: a * Math.min(1, (Math.abs(off) - 3.2) / 2) });
  }
  h.line(v.cx - 8 * s, y + 14 * s, v.cx + 0.6 * s, y + 4 * s, 2.6 * s, { color: AMBER });
  h.line(v.cx + 8 * s, y + 14 * s, v.cx - 0.6 * s, y + 4 * s, 2.6 * s, { color: AMBER });
  if (exact) h.text(three(m.hdgDeg), v.cx, y + 50 * s, 42 * s, { font: 'run', align: 0, edge: 2 });
}

/** Where the aircraft goes: an 11 unit ring with wings and a fin. */
export function drawPath(h, x, y, s, color = AMBER) {
  const look = { color, edge: 1.8 };
  h.ring(x, y, 11 * s, 2.8 * s, look);
  h.line(x - 31 * s, y, x - 12 * s, y, 2.8 * s, look);
  h.line(x + 12 * s, y, x + 31 * s, y, 2.8 * s, look);
  h.line(x, y - 23 * s, x, y - 12 * s, 2.8 * s, look);
}

/** PHYSICS: the lens of a carrier beside the flight path, `ball` in degrees over the slope: too high, too low, or level with the two bars. Below the last cell it is red and blinks. */
export function drawBall(h, x, y, s, ball, now) {
  const low = ball < -0.72;
  const at = y - Math.max(-1, Math.min(1, ball / 0.75)) * 30 * s;
  for (const side of [-1, 1]) h.line(x + side * 11 * s, y, x + side * 25 * s, y, 4.5 * s, { edge: 1.8 });
  if (!low || now % 420 < 250) h.ring(x, at, 3 * s, 6 * s, { color: low ? RESCUE : AMBER, edge: 1.8 });
}

/**
 * Lines at a true angle above the horizon, round the heading. `project(az, el)` gives screen pixels of a
 * direction or null. Horizon alone, or every ten degrees near the flight path.
 */
export function drawPitch(h, v, m, project, { horizon = 0, ladder = 0, scale = 1 }) {
  const s = v.u * scale;
  const az = m.hdgDeg / RAD;
  if (horizon > 0) {
    const a = project(az - 0.5, 0);
    const b = project(az + 0.5, 0);
    if (a && b) h.line(a.x, a.y, b.x, b.y, 2 * s, { alpha: 0.8 * horizon });
  }
  if (ladder <= 0) return;
  const at = Math.asin(m.fpv[1]) * RAD;
  for (let el = Math.ceil((at - 24) / 10) * 10; el <= at + 24; el += 10) {
    if (el < -80 || el > 80 || (el === 0 && horizon > 0)) continue;
    const e = el / RAD;
    const span = 0.075 / Math.max(0.2, Math.cos(e));
    const near = ladder * Math.min(1, (24 - Math.abs(el - at)) / 8);
    for (const side of [-1, 1]) {
      const a = project(az + side * span * 0.55, e);
      const b = project(az + side * span * 1.7, e);
      if (!a || !b) continue;
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = (b.x - a.x) / l;
      const ny = (b.y - a.y) / l;
      // No rung and no number of one runs through the figures of speed, height and heading: it is gone before it gets there.
      let fade = near;
      for (let q = -10; q <= l + 44; q += 14) fade = Math.min(fade, near * Math.max(0, h.clear(a.x + nx * q, a.y + ny * q, 40 * s) * 1.6 - 0.6));
      if (fade <= 0.01) continue;
      h.line(a.x, a.y, b.x, b.y, 2 * s, { alpha: fade });
      h.text(String(Math.abs(el)), b.x + nx * 24 * s, b.y + ny * 24 * s + 7 * s, 21 * s, { font: 'num', align: 0, alpha: fade });
    }
  }
}

/** One sentence at a time, low in the middle: a key cap, then what it does. */
export function drawPrompt(h, v, p, alpha, scale = 1) {
  const s = v.u * scale;
  const y = v.h - 150 * s;
  const key = p.key ? Math.max(38 * s, h.width(p.key, 24 * s) + 22 * s) : 0;
  const gap = p.key ? 14 * s : 0;
  const lead = p.lead ? h.width(p.lead, 28 * s) + 26 * s : 0;
  const w = lead + key + gap + h.width(p.text, 28 * s);
  let x = v.cx - w / 2;
  h.alpha = alpha;
  h.group('prompt', x - 8 * s, y - 32 * s, x + w + 8 * s, y + 12 * s);
  if (p.lead) h.text(p.lead, x, y, 28 * s);
  x += lead;
  if (p.key) {
    h.box(x + key / 2, y - 9 * s, key / 2, 19 * s, 5 * s, { color: ASPHALT, edge: 1 });
    h.text(p.key, x + key / 2, y - 0.5 * s, 24 * s, { align: 0, edge: 0, color: ON_CAP });
  }
  h.text(p.text, x + key + gap, y, 28 * s);
  h.alpha = 1;
}

/** The name of the place just reached. */
export function drawPlace(h, v, name, alpha, scale = 1) {
  const s = v.u * scale;
  const y = v.h - 92 * s;
  const w = h.width(name, 34 * s);
  h.alpha = alpha;
  h.group('place', v.cx - w / 2 - 6 * s, y - 28 * s, v.cx + w / 2 + 6 * s, y + 6 * s);
  h.text(name, v.cx, y, 34 * s, { align: 0 });
  h.alpha = 1;
}
