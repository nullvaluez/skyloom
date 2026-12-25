import { Vector3 } from 'three';
import { clamp, smooth } from '../flight/core.js';
import { BIT } from './bits.js';
import { chance } from './spray.js';

/**
 * Ice on whatever faces the wind: it grows in cloud below freezing and lets go in pieces where the skin is warm again.
 * The air heats what it strikes, by twenty degrees at 200 m/s, so it is the slow ones that carry it. AIRCRAFT's paint
 * draws it (uRime); here is how much there is, and what flies off.
 */
const at = new Vector3();

export class Rime {
  constructor(aero, bits) {
    this.aero = aero;
    this.bits = bits;
    this.level = 0; // 0..1
    this.owed = 0;
    this.n = 0;
  }

  /** air: runtime.sky.air; matrix: body metres to the scene; time: s on the clock of the flight. */
  step(s, air, matrix, time, dt) {
    if (!(dt > 0)) return;
    const skin = air.tempC + (0.9 * s.tas * s.tas) / 2010;
    const was = this.level;
    if (skin < -0.5) this.level += (dt / 24) * smooth(0.15, 0.7, air.inCloud) * smooth(-0.5, -4, skin);
    this.level = clamp(this.level - dt * (skin > 0.5 ? 0.12 + 0.3 * smooth(0.5, 8, skin) : 1 / 300), 0, 1);
    if (skin < 0.5 || was === this.level) return;
    // It breaks off along the leading edges and falls behind.
    const { wing } = this.aero;
    for (this.owed += (was - this.level) * 130; this.owed > 1; this.owed--) {
      const n = this.n++;
      const r = (q) => chance(n, 40 + q);
      const i = r(1) < 0.4 ? 0 : 1;
      const u = r(2);
      const along = (j) => wing[i][j] + (wing[i + 1][j] - wing[i][j]) * u;
      at.set((n % 2 ? 1 : -1) * along(0), along(3) + 0.05, along(1)).applyMatrix4(matrix);
      const keep = 0.55 + 0.35 * r(3);
      this.bits.add(BIT.flake, at.x, at.y, at.z, time - dt * r(4), s.vel.x * keep + (r(5) - 0.5) * 6, s.vel.y * keep + 4 * r(6) - 1, s.vel.z * keep + (r(7) - 0.5) * 6, 2.5, 0.012 + 0.035 * r(8) ** 2, s.ground, r(9));
    }
  }
}
