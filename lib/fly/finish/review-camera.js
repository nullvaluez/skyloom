import { Matrix4, Vector3 } from 'three';
import { graphicsReviewOn } from '../satellite-visuals.js';

/**
 * FINISH LINE review camera, only with ?graphicsReview=1. scripts/finish/shoot.cjs
 * sets window.__reviewCamera = { az, el, dist, fov } and the camera holds that
 * place round the aircraft while the game keeps running. Degrees and true
 * metres; az 0 is behind the aircraft, 90 its right side, 180 head on.
 */
const target = new Vector3();
const up = new Vector3(0, 1, 0);
const m = new Matrix4();
if (graphicsReviewOn()) window.__reviewCameraHook = true;

/** Call with the camera in absolute scene coordinates; k = scene units per true metre. */
export function reviewCamera(camera, flight, k) {
  const o = graphicsReviewOn() ? window.__reviewCamera : null;
  if (!o) return;
  const a = flight.heading - (o.az * Math.PI) / 180;
  const el = (o.el * Math.PI) / 180;
  target.copy(flight.view?.pos ?? flight.pos);
  if (o.up) target.y += o.up;
  camera.position.set(
    target.x - Math.sin(a) * Math.cos(el) * o.dist * k,
    target.y + Math.sin(el) * o.dist,
    target.z + Math.cos(a) * Math.cos(el) * o.dist * k,
  );
  camera.quaternion.setFromRotationMatrix(m.lookAt(camera.position, target, up));
  const fov = o.fov ?? 42;
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}
