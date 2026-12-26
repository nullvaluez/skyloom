import { Color, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, PerspectiveCamera, Scene, WebGLRenderTarget } from 'three';
import { cameraModelSize } from '../../camera-framing.js';
import { getTrueScaleK } from '../../true-scale.js';
import { cockpitFrame } from '../cockpit/scene-pass.js';
import { frameData } from '../image/frame-block.js';
import { linked, shown } from '../pace/when-linked.js';
import { addStage } from '../image/stages.js';
import { JET_UNIT } from './sun-glsl.js';

/**
 * The player's own aircraft in a wall of glass. While something taller stands
 * beside it, the aircraft is drawn once more, small and alone, from where such a
 * wall lets the eye see it: from the eye's own place, mirrored in a plane along the
 * flight path. A mirrored ray that comes near the aircraft looks it up there
 * (town-glass.js). The wall on the other side takes the same picture turned round.
 */
const SIZE = 512, NEAR_M = 200, LOOK_S = 0.2, FADE_S = 0.5;

/** done(): the maps of the sun are for our own world again (sun.js). */
export function createMirrorJet(gl, runtime, done) {
  const target = new WebGLRenderTarget(SIZE, SIZE, { type: HalfFloatType, samples: 4, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  const lens = Object.assign(new PerspectiveCamera(), { matrixAutoUpdate: false, matrixWorldAutoUpdate: false }), stage = Object.assign(new Scene(), { matrixWorldAutoUpdate: false });
  const ctx = gl.getContext(), was = new Color(), { jet } = frameData;
  let side = 1, away = 0, asked = -1, seen = 0, lights = null;
  target.texture.name = 'fly-mirror-jet';

  /** The nearest thing beside the aircraft that is taller than it: on which side, how far off. */
  function look({ pos, heading }, k) {
    const x = Math.cos(heading), z = Math.sin(heading); away = 0;
    let near = NEAR_M;
    for (const c of runtime.satBuildings?.queryColumns?.(pos.x, pos.z, NEAR_M * k, Infinity, false, pos.y + 4) ?? []) {
      const a = ((c.x - pos.x) * x + (c.z - pos.z) * z) / k, gap = Math.max(6, Math.abs(a) - c.r / k);
      if (gap < near) { near = away = gap; side = a < 0 ? -1 : 1; }
    }
  }
  /** Lens and block for a wall `away` metres to the side. All in true metres from the aircraft; the scene is k times as wide as it is high. */
  function aim(camera, at, heading, size, k) {
    const X = [Math.cos(heading), 0, Math.sin(heading)], c = camera.matrixWorld.elements, eye = [(c[12] - at[12]) / k, c[13] - at[13], (c[14] - at[14]) / k];
    const over = 2 * (eye[0] * X[0] + eye[2] * X[2] - side * away), M = eye.map((v, i) => v - over * X[i]), far = Math.hypot(...M), B = M.map((v) => v / far), flat = Math.hypot(B[0], B[2]) || 1;
    const R = [B[2] / flat, 0, -B[0] / flat], U = [B[1] * R[2], B[2] * R[0] - B[0] * R[2], -B[1] * R[0]];
    lens.fov = (2 * Math.atan(size / 2 / far) * 180) / Math.PI; lens.near = Math.max(1, far - size) * k; lens.far = (far + size) * k;
    if (gl.capabilities.reversedDepthBuffer) lens._reversedDepth = true;
    lens.updateProjectionMatrix();
    lens.matrixWorld.set(R[0], U[0], B[0], at[12] + M[0] * k, R[1] / k, U[1] / k, B[1] / k, at[13] + M[1], R[2], U[2], B[2], at[14] + M[2] * k, 0, 0, 0, 1);
    lens.matrixWorldInverse.copy(lens.matrixWorld).invert();
    jet.set([size, ...R, Math.min(1, seen), ...U, heading], 3);
  }

  const leave = addStage({
    name: 'aircraft in the glass', order: 330, // the world is drawn, so its matrices are this frame's; the glass of the next one looks here
    run({ scene, camera, view }) {
      const { flight } = runtime, rig = flight?.playerRig, k = getTrueScaleK(), now = performance.now() / 1000;
      const there = !!rig?.visible && !cockpitFrame.current && frameData.fieldUp[2] > 0;
      if (!there) { seen = jet[7] = 0; return; }
      if (now - asked > LOOK_S) { asked = now; look(flight, k); }
      seen = Math.min(1, Math.max(0, seen + (away ? view.dt : -view.dt) / FADE_S));
      if (!seen) { jet[7] = 0; lights = null; return; }
      const size = cameraModelSize(flight), { environment, environmentIntensity, environmentRotation } = scene;
      aim(camera, rig.matrixWorld.elements, flight.heading, 1.35 * Math.max(size?.length ?? 20, size?.width ?? 14), k); // its nose stands nearer to that eye than its middle
      if (!lights) { lights = []; scene.traverse((o) => { if (o.isLight) lights.push(o); }); }
      Object.assign(stage, { environment, environmentIntensity, environmentRotation, children: [...lights, rig] });
      if (!linked(gl, shown(stage), lens, target, stage)) { stage.children = []; jet[7] = 0; return; }
      const { autoClear } = gl, alpha = gl.getClearAlpha(); gl.getClearColor(was);
      gl.setRenderTarget(target); gl.setClearColor(0, 0); gl.clear(true, true, false); gl.autoClear = false;
      try { gl.render(stage, lens); } finally { gl.autoClear = autoClear; gl.setClearColor(was, alpha); stage.children = []; done(); }
      gl.state.activeTexture(ctx.TEXTURE0 + JET_UNIT); ctx.bindTexture(ctx.TEXTURE_2D, gl.properties.get(target.texture).__webglTexture);
    },
  });
  return { target, lens, get seen() { return seen; }, dispose() { leave(); jet[7] = 0; target.dispose(); } };
}
