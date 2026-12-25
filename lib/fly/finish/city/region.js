/** Manhattan's shoreline as two lines of longitude against latitude. */
function inManhattan(lat, lon) {
  if (lat < 40.7 || lat > 40.88) return false;
  const t = (lat - 40.7) / 0.18;
  const west = -74.02 + t * 0.08; // Hudson
  const east = -73.972 + t * 0.06; // East River / Harlem River
  return lon > west && lon < east;
}

/** Whose streets are these? One key a place, for wall colours and facade families. `geography` is architectureRegion(lat, lon). */
export function regionKey(lat, lon, geography) {
  // Broad phase only. Inside, the lot's world position selects the palette.
  if (lat > 48.62 && lat < 49.1 && lon > 1.99 && lon < 2.72) return 'paris';
  if (lat > 51.35 && lat < 51.65 && lon > -0.45 && lon < 0.25) return 'london';
  if (inManhattan(lat, lon)) return 'manhattan';
  if (lat > 40.56 && lat < 40.8 && lon > -74.05 && lon < -73.78) return 'brooklyn';
  if (lat > 24 && lat < 46 && lon > 122.5 && lon < 146) return 'japan';
  if (lat > 22.1 && lat < 22.6 && lon > 113.8 && lon < 114.45) return 'hongkong';
  if (lat > 37.7 && lat < 37.83 && lon > -122.52 && lon < -122.35) return 'sanfrancisco';
  if (lat > 36.8 && lat < 38.4 && lon > -123.2 && lon < -121.4) return 'pacific'; // the Bay Area
  if (lat > 31 && lat < 37.5 && lon > -120 && lon < -103) return 'southwest';
  if (lat > 32 && lat < 42 && lon > -124.5 && lon < -117) return 'pacific'; // the rest of coastal and central California
  const g = geography && geography.style;
  if (g === 'arid') return 'arid';
  if (g === 'oceania' || (lat < -10 && lat > -48 && lon > 112 && lon < 179)) return 'oceania';
  if (g === 'latin' || (lat < 24 && lat > -56 && lon > -118 && lon < -34)) return 'latam';
  if (lat > -35 && lat < 16 && lon > -18 && lon < 52) return 'africa';
  if (g === 'europe') return 'europe';
  if (g === 'mediterranean') return 'mediterranean';
  if (g === 'east-asia') return 'east-asia';
  if (g === 'tropical-asia' || g === 'south-asia') return 'tropical';
  return 'temperate';
}
