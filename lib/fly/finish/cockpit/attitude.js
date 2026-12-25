import { Euler, Quaternion, Vector3 } from 'three';

/**
 * One attitude for everything the pilot reads. The camera, the HUD ladder and every horizon on the panel
 * take the same body quaternion, so they cannot disagree.
 */
const inverse = new Quaternion();
const euler = new Euler();

/** Unit vector, true frame, at a compass heading and elevation (radians). */
export const skyDirection = (out, heading, elevation) =>
  out.set(Math.sin(heading) * Math.cos(elevation), Math.sin(elevation), -Math.cos(heading) * Math.cos(elevation));

/** True frame to cabin axes. */
export const skyToCabin = (out, direction, body) => out.copy(direction).applyQuaternion(inverse.copy(body).invert());

/** Pitch, bank (right wing down positive) and heading of a body quaternion, radians. */
export function readAttitude(out, body) {
  euler.setFromQuaternion(body, 'YXZ');
  out.pitch = euler.x;
  out.heading = -euler.y;
  out.bank = -euler.z;
  return out;
}

const v = new Vector3();
/** A cabin direction (or point, w = 1) through a view-projection matrix, in clip units -1..1; null behind the eye. */
export function project(out, x, y, z, w, viewProj) {
  const e = viewProj.elements;
  const cw = e[3] * x + e[7] * y + e[11] * z + e[15] * w;
  if (cw <= 1e-6) return null;
  out.x = (e[0] * x + e[4] * y + e[8] * z + e[12] * w) / cw;
  out.y = (e[1] * x + e[5] * y + e[9] * z + e[13] * w) / cw;
  return out;
}
/** Where a point of the sky stands on the picture. */
export function projectSky(out, heading, elevation, body, viewProj) {
  skyToCabin(v, skyDirection(v, heading, elevation), body);
  return project(out, v.x, v.y, v.z, 0, viewProj);
}
