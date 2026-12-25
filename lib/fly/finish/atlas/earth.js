/**
 * ATLAS, the earth (team LIVING EARTH): what the photograph cannot show from
 * above. Its colours are always right.
 *
 * dry: [share, metres] where it hardly ever snows however cold it gets, and the
 * height from which snow lies all the same. Snow needs moisture: the coldest
 * plains of Asia are tan in January.
 * grass: 0..1, how much of the open land is tall dry grass: straw that glows when the sun is low.
 */
export const EARTH = {
  world: { dry: [0, 0], grass: 0 },
  '~desert': { dry: [1, 3900] }, southwest: { dry: [1, 2200] }, mexicoNorth: { dry: [1, 2600] }, peruCoast: { dry: [1, 5000] }, atacama: { dry: [1, 5000] }, xinjiang: { dry: [1, 3300] }, gobi: { dry: [0.95, 2500] }, centralAsia: { dry: [0.85, 1900], grass: 0.35 }, iran: { dry: [0.85, 1900] },
  tibet: { dry: [0.9, 5000] }, himalaya: { dry: [0.45, 4300] }, andes: { dry: [0.8, 4700] }, pamir: { dry: [0.7, 4000] }, afghanistan: { dry: [0.7, 2300] }, mongolia: { dry: [0.6, 1900], grass: 0.55 }, loess: { dry: [0.75, 2100] }, northChina: { dry: [0.8, 1400] }, punjab: { dry: [1, 2600] }, steppe: { dry: [0.35, 1200], grass: 0.6 }, patagonia: { dry: [0.7, 900], grass: 0.5 }, cuyo: { dry: [0.9, 2700], grass: 0.4 },
  eastAfrica: { grass: 0.95 }, miombo: { grass: 0.5 }, kalahari: { grass: 0.8 }, southAfrica: { grass: 0.6 }, sahel: { grass: 0.7 }, horn: { grass: 0.4 }, ethiopia: { grass: 0.3 }, madagascar: { grass: 0.6 }, cerrado: { grass: 0.45 }, llanos: { grass: 0.5 }, chaco: { grass: 0.4 }, outback: { grass: 0.4 }, tropicalAustralia: { grass: 0.7 }, westAustralia: { grass: 0.35 },
  plains: { grass: 0.45 }, prairies: { grass: 0.35 }, rockies: { grass: 0.25 }, anatolia: { grass: 0.35 }, castile: { grass: 0.25 }, deccan: { grass: 0.35 }, rajasthan: { dry: [1, 9000], grass: 0.3 },
};
