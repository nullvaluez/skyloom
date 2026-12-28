/** Places on earth and the squares of z14 the open data lie in (numbers/source.js). Pure, and small: the game loads it with the houses. */
export const N = 2 ** 14, SPAN = 40075016.7 / N; // map metres to a side of a square
const RAD = Math.PI / 180;
export const squareOf = (lat, lon) => [((lon + 180) / 360) * N, (0.5 - Math.asinh(Math.tan(lat * RAD)) / (2 * Math.PI)) * N];
export const placeOf = (u, v) => [Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / N))) / RAD, (u / N) * 360 - 180];
/** True metres between two places near each other. */
export const apart = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos(a[0] * RAD)) * 111320;
