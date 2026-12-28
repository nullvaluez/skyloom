import { Matrix4, Quaternion, Vector3 } from 'three';
import { DEPTH_MIN } from '../../cockpit/scene-pass.js';
import { flyView } from '../../image/api.js';
import { EYE, nodding } from '../eye.js';

/**
 * How one sees what hangs on oneself: with the game's own eye, but from 5 cm on, in the slice of depth that belongs to the cockpit. True metres from the
 * eye (x east, y up, z south). Read when it is drawn, not before: a photograph draws the same moment many times, through other lenses.
 */
const NEAR = 0.05, FAR = 60;
const { neck: NECK, nods: NODS } = EYE, FACE = [0, EYE.over, -EYE.ahead]; // m: the neck over the shoulders, the eyes over it and before it
const at = new Vector3(), head = new Vector3(), one = new Vector3(1, 1, 1), back = new Quaternion();

/** Where a camera looks, into out: over the land, clockwise from north (straight down it is his brow that says so), and the sine of how far down. k: scene units a metre. over: how he turns head over heels, which his neck knows nothing of. */
export function facing(camera, k, out, over = null) {
  if (over) { const e = still_.makeRotationFromQuaternion(over).premultiply(told(camera, k)).elements; out.yaw = Math.atan2(e[6] * e[1] - e[2], e[10] - e[6] * e[9]); out.down = e[6]; return out; }
  const e = camera.matrixWorldInverse.elements, s = 1 / Math.hypot(e[0], e[1], e[2]), down = (e[6] / k) * s; // told by true metres (true-scale.js)
  out.yaw = Math.atan2(down * e[1] * s - e[2] * s, e[10] * s - down * e[9] * s); out.down = down; return out;
}
const still_ = new Matrix4(), told_ = new Matrix4(), told = (camera, k) => { const e = camera.matrixWorldInverse.elements, s = 1 / Math.hypot(e[0], e[1], e[2]); return told_.set(e[0] * s, (e[4] / k) * s, e[8] * s, 0, e[1] * s, (e[5] / k) * s, e[9] * s, 0, e[2] * s, (e[6] / k) * s, e[10] * s, 0, 0, 0, 0, 1); };
/** m over the land from the neck to the eyes of one who looks so far down (the sine): what see() makes of it. */
export const reach = (down) => FACE[1] * down - FACE[2] * Math.sqrt(Math.max(0, 1 - down * down)) + NODS[0] * nodding(down);
/** And how much higher than the neck they are. */
export const rise = (down) => FACE[1] * Math.sqrt(Math.max(0, 1 - down * down)) + FACE[2] * down + NODS[1] * nodding(down);

/** The game's projection with a depth of its own. */
function near(out, projection, reversed) {
  const p = projection.elements, d = FAR - NEAR;
  return out.set(p[0], 0, p[8], 0, 0, p[5], p[9], 0, 0, 0, reversed ? NEAR / d : -(FAR + NEAR) / d, ((reversed ? 1 : -2) * NEAR * FAR) / d, 0, 0, -1, 0);
}

export function createLens(reversed) {
  const view = new Matrix4(), still = new Matrix4(), shaken = new Matrix4(), world = new Matrix4();
  return {
    world, eye: new Vector3(), look: new Vector3(), viewProj: new Matrix4(),
    forMover: { view, projection: still, depthRange: [DEPTH_MIN, 1] },
    /** pos: the shoulders, absolute; turn: of what hangs on them, true frame; k: scene units a metre; own: these are one's own eyes, looking out of this harness, so far from where the neck has them (m: a blow, or he leans out), or null; inWorld: with the depth of the world, not in the cabin's slice; over: he turns head over heels, and all that hangs on him with him, about his eyes. */
    see(camera, anchor, k, pos, turn, own = null, inWorld = false, over = null) {
      const e = camera.matrixWorldInverse.elements;
      view.set(e[0], e[4] / k, e[8], 0, e[1], e[5] / k, e[9], 0, e[2], e[6] / k, e[10], 0, 0, 0, 0, 1); // the scene is wider than high by k; the camera makes up for it (true-scale.js)
      const s = 1 / Math.hypot(e[0], e[1], e[2]);
      if (Math.abs(s - 1) > 1e-6) for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) view.elements[i] *= s;
      at.set((pos.x - camera.position.x - anchor.x) / k, pos.y - camera.position.y, (pos.z - camera.position.z - anchor.z) / k);
      if (over) view.multiply(still_.makeRotationFromQuaternion(over)); // as if he did not
      if (own) { // the head leans over with the shoulders, or in a steep turn it would be in the risers; what the load has pushed it down stays
        const v = view.elements, neck = head.set(FACE[1] * v[1] + FACE[2] * v[2], FACE[1] * v[5] + FACE[2] * v[6], FACE[1] * v[9] + FACE[2] * v[10]);
        const nods = nodding(v[6]), fx = v[6] * v[1] - v[2], fz = v[6] * v[9] - v[10], f = 1 / Math.max(1e-6, Math.hypot(fx, fz)); neck.x += NODS[0] * nods * fx * f; neck.y += NODS[1] * nods; neck.z += NODS[0] * nods * fz * f; const sag = Math.min(0.16, Math.max(0, at.y + NECK + neck.y));
        at.copy(neck).negate(); neck.set(0, NECK, 0).applyQuaternion(turn); at.sub(neck).y += sag; at.x -= own.x; at.y -= own.y; at.z -= own.z;
      }
      world.compose(at, turn, one);
      if (inWorld) shaken.copy(camera.projectionMatrix); else near(shaken, camera.projectionMatrix, reversed); near(still, flyView.frame ? flyView.projection : camera.projectionMatrix, reversed);
      this.viewProj.multiplyMatrices(shaken, view).multiply(world);
      back.copy(turn).invert();
      this.eye.copy(at).negate().applyQuaternion(back);
      this.look.set(-view.elements[2], -view.elements[6], -view.elements[10]).applyQuaternion(back);
      if (over) { world.premultiply(still_); view.copy(told(camera, k)); } // the same picture, but told where he really is
      return this;
    },
  };
}
