import { operationsProfile } from '../../operations-profiles.js';
import { heroSlug } from '../aircraft/models.js';
import { AIRFRAMES } from '../flight/airframes.js';
import { G } from '../flight/core.js';

/** A sailplane has one wheel; two close together keep it upright until its wingtips can. The new model stands lower and on a tail wheel further back. */
const GLIDER = heroSlug('glider')
  ? { clearance: 0.6, rotate: 20, approach: 25, points: [[-0.4, -0.6, -0.58], [0.4, -0.6, -0.58], [0, -0.145, 4.72]], radius: [0.19, 0.1] }
  : { clearance: 1.02, rotate: 20, approach: 25, points: [[-0.4, -1.02, -0.2], [0.4, -1.02, -0.2], [0, -0.72, 2.9]], radius: [0.2, 0.1] };
/** The Mustang stands 11.5 degrees nose up on this point; `low` is how much deeper its model's tail wheel hangs, and the strut is drawn pushed in by as much. */
const TAIL = { 'warbird-prop': [0, -0.94, 3.4] };
/**
 * Approach speeds, m/s, where the counterpart's is known: at our weight, its own times the root of the weights
 * (scripts/finish/fixtures/published.mjs). The rest comes from the runway profile.
 */
const APPROACH = { fighter: 65, military: 64.4, 'warbird-jet': 70, 'warbird-prop': 50, prop: 31.4, c17: 63, concorde: 90 };

/** Stall at sea level with a share of the flaps out, m/s equivalent. */
export const stallSpeed = (F, flap = 0) => Math.sqrt((2 * F.m * G) / (1.225 * F.S * (F.clm + F.flapCl * flap)));

/**
 * Where an aircraft stands: the contact patches of its wheels at rest, from the runway profile, which takes them from
 * the model where there is a new one. rotate and approach are its speeds there, m/s; nobody comes in slower than 1.24
 * times the stall.
 */
export function gearOf(id) {
  const p = operationsProfile(id);
  if (!p) return GLIDER;
  const F = AIRFRAMES[id];
  const radius = [p.wheelRadius, p.noseWheelRadius ?? p.wheelRadius];
  const points = p.gearPoints.map(([x, y, z], i) => [x, y - radius[i === 2 ? 1 : 0], z]);
  const tail = TAIL[id];
  const low = tail ? tail[1] - points[2][1] : 0;
  if (tail) points[2] = tail;
  const approach = Math.max(APPROACH[id] ?? p.approach, 1.24 * stallSpeed(F, 1));
  return { clearance: p.clearance, rotate: Math.max(p.rotate, 1.05 * stallSpeed(F, 0.45)), approach, points, radius, low, taxi: p.taxiSpeed, fixed: p.fixedGear };
}
