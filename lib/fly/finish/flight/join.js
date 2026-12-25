import { TARGETING } from '../../fly-constants';
import { G } from './core.js';
import { flyToward } from './instructor.js';

const EASE = 0.3; // 1/s: near the slot, the speed toward it is this share of the way left
const BRAKE = 12; // m/s2: how hard it slows down on the way, seen from the other aircraft
const LOAD = 5; // g: an escort is flown like an escort
const STEEP = 0.6; // the steepest path up or down, tangent
const AROUND = 85; // m: nothing is flown nearer to the other aircraft than this
const SLOWEST = 70; // m/s: nobody in this hangar flies well beside something slower; escort-formation.js holds there
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const out = { speed: 0, fly: null, there: false };
let side = 0; // the way round it has begun to turn

export const joins = (speed) => speed >= SLOWEST;

/**
 * The way to the wing of another aircraft, from anywhere, and the place there: its own velocity plus one toward the slot
 * that grows with the distance. Seen from the other aircraft the jet comes straight at the slot and slows down evenly, so
 * it arrives on the same course at the same speed; from ahead it comes to meet it, turns and slides in from behind.
 * dx, dy, dz: the other aircraft from here, true metres (east, up, south). there: close enough to be beside it.
 */
export function joinUp(flight, target, dx, dy, dz, top) {
  const { vE, vN, vUp } = target.fix1, slot = TARGETING.formationSlot, sin = Math.sin(target.yaw), cos = Math.cos(target.yaw);
  const x = dx + cos * slot.right - sin * slot.back, y = dy + slot.up, z = dz + sin * slot.right + cos * slot.back;
  const far = Math.hypot(x, y, z) || 1, brake = Math.min(BRAKE, 0.3 * flight.cfg.accel), own = Math.hypot(vE, vN);
  let w = Math.min(EASE, Math.sqrt((2 * brake) / far));
  // No faster than it can go: the part toward the slot gives way, never the part that keeps up with the other.
  const a = far * far, b = x * vE + y * vUp - z * vN, c = own * own + vUp * vUp - top * top;
  if (a * w * w + 2 * b * w + c > 0) w = c < 0 ? (Math.sqrt(b * b - a * c) - b) / a : 0;
  // Round the other aircraft, over the top, never at it.
  const near = Math.hypot(dx, dy, dz) || 1, over = Math.max(0, ((x * dx + y * dy + z * dz) / near) * w - 0.35 * Math.max(0, near - AROUND));
  const vx = vE + x * w - (dx / near) * over, vz = z * w - vN - (dz / near) * over, flat = Math.max(0.7 * own, Math.hypot(vx, vz));
  const vy = clamp(vUp + y * w + over * (0.6 - dy / near), -STEEP * flat, STEEP * flat), wide = flat / (Math.hypot(vx, vz) || 1);
  const { vel } = flight.dynamics.core, speed = Math.max(1, vel.length()), away = (vx * vel.x + vz * vel.z) / (Math.hypot(vx, vz) * Math.hypot(vel.x, vel.z) || 1);
  const fly = (out.fly = flyToward(flight, vx * wide, vy, vz * wide));
  side = away < 0 ? side || Math.sign(fly.right) || 1 : 0;
  if (side) { // it lies behind: a level turn, not half a loop
    const path = Math.asin(clamp(vel.y / speed, -1, 1));
    fly.right = side * LOAD; fly.up = clamp(Math.cos(path) + ((Math.atan2(vy, flat) - path) * speed) / (1.5 * G), -1.5, 2);
  } else fly.up = Math.max(0.1, fly.up); // never on its back
  const load = Math.hypot(fly.right, fly.up);
  if (load > LOAD) { fly.right *= LOAD / load; fly.up *= LOAD / load; }
  out.speed = Math.min(Math.hypot(flat, vy), away < 0.5 ? Math.max(1.1 * own, 230) : Infinity); // a turn is flown at the speed that turns
  out.there = far < 160 && Math.hypot(vel.x - vE, vel.y - vUp, vel.z + vN) < 45;
  return out;
}
