import { FLIGHT, FLIGHT_PLAN } from '../../fly-constants.js';

/** Where an arrival written down for height y begins over land this high, m: many are written down for a place by the sea, and Denver lies 1,600 m up. */
export const aboveLand = (y, land) => (land != null && y < land + FLIGHT.floorClearance ? land + FLIGHT_PLAN.freeFlight.minAglM : y);
