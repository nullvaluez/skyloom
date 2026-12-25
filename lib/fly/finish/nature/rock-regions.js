/**
 * NATURE: what kind of stone stands where, for the terrain program. Two things
 * a photo from above cannot say: does the rock lie in beds, and how much of
 * the yellow in the picture is its own. Pure; asked once a second.
 */
// [lat, lon, reach lat, reach lon, share in beds, own colour 0..1]
const REGIONS = [
  [37.75, -119.6, 1.6, 1.1, 0, 0.12], [36.6, -118.4, 1.2, 0.8, 0, 0.15], // Sierra Nevada
  [36.8, -111.5, 2.6, 3.4, 1, 1], [38.6, -109.8, 2, 2, 1, 1], // Colorado Plateau
  [46.6, 8.2, 0.5, 1.6, 0.3, 0.3], [45.9, 6.95, 0.35, 0.4, 0.1, 0.25], [46.5, 11.9, 0.6, 0.9, 0.85, 0.45], // Bernese Alps, Mont Blanc, Dolomites
  [61.5, 7, 3, 3, 0.12, 0.2], [68, 15, 2, 4, 0.05, 0.2], // western Norway, Lofoten
  [-22.9, -43.2, 1.5, 2.5, 0, 0.3], [21, -157, 2.5, 4, 0.9, 0.7], [64.8, -18.5, 2, 6, 0.9, 0.3], // Rio, Hawaii, Iceland
  [-50.6, -73, 1.6, 1.2, 0.2, 0.3], [27.9, 86.9, 1, 3, 0.4, 0.4], [47, -121.8, 2.5, 1.5, 0.35, 0.3], [51.3, -116, 3, 3, 0.95, 0.25], // Patagonia, Everest, Cascades, Canadian Rockies
];
/** beds 0..1, hue 0..1 (how much of the photo's colour the stone keeps). Between the known places: a third in beds, half the colour. */
export function rockAt(lat, lon) {
  let w = 0.35, beds = 0.33 * 0.35, hue = 0.5 * 0.35;
  for (const [la, lo, h, l, b, c] of REGIONS) {
    const d = ((lon - lo + 540) % 360) - 180, near = 6 * Math.exp(-(((lat - la) / h) ** 2) - (d / l) ** 2);
    w += near; beds += b * near; hue += c * near;
  }
  return { beds: beds / w, hue: hue / w };
}
/** Fields ploughed along the survey grid: the plains of North America. Elsewhere a little askew. */
export const rowsAt = (lat, lon) => (lat > 28 && lat < 56 && lon < -78 && lon > -125 ? 0 : 0.45);
