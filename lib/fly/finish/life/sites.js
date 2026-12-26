/**
 * Where balloons rise, and how many on a good morning: [lat, lon, how many, how wide (m), great baskets, months or null, evening too].
 * Only at the real sunrise, only when the real weather lets them.
 */
export const BALLOONS = {
  goreme: [38.643, 34.829, 110, 2600, true, null], luxor: [25.725, 32.602, 38, 1700, true, null], bagan: [21.165, 94.865, 24, 2100, true, [10, 11, 12, 1, 2, 3]], teotihuacan: [19.69, -98.85, 28, 1700, false, null], vangvieng: [18.925, 102.445, 6, 900, false, [10, 11, 12, 1, 2, 3, 4], true],
  serengeti: [-2.43, 34.82, 8, 2600, true, null], mara: [-1.49, 35.14, 12, 2400, true, null], napa: [38.40, -122.36, 8, 1900, false, null], albuquerque: [35.196, -106.597, 14, 2200, false, null], melbourne: [-37.80, 145.0, 7, 3000, false, null],
  canterbury: [-43.63, 171.65, 5, 2300, false, null], dubai: [24.90, 55.60, 11, 2200, true, [9, 10, 11, 12, 1, 2, 3, 4, 5]], chateaudoex: [46.474, 7.133, 9, 1500, false, [12, 1, 2]], loire: [47.41, 0.98, 7, 2200, false, [4, 5, 6, 7, 8, 9, 10], true],
};
/** Volcanoes that smoke these years: [lat, lon of the crater, how much (1: a column of some 500 m), steam or ash, and the fire: true, it throws glowing lava every half minute; a number, a lake of lava so many metres wide]. */
export const CRATERS = {
  etna: [37.751, 14.994, 1.5, 'steam', true], stromboli: [38.7935, 15.2113, 0.6, 'ash', true], popocatepetl: [19.0225, -98.628, 1.5, 'ash'], fuego: [14.4747, -90.8806, 1, 'ash', true], santiaguito: [14.7393, -91.5686, 0.7, 'ash', true], masaya: [11.9853, -86.1686, 0.8, 'steam', 40], poas: [10.1968, -84.2305, 0.5, 'steam'], turrialba: [10.0179, -83.7649, 0.6, 'steam'],
  cotopaxi: [-0.6838, -78.4371, 0.7, 'steam'], sangay: [-2.005, -78.341, 1.2, 'ash', true], reventador: [-0.0775, -77.656, 0.8, 'ash', true], villarrica: [-39.4205, -71.9393, 0.6, 'steam', 30], lascar: [-23.3676, -67.7333, 0.6, 'steam'], ruiz: [4.8925, -75.3222, 0.9, 'steam'],
  kilauea: [19.4055, -155.2835, 0.9, 'steam', 220], whiteisland: [-37.5207, 177.1835, 0.9, 'steam'], yasur: [-19.529, 169.447, 0.7, 'ash', true], ulawun: [-5.05, 151.33, 0.6, 'steam'], soufriere: [16.7103, -62.1773, 0.7, 'steam'],
  semeru: [-8.108, 112.922, 0.9, 'ash', true], bromo: [-7.9425, 112.953, 0.6, 'steam'], merapi: [-7.5407, 110.4457, 0.8, 'steam'], krakatau: [-6.1018, 105.4233, 0.8, 'ash'], ijen: [-8.058, 114.2437, 0.5, 'steam'], dukono: [1.6928, 127.894, 1.1, 'ash', true], ibu: [1.488, 127.63, 0.7, 'ash', true], lewotolok: [-8.272, 123.508, 0.6, 'ash', true],
  mayon: [13.2544, 123.6856, 0.7, 'steam'], taal: [14.0106, 120.9975, 0.9, 'steam'], sakurajima: [31.5806, 130.6568, 1.1, 'ash', true], aso: [32.8848, 131.0849, 0.7, 'steam'], suwanosejima: [29.638, 129.714, 0.8, 'ash', true], klyuchevskoy: [56.056, 160.642, 1.2, 'ash', true], shiveluch: [56.6361, 161.315, 1.1, 'ash', true], ebeko: [50.686, 156.014, 0.7, 'ash'],
  nyiragongo: [-1.5207, 29.2495, 1, 'steam', 130], nyamulagira: [-1.408, 29.2, 0.8, 'steam', 90], ertaale: [13.6035, 40.6635, 0.6, 'steam', 60], erebus: [-77.5283, 167.1533, 0.8, 'steam', 40], heard: [-53.106, 73.513, 0.6, 'steam'], reykjanes: [63.8805, -22.3855, 0.5, 'steam'],
};
/** Geysers: [lat, lon, minutes from one to the next, how long it plays (s), how high (1: some 45 m)]. */
export const GEYSERS = { clepsydra: [44.5507, -110.8088, 45, 2580, 0.22], grotto: [44.4727, -110.8418, 480, 7800, 0.3], sawmill: [44.4648, -110.8351, 95, 2600, 0.28], daisy: [44.4703, -110.8451, 150, 240, 0.55], castle: [44.4638, -110.8364, 840, 3300, 0.6], riverside: [44.4746, -110.8411, 370, 1200, 0.5], greatfountain: [44.5364, -110.8, 690, 3300, 0.8],
  oldfaithful: [44.46046, -110.82815, 93, 210, 1.3], strokkur: [64.31271, -20.30088, 8, 12, 0.7], ladyknox: [-38.3527, 176.3666, 1440, 900, 0.5], pohutu: [-38.1637, 176.2536, 60, 420, 0.7], elcalderon: [-22.3333, -68.0128, 6, 60, 0.25], valley: [54.4373, 160.1375, 55, 90, 0.7] };

