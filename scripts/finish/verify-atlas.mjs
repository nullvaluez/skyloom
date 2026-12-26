/**
 * The atlas knows where it is: points all over the world with the country, region
 * and city they must fall in, every name in every table is one that exists, and an
 * answer is quick. Pure Node.
 *
 *   node scripts/finish/verify-atlas.mjs
 */
import fs from 'node:fs';
import { parse } from 'acorn';
import { COLUMNS, recordOf } from '../../lib/fly/finish/atlas/all.js';
import { BORDERS } from '../../lib/fly/finish/atlas/borders.js';
import { factsOf, placeOf } from '../../lib/fly/finish/atlas/index.js';
import { CITIES, FAMILIES, REGIONS } from '../../lib/fly/finish/atlas/regions.js';

let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log(`FAIL ${what}`); } };

// name, lat, lon, country, region, city
const POINTS = `
Columbus 40.11 -83.07 USA midwest; Boston 42.36 -71.06 USA newEngland; Stowe 44.47 -72.69 USA newEngland; Philadelphia 39.95 -75.17 USA northeast; Long_Island 40.75 -73.2 USA northeast; Midtown 40.755 -73.985 USA northeast manhattan; Brooklyn 40.68 -73.95 USA northeast brooklyn
Atlanta 33.75 -84.39 USA south; Louisville 38.2 -85.7 USA south; Orlando 28.54 -81.38 USA gulf; Austin 30.4 -97.75 USA texas; Omaha 41.26 -96.2 USA midwest; Wichita 37.69 -97.34 USA plains; Denver 39.74 -104.99 USA rockies; Phoenix 33.45 -112.07 USA southwest; Santa_Fe 35.69 -105.94 USA southwest; Las_Vegas 36.12 -115.17 USA southwest lasvegas
San_Francisco 37.77 -122.42 USA california sanfrancisco; San_Diego 32.75 -117.15 USA california; Seattle 47.6 -122.33 USA pacificNorthwest; Anchorage 61.2 -149.9 USA alaska; Honolulu 21.31 -157.86 USA hawaii; Chicago 41.88 -87.63 USA midwest chicago; Toronto 43.7 -79.4 CAN ontario; Montreal 45.5 -73.6 CAN quebec; Halifax 44.65 -63.57 CAN maritimes; Calgary 51.05 -114.0 CAN prairies; Vancouver 49.25 -123.1 CAN britishColumbia
Tijuana 32.4 -117.0 MEX mexicoNorth; Oaxaca 17.07 -96.72 MEX mexico; Merida 20.97 -89.6 MEX yucatan; Havana 23.13 -82.36 CUB cuba; San_Juan 18.4 -66.08 PRI caribbean; Cartagena 10.4 -75.5 COL caribbeanCoast; Bogota 4.65 -74.1 COL andes; Cusco -13.53 -71.97 PER andes cusco; Lima -12.05 -77.0 PER peruCoast; Manaus -3.1 -60.0 BRA amazon; Salvador -12.95 -38.45 BRA brazilNortheast; Sao_Paulo -23.55 -46.63 BRA brazil saopaulo; Blumenau -26.92 -49.07 BRA brazilSouth; Mendoza -32.89 -68.83 ARG cuyo; Rosario -32.95 -60.66 ARG pampas; Santiago -33.45 -70.66 CHL chile; Punta_Arenas -53.15 -70.9 CHL patagonia; La_Paz -16.5 -68.15 BOL andes
Paris 48.86 2.35 FRA france paris; Versailles 48.8 2.12 FRA france parisSuburb; Rennes 48.11 -1.68 FRA brittany; Strasbourg 48.58 7.72 FRA alsace; Avignon 43.95 4.81 FRA provence; Chamonix 45.92 6.87 FRA alps; Munich 48.14 11.58 DEU bavaria; Hamburg 53.55 10 DEU germanyNorth; Garmisch 47.5 11.1 DEU alps; Frankfurt 50.11 8.68 DEU germanyMiddle; Freiburg 48.0 7.95 DEU blackForest; Salzburg 47.8 13.1 AUT alps; Vienna 48.2 16.37 AUT austria; Zurich 47.4 8.55 CHE switzerland; Lauterbrunnen 46.59 7.91 CHE alps; Bozen 46.5 11.35 ITA alps
Amsterdam 52.37 4.9 NLD netherlands amsterdam; Bruges 51.2 3.22 BEL flanders; London 51.5 -0.12 GBR england london; Leeds 53.8 -1.55 GBR england; Cardiff 51.5 -3.2 GBR wales; Inverness 57.48 -4.22 GBR scotland; Belfast 54.6 -5.93 GBR ireland; Galway 53.27 -9.05 IRL ireland; Reykjavik 64.13 -21.9 ISL iceland; Bergen 60.39 5.35 NOR norway; Stockholm 59.33 18.06 SWE sweden; Helsinki 60.17 24.94 FIN finland; Aarhus 56.15 10.2 DNK denmark; Riga 56.95 24.1 LVA baltic; Krakow 50.06 19.94 POL poland; Prague 50.08 14.43 CZE bohemia; Budapest 47.5 19.05 HUN hungary; Sibiu 45.8 24.15 ROU transylvania
Milan 45.46 9.19 ITA poValley; Florence 43.77 11.25 ITA tuscany; Bari 41.12 16.87 ITA italySouth; Palermo 38.1 13.36 ITA sicily; Seville 37.39 -5.98 ESP andalusia; Toledo 39.86 -4.03 ESP castile; Valencia 39.47 -0.4 ESP levante; Bilbao 43.26 -2.93 ESP greenSpain; Lisbon 38.72 -9.14 PRT portugal; Dubrovnik 42.65 18.09 HRV dalmatia; Santorini 36.4 25.45 GRC cyclades; Athens 37.98 23.73 GRC greece; Heraklion 35.33 25.13 GRC crete; Kyiv 50.45 30.5 UKR ukraine; Moscow 55.75 37.62 RUS russia moscow; Novosibirsk 55.03 82.9 RUS siberia; Tbilisi 41.7 44.8 GEO caucasus
Goreme 38.64 34.83 TUR anatolia cappadocia; Izmir 38.42 27.14 TUR turkishCoast; Istanbul 41.01 28.97 TUR turkishCoast istanbul; Trabzon 41.0 39.72 TUR blackSea; Tel_Aviv 32.08 34.8 ISR levant; Baghdad 33.3 44.4 IRQ mesopotamia; Yazd 31.9 54.36 IRN iran yazd; Dubai 25.2 55.27 ARE gulfStates dubai; Sanaa 15.35 44.2 YEM yemen; Marrakesh 31.63 -8.0 MAR morocco marrakech; Cairo 30.05 31.24 EGY egypt cairo; Luxor 25.7 32.64 EGY egypt; Siwa 29.2 25.52 EGY sahara
Bamako 12.65 -8.0 MLI sahel; Lagos 6.5 3.4 NGA westAfrica; Kinshasa -4.33 15.31 COD congo; Addis_Ababa 9.03 38.74 ETH ethiopia; Nairobi -1.29 36.82 KEN eastAfrica; Harare -17.83 31.05 ZWE miombo; Cape_Town -33.93 18.45 ZAF cape capetown; Johannesburg -26.2 28.05 ZAF southAfrica; Swakopmund -22.68 14.53 NAM namib; Antananarivo -18.9 47.52 MDG madagascar
Almaty 43.24 76.9 KAZ centralAsia; Ulaanbaatar 47.9 106.9 MNG mongolia; Kabul 34.53 69.17 AFG afghanistan; Lahore 31.55 74.34 PAK punjab; Kathmandu 27.7 85.32 NPL himalaya kathmandu; Jaipur 26.91 75.79 IND rajasthan jaipur; Varanasi 25.32 82.99 IND northIndia; Kochi 9.95 76.3 IND kerala; Madurai 9.92 78.12 IND southIndia; Kolkata 22.57 88.36 IND bengal; Kandy 7.29 80.64 LKA sriLanka
Yangon 16.85 96.17 MMR burma; Chiang_Mai 18.79 98.98 THA thailand; Phuket 7.89 98.39 THA thailandSouth; Hanoi 21.03 105.85 VNM vietnamNorth; Ho_Chi_Minh 10.78 106.7 VNM vietnam; Penang 5.41 100.33 MYS malaya; Singapore 1.3 103.85 SGP singapore; Yogyakarta -7.8 110.37 IDN java; Ubud -8.51 115.26 IDN bali; Manila 14.6 120.98 PHL philippines
Lhasa 29.65 91.13 CHN tibet; Kashgar 39.47 75.99 CHN xinjiang; Harbin 45.8 126.53 CHN manchuria; Xian 34.27 108.95 CHN loess; Suzhou 31.3 120.6 CHN jiangnan; Guangzhou 23.13 113.26 CHN lingnan; Guilin 25.27 110.29 CHN karst; Chengdu 30.66 104.06 CHN sichuan; Hong_Kong 22.3 114.17 HKG hongkong; Seoul 37.55 126.99 KOR korea; Kyoto 35.0 135.77 JPN japan; Tokyo 35.68 139.75 JPN japan tokyo; Sapporo 43.06 141.35 JPN hokkaido; Naha 26.21 127.68 JPN okinawa
Melbourne -37.81 144.96 AUS australia; Alice_Springs -23.7 133.88 AUS outback; Cairns -16.92 145.77 AUS tropicalAustralia; Perth -31.95 115.86 AUS westAustralia; Hobart -42.88 147.33 AUS tasmania; Auckland -36.85 174.76 NZL newZealand; Bora_Bora -16.5 -151.74 PYF islands; Suva -18.14 178.44 FJI melanesia; Mid_Atlantic 35 -40 - ocean; South_Pole -89 0 ATA antarctica
`.trim().split(/[;\n]/).map((s) => s.trim().split(' '));
for (const [name, lat, lon, country, region, city] of POINTS) {
  const p = placeOf(+lat, +lon);
  check((p.country ?? '-') === country && p.region === region && (p.city ?? undefined) === city, `${name}: ${p.country} ${p.region} ${p.city ?? ''}, wanted ${country} ${region} ${city ?? ''}`);
}

