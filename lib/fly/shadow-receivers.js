import { Frustum, Matrix4, Vector3 } from 'three';

// A directional shadow travels along the light's forward ray. If a caster
// is outside a camera plane and the ray points farther out, no point of its
// shadow can reach the visible side. Keep every other caster, including ones
// outside the camera which cast INTO the view.
const projections = new WeakMap();

export function visibleShadowReceivers(camera, shadowCamera, frameNumber, mapWidth) {
  if (!camera?.isPerspectiveCamera || !shadowCamera?.isOrthographicCamera || !(mapWidth > 16)) return null;
  let view = projections.get(shadowCamera);
  if (!view) {
    view = { camera: null, frame: -1, matrix: new Matrix4(), frustum: new Frustum(), ray: new Vector3(), planes: [], pad: 0 };
    projections.set(shadowCamera, view);
  }
  if (view.camera === camera && view.frame === frameNumber && frameNumber !== undefined) return view;
  view.camera = camera;
  view.frame = frameNumber;
  view.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  view.frustum.setFromProjectionMatrix(view.matrix, camera.coordinateSystem, camera.reversedDepth);
  shadowCamera.getWorldDirection(view.ray);
  view.planes.length = 0;
  for (const plane of view.frustum.planes) {
    if (plane.normal.dot(view.ray) < -1e-5) view.planes.push(plane);
  }
  // Four filter texels plus the world-space normal bias protect the edge.
  view.pad = 2 + 4 * (shadowCamera.right - shadowCamera.left) / mapWidth;
  return view;
}

export function canCastIntoView(box, view) {
  for (const plane of view.planes) {
    const n = plane.normal;
    const distance = plane.constant + n.x * (n.x > 0 ? box.max.x : box.min.x)
      + n.y * (n.y > 0 ? box.max.y : box.min.y) + n.z * (n.z > 0 ? box.max.z : box.min.z);
    if (distance < -view.pad) return false;
  }
  return true;
}
