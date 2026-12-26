/**
 * Live traffic is asked for by cell, on the page and on the server alike: everybody over one region, and one player on
 * the way through it, share an answer. A quarter of a degree is 15 nautical miles; an answer reaches 100 and more.
 */
export const TRAFFIC_CELL_DEG = 0.25;
export const trafficCell = (deg) => Math.round(Number(deg) / TRAFFIC_CELL_DEG) * TRAFFIC_CELL_DEG;
