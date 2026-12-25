/** Block numerals of our own for the sides of the ship and its deck: outlines with cut corners in a box one high, 0.62 wide, from the lower left. */
const W = 0.62, T = 0.17, C = 0.13;
const ring = (x0, y0, x1, y1, c) => [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];
const hole = (x0, y0, x1, y1) => ring(x0, y0, x1, y1, 0.05).reverse();
export const DIGITS = {
  0: [[ring(0, 0, W, 1, C), hole(T, T, W - T, 1 - T)]],
  1: [[[[0.12, 0], [0.12, 0.13], [0.23, 0.13], [0.23, 0.75], [0.12, 0.68], [0.12, 0.84], [0.28, 1], [0.41, 1], [0.41, 0.13], [0.52, 0.13], [0.52, 0]]]],
  8: [[ring(0, 0, W, 1, C), hole(T, T, W - T, 0.5 - T * 0.42), hole(T, 0.5 + T * 0.42, W - T, 1 - T)]],
};
const GAP = 0.13;
/** The number of the ship: nobody's, and the same read from ahead and from astern. */
export const NUMBER = '808';
/** Every outline of a number, [outline, hole ...] as points across and up, its middle at 0 and its foot at 0. */
export function digits(text = NUMBER) {
  const all = text.length * W + (text.length - 1) * GAP;
  return [...text].flatMap((d, i) => DIGITS[d].map((rings) => rings.map((r) => r.map(([x, y]) => [x + i * (W + GAP) - all / 2, y]))));
}
