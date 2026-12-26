import { Vector3 } from 'three';
import { smooth } from '../flight/core.js';
import { BIT } from './bits.js';
import { chance } from './spray.js';

/**
 * Saint Elmo's fire: inside a thundercloud an aircraft charges itself until violet brushes stand on its wing tips, its
 * nose and its canopy. Every stroke of lightning takes the charge away, and it builds up again.
 */
const at = new Vector3();

export class Static {
  constructor(aero, bits) {
    const { tip, body } = aero;
    this.bits = bits;
    this.places = [[-tip[0], tip[1], tip[2]], tip, [0, 0, body[2]], [0, body[1], 0.4 * body[2]]];
    this.charge = 0; // 0..1
    this.owed = 0;
    this.n = 0;
    this.undo = null;
  }

  /** sky: runtime.sky; matrix: body metres to the scene; time: s on the clock of the flight. */
  step(s, sky, matrix, time, dt) {
    if (!(dt > 0)) return;
    this.undo ??= sky.onLightning?.((e) => { if (e.distanceM < 9000) this.charge = 0; }) ?? null;
    const [x, z] = sky.field?.airOf?.(s.pos.x, s.pos.z) ?? [0, 0];
    const inside = (sky.field?.layer?.storms ?? []).some((c) => c.grown > 0.05 && Math.hypot(c.x - x, c.z - z) < 1.1 * c.radius);
    const to = inside ? smooth(0.4, 0.9, sky.air.inCloud) : 0;
    this.charge += (to - this.charge) * (1 - Math.exp(-dt / (to > this.charge ? 5 : 1)));
    if (this.charge < 0.15) return;
    for (this.owed += dt * 170 * this.charge; this.owed > 1; this.owed--) {
      const n = this.n++;
      const r = (q) => chance(n, 20 + q);
      const p = this.places[n % this.places.length];
      at.set(p[0] + (r(1) - 0.5) * 0.3, p[1] + (r(2) - 0.5) * 0.3, p[2] + (r(3) - 0.5) * 0.7).applyMatrix4(matrix);
      this.bits.add(BIT.brush, at.x, at.y, at.z, time - dt * r(4), s.vel.x, s.vel.y, s.vel.z, 0.04 + 0.08 * r(5), (0.008 + 0.014 * r(6)) * this.charge, 0, r(7));
    }
  }

  dispose() { this.undo?.(); }
}
