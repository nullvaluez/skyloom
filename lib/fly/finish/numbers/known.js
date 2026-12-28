/**
 * Homes somebody knows: a list on the player's own computer, each by its place on earth with five decimals, with what he knows of it. That goes before the dice
 * and before what the photograph guesses; what is left out is drawn as ever. Nobody else hears of the list: the page hands a tile's own to its worker.
 *
 *   [{ "at": "51.47788,-0.00147", "storeys": 1, "wall": ["siding", 170, 186, 190], "trim": "white", "shutters": [40, 60, 90], "door": "green",
 *      "roof": { "form": "gable", "pitch": 0.5, "colour": [98, 94, 90] }, "garage": { "side": "left", "doors": 2, "looks": "side" },
 *      "dormers": 2, "porch": "along the body", "drive": "gravel", "front": 200 }]
 *
 * Colours as a photograph under an even grey sky has them, 0..255; pitch: rise over run; side: as one sees it from the street; front: the heading it looks at,
 * degrees; looks: the doors of the garage look to the street ("front"), away from the house ("side") or towards it ("court"). Whoever draws more of a house (base,
 * second wall, gables) finds it in the same entry.
 */
export const KNOWN_KEY = 'fly-known-homes';
const N = 2 ** 14;

/** What is known in a z14 tile or right beside it: [[u, v (0..1 of its side), fact], ...]. Read anew for every tile. */
export function knownIn(tx, ty, store = null) {
  let list = [];
  try { list = JSON.parse((store ?? globalThis.localStorage).getItem(KNOWN_KEY) ?? '[]'); } catch { /* no store, or something else in it */ }
  if (!Array.isArray(list)) return [];
  return list.flatMap((fact) => {
    const [lat, lon] = String(fact?.at).split(',').map(Number); if (!(Math.abs(lat) < 85 && Math.abs(lon) <= 180)) return [];
    const u = ((lon + 180) / 360) * N - tx, v = (0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)) * N - ty; return u > -0.03 && v > -0.03 && u < 1.03 && v < 1.03 ? [[u, v, fact]] : [];
  });
}
