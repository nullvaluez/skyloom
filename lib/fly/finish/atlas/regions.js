/**
 * The regions of the atlas: key: [the family it belongs to, its climate]. A
 * family may belong to a wider one, up to `world`. Facts are looked up from the
 * region upwards, so a column names a family once and a region only where it
 * differs.
 *
 * The order is baked into borders.js: new regions go to the end, then
 * `node art/finish/atlas/bake.mjs`.
 */
export const REGIONS = {
  // North America
  newEngland: ['northAmerica', 'continental'], northeast: ['northAmerica', 'continental'], midwest: ['northAmerica', 'continental'], south: ['northAmerica', 'humid'], gulf: ['northAmerica', 'humid'], texas: ['northAmerica', 'humid'],
  plains: ['northAmerica', 'steppe'], rockies: ['northAmerica', 'highland'], southwest: ['northAmerica', 'desert'], california: ['northAmerica', 'mediterranean'], pacificNorthwest: ['northAmerica', 'oceanic'], alaska: ['northAmerica', 'boreal'], hawaii: ['islands', 'rainforest'],
  britishColumbia: ['northAmerica', 'boreal'], prairies: ['northAmerica', 'steppe'], ontario: ['northAmerica', 'continental'], quebec: ['northAmerica', 'continental'], maritimes: ['northAmerica', 'continental'], canadaNorth: ['northAmerica', 'boreal'],
  // Latin America
  mexico: ['latam', 'highland'], mexicoNorth: ['latam', 'desert'], yucatan: ['latam', 'savanna'], centralAmerica: ['latam', 'rainforest'], cuba: ['caribbean', 'savanna'], caribbean: ['latam', 'savanna'], caribbeanCoast: ['caribbean', 'savanna'],
  llanos: ['latam', 'savanna'], amazon: ['latam', 'rainforest'], andes: ['latam', 'highland'], peruCoast: ['latam', 'desert'], atacama: ['latam', 'desert'], chile: ['latam', 'mediterranean'], patagonia: ['latam', 'steppe'], cuyo: ['latam', 'steppe'],
  pampas: ['latam', 'humid'], chaco: ['latam', 'savanna'], brazil: ['latam', 'savanna'], brazilSouth: ['latam', 'humid'], brazilNortheast: ['latam', 'savanna'], cerrado: ['latam', 'savanna'],
  // Europe
  england: ['britain', 'oceanic'], wales: ['britain', 'oceanic'], scotland: ['britain', 'oceanic'], ireland: ['britain', 'oceanic'], iceland: ['nordic', 'tundra'], greenland: ['nordic', 'ice'], norway: ['nordic', 'boreal'], sweden: ['nordic', 'boreal'], finland: ['nordic', 'boreal'], lapland: ['nordic', 'boreal'], denmark: ['nordic', 'oceanic'],
  baltic: ['eastEurope', 'continental'], netherlands: ['northEurope', 'oceanic'], flanders: ['northEurope', 'oceanic'], ardennes: ['northEurope', 'oceanic'], germanyNorth: ['northEurope', 'oceanic'], germanyMiddle: ['centralEurope', 'oceanic'], blackForest: ['centralEurope', 'oceanic'], bavaria: ['centralEurope', 'continental'],
  alps: ['centralEurope', 'highland'], switzerland: ['centralEurope', 'oceanic'], austria: ['centralEurope', 'continental'], bohemia: ['centralEurope', 'continental'], hungary: ['centralEurope', 'continental'], carpathians: ['eastEurope', 'highland'], poland: ['eastEurope', 'continental'],
  picardy: ['northEurope', 'oceanic'], normandy: ['northEurope', 'oceanic'], brittany: ['northEurope', 'oceanic'], alsace: ['centralEurope', 'oceanic'], france: ['northEurope', 'oceanic'], aquitaine: ['mediterranean', 'oceanic'], provence: ['mediterranean', 'mediterranean'],
  greenSpain: ['mediterranean', 'oceanic'], castile: ['mediterranean', 'steppe'], levante: ['mediterranean', 'mediterranean'], andalusia: ['mediterranean', 'mediterranean'], canaries: ['mediterranean', 'steppe'], portugal: ['mediterranean', 'mediterranean'], azores: ['mediterranean', 'oceanic'],
  poValley: ['mediterranean', 'humid'], tuscany: ['mediterranean', 'mediterranean'], italySouth: ['mediterranean', 'mediterranean'], sicily: ['mediterranean', 'mediterranean'], sardinia: ['mediterranean', 'mediterranean'], malta: ['mediterranean', 'mediterranean'],
  dalmatia: ['mediterranean', 'mediterranean'], balkans: ['mediterranean', 'continental'], bulgaria: ['mediterranean', 'continental'], greece: ['mediterranean', 'mediterranean'], cyclades: ['greece', 'mediterranean'], crete: ['greece', 'mediterranean'], cyprus: ['mediterranean', 'mediterranean'],
  transylvania: ['eastEurope', 'continental'], romania: ['eastEurope', 'continental'], ukraine: ['eastEurope', 'continental'], belarus: ['eastEurope', 'continental'], russia: ['eastEurope', 'continental'], russiaNorth: ['eastEurope', 'boreal'], siberia: ['eastEurope', 'boreal'], russiaFarEast: ['eastEurope', 'boreal'], arctic: ['nordic', 'ice'], caucasus: ['nearEast', 'highland'],
  // Near East, North Africa
  anatolia: ['nearEast', 'steppe'], turkishCoast: ['nearEast', 'mediterranean'], blackSea: ['nearEast', 'oceanic'], levant: ['nearEast', 'mediterranean'], mesopotamia: ['nearEast', 'desert'], iran: ['nearEast', 'desert'], caspian: ['nearEast', 'humid'], arabia: ['nearEast', 'desert'], gulfStates: ['nearEast', 'desert'], oman: ['nearEast', 'desert'], yemen: ['nearEast', 'highland'],
  morocco: ['northAfrica', 'steppe'], maghreb: ['northAfrica', 'mediterranean'], sahara: ['northAfrica', 'desert'], egypt: ['northAfrica', 'desert'],
  // Africa
  sahel: ['africa', 'savanna'], westAfrica: ['africa', 'savanna'], congo: ['africa', 'rainforest'], ethiopia: ['africa', 'highland'], horn: ['africa', 'desert'], eastAfrica: ['africa', 'savanna'],
  miombo: ['southernAfrica', 'savanna'], kalahari: ['southernAfrica', 'steppe'], namib: ['southernAfrica', 'desert'], southAfrica: ['southernAfrica', 'steppe'], cape: ['southernAfrica', 'mediterranean'], madagascar: ['africa', 'savanna'], indianOcean: ['islands', 'rainforest'],
  // Asia
  steppe: ['centralAsia', 'steppe'], centralAsia: ['asia', 'desert'], pamir: ['centralAsia', 'highland'], afghanistan: ['centralAsia', 'steppe'], mongolia: ['centralAsia', 'steppe'],
  pakistan: ['southAsia', 'desert'], punjab: ['southAsia', 'steppe'], himalaya: ['southAsia', 'highland'], rajasthan: ['southAsia', 'desert'], northIndia: ['southAsia', 'monsoon'], deccan: ['southAsia', 'savanna'], southIndia: ['southAsia', 'savanna'], kerala: ['southAsia', 'monsoon'], bengal: ['southAsia', 'monsoon'], assam: ['southAsia', 'monsoon'], sriLanka: ['southAsia', 'monsoon'],
  burma: ['tropicalAsia', 'monsoon'], thailand: ['tropicalAsia', 'savanna'], thailandSouth: ['tropicalAsia', 'monsoon'], laos: ['tropicalAsia', 'monsoon'], cambodia: ['tropicalAsia', 'savanna'], vietnamNorth: ['tropicalAsia', 'humid'], vietnam: ['tropicalAsia', 'monsoon'], malaya: ['tropicalAsia', 'rainforest'], singapore: ['tropicalAsia', 'rainforest'],
  borneo: ['tropicalAsia', 'rainforest'], sumatra: ['tropicalAsia', 'rainforest'], java: ['tropicalAsia', 'monsoon'], bali: ['tropicalAsia', 'monsoon'], nusa: ['tropicalAsia', 'savanna'], sulawesi: ['tropicalAsia', 'rainforest'], papua: ['melanesia', 'rainforest'], philippines: ['tropicalAsia', 'monsoon'],
  tibet: ['eastAsia', 'tundra'], xinjiang: ['centralAsia', 'desert'], gobi: ['eastAsia', 'desert'], manchuria: ['eastAsia', 'continental'], northChina: ['eastAsia', 'continental'], loess: ['eastAsia', 'steppe'], jiangnan: ['eastAsia', 'humid'], lingnan: ['eastAsia', 'humid'], karst: ['eastAsia', 'humid'], sichuan: ['eastAsia', 'humid'], yunnan: ['eastAsia', 'highland'],
  hongkong: ['eastAsia', 'humid'], taiwan: ['eastAsia', 'humid'], korea: ['eastAsia', 'continental'], northKorea: ['eastAsia', 'continental'], japan: ['eastAsia', 'humid'], hokkaido: ['japan', 'continental'], okinawa: ['japan', 'humid'],
  // Oceania, the rest
  australia: ['oceania', 'oceanic'], tropicalAustralia: ['oceania', 'savanna'], westAustralia: ['oceania', 'mediterranean'], outback: ['oceania', 'desert'], tasmania: ['oceania', 'oceanic'], newZealand: ['oceania', 'oceanic'],
  melanesia: ['islands', 'rainforest'], islands: ['tropicalAsia', 'rainforest'], antarctica: ['world', 'ice'], ocean: ['world', 'oceanic'],
};
/** Families that are not regions themselves, and the wider one each belongs to. `asia`, `europe` and `arid` are there for facts a whole part of the world shares. */
export const FAMILIES = {
  northAmerica: 'world', latam: 'world', europe: 'world', northEurope: 'europe', centralEurope: 'europe', eastEurope: 'europe', mediterranean: 'europe', nordic: 'europe', britain: 'northEurope',
  arid: 'world', nearEast: 'arid', northAfrica: 'arid', africa: 'world', southernAfrica: 'africa', asia: 'world', southAsia: 'asia', eastAsia: 'asia', tropicalAsia: 'asia', oceania: 'world',
};
/**
 * Cities that build unlike the land round them: key: [lat, lon, reach in km, region]. A city stands before its region in every lookup.
 * The first that holds the point wins, so a quarter comes before its city.
 */
