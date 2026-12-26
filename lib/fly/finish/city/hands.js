import { FINISH_CITY_CFG, FINISH_CITY_ON } from '../../finish-line.js';

/**
 * How many workers build the city. A tile of Tokyo is a second and a half of work near by and half a second far off, and at 780 knots
 * a new one is due every second near by, three far off. Two and three workers kept up on a processor with nothing else to do; beside a
 * recording whole squares of the town stayed bare. So one hand for every `threads` threads of the processor, within limits: a small one
 * has as many as ever. FINISH_CITY.hands is null for now: ten of them, and the page was gone on a PC short of memory.
 */
const CFG = FINISH_CITY_ON ? FINISH_CITY_CFG.hands : null;
export const handsFor = (threads, each, [least, most]) => Math.max(least, Math.min(most, Math.round(threads / each)));
const hands = (limits) => handsFor(globalThis.navigator?.hardwareConcurrency ?? 8, CFG.threads, limits);
export const nearHands = (usual) => (CFG ? hands(CFG.near) : usual);
export const farHands = (usual) => (CFG ? hands(CFG.far) : usual);
/** Tiles on their way: each hand has one in work and every second one the next. More would only grow old in the queue while one flies on. */
export const onTheWay = (count, usual) => Math.max(usual, Math.ceil(count * 1.5));
