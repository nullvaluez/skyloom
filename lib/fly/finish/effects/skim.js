import { smooth } from '../flight/core.js';
import { createCanopy } from '../physics/canopy.js';
import { BIT } from './bits.js';
import { chance, GROUND } from './spray.js';

/**
 * A low pass over a wood. What trails from the wings strikes the crowns a moment later and tears up what is loose there:
 * leaves in the colour of the season, the last brown ones in winter, and snow where it lies on the branches.
 */
export class Skim {
  constructor(aero, { spray, bits }) {
    Object.assign(this, { aero, spray, bits });
    this.big = Math.sqrt(aero.span / 14);
    this.clear();
  }
  clear() {
    this.last = null;
    this.n = 0;
    this.owed = 0;
    this.top = 0; // m, the crowns below
  }

  /** s: runtime.flightState or a recorded moment; time: s on the clock of the flight. */
  step(s, runtime, time) {
    const was = this.last;
    this.last = { x: s.pos.x, z: s.pos.z, t: time };
    const { big, aero } = this;
    if (!was || time <= was.t || time - was.t > 0.4 || s.agl > 34 + 24 * big || s.overWater) { this.top = 0; return; }
    const n = this.n++;
    this.canopy ??= createCanopy({ runtime });
    const v = Math.hypot(s.vel.x, s.vel.z) || 1;
    const fx = s.vel.x / v;
    const fz = s.vel.z / v;
    const side = n % 2 ? 1 : -1;
    const out = side * aero.span * (0.2 + 0.35 * chance(n, 81));
    const x = s.pos.x - (fz * out + fx * aero.length * 0.4) * s.k;
    const z = s.pos.z + (fx * out - fz * aero.length * 0.4) * s.k;
    const top = this.canopy.topAt(x, z);
    if (top < 3) return;
    const strength = smooth(26 * big, 4 * big, s.agl - top) * smooth(45, 150, s.tas);
    if (strength < 0.05) return;
    const { leaf = 1, autumn = 0, snow = 0 } = runtime.season ?? {};
    this.bits.season(leaf, autumn);
    this.owed += v * (time - was.t) * strength * 0.8;
    for (let i = 0; this.owed > 1; this.owed--, i++) {
      const r = (q) => chance(n * 5 + i, q);
      const t = time - (time - was.t) * r(1);
      const px = x + (r(2) - 0.5) * 5 * s.k;
      const pz = z + (r(3) - 0.5) * 5 * s.k;
      const y = s.ground + top * (0.8 + 0.2 * r(4));
      const along = v * (0.04 + 0.16 * r(5));
      const wide = side * (1 + 8 * r(6));
      if (r(7) < 0.2 + 0.8 * leaf) this.bits.add(BIT.leaf, px, y, pz, t, fx * along - fz * wide, 4 + 13 * r(8), fz * along + fx * wide, 2.5 + 3.5 * r(9), 0.022 + 0.03 * r(10), s.ground, r(11));
      if (snow > 0.2 ? r(12) < 0.6 * snow : r(12) < 0.08) {
        this.spray.puff(px, y, pz, t, fx * along - fz * wide * 0.7, 2 + 6 * r(8), fz * along + fx * wide * 0.7, 1.4 + 2.2 * r(9), (0.7 + 0.6 * r(10)) * big, (2 + 3.5 * r(11)) * big, snow > 0.2 ? GROUND.snow : GROUND.dust, strength * (snow > 0.2 ? 0.8 : 0.25), 2, 1.6);
      }
    }
  }
}