/** In the first nine days of October five hundred rise over Albuquerque; in the last week of January eighty over Chateau-d'Oex. */
export const FEASTS = { albuquerque: [10, 1, 9, 400], chateaudoex: [1, 24, 31, 80] };
/** sun: the true height of the sun in degrees; rises: is it the morning's; day: of the month. How many are up, 0 if none. */
export function balloonsAt(name, { sun, rises, month, day, wind, wet, vis = 10000 }) {
  const [, , many, , , months, evening] = BALLOONS[name], feast = FEASTS[name];
  if ((months && !months.includes(month)) || wet || wind > 5.2 || vis < 5000 || !(rises ? sun > -1.6 && sun < 21 : evening && sun > -1 && sun < 14)) return 0;
  return feast && month === feast[0] && day >= feast[1] && day <= feast[2] ? feast[3] : many;
}

/** Fields of hot springs: [[lat, lon, how much], ...]. In the cold each has a column of steam of its own: that is how Yellowstone looks in winter. */
export const VENTS = {
  upperbasin: [[44.4603, -110.8302, 0.10], [44.4629, -110.8370, 0.09], [44.4655, -110.8345, 0.08], [44.4686, -110.8383, 0.10], [44.4756, -110.8441, 0.12], [44.4849, -110.8515, 0.11], [44.4700, -110.8420, 0.07]],
  midwaybasin: [[44.5251, -110.8382, 0.30], [44.5272, -110.8362, 0.24], [44.5232, -110.8376, 0.10], [44.5494, -110.8062, 0.14], [44.5560, -110.8340, 0.12], [44.5330, -110.7970, 0.10]],
  norris: [[44.7295, -110.7043, 0.16], [44.7262, -110.7035, 0.14], [44.7240, -110.7078, 0.12], [44.7285, -110.7095, 0.10], [44.7221, -110.7032, 0.12]],
  mammoth: [[44.9688, -110.7065, 0.12], [44.9665, -110.7100, 0.10]], mudvolcano: [[44.6246, -110.4335, 0.14], [44.6262, -110.4310, 0.10]],
  haukadalur: [[64.3127, -20.3010, 0.10], [64.3140, -20.2995, 0.08], [64.3104, -20.3030, 0.07]], hveragerdi: [[64.0010, -21.1860, 0.12], [64.0060, -21.1950, 0.10], [64.0220, -21.2110, 0.14]], namafjall: [[65.6410, -16.8090, 0.20], [65.6395, -16.8065, 0.16]], hellisheidi: [[64.0372, -21.4010, 0.30], [64.0385, -21.3960, 0.26]], svartsengi: [[63.8790, -22.4320, 0.30], [63.8804, -22.4495, 0.12]],
  rotorua: [[-38.1625, 176.2560, 0.12], [-38.1650, 176.2525, 0.10], [-38.3580, 176.3690, 0.16], [-38.2610, 176.3930, 0.10]], kamchatka: [[54.4310, 160.1390, 0.14], [54.4335, 160.1410, 0.12], [54.5010, 159.9900, 0.20]], eltatio: [[-22.3320, -68.0110, 0.12], [-22.3345, -68.0145, 0.12], [-22.3300, -68.0135, 0.10], [-22.3370, -68.0100, 0.09]],
};
/** Where the great herds of the Serengeti walk, by the month: [months, lat, lon, km round it]. A million and a half animals go round once a year; elsewhere there are those that stay. */
export const MARCHES = [[[12, 1, 2, 3], -2.85, 34.98, 75], [[4, 5], -2.6, 34.7, 55], [[6], -2.2, 34.2, 45], [[7, 8, 9, 10], -1.6, 35.0, 60], [[11], -2.1, 35.3, 55]];
export const greatHerds = (lat, lon, month) => MARCHES.some(([months, la, lo, km]) => months.includes(month) && Math.hypot(la - lat, lo - lon) * 111 < km);
