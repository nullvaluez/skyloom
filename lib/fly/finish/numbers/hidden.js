/**
 * Houses nothing is said of: a list on the player's own computer, each a place on earth with five decimals: ["51.47788,-0.00147"]. The house stands like any
 * other, without its number and without its own plan. Nobody else hears of the list: the page hands a tile's own to its worker, and nothing is sent, logged or counted.
 */
export const HIDDEN_KEY = 'fly-hidden-homes';
const N = 2 ** 14;

/** The places of the list in a z14 tile or right beside it, 0..1 of its side. Read anew for every tile. */
export function hiddenIn(tx, ty, store = null) {
  let list = [];
  try { list = JSON.parse((store ?? globalThis.localStorage).getItem(HIDDEN_KEY) ?? '[]'); } catch { /* no store, or something else in it */ }
  if (!Array.isArray(list)) return [];
  return list.map((s) => String(s).split(',').map(Number)).filter(([lat, lon]) => Math.abs(lat) < 85 && Math.abs(lon) <= 180)
    .map(([lat, lon]) => [((lon + 180) / 360) * N - tx, (0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)) * N - ty])
    .filter(([u, v]) => u > -0.03 && v > -0.03 && u < 1.03 && v < 1.03);
}
