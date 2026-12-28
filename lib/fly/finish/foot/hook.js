import { G, clamp } from './calc.js';
import { FLAT } from './fall.js';

/**
 * The skyhook: a balloon holds a line up, the own aircraft comes over and takes it, and one goes with it. A weight on a line of nylon, nothing else:
 * straight up at first, for the aircraft is right overhead, then after it. When it leaves one behind no longer, one has its speed. Pure, true metres and seconds.
 */
export const HOOK = { fills: 1.3, rises: 21, stretch: 0.17, most: 4.3, damp: 1.5 }; // s the balloon takes to fill, m/s it goes up; share of its length the line gives at the most g it pulls with; 1/s
export const createLine = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, load: 1, far: 0 });

/** One step. jet: { x, y, z, heading, speed, vy }; long: m of line; rho: of the air; floor: m the harness cannot go below. True once one flies as fast as the aircraft. */
export function stepLine(p, dt, jet, long, rho, floor) {
  const H = HOOK;
  p.t += dt;
  const dx = jet.x - p.x, dy = jet.y - p.y, dz = jet.z - p.z, d = Math.hypot(dx, dy, dz) || 1;
  p.far = d;
  const jx = Math.sin(jet.heading) * jet.speed, jz = -Math.cos(jet.heading) * jet.speed;
  const apart = ((jx - p.vx) * dx + (jet.vy - p.vy) * dy + (jz - p.vz) * dz) / d; // m/s it leaves one behind
  const pull = d > long ? clamp(((H.most * G) / (H.stretch * long)) * (d - long) + H.damp * apart, 0, H.most * G) : 0;
  const drag = 0.5 * rho * Math.hypot(p.vx, p.vy, p.vz) * FLAT * 0.5;
  const ax = (pull * dx) / d - drag * p.vx, ay = (pull * dy) / d - drag * p.vy - G, az = (pull * dz) / d - drag * p.vz;
  p.load = Math.hypot(ax, ay + G, az) / G;
  p.vx += ax * dt; p.vy += ay * dt; p.vz += az * dt;
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  if (p.y < floor) { p.y = floor; p.vy = Math.max(0, p.vy); }
  return p.t > 1.2 && apart <= 0;
}
