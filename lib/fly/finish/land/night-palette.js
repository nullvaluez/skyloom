import { MathUtils } from 'three';

/**
 * One night language for streets, windows, shops and cars: linear RGB, and the
 * scene radiance each reaches at full night. LAND owns the file; CITY, IMAGE
 * and AIRCRAFT read it. Lamps are warm or neutral by region, never icy.
 */
const SODIUM = [1, 0.49, 0.15];
const LED = [1, 0.74, 0.46];
// Cities whose streets are mostly LED today: [south, west, north, east].
const LED_CITIES = [
  [40.45, -74.3, 40.95, -73.65], // New York
  [33.6, -118.7, 34.35, -117.9], // Los Angeles
  [48.75, 2.1, 49, 2.55], // Paris
  [51.3, -0.5, 51.7, 0.3], // London
  [35.4, 139.4, 35.9, 140], // Tokyo
];
export function nightPalette(lat, lon) {
  const led = LED_CITIES.some(([s, w, n, e]) => lat >= s && lat <= n && lon >= w && lon <= e);
  return {
    led,
    lamp: led ? LED : SODIUM, pavement: 0.2, // lit pavement at the centre of a pool
    shop: [1, 0.72, 0.42], shopRadiance: 2, // spills 5 m onto the pavement at 35 percent of a lamp
    home: [1, 0.6, 0.28], homeRadiance: [0.5, 1.2],
    officeWarm: [1, 0.86, 0.66], officeCool: [0.9, 0.95, 1], officeCoolShare: 0.33, officeRadiance: [0.4, 1],
    headlight: [1, 0.93, 0.82], headlightRadiance: 6,
    tail: [1, 0.06, 0.03], tailRadiance: 1.5,
  };
}
/** How far the lamps of streets and cars are lit, 0..1: they come on with the windows (city/material.js, `lamps`), while the sky is still blue. e: cinemaEnvironment. */
export const lampsLit = ({ sunDir, night }) => Math.max(MathUtils.smoothstep(night, 0, 0.12), 1 - MathUtils.smoothstep(sunDir[1], -0.055, 0.005));
/** Metres above the ground between which the map's own lamps hand over to the satellite's picture of a whole country. */
const HIGH = [9000, 14000];
/** Who lights the far towns. own: how far the map's own lamps (carpet.js) have charge of them and the satellite's pattern of made-up streets gives way; night: how far they burn. can: the map can draw them. */
export function townLights(e, agl, can) {
  // At dawn the points went out at two degrees under the horizon and the pattern came back until the sun was up: a grid of lamps over New York's bay.
  const own = can ? 1 - MathUtils.smoothstep(agl, HIGH[0], HIGH[1]) : 0;
  return { own, night: own * Math.max(MathUtils.smoothstep(e.night, 0, 0.5), 0.36 * lampsLit(e)) };
}
