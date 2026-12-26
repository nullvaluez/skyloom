import { Camera, Color, Matrix4 } from 'three';

/**
 * Pictures the hall needs besides the one on the screen: its mirror in the floor, the light at the aircraft, the
 * aircraft as the lamps and the sun see it. All from places given in the stage frame (metres), whatever the map's scale.
 */
const color = new Color();
const EMPTY = new Color(0, 0, 0);

export function stageView() {
  const cam = new Camera();
  cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false;
  cam.reversed = (on) => { cam._reversedDepth = on; }; // three would ask a plain camera to rebuild its projection
  return cam;
}

/** view: stage frame -> camera. group: the object whose matrixWorld is stage -> scene. */
const inv = new Matrix4();
export function aim(cam, view, group) {
  cam.matrixWorldInverse.multiplyMatrices(view, inv.copy(group.matrixWorld).invert());
  cam.matrixWorld.copy(cam.matrixWorldInverse).invert();
}

/** Draw `what` (a scene or a group) into `target`, cleared to nothing, and leave the renderer as it was. */
export function drawAside(gl, what, cam, target, face = 0, depthOnly = false) {
  const { autoClear } = gl, shadows = gl.shadowMap.autoUpdate, needs = gl.shadowMap.needsUpdate, before = gl.getRenderTarget(), alpha = gl.getClearAlpha();
  gl.getClearColor(color);
  gl.shadowMap.autoUpdate = gl.shadowMap.needsUpdate = false;
  gl.autoClear = false;
  cam.reversed?.(gl.state.buffers.depth.getReversed());
  gl.setRenderTarget(target, face);
  gl.setClearColor(EMPTY, 0);
  gl.state.buffers.color.setMask(true);
  gl.state.buffers.depth.setMask(true);
  // PACE strips color writes from depth shaders. A depth texture on a
  // WebGLRenderTarget still has a color attachment unless we disable it here.
  const context = depthOnly ? gl.getContext() : null;
  if (depthOnly) context.drawBuffers([context.NONE]);
  try {
    gl.clear(!depthOnly, true, false);
    gl.render(what, cam);
  } finally {
    if (depthOnly) context.drawBuffers([context.COLOR_ATTACHMENT0]);
    gl.setRenderTarget(before);
    gl.setClearColor(color, alpha);
    gl.shadowMap.autoUpdate = shadows;
    gl.shadowMap.needsUpdate = needs;
    gl.autoClear = autoClear;
  }
}
