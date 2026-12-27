import { Vector3 } from 'three';

/** What moves and lights up in a cabin by itself: hoses and cords that hang free, and the caution lamps. */

const RATE = 13; // rad/s: a hose swings a little faster than twice a second
const DAMP = 3.2;
const GIVE = [0.010, 0.0075, 0.008]; // metres a g pushes the middle of a hose: sideways, down, aft
const FAR = 0.030;
export const createSwing = () => ({ at: new Vector3(), speed: new Vector3() });
const want = new Vector3();
const pull = new Vector3();

/** One damped weight on a spring stands for everything that hangs. matrix: where the slack middle has gone. */
export function sway(w, matrix, s, dt) {
  want.setScalar(0);
  if (s) want.set(-GIVE[0] * s.ny - 0.004 * s.p, -GIVE[1] * (s.n - 1), GIVE[2] * s.ax).clampLength(0, FAR);
  if (s?.buffet) want.x += 0.004 * s.buffet * Math.sin(s.t * 71), want.y += 0.004 * s.buffet * Math.sin(s.t * 83);
  // Two half steps keep it steady at 20 frames a second.
  for (let i = 0; i < 2; i++) {
    const h = Math.min(dt, 0.05) / 2;
    w.speed.addScaledVector(pull.copy(want).sub(w.at), RATE * RATE * h).multiplyScalar(Math.exp(-2 * DAMP * h));
    w.at.addScaledVector(w.speed, h);
  }
  matrix.makeTranslation(w.at.x, w.at.y, w.at.z);
}

/** The angle of a strand of wool on the glass: it lies in the wind, and trembles more the faster that is. */
export const wool = (m, now) => -1.3 * m.slip + Math.min(1, m.kt / 90) * (0.045 * Math.sin(now * 0.031) + 0.03 * Math.sin(now * 0.0127 + 1) * Math.sin(now * 0.047));

/**
 * How new every part's place is, 0..1: a part that has moved by a millimetre since the last frame may keep nothing of
 * the frames before, or it drags a ghost. news fades over a few frames, because the history does too.
 */
export function newness(matrices, last, news) {
  matrices.forEach((m, i) => {
    let turned = 0, gone = 0;
    for (let k = 0; k < 12; k++) turned += Math.abs(m.elements[k] - last[i * 16 + k]);
    for (let k = 12; k < 15; k++) gone += Math.abs(m.elements[k] - last[i * 16 + k]);
    last.set(m.elements, i * 16);
    news[i] = Math.max(0, Math.min(1, (gone + 0.1 * turned) / 0.0012 - 0.02), 0.75 * news[i] - 0.01);
  });
}

/** The card of a wet compass, radians: it lags behind a turn, swings past the new heading and settles in a few seconds. */
export const createCard = () => ({ at: null, speed: 0 });
export function card(c, heading, dt) {
  c.at ??= heading;
  for (let i = 0; i < 2; i++) {
    const h = Math.min(dt, 0.05) / 2;
    const off = Math.atan2(Math.sin(heading - c.at), Math.cos(heading - c.at));
    c.speed += (6.2 * off - 1.7 * c.speed) * h;
    c.at += c.speed * h;
  }
  return c.at;
}

/**
 * The hand that moves the wheels: it leaves the throttle, throws the lever and comes back.
 * h: { gear, lever, k, t, to }. k: 0 on the throttle .. 1 at the lever; lever: 0 up .. 1 down.
 */
export const createReach = () => ({ gear: null, lever: 0, k: 0, t: 9, to: 0 });
export function reach(h, gear, dt, acts = 0.36) {
  h.gear ??= h.lever = h.to = gear;
  const to = gear > h.gear + 1e-5 ? 1 : gear < h.gear - 1e-5 ? 0 : h.to;
  h.gear = gear;
  if (to !== h.to) { h.to = to; h.t = 0; }
  h.t += dt;
  const step = h.t < 0.95 ? dt / 0.38 : -dt / 0.55;
  h.k = Math.min(1, Math.max(0, h.k + step));
  if (h.t > acts) h.lever += (h.to - h.lever) * (1 - Math.exp(-dt * 11));
  return h.k * h.k * (3 - 2 * h.k);
}

const AMBER = [1, 0.52, 0.07], RED = [1, 0.10, 0.05], GREEN = [0.24, 1, 0.38];
const COLORS = { warn: RED, fire: RED, slow: RED, right: GREEN, fast: AMBER };
/** Seconds until the ground at this rate of descent. */
export const secondsToGround = (s) => (s.vel.y < -8 && s.surf.gear < 0.5 ? s.agl / -s.vel.y : Infinity);

/** What each lamp says, 0..1. Only things the game knows; a lamp nobody can answer for stays dark. */
export function cautions(m, s, glass) {
  const high = s.alpha / (s.alphaMax || 0.45);
  const moving = s.surf.gear > 0.02 && s.surf.gear < 0.98;
  const says = {
    warn: secondsToGround(s) < 6 || high > 0.96 ? 1 : 0,
    gear: moving || (s.surf.gear < 0.02 && s.agl < 180 && m.kt < 170 && s.vel.y < 0) ? 1 : 0,
    ice: glass?.ice > 0.12 ? 1 : 0,
    cabin: m.cabinKft > 24 ? 1 : 0,
    slow: high > 0.80 ? 1 : 0, right: high > 0.42 && high <= 0.84 ? 1 : 0, fast: s.surf.gear > 0.5 && high <= 0.42 ? 1 : 0,
  };
  says.caut = says.gear || says.ice || says.cabin || m.g > 8.4 ? 1 : 0;
  says.master = says.warn || says.caut;
  return says;
}

/** Sets what every part named lamp-... sends out. Warnings blink, cautions stand. */
export function burn(names, out, m, s, glass, now, strength) {
  if (!s) return;
  const says = cautions(m, s, glass);
  const on = now % 480 < 300;
  names.forEach((name, i) => {
    if (!name.startsWith('lamp-')) return;
    const key = name.slice(5);
    const color = COLORS[key] ?? AMBER;
    const k = says[key] && (color !== RED || on) ? strength : 0;
    // A filament comes up and dies away over a tenth of a second.
    for (let c = 0; c < 3; c++) { const v = 'xyz'[c]; out[i][v] += (color[c] * k - out[i][v]) * 0.35; }
  });
}
