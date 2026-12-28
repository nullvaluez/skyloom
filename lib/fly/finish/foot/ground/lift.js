import { Vector4 } from 'three';

/**
 * The land round whoever is out of the aircraft stands higher than the terrain by a kerb, and only its streets lie on it. So the terrain
 * need not know of any of this: a sheet with relief lies over it (sheet.js), and what stands on lawns and drives is raised by as much.
 */
export const KERB = 0.13, TURF = 0.036, OVER = 0.015; // m: a kerb, blades of a mown lawn over the level of the walks, the road over the terrain
export const LIFT = KERB + OVER, RIM = [0.62, 0.9]; // share of the reach where the land goes down to the terrain again
/** Share of the lift that somebody on a street gives back: beyond the gutter it lies 3 cm over the terrain. */
export const ROAD = 1 - (OVER + 0.018) / LIFT;
/** Reach (whole scene units) and how much of the lift there is (0..1), as one number: the free one of the height maps (uWfGround.w, wild/forest-ground.js). */
export const packed = (reach, share) => (share > 0 ? Math.max(1, Math.floor(reach)) + 0.99 * Math.min(1, share) : 0);
export const RAISE_GLSL = /* glsl */ `
/** m the land stands higher than the terrain, d scene units from the eye. */
float wfRaise(float d) { return uWfGround.w > 0. ? ${LIFT.toFixed(4)} * fract(uWfGround.w) / .99 * (1. - smoothstep(${RIM[0]}, ${RIM[1]}, d / floor(uWfGround.w))) : 0.; }
`;
/** Middle x z (scene), reach (scene units), metres. All zero while everybody sits. */
export const FOOT_LIFT = { value: new Vector4(0, 0, 1, 0) };
export const LIFT_GLSL = /* glsl */ `
#ifndef FOOT_LIFT
#define FOOT_LIFT
uniform vec4 uFootLift;
/** How much higher than the terrain the land stands at p (scene x z), metres; streets keep the terrain. */
float footLift(vec2 p) { return uFootLift.w > 0. ? uFootLift.w * (1. - smoothstep(${RIM[0]}, ${RIM[1]}, distance(p, uFootLift.xy) / uFootLift.z)) : 0.; }
#endif
`;
/** The same for the processor: x z in the scene. */
export function liftAt(x, z) {
  const v = FOOT_LIFT.value; if (!(v.w > 0)) return 0;
  const t = Math.min(1, Math.max(0, (Math.hypot(x - v.x, z - v.y) / v.z - RIM[0]) / (RIM[1] - RIM[0]))); return v.w * (1 - t * t * (3 - 2 * t));
}
