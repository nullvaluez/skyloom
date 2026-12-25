import { smooth } from '../flight/core.js';
import { BIT } from './bits.js';
import { chance, GROUND } from './spray.js';

/**
 * The moment of an impact. The rewind lets the picture stand for a quarter of a second and then runs the world back:
 * while it stands a burst grows out of the aircraft, fire and sparks with earth, stone or a column of water, and since
 * everything in it has its birth on the flight's clock, the world running back draws it in again.
 */
export const STANDS = 0.25; // s, as rewind.js
const PARTS = 3; // frames it is written in

export class Crash {
  constructor(aero, { spray, bits }) {
    Object.assign(this, { aero, spray, bits });
    this.at = null; // when it happened on the clock of the page, s
    this.n = 0;
    this.lee = [0, 0, 0];
  }

  /** s of the burst to be shown beyond the clock of the flight, which stands. time: that clock as the puffs count it; now: clock of the page, s; sun: the way to it. */
  late(s, time, now, sun = [0, 1, 0]) {
    if (s.mode !== 'rewind') { this.at = null; return 0; }
    if (this.at === null) {
      this.at = now;
      this.kind = s.events.find((q) => q.type === 'impact')?.kind ?? (s.overWater && s.agl < 30 ? 'water' : 'terrain');
      this.part = 0;
      const flat = Math.hypot(sun[0], sun[2]) || 1;
      this.lee = [-sun[0] / flat, -sun[2] / flat, flat];
    }
    if (this.part < PARTS) this.burst(s, this.kind, this.part++, time);
    return Math.min(STANDS, now - this.at);
  }

  burst(s, kind, part, t) {
    const { spray, bits, aero } = this;
    const big = Math.sqrt(aero.length / 18);
    const { k } = s;
    const v = s.vel.length() || 1;
    const [fx, fy, fz] = [s.vel.x / v, s.vel.y / v, s.vel.z / v];
    const wet = kind === 'water';
    const fierce = 0.6 + 0.7 * smooth(40, 220, v);
    // From the nose on, and outward: up more than down, on along the way.
    const throwOut = (fast, keep, up) => {
      const r = (q) => chance(this.n, q);
      const a = 6.2832 * r(1);
      const h = 2 * r(2) - 1;
      const q = Math.sqrt(1 - h * h);
      const out = fast * (0.35 + 0.65 * r(3));
      // What flies off away from the sun lies in the shade of all the rest.
      const [lx, lz, low] = this.lee;
      this.shade = Math.min(0.9, Math.max(0, 0.42 + 0.5 * low * (Math.cos(a) * lx + Math.sin(a) * lz) + 0.3 * (r(11) - 0.5)));
      this.v = [fx * v * keep + Math.cos(a) * q * out, Math.max(fy, -0.2) * v * keep * 0.4 + Math.abs(h) * out + up, fz * v * keep + Math.sin(a) * q * out];
      const along = (r(4) - 0.35) * 0.5 * aero.length;
      this.p = [s.pos.x + fx * along * k, s.pos.y + (r(5) - 0.4) * 2 * big, s.pos.z + fz * along * k];
      this.n++;
      return r;
    };
    const puff = (what, life, size, growth, strength, late, manner, fine) => spray.puff(...this.p, t + late, ...this.v, life, size * big, growth * big, what, strength, manner + this.shade, fine);
    const floor = s.ground;
    const each = (many, make) => { for (let i = part; i < many; i += PARTS) make(i); };
    each(wet ? 14 : 60, () => { const r = throwOut(34 * fierce, 0.14, 3); puff(GROUND.flame, 0.7 + 0.5 * r(6), 0.9 + 0.8 * r(7), 4 + 6 * r(8), 1.4, 0.05 * r(9), 2, 1.6); });
    each(24, () => { const r = throwOut(20 * fierce, 0.1, 5); puff(wet ? GROUND.water : GROUND.soot, 1.6, 1.2, 6 + 5 * r(6), 0.8, 0.03 + 0.12 * r(9), 2, 1.4); });
    each(260, () => { const r = throwOut(78 * fierce, 0.35, 4); bits.add(BIT.spark, ...this.p, t + 0.03 * r(6), ...this.v, 0.4 + 0.9 * r(7), 0.012 + 0.014 * r(8), floor, r(9)); });
    if (wet) {
      // A crown of jets round the hull, the steep ones the fastest.
      each(150, (i) => { const r = throwOut((9 + 26 * chance(i, 92)) * fierce, 0.14, (14 + 62 * chance(i, 91) ** 1.6) * fierce); this.p[1] = floor + 0.2; puff(GROUND.water, 1.5, 0.4 + 0.4 * r(6), 1.8 + 3 * r(7), 0.75, 0.05 * r(8), 1, 1.3); });
      return;
    }
    const wall = kind === 'building';
    each(46, () => { const r = throwOut(26 * fierce, 0.12, 2); puff(wall ? GROUND.stone : kind === 'snow' ? GROUND.snow : GROUND.dust, 1.4, 0.8 + 0.6 * r(6), 4 + 5 * r(7), 1.1, 0.06 * r(8), 2, 1.8); });
    each(160, () => { const r = throwOut(46 * fierce, 0.25, 8); bits.add(BIT.clod, ...this.p, t + 0.02 * r(6), ...this.v, 1.5, 0.03 + 0.12 * r(7) ** 3, floor, r(8)); });
  }
}
