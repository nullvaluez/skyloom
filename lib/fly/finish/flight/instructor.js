import { Vector3 } from 'three';
import { AIRFRAMES } from './airframes.js';
import { G } from './core.js';

const v = new Vector3();
const w = new Vector3();

/**
 * Fly toward a direction (true metres, any length): the load that turns the flight path there, as cmd.fly for
 * core.js, { right, up } in g in the frame of a wings-level aircraft on this path. An aircraft that rolls
 * slowly turns in earlier and more gently, so that it does not swing past.
 */
export function flyToward(flight, x, y, z) {
  const F = AIRFRAMES[flight.cfg.aircraftId] ?? AIRFRAMES.fighter;
  if (flight.path != null) v.copy(flight.dynamics.core.vel);
  else v.set(Math.sin(flight.heading) * Math.cos(flight.pitch), Math.sin(flight.pitch), -Math.cos(flight.heading) * Math.cos(flight.pitch)).multiplyScalar(flight.speed);
  const speed = Math.max(1, v.length());
  v.multiplyScalar(1 / speed);
  w.set(x, y, z).normalize();
  const angle = Math.acos(Math.max(-1, Math.min(1, v.dot(w))));
  w.addScaledVector(v, -v.dot(w)); // the part that turns the path
  const flat = Math.max(1e-3, Math.hypot(v.x, v.z));
  if (w.lengthSq() < 1e-10) w.set(-v.z / flat, 0, v.x / flat); // straight behind: go round by the right
  w.normalize().multiplyScalar((angle * speed) / (0.7 + 3 / F.wp) / G);
  const right = (-w.x * v.z + w.z * v.x) / flat;
  const up = w.y * flat - ((w.x * v.x + w.z * v.z) / flat) * v.y;
  return { right, up: up + flat };
}
