/**
 * What a shell is made of: 24 numbers, written once; stars-glsl.js computes every star of it from the time. Sizes as they are
 * sold over the counter in Ohio or Holland, and as cities fire them. Pure.
 */
export const LANES = 24; // six texels: place and moment of the break; speed, drag, burning, how unevenly; tail, glitter, shape, seed; first colour, stars; second colour, when it changes; the way up: lean x z, height, seconds
export const SHAPE = { ball: 0, ring: 1, palm: 2, mine: 3, cross: 4, fountain: 5, comet: 6, bang: 7, strobe: 8, crackle: 9, fall: 10 };

/** Light of burning salts, linear. Copper blue is dim, magnesium is hard, charcoal is warm. */
export const SALT = {
  red: [2.1, 0.09, 0.05], green: [0.14, 1.5, 0.13], blue: [0.07, 0.24, 1.9], violet: [1.05, 0.16, 1.4], amber: [1.4, 0.62, 0.07], lemon: [0.98, 0.78, 0.12],
  white: [1.5, 1.42, 1.32], silver: [1.15, 1.12, 1.1], gold: [1, 0.5, 0.13], brocade: [1.1, 0.64, 0.24], pink: [1.6, 0.4, 0.5], aqua: [0.2, 1.1, 0.95], ember: [0.75, 0.22, 0.035],
};

/**
 * What stands on the label: shape, stars, seconds they burn and how unevenly, seconds a tail glows, how finely it glitters,
 * two colours and when one turns into the other (below 0: so large a share of the stars makes a smaller shell of the second colour inside the first; 2 + a share: it wanders through the shell from one side), how bright, drag (1/m, else by size), seconds of the way up (else by height).
 */
export const label = (o) => ({ shape: SHAPE.ball, stars: 40, burn: 1.3, uneven: 0.16, tail: 0.05, glitter: 0, a: SALT.red, b: null, change: 0.6, bright: 1, drag: null, rise: null, ...o });

/** One shell of that label into `out`: size: metres its stars fly in the first second; high: metres up; lean: how far over, a share of that, toward: where (rad). r: a function that answers 0..1. Its place and moment (the first four) are left alone. */
export function shell(out, r, l, size, high, lean, toward) {
  // Big shells have big stars, which the air brakes less.
  const k = l.drag ?? 0.05 - 0.03 * Math.min(1, size / 70), aside = high * lean, dim = (0.9 + 0.2 * r()) * l.bright, { a } = l, c = l.b ?? a;
  out[4] = (Math.exp(k * size) - 1) / k; out[5] = k; out[6] = l.burn; out[7] = l.uneven;
  out[8] = l.tail; out[9] = l.glitter; out[10] = l.shape; out[11] = r();
  out[12] = a[0] * dim; out[13] = a[1] * dim; out[14] = a[2] * dim; out[15] = l.stars;
  out[16] = c[0] * dim; out[17] = c[1] * dim; out[18] = c[2] * dim; out[19] = l.b ? l.change : 9;
  out[20] = Math.cos(toward) * aside; out[21] = Math.sin(toward) * aside; out[22] = high; out[23] = l.rise ?? 0.55 + 0.022 * high;
  return out;
}

/** So many seconds after its break there is something to see of it. */
export const lifeOf = (n) => (n[10] === SHAPE.comet ? 0.3 : n[6] * (1 + n[7]) + n[8] * 2.2 + 0.25 + (n[10] === SHAPE.crackle ? 0.8 : 0) + (n[10] === SHAPE.fountain ? 1.5 : n[10] === SHAPE.fall ? 3.2 : 0));
