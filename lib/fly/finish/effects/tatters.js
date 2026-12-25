import { Vector3 } from 'three';
import { smooth } from '../flight/core.js';
import { chance, GROUND } from './spray.js';

/**
 * Cloud an aircraft takes along: whoever flies out of one drags its air behind him for a second, and a wing tip that dips
 * into its top cuts a furrow and throws the rim up. Felt at three places, the tips and the tail, through runtime.sky.cloudAt.
 */
const GAP = 1.6; // m between two rags of one place
const at = new Vector3();

export class Tatters {
  constructor(aero, spray) {
    const { tip, body } = aero;
    this.spray = spray;
    this.size = Math.sqrt(aero.span / 14);
    this.places = [[-tip[0], tip[1], tip[2]], tip, [0, 0, 0.8 * body[3]]].map((p, i) => ({ p, side: [-1, 1, 0][i], soaked: 0, owed: 0 }));
    this.clear();
  }
  clear() {
    for (const q of this.places) q.soaked = q.owed = 0;
    this.last = NaN;
    this.n = 0;
  }

  /** matrix: body metres to the scene; time: s on the clock of the flight. */
  step(s, matrix, time, sky) {
    const dt = time - this.last;
    this.last = time;
    const v = s.airVel.length();
    if (!(dt > 0 && dt < 0.4) || v < 40 || !sky?.cloudAt) return;
    // Far from every cloud nobody asks.
    if (s.pos.y > sky.cloudTopM + 400 || s.pos.y < sky.cloudBaseM - 400) { for (const q of this.places) q.soaked = 0; return; }
    const { x: fx, y: fy, z: fz } = at.copy(s.airVel).divideScalar(v);
    for (const q of this.places) {
      at.set(...q.p).applyMatrix4(matrix);
      const inside = sky.cloudAt(at.x, at.y, at.z);
      q.soaked = Math.max(inside, q.soaked - dt / (0.5 + 0.7 * this.size));
      const strength = q.soaked * (1 - smooth(0.25, 0.75, inside)); // in the thick of it nobody sees them
      if (strength < 0.06) { q.owed = 0; continue; }
      for (q.owed += v * dt; q.owed > GAP * this.size; q.owed -= GAP * this.size) {
        const r = (i) => chance(this.n, 60 + i);
        const back = q.owed;
        const drag = v * (0.16 + 0.30 * r(1)); // it follows, and falls behind
        const wide = (r(2) - 0.5) * 9 + q.side * 3;
        this.spray.puff(at.x - fx * back * s.k, at.y - fy * back + (r(3) - 0.5) * this.size, at.z - fz * back * s.k, time - back / v,
          fx * drag - fz * wide, fy * drag + (r(4) - 0.35) * 6, fz * drag + fx * wide, 0.8 + 1.8 * r(5) * (0.4 + strength), (0.5 + 0.9 * r(6)) * this.size, (1.6 + 5.5 * r(7) * r(8)) * this.size, GROUND.water, (0.35 + 1.1 * r(9)) * strength, 2, 1.6);
        this.n++;
      }
    }
  }
}
