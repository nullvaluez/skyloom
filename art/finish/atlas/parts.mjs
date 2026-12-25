/**
 * Which region of a country a point lies in. The countries' outlines come from
 * the map the game already ships (public/data/living-regions.json, Natural
 * Earth, public domain); inside them these lines are drawn by hand, along
 * mountains, rivers and old provinces, good to some twenty kilometres. The game
 * softens them (atlas/index.js), so nobody ever sees one.
 *
 * A rule is a region's key, or a function of latitude and longitude.
 */
const along = (v, pts) => { // the second number of a line of [a, b], at a = v
  if (v <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (v <= pts[i][0]) return pts[i - 1][1] + ((v - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])) * (pts[i][1] - pts[i - 1][1]);
  return pts[pts.length - 1][1];
};
/** North of a line given as [lon, lat], from west to east. */
const north = (lat, lon, ...line) => lat > along(lon, line);
/** East of a line given as [lat, lon], from south to north. */
const east = (lat, lon, ...line) => lon > along(lat, line);

const OHIO_RIVER = [[-94.6, 36.5], [-89.5, 36.5], [-89.1, 37], [-88, 37.5], [-86, 38], [-84.8, 39.1], [-82.6, 38.5], [-80.6, 40.6]];
function usa(lat, lon) {
  if (lat > 51) return 'alaska';
  if (lon < -150) return 'hawaii';
  if (lat < 20 || lon > -66) return 'caribbean';
  if (lon > -73.45 && north(lat, lon, [-73.7, 40.98], [-73, 41.17], [-71.8, 41.27]) && (lat < 45.02 || lon > -71.6)) return 'newEngland';
  if (lon > -80.52 && lat > 39.72 || lon > -77.7 && lat > 38.3) return 'northeast';
  if (lon > -87.6 && lat < 30.9 || lon > -94 && lat < 30.6 || lon > -98.5 && !north(lat, lon, [-98.5, 26], [-98, 28.2], [-96.5, 29.7], [-95.5, 30.4], [-93.8, 30.9])) return 'gulf';
  const nevada = east(lat, lon, [32.5, -114.6], [35, -114.6], [39, -120], [42, -120]);
  if (!nevada && lat < 42 && lon < -114) return lon > -117.1 && lat < 36 ? 'southwest' : 'california';
  if (lon < -103 && lat < (lon < -107.5 ? 38.7 : 37)) return 'southwest';
  if (lon < -121.3) return 'pacificNorthwest';
  if (lon < (lat > 45 ? -108 : -104.6)) return 'rockies';
  if (lon < -94.05 && lon > -103 && !north(lat, lon, [-103, 32], [-100, 34.4], [-97, 33.8], [-94.5, 33.7])) return 'texas';
  if (lon < -96.3) return 'plains';
  return north(lat, lon, ...OHIO_RIVER) ? 'midwest' : 'south';
}
function canada(lat, lon) {
  if (lat > 60 || lat > 56 && lon > -110) return 'canadaNorth';
  if (!east(lat, lon, [49, -114.1], [52, -117.3], [54, -120], [60, -120])) return 'britishColumbia';
  if (lon < -95.2) return 'prairies';
  if (lon > -59.7 && lat < 51.7 || lon > -69.1 && !north(lat, lon, [-69.1, 47.4], [-68, 48], [-66.4, 48.05], [-64.5, 47.9], [-60, 48])) return 'maritimes';
  return lon > -79.5 && north(lat, lon, [-79.5, 47], [-77, 46], [-75.7, 45.47], [-74.4, 45.2], [-74.3, 44.9]) ? 'quebec' : 'ontario';
}
function brazil(lat, lon) {
  if (lat < -24.2) return 'brazilSouth';
  if (lat > -9 && lon < -47 || lon < -60 && lat > -13.5) return 'amazon';
  if (lon > -46 && lat > -15) return 'brazilNortheast';
  if (lon < -51 || lat > -18) return 'cerrado';
  return 'brazil';
}
function argentina(lat, lon) {
  if (lat < -39) return 'patagonia';
  if (lon < (lat > -31 ? -64.8 : -66.6)) return lat > -31 ? 'andes' : 'cuyo';
  return lat > -30 ? 'chaco' : 'pampas';
}
function peru(lat, lon) {
  if (!east(lat, lon, [-18.4, -70], [-16.3, -72.2], [-13.5, -75.4], [-10.5, -77], [-7, -78.9], [-3.4, -79.9])) return 'peruCoast';
  return east(lat, lon, [-13.8, -69.5], [-12, -73.2], [-10, -75.2], [-8, -76.6], [-4, -77.8]) ? 'amazon' : 'andes';
}
const ALPS_SOUTH = [[6.6, 43.9], [7.3, 44.2], [7.5, 45.4], [8.5, 45.9], [9.5, 45.85], [10.5, 45.7], [11.5, 45.85], [12.5, 46.08], [13.7, 46.15]];
function italy(lat, lon) {
  if (lat < 38.3 && lon < 15.65) return 'sicily';
  if (lon < 9.9 && lat < 41.4) return 'sardinia';
  if (north(lat, lon, ...ALPS_SOUTH)) return 'alps';
  if (north(lat, lon, [6.6, 44.2], [8.3, 44.4], [9.8, 44.45], [11.3, 44.2], [12.6, 43.95])) return 'poValley';
  return north(lat, lon, [9, 41.6], [13.2, 41.4], [14.2, 42], [15, 42.4]) ? 'tuscany' : 'italySouth';
}
function france(lat, lon) {
  if (lat < 43.1 && lon > 8) return 'provence'; // Corsica
  if (lat < 10) return 'amazon'; // French Guiana
  if (east(lat, lon, [43.8, 6.9], [44.4, 6.2], [45, 5.8], [46.4, 6.05]) && lat < 46.6 && lat > 43.8) return 'alps';
  if (lon < -1.6 && lat > 47.25) return 'brittany';
  if (lat > 48.45 && lon < 1.6) return 'normandy';
  if (lon > 7 && lat > 47.4) return 'alsace';
  if (lat > 49.4) return 'picardy';
  if (lat < 44.7 && lon > 2.7) return 'provence';
  return lat < 46 && lon < 2.2 ? 'aquitaine' : 'france';
}
function germany(lat, lon) {
  if (lat < 47.72 && lon > 9.9) return 'alps';
  if (north(lat, lon, [6, 51.7], [8.5, 52.15], [10, 52.3], [14.8, 52.1])) return 'germanyNorth';
  if (lat > 49.35 || north(lat, lon, [8, 49.1], [10, 49.35], [12.4, 49.35])) return 'germanyMiddle';
  return lon < 9 ? 'blackForest' : 'bavaria';
}
function spain(lat, lon) {
  if (lat < 30) return 'canaries';
  if (north(lat, lon, [-9, 41.8], [-6.8, 42.5], [-2.5, 42.8], [-1, 42.5], [2, 42.25])) return 'greenSpain';
  if (lon > -0.9 && lat > 37.5 || lon > 0.4) return 'levante';
  return north(lat, lon, [-7.5, 38], [-5, 38.4], [-2.4, 38.3], [-1, 37.6]) ? 'castile' : 'andalusia';
}
function russia(lat, lon) {
  if (lat > 68 || lon < 0) return 'arctic';
  if (lon < 60) return lat < 44.6 && lon > 36.5 ? 'caucasus' : lat > 63 ? 'russiaNorth' : 'russia';
  return lon > 130 ? 'russiaFarEast' : 'siberia';
}
function turkey(lat, lon) {
  if (lon > 31 && lat > 40.75) return 'blackSea';
  return lon < 28.6 || !north(lat, lon, [28, 37.6], [30.5, 37.3], [33, 36.7], [35.3, 37.3], [36.4, 37.1]) && lon < 36.6 ? 'turkishCoast' : 'anatolia';
}
function india(lat, lon) {
  if (lon > 91 && lat < 15) return 'thailandSouth'; // the Andamans
  if (north(lat, lon, [73, 32.4], [76, 32], [78, 30.4], [80, 29.2]) && lon < 81.5 || lat > 26.9 && lon > 88) return 'himalaya';
  if (lon > 89.7) return 'assam';
  if (lon > 85.8 && lat > 19.5) return 'bengal';
  if (lat < 15.6 && !east(lat, lon, [8.1, 77.25], [10, 77], [11.5, 76.25], [13, 75.2], [15.6, 74.25])) return 'kerala';
  if (lat < 15.8) return 'southIndia';
  if (lon < 76.4 && lat > 22) return lat > 29.6 ? 'punjab' : 'rajasthan';
  return lat > 23.6 ? 'northIndia' : 'deccan';
}
function china(lat, lon) {
  if (lon < 96.5 && lat > 36.4) return 'xinjiang';
  if (lon < 99.3 && lat > 28 || lon < 102 && lat > 30.5 && lat < 36.4) return 'tibet';
  if (lat > 40.7) return lon > 118.6 ? 'manchuria' : 'gobi';
  if (lon < 103 && lat > 36) return 'gobi';
  if (lat > 34 && lon < 111.3) return 'loess';
  if (lat > 33.3) return 'northChina';
  if (lon < 108.6 && lat > 28.2) return 'sichuan';
  if (lon < 106 && lat < 28.2) return 'yunnan';
  if (lat < 27 && lon < 111.4) return 'karst';
  return lat < 25.3 ? 'lingnan' : 'jiangnan';
}
function indonesia(lat, lon) {
  if (lon > 130.8) return 'papua';
  if (lon < 114.45 && lat < -5.75 && lon > 105) return 'java';
  if (lat < -7.9 && lon < 116.8) return 'bali';
  if (lat < -7.5) return 'nusa';
  if (lon < 108.4) return 'sumatra';
  return lon < 118.9 ? 'borneo' : 'sulawesi';
}
function australia(lat, lon) {
  if (lat < -39.4) return 'tasmania';
  if (lon < 119.8 && lat < -29.3) return 'westAustralia';
  if (lat > -19.6 && (lon > 144 || lat > -16.5)) return 'tropicalAustralia';
  return east(lat, lon, [-39, 138], [-35.2, 138], [-33, 137.4], [-32.9, 147], [-28, 150.4], [-23, 148.6], [-19.6, 146]) || lat < -34.2 && lon > 134.5 ? 'australia' : 'outback';
}
const DESERT = (rest, at = 17) => (lat) => (lat > at ? 'sahara' : rest);
const NILE = [[21.9, 31.4], [24.1, 32.9], [25.6, 32.65], [26.2, 32.2], [26.6, 31.6], [28.1, 30.75], [29.9, 31.2], [31.6, 31.1]];

