/**
 * ATLAS, life (team LIVING EARTH): who lives here. Names of rows in
 * ../life/kinds.js, which know the months, hours, weather and ground of each.
 * birds, herds, boats, sea, sky, treks, holes and power: a narrower place that
 * names one of them says all of it. Show what is common in a region, not its postcard.
 */
const AFRICA = ['wildebeest', 'zebra', 'elephant', 'giraffe'];
export const LIFE = {
  world: { birds: ['hawk', 'gull'], herds: [], boats: ['trawler'], sea: ['dolphin'], sky: [], treks: [], power: [] },
  '~ice': { birds: ['gull'], sea: [], boats: [] },
  northAmerica: { birds: ['hawk', 'gull', 'goose', 'starlings'], herds: ['horse'], sky: ['lightplane', 'helicopter'] },
  plains: { power: ['turbine'], herds: ['bison', 'horse'] }, prairies: { power: ['turbine'], herds: ['bison', 'horse'] }, rockies: { herds: ['bison', 'horse'] },
  alaska: { herds: ['reindeer'], sea: ['whaleNorth'] }, canadaNorth: { herds: ['reindeer'] }, arctic: { herds: ['reindeer'] }, greenland: { herds: ['reindeer'] },
  hawaii: { herds: ['horse'], sea: ['whale', 'dolphin'], boats: ['outrigger'], birds: ['gull'] }, mexico: { herds: ['horse'], sky: [] }, mexicoNorth: { herds: ['horse'], sea: ['whale', 'dolphin'], sky: [] }, newEngland: { sea: ['whaleNorth', 'dolphin'] },
  caribbean: { herds: ['horse'], sea: ['whale', 'dolphin'] }, latam: { herds: ['horse'] }, andes: { herds: ['llama'] }, patagonia: { power: ['turbine'], herds: ['sheep', 'llama'] }, pampas: { herds: ['horse', 'sheep'], sky: ['lightplane'] },
  europe: { birds: ['hawk', 'gull', 'goose', 'starlings'], herds: ['horse', 'sheep'], sky: ['lightplane', 'helicopter'] }, mediterranean: { herds: ['sheep'] }, britain: { herds: ['sheep', 'horse'] }, england: { power: ['turbine'], boats: ['narrowboat', 'trawler'] }, ireland: { herds: ['sheep', 'horse'] },
  iceland: { herds: ['horse', 'sheep'], sea: ['whaleNorth', 'dolphin'] }, lapland: { herds: ['reindeer'] }, norway: { herds: ['sheep', 'reindeer'] }, sweden: { power: ['turbine'], herds: ['horse', 'sheep'] }, russiaNorth: { herds: ['reindeer'], sky: [] }, siberia: { herds: ['reindeer', 'horse'], birds: ['hawk', 'goose', 'gull'] },
  arid: { herds: ['camel', 'sheep'], treks: ['caravan'] }, sahara: { herds: ['camel'], treks: ['caravan'] }, egypt: { herds: ['camel'], boats: ['felucca'], treks: ['caravan'] }, arabia: { herds: ['camel'], boats: ['dhow'], treks: ['caravan'] }, gulfStates: { herds: ['camel'], boats: ['dhow'], treks: ['caravan'] }, oman: { herds: ['camel'], boats: ['dhow'], treks: ['caravan'] }, yemen: { boats: ['dhow'] },
  turkishCoast: { herds: ['sheep'], treks: [] }, anatolia: { herds: ['sheep', 'horse'], treks: [] }, blackSea: { herds: ['sheep'], treks: [] }, levant: { herds: ['sheep'], treks: [] }, maghreb: { herds: ['sheep'], treks: [] }, iran: { herds: ['sheep', 'camel'] },
  africa: { herds: ['sheep'] }, eastAfrica: { herds: AFRICA, treks: ['migration'], holes: ['waterhole'], boats: ['dhow'] }, miombo: { herds: AFRICA, holes: ['waterhole'] }, kalahari: { herds: ['zebra', 'wildebeest', 'giraffe', 'elephant'], holes: ['waterhole'] }, southAfrica: { herds: ['zebra', 'wildebeest', 'giraffe'], holes: ['waterhole'], sea: ['whaleSouth', 'dolphin'] }, namib: { herds: ['zebra'] }, congo: { herds: ['elephant'] }, sahel: { herds: ['camel', 'sheep'], treks: ['caravan'] }, horn: { herds: ['camel', 'sheep'], boats: ['dhow'], treks: ['caravan'] }, ethiopia: { herds: ['sheep', 'horse'] }, madagascar: { herds: ['buffalo'], boats: ['outrigger'], sea: ['whaleSouth', 'dolphin'] },
  steppe: { herds: ['horse', 'sheep'] }, mongolia: { herds: ['horse', 'camel', 'sheep'] }, gobi: { herds: ['camel'], treks: ['caravan'] }, centralAsia: { herds: ['horse', 'sheep'] }, xinjiang: { herds: ['camel', 'sheep'], treks: ['caravan'] }, tibet: { herds: ['yak'] }, himalaya: { herds: ['yak'] }, pamir: { herds: ['yak', 'horse'] }, rajasthan: { herds: ['camel', 'buffalo'], treks: ['caravan'] }, afghanistan: { herds: ['sheep', 'camel'] },
  southAsia: { herds: ['buffalo'], boats: ['dhow'] }, tropicalAsia: { herds: ['buffalo'], boats: ['longtail'] }, eastAsia: { boats: ['trawler'] }, jiangnan: { herds: ['buffalo'] }, lingnan: { herds: ['buffalo'], boats: ['junk'] }, karst: { herds: ['buffalo'] }, sichuan: { herds: ['buffalo'] }, yunnan: { herds: ['buffalo'] }, hongkong: { boats: ['junk'] }, vietnamNorth: { herds: ['buffalo'], boats: ['junk'] }, vietnam: { herds: ['buffalo'], boats: ['longtail'] },
  philippines: { herds: ['buffalo'], boats: ['outrigger'] }, bali: { herds: ['buffalo'], boats: ['outrigger'] }, java: { herds: ['buffalo'], boats: ['outrigger'] }, nusa: { herds: ['horse'], boats: ['outrigger'] }, sulawesi: { boats: ['outrigger'] }, papua: { herds: [], boats: ['outrigger'] }, melanesia: { herds: [], boats: ['outrigger'] }, islands: { herds: [], boats: ['outrigger'], sea: ['whaleSouth', 'dolphin'] }, indianOcean: { herds: [], boats: ['dhow', 'outrigger'] },
  oceania: { herds: ['sheep'], sky: ['lightplane', 'helicopter'] }, outback: { herds: ['kangaroo'] }, tropicalAustralia: { herds: ['kangaroo', 'buffalo'], sea: ['whaleSouth', 'dolphin'] }, westAustralia: { herds: ['kangaroo', 'sheep'], sea: ['whaleSouth', 'dolphin'] }, australia: { herds: ['sheep', 'kangaroo'] }, tasmania: { herds: ['sheep', 'kangaroo'] }, newZealand: { herds: ['sheep'] },
  texas: { power: ['turbine'] },
  midwest: { power: ['turbine'], sky: ['lightplane', 'helicopter', 'airship'] }, northeast: { sky: ['lightplane', 'helicopter', 'airship'] }, south: { sky: ['lightplane', 'helicopter', 'airship'] }, california: { sky: ['lightplane', 'helicopter', 'airship'] }, germanyMiddle: { sky: ['lightplane', 'helicopter', 'airship'] }, bavaria: { sky: ['lightplane', 'helicopter', 'airship'] },
  denmark: { power: ['turbine'] },
  germanyNorth: { power: ['turbine'] },
  netherlands: { power: ['turbine'] },
  castile: { power: ['turbine'] },
  scotland: { power: ['turbine'] },
};