export const CITIES = {
  manhattan: [40.785, -73.968, 0, 'northeast'], brooklyn: [40.69, -73.92, 21, 'northeast'], chicago: [41.88, -87.68, 28, 'midwest'], sanfrancisco: [37.765, -122.443, 10, 'california'], losangeles: [34.03, -118.27, 45, 'california'], lasvegas: [36.13, -115.17, 24, 'southwest'], miami: [25.79, -80.2, 25, 'gulf'], neworleans: [29.96, -90.07, 12, 'gulf'],
  paris: [48.8605, 2.342, 10.5, 'france'], parisSuburb: [48.86, 2.35, 27, 'france'], london: [51.505, -0.11, 25, 'england'], barcelona: [41.395, 2.16, 9, 'levante'], venice: [45.437, 12.335, 6, 'poValley'], amsterdam: [52.37, 4.895, 8, 'netherlands'], rome: [41.9, 12.49, 14, 'tuscany'], berlin: [52.515, 13.4, 22, 'germanyNorth'], moscow: [55.75, 37.62, 32, 'russia'], stpetersburg: [59.935, 30.32, 20, 'russia'],
  istanbul: [41.04, 28.98, 32, 'turkishCoast'], cairo: [30.04, 31.23, 28, 'egypt'], cappadocia: [38.645, 34.835, 15, 'anatolia'], mardin: [37.31, 40.74, 9, 'anatolia'], dubai: [25.16, 55.25, 32, 'gulfStates'], capetown: [-33.95, 18.5, 24, 'cape'],
  tokyo: [35.69, 139.72, 34, 'japan'], osaka: [34.68, 135.5, 22, 'japan'], shanghai: [31.23, 121.47, 30, 'jiangnan'], beijing: [39.91, 116.4, 32, 'northChina'], bangkok: [13.75, 100.53, 26, 'thailand'], mumbai: [19.08, 72.88, 22, 'deccan'], delhi: [28.62, 77.2, 28, 'northIndia'],
  cotswolds: [51.87, -1.87, 40, 'england'], liguria: [44.25, 9.3, 62, 'tuscany'], trulli: [40.78, 17.26, 13, 'italySouth'], naples: [40.85, 14.25, 13, 'italySouth'],
  fez: [34.06, -4.99, 9, 'morocco'], marrakech: [31.63, -7.99, 14, 'morocco'], chefchaouen: [35.169, -5.266, 5, 'morocco'], yazd: [31.9, 54.36, 13, 'iran'], jaipur: [26.92, 75.82, 13, 'rajasthan'], jodhpur: [26.3, 73.02, 9, 'rajasthan'], jaisalmer: [26.913, 70.912, 8, 'rajasthan'], kathmandu: [27.7, 85.34, 19, 'himalaya'], maasai: [-1.7, 35.3, 120, 'eastAfrica'], cusco: [-13.52, -71.96, 12, 'andes'],
  mexicocity: [19.4, -99.13, 28, 'mexico'], rio: [-22.92, -43.3, 24, 'brazil'], saopaulo: [-23.56, -46.64, 28, 'brazil'], medellin: [6.25, -75.57, 11, 'andes'], buenosaires: [-34.61, -58.44, 20, 'pampas'], sydney: [-33.87, 151.18, 28, 'australia'],
};