export const PARTS = {
  USA: usa, CAN: canada, BRA: brazil, ARG: argentina, PER: peru, ITA: italy, FRA: france, DEU: germany, ESP: spain, RUS: russia, TUR: turkey, IND: india, KAS: 'himalaya', CHN: china, IDN: indonesia, AUS: australia,
  MEX: (lat, lon) => (lon > -91.6 ? 'yucatan' : lat > 24 && lon > -100 && lat < 25 || lat > 23.6 ? 'mexicoNorth' : 'mexico'),
  GTM: 'centralAmerica', BLZ: 'centralAmerica', SLV: 'centralAmerica', HND: 'centralAmerica', NIC: 'centralAmerica', CRI: 'centralAmerica', PAN: 'centralAmerica',
  CUB: 'cuba',
  COL: (lat, lon) => (lat > 8 ? 'caribbeanCoast' : east(lat, lon, [0.5, -76.4], [4, -73.4], [7, -71.8]) ? (lat > 3.4 ? 'llanos' : 'amazon') : 'andes'),
  VEN: (lat) => (lat > 9.2 ? 'caribbeanCoast' : lat > 6.6 ? 'llanos' : 'amazon'), GUY: 'amazon', SUR: 'amazon', TTO: 'caribbean',
  ECU: (lat, lon) => (lon > -77.7 ? 'amazon' : lon < -88 ? 'islands' : 'andes'),
  BOL: (lat, lon) => (lon < -64.6 && lat < -15 || lon < -67.4 && lat < -14 ? 'andes' : lat > -16 ? 'amazon' : 'chaco'), PRY: 'chaco', URY: 'pampas', FLK: 'patagonia',
  CHL: (lat, lon) => (lon < -100 ? 'islands' : lat > -29 ? 'atacama' : lat > -38.8 ? 'chile' : 'patagonia'),
  GBR: (lat, lon) => (lon < -5.35 && lat > 54 && lat < 55.35 ? 'ireland' : north(lat, lon, [-6, 54.6], [-3.4, 54.96], [-2.95, 55.05], [-2, 55.82]) ? 'scotland' : lat > 51.35 && lat < 53.45 && !east(lat, lon, [51.35, -2.68], [51.9, -3], [52.5, -3.05], [53.3, -2.95]) ? 'wales' : 'england'),
  IRL: 'ireland', JEY: 'normandy', GGY: 'normandy', IMN: 'england', ISL: 'iceland', FRO: 'iceland', GRL: 'greenland', ALD: 'finland',
  NOR: (lat, lon) => (lat > 73 ? 'arctic' : lat > 68.6 && lon > 21.5 ? 'lapland' : 'norway'), SWE: (lat) => (lat > 65 ? 'lapland' : 'sweden'), FIN: (lat) => (lat > 66 ? 'lapland' : 'finland'), DNK: 'denmark',
  EST: 'baltic', LVA: 'baltic', LTU: 'baltic', NLD: (lat) => (lat < 20 ? 'caribbean' : 'netherlands'), BEL: (lat, lon) => (lat > 50.65 ? 'flanders' : 'ardennes'), LUX: 'ardennes',
  CHE: (lat, lon) => (north(lat, lon, [6, 46.4], [7.3, 46.75], [8.3, 47.02], [9.6, 47.35]) ? 'switzerland' : 'alps'), LIE: 'alps',
  AUT: (lat, lon) => (lon < 15.7 && !north(lat, lon, [9.5, 47.7], [13, 47.95], [15, 47.95], [15.8, 47.8]) ? 'alps' : 'austria'), SVN: (lat, lon) => (lon < 14.4 && lat > 46.05 ? 'alps' : 'austria'),
  PRT: (lat, lon) => (lon < -15 ? 'azores' : 'portugal'), MCO: 'provence', AND: 'greenSpain', SMR: 'tuscany', VAT: 'tuscany', MLT: 'malta',
  HRV: (lat, lon) => (lat < 44.9 || lon < 14.75 ? 'dalmatia' : 'hungary'), MNE: 'dalmatia', BIH: 'balkans', SRB: (lat) => (lat > 44.9 ? 'hungary' : 'balkans'), KOS: 'balkans', MKD: 'balkans', ALB: 'balkans', BGR: 'bulgaria',
  GRC: (lat, lon) => (lat < 35.75 ? 'crete' : lat < 37.85 && lat > 36.2 && lon > 24.15 && lon < 26.1 ? 'cyclades' : 'greece'), CYP: 'cyprus', CYN: 'cyprus',
  HUN: 'hungary', CZE: 'bohemia', SVK: 'carpathians', POL: (lat) => (lat < 49.75 ? 'carpathians' : 'poland'), ROU: (lat, lon) => (lat > 45.55 && lon > 22.4 && lon < 26.1 ? 'transylvania' : 'romania'), MDA: 'romania', UKR: (lat, lon) => (lon < 25 && lat < 49.2 ? 'carpathians' : 'ukraine'), BLR: 'belarus',
  GEO: 'caucasus', ARM: 'caucasus', AZE: 'caucasus',
  SYR: 'levant', LBN: 'levant', JOR: 'levant', ISR: (lat) => (lat < 31 ? 'arabia' : 'levant'), PSX: 'levant', IRQ: 'mesopotamia', IRN: (lat, lon) => (lat > 36.3 && lon > 48.7 && lon < 54.5 ? 'caspian' : 'iran'), AFG: 'afghanistan',
  SAU: (lat, lon) => (lon > 49.2 && lat > 24.4 ? 'gulfStates' : 'arabia'), ARE: 'gulfStates', QAT: 'gulfStates', BHR: 'gulfStates', KWT: 'gulfStates', OMN: 'oman', YEM: 'yemen',
  MAR: (lat) => (lat < 29.2 ? 'sahara' : 'morocco'), SAH: 'sahara', DZA: (lat) => (lat > 34.4 ? 'maghreb' : 'sahara'), TUN: (lat) => (lat > 33.6 ? 'maghreb' : 'sahara'), LBY: (lat) => (lat > 31.2 ? 'maghreb' : 'sahara'),
  EGY: (lat, lon) => (Math.abs(lon - along(lat, NILE)) < (lat > 30.05 ? 1.35 : 0.42) ? 'egypt' : 'sahara'),
  MRT: DESERT('sahel'), MLI: DESERT('sahel'), NER: DESERT('sahel'), TCD: DESERT('sahel'), SDN: DESERT('sahel', 17.5), SEN: 'sahel', GMB: 'sahel', BFA: 'sahel', NGA: (lat) => (lat > 10.8 ? 'sahel' : 'westAfrica'),
  GNB: 'westAfrica', GIN: 'westAfrica', SLE: 'westAfrica', LBR: 'westAfrica', CIV: 'westAfrica', GHA: 'westAfrica', TGO: 'westAfrica', BEN: 'westAfrica', CPV: 'canaries',
  CMR: (lat) => (lat > 9 ? 'sahel' : 'congo'), CAF: 'congo', COG: 'congo', GAB: 'congo', GNQ: 'congo', STP: 'congo', COD: (lat) => (lat < -7.5 ? 'miombo' : 'congo'),
  ETH: (lat, lon) => (lon > 42.4 ? 'horn' : 'ethiopia'), ERI: 'ethiopia', DJI: 'horn', SOM: 'horn', SOL: 'horn', SDS: 'eastAfrica', UGA: 'eastAfrica', RWA: 'eastAfrica', BDI: 'eastAfrica', KEN: (lat, lon) => (lat > 1.6 && lon > 36.5 ? 'horn' : 'eastAfrica'), TZA: 'eastAfrica',
  AGO: 'miombo', ZMB: 'miombo', ZWE: 'miombo', MWI: 'miombo', MOZ: 'miombo', BWA: 'kalahari', NAM: (lat, lon) => (lon < 16 ? 'namib' : 'kalahari'),
  ZAF: (lat, lon) => (lat < -31.8 && lon < 21 || lat < -33.5 && lon < 24 ? 'cape' : lon < 22.5 && lat > -30.8 ? 'kalahari' : 'southAfrica'), LSO: 'southAfrica', SWZ: 'southAfrica',
  MDG: 'madagascar', MUS: 'indianOcean', SYC: 'indianOcean', COM: 'indianOcean', IOT: 'indianOcean', MDV: 'indianOcean', LKA: 'sriLanka',
  KAZ: (lat, lon) => (lat > 48 ? 'steppe' : 'centralAsia'), UZB: 'centralAsia', TKM: 'centralAsia', KGZ: 'pamir', TJK: 'pamir', MNG: 'mongolia',
  PAK: (lat, lon) => (lat > 34.6 ? 'himalaya' : lon > 70.6 && lat > 28 ? 'punjab' : 'pakistan'), NPL: 'himalaya', BTN: 'himalaya', BGD: 'bengal',
  MMR: 'burma', THA: (lat) => (lat < 11.2 ? 'thailandSouth' : 'thailand'), LAO: 'laos', KHM: 'cambodia', VNM: (lat) => (lat > 17 ? 'vietnamNorth' : 'vietnam'), MYS: (lat, lon) => (lon > 109 ? 'borneo' : 'malaya'), BRN: 'borneo', SGP: 'singapore', PHL: 'philippines', TLS: 'nusa',
  PNG: 'papua', SLB: 'melanesia', VUT: 'melanesia', FJI: 'melanesia', NCL: 'melanesia', NZL: 'newZealand', NFK: 'newZealand',
  HKG: 'hongkong', MAC: 'hongkong', TWN: 'taiwan', KOR: 'korea', PRK: 'northKorea', JPN: (lat) => (lat > 41.45 ? 'hokkaido' : lat < 29.6 ? 'okinawa' : 'japan'),
  ATA: 'antarctica', ATF: 'patagonia', SGS: 'patagonia', HMD: 'patagonia',
  SPM: 'maritimes', BMU: 'caribbean', SHN: 'canaries', ATC: 'indianOcean', IOA: 'indianOcean',
};
/** Countries without a rule go by their part of the world. */
export const BY_PART = { Caribbean: 'caribbean', Micronesia: 'islands', Polynesia: 'islands', Melanesia: 'melanesia' };