// Every name a table uses exists, and every region leads up to the world.
const known = new Set(['world', ...Object.keys(REGIONS), ...Object.keys(FAMILIES), ...Object.keys(CITIES), ...Object.values(REGIONS).map((r) => `~${r[1]}`), ...BORDERS.pairs.match(/\b[A-Z]{3}/g)]);
for (const [column, table] of Object.entries(COLUMNS)) { check(table.world, `${column} has no word for the whole world`); for (const k of Object.keys(table)) check(known.has(k), `${column}: nobody is called ${k}`); }
// Nobody stands twice in one table: the second entry would win and the first be forgotten, without a word. Read from the text, since the table itself no longer knows.
const twice = (node, file) => {
  if (!node || typeof node !== 'object') return; if (Array.isArray(node)) { for (const n of node) twice(n, file); return; }
  if (node.type === 'ObjectExpression') { const seen = new Set(); for (const { key, computed } of node.properties) { const name = !key || computed ? null : key.name ?? key.value; if (name === null) continue; check(!seen.has(name), `${file}: ${name} stands twice in one table`); seen.add(name); } }
  for (const k of Object.keys(node)) if (k !== 'type') twice(node[k], file);
};
const HERE = new URL('../../lib/fly/finish/atlas/', import.meta.url);
for (const file of fs.readdirSync(HERE)) if (file.endsWith('.js')) twice(parse(fs.readFileSync(new URL(file, HERE), 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' }).body, file);
for (const [k, [up]] of Object.entries(REGIONS)) check(up === 'world' || known.has(up), `${k} belongs to ${up}, which is nothing`);
for (const [k, [, , , of]] of Object.entries(CITIES)) check(REGIONS[of], `${k} lies in ${of}, which is no region`);
for (const [k, [lat, lon]] of Object.entries(CITIES)) if (k !== 'brooklyn' && k !== 'parisSuburb') check(placeOf(lat, lon).city === k && placeOf(lat, lon).chain.at(-1) === k, `the middle of ${k} is ${placeOf(lat, lon).city}`);

// A table answers from wide to narrow; a border inside a country is soft, the country's own is not.
const T = { world: { a: 0, b: 0 }, '~highland': { a: 1 }, europe: { a: 2 }, AUT: { a: 3 }, alps: { b: 4 }, paris: { b: 5 } };
check(factsOf(T, placeOf(47.25, 11.4)).a === 3 && factsOf(T, placeOf(47.25, 11.4)).b === 4 && factsOf(T, placeOf(48.86, 2.35)).b === 5 && factsOf(T, placeOf(46.5, 11.35)).a === 2, 'the narrower fact wins');
const near = Array.from({ length: 400 }, (_, i) => placeOf(47.8, 11.5, i + 1)), swiss = Array.from({ length: 400 }, (_, i) => placeOf(47.55, 9.0, i + 1)); // the foot of the Bavarian Alps; the Thurgau, south of the Rhine
const share = near.filter((p) => p.region === 'alps').length / near.length;
check(share > 0.1 && share < 0.9 && near.every((p) => p.country === 'DEU'), `the edge of the Alps is a line: ${share}`);
check(swiss.every((p) => p.country === 'CHE'), 'houses moved over the Rhine');
check(recordOf(51.5, -0.12).roads.side === -1 && recordOf(48.86, 2.35).roads.side === 1 && recordOf(35.68, 139.75).roads.side === -1 && recordOf(22.3, 114.17).roads.side === -1 && recordOf(13.75, 100.5).roads.side === -1, 'the side of the road');

const t = performance.now(); for (let i = 0; i < 20000; i++) placeOf(-60 + ((i * 7.31) % 140), -180 + ((i * 13.7) % 360), i); const each = (performance.now() - t) / 20000;
check(each < 0.05, `a question takes ${(each * 1000).toFixed(1)} us`);
if (bad) { console.log(`verify-atlas: ${bad} failed`); process.exit(1); }
console.log(`verify-atlas: PASS (${POINTS.length} places, ${Object.keys(REGIONS).length} regions, ${Object.keys(CITIES).length} cities, ${(each * 1000).toFixed(1)} us a question)`);
