import { Vector3 } from 'three';
import { FINISH_LANDING_ON } from '../../finish-line.js';
import { smooth } from '../flight/core.js';
import { GROUND } from '../effects/spray.js';

const at = new Vector3();

/**
 * Open reversers blow forward and to the side: a thin haze off a dry runway, a wall of water off a wet one, snow off a
 * white one. The slower the aircraft, the further ahead of its engines the cloud reaches. effects/touch.js calls it with its own
 * puffs (one line there), so a film shows it again.
 */
export function blowForward(touch, s, matrix, go) {
  if (!FINISH_LANDING_ON) return; // the game before
  const open = smooth(0.5, 1, s.surf.reverse) * (0.4 + 0.6 * smooth(0.3, 0.75, s.spool)) * smooth(4, 14, go.v);
  if (open < 0.05 || !touch.engines.length) return;
  const snow = go.kind === 'snow', wet = snow ? 1 : smooth(0.1, 0.5, go.film), e = matrix.elements, ax = e[8] / go.k, az = e[10] / go.k;
  touch.reversed = (touch.reversed ?? 0) + go.dt * (30 + 70 * wet) * open;
  for (; touch.reversed > 1; touch.reversed--) {
    touch.n++;
    const r = (q) => touch.chance(q), [x, , z] = touch.engines[touch.n % touch.engines.length], side = x < 0 ? -1 : 1;
    at.set(x + side * (0.4 + 2.2 * r(1)), 0, z - 2 - 2.4 * r(2)).applyMatrix4(matrix);
    const ahead = go.v * (0.3 + 0.45 * r(3)) + 3 + 9 * r(4), out = side * (4 + 12 * r(5));
    touch.spray.puff(at.x, s.ground + 0.2, at.z, go.time - go.dt * r(6), -ax * ahead - az * out, 1.2 + 4 * r(7) * r(8), -az * ahead + ax * out, 0.9 + 1.5 * r(9), 1 + r(10), 3.5 + 5 * r(11), snow ? GROUND.snow : wet > 0.2 ? GROUND.water : GROUND.dust, open * (0.14 + 0.46 * wet), 0, 1.6);
  }
}
