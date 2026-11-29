import { LOUNGE_PIER_ROOM, LOUNGE_ROOM } from '../observation-config.js';

/** Direct sound through the nearest window, from the listener's room-local eye. */
export function windowPresence(eye, pier) {
  if (!eye || !Number.isFinite(eye.x) || !Number.isFinite(eye.y) || !Number.isFinite(eye.z)) return 0;
  const { x, y, z } = eye;
  function distance(x0, x1, y0, y1, z0, z1) {
    return Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, y0 - y, y - y1), Math.max(0, z0 - z, z - z1));
  }
  const { glass, side } = LOUNGE_ROOM;
  const glassY = Math.max(glass.baseY, Math.min(glass.topY, y));
  const frontZ = glass.baseZ - (glassY - glass.baseY) * Math.tan(glass.cantDeg * Math.PI / 180);
  const sideX = x < 0 ? -side.x : side.x;
  let nearest = Math.min(
    distance(-glass.halfWidth, glass.halfWidth, glass.baseY, glass.topY, frontZ, frontZ),
    distance(sideX, sideX, glass.baseY, glass.topY, side.z0, side.z1),
  );
  if (pier) {
    const rear = LOUNGE_PIER_ROOM.backGlass, upper = LOUNGE_PIER_ROOM.upper.glazing;
    nearest = Math.min(nearest,
      distance(-rear.halfWidth, rear.halfWidth, rear.baseY, rear.topY, rear.z, rear.z),
      distance(upper.frontX0, upper.frontX1, upper.y0, upper.y1, upper.frontZ, upper.frontZ),
      distance(-upper.halfWidth, upper.halfWidth, upper.y0, upper.y1, upper.backZ, upper.backZ),
      distance(upper.halfWidth, upper.halfWidth, upper.y0, upper.y1, upper.frontZ, upper.backZ));
  }
  return 1 / (1 + (nearest / 3) ** 2);
}

/** Directional exterior microphone: clockwise bearing from true north.
 * Keeps the normal through-glass path intact and uses the existing delayed voices. */
export function listeningGain(dx, dz, bearing) {
  if (![dx, dz, bearing].every(Number.isFinite)) return 0;
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) return 0;
  const a = bearing * Math.PI / 180;
  const dot = (dx * Math.sin(a) - dz * Math.cos(a)) / d;
  return Math.pow(Math.max(0, dot), 6);
}
