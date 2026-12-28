import { Color } from 'three';
import { RenderPass } from 'postprocessing';

/** The cockpit the world render draws this frame: { depth(gl, target), color(gl, target) }, or null outside the seat. outside: true for what a pilot sees of himself out of the aircraft (foot/kit/). */
export const cockpitFrame = { current: null };

/** Depth at or above this is cockpit (reversed depth: 1 at the eye, 0 far away). The world keeps the rest. */
export const DEPTH_MIN = 0.97;
/** Run a draw inside the cockpit's own slice of the depth buffer. */
export function inBand(gl, draw) {
  const ctx = gl.getContext();
  if (gl.capabilities.reversedDepthBuffer) ctx.depthRange(DEPTH_MIN, 1);
  else ctx.depthRange(0, 1 - DEPTH_MIN);
  try { draw(); } finally { ctx.depthRange(0, 1); }
}

const clearColor = new Color();
/**
 * Cockpit depth first, so the hidden part of the world is never shaded; cockpit colour after the world,
 * because three paints its sky background without a depth test.
 */
export class CockpitScenePass extends RenderPass {
  render(gl, input, output, dt, stencil) {
    const cockpit = cockpitFrame.current;
    if (!cockpit) { super.render(gl, input, output, dt, stencil); return; }
    const { scene, clearPass } = this;
    const { background } = scene;
    const { autoClear } = gl;
    // three clears again inside render(): on autoClear, and always for a colour background.
    if (background?.isColor) { gl.getClearColor(clearColor); gl.setClearColor(background, 1); scene.background = null; }
    clearPass.render(gl, input);
    gl.autoClear = false;
    clearPass.enabled = false;
    try {
      cockpit.depth(gl, input);
      super.render(gl, input, output, dt, stencil);
      cockpit.color(gl, input);
    } finally {
      clearPass.enabled = true;
      gl.autoClear = autoClear;
      if (background?.isColor) { scene.background = background; gl.setClearColor(clearColor, 1); }
    }
  }
}
