/**
 * ATLAS, the earth (team LIVING EARTH): what the photograph cannot show from
 * above. Its colours are always right.
 *
 * dry: [share, metres] where it hardly ever snows however cold it gets, and the
 * height from which snow lies all the same. Snow needs moisture: the coldest
 * plains of Asia are tan in January.
 * grass: 0..1, how much of the open land is tall dry grass: straw that glows when the sun is low.
 * rice: how many tenths of the fields stand under water, a digit a month from January: they mirror the sky until the rice has closed.
 * rains: how green open land is, a digit a month from January, where the rain makes the year and not the cold: the Serengeti is an emerald in
 * December and straw in August, California the other way about.
 * One entry a name: of two the second would win and the first be forgotten (verify-atlas).
 */
export const EARTH = {
  world: { dry: [0, 0], grass: 0, rice: null, rains: null },
  '~mediterranean': { rains: '789973100147' }, california: { rains: '678840000026' }, chile: { rains: '100136899852' }, cape: { rains: '100136899852' }, westAustralia: { grass: 0.35, rains: '000136899851' }, morocco: { rains: '689830000014' },
  westAfrica: { rains: '210247899852' }, southIndia: { rains: '531122345898' }, nusa: { rains: '999862100147' }, brazilNortheast: { rains: '468863210001' }, mexico: { rains: '211002699853' },
  bali: { rice: '555555555555' }, java: { rice: '665444333346' }, yunnan: { rice: '999742100259' }, philippines: { rice: '886422344467' }, vietnamNorth: { rice: '675366521112' }, vietnam: { rice: '532133333456' }, kerala: { rice: '432222466664' }, sriLanka: { rice: '433344433355' }, bengal: { rice: '788421444222' }, thailand: { rains: '210025799973', rice: '221112566421' }, cambodia: { rains: '210025799973', rice: '221112456643' }, burma: { rains: '200015899962', rice: '221112577532' }, assam: { rice: '322113677421' },
  karst: { rice: '001488742000' }, japan: { rice: '000178520000' }, korea: { rice: '000158410000' }, poValley: { rice: '000365200000' }, laos: { rice: '211113677421' }, borneo: { rice: '333332223444' }, sumatra: { rice: '444433333444' }, sulawesi: { rice: '443333444333' },
  '~desert': { dry: [1, 3900] }, southwest: { dry: [1, 2200] }, mexicoNorth: { dry: [1, 2600] }, peruCoast: { dry: [1, 5000] }, atacama: { dry: [1, 5000] }, xinjiang: { dry: [1, 3300] }, gobi: { dry: [0.95, 2500] }, centralAsia: { dry: [0.85, 1900], grass: 0.35 }, iran: { dry: [0.85, 1900] },
  tibet: { dry: [0.9, 5000] }, himalaya: { dry: [0.45, 4300] }, andes: { dry: [0.8, 4700] }, pamir: { dry: [0.7, 4000] }, afghanistan: { dry: [0.7, 2300] }, mongolia: { dry: [0.6, 1900], grass: 0.55 }, loess: { dry: [0.75, 2100] }, northChina: { dry: [0.8, 1400] }, punjab: { dry: [1, 2600] }, steppe: { dry: [0.35, 1200], grass: 0.6 }, patagonia: { dry: [0.7, 900], grass: 0.5 }, cuyo: { dry: [0.9, 2700], grass: 0.4 },
  eastAfrica: { grass: 0.95, rains: '767996322368' }, miombo: { grass: 0.5, rains: '999862100048' }, kalahari: { grass: 0.8, rains: '678753211124' }, southAfrica: { grass: 0.6, rains: '998742000258' }, sahel: { grass: 0.7, rains: '000001379840' }, horn: { grass: 0.4, rains: '111452112531' }, ethiopia: { grass: 0.3, rains: '112344899842' }, madagascar: { grass: 0.6, rains: '999752111247' }, cerrado: { grass: 0.45, rains: '999985210389' }, llanos: { grass: 0.5, rains: '100149999984' }, chaco: { grass: 0.4, rains: '998863210247' }, outback: { grass: 0.4 }, tropicalAustralia: { grass: 0.7, rains: '999851000037' },
  plains: { grass: 0.45 }, prairies: { grass: 0.35 }, rockies: { grass: 0.25 }, anatolia: { grass: 0.35 }, castile: { grass: 0.25, rains: '678972100246' }, deccan: { grass: 0.35, rains: '321001589974' }, rajasthan: { dry: [1, 9000], grass: 0.3, rains: '110000379621' },
};
