import { DEG, clamp, smooth } from '../calc.js';

/**
 * How it trembles where one stands: the cabin that hums like a bottle one blows over, the air that tears at the edge, the engine's own beat, and under it all the slow heave of an aircraft with a hole
 * in its side. Every type by its own two notes (table.js hz), its engine and its wind. Blows go through the springs of a neck that jolt.js has. Pure; the horizon stays readable: never more than a degree.
 */
const cell = (n, seed) => { const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return 2 * (x - Math.floor(x)) - 1; };
const rough = (t, seed) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return cell(i, seed) * (1 - u) + cell(i + 1, seed) * u; };
/** A head on a neck: it nods most at 4 to 6 Hz, and hardly follows what is faster than 25. */
export const nods = (hz) => 1 / Math.sqrt((1 - (hz / 5) ** 2) ** 2 + (1.1 * (hz / 5)) ** 2) + 0.16;
export const SHAKE = { hum: 0.20, edge: 0.17, beat: 0.055, sway: 0.42, most: 0.95, m: 0.011 }; // degrees each may do to one at its strongest; and of all together; m a degree of it moves the head
const FASTEST = 27; // Hz: more a screen does not show
/** Turns of the engine that one feels, Hz: a propeller's, and what a fan sends through the floor. */
const BEAT = { cessna: 32, mustang: 26, glider: 0 };
/** How bare one's head is to the wind there: in a cockpit without its canopy it strikes the helmet itself, in the hall of a transport it goes by outside. */
const BARE = { cockpit: 2.6, mustang: 2.1, cessna: 1.7, hatch: 1.2, stairs: 1.3, liner: 1, ramp: 0.5, glider: 1.2 };

export function createShake() {
  const out = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, strong: 0, weak: 0 }; let t = 0;
  return {
    out,
    /** row: of the table; open: 0..1 the door; wind: how hard it blows, 1 at the speed the row leaves at; air: roughness of the day 0..1; more: 0..1 of what else shakes the aircraft (a dive, the brakes). */
    step(dt, row, { open = 0, wind = 1, air = 0, more = 0, calm = false }) {
      t = (t + dt) % 997; const S = SHAKE, [h, r] = row.hz, hard = clamp(row.blow / 3, 0.2, 1.35) * wind * wind, o = smooth(0, 0.5, open), beat = BEAT[row.way] ?? 0;
      const hum = o * S.hum * nods(h) * clamp(0.5 + 0.5 * hard, 0.35, 1.2), edge = (0.05 + 0.95 * o) * S.edge * hard * BARE[row.way] + 0.5 * more * S.edge, tick = beat ? S.beat : 0.012, sway = S.sway * (0.05 + 0.32 * o + 0.9 * air + 1.1 * more);
      const f = Math.min(h, FASTEST), g = Math.min(r, FASTEST), throb = Math.sin(2 * Math.PI * f * t + 0.8 * rough(1.7 * t, 9)) * (0.75 + 0.25 * rough(2.3 * t, 8)), b = beat ? Math.sin(2 * Math.PI * Math.min(beat, FASTEST) * t) : rough(23 * t, 7);
      const torn = (n, pace) => (BARE[row.way] > 1.5 ? Math.sin(2 * Math.PI * g * (0.9 + 0.05 * n) * t + n) * (0.62 + 0.55 * rough(5 * t, n + 20)) : rough(g * pace * t, n)); // where the wind strikes him himself it beats, by the opening's own note
      let pitch = hum * throb + edge * torn(1, 1.35) + tick * b + sway * 0.5 * rough(0.62 * t, 4), yaw = 0.35 * hum * Math.sin(2 * Math.PI * f * t + 1.1) + edge * torn(2, 1.2) + sway * 0.45 * rough(0.5 * t, 5), roll = 0.8 * edge * torn(3, 1.1) + 0.6 * tick * b + sway * rough(0.44 * t, 6);
      const all = Math.hypot(pitch, yaw, roll), cut = all > S.most ? S.most / all : 1; pitch *= cut; yaw *= cut; roll *= cut;
      out.weak = clamp(0.10 * hard * (0.1 + o) + 0.35 * edge / S.edge * o * 0.5 + 0.3 * more, 0, 1); out.strong = h < 9 ? clamp(o * 0.32 * (0.5 + 0.5 * throb), 0, 1) : 0; // a slow hum is felt as beats in the big motor
      if (calm) { out.x = out.y = out.z = out.pitch = out.yaw = out.roll = 0; return out; }
      out.pitch = pitch * DEG; out.yaw = yaw * DEG; out.roll = roll * DEG; out.y = S.m * pitch; out.x = S.m * yaw; out.z = 0.5 * S.m * edge * rough(g * t, 10);
      return out;
    },
  };
}
