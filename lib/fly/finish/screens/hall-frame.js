import { Matrix4, Vector3 } from 'three';
import { CANVAS } from '../../fly-constants.js';
import { projectModelMatrix } from '../../render-scale.js';
import { aircraftFacts } from '../aircraft/manifest.js';

/**
 * Where the hall stands: round the parked aircraft, its floor under the wheels, the nose toward -z of the stage frame.
 * While browsing the rear door looks at the place, so the frame is turned half round from the launch heading.
 * Absolute scene coordinates; subtract the origin's anchor to draw.
 */
export function hallFrame(out, pos, headingRad, k, clearanceM) {
  projectModelMatrix(out.makeRotationY(-headingRad), k);
  return out.setPosition(pos.x, pos.y - clearanceM, pos.z);
}

/** Which hall an aircraft stands in: half width and height of the doors, the ends (z), and the size of a shot against a 20 m aircraft. */
export function hallSize(id) {
  const { lengthM, spanM } = aircraftFacts(id);
  const big = lengthM > 30 || spanM > 30;
  return { big, name: big ? 'hall-l' : 'hall-s', room: big ? [42, 19.5, 48, -52] : [18, 8.8, 20, -22], scale: Math.max(lengthM, 0.8 * spanM) / 20 };
}

/**
 * Views, stage frame: eye, look, vertical field of view, and how far right of the middle the aircraft stands (half heights).
 * The nose points at the words and the open door stands behind the tail, so the words have the dark wall for ground.
 * `L`: for the large hall as it is.
 */
export const HALL_SHOTS = {
  quarter: { eye: [-7.2, 2.6, -18.6], look: [0.2, 2.3, 1.5], fov: 32, nx: 0.55 },
  quarterL: { eye: [-27, 6.5, -47], look: [3, 6.5, 4], fov: 33, nx: 0.55 },
  front: { eye: [-1.6, 1.5, -19], look: [0, 2, 0], fov: 26, nx: 0.55 },
  side: { eye: [-17.5, 2, 1], look: [0, 2.2, 0.6], fov: 33, nx: 0.5 },
  rear: { eye: [1.4, 4.2, 15.5], look: [-0.2, 2.9, -6], fov: 40, nx: 0 },
  canopy: { eye: [-3.4, 2.9, -6.5], look: [0, 2.4, -3.2], fov: 24, nx: 0.55 },
  field: { eye: [-6, 1.7, -13], look: [4, 3.5, 40], fov: 46, nx: 0.55 },
};

const LEFT = -0.36; // of a half height from the middle: there the words end
const RIGHT = 1.62; // and there a 16:9 screen
/**
 * The same shot for any aircraft: far enough that nose, tail, tips and fin find room between the words and the edge, and
 * as far to the side as that takes. `scale` is the size against a 20 m aircraft, `front` the end of the hall behind the
 * camera: from there on the lens gives way. A wide screen has more room on the right: there the largest stand larger, and no lens opens so far
 * that one looks out past the end of the wall.
 */
export function fitShot(shot, facts, scale, front, aspect = 16 / 9) {
  const right = Math.max(RIGHT, 0.82 * aspect), widest = aspect > 2.5 ? 41 : 46;
  const at = facts.clearanceM, l = facts.lengthM / 2, w = facts.spanM / 2;
  const prop = facts.prop ? facts.prop.radius : 0;
  const points = [[0, at, -l], [0, at, l], [w, at, 0.15 * l], [-w, at, 0.15 * l], [0, at + 0.7 * facts.heightM, 0.8 * l], [prop, at, -0.8 * l], [-prop, at, -0.8 * l]];
  const look = shot.look.map((c) => c * scale);
  const most = Math.max(scale, (front + 2) / shot.eye[2]);
  let dist = scale, fov = shot.fov;
  for (let i = 0; i < 14; i++) {
    const eye = v.set(shot.eye[0], shot.eye[1] - 2, shot.eye[2]).multiplyScalar(dist);
    eye.y += 2;
    m.lookAt(eye, target.set(...look), up);
    m.setPosition(eye).invert();
    const t = Math.tan((fov * Math.PI) / 360);
    let a = Infinity, b = -Infinity;
    for (const p of points) {
      corner.set(...p).applyMatrix4(m);
      const x = corner.x / Math.max(1, -corner.z) / t;
      a = Math.min(a, x);
      b = Math.max(b, x);
    }
    const wide = (b - a) / (right - LEFT);
    if (wide <= 1 || i === 13) return { dist, fov, nx: Math.max(LEFT - a, Math.min(shot.nx, right - b)) };
    if (dist < most) dist = Math.min(most, dist * Math.min(1.25, wide));
    else fov = Math.min(widest, fov * Math.min(1.12, wide));
  }
}

/**
 * The side of the aircraft through a long lens, from the nose back: name, canopy and insignia against the dark wall. No
 * door and no window stands in this picture, so the hall can turn half round behind it (hall-stage.js).
 */
export function flankShot({ lengthM, spanM }, { big, room: [half, , , front] }, aspect) {
  const away = Math.min(half - 3, spanM / 2 + (big ? 14 : 9)); // clear of the wing
  const nose = 0.54 * lengthM;
  // As far back along the aircraft as the front door stays outside the left edge.
  const reach = Math.min(0.37 * lengthM, (-front - 1 - nose) / ((away + half) / away - 1), 0.5 * aspect * (big ? 13 : 4.4));
  const t = reach / away / aspect; // half the height of the picture at one metre
  const wall = big ? 48 : 22, sill = big ? 12 : 5.4; // the side wall, and where its windows begin
  const y = big ? 6.2 : 2.5;
  const down = Math.max(0.02, Math.atan(t) - Math.atan((sill - 0.3 - y) / (away + wall)));
  return { eye: [-away, y, reach - nose], look: [0, y - Math.tan(down) * away, reach - nose], fov: (Math.atan(t) * 360) / Math.PI, nx: 0 };
}

const m = new Matrix4();
const v = new Vector3();
const corner = new Vector3();
const up = new Vector3(0, 1, 0);
const target = new Vector3();
/** Put the camera on a shot. `frame` as from hallFrame; the camera takes absolute scene coordinates. */
export function hallCamera(camera, frame, shot) {
  camera.position.set(...shot.eye).applyMatrix4(frame);
  target.set(...shot.look).applyMatrix4(frame);
  camera.quaternion.setFromRotationMatrix(m.lookAt(camera.position, target, v.set(0, 1, 0)));
  camera.fov = shot.fov;
  camera.near = shot.near ?? CANVAS.near; // the terrain measures its tiles by it: close only where something is close
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8] -= shot.nx / camera.aspect;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
