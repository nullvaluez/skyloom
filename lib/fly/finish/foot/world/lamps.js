import { smooth } from '../calc.js';

/**
 * The lamps beside the doors near whoever stands there, as light: on the wall they hang on, on steps, lawn, a car in the drive, a face. near-light.js
 * adds them to the finished picture, the nearest with shadows. Which of them, how bright: here. Pure.
 */
export const LAMPS = 5, LAMP_M = 15; // so many at once; m to which one is seen on the ground
export const GLOW = [1.35, 0.84, 0.42]; // a bulb of 60 watts: its colour at luminance .9
/** four lamps in ten go on as one comes up to them (doorstep-glsl.js K_LAMP says the same of the glass). */
export const burns = (lamp, m) => (lamp.waits ? smooth(13, 11.6, m) : 1) * (lamp.there ?? 1);

/** out: LAMPS x [x, y, z, how much], nearest first, absolute; nobody appears or goes at once: the last one's place is worth nothing. */
export function nearLamps(list, eye, k, out) {
  const all = []; for (const l of list ?? []) { const m = Math.hypot(l.x - eye.x, l.z - eye.z) / k; if (m < 45) all.push([m, l]); } all.sort((a, b) => a[0] - b[0]); const last = all.length > LAMPS ? all[LAMPS][0] : 45;
  for (let i = 0; i < LAMPS; i++) { const o = out[i] ??= [0, 0, 0, 0], one = all[i]; if (!one) { o[3] = 0; continue; } const [m, l] = one; o[0] = l.x; o[1] = l.y; o[2] = l.z; o[3] = burns(l, m) * smooth(last, 0.82 * last, m); }
  return out;
}
