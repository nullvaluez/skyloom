import { DEG, clamp, smooth } from './calc.js';
import { OPENS } from './canopy.js';

/**
 * What the opening does to whoever hangs under it: a head on a neck on a harness, a weight on springs in six directions and in the width of the eye. A blow is a
 * push; the answer is the spring's: farthest within a tenth of a second, gone within one. Under it the trembling of cloth that fills, and the slider that rattles down.
 * How the body swings under the wing afterwards is the canopy's own (canopy.js). Pure, and the same for every step of time.
 */
/** Hz and damping of each: metres to the right, up and back; the chin, the turn, the lean; the eye that opens wide. */
const SPRING = { x: [3.1, 0.26], y: [3.4, 0.3], z: [2.9, 0.28], pitch: [2.8, 0.29], yaw: [2.3, 0.27], roll: [2.5, 0.26], lens: [2.2, 0.55] };
/** When (s of the film of the opening) and how far it throws one: m, degrees; pitch -: the chin goes down on the chest. hits: 0..1, for the hands on a pad. */
export const BLOWS = [
  { name: 'taut', at: OPENS.taut, hits: 0.7, to: { x: 0.012, y: -0.045, z: -0.035, pitch: -6.5, yaw: 3.5, roll: -3.2, lens: 2.5 } }, // the lines are out
  { name: 'fills', at: OPENS.catches + 0.05, hits: 1, to: { x: -0.02, y: -0.085, z: 0.05, pitch: -11, yaw: -6.5, roll: 5.5, lens: 8 } }, // the middle cells catch
  { name: 'slider', at: 2.98, hits: 0.45, to: { x: 0.008, y: -0.022, z: 0.01, pitch: -2.4, yaw: 1, roll: -1.8, lens: 0 } }, // it is down
  { name: 'end', at: OPENS.ends[0], hits: 0.36, to: { x: -0.02, y: -0.008, z: 0, pitch: -0.8, yaw: -2.4, roll: -2.6, lens: 0 } }, // one end cell, and the other
  { name: 'end', at: OPENS.ends[1], hits: 0.36, to: { x: 0.022, y: -0.008, z: 0, pitch: -0.8, yaw: 2.7, roll: 2.8, lens: 0 } },
];
const NAMES = Object.keys(SPRING), TURNS = ['pitch', 'yaw', 'roll'];
/** The push that brings a spring just so far: its way there, backwards. */
const STARTS = Object.fromEntries(NAMES.map((n) => {
  const [hz, z] = SPRING[n], w = 2 * Math.PI * hz, d = w * Math.sqrt(1 - z * z), at = Math.atan2(d, z * w) / d;
  return [n, d / (Math.exp(-z * w * at) * Math.sin(d * at))];
}));
const TREMBLE = { deg: 1.15, m: 0.011, hz: 14 }; // of cloth that fills, at its worst
const RATTLE = { deg: 0.4, from: 1.7, hz: [24, 9] }; // the slider on its way down, slower and slower

const cell = (n, seed) => { const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return 2 * (x - Math.floor(x)) - 1; };
const rough = (t, seed) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return cell(i, seed) * (1 - u) + cell(i + 1, seed) * u; };
/** How much the cloth beats at second t of the film, 0..1. */
export const beats = (t) => smooth(OPENS.catches - 0.04, OPENS.catches + 0.05, t) * (0.72 * Math.exp(-Math.max(0, t - OPENS.catches) / 0.42) + 0.28 * (1 - smooth(1.9, 3.3, t))) * (1 - smooth(3.3, OPENS.long, t));

export function createJolt() {
  const at = Object.fromEntries(NAMES.map((n) => [n, 0])), speed = Object.fromEntries(NAMES.map((n) => [n, 0]));
  const J = {
    x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, lens: 0, // of this picture: m, rad, degrees of lens
    strong: 0, weak: 0, // for a pad, 0..1
    hard: 1, side: 1, film: 0, t: 0, beat: 0, heading: 0,
    /** Before the throw. speed: m/s one falls; rate: how much faster than the film it opens; side: 1 or -1, no two openings throw one the same way. */
    begin({ speed: v = 50, rate = 1, side = 1 } = {}) {
      for (const n of NAMES) at[n] = speed[n] = J[n] = 0;
      Object.assign(J, { hard: clamp(0.4 + 0.6 * (v / 50) + 0.3 * (rate - 1), 0.6, 1.5), side, film: 0, t: 0, beat: 0, strong: 0, weak: 0 });
    },
    /** A blow leaves little of the way one was already going: in a hurry the second would meet the first one's swing back, and one would feel neither. */
    push(to, share = 1) { for (const n of NAMES) if (to[n]) speed[n] = 0.15 * speed[n] + to[n] * (n === 'x' || n === 'yaw' || n === 'roll' ? J.side : 1) * STARTS[n] * share; },
    /** film: s of the opening, as the cloth shows it. Whoever wants no motion is given none, and still his pad. */
    step(dt, film, calm = false) {
      J.t += dt; J.strong *= Math.exp(-6.5 * dt);
      for (const b of BLOWS) if (J.film < b.at && film >= b.at) { J.push(b.to, J.hard); J.strong = Math.max(J.strong, clamp(b.hits * J.hard, 0, 1)); }
      J.film = film; J.beat = film > 0 ? beats(film) * J.hard : 0;
      const falls = film > RATTLE.from && film < BLOWS[2].at ? smooth(RATTLE.from, RATTLE.from + 0.25, film) : 0, down = clamp((film - RATTLE.from) / (BLOWS[2].at - RATTLE.from), 0, 1);
      const shakes = J.t * TREMBLE.hz, rattles = J.t * (RATTLE.hz[0] + (RATTLE.hz[1] - RATTLE.hz[0]) * down), quiet = calm ? 0 : 1;
      J.weak = clamp(0.8 * J.beat + 0.35 * falls, 0, 1);
      NAMES.forEach((n, i) => {
        const [hz, z] = SPRING[n], w = 2 * Math.PI * hz, d = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), c = Math.cos(d * dt), s = Math.sin(d * dt), x = at[n], v = speed[n];
        at[n] = e * (x * (c + ((z * w) / d) * s) + (v / d) * s); speed[n] = e * (v * (c - ((z * w) / d) * s) - ((x * w * w) / d) * s);
        const turns = TURNS.includes(n), more = n === 'lens' ? 0 : J.beat * (turns ? TREMBLE.deg : TREMBLE.m) * rough(shakes * (1 + 0.13 * i), i + 1) + (turns ? falls * RATTLE.deg * rough(rattles, i + 11) : 0);
        J[n] = quiet * (at[n] + more) * (turns ? DEG : 1);
      });
      return J;
    },
    /** It has rung out: nothing left to add. */
    get still() { return J.film > OPENS.long && NAMES.every((n) => Math.abs(at[n]) + Math.abs(speed[n]) * 0.05 < (n.length === 1 ? 2e-4 : 0.02)); },
  };
  return J;
}
