import { DEG, clamp, mix, smooth, soft } from '../calc.js';
import { exitOf } from '../exits.js';
import { SEATS } from '../../cockpit/seats.js';
import { lookOf } from './looks.js';
import { rowOf } from './table.js';

/**
 * What one does in each aircraft from the moment one stands at its door, second by second: where the eyes are and look, when handle, light and door go, when one is at the edge.
 * Pure. Places in the frame the act names (base: its origin in body metres), turns in degrees against the nose, to the right and up.
 */
/** A smooth way through points in time: [[s, a, b, c], ...]; it never swings past a point. */
export function track(keys) {
  const n = keys.length, d = keys[0].length - 1, slope = keys.map((k, i) => Array.from({ length: d }, (_, c) => {
    if (i === 0 || i === n - 1) return 0;
    const [a, b, e] = [keys[i - 1], k, keys[i + 1]], l = (b[c + 1] - a[c + 1]) / (b[0] - a[0]), r = (e[c + 1] - b[c + 1]) / (e[0] - b[0]); return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
  }));
  return (t, out = []) => {
    let i = 0; while (i < n - 2 && t > keys[i + 1][0]) i++;
    const [a, b] = [keys[i], keys[i + 1]], h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1), u2 = u * u, u3 = u2 * u;
    for (let c = 0; c < d; c++) out[c] = (2 * u3 - 3 * u2 + 1) * a[c + 1] + (u3 - 2 * u2 + u) * h * slope[i][c] + (3 * u2 - 2 * u3) * b[c + 1] + (u3 - u2) * h * slope[i + 1][c];
    return out;
  };
}
/** Two feet that walk: how the head goes up and down between two seconds. */
const steps = (from, to, n) => (t) => (t <= from || t >= to ? 0 : -0.024 * Math.abs(Math.sin((Math.PI * n * (t - from)) / (to - from))) * smooth(from, from + 0.2, t) * smooth(to, to - 0.2, t));

const CANOPY = { lifts: ['canopy', [0.34, 1.40]], nose: ['canopy', [0.34, 1.50]], slides: ['slides', [0.34, 0.98]] };

