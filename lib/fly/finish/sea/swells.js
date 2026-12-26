/**
 * The swell that reaches a coast in an ordinary week, by ocean and season: no
 * weather report we ask knows it, sailors and surfers do. [from (degrees),
 * period (s), height out at sea (m)] in January and in July; first match wins.
 * Where no ocean reaches, the wind of the day makes the waves (seasOf).
 */
const SWELLS = [
  // south, west, north, east
  [39, -5, 46, 5, [320, 6, 0.9], [320, 5, 0.6]], [30, -6, 46, 36.5, [300, 6, 0.9], [300, 5, 0.5]], [40, 27, 47, 42, null, null], [53, 9.5, 66, 30.5, null, null], [36, 46, 48, 55, null, null], // western and whole Mediterranean, Black Sea, Baltic, Caspian
  [23, 47, 31, 57, null, null], [12, 32, 30, 44, [340, 5, 0.8], [330, 5, 0.9]], [18, -98, 31, -81, [110, 6, 0.9], [130, 5, 0.6]], [9, -89, 23, -59, [70, 7.5, 1.6], [80, 7, 1.4]], // the Gulf, Red Sea, Gulf of Mexico, Caribbean
  [41, -93, 49, -76, null, null], [51, -5, 62, 9.5, [325, 8, 1.8], [325, 6.5, 0.9]], [49, -5.5, 51, 3, [245, 8, 1.6], [245, 7, 0.9]], // Great Lakes, North Sea, Channel
  [0, 99, 24, 121, [45, 7.5, 1.7], [215, 6.5, 0.9]], [24, 117, 41, 131, [20, 6.5, 1.3], [160, 6.5, 0.9]], [-10, 95, 24, 100, [220, 12, 0.8], [225, 13, 1.6]], [-11, 105, -5, 120, [220, 14, 1.4], [215, 15, 2.1]], // South China Sea, Yellow Sea, Andaman, south of Java
  [18, -162, 21.45, -154, [225, 12, 1], [185, 15, 1.2]], [21.45, -162, 23, -154, [320, 14, 2.6], [40, 8, 1.3]], // Hawaii: its south shores, its north shores
  [22, -180, 66, -105, [295, 13.5, 2.9], [300, 9, 1.6]], [30, 129, 46, 160, [95, 9, 1.7], [140, 8.5, 1.2]], [0, 121, 30, 180, [55, 10, 2], [90, 8, 1.2]], // the North Pacific, Japan, the west of it
  [35, -40, 72, 0, [295, 12.5, 3.3], [300, 9.5, 1.6]], [24, -82, 50, -40, [95, 9, 1.6], [120, 8.5, 1]], [0, -60, 35, -5, [330, 12, 1.7], [30, 8.5, 1.3]], // the North Atlantic, America's side, its trades
  [-60, -70, 0, -20, [150, 9.5, 1.5], [165, 11.5, 2]], [-60, -20, 5, 20, [205, 12, 1.6], [208, 14, 2.3]], [-60, 15, -25, 60, [215, 12, 2.3], [218, 13.5, 3]], [-30, 40, 25, 80, [190, 12.5, 1.1], [215, 12.5, 2.1]], // South Atlantic, west and south of Africa, Indian Ocean
  [-60, 80, -9, 129, [222, 13.5, 2.3], [230, 14.5, 3]], [-60, 129, -30, 149, [225, 13, 2.2], [230, 14, 3]], [-48, 145, -8, 180, [135, 9.5, 1.6], [165, 10.5, 1.8]], [-60, 160, -30, 180, [220, 13, 2.2], [222, 14, 2.8]], // Australia's west, south and east, New Zealand
  [-35, -180, 5, -110, [205, 13.5, 1.6], [205, 15, 2.2]], [-60, -130, 25, -68, [215, 14, 1.8], [212, 15, 2.4]], // the islands of the South Seas, the coast from Mexico to Chile
];
const mix = (a, b, t) => a + (b - a) * t;

/** The waves off this coast: { from (degrees), periodS, height } for a day of the year (0 to 365) and the wind of the hour (m/s, degrees it comes from). */
export function seasOf(lat, lon, day, windMps, windFrom) {
  const row = SWELLS.find(([s, w, n, e]) => lat >= s && lat <= n && lon >= w && lon <= e), summer = 0.5 - 0.5 * Math.cos((2 * Math.PI * (day - 15)) / 365);
  // What the wind of a day raises over some 60 km of open water (Hasselmann 1973), grown less in light wind.
  const u = Math.max(0.5, windMps), local = { from: windFrom, periodS: Math.min(8.5, Math.max(2.6, 0.62 * Math.sqrt(u) * 2.05)), height: Math.min(4, 0.021 * u * u ** 0.75), local: true, wind: Math.round(u) };
  if (!row || !row[4]) return local;
  const [a, b] = [row[4], row[5]], turn = ((((b[0] - a[0]) % 360) + 540) % 360) - 180, ocean = { from: (a[0] + turn * summer + 360) % 360, periodS: mix(a[1], b[1], summer), height: mix(a[2], b[2], summer), local: false, wind: Math.round(u) };
  // A gale raises the sea and shortens it; a wind off the land leaves the swell as it is.
  const off = Math.cos(((windFrom - ocean.from) * Math.PI) / 180), more = Math.max(0, off) * local.height; ocean.height = Math.hypot(ocean.height, more); ocean.periodS = mix(ocean.periodS, Math.max(6.5, local.periodS), 0.35 * Math.min(1, more / ocean.height));
  return ocean;
}
