/**
 * What the ship's file and the game agree on. The shape is made by art/finish/physics/ship, the deck and its wires stand
 * in ../deck.js. Axes of the flight deck: x to starboard, y up from the deck, z aft, metres.
 */
/** What a surface is: painted steel, flight deck, skin of a parked jet, window, lamp, anything plain. */
export const KIND = { steel: 0, deck: 1, jet: 2, glass: 3, lamp: 4, plain: 5 };
/** What moves: the two radars turn, the two blast deflectors stand up on their hinge, the two shuttles run along their slot; whoever gives the shot stands ready or kneels and points. */
export const PART = { fixed: 0, radar: 1, scanner: 2, shieldA: 3, shieldB: 4, shuttleA: 5, shuttleB: 6, ready: 7, fires: 8 };
/** Lamps: steady, dark in the picture for a moment twice a second, red masthead that breathes, the ball of the lens. */
export const LAMP = { steady: 0, flash: 1, mast: 2, ball: 3, datum: 4, cut: 5 };
/** The painted sheet covers this much of the deck. */
export const SHEET = { x0: -44, x1: 40, z0: -168, z1: 168 };
/** Its paint comes in two halves, forward and aft, that overlap a little: where each begins, and how long it is. */
export const HALF = { from: [-168, -4], long: 172 };
export const HEAD = 'SHP1';
export const STRIDE = 28;
export const POSITION_UNIT = 200 / 32767;
export const UV_UNIT = { steel: 32 / 32767, jet: 1 / 32767 };
/** Hinge of a blast deflector: how far aft of the shuttle, and how far it stands up, rad. */
export const SHIELD = { back: 21, up: 0.88, wide: 11, long: 4.2 };
/** The lens stands at the port edge: where the pilot looks for the ball. */
export const LENS = [-31.4, 1.2, 44];
