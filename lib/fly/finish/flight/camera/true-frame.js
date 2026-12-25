import { Matrix4, Quaternion, Vector3 } from 'three';
import { getComposer } from '../../../step-safe.js';

/**
 * The scene stretches east and north by the Mercator scale k and leaves height alone; ../../../true-scale.js undoes
 * it when the camera composes its matrix. These two turn an attitude in true proportions into the one a camera has
 * to carry for the picture to come out right, and back.
 */
const right = new Vector3();
const up = new Vector3();
const back = new Vector3();
const m = new Matrix4();

function squeeze(q, k, out) {
  right.set(1, 0, 0).applyQuaternion(q);
  back.set(0, 0, 1).applyQuaternion(q);
  right.y *= k;
  back.y /= k;
  right.normalize();
  back.normalize();
  up.crossVectors(back, right);
  return out.setFromRotationMatrix(m.makeBasis(right, up, back));
}
export const toScene = (q, k, out = new Quaternion()) => squeeze(q, k, out);
export const fromScene = (q, k, out = new Quaternion()) => squeeze(q, 1 / k, out);

/** A camera close to something needs a nearer near plane, and the passes that read depth have to hear of it. */
export function setNear(camera, near) {
  if (!camera || camera.near === near) return;
  camera.near = near;
  camera.updateProjectionMatrix();
  getComposer()?.setMainCamera?.(camera);
}
