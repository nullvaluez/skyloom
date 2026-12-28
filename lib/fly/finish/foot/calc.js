/** What all of foot calculates with. Pure: true metres and seconds, x east, y up, z south; heading 0 is north, clockwise. */
export const G = 9.80665;
export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** 0 to 1, at rest at both ends in speed and in push. */
export const soft = (t) => { const x = clamp(t, 0, 1); return x * x * x * (x * (6 * x - 15) + 10); };
export const lag = (x, to, rate, dt) => x + (to - x) * (1 - Math.exp(-rate * dt));
export const slew = (v, to, step) => v + clamp(to - v, -step, step);
export const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
/** From one direction to another the short way. */
export const turn = (a, b, s) => a + wrap(b - a) * s;
