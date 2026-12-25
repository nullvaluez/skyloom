import { Matrix4, Quaternion, Vector3 } from 'three';
import { cameraModelSize } from '../../../camera-framing.js';
import { escortShotState } from '../../../escort-shot.js';
import { CANVAS } from '../../../fly-constants.js';
import { readReducedMotion } from '../../../immersive.js';
import { getTrueScaleK } from '../../../true-scale.js';
import { clamp } from '../core.js';
import { wander } from './shake.js';
import { setNear, toScene } from './true-frame.js';

/**
 * C beside a live aircraft: a film of the two, shot from a third one. Four shots, a hard cut to the next. In each the
 * camera stands near the line through both, so that one is large in front and the other close behind its shoulder, and
 * the lens is as long as the two leave room for: on a screen of 32:9 they fill the picture and are not lost in it.
 *   by    who stands nearer to the lens
 *   turn  degrees off the line through both, to the side the sun lights (`into`: to the other side)
 *   up    degrees above, far: lengths of the nearer one away, drift: degrees a second round them
 *   fill  share of the picture's width and height the two may take
 */
const SHOTS = [
  { by: 'other', turn: 30, up: 5, far: 2.7, drift: 0.8, fill: [0.62, 0.6], sec: 10 },
  { by: 'own', turn: 24, up: 9, far: 3, drift: -0.7, fill: [0.6, 0.62], sec: 8, into: true },
  { by: 'other', turn: 66, up: 52, far: 3.6, drift: 1, fill: [0.56, 0.7], sec: 9 },
  { by: 'other', turn: 84, up: -4, far: 4.6, drift: -0.6, fill: [0.58, 0.5], sec: 9 },
];
const NEAR = [420, 560]; // m between the two: it begins below the first and ends above the second
const LENS = [5, 31]; // degrees, half the picture's height
const LEAD = 0.1; // half widths they stand behind the middle: room to fly into
const DEG = Math.PI / 180;
const Y = new Vector3(0, 1, 0), ORIGIN = new Vector3();
const eye = new Vector3(), look = new Vector3(), right = new Vector3(), up = new Vector3(), v = new Vector3(), q = new Quaternion(), m = new Matrix4();
const two = [{ at: new Vector3(), half: 0 }, { at: new Vector3(), half: 0 }];
let clock = 0;

/** True while it has the camera. rig: CinemaCamera, whose snap() begins the film anew. */
export function filmPair(rig, dt, flight, target, camera, k, groundElev) {
  const y = target.ryd ?? target.ry, dx = (flight.pos.x - target.rx) / k, dy = flight.pos.y - y, dz = (flight.pos.z - target.rz) / k, apart = Math.hypot(dx, dy, dz);
  if (!(apart < NEAR[rig.pair ? 1 : 0])) { rig.pair = null; return false; }
  const st = escortShotState; st.clock += dt; st.frame += 1; st.photo = 1; st.sepM = apart; clock += dt;
  if (!rig.pair || !rig._hasLast) rig.pair = { i: 0, t: 0, side: 0 };
  const film = rig.pair; film.t += dt;
  if (film.t > SHOTS[film.i].sec) { film.i = (film.i + 1) % SHOTS.length; film.t = film.side = 0; }
  const shot = SHOTS[film.i], own = shot.by === 'own', flat = Math.hypot(dx, dz) || 1;
  // From the nearer one the camera looks along the line to the farther one, a little to the side.
  const lx = (own ? dx : -dx) / flat, lz = (own ? dz : -dz) / flat, line = Math.atan2(lx, -lz), sun = Math.atan2(st.sun.x, -st.sun.z);
  film.side ||= (Math.cos(line + shot.turn * DEG - sun) >= Math.cos(line - shot.turn * DEG - sun) ? 1 : -1) * (shot.into ? -1 : 1);
  const size = cameraModelSize(flight) ?? { length: flight.cfg.lengthM ?? 16, width: flight.cfg.lengthM ?? 16 }, other = target.fleetType?.spec?.length ?? 30, mine = Math.max(size.length, size.width);
  const turn = line + film.side * (shot.turn + shot.drift * (film.t - shot.sec / 2)) * DEG, rise = shot.up * DEG, far = shot.far * (own ? mine : other) * (1 - 0.006 * film.t);
  eye.set(Math.sin(turn) * Math.cos(rise), Math.sin(rise), -Math.cos(turn) * Math.cos(rise)).multiplyScalar(far); // from the nearer one, true metres
  if (own) eye.set(eye.x + dx, eye.y + dy, eye.z + dz);
  eye.y = Math.max(eye.y, groundElev + 12 - y);
  two[0].at.copy(eye).negate(); two[0].half = other / 2;
  two[1].at.set(dx, dy, dz).sub(eye); two[1].half = mine / 2;
  // The frame round both, measured twice: turning to its middle changes it a little.
  look.copy(two[0].at).normalize().add(v.copy(two[1].at).normalize());
  let lens = 0;
  for (let i = 0; i < 3; i++) {
    look.normalize(); right.crossVectors(look, Y).normalize(); up.crossVectors(right, look);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const { at, half } of two) {
      const d = Math.max(1, at.dot(look)), x = at.dot(right) / d, h = at.dot(up) / d;
      x0 = Math.min(x0, x - half / d); x1 = Math.max(x1, x + half / d); y0 = Math.min(y0, h - (0.3 * half) / d); y1 = Math.max(y1, h + (0.3 * half) / d);
    }
    lens = clamp(Math.max((y1 - y0) / (2 * shot.fill[1]), (x1 - x0) / (2 * shot.fill[0] * camera.aspect)), Math.tan(LENS[0] * DEG), Math.tan(LENS[1] * DEG));
    const goes = Math.sin(target.yaw) * right.x - Math.cos(target.yaw) * right.z;
    look.addScaledVector(right, (x0 + x1) / 2 + goes * LEAD * lens * camera.aspect * (i === 2 ? 1 : 0)).addScaledVector(up, (y0 + y1) / 2);
  }
  const fov = (2 * Math.atan(lens)) / DEG;
  q.setFromRotationMatrix(m.lookAt(ORIGIN, look, Y));
  if (!readReducedMotion()) wander(q, clock, fov * 0.008);
  camera.position.set(target.rx + eye.x * k, y + eye.y, target.rz + eye.z * k);
  toScene(q, getTrueScaleK(), camera.quaternion);
  setNear(camera, CANVAS.near);
  if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
  rig._initialized = rig._hasLast = true; rig._last.copy(flight.pos);
  return true;
}
