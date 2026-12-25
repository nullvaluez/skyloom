/**
 * What the towers of villages are made of. Shared by the worker that builds them
 * (mason.js) and the shader that draws them (tower-shader.js). Pure data.
 */
/** Surfaces: a wall of some stuff with some openings, a roof of some stuff, and what is simply painted, gilded, carved or lit. */
export const SURF = { wall: 0, roof: 1, plain: 2, gold: 3, clock: 4, carved: 5, light: 6, rock: 7 };
/** Walls. The first seven are those of the homes (WALL_STUFF in house-shader.js). */
export const STUFF = { laps: 0, brick: 1, stone: 2, plaster: 3, sheet: 4, boards: 6, ashlar: 7, logs: 8, shingles: 9, mud: 10, banded: 11, tiles: 12, frame: 13 };
/** What is in a wall. */
export const OPEN = { none: 0, round: 1, lancet: 2, storeys: 3, portal: 4, belfry: 5, niches: 6, slits: 7, iwan: 8, screens: 9, arcade: 10, oculus: 11, louvres: 12, storeysRound: 13 };
export const COVER = { shingle: 0, clay: 1, plain: 2, slate: 3, seam: 4, copper: 5, thatch: 6, glazed: 7, lead: 8, tin: 9, asian: 10 };
/** One vertex: place on the map, birth and reach of the plan (4 floats), corner (4 shorts), normal and whether it is seen from close by only (4 bytes), place on the face and its size (4 shorts), surface, two numbers of it, dice (4 bytes), paint and its own light, second paint and floodlight. */
export const STRIDE = 48;
/** Whole numbers a metre. */
export const FINE = 50;
