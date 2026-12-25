import { FINISH_CITY_ON, FINISH_HOMES_ON, FINISH_LANDMARKS_ON, FINISH_NATURE_ON } from '../../finish-line.js';

/** HOMES draws the mapped homes itself; it stands on NATURE's height maps. */
const HOMES = FINISH_HOMES_ON && FINISH_NATURE_ON;

/** What a build request tells the worker; a worker reads no switch. Nothing at all with the switch off. */
export const cityRequest = () => (FINISH_CITY_ON || FINISH_LANDMARKS_ON || HOMES ? { ...(FINISH_CITY_ON && { city: true }), ...(FINISH_LANDMARKS_ON && { landmarks: true }), ...(HOMES && { homes: true }) } : null);
