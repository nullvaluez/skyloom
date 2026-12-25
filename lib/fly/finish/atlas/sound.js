/**
 * ATLAS, sound (team YOU ARE THERE): what a place sounds like. Names of beds and voices are those of art/finish/flight/build-places.py,
 * where and how loud is worked out by ../flight/audio/places.js from water, woods, homes, season and hour.
 *
 *   open, wood    what lies over open land and over woods by day; night: over both after dark; summer: over open land on a hot day
 *   bell          strikes the hours; dusk: a bell that is only heard at dawn and at dusk
 *   train, siren  how they call there; farm: what grazes; wild: heard at night far from everybody
 *   honks, sirens, trams  a minute, in the thick of a great town
 */
export const SOUND = {
  world: { open: 'birds', wood: 'leaves', night: 'crickets', summer: null, bell: null, dusk: null, train: 'train-low', siren: 'siren-wail', farm: 'cow', wild: null, honks: 2, sirens: 0.25, trams: 0 },
  '~boreal': { wood: 'firs', night: null }, '~highland': { wood: 'firs' }, '~tundra': { open: 'dunes', wood: 'firs', night: null }, '~ice': { open: 'dunes', night: null, farm: null },
  '~rainforest': { open: 'jungle', wood: 'jungle', night: 'frogs' }, '~monsoon': { wood: 'jungle', night: 'frogs', summer: 'cicadas' }, '~savanna': { summer: 'cicadas' }, '~humid': { summer: 'cicadas', night: 'frogs' },
  '~mediterranean': { summer: 'cicadas' }, '~desert': { open: 'dunes', night: 'dunes', farm: null }, '~steppe': { summer: 'crickets' },
  northAmerica: { train: 'train-us', sirens: 0.4 }, california: { night: 'crickets' }, alaska: { wild: 'wolf' }, canadaNorth: { wild: 'wolf' }, britishColumbia: { wild: 'wolf' }, rockies: { wild: 'wolf' },
  latam: { bell: 'bell-campanile', honks: 4 }, andes: { farm: null },
  europe: { bell: 'bell-church', train: 'train-eu', siren: 'siren-two', honks: 1 }, mediterranean: { bell: 'bell-campanile', honks: 3 }, britain: { siren: 'siren-wail', wild: null }, nordic: { wild: 'wolf' }, iceland: { wild: null }, greenland: { wild: null, bell: null },
  alps: { farm: 'cowbells' }, switzerland: { farm: 'cowbells' }, austria: { farm: 'cowbells' }, bavaria: { farm: 'cowbells' }, carpathians: { wild: 'wolf' }, siberia: { wild: 'wolf' }, russiaFarEast: { wild: 'wolf' }, lapland: { wild: 'wolf' },
  nearEast: { honks: 5 }, northAfrica: { honks: 5 }, africa: { honks: 3 }, asia: { honks: 3, siren: 'siren-two' }, southAsia: { honks: 12 }, tropicalAsia: { honks: 5 },
  japan: { summer: 'semi', dusk: 'bell-temple', siren: 'siren-rise', train: 'train-eu', honks: 0.3 }, korea: { dusk: 'bell-temple', honks: 2 }, tibet: { farm: 'cowbells' }, philippines: { bell: 'bell-campanile' },
  ocean: { open: null, wood: null, farm: null }, antarctica: { farm: null, train: null },
  manhattan: { honks: 11, sirens: 1.3 }, brooklyn: { honks: 5, sirens: 0.8 }, chicago: { honks: 5, sirens: 0.8 }, sanfrancisco: { honks: 3, trams: 3 }, losangeles: { honks: 2, sirens: 0.7 }, london: { sirens: 0.6 }, paris: { honks: 3, sirens: 0.6 }, rome: { honks: 5 },
  amsterdam: { trams: 4, honks: 0.3 }, venice: { honks: 0, sirens: 0 }, istanbul: { honks: 8, trams: 2 }, cairo: { honks: 16 }, mumbai: { honks: 18 }, delhi: { honks: 18 }, bangkok: { honks: 6 }, hongkong: { trams: 3, honks: 3 },
};
