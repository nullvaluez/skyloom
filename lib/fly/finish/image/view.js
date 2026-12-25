import { Matrix4, Vector2, Vector3 } from 'three';
import { getBend } from '../../toy-world/world-bend.js';
import { getTrueScaleK } from '../../true-scale.js';
import { frameData } from './frame-block.js';

/**
 * What the camera sees this frame and saw last frame. Eyes are absolute scene
 * positions in doubles, so a move of the floating origin cancels by itself.
 * Matrices are three's own, without jitter; only stages up to the rebuild draw
 * with projectionJittered.
 */
export const flyView = {
  frame: 0, dt: 0, eye: new Vector3(), prevEye: new Vector3(),
  view: new Matrix4(), projection: new Matrix4(), projectionJittered: new Matrix4(),
  jitter: new Vector2(), renderW: 1, renderH: 1, outW: 1, outH: 1, scale: 1, cut: true,
};

const halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
// The 16 cells of a 4x4 tile, ordered so that a pixel's thresholds are spread evenly over any few frames.
const CELLS = Array.from({ length: 16 }, (_, f) => {
  const want = ((f & 1) << 3) | ((f & 2) << 1) | ((f & 4) >> 1) | ((f & 8) >> 3);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((((x ^ y) & 1) << 3 | (y & 1) << 2 | ((x ^ y) & 2) | (y & 2) >> 1) === want) return [x, y];
});

const state = () => ({ M: new Float32Array(9), V: new Float32Array(9), p: [1, 1, 0, 0], z: [0, 0], centre: [0, 0], k: 0, jitter: [0, 0], w: 1, h: 1 });
/** This frame's and last frame's numbers for the rebuild; see resolve.js. */
export const viewPair = { now: state(), was: state() };
const linear = (out, m) => { for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) out[c * 3 + r] = m.elements[c * 4 + r]; };
/** Many samples meet in a pixel, so textures may be sharper than one sample would bear. */
export const sampling = { bias: -0.8 };
const forward = new Vector3(), prevForward = new Vector3(), inverse = new Matrix4();
let index = 0, seconds = 0, cutWanted = 'first frame', lastCut = 'none';
export const lastCutReason = () => lastCut;

/** Drop the history: the next picture has nothing to do with the last one. */
export function cutHistory(reason = 'asked') { cutWanted = reason; }

/** Start of the frame's drawing. `still` >= 0 asks for that sample of a held picture. */
export function beginView(camera, anchor, dt, size, still = -1) {
  const v = flyView, { now, was } = viewPair, d = frameData;
  camera.updateMatrixWorld();
  viewPair.now = was; viewPair.was = now;
  const n = viewPair.now, w = viewPair.was;
  v.prevEye.copy(v.eye);
  v.eye.set(camera.position.x + anchor.x, camera.position.y, camera.position.z + anchor.z);
  v.view.copy(camera.matrixWorldInverse); v.projection.copy(camera.projectionMatrix); inverse.copy(camera.projectionMatrixInverse);
  linear(n.M, camera.matrixWorld); linear(n.V, camera.matrixWorldInverse);
  const p = camera.projectionMatrix.elements, b = getBend();
  n.p = [p[0], p[5], p[8], p[9]]; n.z = camera.reversedDepth ? [p[10], p[14]] : [(p[10] - 1) / 2, p[14] / 2];
  n.centre = [b.cx + anchor.x, b.cz + anchor.z]; n.k = b.k; n.w = size.renderW; n.h = size.renderH;
  Object.assign(v, size); v.dt = dt; v.frame = (v.frame + 1) % 1024; seconds = (seconds + dt) % 3600;

  // A jump of the eye or a turn no aircraft flies is a cut, whoever made it.
  prevForward.copy(forward); forward.set(-n.M[6], -n.M[7], -n.M[8]).normalize();
  const moved = v.eye.distanceTo(v.prevEye);
  if (moved > Math.max(50, 4000 * Math.max(dt, 0.016)) * getTrueScaleK() || forward.dot(prevForward) < 0.9) cutWanted ??= 'jump';
  v.cut = !!cutWanted; if (v.cut) { lastCut = cutWanted; index = 0; }
  cutWanted = null;

  const phases = Math.max(16, Math.ceil(8 / (size.scale * size.scale))), i = (still >= 0 ? still : index++ % phases) + 1;
  v.jitter.set(halton(i, 2) - 0.5, halton(i, 3) - 0.5);
  n.jitter = [v.jitter.x, v.jitter.y];
  v.projectionJittered.copy(v.projection);
  v.projectionJittered.elements[8] += (2 * v.jitter.x) / size.renderW;
  v.projectionJittered.elements[9] += (2 * v.jitter.y) / size.renderH;

  const cell = CELLS[v.frame & 15], px = 2 / p[5];
  d.time[0] = seconds; d.time[1] = v.frame; d.time[2] = dt; d.time[3] = Math.log2(size.scale) + sampling.bias;
  d.dither[0] = cell[0]; d.dither[1] = cell[1]; d.dither[2] = (v.frame * 0.6180339887) % 1;
  d.res[0] = size.renderW; d.res[1] = size.renderH; d.res[2] = size.outW; d.res[3] = size.outH;
  d.jitter[0] = n.jitter[0]; d.jitter[1] = n.jitter[1]; d.jitter[2] = w.jitter[0]; d.jitter[3] = w.jitter[1];
  d.eye[0] = camera.position.x; d.eye[1] = camera.position.y; d.eye[2] = camera.position.z; d.eye[3] = getTrueScaleK();
  d.anchor[0] = anchor.x % 45056; d.anchor[1] = anchor.z % 45056;
  d.bend[0] = camera.position.x - b.cx; d.bend[1] = camera.position.z - b.cz; d.bend[2] = b.k;
  d.flags[1] = px / size.outH; d.flags[2] = 2 ** d.time[3];
}

/** From the rebuild on everything is drawn once, at output size: no moving patterns, no sharper mips. */
export function outputPhase() {
  const d = frameData;
  d.time[3] = 0; d.flags[2] = 1; d.dither.fill(0); d.jitter.fill(0);
  d.res[0] = d.res[2]; d.res[1] = d.res[3];
}

/** How far the picture being drawn is shifted, in uv. A pass with a history of its own keeps that still and reads it at uv + shake. */
export const shake = new Vector2();

/** Draw with jitter from here ... */
export function jitterOn(camera) {
  shake.set(flyView.jitter.x / flyView.renderW, flyView.jitter.y / flyView.renderH);
  camera.projectionMatrix.copy(flyView.projectionJittered);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
/** ... to here. Labels, picking and shadow fits never see it. */
export function jitterOff(camera) {
  shake.set(0, 0);
  camera.projectionMatrix.copy(flyView.projection);
  camera.projectionMatrixInverse.copy(inverse);
}
/** A lens of its own, such as a cockpit's, must shake with the picture: puts this frame's jitter into a projection or view-projection matrix. */
export function jitterMatrix(m) {
  const e = m.elements, x = (-2 * flyView.jitter.x) / flyView.renderW, y = (-2 * flyView.jitter.y) / flyView.renderH;
  for (let c = 0; c < 16; c += 4) { e[c] += x * e[c + 3]; e[c + 1] += y * e[c + 3]; }
  return m;
}
