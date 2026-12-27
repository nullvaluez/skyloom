import { Euler, Quaternion } from 'three';
import { playerSettings } from '../../screens/player-settings.js';
import { smooth } from '../core.js';
import { flightSettings } from '../settings.js';
import { onSoftGround, rollSpeed } from '../state.js';
import { Spring } from './spring.js';

const DEG = Math.PI / 180;
const euler = new Euler(0, 0, 0, 'YXZ');

// Value noise: one fixed number a cell, eased from cell to cell. The same moment always gives the same angle.
const cell = (n, seed) => { const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return 2 * (x - Math.floor(x)) - 1; };
function noise(t, seed) {
  const i = Math.floor(t);
  const f = t - i;
  const e = f * f * f * (f * (f * 6 - 15) + 10);
  return cell(i, seed) + (cell(i + 1, seed) - cell(i, seed)) * e;
}
/** Slow and never the same: -1..1. */
export const rough = (t, seed) => 0.7 * noise(t, seed) + 0.3 * noise(2.17 * t, seed + 9);
/** The same for what trembles many times a second: its finer part is weaker and slower, or it would jump from picture to picture instead of swinging. */
const tremble = (t, seed) => 0.8 * noise(t, seed) + 0.2 * noise(1.7 * t, seed + 9);

/** A camera in human hands: slow drift with a little tremor on it, `deg` at most. */
export function wander(q, t, deg) {
  const a = deg * DEG;
  q.multiply(turn.setFromEuler(euler.set((rough(0.55 * t, 21) + 0.18 * rough(3.6 * t, 22)) * a, (rough(0.45 * t, 23) + 0.18 * rough(3.1 * t, 24)) * a, 0.5 * rough(0.4 * t, 25) * a)));
}

/** What the air and the airframe do to a camera: small rotations driven by the real loads in the flight state. */
export class Shake {
  constructor() {
    this.phase = 0;
    this.kick = 0; // a blow as it was dealt, dying away in a quarter of a second
    this.felt = 0; // and as the camera takes it: 40 ms until it swings fully. A blow that stands in the next picture at once is no blow, it is a picture in the wrong place.
    this.drop = new Spring(0, 8); // m the eye has gone on falling after the wheels stopped the aircraft
    this.gives = false; // FINISH_LANDING: the thump is as hard as the sink, and comes over four pictures, never in one
    this.blow = 0; // m/s of it still to come
  }
  /** Turns the camera's own quaternion in place. `heavy` shakes slower, `share` scales it (a head shakes less than a camera). */
  apply(s, q, dt, fovDeg, heavy, share = 1) {
    for (const e of s.events) {
      if (e.type === 'burner-on') this.kick = Math.max(this.kick, 0.22);
      const wheels = { touchdown: 1, bounce: 0.7, 'nose-down': 0.45 }[e.type];
      if (wheels) {
        const sink = Math.min(4, e.sink ?? 1);
        this.kick = Math.max(this.kick, wheels * (0.15 + 0.12 * sink));
        if (this.gives) this.blow += wheels * (1.5 + 6 * sink);
        else this.drop.v -= wheels * (4 + 4.6 * sink); // .3 m after a soft landing, .9 m after a hard one, back within half a second
      }
      if (e.type === 'tyre' || e.type === 'trap' || e.type === 'shot') this.kick = Math.max(this.kick, 0.6);
      if (e.type === 'wake') this.kick = Math.max(this.kick, 0.5 * (e.force ?? 0.6));
      if (e.type === 'bump') this.kick = Math.max(this.kick, 0.3 * e.force);
    }
    if (this.blow > 0) {
      const comes = this.blow * (1 - Math.exp(-dt / 0.06));
      this.drop.v -= comes;
      this.blow -= comes;
    }
    this.drop.step(0, dt);
    const ground = s.low * (0.05 * smooth(60, 200, s.tas) + 0.11 * smooth(200, 330, s.tas)) + (onSoftGround(s) ? 0.16 : 0.035) * smooth(3, 50, rollSpeed(s));
    const wind = 0.07 * smooth(190, 400, s.eas) + 0.3 * smooth(4, 24, s.wake); // the air is hard long before it is near anything; behind a running engine it is a fist
    const race = s.race * flightSettings().strain; // fast and low it trembles, more with every knot; over water there is less to tremble at
    const amount = (0.08 * race * (s.overWater ? 0.6 : 1) + 0.35 * s.buffet ** 1.5 + 0.1 * s.transonic + 0.07 * s.highG + 0.09 * smooth(5, 10, s.n) + ground + wind + 0.12 * s.turb) * share;
    this.turn(q, amount, share, dt, fovDeg, heavy ? 6 : 8 + race);
  }
  /** Only the blow of a moment: a camera that is not on the aircraft. */
  jolt(q, dt, fovDeg, rate) {
    this.turn(q, 0, 1, dt, fovDeg, rate);
  }
  turn(q, amount, share, dt, fovDeg, rate) {
    this.kick *= Math.exp(-4.5 * dt);
    this.felt += (this.kick - this.felt) * (1 - Math.exp(-dt / 0.03));
    this.phase = (this.phase + dt * Math.min(9, rate)) % 65536;
    const a = (amount + 1.2 * this.felt * share) * playerSettings().shake * DEG * (fovDeg / 55);
    if (a < 1e-5) return;
    q.multiply(turn.setFromEuler(euler.set(tremble(this.phase, 1) * a, tremble(this.phase, 2) * a * 0.8, tremble(this.phase, 3) * a * 1.3)));
  }
}
const turn = new Quaternion();
