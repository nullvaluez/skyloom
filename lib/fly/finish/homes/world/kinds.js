/**
 * The houses of the world outside the suburbs of North America and Australia:
 * the numbers their plans (plans.js), their rows (../row.js) and their shader
 * (world-shader.js) share. Walls and roofs are those of the towers
 * (../towers/kinds.js), and one kind of roof more. Pure data, for workers too.
 */
/** What a house is, h.style: one of these at all; its upper storeys of another stuff; it stands on posts, open below; its wing A is a roof on posts round it. */
export const LOOK = { world: 1, upper: 2, open: 4, gallery: 8 };
/** The form of a body and its roof. half: the gable's tip is hipped; lantern: a gable over a hip, as in East Asia; shed: one slope; round: a hut under a cone; half and lantern: a barrel vault. */
export const BODY = { back: 1, hip: 2, half: 4, on: 8, flat: 16, lantern: 32, shed: 64, round: 128 };
/** What stands on it. stubs: the posts of a storey that is still to come; steps: a stair outside; two: a second chimney at the other end. */
export const TOP = { tank: 1, solar: 2, panels: 4, stubs: 8, dish: 16, steps: 32, two: 64, black: 128 };
/** Marks of a house: another stuff in the gables only; shutters; south of the equator, where the sun stands in the north at noon. */
export const NOTE = { gables: 1, shutters: 16, south: 8 };
/** Balconies (first and second storey) and a roof on posts before the door; behind the house too. */
export const OUTSIDE = { first: 1, second: 2, porch: 4, behind: 8 };
/** What is before a balcony. */
export const RAIL = { wall: 0, boards: 1, iron: 2, turned: 3 };
export const PANE = { casement: 0, deep: 1, slider: 2, sash: 3, carved: 4, paper: 5, large: 6, louvre: 7, arched: 8 };
export const TRIM = { white: 0, cream: 1, brown: 2, stone: 3, blue: 4, green: 5, black: 6, red: 7 };
/** A flat roof: plaster, concrete or earth one can stand on. The other covers are COVER in ../towers/kinds.js. */
export const DECK = 12, ETERNIT = 13;
/** Metres a step of the wings' places and sizes, and of their heights. */
export const STEP2 = 0.14, STEP_H = 0.06;