const ACTS = {
  /** A fighter that flies slowly enough: the canopy goes, one stands up into the wind, both hands on the rail, a leg over it; and sits there as on a wall, a hand on either side, boots over the town. gets: s at which he gets up. */
  cockpit(id) {
    const [what, door] = CANOPY[rowOf(id).move], [x, y] = lookOf(id).rail, t = door[1], [aside, up, aft] = exitOf(id).push;
    return {
      base: lookOf(id).at, cab: true, lever: [0.15, 0.32], door, gets: t - 0.30, sec: t + 1.85, push: [aside - 1.2, up + 0.8, aft], fov: 62, // he pushes himself off, over the root of the wing
      eye: track([[0, 0, 0, 0], [t - 0.35, 0, 0, 0], [t + 0.25, -0.05, 0.33, 0.03], [t + 0.75, 0.6 * x, Math.max(y + 0.88, 0.38), 0.04], [t + 1.25, x - 0.10, y + 0.73, 0.05], [t + 1.85, x - 0.20, y + 0.67, 0.02]]),
      look: track([[0, 0, -2], [0.45, -16, 6], [t - 0.2, -30, 4], [t + 0.36, -40, -30], [t + 0.80, -64, -52], [t + 1.25, -80, -63], [t + 1.85, -75, -61]]),
      cues: [[0.17, 'lever'], [door[0], what], [door[0] + 0.10, 'cracks'], [t, 'stop'], [t + 0.20, 'grips'], [t + 0.55, 'step'], [t + 1.05, 'step']],
    };
  },
  /** The Mustang: the canopy back, belts off, over on its back; one hangs under one's own cockpit and lets go. */
  mustang(id) {
    return {
      base: lookOf(id).at, cab: true, lever: [0.05, 0.25], door: [0.25, 0.85], gets: 0, sec: 3.15, push: [0, 0, 0], drops: 3.2, fov: 64, roll: (t) => Math.PI * soft((t - 0.95) / 1.95), // as fast as such an aircraft rolls, and as an eye can follow
      eye: track([[0, 0, 0, 0], [1.6, 0, 0.03, 0], [2.75, 0, 0.10, -0.02], [3.15, 0, 0.17, -0.03]]), look: track([[0, 0, -2], [0.5, -12, 8], [1.1, -6, 10], [2.4, 0, 34], [3.15, 0, 52]]),
      cues: [[0.10, 'lever'], [0.24, 'slides'], [0.34, 'cracks'], [0.86, 'stop'], [0.97, 'rolls'], [2.62, 'hangs']],
    };
  },
  /** An airliner: the handle, the bolt, the door; two steps, one's hands on its frame, the head out into the wind: along the hull to the engine and the wing; then down. */
  liner(id) {
    const { at, high, hull, wide } = lookOf(id), slow = rowOf(id).move === 'swings' ? 0.25 : rowOf(id).move === 'up' ? 0.1 : 0, tall = Math.min(1.58, high - 0.30), lean = hull[0] ? 0.06 : 0, back = 0.05 + 0.6 * Math.max(0, wide / 2 - 0.405); // back: so far in that both sides of its frame stand in the picture
    return {
      base: at, lever: [0.18, 0.58], door: [0.62, 1.62 + slow], sec: 3.45 + slow, push: [-2.4, 0.2, 0],
      eye: track([[0, 1.24, 1.60, 0.10], [0.26, 0.93, 1.55, 0.08], [0.60, 0.90, 1.54, 0.08], [1.0, 1.02, 1.58, 0.06], [1.92 + slow, 0.24, tall, 0.02], [2.35 + slow, lean - 0.24, tall - 0.07, 0.06], [2.62 + slow, lean - 0.25, tall - 0.08, 0.06], [3.45 + slow, lean + back, tall - 0.16, 0.0]]),
      look: track([[0, -90, -5], [0.30, -88, -20], [0.62, -89, -16], [1.0, -90, -7], [1.70 + slow, -100, -24], [2.32 + slow, -143, -15], [2.62 + slow, -144, -17], [3.16 + slow, -92, -58], [3.45 + slow, -84, -60]]), bob: steps(1.15, 2.1 + slow, 2),
      cues: [[0.20, 'lever'], [0.56, 'bolt'], [0.64, 'cracks'], [1.58 + slow, 'stop'], [1.45, 'step'], [1.95 + slow, 'step']],
    };
  },
  /** A business jet: the handle, and the stair falls away from under one's feet; one steps out on it, and it trembles. */
  stairs(id) {
    const { at, high } = lookOf(id), tall = Math.min(1.46, high - 0.14);
    return {
      base: at, lever: [0.16, 0.48], door: [0.52, 1.55], sec: 3.20, push: [-2.3, 0.4, 0],
      eye: track([[0, 0.94, tall, 0.08], [1.25, 0.84, tall - 0.02, 0.04], [2.05, 0.10, tall - 0.08, 0.02], [2.50, -0.26, tall - 0.18, 0.05], [3.20, -0.32, tall - 0.21, 0.02]]),
      look: track([[0, -90, -10], [0.6, -90, -14], [1.2, -90, -34], [1.75, -100, -38], [2.28, -140, -16], [2.52, -141, -18], [3.20, -80, -63]]), bob: steps(1.3, 2.7, 2),
      cues: [[0.18, 'lever'], [0.46, 'bolt'], [0.54, 'cracks'], [0.72, 'falls'], [1.10, 'struck'], [1.75, 'step'], [2.35, 'step']],
    };
  },
  /** A bomber's floor: the lever, gas, and there is no floor; one sits down on the edge of it, boots over the town. The B-2's falls away to the side; the Bane's is a slide, and one goes down it facing aft. */
  hatch(id) {
    const slide = rowOf(id).move === 'slide', way = slide ? 180 : 0, s = slide ? -1 : 1;
    return {
      base: lookOf(id).at, lever: [0.18, 0.40], door: [0.44, 0.98], sec: 2.65, push: slide ? [0, -2.9, 3.6] : [0, -2.2, -0.4], fov: 64,
      eye: track([[0, 0.04, 1.12, s * 0.80], [0.9, 0.03, 1.06, s * 0.76], [1.75, 0, 0.80, s * 0.54], [2.65, 0, 0.66, s * 0.40]]),
      look: track([[0, way, -40], [0.5, way, -50], [1.2, way, -56], [1.9, way, -74], [2.65, way, -66]]),
      cues: [[0.20, 'lever'], [0.44, 'gas'], [0.47, 'cracks'], [0.76, 'struck'], [1.35, 'step'], [1.85, 'step']],
    };
  },
  /** The sailplane: both red knobs, and the canopy is gone; hardly a sound but the air; belts, hands on the rim, up, and over the side. */
  glider(id) {
    const [x, y, z] = exitOf(id).at, [ex, ey, ez] = lookOf(id).seat;
    return {
      base: lookOf(id).seat, lever: [0.12, 0.30], door: [0.30, 0.62], sec: 3.40, push: [-2.4, 0.5, 0.2], fov: 62,
      eye: track([[0, 0, 0, 0], [1.35, 0, 0, 0], [2.15, 0, 0.26, -0.04], [2.75, -0.24, 0.40, 0.02], [3.40, x - ex, y - ey - 0.02, z - ez]]),
      look: track([[0, 0, -8], [0.26, 0, -26], [0.80, -6, 28], [1.05, -10, 20], [1.65, -6, -34], [2.30, -34, -18], [3.40, -42, -44]]),
      cues: [[0.14, 'lever'], [0.30, 'bolt'], [0.33, 'cracks'], [0.36, 'gone'], [1.55, 'lever'], [2.00, 'step'], [2.80, 'step']],
    };
  },
  /** The Cessna: the latch, the wind takes the door up under the wing; the legs out of it, both boots on the plate over the wheel; then up on it, one hand after the other on the strut; and one lets go. */
  cessna(id) {
    return {
      base: lookOf(id).seat, cab: true, gets: 0, lever: [0.24, 0.44], door: [0.46, 1.12], sec: 3.40, outs: 2.05, push: [-2.2, 0.1, 0.35], fov: 62,
      eye: track([[0, 0, 0, 0], [1.05, -0.03, 0, 0.03], [1.80, -0.26, -0.06, 0.16], [2.50, -0.62, -0.13, 0.32], [3.40, -0.88, -0.29, 0.36]]),
      look: track([[0, 0, -4], [0.52, -60, -22], [0.74, -64, -16], [1.10, -68, 2], [1.86, -104, -60], [2.50, -70, -46], [3.02, -44, -39], [3.40, -36, -37]]),
      cues: [[0.28, 'lever'], [0.42, 'bolt'], [0.47, 'cracks'], [0.92, 'stop'], [1.62, 'step'], [1.80, 'step'], [2.24, 'grips'], [2.68, 'grips']],
    };
  },
  /** The tail of the transport: red, the pumps, the ramp goes down and the light comes in from its end, the bell and green, a run. */
  ramp(id) {
    return {
      base: lookOf(id).at, lever: [0, 1], door: [0.30, 3.05], sec: 4.35, push: [0, 0.9, 3.4], fov: 62,
      eye: track([[0, 0.55, 1.66, -1.7], [1.5, 0.50, 1.66, -1.4], [3.2, 0.25, 1.66, 2.6], [4.35, 0.10, 1.60, 5.10]]),
      look: track([[0, 180, -1], [1.4, 180, -4], [3.0, 180, -10], [4.35, 180, -37]]), bob: steps(1.5, 4.3, 5),
      cues: [[0.12, 'relay'], [0.24, 'ramp'], [1.95, 'step'], [2.45, 'step'], [2.95, 'step'], [3.07, 'bell'], [3.12, 'locks'], [3.5, 'step'], [4.05, 'step']],
    };
  },
};
/** The seat that flies: down to the handle, both hands; the canopy is gone; a blow from below. What comes after the leap is told in RIDE. waits: s at which he sits with his hands on the handle for as long as the lamp of a run-in is red. */
const seat = (id) => ({
  base: SEATS[id].eye, cab: true, seat: true, shatters: rowOf(id).move === 'nose', lever: [0.14, 0.44], gets: 0, waits: 0.56, door: [0.68, 0.75], sec: 1.26, push: [0, 9, 1.5], fov: 66,
  eye: track([[0, 0, 0, 0], [0.44, 0, -0.03, -0.05], [0.66, 0, -0.01, -0.02], [1.26, 0, 0.03, 0.03]]), look: track([[0, 0, -4], [0.50, 0, -58], [0.64, 0, -55], [1.26, 0, 4]]),
  cues: [[0.42, 'lever'], [0.69, rowOf(id).move === 'nose' ? 'cord' /* its glass is cut to pieces over him */ : 'bang'], [1.26, 'shot']],
});
/** s after the shot, by the times of an ACES II: the rocket burns, one turns over, the seat falls away, and low enough the parachute comes by itself. */
export const RIDE = { burns: 0.42, lifts: 88, parts: 1.45, opens: 2.7, below: 420 }; // s, m/s2, s, s, m over the ground: higher up it leaves him to fall like everybody else, or he would hang there for minutes
/** Head over heels, once: rad after so many s. It takes hold within a fifth of a second, goes on as fast as eyes can follow (2.75 rad/s), and runs out. */
const grown = (t, a, b) => { const u = clamp((t - a) / (b - a), 0, 1); return (b - a) * (u * u * u - 0.5 * u ** 4) + Math.max(0, t - b); };
export const OVER = { takes: 0.32, holds: 1.74, ends: 3.30 };
export const overAt = (t) => (2 * Math.PI * (grown(t, 0, OVER.takes) - grown(t, OVER.holds, OVER.ends))) / ((OVER.holds + OVER.ends - OVER.takes) / 2);
const cache = new Map();
/** The act of a type, null where it has none of its own yet. */
export function actOf(id, how) {
  if (how === 'seat') { if (!cache.has(`${id} seat`)) cache.set(`${id} seat`, seat(id)); return cache.get(`${id} seat`); }
  if (!cache.has(id)) cache.set(id, ACTS[rowOf(id).way] && (lookOf(id).set || lookOf(id).cab) ? ACTS[rowOf(id).way](id) : null);
  return cache.get(id);
}
/** 0..1 of what runs between two seconds. */
export const during = ([a, b], t) => clamp((t - a) / (b - a), 0, 1);

