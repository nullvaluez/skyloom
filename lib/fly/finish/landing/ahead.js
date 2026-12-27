import { airportEligible, airportFrame, airportLocal, airportPoint, nearbyOperationsAirports } from '../../operations-airports.js';
import { runwayLabel } from '../../ops-labels.mjs';
import { wrap } from '../flight/core.js';

const SEE = 12000; // m
const LOOK = 0.25; // s between two looks

/**
 * A place to set an aircraft down, as everything about a landing knows it: measured in metres from where one may touch
 * (`along`, negative before it) and from the middle line (`cross`, + right), as one flies it.
 *   name '26L', airport 'KLAS', heading rad, length m from there to the end, width m, kind 'runway' (later 'street', 'field')
 *   point(along, cross, out) scene point on its surface
 */
export function stripOf(a, reverse) {
  const frame = airportFrame(a);
  const from = reverse ? frame.length - (a.thresholdB || 0) : a.thresholdA || 0; // along the frame, where one may touch
  const sign = reverse ? -1 : 1;
  return {
    a, reverse, kind: 'runway', airport: String(a.id).split(':')[0], name: runwayLabel(a, reverse) ?? '',
    heading: wrap(frame.heading + (reverse ? Math.PI : 0)), length: reverse ? from : frame.length - from, width: a.width || 45,
    point: (along, cross, out) => airportPoint(a, from + sign * along, sign * cross, out),
    /** Where a scene point lies on it. */
    local(x, z, out) {
      const at = airportLocal(a, x, z);
      out.along = sign * (at.along - from);
      out.cross = sign * at.cross;
      return out;
    },
  };
}

/** Which runway somebody means who flies like this: the one ahead that asks for the smallest turn. */
export class Ahead {
  constructor() {
    this.strip = null;
    this.wait = 0;
    this.at = { along: 0, cross: 0 };
  }
  look(dt, f, core, id) {
    if ((this.wait -= dt) > 0) return this.strip;
    this.wait = LOOK;
    const track = Math.atan2(core.vel.x, -core.vel.z);
    let best = null;
    let cost = 1.3;
    for (const a of nearbyOperationsAirports(f.pos.x, f.pos.z, SEE)) {
      const { heading } = airportFrame(a);
      for (const reverse of [false, true]) {
        const error = Math.abs(wrap(heading + (reverse ? Math.PI : 0) - track));
        if (error > 0.7) continue;
        const mine = this.strip?.a === a && this.strip.reverse === reverse;
        const strip = mine ? this.strip : stripOf(a, reverse);
        const { along, cross } = strip.local(f.pos.x, f.pos.z, this.at);
        if (along > 0.4 * strip.length || along < -SEE) continue;
        const asks = Math.abs(cross) / (220 + 0.3 * Math.max(0, -along)) + error / 0.6 + (0.3 * Math.max(0, -along)) / SEE + (airportEligible(a, id) ? 0 : 0.3) - (mine ? 0.15 : 0);
        if (asks < cost) [best, cost] = [strip, asks];
      }
    }
    this.strip = best;
    return best;
  }
}
