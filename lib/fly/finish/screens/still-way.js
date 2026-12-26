/**
 * The first picture of the title is a photograph, and it flies: the eye goes slowly forward on the very rails the live title will
 * take, every point of the land moving by its distance. This file is the way, for the worker that draws it and for the live camera
 * that takes over in the same place. Pure.
 */
const RAD = Math.PI / 180;
export const RAILS = { speed: 90, radiusM: 3000, shotSec: 16 }; // m/s; a level turn; seconds of one shot
const MOST = 0.62, EASE = 3.4; // seconds of the live flight it covers at most, 56 m; how soon it slows down, s
/** Seconds of the live flight that lie behind the eye, `t` seconds after the photograph began to move: off at once, slower and slower. */
export const crept = (t) => (t > 0 ? MOST * (1 - Math.exp(-t / EASE)) : 0);
/** The live flight picks up from there: seconds flown `t` seconds after its first picture. */
export const gather = (t) => (t > 0 ? (t * t) / (t + 1.4) : 0);

/**
 * How the eye stands to where the photograph was taken, `s` seconds of flight on. shot: { az, el, dist, fov, nx, ny, drift } of
 * stage-shots.js. Returns the eye's way in the axes of the photograph (right, up, back; metres) and what turns a look of the new eye
 * into the old one's, a 3 x 3 matrix, columns first.
 */
export function moved(shot, s, out = { move: new Float32Array(3), turn: new Float32Array(9) }) {
  const w = ((shot.turn ?? 1) * RAILS.speed) / RAILS.radiusM, r = RAILS.speed / w, at = (q) => {
    const h = w * q, a = h - (shot.az + shot.drift * (q / RAILS.shotSec - 0.5)) * RAD, c = Math.cos(shot.el * RAD) * shot.dist; // the heading of the start is north
    return { x: (1 - Math.cos(h)) * r - Math.sin(a) * c, z: -Math.sin(h) * r + Math.cos(a) * c, yaw: -a };
  };
  const from = at(0), to = at(s), t = Math.tan((shot.fov * RAD) / 2), pitch = -shot.el * RAD - Math.atan(shot.ny * t), turn = to.yaw - from.yaw, yaw = from.yaw + Math.atan(shot.nx * t);
  const dx = to.x - from.x, dz = to.z - from.z, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), side = cy * dx - sy * dz, back = sy * dx + cy * dz;
  out.move[0] = side; out.move[1] = sp * back; out.move[2] = cp * back;
  const c = Math.cos(turn), k = Math.sin(turn); // Rx(-pitch) Ry(turn) Rx(pitch)
  out.turn.set([c, sp * -k, cp * -k, k * sp, cp * cp + sp * sp * c, cp * sp * (c - 1), k * cp, sp * cp * (c - 1), sp * sp + cp * cp * c]);
  return out;
}
