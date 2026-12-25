/**
 * Where balloons rise, and how many on a good morning: [lat, lon, how many, how wide (m), great baskets, months or null, evening too].
 * Only at the real sunrise, only when the real weather lets them.
 */
export const BALLOONS = {
  goreme: [38.643, 34.829, 110, 2600, true, null], luxor: [25.725, 32.602, 38, 1700, true, null], bagan: [21.165, 94.865, 24, 2100, true, [10, 11, 12, 1, 2, 3]], teotihuacan: [19.69, -98.85, 28, 1700, false, null], vangvieng: [18.925, 102.445, 6, 900, false, [10, 11, 12, 1, 2, 3, 4], true],
  serengeti: [-2.43, 34.82, 8, 2600, true, null], mara: [-1.49, 35.14, 12, 2400, true, null], napa: [38.40, -122.36, 8, 1900, false, null], albuquerque: [35.196, -106.597, 14, 2200, false, null], melbourne: [-37.80, 145.0, 7, 3000, false, null],
  canterbury: [-43.63, 171.65, 5, 2300, false, null], dubai: [24.90, 55.60, 11, 2200, true, [9, 10, 11, 12, 1, 2, 3, 4, 5]], chateaudoex: [46.474, 7.133, 9, 1500, false, [12, 1, 2]], loire: [47.41, 0.98, 7, 2200, false, [4, 5, 6, 7, 8, 9, 10], true],
};
/** Volcanoes that smoke these years: [lat, lon of the crater, how much (1: a column of some 500 m), steam or ash]. */
export const CRATERS = {
  etna: [37.751, 14.994, 1.5, 'steam'], stromboli: [38.7935, 15.2113, 0.6, 'ash'], popocatepetl: [19.0225, -98.628, 1.5, 'ash'], fuego: [14.4747, -90.8806, 1, 'ash'], santiaguito: [14.7393, -91.5686, 0.7, 'ash'], masaya: [11.9853, -86.1686, 0.8, 'steam'], poas: [10.1968, -84.2305, 0.5, 'steam'], turrialba: [10.0179, -83.7649, 0.6, 'steam'],
  cotopaxi: [-0.6838, -78.4371, 0.7, 'steam'], sangay: [-2.005, -78.341, 1.2, 'ash'], reventador: [-0.0775, -77.656, 0.8, 'ash'], villarrica: [-39.4205, -71.9393, 0.6, 'steam'], lascar: [-23.3676, -67.7333, 0.6, 'steam'], ruiz: [4.8925, -75.3222, 0.9, 'steam'],
  kilauea: [19.4055, -155.2835, 0.9, 'steam'], whiteisland: [-37.5207, 177.1835, 0.9, 'steam'], yasur: [-19.529, 169.447, 0.7, 'ash'], ulawun: [-5.05, 151.33, 0.6, 'steam'], soufriere: [16.7103, -62.1773, 0.7, 'steam'],
  semeru: [-8.108, 112.922, 0.9, 'ash'], bromo: [-7.9425, 112.953, 0.6, 'steam'], merapi: [-7.5407, 110.4457, 0.8, 'steam'], krakatau: [-6.1018, 105.4233, 0.8, 'ash'], ijen: [-8.058, 114.2437, 0.5, 'steam'], dukono: [1.6928, 127.894, 1.1, 'ash'], ibu: [1.488, 127.63, 0.7, 'ash'], lewotolok: [-8.272, 123.508, 0.6, 'ash'],
  mayon: [13.2544, 123.6856, 0.7, 'steam'], taal: [14.0106, 120.9975, 0.9, 'steam'], sakurajima: [31.5806, 130.6568, 1.1, 'ash'], aso: [32.8848, 131.0849, 0.7, 'steam'], suwanosejima: [29.638, 129.714, 0.8, 'ash'], klyuchevskoy: [56.056, 160.642, 1.2, 'ash'], shiveluch: [56.6361, 161.315, 1.1, 'ash'], ebeko: [50.686, 156.014, 0.7, 'ash'],
  nyiragongo: [-1.5207, 29.2495, 1, 'steam'], nyamulagira: [-1.408, 29.2, 0.8, 'steam'], ertaale: [13.6035, 40.6635, 0.6, 'steam'], erebus: [-77.5283, 167.1533, 0.8, 'steam'], heard: [-53.106, 73.513, 0.6, 'steam'], reykjanes: [63.8805, -22.3855, 0.5, 'steam'],
};
/** Geysers: [lat, lon, minutes from one to the next, how long it plays (s), how high (1: some 45 m)]. */
export const GEYSERS = { oldfaithful: [44.46046, -110.82815, 93, 210, 1.3], strokkur: [64.31271, -20.30088, 8, 12, 0.7], ladyknox: [-38.3527, 176.3666, 1440, 900, 0.5], pohutu: [-38.1637, 176.2536, 60, 420, 0.7], elcalderon: [-22.3333, -68.0128, 6, 60, 0.25], valley: [54.4373, 160.1375, 55, 90, 0.7] };

/** In the first nine days of October five hundred rise over Albuquerque; in the last week of January eighty over Chateau-d'Oex. */
export const FEASTS = { albuquerque: [10, 1, 9, 400], chateaudoex: [1, 24, 31, 80] };
/** sun: the true height of the sun in degrees; rises: is it the morning's; day: of the month. How many are up, 0 if none. */
export function balloonsAt(name, { sun, rises, month, day, wind, wet, vis = 10000 }) {
  const [, , many, , , months, evening] = BALLOONS[name], feast = FEASTS[name];
  if ((months && !months.includes(month)) || wet || wind > 5.2 || vis < 5000 || !(rises ? sun > -1.6 && sun < 21 : evening && sun > -1 && sun < 14)) return 0;
  return feast && month === feast[0] && day >= feast[1] && day <= feast[2] ? feast[3] : many;
}
