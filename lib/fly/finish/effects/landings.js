import { chance, GROUND } from './spray.js';
import { kindOf } from './trails.js';

/**
 * The real traffic touches down: one report says it flies, the next one that it rolls. From where its main wheels are
 * then, tyre smoke for a third of a second along its way.
 */
const NEAR = 9000; // m
const FAST = 38; // m/s: slower ones have been down for a while

export class Landings {
  constructor(spray) {
    this.spray = spray;
    this.clear();
  }
  clear() {
    this.flying = new Set();
    this.lookAt = -Infinity;
  }

  /** items: runtime.traffic.items; time: s on the clock of the flight; wall: on that of the traffic; wet: 0..1 on the ground. */
  update(items, time, wall, wet) {
    if (wall < this.lookAt) return;
    this.lookAt = wall + 0.25;
    if (this.flying.size > 600) this.flying.clear();
    for (const t of items) {
      if (!(t.distM < NEAR) || !t.fix1) continue;
      if (!(t.flags & 1)) this.flying.add(t.hex);
      else if (this.flying.delete(t.hex) && Math.hypot(t.fix1.vE, t.fix1.vN) > FAST) this.touch(t, time, wet);
    }
  }

  touch(t, time, wet) {
    const span = Math.floor(kindOf(t) ?? 12);
    const v = Math.hypot(t.fix1.vE, t.fix1.vN);
    const k = 1 / Math.cos(t.fix1.latRad);
    const fx = Math.sin(t.yaw);
    const fz = -Math.cos(t.yaw);
    const size = Math.min(1.7, 0.6 + span / 45);
    for (let i = 0; i < 56; i++) {
      const r = (q) => chance(i + (time * 60) % 997, q);
      const side = i % 2 ? 1 : -1;
      const late = 0.012 * i * (0.7 + 0.3 * size);
      const aside = side * span * (0.075 + 0.02 * r(1));
      const along = v * (0.07 + 0.2 * r(2) * r(3));
      const out = side * (0.6 + 3 * r(4));
      this.spray.puff(t.rx + (fx * v * late - fz * aside) * k, t.ryd - 1.9, t.rz + (fz * v * late + fx * aside) * k, time + late,
        fx * along - fz * out, 0.7 + 2.2 * r(5) * r(6), fz * along + fx * out, 2 + 4 * r(7) * r(8), 0.36 * size, (1.6 + 2.8 * r(9)) * size, wet > 0.4 ? GROUND.water : GROUND.smoke, 2 * (1 - i / 70), 0, 2.4);
    }
  }
}
