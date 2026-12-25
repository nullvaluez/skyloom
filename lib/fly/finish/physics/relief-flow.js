import { smooth } from '../flight/core.js';

/**
 * Wind over the shape of the land, from its height at a few points along the wind. A wave of the ground of length l
 * moves the air above it, and that motion fades as exp(-2 pi z / l) (potential flow). So the slope is taken at four
 * scales, each keeps only what the next larger one does not see, and each fades over its own height.
 * Behind an edge too steep to follow the flow lets go: below a line that falls 1 in 7 from the crest the wind turns
 * back, and the edge of that wedge tumbles.
 */
export const SCALES = Object.freeze([60, 180, 540, 1620]); // m
const FADE = 0.95; // height of a scale's reach over the scale

/** Rise of the air per metre of wind at height agl over the point in the middle. down[i], up[i]: ground SCALES[i] downwind and upwind. */
export function slopeOfAir(up, down, agl) {
  let total = 0;
  let next = 0;
  for (let i = SCALES.length - 1; i >= 0; i--) {
    const slope = (down[i] - up[i]) / (2 * SCALES[i]);
    total += (slope - next) * Math.exp(-Math.max(0, agl) / (FADE * SCALES[i]));
    next = slope;
  }
  // A wall turns the wind up, it does not speed it up without end.
  return total / Math.sqrt(1 + total * total);
}

/** How deep a point at height y sits in the lee of what stands upwind, 0..1. here: the ground below it. Writes the size of the obstacle to out.size. */
export function shelter(up, here, y, out) {
  let deep = 0;
  out.size = 0;
  for (let i = 0; i < SCALES.length; i++) {
    const d = SCALES[i];
    const crest = up[i] - here;
    if (crest < 15) continue;
    const steep = smooth(0.22, 0.6, crest / d); // a gentle hill has no wake
    const line = up[i] - d / 7; // the top of the wake, where this point stands
    const k = steep * smooth(-0.12 * crest, 0.25 * crest, line - y);
    if (k > deep) {
      deep = k;
      out.size = crest;
    }
  }
  return deep;
}
