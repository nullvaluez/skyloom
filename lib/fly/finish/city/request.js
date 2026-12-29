import { FINISH_CITY_ON, FINISH_HOMES_ON, FINISH_LANDMARKS_ON, FINISH_NATURE_ON, US_LANDMARKS_ON, US_TOWERS_ON } from '../../finish-line.js';

/** HOMES draws the mapped homes itself; it stands on NATURE's height maps. */
const HOMES = FINISH_HOMES_ON && FINISH_NATURE_ON;

/**
 * Squares made of light (worker/light-walls.js, show.js, shine.js): Times Square, Shibuya Crossing, Piccadilly, Dundas Square.
 * Built and checked on the software page, not seen in the game yet: ?lights=1 shows them. True here once somebody has looked.
 */
const LIGHTS_SEEN = true;
export const LIGHT_WALLS_ON = FINISH_CITY_ON && (LIGHTS_SEEN || new URLSearchParams(globalThis.window?.location?.search ?? '').has('lights'));

/** What a build request tells the worker; a worker reads no switch. Nothing at all with the switch off. */
export const cityRequest = () => (FINISH_CITY_ON || FINISH_LANDMARKS_ON || HOMES ? { ...(FINISH_CITY_ON && { city: true }), ...(LIGHT_WALLS_ON && { lights: true }), ...(FINISH_LANDMARKS_ON && { landmarks: true }), ...(HOMES && { homes: true }), ...(US_LANDMARKS_ON && { us: true }), ...(US_TOWERS_ON && { towers: true }) } : null);
