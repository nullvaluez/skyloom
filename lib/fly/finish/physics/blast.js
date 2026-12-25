import { G, clamp, smooth } from '../flight/core.js';
import { massOfSpan } from './wakes.js';

/**
 * What the engines of a running aircraft blow behind them: a round jet in still air. On its axis it falls as one over
 * the distance, u = 6.2 sqrt(T / rho) / x, and it is half as strong .094 x beside it (Pope, Turbulent Flows, 5.1). Along
 * the ground it finds less air to share its push with and reaches further: behind a large jet 35 mph are drawn to
 * 1,900 ft at take-off thrust and to 400 ft as it breaks away (Boeing's hazard areas, as boldmethod.com gives them).
 */
const REACH = 700; // m
const HALF = 0.094;
const GROUND = 1.5;
const FLOWN = 0.6; // of it behind an aircraft that flies: the wake of its hull takes the rest back

/** Thrust as a share of the weight, from the way a live aircraft moves. Whoever stands has his engines off. */
export function thrustShare({ fix0, fix1, flags }) {
  const v = Math.hypot(fix1.vE, fix1.vN);
  if (!(flags & 1)) return clamp(1 / 16 + fix1.vUp / Math.max(60, v), 0.02, 0.3);
  if (v < 0.6) return 0;
  const gains = fix0 && fix1.t > fix0.t ? (v - Math.hypot(fix0.vE, fix0.vN)) / (fix1.t - fix0.t) : 0; // m/s2
  if (v > 25) return gains > 0.4 ? 0.28 : 0; // one that slows down has them reversed
  return 0.015 + 0.015 * smooth(0.02, 0.3, gains) + 0.25 * smooth(0.6, 2, gains); // taxiing; breaking away; the first yards of a take-off
}
/** Speed on the axis x metres behind an aircraft of mass m that pushes with this share of its weight. */
export const blastSpeed = (m, share, x, grounded, rho = 1.225) => Math.min(110, (6.2 * (grounded ? GROUND : FLOWN) * Math.sqrt((share * m * G) / rho)) / Math.max(12, x));

export class Blast {
  constructor() {
    this.on = false;
    this.u = 0; // m/s on the aircraft now
    this.wide = 10; // m to where it is half as strong
  }

  /** Once a frame: the strongest jet at the aircraft. k: scene units a metre. */
  frame({ pos }, items, spanOf, k, rho) {
    this.on = false;
    let best = 1; // m/s: less is not worth a word
    for (const track of items) {
      if (track.distM > REACH || !track.fix1 || track.opacity < 0.5) continue;
      const share = thrustShare(track);
      if (!share) continue;
      const v = Math.hypot(track.fix1.vE, track.fix1.vN);
      const span = spanOf(track);
      // Backward from its tail; a slow one points where it is drawn.
      const [dx, dz] = v > 3 ? [-track.fix1.vE / v, track.fix1.vN / v] : [-Math.sin(track.yaw), Math.cos(track.yaw)];
      const x = (pos.x - track.rx) / k;
      const y = pos.y - track.ryd;
      const z = (pos.z - track.rz) / k;
      const along = x * dx + z * dz - 0.4 * span;
      if (along < 5) continue;
      const grounded = !!(track.flags & 1);
      const u = blastSpeed(massOfSpan(span), share, along, grounded, rho);
      const aside = Math.hypot(x * dz - z * dx, y) / (HALF * along + 0.12 * span);
      const here = u * 0.5 ** (aside * aside);
      if (here < best) continue;
      best = here;
      this.on = true;
      Object.assign(this, { dx, dz, x, y, z, span, strength: u * Math.max(12, along) });
    }
    if (!this.on) this.u = 0;
  }

  /** Adds its wind, m/s, to `wind`. ox, oy, oz: how far the aircraft has moved since the frame began, m. */
  blow(wind, ox, oy, oz, share) {
    if (!this.on) return;
    const x = this.x + ox;
    const z = this.z + oz;
    const along = Math.max(5, x * this.dx + z * this.dz - 0.4 * this.span);
    this.wide = HALF * along + 0.12 * this.span;
    const aside = Math.hypot(x * this.dz - z * this.dx, this.y + oy) / this.wide;
    this.u = share * Math.min(110, this.strength / Math.max(12, along)) * 0.5 ** (aside * aside);
    wind.x += this.dx * this.u;
    wind.z += this.dz * this.u;
  }
}
