/**
 * The houses of an old quarter: the numbers home.js, row.js, model.js and quarter-shader.js share. One row is one lot of pack.js:
 * up to four houses wall to wall, each at a height of its own, mostly round a small court. Pure data, for workers too.
 */
/** How a lot is parted. wheel: four houses round a court; cross: four without one; pair: one before the other. A house of no storeys is an open yard. */
export const PLAN = { wheel: 0, cross: 1, pair: 2, whole: 3 };
/** The second word of a row that is no other house's: storeys 4 x 3 bits, plan 2, tiled 1, then a bit a house for each of these from bit FROM on. */
export const BIT = { tiled: 14, head: 15, tank: 19, dome: 23, cloth: 27, catcher: 31 };
/** Metres a step of a storey and of the parapets. */
export const STEP_S = 0.02, STEP_P = 0.01;