/** The way from wherever the picture is taken to the aircraft: faster and faster, the last of it in the dark of a blink. from: { x, y, z, yaw, pitch, fov } in the axes of its course; to: where it goes in, body metres. */
export const RUSH = { sec: 0.46, near: 0.24, shuts: 0.10, dark: 0.05, opens: 0.13 };
export function rushTake(from, to, near) {
  const sec = near ? RUSH.near : RUSH.sec, d = Math.hypot(from.x - to[0], from.y - to[1], from.z - to[2]);
  return { sec, at(t, out = {}) {
    const u = clamp(t / sec, 0, 1), s = u * u * (0.35 + 0.65 * u), k = 1 - s * (1 - 1.2 / Math.max(1.3, d));
    out.x = to[0] + (from.x - to[0]) * k; out.y = to[1] + (from.y - to[1]) * k; out.z = to[2] + (from.z - to[2]) * k;
    const yaw = Math.atan2(to[0] - from.x, -(to[2] - from.z)), pitch = Math.atan2(to[1] - from.y, Math.hypot(to[0] - from.x, to[2] - from.z)), g = near ? 0 : smooth(0, 0.8, u);
    out.yaw = from.yaw + g * Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw)); out.pitch = mix(from.pitch, pitch, g); out.fov = from.fov * (1 + 0.12 * u * u);
    return out;
  } };
}
export { DEG };
